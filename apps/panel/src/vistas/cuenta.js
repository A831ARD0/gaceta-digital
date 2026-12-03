import { h } from '../dom.js';
import { campo } from './ediciones.js';

const ROL = { admin: 'Administración', editor: 'Edición', moderador: 'Moderación' };

// Mi cuenta: quién soy, qué puedo hacer y cambiar mi contraseña.
export function montar(raiz, { api, avisar, sesion }) {
  const c = sesion.cuenta ?? {};
  const encabezado = h('div', { class: 'encabezado' }, h('h1', { tabindex: -1 }, 'Mi cuenta'));
  const datos = h('section', { class: 'seccion' },
    h('h2', {}, c.nombre ?? ''),
    h('p', { class: 'tenue' }, c.maestra ? 'Clave del servidor' : `Usuario: ${c.usuario} · Rol: ${ROL[c.rol] ?? c.rol}`),
    !c.permisos?.length ? h('p', {}, 'Tu cuenta no tiene secciones asignadas. Pide a quien administra el panel que revise tu rol.') : null,
  );
  if (c.maestra) {
    raiz.append(encabezado, datos, h('p', {}, 'Crea tu cuenta de administración en ', h('a', { href: '#/usuarios' }, 'Usuarios'), '.'));
    return;
  }

  const actual = h('input', { type: 'password', name: 'actual', required: true, autocomplete: 'current-password' });
  const nueva = h('input', { type: 'password', name: 'nueva', required: true, minlength: 10, maxlength: 200, autocomplete: 'new-password' });
  const repetir = h('input', { type: 'password', name: 'repetir', required: true, autocomplete: 'new-password' });
  const form = h('form', {
    class: 'formulario',
    onsubmit: async (ev) => {
      ev.preventDefault();
      if (nueva.value !== repetir.value) return avisar('Las contraseñas nuevas no coinciden', 'mal');
      const boton = form.querySelector('[type=submit]');
      boton.disabled = true;
      try {
        await api.cambiarContrasena(actual.value, nueva.value);
        form.reset();
        avisar('Contraseña cambiada. Se cerraron tus otras sesiones.');
      } catch (err) {
        avisar(err.message, 'mal');
      } finally {
        boton.disabled = false;
      }
    },
  },
    campo('Contraseña actual', actual),
    h('div', { class: 'fila' },
      campo('Contraseña nueva', nueva, 'Mínimo 10 caracteres.'),
      campo('Repite la contraseña nueva', repetir),
    ),
    h('div', { class: 'acciones' }, h('button', { type: 'submit', class: 'boton' }, 'Cambiar contraseña')),
  );
  raiz.append(encabezado, datos, h('section', { class: 'seccion' }, h('h2', {}, 'Cambiar contraseña'), form));
}
