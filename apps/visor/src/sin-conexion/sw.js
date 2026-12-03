/* global self, caches, VERSION, ARCHIVOS_APP, tipoDePeticion, rangoPedido, actualizarGuardadas, urlsEdicion, urlNota,
   CACHE_DATOS, CACHE_PDF, PREFIJO_APP, CLAVE_GUARDADAS */
// Service worker del visor: lectura sin conexión.
// Al compilar, vite.config.js le antepone reglas.js y define VERSION y ARCHIVOS_APP (los archivos de esta versión).

const CACHE_APP = `${PREFIJO_APP}${VERSION}`;
const ESPERA_RED_MS = 4000;

// ---- Instalación: guarda la app completa de esta versión ----
self.addEventListener('install', (ev) => {
  ev.waitUntil(
    Promise.all([
      caches.open(CACHE_APP).then((c) => c.addAll(ARCHIVOS_APP)),
      // Nombre y colores de la instancia, para abrir sin conexión desde la primera visita.
      caches.open(CACHE_DATOS).then((c) => c.add('/config.json')).catch(() => {}),
    ]).then(() => self.skipWaiting()),
  );
});

// La versión nueva se activa de inmediato. Se conserva la anterior por si una pestaña
// abierta con ella pide una parte que aún no cargó; las más viejas se borran.
// Los datos y los PDF guardados no se tocan.
self.addEventListener('activate', (ev) => {
  ev.waitUntil(
    (async () => {
      const viejas = (await caches.keys()).filter((n) => n.startsWith(PREFIJO_APP) && n !== CACHE_APP);
      await Promise.all(viejas.slice(0, -1).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

// ---- Dirección de la API (de config.json) ----
let apiBase = null;
async function leerApiBase(respuesta) {
  try {
    const cfg = respuesta ? await respuesta.json() : await (await caches.match('/config.json', { ignoreVary: true }))?.json();
    const api = typeof cfg?.apiUrl === 'string' ? cfg.apiUrl.trim().replace(/\/+$/, '') : '';
    apiBase = new URL(api || '/', self.location.origin).href.replace(/\/+$/, '');
  } catch {
    apiBase = self.location.origin;
  }
  return apiBase;
}

// ---- Estrategias ----
async function redPrimero(peticion, cache, { guardar = true } = {}) {
  const guardada = await caches.match(peticion, { ignoreVary: true });
  const red = fetch(peticion).then(async (res) => {
    if (guardar && res.ok && res.status === 200) await (await caches.open(cache)).put(peticion, res.clone());
    return res;
  });
  if (!guardada) return red;
  // Con algo guardado no se espera de más a una red lenta; la copia se actualiza igual al llegar.
  const espera = new Promise((ok) => setTimeout(() => ok(guardada), ESPERA_RED_MS));
  return Promise.race([red.catch(() => guardada), espera]);
}

// ignoreVary: algunos servidores responden "Vary: Origin" y los <script crossorigin> mandan Origin;
// sin esto la copia guardada no coincidiría nunca.
async function guardadoPrimero(peticion) {
  const guardada = await caches.match(peticion, { ignoreVary: true });
  if (guardada) return guardada;
  const res = await fetch(peticion);
  if (res.ok && res.status === 200) await (await caches.open(CACHE_APP)).put(peticion, res.clone());
  return res;
}

const sinConexion = () =>
  new Response(JSON.stringify({ error: 'Sin conexión' }), { status: 503, headers: { 'content-type': 'application/json' } });

// PDF guardado; si PDF.js pide un pedazo (Range), se corta del archivo guardado.
async function pdf(peticion) {
  const guardado = await (await caches.open(CACHE_PDF)).match(peticion.url, { ignoreSearch: true, ignoreVary: true });
  if (!guardado) return fetch(peticion);
  const rango = peticion.headers.get('range');
  if (!rango) return guardado;
  const blob = await guardado.blob();
  const r = rangoPedido(rango, blob.size);
  const tipo = { 'content-type': 'application/pdf', 'accept-ranges': 'bytes' };
  if (r === null) return new Response(blob, { status: 200, headers: { ...tipo, 'content-length': String(blob.size) } });
  if (r === 'invalido') return new Response(null, { status: 416, headers: { 'content-range': `bytes */${blob.size}` } });
  return new Response(blob.slice(r.inicio, r.fin + 1), {
    status: 206,
    headers: { ...tipo, 'content-range': `bytes ${r.inicio}-${r.fin}/${blob.size}`, 'content-length': String(r.fin - r.inicio + 1) },
  });
}

self.addEventListener('fetch', (ev) => {
  const peticion = ev.request;
  if (peticion.method !== 'GET') return;
  const url = new URL(peticion.url);
  if (url.origin === self.location.origin && url.pathname === CLAVE_GUARDADAS) return;
  ev.respondWith(
    (async () => {
      const tipo = tipoDePeticion(url, {
        origen: self.location.origin,
        apiBase: apiBase ?? (await leerApiBase()),
        modo: peticion.mode,
        archivosApp: ARCHIVOS_APP,
      });
      switch (tipo) {
        case 'navegacion':
          // Rutas como /nota/x son de la app: sin conexión se abre la app guardada.
          return fetch(peticion).catch(async () => (await caches.match('/index.html', { ignoreVary: true })) ?? sinConexion());
        case 'app':
          return guardadoPrimero(peticion);
        case 'config': {
          const res = await redPrimero(peticion, CACHE_DATOS);
          leerApiBase(res.clone());
          return res;
        }
        case 'datos':
          // Lo que se pide con sesión puede traer datos personales: se usa, pero no se guarda.
          return redPrimero(peticion, CACHE_DATOS, { guardar: !peticion.headers.has('authorization') }).catch(sinConexion);
        case 'pdf':
          return pdf(peticion);
        default:
          return fetch(peticion);
      }
    })(),
  );
});

// ---- Guardar una edición completa para leerla sin conexión ----
async function leerGuardadas() {
  const res = await (await caches.open(CACHE_DATOS)).match(CLAVE_GUARDADAS);
  return res ? res.json() : [];
}

async function guardarEdicion({ edicionId, titulo, pdfUrl }) {
  const base = apiBase ?? (await leerApiBase());
  const datos = await caches.open(CACHE_DATOS);
  const pdfs = await caches.open(CACHE_PDF);
  const urls = urlsEdicion(base, edicionId);
  // Textos: lista de notas, cada nota y los juegos. Sin sesión: solo la versión pública.
  const traer = async (url) => {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`${url} respondió ${res.status}`);
    await datos.put(url, res.clone());
    return res;
  };
  await traer(urls.ediciones);
  const notas = (await (await traer(urls.notas)).json()).data ?? [];
  await Promise.all([traer(urls.juegos), ...notas.map((n) => traer(urlNota(base, n.id)))]);
  // El PDF completo, de una vez (sin Range).
  if (!(await pdfs.match(pdfUrl, { ignoreVary: true }))) {
    const res = await fetch(pdfUrl, { cache: 'no-cache' });
    if (!res.ok || res.status !== 200) throw new Error(`El PDF respondió ${res.status}`);
    await pdfs.put(pdfUrl, res);
  }
  const { lista, quitar } = actualizarGuardadas(await leerGuardadas(), { edicionId, titulo, pdfUrl, fecha: new Date().toISOString() });
  await Promise.all(quitar.map((u) => pdfs.delete(u)));
  await datos.put(CLAVE_GUARDADAS, new Response(JSON.stringify(lista), { headers: { 'content-type': 'application/json' } }));
  return lista;
}

const enCurso = new Map(); // edicionId -> promesa
self.addEventListener('message', (ev) => {
  const m = ev.data;
  if (m?.tipo !== 'guardar-edicion' || typeof m.edicionId !== 'string' || typeof m.pdfUrl !== 'string') return;
  const avisar = (mensaje) => ev.source?.postMessage({ ...mensaje, edicionId: m.edicionId });
  if (!enCurso.has(m.edicionId)) {
    enCurso.set(
      m.edicionId,
      guardarEdicion(m).finally(() => enCurso.delete(m.edicionId)),
    );
  }
  ev.waitUntil(
    enCurso.get(m.edicionId).then(
      () => avisar({ tipo: 'edicion-guardada' }),
      (err) => avisar({ tipo: 'edicion-no-guardada', error: String(err?.message ?? err) }),
    ),
  );
});
