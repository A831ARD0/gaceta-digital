// Reglas de la lectura sin conexión, sin dependencias del navegador para poder probarlas.
// El service worker (sw.js) las incluye al compilar; las páginas las importan normalmente.

export const CACHE_DATOS = 'gaceta-datos-v1';
export const CACHE_PDF = 'gaceta-pdf-v1';
export const PREFIJO_APP = 'gaceta-app-';
export const CLAVE_GUARDADAS = '/__gaceta/guardadas';
export const MAX_EDICIONES_GUARDADAS = 3;

// Solo lectura pública: lo que cualquiera ve sin sesión. Nunca comentarios, búsquedas ni /v1/yo.
const DATOS_PUBLICOS = [
  /^\/v1\/ediciones$/,
  /^\/v1\/ediciones\/[^/]+\/notas$/,
  /^\/v1\/ediciones\/[^/]+\/juegos$/,
  /^\/v1\/notas\/[^/]+$/,
  /^\/v1\/juegos\/ranking$/,
];

export const esPdf = (ruta) => ruta.startsWith('/v1/archivos/ediciones/') || /\.pdf$/i.test(ruta);

// Qué hacer con una petición GET:
//   navegacion → red y, sin conexión, la app guardada
//   app        → archivos de la app (primero lo guardado)
//   config     → config.json (red primero)
//   datos      → API pública (red primero; se guarda solo si la petición no lleva sesión)
//   pdf        → PDF de una edición (primero lo guardado)
//   null       → no se toca
// `apiBase` es la dirección absoluta de la API sin "/" final (puede llevar ruta, p. ej. https://x.org/gaceta).
export function tipoDePeticion(url, { origen, apiBase = origen, modo, archivosApp = [] }) {
  if (modo === 'navigate' && url.origin === origen) return 'navegacion';
  if (url.origin === origen) {
    if (url.pathname === '/config.json') return 'config';
    if (archivosApp.includes(url.pathname) || url.pathname.startsWith('/assets/')) return 'app';
  }
  const sinQuery = `${url.origin}${url.pathname}`;
  const ruta = sinQuery.startsWith(`${apiBase}/v1/`) ? sinQuery.slice(apiBase.length) : null;
  if (ruta && esPdf(ruta)) return 'pdf';
  if (url.origin === origen && /\.pdf$/i.test(url.pathname)) return 'pdf';
  if (ruta && DATOS_PUBLICOS.some((r) => r.test(ruta)) && !url.search) return 'datos';
  return null;
}

// Interpreta "Range: bytes=a-b". Devuelve null si no hay rango (o no se entiende y se sirve completo),
// 'invalido' si pide fuera del archivo, o { inicio, fin } con fin inclusivo.
export function rangoPedido(encabezado, total) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(encabezado ?? '').trim());
  if (!m || (m[1] === '' && m[2] === '')) return null;
  let inicio;
  let fin;
  if (m[1] === '') {
    // "bytes=-500": los últimos 500.
    const n = Number(m[2]);
    if (n === 0) return 'invalido';
    inicio = Math.max(0, total - n);
    fin = total - 1;
  } else {
    inicio = Number(m[1]);
    fin = m[2] === '' ? total - 1 : Math.min(Number(m[2]), total - 1);
  }
  if (inicio >= total || fin < inicio) return 'invalido';
  return { inicio, fin };
}

// Agrega (o refresca) una edición guardada y dice qué PDF ya no hacen falta.
// Se conservan las más recientes en abrirse; si una edición cambió de PDF, el anterior sobra.
export function actualizarGuardadas(lista, nueva, max = MAX_EDICIONES_GUARDADAS) {
  const previa = lista.find((g) => g.edicionId === nueva.edicionId);
  const resto = lista.filter((g) => g.edicionId !== nueva.edicionId);
  const nuevaLista = [nueva, ...resto].slice(0, max);
  const quitar = resto.slice(max - 1).map((g) => g.pdfUrl);
  if (previa && previa.pdfUrl !== nueva.pdfUrl) quitar.push(previa.pdfUrl);
  return { lista: nuevaLista, quitar: [...new Set(quitar)].filter((u) => !nuevaLista.some((g) => g.pdfUrl === u)) };
}

// Direcciones de lo que hace falta para leer una edición completa sin conexión.
export const urlsEdicion = (apiBase, edicionId) => {
  const e = encodeURIComponent(edicionId);
  return { notas: `${apiBase}/v1/ediciones/${e}/notas`, juegos: `${apiBase}/v1/ediciones/${e}/juegos`, ediciones: `${apiBase}/v1/ediciones` };
};
export const urlNota = (apiBase, notaId) => `${apiBase}/v1/notas/${encodeURIComponent(notaId)}`;

// URL absoluta del PDF: los subidos desde el panel viven en la API.
export function urlPdf(pdfUrl, { apiUrl = '', origen }) {
  const relativa = String(pdfUrl ?? '');
  return new URL(relativa.startsWith('/v1/') && apiUrl ? `${apiUrl}${relativa}` : relativa, origen).href;
}
