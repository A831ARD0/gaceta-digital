import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { signToken, verifyToken } from './token.js';

// Sesiones del panel editorial.
// Cada persona entra con su usuario y contraseña; su rol decide qué secciones ve.
// PANEL_CLAVE firma las sesiones (al cambiarla, todas caducan) y sirve para entrar
// solo mientras no exista ningún administrador activo: así se crea el primero.
export const DURACION_SESION = 8 * 60 * 60;
const MIN_CLAVE = 12;
const CLAVES_DE_EJEMPLO = new Set(['cambia-esta-clave']);
export const MAESTRA = 'maestra';

export const ROLES = Object.freeze({
  admin: Object.freeze(['ediciones', 'comentarios', 'personas', 'usuarios', 'bitacora', 'metricas']),
  editor: Object.freeze(['ediciones', 'metricas']),
  moderador: Object.freeze(['comentarios']),
});
export const NOMBRES_ROL = Object.freeze({ admin: 'Administración', editor: 'Edición', moderador: 'Moderación' });
export const MIN_CONTRASENA = 10;

export const clavePanelValida = (clave) =>
  typeof clave === 'string' && clave.length >= MIN_CLAVE && !CLAVES_DE_EJEMPLO.has(clave);

const llaveFirma = (clave) => createHmac('sha256', 'gaceta-panel-sesion').update(clave).digest('hex');
const resumen = (texto) => createHash('sha256').update(String(texto)).digest();

export function claveCorrecta(dada, clave) {
  return typeof dada === 'string' && timingSafeEqual(resumen(dada), resumen(clave));
}

// ---- Contraseñas (scrypt con sal aleatoria) ----
const scryptAsync = promisify(scrypt);
const PARAMS = { N: 16384, r: 8, p: 1 };
const LARGO = 32;

export async function hashContrasena(contrasena) {
  const sal = randomBytes(16);
  const hash = await scryptAsync(contrasena.normalize('NFC'), sal, LARGO, PARAMS);
  return `scrypt$${PARAMS.N}$${PARAMS.r}$${PARAMS.p}$${sal.toString('base64url')}$${hash.toString('base64url')}`;
}

// Hash de relleno: si el usuario no existe se compara igual, para no delatarlo por el tiempo.
const RELLENO = hashContrasena(randomBytes(12).toString('hex'));

export async function contrasenaCorrecta(contrasena, guardado) {
  if (typeof contrasena !== 'string') return false;
  const [tipo, N, r, p, sal, hash] = String(guardado ?? (await RELLENO)).split('$');
  if (tipo !== 'scrypt' || !hash) return false;
  const esperado = Buffer.from(hash, 'base64url');
  const dado = await scryptAsync(contrasena.normalize('NFC'), Buffer.from(sal, 'base64url'), esperado.length, {
    N: Number(N),
    r: Number(r),
    p: Number(p),
  });
  return guardado != null && timingSafeEqual(dado, esperado);
}

// ---- Tokens de sesión ----
// `v` es la versión de la cuenta: al cambiar la contraseña sube y las sesiones viejas dejan de valer.
export function emitirSesion(clave, { sub, v = 0 }, ahora = Math.floor(Date.now() / 1000)) {
  const exp = ahora + DURACION_SESION;
  return { token: signToken({ sub, v, iat: ahora, exp }, llaveFirma(clave)), expira: exp };
}

function leerSesion(request, clave) {
  if (!clavePanelValida(clave)) return null;
  const match = (request.headers.authorization ?? '').match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const valido = verifyToken(match[1], llaveFirma(clave), undefined, { maxTtl: DURACION_SESION });
  if (!valido) return null;
  const { v } = JSON.parse(Buffer.from(match[1].split('.')[1], 'base64url').toString());
  return { sub: valido.id, v };
}

export const vistaCuenta = (u) => ({
  id: u.id,
  usuario: u.usuario,
  nombre: u.nombre,
  rol: u.rol,
  permisos: ROLES[u.rol] ?? [],
  maestra: u.id === MAESTRA,
});

const CUENTA_MAESTRA = { id: MAESTRA, usuario: null, nombre: 'Clave del servidor', rol: 'admin' };

// Devuelve la cuenta de la sesión, o null si no hay sesión válida.
// La cuenta y su rol se leen en cada petición: desactivar a alguien o cambiarle el rol aplica de inmediato.
export async function cuentaPanel(request, { store, config }) {
  const sesion = leerSesion(request, config.panelClave);
  if (!sesion) return null;
  if (sesion.sub === MAESTRA) {
    return (await store.contarAdminsActivos()) === 0 ? vistaCuenta(CUENTA_MAESTRA) : null;
  }
  const u = await store.getUsuarioPanel(sesion.sub);
  if (!u || !u.activo || u.version !== sesion.v || !ROLES[u.rol]) return null;
  return vistaCuenta(u);
}
