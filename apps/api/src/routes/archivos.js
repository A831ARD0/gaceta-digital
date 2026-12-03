import { abrirPdf } from '../lib/archivos.js';

// Entrega los PDF subidos desde el panel.
export default async function rutasArchivos(app, { config }) {
  app.get('/v1/archivos/ediciones/:nombre', async (request, reply) => {
    const archivo = await abrirPdf(config, request.params.nombre);
    if (!archivo) return reply.code(404).send({ error: 'Archivo no encontrado' });
    return reply
      .type('application/pdf')
      .header('content-length', archivo.tamano)
      .header('cache-control', 'public, max-age=31536000, immutable')
      .header('x-content-type-options', 'nosniff')
      .send(archivo.flujo);
  });
}
