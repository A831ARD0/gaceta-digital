import { randomUUID } from 'node:crypto';
import { MIN_CONTRASENA, hashContrasena } from './panel-auth.js';
import { ErrorValidacion } from './validar.js';

// Reglas de las cuentas del panel, compartidas por las rutas y el comando de rescate.
const USUARIO = /^[a-z0-9._@-]{3,60}$/;

export function usuarioValido(valor) {
  const u = String(valor ?? '').trim().toLowerCase();
  if (!USUARIO.test(u)) {
    throw new ErrorValidacion('El usuario debe tener de 3 a 60 caracteres: letras sin acentos, números, punto, guion, guion bajo o @');
  }
  return u;
}

// La contraseña se valida tal cual: no se recortan espacios ni se cambia.
export function contrasenaValida(valor, etiqueta = 'La contraseña') {
  if (typeof valor !== 'string' || valor.length < MIN_CONTRASENA) {
    throw new ErrorValidacion(`${etiqueta} debe tener al menos ${MIN_CONTRASENA} caracteres`);
  }
  if (valor.length > 200) throw new ErrorValidacion(`${etiqueta} es demasiado larga`);
  return valor;
}

// Crea una cuenta de administración o, si el usuario ya existe, la reactiva como
// administración con la contraseña nueva (sus sesiones abiertas se cierran).
export async function asegurarAdmin(store, { usuario, nombre, contrasena }) {
  const u = usuarioValido(usuario);
  const hash = await hashContrasena(contrasenaValida(contrasena));
  const existente = await store.buscarUsuarioPanel(u);
  if (existente) {
    const cuenta = await store.actualizarUsuarioPanel(existente.id, { rol: 'admin', activo: true, hash, ...(nombre ? { nombre } : {}) });
    return { cuenta, creada: false };
  }
  const limpio = String(nombre ?? '').trim().slice(0, 120) || u;
  return { cuenta: await store.crearUsuarioPanel({ id: randomUUID(), usuario: u, nombre: limpio, rol: 'admin', hash }), creada: true };
}
