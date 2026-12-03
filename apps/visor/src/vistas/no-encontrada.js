import { h } from '../dom.js';

export function montar(contenedor, { config }) {
  document.title = `Página no encontrada · ${config.pubName}`;
  contenedor.append(
    h('h1', { class: 'titulo', tabindex: '-1' }, 'No encontramos esta página'),
    h('p', {}, h('a', { href: '/' }, 'Volver al inicio')),
  );
}
