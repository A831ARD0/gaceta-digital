import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { signToken, verifyToken } from './token.js';

// Sesión del panel editorial. La clave se define en PANEL_CLAVE; la sesión dura 8 horas
// y se firma con una llave derivada de esa clave: al cambiarla, todas las sesiones caducan.
export const DURACION_SESION = 8 * 60 * 60;
const MIN_CLAVE = 12;
const CLAVES_DE_EJEMPLO = new Set(['cambia-esta-clave']);

export const clavePanelValida = (clave) =>
  typeof clave === 'string' && clave.length >= MIN_CLAVE && !CLAVES_DE_EJEMPLO.has(clave);

const llaveFirma = (clave) => createHmac('sha256', 'gaceta-panel-sesion').update(clave).digest('hex');
const resumen = (texto) => createHash('sha256').update(String(texto)).digest();

export function claveCorrecta(dada, clave) {
  return typeof dada === 'string' && timingSafeEqual(resumen(dada), resumen(clave));
}

export function emitirSesion(clave, ahora = Math.floor(Date.now() / 1000)) {
  const exp = ahora + DURACION_SESION;
  return { token: signToken({ sub: 'editor', rol: 'editor', iat: ahora, exp }, llaveFirma(clave)), expira: exp };
}

export function esEditor(request, clave) {
  if (!clavePanelValida(clave)) return false;
  const match = (request.headers.authorization ?? '').match(/^Bearer\s+(.+)$/i);
  if (!match) return false;
  return verifyToken(match[1], llaveFirma(clave), undefined, { maxTtl: DURACION_SESION })?.id === 'editor';
}
