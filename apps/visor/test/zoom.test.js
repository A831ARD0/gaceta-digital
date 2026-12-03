import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inicial, limitar, zoomEn, pellizco, acotar, ampliado, ESCALA_MAX } from '../src/zoom.js';
import { visibles, cubeta } from '../src/paginas.js';

test('la escala queda entre 1 y el máximo', () => {
  assert.equal(limitar(0.3), 1);
  assert.equal(limitar(10), ESCALA_MAX);
  assert.equal(limitar(2), 2);
});

test('zoomEn mantiene fijo el punto bajo el dedo', () => {
  const z = zoomEn(inicial(), 2, 100, 50);
  // El punto (100, 50) del contenido sigue en la misma posición de pantalla.
  assert.equal(100 * z.s + z.tx, 100);
  assert.equal(50 * z.s + z.ty, 50);
});

test('pellizco escala por la distancia entre dedos y sigue el punto medio', () => {
  const inicio = { s: 1, tx: 0, ty: 0, distancia: 100, mx: 200, my: 200 };
  const z = pellizco(inicio, 200, 220, 200);
  assert.equal(z.s, 2);
  assert.equal(200 * z.s + z.tx, 220); // el contenido se movió con los dedos
});

test('acotar no deja huecos y vuelve al inicio sin zoom', () => {
  assert.deepEqual(acotar({ s: 2, tx: 50, ty: -900 }, 400, 600), { s: 2, tx: 0, ty: -600 });
  assert.deepEqual(acotar({ s: 1, tx: -30, ty: 10 }, 400, 600), inicial());
  assert.equal(ampliado({ s: 1.005 }), false);
  assert.equal(ampliado({ s: 1.5 }), true);
});

test('detecta las páginas visibles de StPageFlip', () => {
  const paginas = [
    { clase: 'pagina stf__item --hard --right', display: 'none' },
    { clase: 'pagina stf__item --soft --left', display: 'block' },
    { clase: 'pagina stf__item --soft --right', display: 'block' },
    { clase: 'pagina stf__item --soft', display: 'none' },
  ];
  assert.deepEqual(visibles(paginas), [1, 2]);
});

test('cubeta agrupa anchos parecidos', () => {
  assert.equal(cubeta(1001), 1250);
  assert.equal(cubeta(1250), 1250);
});
