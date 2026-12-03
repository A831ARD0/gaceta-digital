import { readUser } from '../lib/auth.js';

const TIPOS = new Set(['vista', 'pagina', 'reaccion']);

export default async function rutasPublicas(app, { store, config }) {
  app.get('/health', async () => ({ ok: true }));

  app.get('/v1/ediciones', async () => ({ data: store.listEdiciones() }));

  // La nota es pública; sus comentarios solo se muestran con sesión.
  app.get('/v1/notas/:id', async (request, reply) => {
    const nota = store.getNota(request.params.id);
    if (!nota) return reply.code(404).send({ error: 'Nota no encontrada' });
    const { comentarios, ...resto } = nota;
    return { ...resto, totalComentarios: comentarios.length };
  });

  app.get('/v1/notas/:id/comentarios', async (request, reply) => {
    const usuario = readUser(request, config.appTokenSecret);
    if (!usuario) return reply.code(401).send({ error: 'Inicia sesión para ver los comentarios' });
    const nota = store.getNota(request.params.id);
    if (!nota) return reply.code(404).send({ error: 'Nota no encontrada' });
    return { data: nota.comentarios };
  });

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
    const usuario = readUser(request, config.appTokenSecret);
    if (tipo === 'reaccion' && !usuario) {
      return reply.code(401).send({ error: 'Inicia sesión para reaccionar' });
    }
    const evento = store.addEvento({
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

  app.get('/v1/metricas/visitas', async () => store.resumenVisitas());
}
