import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { crearStore } from './db/index.js';

const config = loadConfig();
if (!config.appTokenSecret) {
  console.warn('Aviso: APP_TOKEN_SECRET vacío; la lectura identificada queda desactivada.');
}

const store = await crearStore(config);
const app = buildApp({ config, store, logger: true });

for (const senal of ['SIGINT', 'SIGTERM']) {
  process.once(senal, async () => {
    await app.close();
    process.exit(0);
  });
}

await app.listen({ port: config.port, host: config.host });
