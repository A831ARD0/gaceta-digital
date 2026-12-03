import { h } from '../dom.js';

export function montar(raiz, { api }, alEntrar) {
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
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
          await api.entrar(clave.value);
          alEntrar();
        } catch (err) {
          error.textContent = err.status === 503 ? err.message : err.message || 'No se pudo entrar';
          error.hidden = false;
          clave.select();
        } finally {
          boton.disabled = false;
        }
      },
    },
    h('h1', { tabindex: -1 }, 'Panel editorial'),
    h('p', { class: 'tenue' }, 'Escribe la clave del panel para publicar ediciones, notas y juegos.'),
    h('label', { for: 'clave' }, 'Clave'),
    clave,
    error,
    boton,
  );
  raiz.append(form);
  clave.focus();
}
