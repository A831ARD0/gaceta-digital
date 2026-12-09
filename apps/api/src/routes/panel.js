import { randomBytes, randomUUID } from 'node:crypto';
import {
  MAESTRA,
  NOMBRES_ROL,
  ROLES,
  clavePanelValida,
  claveCorrecta,
  contrasenaCorrecta,
  cuentaPanel,
  emitirSesion,
  hashContrasena,
  vistaCuenta,
} from '../lib/panel-auth.js';
import { contrasenaValida as contrasena, usuarioValido } from '../lib/cuentas.js';
import { ACCIONES, LIMITE_BITACORA, TIPOS_BITACORA, entradaBitacora } from '../lib/bitacora.js';
import { guardarPdf, borrarPdf, ErrorArchivo } from '../lib/archivos.js';
import { FILTROS_MODERACION } from '../lib/store.js';
import {
  ErrorValidacion,
  validar,
  texto,
  entero,
  fecha,
  unoDe,
  parrafos,
  listaTextos,
  palabrasSopa,
} from '../lib/validar.js';

const MAX_FALLOS = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VENTANA_FALLOS_MS = 15 * 60 * 1000;

const REGLAS_EDICION = {
  numero: entero('El número', 1, 100000),
  titulo: texto('El título', 120, { requerido: true }),
  publicadaEn: fecha('La fecha'),
};
const REGLAS_NOTA = {
  titulo: texto('El título', 160, { requerido: true }),
  pagina: entero('La página', 1, 2000),
  seccion: texto('La sección', 60),
  region: texto('La región', 60),
  resumen: texto('El resumen', 400),
  cuerpo: parrafos('El texto'),
};
const REGLAS_TRIVIA = {
  pregunta: texto('La pregunta', 300, { requerido: true }),
  opciones: listaTextos('opciones', { min: 2, max: 5, maxLargo: 120 }),
  correcta: entero('La respuesta correcta', 0, 4, { requerido: true }),
};
const MAX_PERSONAS = 20000;
const REGLAS_PERSONA = {
  id: texto('El id', 100, { requerido: true }),
  nombre: texto('El nombre', 120, { requerido: true }),
  region: texto('La región', 60),
};
const REGLAS_SOPA = { titulo: texto('El título', 80), palabras: palabrasSopa };

const REGLAS_CUENTA = {
  nombre: texto('El nombre', 120, { requerido: true }),
  rol: unoDe('El rol', Object.keys(ROLES)),
};

// Qué permiso pide cada sección del panel. Una ruta nueva sin permiso aquí queda cerrada (403).
const PERMISOS = [
  [/^\/v1\/panel\/(ediciones|notas|trivias)(\/|$)/, 'ediciones'],
  [/^\/v1\/panel\/comentarios(\/|$)/, 'comentarios'],
  [/^\/v1\/panel\/personas(\/|$)/, 'personas'],
  [/^\/v1\/panel\/usuarios(\/|$)/, 'usuarios'],
  [/^\/v1\/panel\/bitacora$/, 'bitacora'],
  [/^\/v1\/panel\/yo(\/|$)/, null],
];

const slug = (t) =>
  String(t ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/, '');
const nuevoId = (base) => `${slug(base) || 'id'}-${randomBytes(3).toString('hex')}`;

