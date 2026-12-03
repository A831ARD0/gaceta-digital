import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeConfig, DEFAULTS } from '../src/config.js';
import { tokenDesdeHash } from '../src/sesion.js';
import { textoContador, ordenDeCarga, escalaRender } from '../src/paginas.js';
import { createApi } from '../src/api.js';

test('config: usa valores por defecto y descarta colores inválidos', () => {
  assert.deepEqual(mergeConfig(null), { ...DEFAULTS });
  const c = mergeConfig({ orgName: ' Org ', primary: 'red', accent: '#123456', apiUrl: 'https://api.ejemplo.org/' });
  assert.equal(c.orgName, 'Org');
  assert.equal(c.primary, DEFAULTS.primary);
  assert.equal(c.accent, '#123456');
  assert.equal(c.apiUrl, 'https://api.ejemplo.org');
});

test('sesión: lee el token del fragmento y lo quita', () => {
  assert.deepEqual(tokenDesdeHash('#token=abc.def.ghi'), { token: 'abc.def.ghi', hash: '' });
  assert.deepEqual(tokenDesdeHash('#token=x&p=3'), { token: 'x', hash: '#p=3' });
  assert.deepEqual(tokenDesdeHash(''), { token: null, hash: '' });
});

test('contador en vista simple y doble', () => {
  assert.equal(textoContador(0, 12, 'landscape'), '1 de 12');
  assert.equal(textoContador(1, 12, 'landscape'), '2–3 de 12');
  assert.equal(textoContador(11, 12, 'landscape'), '12 de 12');
  assert.equal(textoContador(4, 12, 'portrait'), '5 de 12');
  assert.equal(textoContador(0, 0, 'portrait'), '');
});

test('orden de carga empieza por la página visible', () => {
  assert.deepEqual(ordenDeCarga(5, 8), [5, 6, 4, 7, 3, 0, 1, 2]);
  assert.deepEqual(ordenDeCarga(0, 3), [0, 1, 2]);
});

test('escala de render limita el tamaño', () => {
  assert.equal(escalaRender(500, 400, 1), 0.8);
  assert.equal(escalaRender(500, 4000, 3), 4); // máximo 1000 px x 2
});

test('api: manda el token si hay sesión y no falla sin conexión', async () => {
  const llamadas = [];
  const api = createApi({
    sesion: { token: 't1' },
    fetchFn: async (url, opts) => {
      llamadas.push({ url, opts });
      throw new Error('sin red');
    },
  });
  await api.evento({ tipo: 'vista', edicionId: 'ed-001' });
  assert.equal(llamadas[0].url, '/v1/eventos');
  assert.equal(llamadas[0].opts.headers.authorization, 'Bearer t1');
});
