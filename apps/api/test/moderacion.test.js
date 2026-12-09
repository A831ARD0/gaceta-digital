import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';
import { signToken } from '../src/lib/token.js';
import { motores } from './motores.js';

const SECRETO = 'secreto-de-prueba';
const CLAVE = 'clave-del-panel-de-prueba';
const EJEMPLO = '00000000-0000-4000-8000-000000000001';

const lector = (sub) => {
  const iat = Math.floor(Date.now() / 1000);
  return { authorization: `Bearer ${signToken({ sub, region: 'Norte', iat, exp: iat + 300 }, SECRETO)}` };
};

for (const motor of motores) {
  describe(`moderación (${motor.nombre})`, () => {
    async function nuevaApp(extra = {}) {
      const app = buildApp({ config: { appTokenSecret: SECRETO, panelClave: CLAVE, ...extra }, store: await motor.crear() });
      const { token } = (await app.inject({ method: 'POST', url: '/v1/panel/sesion', payload: { clave: CLAVE } })).json();
      const panel = { authorization: `Bearer ${token}` };
      const comentar = (sub, texto) =>
        app.inject({ method: 'POST', url: '/v1/notas/torneo/comentarios', payload: { texto }, headers: lector(sub) });
      const ver = async (sub) =>
        (await app.inject({ url: '/v1/notas/torneo/comentarios', headers: lector(sub) })).json().data.map((c) => c.texto);
      const total = async () => (await app.inject('/v1/notas/torneo')).json().totalComentarios;
      const cola = async (filtro = 'revisar') => (await app.inject({ url: `/v1/panel/comentarios?filtro=${filtro}`, headers: panel })).json();
      const moderar = (id, estado) => app.inject({ method: 'PATCH', url: `/v1/panel/comentarios/${id}`, payload: { estado }, headers: panel });
      const reportar = (id, sub) => app.inject({ method: 'POST', url: `/v1/comentarios/${id}/reportes`, headers: lector(sub) });
      return { app, panel, comentar, ver, total, cola, moderar, reportar };
    }

    test('con moderación posterior el comentario se publica al enviarse', async () => {
      const { comentar, ver, total, cola } = await nuevaApp();
      const res = await comentar('ana', 'Felicidades al equipo');
      assert.equal(res.json().estado, 'publicado');
      assert.deepEqual(await ver('beto'), ['Felicidades al equipo']);
      assert.equal(await total(), 1);
      assert.equal((await cola()).data.length, 0);
    });

    test('con moderación previa espera la aprobación y solo su autor lo ve', async () => {
      const { comentar, ver, total, cola, moderar } = await nuevaApp({ moderacion: 'previa' });
      const { id, estado } = (await comentar('ana', 'Pendiente de revisar')).json();
      assert.equal(estado, 'pendiente');
      assert.deepEqual(await ver('ana'), ['Pendiente de revisar']);
      assert.deepEqual(await ver('beto'), []);
      assert.equal(await total(), 0);

      const pendientes = await cola();
      assert.equal(pendientes.moderacion, 'previa');
      assert.deepEqual(pendientes.conteo, { pendientes: 1, reportados: 0 });
      assert.equal(pendientes.data[0].nota, 'Torneo deportivo anual');

      const aprobado = await moderar(id, 'publicado');
      assert.equal(aprobado.statusCode, 200);
      assert.ok(aprobado.json().moderadoEn);
      assert.deepEqual(await ver('beto'), ['Pendiente de revisar']);
      assert.equal(await total(), 1);
      assert.equal((await cola()).data.length, 0);
    });

    test('los reportes llevan el comentario a revisión y lo ocultan al llegar al umbral', async () => {
      const { comentar, ver, cola, moderar, reportar, total } = await nuevaApp({ reportesParaOcultar: 2 });
      const { id } = (await comentar('ana', 'Comentario polémico')).json();

      assert.equal((await reportar(id, 'ana')).statusCode, 400); // el propio
      assert.equal((await reportar(id, 'beto')).statusCode, 200);
      assert.equal((await reportar(id, 'beto')).statusCode, 200); // repetido no suma
      let revisar = await cola();
      assert.deepEqual(revisar.conteo, { pendientes: 0, reportados: 1 });
      assert.equal(revisar.data[0].reportes, 1);
      assert.equal(revisar.data[0].estado, 'publicado');
      assert.deepEqual(await ver('carla'), ['Comentario polémico']);

      await reportar(id, 'carla');
      assert.deepEqual(await ver('dani'), []);
      assert.equal(await total(), 0);
      assert.equal((await cola('ocultos')).data[0].reportes, 2);
      // Ya oculto, no se puede seguir reportando.
      assert.equal((await reportar(id, 'dani')).statusCode, 404);

      // El panel lo revisa y lo vuelve a publicar: los reportes quedan resueltos.
      await moderar(id, 'publicado');
      assert.deepEqual(await ver('dani'), ['Comentario polémico']);
      revisar = await cola();
      assert.equal(revisar.data.length, 0);
      assert.deepEqual(revisar.conteo, { pendientes: 0, reportados: 0 });
    });

    test('con umbral 0 los reportes nunca ocultan solos', async () => {
      const { comentar, ver, reportar } = await nuevaApp({ reportesParaOcultar: 0 });
      const { id } = (await comentar('ana', 'Sigue visible')).json();
      for (const sub of ['b', 'c', 'd', 'e']) await reportar(id, sub);
      assert.deepEqual(await ver('f'), ['Sigue visible']);
    });

    test('el panel oculta comentarios y lista por filtro', async () => {
      const { app, cola, moderar } = await nuevaApp();
      assert.equal((await app.inject('/v1/notas/mensaje-editorial')).json().totalComentarios, 1);
      assert.equal((await moderar(EJEMPLO, 'oculto')).json().estado, 'oculto');
      assert.equal((await app.inject('/v1/notas/mensaje-editorial')).json().totalComentarios, 0);
      const lista = await app.inject({ url: '/v1/notas/mensaje-editorial/comentarios', headers: lector('usuario-1') });
      assert.deepEqual(lista.json().data, []); // ni su autor lo ve
      assert.equal((await cola('ocultos')).data[0].id, EJEMPLO);
      assert.equal((await cola('publicados')).data.length, 0);
      assert.equal((await cola('todos')).data.length, 1);
    });

    test('reportar y moderar validan sesión y datos', async () => {
      const { app, panel, reportar, moderar } = await nuevaApp();
      assert.equal((await app.inject({ method: 'POST', url: `/v1/comentarios/${EJEMPLO}/reportes` })).statusCode, 401);
      assert.equal((await reportar('no-es-uuid', 'b')).statusCode, 404);
      const inexistente = await reportar('00000000-0000-4000-8000-000000000999', 'b');
      assert.equal(inexistente.statusCode, 404);
      assert.equal(inexistente.json().error, 'Comentario no encontrado');
      assert.equal((await app.inject({ url: '/v1/panel/comentarios' })).statusCode, 401);
      assert.equal((await moderar(EJEMPLO, 'borrado')).statusCode, 400);
      assert.equal((await moderar('00000000-0000-4000-8000-000000000999', 'oculto')).statusCode, 404);
      assert.equal((await app.inject({ url: '/v1/panel/comentarios?filtro=raro', headers: panel })).json().filtro, 'revisar');
    });
  });
}
