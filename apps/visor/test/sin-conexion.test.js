import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { actualizarGuardadas, rangoPedido, tipoDePeticion, urlPdf, urlsEdicion } from '../src/sin-conexion/reglas.js';
import { armarServiceWorker } from '../vite.config.js';

const ORIGEN = 'https://gaceta.ejemplo.org';
const tipo = (url, extra = {}) => tipoDePeticion(new URL(url, ORIGEN), { origen: ORIGEN, archivosApp: ['/', '/index.html'], ...extra });

test('solo guarda la lectura pública de la API, nunca datos personales', () => {
  assert.equal(tipo('/nota/abc', { modo: 'navigate' }), 'navegacion');
  assert.equal(tipo('/assets/index-123.js'), 'app');
  assert.equal(tipo('/index.html'), 'app');
  assert.equal(tipo('/config.json'), 'config');
  for (const ruta of ['/v1/ediciones', '/v1/ediciones/ed-1/notas', '/v1/ediciones/ed-1/juegos', '/v1/notas/n-1', '/v1/juegos/ranking']) {
    assert.equal(tipo(ruta), 'datos', ruta);
  }
  for (const ruta of ['/v1/yo', '/v1/notas/n-1/comentarios', '/v1/buscar?q=hola', '/v1/panel/ediciones', '/v1/metricas/visitas', '/v1/ediciones?x=1']) {
    assert.equal(tipo(ruta), null, ruta);
  }
  assert.equal(tipo('/v1/archivos/ediciones/ed-1-abc.pdf'), 'pdf');
  assert.equal(tipo('/ediciones/ejemplo.pdf'), 'pdf');
  assert.equal(tipo('https://otro.org/v1/ediciones'), null);
});

test('reconoce una API en otro dominio o con ruta base', () => {
  const apiBase = 'https://api.ejemplo.org/gaceta';
  assert.equal(tipo('https://api.ejemplo.org/gaceta/v1/notas/n-1', { apiBase }), 'datos');
  assert.equal(tipo('https://api.ejemplo.org/gaceta/v1/archivos/ediciones/a.pdf', { apiBase }), 'pdf');
  assert.equal(tipo('https://api.ejemplo.org/v1/notas/n-1', { apiBase }), null);
  assert.equal(urlPdf('/v1/archivos/ediciones/a.pdf', { apiUrl: apiBase, origen: ORIGEN }), `${apiBase}/v1/archivos/ediciones/a.pdf`);
  assert.equal(urlPdf('/ediciones/ejemplo.pdf', { apiUrl: apiBase, origen: ORIGEN }), `${ORIGEN}/ediciones/ejemplo.pdf`);
  assert.equal(urlPdf('/v1/archivos/ediciones/a.pdf', { apiUrl: '', origen: ORIGEN }), `${ORIGEN}/v1/archivos/ediciones/a.pdf`);
  assert.equal(urlsEdicion(apiBase, 'ed 1').notas, `${apiBase}/v1/ediciones/ed%201/notas`);
});

test('corta los pedazos del PDF que pide PDF.js', () => {
  assert.deepEqual(rangoPedido('bytes=0-99', 1000), { inicio: 0, fin: 99 });
  assert.deepEqual(rangoPedido('bytes=900-', 1000), { inicio: 900, fin: 999 });
  assert.deepEqual(rangoPedido('bytes=950-2000', 1000), { inicio: 950, fin: 999 });
  assert.deepEqual(rangoPedido('bytes=-100', 1000), { inicio: 900, fin: 999 });
  assert.equal(rangoPedido('bytes=1000-', 1000), 'invalido');
  assert.equal(rangoPedido('bytes=50-10', 1000), 'invalido');
  assert.equal(rangoPedido(null, 1000), null);
  assert.equal(rangoPedido('bytes=0-1,5-9', 1000), null); // varios rangos: se sirve completo
});

test('conserva las 3 ediciones más recientes y suelta los PDF que sobran', () => {
  const g = (edicionId, pdfUrl = `${edicionId}.pdf`) => ({ edicionId, pdfUrl });
  let r = actualizarGuardadas([], g('a'));
  r = actualizarGuardadas(r.lista, g('b'));
  r = actualizarGuardadas(r.lista, g('c'));
  assert.deepEqual(r.quitar, []);
  r = actualizarGuardadas(r.lista, g('d'));
  assert.deepEqual(r.lista.map((x) => x.edicionId), ['d', 'c', 'b']);
  assert.deepEqual(r.quitar, ['a.pdf']);
  // Volver a abrir una la sube al frente sin borrar nada.
  r = actualizarGuardadas(r.lista, g('b'));
  assert.deepEqual(r.lista.map((x) => x.edicionId), ['b', 'd', 'c']);
  assert.deepEqual(r.quitar, []);
  // Si la edición cambió de PDF, el anterior sobra.
  r = actualizarGuardadas(r.lista, g('d', 'd-nuevo.pdf'));
  assert.deepEqual(r.quitar, ['d.pdf']);
});

test('el service worker generado es un script válido sin módulos y cambia de versión con los archivos', () => {
  const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url), 'utf8');
  const partes = { reglas: leer('../src/sin-conexion/reglas.js'), sw: leer('../src/sin-conexion/sw.js') };
  const a = armarServiceWorker({ ...partes, archivos: ['/assets/a-1.js', '/index.html'] });
  const b = armarServiceWorker({ ...partes, archivos: ['/assets/a-2.js', '/index.html'] });
  assert.notEqual(a.version, b.version);
  assert.doesNotMatch(a.codigo, /^\s*(export|import)\s/m);
  assert.match(a.codigo, /const ARCHIVOS_APP = \["\/","\/assets\/a-1.js","\/index.html"\]/);
  assert.doesNotThrow(() => new Script(a.codigo));
});
