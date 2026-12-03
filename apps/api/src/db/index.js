import pg from 'pg';
import { migrar } from './migrar.js';
import { sembrarEjemplo } from './sembrar.js';
import { createPgStore } from '../lib/store-pg.js';
import { createMemoryStore } from '../lib/store.js';

// Elige el almacén según la configuración. Con PostgreSQL aplica las migraciones al arrancar.
export async function crearStore(config, log = console) {
  if (!config.databaseUrl) {
    log.warn('Aviso: sin DATABASE_URL los datos viven en memoria y se pierden al reiniciar.');
    return createMemoryStore();
  }
  const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });
  pool.on('error', (err) => log.error({ err }, 'Error en una conexión inactiva de PostgreSQL'));
  try {
    const aplicadas = await migrar(pool);
    if (aplicadas.length) log.info(`Migraciones aplicadas: ${aplicadas.join(', ')}`);
    if (config.datosEjemplo && (await sembrarEjemplo(pool))) log.info('Se cargó el contenido de ejemplo.');
  } catch (err) {
    await pool.end();
    throw err;
  }
  return createPgStore(pool);
}
