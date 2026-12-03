import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';
import { signToken } from '../src/lib/token.js';
import { motores } from './motores.js';

const config = { appTokenSecret: 'secreto-de-prueba' };
const bearer = (sub = 'u-7', region = 'Centro') => {
  const iat = Math.floor(Date.now() / 1000);
  return { authorization: `Bearer ${signToken({ sub, region, iat, exp: iat + 300 }, config.appTokenSecret)}` };
};

for (const motor of motores) {
  describe(motor.nombre, () => {
  const nuevaApp = async () => buildApp({ config, store: await motor.crear() });

  test('el archivo lista las ediciones de la más nueva a la más antigua', async () => {
    const app = await nuevaApp();
    const data = (await app.inject('/v1/ediciones')).json().data;
    assert.deepEqual(data.map((e) => e.id), ['ed-001', 'ed-000']);
    assert.equal(data[0].notas, 5);
  });

  test('las notas de una edición no traen el cuerpo ni los comentarios', async () => {
    const app = await nuevaApp();
    const data = (await app.inject('/v1/ediciones/ed-001/notas')).json().data;
    assert.equal(data.length, 5);
    assert.equal(data[0].cuerpo, undefined);
    assert.equal(data[0].comentarios, undefined);
    assert.equal(typeof data[0].totalComentarios, 'number');
    assert.equal((await app.inject('/v1/ediciones/no-existe/notas')).statusCode, 404);
  });

  test('comentar requiere sesión y valida el texto', async () => {
    const app = await nuevaApp();
    const url = '/v1/notas/torneo/comentarios';
    assert.equal((await app.inject({ method: 'POST', url, payload: { texto: 'Hola' } })).statusCode, 401);
    assert.equal((await app.inject({ method: 'POST', url, payload: { texto: '   ' }, headers: bearer() })).statusCode, 400);
    assert.equal((await app.inject({ method: 'POST', url, payload: { texto: 'x'.repeat(501) }, headers: bearer() })).statusCode, 400);
    const ok = await app.inject({ method: 'POST', url, payload: { texto: '  ¡Felicidades!  ' }, headers: bearer() });
    assert.equal(ok.statusCode, 201);
    assert.equal(ok.json().texto, '¡Felicidades!');
    assert.equal(ok.json().autor, 'u-7');
    assert.equal((await app.inject('/v1/notas/torneo')).json().totalComentarios, 1);
  });

  test('las reacciones se alternan y su conteo es público', async () => {
    const app = await nuevaApp();
    const url = '/v1/notas/torneo/reacciones';
    assert.equal((await app.inject({ method: 'POST', url, payload: { tipo: 'me-gusta' } })).statusCode, 401);
    assert.equal((await app.inject({ method: 'POST', url, payload: { tipo: 'enojo' }, headers: bearer() })).statusCode, 400);
    const puesta = await app.inject({ method: 'POST', url, payload: { tipo: 'me-gusta' }, headers: bearer() });
    assert.equal(puesta.json().reacciones['me-gusta'], 1);
    assert.deepEqual(puesta.json().misReacciones, ['me-gusta']);
    await app.inject({ method: 'POST', url, payload: { tipo: 'me-gusta' }, headers: bearer('u-8') });
    const publica = (await app.inject('/v1/notas/torneo')).json();
    assert.equal(publica.reacciones['me-gusta'], 2);
    assert.deepEqual(publica.misReacciones, []);
    const quitada = await app.inject({ method: 'POST', url, payload: { tipo: 'me-gusta' }, headers: bearer() });
    assert.equal(quitada.json().reacciones['me-gusta'], 1);
    assert.deepEqual(quitada.json().misReacciones, []);
  });

  test('los juegos no revelan la respuesta correcta', async () => {
    const app = await nuevaApp();
    const juegos = (await app.inject('/v1/ediciones/ed-001/juegos')).json();
    assert.equal(juegos.trivia.length, 2);
    assert.equal(juegos.trivia[0].correcta, undefined);
    assert.ok(juegos.sopa.palabras.length > 0);
  });

  test('la trivia suma puntos a la región solo una vez y solo con sesión', async () => {
    const app = await nuevaApp();
    const url = '/v1/juegos/trivia/trivia-1/respuesta';
    const anon = (await app.inject({ method: 'POST', url, payload: { opcion: 1 } })).json();
    assert.equal(anon.correcta, true);
    assert.equal(anon.puntos, 0);
    assert.equal((await app.inject({ method: 'POST', url, payload: { opcion: 9 } })).statusCode, 400);
    const primera = (await app.inject({ method: 'POST', url, payload: { opcion: 1 }, headers: bearer() })).json();
    assert.equal(primera.puntos, 10);
    const otra = (await app.inject({ method: 'POST', url, payload: { opcion: 1 }, headers: bearer() })).json();
    assert.equal(otra.yaRespondida, true);
    assert.equal(otra.puntos, 0);
    const mal = (await app.inject({ method: 'POST', url, payload: { opcion: 0 }, headers: bearer('u-9', 'Norte') })).json();
    assert.equal(mal.correcta, false);
    assert.equal(mal.respuesta, 1);
    assert.deepEqual((await app.inject('/v1/juegos/ranking')).json().data, [{ region: 'Centro', puntos: 10 }]);
  });

  test('la búsqueda ignora acentos y mayúsculas', async () => {
    const app = await nuevaApp();
    const data = (await app.inject('/v1/buscar?q=REGION%20sur')).json().data;
    assert.deepEqual(data.map((n) => n.id), ['cultura-anterior']);
    assert.equal(data[0].edicion, 'Edición anterior de ejemplo');
    assert.equal((await app.inject('/v1/buscar?q=a')).statusCode, 400);
  });

  test('/v1/yo devuelve al lector con sesión', async () => {
    const app = await nuevaApp();
    assert.equal((await app.inject('/v1/yo')).statusCode, 401);
    assert.deepEqual((await app.inject({ url: '/v1/yo', headers: bearer() })).json(), { id: 'u-7', region: 'Centro', nombre: null });
  });
  });
}
