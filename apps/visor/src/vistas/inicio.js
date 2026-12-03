import { h, fechaLarga } from '../dom.js';
import { cargando, fallo, tarjetaNota } from './comun.js';

export function montar(contenedor, { api, config, ediciones }) {
  document.title = config.pubName;
  const edicion = ediciones[0];
  if (!edicion) {
    contenedor.append(h('h1', { class: 'titulo', tabindex: '-1' }, config.pubName), h('p', { class: 'estado-texto' }, 'Todavía no hay ediciones publicadas.'));
    return;
  }
  const lista = h('section', { class: 'lista', id: 'notas', 'aria-labelledby': 'titulo-notas' },
    h('h2', { id: 'titulo-notas' }, 'En esta edición'),
    cargando('Cargando notas…'),
  );
  contenedor.append(
    h('section', { class: 'portada' },
      h('span', { class: 'chip' }, `Nº ${edicion.numero ?? ''} · ${fechaLarga(edicion.publicadaEn)}`),
      h('h1', { tabindex: '-1' }, edicion.titulo),
      h('div', { class: 'acciones' },
        h('a', { class: 'boton acento', href: '/revista' }, 'Hojear revista'),
        h('a', { class: 'boton tenue', href: '#notas', dataset: { externo: '' } }, 'Leer notas'),
      ),
    ),
    lista,
  );
  api.notas(edicion.id)
    .then((notas) => {
      lista.lastChild.replaceWith(
        notas.length ? h('div', { class: 'tarjetas' }, notas.map(tarjetaNota)) : h('p', { class: 'estado-texto' }, 'Esta edición no tiene notas.'),
      );
    })
    .catch(() => lista.lastChild.replaceWith(fallo()));
}
