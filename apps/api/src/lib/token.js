import { createHmac, timingSafeEqual } from 'node:crypto';

// Token de sesión que firma la app móvil de la organización (JWT HS256).
// Claims esperados: sub (id del usuario), region y nombre (opcionales), iat, exp.
// Vida máxima aceptada: 10 minutos, para que un enlace copiado no sirva después.
const MAX_TTL_SECONDS = 600;

const b64url = (buf) => Buffer.from(buf).toString('base64url');

export function signToken(payload, secret) {
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(payload));
  const sig = createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifyToken(token, secret, now = Math.floor(Date.now() / 1000), { maxTtl = MAX_TTL_SECONDS } = {}) {
  if (!secret) throw new Error('APP_TOKEN_SECRET no está configurado');
  const parts = String(token ?? '').split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;

  let head;
  try {
    head = JSON.parse(Buffer.from(header, 'base64url').toString());
  } catch {
    return null;
  }
  if (head.alg !== 'HS256') return null;

  const expected = createHmac('sha256', secret).update(`${header}.${body}`).digest();
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  let claims;
  try {
    claims = JSON.parse(Buffer.from(body, 'base64url').toString());
  } catch {
    return null;
  }
  if (typeof claims.sub !== 'string' || !claims.sub) return null;
  if (typeof claims.exp !== 'number' || claims.exp <= now) return null;
  if (typeof claims.iat !== 'number' || claims.exp - claims.iat > maxTtl) return null;

  // nombre es opcional: la app puede mandarlo para mostrarlo en los comentarios.
  const nombre = typeof claims.nombre === 'string' ? claims.nombre.trim().slice(0, 120) : '';
  return { id: claims.sub, region: claims.region ?? null, nombre: nombre || null };
}
