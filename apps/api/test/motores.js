import { after } from 'node:test';
import pg from 'pg';
import { createMemoryStore } from '../src/lib/store.js';
import { createPgStore } from '../src/lib/store-pg.js';
import { migrar } from '../src/db/migrar.js';
import { sembrarEjemplo } from '../src/db/sembrar.js';

// Las pruebas de la API corren contra cada almacén disponible.
// PostgreSQL solo si se define TEST_DATABASE_URL (la base se borra en cada prueba).
export const motores = [{ nombre: 'memoria', crear: async () => createMemoryStore() }];

const url = process.env.TEST_DATABASE_URL;
if (url) {
  const pool = new pg.Pool({ connectionString: url, max: 4 });
  after(() => pool.end());
  motores.push({
    nombre: 'postgres',
    crear: async () => {
      await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
      await migrar(pool);
      await sembrarEjemplo(pool);
      return { ...createPgStore(pool), cerrar: () => {} };
    },
  });
}
