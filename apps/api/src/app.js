import Fastify from 'fastify';
import rutasPublicas from './routes/publico.js';
import rutasPanel from './routes/panel.js';
import rutasArchivos from './routes/archivos.js';
import { createMemoryStore } from './lib/store.js';
import { conservarBitacora } from './lib/bitacora.js';

export function buildApp({ config, store = createMemoryStore(), logger = false } = {}) {
  const app = Fastify({ logger });
  app.register(rutasPublicas, { store, config });
  app.register(rutasArchivos, { config });
  app.register(rutasPanel, { store, config });
  // Sin configuración (algunas pruebas) se usa el valor por defecto: un año.
  let detenerLimpieza = () => {};
  app.addHook('onReady', async () => {
    detenerLimpieza = conservarBitacora({ store, dias: config?.bitacoraDias ?? 365, log: app.log });
  });
  app.addHook('onClose', async () => {
    detenerLimpieza();
    await store.cerrar?.();
  });
  return app;
}
