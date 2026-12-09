import { randomUUID } from 'node:crypto';
import { readUser } from '../lib/auth.js';
import { REACCIONES } from '../lib/store.js';
import { cuentaPanel } from '../lib/panel-auth.js';

const TIPOS = new Set(['vista', 'pagina', 'reaccion']);
const MAX_COMENTARIO = 500;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function rutasPublicas(app, { store, config }) {
  const usuarioDe = (request) => readUser(request, config.appTokenSecret);
  // Completa al lector con el directorio de personas: la región del token manda y,
  // si no viene, se usa la del directorio (así suma puntos en el ranking).
  const lectorDe = async (request) => {
    const usuario = usuarioDe(request);
    if (!usuario || usuario.region) return usuario;
    const persona = await store.getPersona(usuario.id);
    return { ...usuario, region: persona?.region ?? null };
  };
  const noEncontrada = (reply, mensaje = 'Nota no encontrada') => reply.code(404).send({ error: mensaje });

  app.get('/health', async () => ({ ok: true }));

  // Quién es el lector, si llegó con sesión.
  app.get('/v1/yo', async (request, reply) => {
    const usuario = usuarioDe(request);
    if (!usuario) return reply.code(401).send({ error: 'Sin sesión' });
    // El nombre del directorio tiene prioridad sobre el del token; la región, al revés.
    const persona = await store.getPersona(usuario.id);
    return { ...usuario, nombre: persona?.nombre ?? usuario.nombre, region: usuario.region ?? persona?.region ?? null };
  });

  app.get('/v1/ediciones', async () => ({ data: await store.listEdiciones() }));

  app.get('/v1/ediciones/:id/notas', async (request, reply) => {
    if (!(await store.getEdicion(request.params.id))) return noEncontrada(reply, 'Edición no encontrada');
    return { data: await store.listNotas(request.params.id) };
  });

  app.get('/v1/ediciones/:id/juegos', async (request, reply) => {
    if (!(await store.getEdicion(request.params.id))) return noEncontrada(reply, 'Edición no encontrada');
    return store.juegos(request.params.id);
  });

  app.get('/v1/buscar', async (request, reply) => {
    const q = String(request.query?.q ?? '').trim();
    if (q.length < 2) return reply.code(400).send({ error: 'Escribe al menos 2 letras' });
    return { data: await store.buscarNotas(q.slice(0, 100)) };
  });

  // La nota y sus conteos son públicos; el texto de los comentarios solo se muestra con sesión.
  app.get('/v1/notas/:id', async (request, reply) => {
    const nota = await store.getNota(request.params.id);
    if (!nota) return noEncontrada(reply);
    const usuario = usuarioDe(request);
    const { conteo, mias } = await store.reacciones(nota.id, usuario?.id);
    return { ...nota, reacciones: conteo, misReacciones: mias };
  });

  app.get('/v1/notas/:id/comentarios', async (request, reply) => {
    const usuario = usuarioDe(request);
    if (!usuario) return reply.code(401).send({ error: 'Inicia sesión para ver los comentarios' });
    const nota = await store.getNota(request.params.id);
    if (!nota) return noEncontrada(reply);
    return { data: await store.listComentarios(nota.id, usuario.id) };
  });

  app.post('/v1/notas/:id/comentarios', async (request, reply) => {
    const usuario = usuarioDe(request);
    if (!usuario) return reply.code(401).send({ error: 'Inicia sesión para comentar' });
    const nota = await store.getNota(request.params.id);
    if (!nota) return noEncontrada(reply);
    const texto = typeof request.body?.texto === 'string' ? request.body.texto.trim() : '';
    if (!texto || texto.length > MAX_COMENTARIO) {
      return reply.code(400).send({ error: `El comentario debe tener entre 1 y ${MAX_COMENTARIO} caracteres` });
    }
    const comentario = await store.addComentario(nota.id, {
      id: randomUUID(),
      autor: usuario.id,
      autorNombre: usuario.nombre,
      texto,
      fecha: new Date().toISOString(),
      // Con moderación previa el comentario espera la aprobación del panel.
      estado: config.moderacion === 'previa' ? 'pendiente' : 'publicado',
    });
    return reply.code(201).send(comentario);
  });

  // Un lector reporta un comentario ajeno. Con suficientes reportes se oculta hasta que el panel lo revise.
  app.post('/v1/comentarios/:id/reportes', async (request, reply) => {
    const usuario = usuarioDe(request);
    if (!usuario) return reply.code(401).send({ error: 'Inicia sesión para reportar' });
    if (!UUID.test(request.params.id)) return noEncontrada(reply, 'Comentario no encontrado');
    const comentario = await store.getComentario(request.params.id);
    if (!comentario || comentario.estado !== 'publicado') return noEncontrada(reply, 'Comentario no encontrado');
    if (comentario.autor === usuario.id) return reply.code(400).send({ error: 'No puedes reportar tu propio comentario' });
    const umbral = config.reportesParaOcultar ?? 3;
    await store.reportarComentario(comentario.id, usuario.id, umbral);
    return { reportado: true };
  });

  // Alterna la reacción del lector (la pone o la quita).
  app.post('/v1/notas/:id/reacciones', async (request, reply) => {
    const usuario = await lectorDe(request);
    if (!usuario) return reply.code(401).send({ error: 'Inicia sesión para reaccionar' });
    const nota = await store.getNota(request.params.id);
    if (!nota) return noEncontrada(reply);
    const tipo = request.body?.tipo;
    if (!REACCIONES.includes(tipo)) return reply.code(400).send({ error: `tipo debe ser uno de: ${REACCIONES.join(', ')}` });
    const { conteo, mias } = await store.alternarReaccion(nota.id, tipo, usuario.id);
    await store.addEvento({
      tipo: 'reaccion',
      edicionId: nota.edicionId,
      notaId: nota.id,
      pagina: null,
      usuario: usuario.id,
      region: usuario.region,
      ciudad: null,
      fecha: new Date().toISOString(),
    });
    return { reacciones: conteo, misReacciones: mias };
  });

  // Cualquiera puede jugar; solo con sesión se suman puntos a la región.
  app.post('/v1/juegos/trivia/:id/respuesta', async (request, reply) => {
    const trivia = await store.getTrivia(request.params.id);
    if (!trivia) return noEncontrada(reply, 'Pregunta no encontrada');
    const opcion = request.body?.opcion;
    if (!Number.isInteger(opcion) || opcion < 0 || opcion >= trivia.opciones.length) {
      return reply.code(400).send({ error: 'opcion no es válida' });
    }
    const usuario = await lectorDe(request);
    return { ...(await store.responderTrivia(trivia, opcion, usuario)), identificado: Boolean(usuario) };
  });

  app.get('/v1/juegos/ranking', async () => ({ data: await store.ranking() }));

  // Registro de lectura. Sin sesión cuenta como visita anónima con ciudad aproximada;
  // con token de la app móvil queda registrado quién y cuándo.
  app.post('/v1/eventos', async (request, reply) => {
    const { tipo, edicionId, notaId, pagina } = request.body ?? {};
    if (!TIPOS.has(tipo) || typeof edicionId !== 'string') {
      return reply.code(400).send({ error: 'tipo y edicionId son obligatorios' });
    }
    if (pagina !== undefined && !(Number.isInteger(pagina) && pagina > 0)) {
      return reply.code(400).send({ error: 'pagina debe ser un entero positivo' });
    }
    const usuario = await lectorDe(request);
    if (tipo === 'reaccion' && !usuario) {
      return reply.code(401).send({ error: 'Inicia sesión para reaccionar' });
    }
    const evento = await store.addEvento({
      tipo,
      edicionId,
      notaId: notaId ?? null,
      pagina: pagina ?? null,
      usuario: usuario?.id ?? null,
      region: usuario?.region ?? null,
      // La ciudad la resuelve un proxy o servicio de geolocalización; nunca se guarda la IP.
      ciudad: request.headers['x-ciudad'] ?? null,
      fecha: new Date().toISOString(),
    });
    return reply.code(201).send({ registrado: true, identificado: Boolean(evento.usuario) });
  });

  // Las métricas son solo para el equipo editorial.
  app.get('/v1/metricas/visitas', async (request, reply) => {
    const cuenta = await cuentaPanel(request, { store, config });
    if (!cuenta) return reply.code(401).send({ error: 'Inicia sesión en el panel' });
    if (!cuenta.permisos.includes('metricas')) return reply.code(403).send({ error: 'Tu cuenta no tiene permiso para ver las métricas' });
    return store.resumenVisitas();
  });
}
