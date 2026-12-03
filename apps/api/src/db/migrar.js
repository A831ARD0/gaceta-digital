import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const CARPETA = fileURLToPath(new URL('./migraciones/', import.meta.url));
const CANDADO = 727001; // evita que dos réplicas migren a la vez

// Aplica en orden las migraciones .sql que falten, cada una en su transacción.
export async function migrar(pool) {
  const cliente = await pool.connect();
  try {
    await cliente.query('SELECT pg_advisory_lock($1)', [CANDADO]);
    await cliente.query(
      'CREATE TABLE IF NOT EXISTS migraciones (nombre text PRIMARY KEY, aplicada timestamptz NOT NULL DEFAULT now())',
    );
    const { rows } = await cliente.query('SELECT nombre FROM migraciones');
    const hechas = new Set(rows.map((r) => r.nombre));
    const archivos = (await readdir(CARPETA)).filter((f) => f.endsWith('.sql')).sort();
    const aplicadas = [];
    for (const nombre of archivos) {
      if (hechas.has(nombre)) continue;
      const sql = await readFile(CARPETA + nombre, 'utf8');
      await cliente.query('BEGIN');
      try {
        await cliente.query(sql);
        await cliente.query('INSERT INTO migraciones (nombre) VALUES ($1)', [nombre]);
        await cliente.query('COMMIT');
        aplicadas.push(nombre);
      } catch (err) {
        await cliente.query('ROLLBACK');
        throw new Error(`Falló la migración ${nombre}: ${err.message}`, { cause: err });
      }
    }
    return aplicadas;
  } finally {
    await cliente.query('SELECT pg_advisory_unlock($1)', [CANDADO]).catch(() => {});
    cliente.release();
  }
}
