import { buildApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
if (!config.appTokenSecret) {
  console.warn('Aviso: APP_TOKEN_SECRET vacío; la lectura identificada queda desactivada.');
}

const app = buildApp({ config, logger: true });
await app.listen({ port: config.port, host: config.host });
