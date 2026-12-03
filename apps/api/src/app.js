import Fastify from 'fastify';
import rutasPublicas from './routes/publico.js';
import rutasPanel from './routes/panel.js';
import rutasArchivos from './routes/archivos.js';
import { createMemoryStore } from './lib/store.js';

export function buildApp({ config, store = createMemoryStore(), logger = false } = {}) {
  const app = Fastify({ logger });
  app.register(rutasPublicas, { store, config });
  app.register(rutasArchivos, { config });
  app.register(rutasPanel, { store, config });
  app.addHook('onClose', async () => store.cerrar?.());
  return app;
}
