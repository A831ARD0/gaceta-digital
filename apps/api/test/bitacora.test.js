import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import { buildApp } from '../src/app.js';
import rutasPanel from '../src/routes/panel.js';
import { createMemoryStore } from '../src/lib/store.js';
import { motores } from './motores.js';
import { conservarBitacora } from '../src/lib/bitacora.js';

const CLAVE = 'clave-del-panel-de-prueba';
const CONTRA = 'contrasena-de-prueba-1';
const bearer = (token) => ({ authorization: `Bearer ${token}` });

for (const motor of motores) {
  describe(`bitácora (${motor.nombre})`, () => {
    async function preparar() {
      const store = await motor.crear();
      const app = buildApp({ config: { appTokenSecret: 'secreto-de-prueba', panelClave: CLAVE }, store });
      const pedir = (headers, url, method = 'GET', payload) => app.inject({ method, url, headers, payload });
      const entrar = async (usuario, clave) => {
        const r = await app.inject({ method: 'POST', url: '/v1/panel/sesion', payload: { usuario, clave } });
        assert.equal(r.statusCode, 200, r.body);
        return bearer(r.json().token);
      };
      const maestra = await entrar(undefined, CLAVE);
      const ana = (await pedir(maestra, '/v1/panel/usuarios', 'POST', { usuario: 'ana', nombre: 'Ana López', rol: 'admin', contrasena: CONTRA })).json();
      const admin = await entrar('ana', CONTRA);
      await pedir(admin, '/v1/panel/usuarios', 'POST', { usuario: 'edita', nombre: 'Eli Edita', rol: 'editor', contrasena: CONTRA });
      const editor = await entrar('edita', CONTRA);
      const leer = async (query = '') => (await pedir(admin, `/v1/panel/bitacora${query}`)).json();
      return { app, store, pedir, entrar, admin, editor, ana, leer };
    }

    test('registra quién hizo cada cambio, sin guardar contraseñas', async () => {
      const { pedir, admin, editor, leer } = await preparar();
      const ed = (await pedir(editor, '/v1/panel/ediciones', 'POST', { titulo: 'Edición de marzo', publicadaEn: '2027-03-01' })).json();
      const nota = (await pedir(editor, `/v1/panel/ediciones/${ed.id}/notas`, 'POST', { titulo: 'Nota uno', cuerpo: 'Texto secreto de la nota' })).json();
      await pedir(editor, `/v1/panel/notas/${nota.id}`, 'PATCH', { resumen: 'Otro resumen' });
      await pedir(editor, `/v1/panel/notas/${nota.id}`, 'DELETE');
      // Lo que falla no se registra.
      assert.equal((await pedir(editor, `/v1/panel/ediciones/${ed.id}`, 'PATCH', { estado: 'publicada' })).statusCode, 409);
      await pedir(editor, `/v1/panel/ediciones/${ed.id}`, 'DELETE');
      await pedir(admin, '/v1/panel/comentarios/00000000-0000-4000-8000-000000000001', 'PATCH', { estado: 'oculto' });

      const { data } = await leer();
      const recientes = data.slice(0, 6).map((b) => [b.cuentaNombre, b.accion, b.titulo]);
      assert.deepEqual(recientes, [
        ['Ana López', 'comentario.ocultar', 'Mensaje editorial'],
        ['Eli Edita', 'edicion.borrar', 'Edición de marzo'],
        ['Eli Edita', 'nota.borrar', 'Nota uno'],
        ['Eli Edita', 'nota.editar', 'Nota uno'],
        ['Eli Edita', 'nota.crear', 'Nota uno'],
        ['Eli Edita', 'edicion.crear', 'Edición de marzo'],
      ]);
      assert.deepEqual(data[3].detalle, { edicionId: ed.id, campos: ['resumen'] });
      assert.equal(data[2].detalle.edicionId, ed.id);
      assert.ok(data[0].fecha);
      // Del comentario queda quién lo escribió y en qué nota, nunca su texto.
      assert.equal(data[0].detalle.notaId, 'mensaje-editorial');
      assert.ok(data[0].detalle.autor);
      assert.doesNotMatch(JSON.stringify(data[0]), /Comentario de ejemplo/);

      // Las altas y entradas también quedan; nunca el texto de una contraseña ni de la nota.
      const acciones = data.map((b) => b.accion);
      assert.ok(acciones.includes('usuario.crear'));
      assert.ok(acciones.includes('sesion.entrar'));
      const todo = JSON.stringify(data);
      assert.ok(!todo.includes(CONTRA));
      assert.ok(!todo.includes('Texto secreto'));
      assert.ok(!todo.includes('scrypt'));
    });

    test('registra los intentos fallidos de entrar y los cambios de cuentas', async () => {
      const { app, pedir, admin, ana, leer } = await preparar();
      await app.inject({ method: 'POST', url: '/v1/panel/sesion', payload: { usuario: 'Ana', clave: 'no-es-esta-clave' } });
      const edita = (await leer('?tipo=usuario')).data.find((b) => b.titulo.startsWith('Eli'));
      await pedir(admin, `/v1/panel/usuarios/${edita.objetoId}`, 'PATCH', { rol: 'moderador', contrasena: 'contrasena-nueva-123' });

      const fallo = (await leer('?tipo=sesion')).data.find((b) => b.accion === 'sesion.fallo');
      assert.equal(fallo.titulo, 'ana');
      assert.equal(fallo.cuentaId, null);
      assert.ok(fallo.detalle.ip);
      const cambio = (await leer('?tipo=usuario')).data[0];
      assert.equal(cambio.accion, 'usuario.editar');
      assert.deepEqual(cambio.detalle, { rol: 'moderador', contrasena: true });
      assert.ok(!JSON.stringify(cambio).includes('contrasena-nueva-123'));

      // Filtrar por cuenta: solo lo que hizo Ana.
      const deAna = (await leer(`?cuenta=${ana.id}`)).data;
      assert.ok(deAna.length > 0 && deAna.every((b) => b.cuentaId === ana.id));
    });

    test('pagina de 50 en 50 y solo la ve administración', async () => {
      const { pedir, admin, editor, leer } = await preparar();
      const ed = (await pedir(admin, '/v1/panel/ediciones', 'POST', { titulo: 'Muchas notas', publicadaEn: '2027-01-01' })).json();
      for (let i = 0; i < 55; i++) await pedir(admin, `/v1/panel/ediciones/${ed.id}/notas`, 'POST', { titulo: `Nota ${i}` });
      const primera = await leer('?tipo=nota');
      assert.equal(primera.data.length, 50);
      assert.equal(primera.data[0].titulo, 'Nota 54');
      const segunda = await leer(`?tipo=nota&antes=${primera.siguiente}`);
      assert.deepEqual(segunda.data.map((b) => b.titulo), ['Nota 4', 'Nota 3', 'Nota 2', 'Nota 1', 'Nota 0']);
      assert.equal(segunda.siguiente, null);
      assert.equal((await pedir(editor, '/v1/panel/bitacora')).statusCode, 403);
    });

    test('se conserva un año y lo más viejo se borra solo', async () => {
      const { store, leer } = await preparar();
      const r = await leer();
      assert.equal(r.conservarDias, 365);
      const total = r.data.length;
      assert.ok(total > 0);
      const DIA = 24 * 60 * 60 * 1000;
      const sinLog = { info() {}, error() {} };
      // Hoy no hay nada de hace más de un año.
      const hoy = conservarBitacora({ store, dias: 365, log: sinLog });
      assert.equal(await hoy.primera, 0);
      hoy();
      assert.equal((await leer()).data.length, total);
      // Un año y un día después, todo lo de hoy ya sobra.
      const despues = conservarBitacora({ store, dias: 365, log: sinLog, ahora: () => Date.now() + 366 * DIA });
      assert.equal(await despues.primera, total);
      despues();
      assert.equal((await leer()).data.length, 0);
      // Con 0 días no se borra nunca.
      assert.equal(conservarBitacora({ store, dias: 0 }).primera, undefined);
    });
  });
}

test('una ruta del panel que cambia datos sin entrada en la bitácora impide arrancar', async () => {
  const app = Fastify();
  const arrancar = async () => {
    await app.register(async (panel) => {
      await rutasPanel(panel, { store: createMemoryStore(), config: { panelClave: CLAVE } });
      panel.post('/v1/panel/nueva-cosa', async () => ({}));
    });
    await app.ready();
  };
  await assert.rejects(arrancar, /POST \/v1\/panel\/nueva-cosa no está descrita/);
});
