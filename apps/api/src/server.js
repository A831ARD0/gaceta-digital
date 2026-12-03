import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { crearStore } from './db/index.js';
import { clavePanelValida } from './lib/panel-auth.js';

const config = loadConfig();
if (!config.appTokenSecret) {
  console.warn('Aviso: APP_TOKEN_SECRET vacío; la lectura identificada queda desactivada.');
}

if (!clavePanelValida(config.panelClave)) {
  console.warn('Aviso: PANEL_CLAVE vacía, de ejemplo o con menos de 12 caracteres; el panel editorial queda desactivado.');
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
