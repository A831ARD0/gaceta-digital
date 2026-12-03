import { h } from '../dom.js';
import { crearLibro } from '../libro.js';
import { ahorroDeDatos, disponible, estaGuardada, guardarEdicion, pdfDe } from '../sin-conexion/cliente.js';

// Última página vista de cada edición, para volver donde se quedó al cambiar de pestaña.
const ultimaPagina = new Map();

const iconoLupa = () => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML =
    '<circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M15.5 15.5 21 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
    '<path data-mas d="M10.5 7.5v6M7.5 10.5h6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
  return svg;
};

export function montar(contenedor, { api, config, ediciones }, { params }) {
  const pedida = params.get('edicion');
  const edicion = ediciones.find((e) => e.id === pedida) ?? ediciones[0];
  if (!edicion) {
    contenedor.append(h('p', { class: 'estado-texto' }, 'Todavía no hay ediciones publicadas.'));
    return () => {};
  }
  const paginaPedida = Number.parseInt(params.get('pagina'), 10);
  const inicial = Number.isInteger(paginaPedida) && paginaPedida > 0 ? paginaPedida - 1 : ultimaPagina.get(edicion.id) ?? 0;

  document.title = `${edicion.titulo} · ${config.pubName}`;

  const estado = h('p', { class: 'estado', role: 'status' }, 'Cargando edición…');
  const escenario = h(
    'div',
    { class: 'escenario', 'aria-describedby': 'ayuda-zoom' },
    h('p', { id: 'ayuda-zoom', class: 'sr' }, 'Doble toque o pellizco para acercar. Con zoom, arrastra para mover la vista.'),
    estado,
  );
  const contador = h('span', { class: 'contador', 'aria-live': 'polite' });
  const botonZoom = h('button', { type: 'button', class: 'secundario', 'aria-label': 'Acercar', 'aria-pressed': 'false' }, iconoLupa());
  const botonPantalla = h('button', { type: 'button', class: 'secundario', 'aria-label': 'Pantalla completa' }, '⤢');
  let libro = null;
  const controles = h(
    'div',
    { class: 'controles', role: 'group', 'aria-label': 'Navegación de páginas', hidden: true },
    h('button', { type: 'button', 'aria-label': 'Página anterior', onclick: () => libro?.anterior() }, '‹'),
    contador,
    h('button', { type: 'button', 'aria-label': 'Página siguiente', onclick: () => libro?.siguiente() }, '›'),
    botonZoom,
    botonPantalla,
  );
  // Estado de la lectura sin conexión de esta edición.
  const guardado = h('p', { class: 'guardado', role: 'status', hidden: true });
  contenedor.append(h('h1', { class: 'sr', tabindex: '-1' }, edicion.titulo), escenario, controles, guardado);

  async function guardarSinConexion() {
    if (!disponible() || !activo) return;
    if (await estaGuardada(edicion, config)) {
      if (activo) mostrarGuardado('✓ Disponible sin conexión');
      // Se vuelve a pedir para refrescar notas y juegos; el PDF no se descarga de nuevo.
      if (navigator.onLine) guardarEdicion(edicion, config);
      return;
    }
    if (!navigator.onLine) return;
    if (ahorroDeDatos()) {
      guardado.replaceChildren(
        h('button', { type: 'button', class: 'enlace', onclick: () => descargar() }, 'Guardar para leer sin conexión'),
      );
      guardado.hidden = false;
      return;
    }
    descargar();
  }
  async function descargar() {
    mostrarGuardado('Guardando para leer sin conexión…');
    const ok = await guardarEdicion(edicion, config);
    if (activo) mostrarGuardado(ok ? '✓ Disponible sin conexión' : 'No se pudo guardar para leer sin conexión');
  }
  function mostrarGuardado(texto) {
    guardado.replaceChildren(texto);
    guardado.hidden = false;
  }

  const actualizarBotonZoom = (ampliado) => {
    botonZoom.setAttribute('aria-pressed', String(ampliado));
    botonZoom.setAttribute('aria-label', ampliado ? 'Alejar' : 'Acercar');
    botonZoom.querySelector('[data-mas]').setAttribute('d', ampliado ? 'M7.5 10.5h6' : 'M10.5 7.5v6M7.5 10.5h6');
  };
  botonZoom.addEventListener('click', () => libro?.zoom.alternar());

  if (!document.fullscreenEnabled) botonPantalla.hidden = true;
  botonPantalla.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  });

  const teclas = (ev) => {
    if (ev.target instanceof HTMLInputElement || ev.target instanceof HTMLTextAreaElement) return;
    if (ev.key === 'ArrowRight') libro?.siguiente();
    if (ev.key === 'ArrowLeft') libro?.anterior();
    if (ev.key === '+' || ev.key === '=') libro?.zoom.acercar();
    if (ev.key === '-' || ev.key === 'Escape' || ev.key === '0') libro?.zoom.restablecer();
  };
  document.addEventListener('keydown', teclas);

  let activo = true;
  crearLibro(escenario, pdfDe(edicion, config), {
    paginaInicial: inicial,
    onZoom: ({ ampliado }) => actualizarBotonZoom(ampliado),
    onPagina: ({ indice, texto }) => {
      contador.textContent = texto;
      ultimaPagina.set(edicion.id, indice);
      if (indice > 0) api.evento({ tipo: 'pagina', edicionId: edicion.id, pagina: indice + 1 });
    },
  })
    .then((l) => {
      if (!activo) return l.destruir();
      libro = l;
      estado.hidden = true;
      controles.hidden = false;
      api.evento({ tipo: 'vista', edicionId: edicion.id });
      guardarSinConexion();
    })
    .catch((err) => {
      console.error(err);
      if (activo) {
        estado.textContent = navigator.onLine
          ? 'No se pudo abrir la edición. Revisa tu conexión e inténtalo de nuevo.'
          : 'Esta edición no está guardada en este dispositivo. Conéctate a internet para abrirla.';
      }
    });

  return () => {
    activo = false;
    document.removeEventListener('keydown', teclas);
    libro?.destruir();
  };
}
