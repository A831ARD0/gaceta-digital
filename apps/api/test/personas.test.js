import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';
import { signToken } from '../src/lib/token.js';
import { motores } from './motores.js';

const SECRETO = 'secreto-de-prueba';
const CLAVE = 'clave-del-panel-de-prueba';

const lector = (sub, nombre) => {
  const iat = Math.floor(Date.now() / 1000);
  return { authorization: `Bearer ${signToken({ sub, nombre, region: 'Sur', iat, exp: iat + 300 }, SECRETO)}` };
};

for (const motor of motores) {
  describe(`nombres de autores (${motor.nombre})`, () => {
    async function nuevaApp() {
      const app = buildApp({ config: { appTokenSecret: SECRETO, panelClave: CLAVE }, store: await motor.crear() });
      const { token } = (await app.inject({ method: 'POST', url: '/v1/panel/sesion', payload: { clave: CLAVE } })).json();
      const panel = { authorization: `Bearer ${token}` };
      const importar = (personas, reemplazar) =>
        app.inject({ method: 'POST', url: '/v1/panel/personas', payload: { personas, reemplazar }, headers: panel });
      const nombres = async () =>
        (await app.inject({ url: '/v1/notas/torneo/comentarios', headers: lector('quien-lee') })).json().data.map((c) => c.autorNombre);
      return { app, panel, importar, nombres };
    }

    test('usa el nombre del token y, si existe, el del directorio', async () => {
      const { app, importar, nombres } = await nuevaApp();
      const comentar = (sub, nombre) =>
        app.inject({ method: 'POST', url: '/v1/notas/torneo/comentarios', payload: { texto: 'Hola' }, headers: lector(sub, nombre) });
      const r = await comentar('e-1', 'Ana del token');
      assert.equal(r.json().autorNombre, 'Ana del token');
      await comentar('e-2');
      assert.deepEqual(await nombres(), ['Ana del token', null]);

      const res = await importar([
        { id: 'e-1', nombre: 'Ana López', region: 'Norte' },
        { id: 'e-2', nombre: 'Beto Ruiz' },
      ]);
      assert.deepEqual(res.json(), { guardadas: 2, borradas: 0, total: 2 });
      assert.deepEqual(await nombres(), ['Ana López', 'Beto Ruiz']);

      // /v1/yo también da el nombre del directorio.
      assert.equal((await app.inject({ url: '/v1/yo', headers: lector('e-1', 'Otro') })).json().nombre, 'Ana López');
      assert.equal((await app.inject({ url: '/v1/yo', headers: lector('e-9', 'Solo token') })).json().nombre, 'Solo token');
    });

    test('reemplazar borra a quien ya no viene; los repetidos se quedan con la última fila', async () => {
      const { app, panel, importar } = await nuevaApp();
      await importar([{ id: 'a', nombre: 'Uno' }, { id: 'b', nombre: 'Dos' }]);
      const res = await importar([{ id: 'b', nombre: 'Dos viejo' }, { id: 'c', nombre: 'Tres' }, { id: 'b', nombre: 'Dos nuevo' }], true);
      assert.deepEqual(res.json(), { guardadas: 2, borradas: 1, total: 2 });
      const lista = (await app.inject({ url: '/v1/panel/personas', headers: panel })).json();
      assert.equal(lista.total, 2);
      assert.deepEqual(lista.data.map((p) => p.nombre), ['Dos nuevo', 'Tres']);
      const busqueda = (await app.inject({ url: '/v1/panel/personas?q=tres', headers: panel })).json();
      assert.deepEqual(busqueda.data.map((p) => p.id), ['c']);
    });

    test('valida el directorio y requiere sesión del panel', async () => {
      const { app, importar } = await nuevaApp();
      assert.equal((await app.inject({ method: 'POST', url: '/v1/panel/personas', payload: { personas: [] } })).statusCode, 401);
      assert.equal((await importar([])).statusCode, 400);
      const mala = await importar([{ id: 'a', nombre: 'Bien' }, { id: 'b', nombre: '' }]);
      assert.equal(mala.statusCode, 400);
      assert.match(mala.json().error, /^Fila 2:/);
    });
  });
}
