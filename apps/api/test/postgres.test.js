import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { buildApp } from '../src/app.js';
import { signToken } from '../src/lib/token.js';
import { crearStore } from '../src/db/index.js';
import { migrar } from '../src/db/migrar.js';

const url = process.env.TEST_DATABASE_URL;
const opciones = { skip: url ? false : 'define TEST_DATABASE_URL para probar PostgreSQL' };
const silencio = { info() {}, warn() {}, error() {} };
const config = { appTokenSecret: 'secreto-de-prueba', databaseUrl: url, datosEjemplo: true };
const bearer = () => {
  const iat = Math.floor(Date.now() / 1000);
  return { authorization: `Bearer ${signToken({ sub: 'u-1', region: 'Sur', iat, exp: iat + 300 }, config.appTokenSecret)}` };
};

let pool;
const limpiar = async () => {
  pool ??= new pg.Pool({ connectionString: url, max: 2 });
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
};
after(() => pool?.end());

test('los datos sobreviven a un reinicio de la API', opciones, async () => {
  await limpiar();
  const app1 = buildApp({ config, store: await crearStore(config, silencio) });
  await app1.inject({ method: 'POST', url: '/v1/notas/torneo/comentarios', payload: { texto: 'Sigo aquí' }, headers: bearer() });
  await app1.inject({ method: 'POST', url: '/v1/notas/torneo/reacciones', payload: { tipo: 'felicidades' }, headers: bearer() });
  await app1.inject({ method: 'POST', url: '/v1/juegos/trivia/trivia-1/respuesta', payload: { opcion: 1 }, headers: bearer() });
  await app1.close();

  const app2 = buildApp({ config, store: await crearStore(config, silencio) });
  const comentarios = (await app2.inject({ url: '/v1/notas/torneo/comentarios', headers: bearer() })).json().data;
  assert.deepEqual(comentarios.map((c) => c.texto), ['Sigo aquí']);
  const nota = (await app2.inject({ url: '/v1/notas/torneo', headers: bearer() })).json();
  assert.equal(nota.reacciones.felicidades, 1);
  assert.deepEqual(nota.misReacciones, ['felicidades']);
  assert.deepEqual((await app2.inject('/v1/juegos/ranking')).json().data, [{ region: 'Sur', puntos: 10 }]);
  // El contenido de ejemplo no se duplica al volver a arrancar.
  assert.equal((await app2.inject('/v1/ediciones')).json().data.length, 2);
  await app2.close();
});

test('las migraciones se aplican una sola vez', opciones, async () => {
  await limpiar();
  assert.deepEqual(await migrar(pool), ['001-inicial.sql', '002-panel.sql', '003-moderacion.sql', '004-personas.sql', '005-usuarios-panel.sql', '006-bitacora.sql', '007-bitacora-sin-comentarios.sql', '008-bitacora-fecha.sql']);
  assert.deepEqual(await migrar(pool), []);
});

test('al actualizar, las ediciones que ya existían siguen publicadas', opciones, async () => {
  await limpiar();
  // Simula una instalación anterior al panel: solo con la primera migración.
  const sql = await readFile(new URL('../src/db/migraciones/001-inicial.sql', import.meta.url), 'utf8');
  await pool.query(sql);
  await pool.query('CREATE TABLE migraciones (nombre text PRIMARY KEY, aplicada timestamptz NOT NULL DEFAULT now())');
  await pool.query("INSERT INTO migraciones (nombre) VALUES ('001-inicial.sql')");
  await pool.query("INSERT INTO ediciones (id, titulo, publicada_en, pdf_url) VALUES ('vieja', 'Vieja', '2026-01-01', '/x.pdf')");
  assert.deepEqual(await migrar(pool), ['002-panel.sql', '003-moderacion.sql', '004-personas.sql', '005-usuarios-panel.sql', '006-bitacora.sql', '007-bitacora-sin-comentarios.sql', '008-bitacora-fecha.sql']);
  const { rows } = await pool.query("SELECT estado FROM ediciones WHERE id = 'vieja'");
  assert.equal(rows[0].estado, 'publicada');
  // Las nuevas nacen como borrador.
  await pool.query("INSERT INTO ediciones (id, titulo, publicada_en) VALUES ('nueva', 'Nueva', '2027-01-01')");
  assert.equal((await pool.query("SELECT estado FROM ediciones WHERE id = 'nueva'")).rows[0].estado, 'borrador');
});

test('la búsqueda trata % y _ como texto, no como comodines', opciones, async () => {
  await limpiar();
  const app = buildApp({ config, store: await crearStore(config, silencio) });
  assert.equal((await app.inject('/v1/buscar?q=%25%25')).json().data.length, 0);
  assert.equal((await app.inject('/v1/buscar?q=__')).json().data.length, 0);
  assert.equal((await app.inject('/v1/buscar?q=salud')).json().data.length, 1);
  await app.close();
});

test('sin DATOS_EJEMPLO la base arranca vacía', opciones, async () => {
  await limpiar();
  const app = buildApp({ config, store: await crearStore({ ...config, datosEjemplo: false }, silencio) });
  assert.deepEqual((await app.inject('/v1/ediciones')).json().data, []);
  await app.close();
});
