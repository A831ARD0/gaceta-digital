import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signToken, verifyToken } from '../src/lib/token.js';

const SECRET = 'secreto-de-prueba';
const now = 1_800_000_000;

test('acepta un token válido', () => {
  const t = signToken({ sub: 'u-1', region: 'Norte', iat: now, exp: now + 300 }, SECRET);
  assert.deepEqual(verifyToken(t, SECRET, now), { id: 'u-1', region: 'Norte', nombre: null });
});

test('lee el nombre opcional del token', () => {
  const t = signToken({ sub: 'u-1', nombre: '  Ana López ', iat: now, exp: now + 300 }, SECRET);
  assert.equal(verifyToken(t, SECRET, now).nombre, 'Ana López');
  const raro = signToken({ sub: 'u-1', nombre: { x: 1 }, iat: now, exp: now + 300 }, SECRET);
  assert.equal(verifyToken(raro, SECRET, now).nombre, null);
});

test('rechaza firma con otra clave', () => {
  const t = signToken({ sub: 'u-1', iat: now, exp: now + 300 }, 'otra');
  assert.equal(verifyToken(t, SECRET, now), null);
});

test('rechaza token vencido', () => {
  const t = signToken({ sub: 'u-1', iat: now - 400, exp: now - 100 }, SECRET);
  assert.equal(verifyToken(t, SECRET, now), null);
});

test('rechaza vida mayor a 10 minutos', () => {
  const t = signToken({ sub: 'u-1', iat: now, exp: now + 3600 }, SECRET);
  assert.equal(verifyToken(t, SECRET, now), null);
});

test('rechaza basura', () => {
  assert.equal(verifyToken('no.es.token', SECRET, now), null);
  assert.equal(verifyToken(undefined, SECRET, now), null);
});
