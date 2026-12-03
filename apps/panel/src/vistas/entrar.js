import { h } from '../dom.js';

export function montar(raiz, { api }, alEntrar) {
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
  const usuario = h('input', { name: 'usuario', id: 'usuario', autocomplete: 'username', autocapitalize: 'none', spellcheck: false });
  const clave = h('input', { type: 'password', name: 'clave', id: 'clave', required: true, autocomplete: 'current-password' });
  const boton = h('button', { type: 'submit', class: 'boton' }, 'Entrar');

  const form = h(
    'form',
    {
      class: 'tarjeta entrar',
      onsubmit: async (ev) => {
        ev.preventDefault();
        boton.disabled = true;
        error.hidden = true;
        try {
          await api.entrar(usuario.value.trim(), clave.value);
          alEntrar();
        } catch (err) {
          error.textContent = err.message || 'No se pudo entrar';
          error.hidden = false;
          clave.select();
        } finally {
          boton.disabled = false;
        }
      },
    },
    h('h1', { tabindex: -1 }, 'Panel editorial'),
    h('p', { class: 'tenue' }, 'Entra con tu usuario y contraseña.'),
    h('label', { for: 'usuario' }, 'Usuario'),
    usuario,
    h('label', { for: 'clave' }, 'Contraseña'),
    clave,
    error,
    boton,
    h('details', { class: 'tenue ayuda' },
      h('summary', {}, '¿Primera vez?'),
      h('p', {}, 'Mientras no exista ninguna cuenta de administración, deja el usuario vacío y escribe la clave del servidor (PANEL_CLAVE) para crear la primera.'),
    ),
  );
  raiz.append(form);
  usuario.focus();
}
