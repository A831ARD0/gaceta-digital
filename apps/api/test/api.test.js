import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';
import { signToken } from '../src/lib/token.js';
import { motores } from './motores.js';

const config = { appTokenSecret: 'secreto-de-prueba', panelClave: 'clave-del-panel-de-prueba' };
const bearer = () => {
  const iat = Math.floor(Date.now() / 1000);
  return `Bearer ${signToken({ sub: 'u-7', region: 'Centro', iat, exp: iat + 300 }, config.appTokenSecret)}`;
};

for (const motor of motores) {
  describe(motor.nombre, () => {
  const nuevaApp = async () => buildApp({ config, store: await motor.crear() });

  test('health responde', async () => {
    const app = await nuevaApp();
    const res = await app.inject('/health');
    assert.equal(res.statusCode, 200);
  });

  test('la nota es pública pero solo muestra el conteo de comentarios', async () => {
    const app = await nuevaApp();
    const res = await app.inject('/v1/notas/mensaje-editorial');
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().totalComentarios, 1);
    assert.equal(res.json().comentarios, undefined);
  });

  test('los comentarios requieren sesión', async () => {
    const app = await nuevaApp();
    assert.equal((await app.inject('/v1/notas/mensaje-editorial/comentarios')).statusCode, 401);
    const res = await app.inject({ url: '/v1/notas/mensaje-editorial/comentarios', headers: { authorization: bearer() } });
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().data.length, 1);
  });

  test('registra visitas anónimas e identificadas', async () => {
    const app = await nuevaApp();
    const body = { tipo: 'vista', edicionId: 'ed-001' };
    const anon = await app.inject({ method: 'POST', url: '/v1/eventos', payload: body, headers: { 'x-ciudad': 'Monterrey' } });
    assert.equal(anon.json().identificado, false);
    const ident = await app.inject({ method: 'POST', url: '/v1/eventos', payload: body, headers: { authorization: bearer() } });
    assert.equal(ident.json().identificado, true);
    const sesion = (await app.inject({ method: 'POST', url: '/v1/panel/sesion', payload: { clave: config.panelClave } })).json();
    const m = (await app.inject({ url: '/v1/metricas/visitas', headers: { authorization: `Bearer ${sesion.token}` } })).json();
    assert.equal(m.total, 2);
    assert.equal(m.identificadas, 1);
    assert.equal(m.porCiudad.Monterrey, 1);
  });

  test('reaccionar requiere sesión', async () => {
    const app = await nuevaApp();
    const res = await app.inject({ method: 'POST', url: '/v1/eventos', payload: { tipo: 'reaccion', edicionId: 'ed-001' } });
    assert.equal(res.statusCode, 401);
  });

  test('las ediciones traen la URL del PDF', async () => {
    const app = await nuevaApp();
    const [ed] = (await app.inject('/v1/ediciones')).json().data;
    assert.equal(typeof ed.pdfUrl, 'string');
  });

  test('valida el número de página', async () => {
    const app = await nuevaApp();
    const mal = await app.inject({ method: 'POST', url: '/v1/eventos', payload: { tipo: 'pagina', edicionId: 'ed-001', pagina: -2 } });
    assert.equal(mal.statusCode, 400);
    const bien = await app.inject({ method: 'POST', url: '/v1/eventos', payload: { tipo: 'pagina', edicionId: 'ed-001', pagina: 3 } });
    assert.equal(bien.statusCode, 201);
  });

  test('sin clave configurada, un token cuenta como visita anónima', async () => {
    const app = buildApp({ config: { appTokenSecret: '' } });
    const res = await app.inject({
      method: 'POST',
      url: '/v1/eventos',
      payload: { tipo: 'vista', edicionId: 'ed-001' },
      headers: { authorization: 'Bearer a.b.c' },
    });
    assert.equal(res.statusCode, 201);
    assert.equal(res.json().identificado, false);
  });
  });
}
