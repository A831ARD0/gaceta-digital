import { loadConfig } from './config.js';
import { createSesion } from './sesion.js';
import { createApi } from './api.js';
import { crearLibro } from './libro.js';

const $ = (sel) => document.querySelector(sel);

const config = await loadConfig();
const sesion = createSesion(window);
const api = createApi({ base: config.apiUrl, sesion });

// Marca de la instancia (configurable, sin marca fija en el producto).
document.documentElement.style.setProperty('--primario', config.primary);
document.documentElement.style.setProperty('--acento', config.accent);
document.querySelector('meta[name="theme-color"]').content = config.primary;
$('[data-org]').textContent = config.orgName;
$('[data-pub]').textContent = config.pubName;

const estado = $('[data-estado]');
const controles = $('[data-controles]');
const selector = $('[data-ediciones]');
let libro = null;
let edicionActual = null;

function mostrarError(texto) {
  estado.textContent = texto;
  estado.hidden = false;
  controles.hidden = true;
}

async function abrir(edicion) {
  edicionActual = edicion;
  document.title = `${edicion.titulo} · ${config.pubName}`;
  estado.textContent = 'Cargando edición…';
  estado.hidden = false;
  libro?.destruir();
  libro = null;
  controles.hidden = true;
  actualizarBotonZoom(false);

  const url = new URL(location.href);
  url.searchParams.set('edicion', edicion.id);
  history.replaceState(null, '', url);

  try {
    libro = await crearLibro($('[data-escenario]'), edicion.pdfUrl, {
      onZoom: ({ ampliado }) => actualizarBotonZoom(ampliado),
      onPagina: ({ indice, texto }) => {
        $('[data-contador]').textContent = texto;
        if (indice > 0) api.evento({ tipo: 'pagina', edicionId: edicionActual.id, pagina: indice + 1 });
      },
    });
    estado.hidden = true;
    controles.hidden = false;
    api.evento({ tipo: 'vista', edicionId: edicion.id });
  } catch (err) {
    console.error(err);
    mostrarError('No se pudo abrir la edición. Revisa tu conexión e inténtalo de nuevo.');
  }
}

const botonZoom = $('[data-zoom]');
function actualizarBotonZoom(ampliado) {
  botonZoom.setAttribute('aria-pressed', String(ampliado));
  botonZoom.setAttribute('aria-label', ampliado ? 'Alejar' : 'Acercar');
  botonZoom.querySelector('[data-mas]').setAttribute('d', ampliado ? 'M7.5 10.5h6' : 'M10.5 7.5v6M7.5 10.5h6');
}
botonZoom.addEventListener('click', () => libro?.zoom.alternar());

$('[data-anterior]').addEventListener('click', () => libro?.anterior());
$('[data-siguiente]').addEventListener('click', () => libro?.siguiente());
document.addEventListener('keydown', (ev) => {
  if (ev.target instanceof HTMLSelectElement) return;
  if (ev.key === 'ArrowRight') libro?.siguiente();
  if (ev.key === 'ArrowLeft') libro?.anterior();
  if (ev.key === '+' || ev.key === '=') libro?.zoom.acercar();
  if (ev.key === '-' || ev.key === 'Escape' || ev.key === '0') libro?.zoom.restablecer();
});

const botonPantalla = $('[data-pantalla]');
if (!document.fullscreenEnabled) botonPantalla.hidden = true;
botonPantalla.addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen();
});

try {
  const ediciones = await api.ediciones();
  if (!ediciones.length) {
    mostrarError('Todavía no hay ediciones publicadas.');
  } else {
    const pedida = new URLSearchParams(location.search).get('edicion');
    const inicial = ediciones.find((e) => e.id === pedida) ?? ediciones[0];
    if (ediciones.length > 1) {
      selector.replaceChildren(...ediciones.map((e) => new Option(e.titulo, e.id, false, e.id === inicial.id)));
      selector.hidden = false;
      selector.addEventListener('change', () => abrir(ediciones.find((e) => e.id === selector.value)));
    }
    await abrir(inicial);
  }
} catch (err) {
  console.error(err);
  mostrarError('No se pudo conectar con el servidor de la gaceta.');
}
