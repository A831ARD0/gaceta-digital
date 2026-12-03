import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generarSopa, palabraEntre, celdasEntre, limpiar } from '../src/sopa.js';
import { leerRuta, pestanaDe } from '../src/rutas.js';
import { mergeConfig } from '../src/config.js';
import { createApi, ErrorApi } from '../src/api.js';

const PALABRAS = ['GACETA', 'TORNEO', 'FAMILIA', 'SALUD', 'CULTURA', 'EQUIPO'];

test('sopa: coloca todas las palabras y es igual para todos', () => {
  const a = generarSopa(PALABRAS, { semilla: 'sopa-1' });
  const b = generarSopa(PALABRAS, { semilla: 'sopa-1' });
  assert.deepEqual(a.celdas, b.celdas);
  assert.equal(a.ubicaciones.length, PALABRAS.length);
  for (const u of a.ubicaciones) {
    assert.equal(palabraEntre(a, u.inicio, u.fin), u.palabra);
    assert.equal(palabraEntre(a, u.fin, u.inicio), u.palabra, 'también al revés');
  }
  assert.ok(a.celdas.flat().every((l) => /^[A-ZÑ]$/.test(l)));
});

test('sopa: solo acepta líneas rectas', () => {
  assert.equal(celdasEntre([0, 0], [1, 2]), null);
  assert.deepEqual(celdasEntre([2, 2], [0, 0]), [[2, 2], [1, 1], [0, 0]]);
  assert.deepEqual(celdasEntre([0, 3], [0, 1]), [[0, 3], [0, 2], [0, 1]]);
});

test('sopa: limpia acentos pero conserva la Ñ', () => {
  assert.equal(limpiar('Niñez'), 'NIÑEZ');
  assert.equal(limpiar('Educación física'), 'EDUCACIONFISICA');
});

test('rutas: reconoce las pantallas', () => {
  assert.equal(leerRuta('/').vista, 'inicio');
  assert.equal(leerRuta('/revista', '?edicion=ed-1').params.get('edicion'), 'ed-1');
  assert.deepEqual([leerRuta('/nota/torneo').vista, leerRuta('/nota/torneo').id], ['nota', 'torneo']);
  assert.equal(leerRuta('/juegos').vista, 'juegos');
  assert.equal(leerRuta('/archivo/').vista, 'archivo');
  assert.equal(leerRuta('/otra').vista, 'no-encontrada');
  assert.equal(leerRuta('/nota').vista, 'no-encontrada');
  assert.equal(pestanaDe('nota'), 'inicio');
});

test('config: loginUrl solo acepta http(s) o rutas propias', () => {
  assert.equal(mergeConfig({ loginUrl: 'https://login.ejemplo.org/entrar' }).loginUrl, 'https://login.ejemplo.org/entrar');
  assert.equal(mergeConfig({ loginUrl: '/entrar' }).loginUrl, '/entrar');
  assert.equal(mergeConfig({ loginUrl: 'javascript:alert(1)' }).loginUrl, '');
  assert.equal(mergeConfig({ loginUrl: '//otro.sitio' }).loginUrl, '');
});

test('api: los errores traen el estado y el mensaje del servidor', async () => {
  const api = createApi({
    sesion: { token: null },
    fetchFn: async () => ({ ok: false, status: 401, json: async () => ({ error: 'Inicia sesión' }) }),
  });
  await assert.rejects(api.comentarios('x'), (err) => err instanceof ErrorApi && err.status === 401 && err.message === 'Inicia sesión');
  assert.equal(await api.yo(), null);
});

test('api: codifica los identificadores en la ruta', async () => {
  const urls = [];
  const api = createApi({ fetchFn: async (url) => (urls.push(url), { ok: true, json: async () => ({ data: [] }) }) });
  await api.notas('ed/1');
  await api.buscar('región sur');
  assert.deepEqual(urls, ['/v1/ediciones/ed%2F1/notas', '/v1/buscar?q=regi%C3%B3n%20sur']);
});
