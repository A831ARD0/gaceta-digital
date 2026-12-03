import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';
import { asegurarAdmin } from '../src/lib/cuentas.js';
import { motores } from './motores.js';

const CLAVE = 'clave-del-panel-de-prueba';
const CONTRA = 'contrasena-de-prueba-1';
const bearer = (token) => ({ authorization: `Bearer ${token}` });

for (const motor of motores) {
  describe(`cuentas del panel (${motor.nombre})`, () => {
    async function nuevaApp() {
      const store = await motor.crear();
      const app = buildApp({ config: { appTokenSecret: 'secreto-de-prueba', panelClave: CLAVE }, store });
      const entrar = (usuario, clave = CONTRA) => app.inject({ method: 'POST', url: '/v1/panel/sesion', payload: { usuario, clave } });
      const token = async (usuario, clave) => {
        const r = await entrar(usuario, clave);
        assert.equal(r.statusCode, 200, r.body);
        return bearer(r.json().token);
      };
      const pedir = (headers, url, method = 'GET', payload) => app.inject({ method, url, headers, payload });
      const crear = (headers, datos) =>
        pedir(headers, '/v1/panel/usuarios', 'POST', { contrasena: CONTRA, nombre: datos.usuario, ...datos });
      return { app, store, entrar, token, pedir, crear };
    }

    test('la clave del servidor solo sirve hasta crear el primer administrador', async () => {
      const { entrar, token, pedir, crear } = await nuevaApp();
      const maestra = await token(undefined, CLAVE);
      const yo = (await pedir(maestra, '/v1/panel/yo')).json();
      assert.equal(yo.maestra, true);
      assert.equal(yo.rol, 'admin');

      const r = await crear(maestra, { usuario: ' Ana.Lopez ', nombre: 'Ana López', rol: 'admin' });
      assert.equal(r.statusCode, 201);
      assert.equal(r.json().usuario, 'ana.lopez');
      assert.equal(r.json().hash, undefined);

      // Ya hay administración: la sesión y la clave del servidor dejan de servir.
      assert.equal((await pedir(maestra, '/v1/panel/yo')).statusCode, 401);
      assert.equal((await entrar(undefined, CLAVE)).statusCode, 401);

      assert.equal((await entrar('ana.lopez', 'otra-contrasena-mala')).statusCode, 401);
      assert.equal((await entrar('nadie', CONTRA)).statusCode, 401);
      const ana = await entrar('ANA.LOPEZ');
      assert.equal(ana.statusCode, 200);
      assert.deepEqual(ana.json().cuenta.permisos, ['ediciones', 'comentarios', 'personas', 'usuarios', 'bitacora', 'metricas']);
      const lista = (await pedir(bearer(ana.json().token), '/v1/panel/usuarios')).json();
      assert.equal(lista.data.length, 1);
      assert.ok(lista.data[0].ultimoAcceso);
      assert.deepEqual(lista.roles.map((x) => x.id), ['admin', 'editor', 'moderador']);
    });

    test('cada rol entra solo a sus secciones', async () => {
      const { token, pedir, crear } = await nuevaApp();
      const maestra = await token(undefined, CLAVE);
      for (const [usuario, rol] of [['edita', 'editor'], ['modera', 'moderador'], ['admin', 'admin']]) {
        assert.equal((await crear(maestra, { usuario, rol })).statusCode, 201);
      }
      const editor = await token('edita');
      const moderador = await token('modera');
      const rutas = ['/v1/panel/ediciones', '/v1/panel/comentarios', '/v1/panel/personas', '/v1/panel/usuarios', '/v1/metricas/visitas'];
      const codigos = async (h) => Promise.all(rutas.map(async (url) => (await pedir(h, url)).statusCode));
      assert.deepEqual(await codigos(editor), [200, 403, 403, 403, 200]);
      assert.deepEqual(await codigos(moderador), [403, 200, 403, 403, 403]);
      assert.deepEqual(await codigos(await token('admin')), [200, 200, 200, 200, 200]);
      // Escribir también respeta el permiso.
      assert.equal((await pedir(moderador, '/v1/panel/ediciones', 'POST', { titulo: 'X', publicadaEn: '2026-12-01' })).statusCode, 403);
      assert.equal((await pedir(editor, '/v1/panel/notas/no-existe', 'PATCH', { titulo: 'X' })).statusCode, 404);
    });

    test('cambiar el rol, desactivar o cambiar la contraseña aplica de inmediato', async () => {
      const { entrar, token, pedir, crear } = await nuevaApp();
      const maestra = await token(undefined, CLAVE);
      await crear(maestra, { usuario: 'jefa', rol: 'admin' });
      const jefa = await token('jefa');
      const beto = (await crear(jefa, { usuario: 'beto', rol: 'moderador' })).json();
      const sesionBeto = await token('beto');

      await pedir(jefa, `/v1/panel/usuarios/${beto.id}`, 'PATCH', { rol: 'editor' });
      assert.equal((await pedir(sesionBeto, '/v1/panel/ediciones')).statusCode, 200);
      assert.equal((await pedir(sesionBeto, '/v1/panel/comentarios')).statusCode, 403);

      await pedir(jefa, `/v1/panel/usuarios/${beto.id}`, 'PATCH', { activo: false });
      assert.equal((await pedir(sesionBeto, '/v1/panel/yo')).statusCode, 401);
      assert.equal((await entrar('beto')).statusCode, 401);

      // Al restablecer la contraseña se cierran las sesiones abiertas.
      await pedir(jefa, `/v1/panel/usuarios/${beto.id}`, 'PATCH', { activo: true });
      const otraSesion = await token('beto');
      const r = await pedir(jefa, `/v1/panel/usuarios/${beto.id}`, 'PATCH', { contrasena: 'una-contrasena-nueva' });
      assert.equal(r.statusCode, 200);
      assert.equal((await pedir(otraSesion, '/v1/panel/yo')).statusCode, 401);
      assert.equal((await entrar('beto')).statusCode, 401);
      const nueva = await token('beto', 'una-contrasena-nueva');

      // Cambiar la propia contraseña: pide la actual y devuelve una sesión nueva.
      assert.equal((await pedir(nueva, '/v1/panel/yo/contrasena', 'PUT', { actual: 'mala-mala-mala', nueva: 'otra-mas-segura-1' })).statusCode, 400);
      assert.equal((await pedir(nueva, '/v1/panel/yo/contrasena', 'PUT', { actual: 'una-contrasena-nueva', nueva: 'corta' })).statusCode, 400);
      const cambio = await pedir(nueva, '/v1/panel/yo/contrasena', 'PUT', { actual: 'una-contrasena-nueva', nueva: 'otra-mas-segura-1' });
      assert.equal(cambio.statusCode, 200);
      assert.equal((await pedir(nueva, '/v1/panel/yo')).statusCode, 401);
      assert.equal((await pedir(bearer(cambio.json().token), '/v1/panel/yo')).json().usuario, 'beto');
      assert.equal((await entrar('beto', 'otra-mas-segura-1')).statusCode, 200);
    });

    test('siempre queda una cuenta de administración y se validan los datos', async () => {
      const { token, pedir, crear } = await nuevaApp();
      const maestra = await token(undefined, CLAVE);
      const ana = (await crear(maestra, { usuario: 'ana', rol: 'admin' })).json();
      const h = await token('ana');
      const cambiar = (id, cambios) => pedir(h, `/v1/panel/usuarios/${id}`, 'PATCH', cambios);
      assert.equal((await cambiar(ana.id, { activo: false })).statusCode, 409);
      assert.equal((await cambiar(ana.id, { rol: 'editor' })).statusCode, 409);
      assert.equal((await crear(h, { usuario: 'ANA', rol: 'editor' })).statusCode, 409);
      assert.equal((await crear(h, { usuario: 'ok', rol: 'editor' })).statusCode, 400); // usuario muy corto
      assert.equal((await crear(h, { usuario: 'josé', rol: 'editor' })).statusCode, 400);
      assert.equal((await crear(h, { usuario: 'luis', rol: 'jefe' })).statusCode, 400);
      assert.equal((await crear(h, { usuario: 'luis', rol: 'editor', contrasena: 'corta' })).statusCode, 400);
      assert.equal((await cambiar('no-es-uuid', { nombre: 'X' })).statusCode, 404);
      assert.equal((await cambiar(ana.id, { activo: 'no' })).statusCode, 400);

      // Con otra cuenta de administración, ya se puede pasar a editor.
      await crear(h, { usuario: 'luis', rol: 'admin' });
      assert.equal((await cambiar(ana.id, { rol: 'editor' })).statusCode, 200);
      assert.equal((await pedir(h, '/v1/panel/usuarios')).statusCode, 403);
    });

    test('el comando de rescate crea o restablece una cuenta de administración', async () => {
      const { store, entrar, token, pedir, crear } = await nuevaApp();
      const primera = await asegurarAdmin(store, { usuario: 'Rescate', nombre: 'Equipo de sistemas', contrasena: CONTRA });
      assert.equal(primera.creada, true);
      assert.equal(primera.cuenta.rol, 'admin');
      const h = await token('rescate');
      await crear(h, { usuario: 'carla', rol: 'admin' });
      await pedir(h, `/v1/panel/usuarios/${primera.cuenta.id}`, 'PATCH', { activo: false });
      assert.equal((await entrar('rescate')).statusCode, 401);

      const segunda = await asegurarAdmin(store, { usuario: 'rescate', contrasena: 'contrasena-restablecida' });
      assert.equal(segunda.creada, false);
      assert.equal(segunda.cuenta.activo, true);
      assert.equal(segunda.cuenta.nombre, 'Equipo de sistemas');
      assert.equal((await entrar('rescate', 'contrasena-restablecida')).statusCode, 200);
      await assert.rejects(asegurarAdmin(store, { usuario: 'x', contrasena: CONTRA }), /usuario/);
    });
  });
}