// Panel editorial: crea y publica ediciones, sube el PDF y edita notas y juegos.
// Todo requiere la sesión del panel salvo el inicio de sesión.
export default async function rutasPanel(app, { store, config }) {
  const fallos = new Map(); // ip -> { n, desde }

  // El PDF llega como flujo y se escribe a disco sin cargarlo entero en memoria.
  app.addContentTypeParser('application/pdf', (_req, flujo, listo) => listo(null, flujo));

  app.setErrorHandler((err, request, reply) => {
    if (err instanceof ErrorValidacion) return reply.code(400).send({ error: err.message });
    if (err instanceof ErrorArchivo) return reply.code(err.status).send({ error: err.message });
    if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ error: err.message });
    request.log.error(err);
    return reply.code(500).send({ error: 'Error interno' });
  });

  // ---- Bitácora ----
  // Ninguna ruta que cambie datos puede quedar sin descripción: si falta, la API no arranca.
  const MUTAN = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
  const accionDe = (request) => ACCIONES[`${request.method} ${request.routeOptions.url}`];
  app.addHook('onRoute', (ruta) => {
    for (const metodo of [ruta.method].flat()) {
      if (MUTAN.has(metodo) && ruta.url.startsWith('/v1/panel/') && !ACCIONES[`${metodo} ${ruta.url}`]) {
        throw new Error(`La ruta ${metodo} ${ruta.url} no está descrita en src/lib/bitacora.js`);
      }
    }
  });
  // Lo que se va a borrar se lee antes, para guardar su título.
  app.addHook('preHandler', async (request) => {
    const accion = accionDe(request);
    if (accion?.antes) request.antesBitacora = await accion.antes(request, store);
  });
  // Se registra al responder y solo si salió bien (o un intento fallido de entrar).
  app.addHook('onSend', async (request, reply, payload) => {
    const accion = accionDe(request);
    const status = reply.statusCode;
    if (!accion || !(status < 300 || (accion.registrarFallos && status === 401))) return payload;
    try {
      let res = null;
      if (typeof payload === 'string' && payload) {
        try {
          res = JSON.parse(payload);
        } catch {
          /* respuesta sin JSON */
        }
      }
      const descripcion = accion.describir({ req: request, res, status, antes: request.antesBitacora });
      if (descripcion) await store.registrarBitacora(entradaBitacora(descripcion, request.cuenta));
    } catch (err) {
      request.log.error({ err }, 'No se pudo registrar en la bitácora');
    }
    return payload;
  });

  app.addHook('onRequest', async (request, reply) => {
    if (!request.url.startsWith('/v1/panel/')) return;
    if (!clavePanelValida(config.panelClave)) {
      return reply.code(503).send({ error: 'El panel está desactivado: define PANEL_CLAVE en el servidor' });
    }
    const ruta = request.routeOptions.url;
    if (ruta === '/v1/panel/sesion') return;
    const cuenta = await cuentaPanel(request, { store, config });
    if (!cuenta) return reply.code(401).send({ error: 'La sesión del panel caducó' });
    request.cuenta = cuenta;
    if (!ruta) return; // ruta inexistente: que responda el 404 normal
    const regla = PERMISOS.find(([patron]) => patron.test(ruta));
    if (!regla || (regla[1] && !cuenta.permisos.includes(regla[1]))) {
      return reply.code(403).send({ error: 'Tu cuenta no tiene permiso para esta sección' });
    }
  });

  const sesionDe = (cuenta, v) => ({ ...emitirSesion(config.panelClave, { sub: cuenta.id, v }), cuenta: vistaCuenta(cuenta) });

  // Con usuario: su contraseña. Sin usuario: la clave del servidor, solo mientras no haya administradores.
  app.post('/v1/panel/sesion', async (request, reply) => {
    const ahora = Date.now();
    const registro = fallos.get(request.ip);
    if (registro && ahora - registro.desde > VENTANA_FALLOS_MS) fallos.delete(request.ip);
    if ((fallos.get(request.ip)?.n ?? 0) >= MAX_FALLOS) {
      return reply.code(429).send({ error: 'Demasiados intentos. Espera unos minutos.' });
    }
    const fallo = (error) => {
      if (fallos.size > 10000) fallos.clear();
      const r = fallos.get(request.ip) ?? { n: 0, desde: ahora };
      r.n++;
      fallos.set(request.ip, r);
      return reply.code(401).send({ error });
    };
    const { usuario, clave } = request.body ?? {};
    if (typeof usuario === 'string' && usuario.trim()) {
      const cuenta = await store.buscarUsuarioPanel(usuario.trim().toLowerCase());
      const correcta = await contrasenaCorrecta(clave, cuenta?.hash);
      if (!correcta || !cuenta.activo) return fallo('Usuario o contraseña incorrectos');
      fallos.delete(request.ip);
      await store.registrarAccesoPanel(cuenta.id);
      return sesionDe(cuenta, cuenta.version);
    }
    if ((await store.contarAdminsActivos()) > 0) {
      return fallo('Escribe tu usuario. La clave del servidor solo sirve mientras no haya administradores.');
    }
    if (!claveCorrecta(clave, config.panelClave)) return fallo('Clave incorrecta');
    fallos.delete(request.ip);
    return sesionDe({ id: MAESTRA, usuario: null, nombre: 'Clave del servidor', rol: 'admin' }, 0);
  });

  // ---- Mi cuenta ----
  app.get('/v1/panel/yo', async (request) => request.cuenta);

  app.put('/v1/panel/yo/contrasena', async (request, reply) => {
    if (request.cuenta.maestra) return reply.code(400).send({ error: 'Con la clave del servidor no hay contraseña que cambiar' });
    const { actual, nueva } = request.body ?? {};
    const guardada = await store.getUsuarioPanel(request.cuenta.id);
    if (!(await contrasenaCorrecta(actual, guardada.hash))) return reply.code(400).send({ error: 'La contraseña actual no es correcta' });
    contrasena(nueva, 'La contraseña nueva');
    await store.actualizarUsuarioPanel(guardada.id, { hash: await hashContrasena(nueva) });
    // Las otras sesiones de esta cuenta se cierran; esta recibe un token nuevo.
    return sesionDe(guardada, guardada.version + 1);
  });

  app.get('/v1/panel/bitacora', async (request) => {
    const q = request.query ?? {};
    const antes = Number.parseInt(q.antes, 10);
    const filtros = {
      antes: Number.isSafeInteger(antes) && antes > 0 ? antes : null,
      cuentaId: typeof q.cuenta === 'string' && q.cuenta ? q.cuenta.slice(0, 64) : null,
      tipo: TIPOS_BITACORA.includes(q.tipo) ? q.tipo : null,
      limite: LIMITE_BITACORA,
    };
    const data = await store.listBitacora(filtros);
    return { data, siguiente: data.length === LIMITE_BITACORA ? data.at(-1).id : null, tipos: TIPOS_BITACORA, conservarDias: config.bitacoraDias ?? 365 };
  });

  // ---- Usuarios del panel (solo administración) ----
  const quedaAdmin = async (actual, cambios) => {
    const sigueAdmin = (cambios.rol ?? actual.rol) === 'admin' && (cambios.activo ?? actual.activo);
    if (actual.rol !== 'admin' || !actual.activo || sigueAdmin) return true;
    return (await store.contarAdminsActivos()) > 1;
  };

  app.get('/v1/panel/usuarios', async () => ({
    data: await store.listUsuariosPanel(),
    roles: Object.entries(ROLES).map(([id, permisos]) => ({ id, nombre: NOMBRES_ROL[id], permisos })),
  }));

  app.post('/v1/panel/usuarios', async (request, reply) => {
    const cuerpo = request.body ?? {};
    const datos = validar(cuerpo, REGLAS_CUENTA);
    const usuario = usuarioValido(cuerpo.usuario);
    const hash = await hashContrasena(contrasena(cuerpo.contrasena));
    const creada = await store.crearUsuarioPanel({ id: randomUUID(), usuario, ...datos, hash });
    if (!creada) return reply.code(409).send({ error: `Ya existe una cuenta con el usuario "${usuario}"` });
    return reply.code(201).send(creada);
  });

  app.patch('/v1/panel/usuarios/:id', async (request, reply) => {
    const id = request.params.id;
    const actual = UUID.test(id) ? await store.getUsuarioPanel(id) : null;
    if (!actual) return reply.code(404).send({ error: 'Cuenta no encontrada' });
    const cuerpo = request.body ?? {};
    const cambios = validar(cuerpo, REGLAS_CUENTA, { parcial: true });
    if (cuerpo.activo !== undefined) {
      if (typeof cuerpo.activo !== 'boolean') throw new ErrorValidacion('"activo" debe ser verdadero o falso');
      cambios.activo = cuerpo.activo;
    }
    if (cuerpo.contrasena !== undefined) cambios.hash = await hashContrasena(contrasena(cuerpo.contrasena));
    if (!(await quedaAdmin(actual, cambios))) {
      return reply.code(409).send({ error: 'Debe quedar al menos una cuenta de administración activa' });
    }
    return store.actualizarUsuarioPanel(id, cambios);
  });

  // ---- Ediciones ----
  const edicionO404 = async (id, reply) => {
    const e = await store.panelEdicion(id);
    if (!e) reply.code(404).send({ error: 'Edición no encontrada' });
    return e;
  };

  app.get('/v1/panel/ediciones', async () => ({ data: await store.panelEdiciones() }));

  app.post('/v1/panel/ediciones', async (request, reply) => {
    const datos = validar(request.body, REGLAS_EDICION);
    const id = nuevoId(datos.numero ? `edicion-${datos.numero}` : datos.titulo);
    return reply.code(201).send(await store.crearEdicion({ id, ...datos }));
  });

  app.get('/v1/panel/ediciones/:id', async (request, reply) => edicionO404(request.params.id, reply));

  app.patch('/v1/panel/ediciones/:id', async (request, reply) => {
    const actual = await edicionO404(request.params.id, reply);
    if (!actual) return reply;
    const cambios = validar(
      request.body,
      { ...REGLAS_EDICION, estado: unoDe('estado', ['borrador', 'publicada']) },
      { parcial: true },
    );
    if (cambios.estado === 'publicada' && !actual.pdfUrl) {
      return reply.code(409).send({ error: 'Sube el PDF antes de publicar la edición' });
    }
    return store.actualizarEdicion(actual.id, cambios);
  });

  app.delete('/v1/panel/ediciones/:id', async (request, reply) => {
    const actual = await edicionO404(request.params.id, reply);
    if (!actual) return reply;
    if (actual.estado === 'publicada') {
      return reply.code(409).send({ error: 'Pasa la edición a borrador antes de borrarla' });
    }
    await store.borrarEdicion(actual.id);
    await borrarPdf(config, actual.pdfUrl);
    return reply.code(204).send();
  });

  app.put('/v1/panel/ediciones/:id/pdf', async (request, reply) => {
    const actual = await edicionO404(request.params.id, reply);
    if (!actual) {
      request.body?.resume?.();
      return reply;
    }
    if (typeof request.body?.pipe !== 'function') return reply.code(415).send({ error: 'Envía el archivo como application/pdf' });
    const pdfUrl = await guardarPdf(config, actual.id, request.body);
    const edicion = await store.actualizarEdicion(actual.id, { pdfUrl });
    await borrarPdf(config, actual.pdfUrl);
    return edicion;
  });

  // ---- Notas ----
  app.post('/v1/panel/ediciones/:id/notas', async (request, reply) => {
    const edicion = await edicionO404(request.params.id, reply);
    if (!edicion) return reply;
    const datos = validar(request.body, REGLAS_NOTA);
    return reply.code(201).send(await store.crearNota(edicion.id, { id: nuevoId(datos.titulo), ...datos }));
  });

  app.patch('/v1/panel/notas/:id', async (request, reply) => {
    const datos = validar(request.body, REGLAS_NOTA, { parcial: true });
    const nota = await store.actualizarNota(request.params.id, datos);
    return nota ?? reply.code(404).send({ error: 'Nota no encontrada' });
  });

  app.delete('/v1/panel/notas/:id', async (request, reply) =>
    (await store.borrarNota(request.params.id)) ? reply.code(204).send() : reply.code(404).send({ error: 'Nota no encontrada' }),
  );

  // ---- Orden de notas y preguntas ----
  // La lista debe traer exactamente los ids actuales: si alguien agregó o borró algo
  // mientras tanto, se rechaza para no dejar un orden a medias.
  app.put('/v1/panel/ediciones/:id/orden', async (request, reply) => {
    const edicion = await store.panelEdicion(request.params.id);
    if (!edicion) return reply.code(404).send({ error: 'Edición no encontrada' });
    const cuerpo = request.body ?? {};
    const orden = {};
    for (const [campo, actuales, nombre] of [['notas', edicion.notas, 'notas'], ['trivias', edicion.trivia, 'preguntas']]) {
      const ids = cuerpo[campo];
      if (ids === undefined) continue;
      if (!Array.isArray(ids) || !ids.every((x) => typeof x === 'string')) {
        throw new ErrorValidacion(`"${campo}" debe ser una lista de ids`);
      }
      const esperados = new Set(actuales.map((x) => x.id));
      if (ids.length !== esperados.size || new Set(ids).size !== ids.length || !ids.every((x) => esperados.has(x))) {
        return reply.code(409).send({ error: `La lista de ${nombre} cambió; recarga la página e inténtalo de nuevo` });
      }
      orden[campo] = ids;
    }
    if (!Object.keys(orden).length) throw new ErrorValidacion('Manda "notas", "trivias" o ambas');
    await store.ordenar(edicion.id, orden);
    return store.panelEdicion(edicion.id);
  });

  // ---- Trivia ----
  const revisarCorrecta = ({ opciones, correcta }) => {
    if (correcta >= opciones.length) throw new ErrorValidacion('La respuesta correcta debe ser una de las opciones');
  };

  app.post('/v1/panel/ediciones/:id/trivias', async (request, reply) => {
    const edicion = await edicionO404(request.params.id, reply);
    if (!edicion) return reply;
    const datos = validar(request.body, REGLAS_TRIVIA);
    revisarCorrecta(datos);
    return reply.code(201).send(await store.crearTrivia(edicion.id, { id: nuevoId('trivia'), ...datos }));
  });

  app.patch('/v1/panel/trivias/:id', async (request, reply) => {
    const actual = await store.panelTrivia(request.params.id);
    if (!actual) return reply.code(404).send({ error: 'Pregunta no encontrada' });
    const datos = validar(request.body, REGLAS_TRIVIA, { parcial: true });
    revisarCorrecta({ ...actual, ...datos });
    return store.actualizarTrivia(actual.id, datos);
  });

  app.delete('/v1/panel/trivias/:id', async (request, reply) =>
    (await store.borrarTrivia(request.params.id))
      ? reply.code(204).send()
      : reply.code(404).send({ error: 'Pregunta no encontrada' }),
  );

  // ---- Moderación de comentarios ----
  app.get('/v1/panel/comentarios', async (request) => {
    const filtro = FILTROS_MODERACION.includes(request.query?.filtro) ? request.query.filtro : 'revisar';
    const [data, conteo] = await Promise.all([store.panelComentarios(filtro), store.conteoModeracion()]);
    return { data, conteo, filtro, moderacion: config.moderacion ?? 'posterior' };
  });

  app.patch('/v1/panel/comentarios/:id', async (request, reply) => {
    const { estado } = validar(request.body, { estado: unoDe('estado', ['publicado', 'oculto']) });
    const comentario = UUID.test(request.params.id) ? await store.moderarComentario(request.params.id, estado) : null;
    return comentario ?? reply.code(404).send({ error: 'Comentario no encontrado' });
  });

  // ---- Directorio de personas (nombres de los autores) ----
  app.get('/v1/panel/personas', async (request) => {
    const q = String(request.query?.q ?? '').slice(0, 100);
    return store.listPersonas(q, 50);
  });

  app.post('/v1/panel/personas', { bodyLimit: 5 * 1048576 }, async (request) => {
    const { personas, reemplazar } = request.body ?? {};
    if (!Array.isArray(personas) || personas.length === 0 || personas.length > MAX_PERSONAS) {
      throw new ErrorValidacion(`Envía entre 1 y ${MAX_PERSONAS} personas`);
    }
    // Si un id viene repetido, gana la última fila.
    const porId = new Map();
    personas.forEach((p, i) => {
      try {
        const datos = validar(p, REGLAS_PERSONA);
        porId.set(datos.id, datos);
      } catch (err) {
        if (err instanceof ErrorValidacion) throw new ErrorValidacion(`Fila ${i + 1}: ${err.message}`);
        throw err;
      }
    });
    return store.guardarPersonas([...porId.values()], { reemplazar: reemplazar === true });
  });

  // ---- Sopa de letras (una por edición) ----
  app.put('/v1/panel/ediciones/:id/sopa', async (request, reply) => {
    const edicion = await edicionO404(request.params.id, reply);
    if (!edicion) return reply;
    return store.guardarSopa(edicion.id, validar(request.body, REGLAS_SOPA));
  });

  app.delete('/v1/panel/ediciones/:id/sopa', async (request, reply) =>
    (await store.borrarSopa(request.params.id))
      ? reply.code(204).send()
      : reply.code(404).send({ error: 'La edición no tiene sopa de letras' }),
  );
}
