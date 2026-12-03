import Fastify from 'fastify';
import rutasPublicas from './routes/publico.js';
import { createMemoryStore } from './lib/store.js';

export function buildApp({ config, store = createMemoryStore(), logger = false } = {}) {
  const app = Fastify({ logger });
  app.register(rutasPublicas, { store, config });
  app.addHook('onClose', async () => store.cerrar?.());
  return app;
}
