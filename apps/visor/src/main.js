import { loadConfig } from './config.js';
import { createSesion } from './sesion.js';
import { createApi } from './api.js';
import { leerRuta, pestanaDe } from './rutas.js';
import * as inicio from './vistas/inicio.js';
import * as nota from './vistas/nota.js';
import * as juegos from './vistas/juegos.js';
import * as archivo from './vistas/archivo.js';
import * as noEncontrada from './vistas/no-encontrada.js';
import { registrar } from './sin-conexion/cliente.js';

// La revista carga PDF.js y StPageFlip; se descarga solo al abrirla.
const VISTAS = {
  inicio,
  revista: () => import('./vistas/revista.js'),
  nota,
  juegos,
  archivo,
  'no-encontrada': noEncontrada,
};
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

const principal = $('[data-vista]');

// Lectura sin conexión: service worker y aviso cuando no hay red.
registrar();
const avisoRed = () => ($('[data-sin-conexion]').hidden = navigator.onLine);
window.addEventListener('online', avisoRed);
window.addEventListener('offline', avisoRed);
avisoRed();
const ctx = { api, config, sesion, ediciones: [], usuario: null };
let desmontar = null;
let primera = true;
let turno = 0;

// Quién lee: se consulta al cargar y cuando la app móvil manda un token nuevo.
async function actualizarUsuario() {
  ctx.usuario = await api.yo();
  const chip = $('[data-usuario]');
  chip.textContent = ctx.usuario ? (ctx.usuario.nombre ?? ctx.usuario.id) : '';
  chip.hidden = !ctx.usuario;
}

async function mostrar() {
  const mio = ++turno;
  const ruta = leerRuta(location.pathname, location.search);
  desmontar?.();
  desmontar = null;
  principal.replaceChildren();
  principal.className = `vista vista-${ruta.vista}`;
  principal.scrollTop = 0;
  for (const a of document.querySelectorAll('[data-pestana]')) {
    if (a.dataset.pestana === pestanaDe(ruta.vista)) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  let vista = VISTAS[ruta.vista];
  if (typeof vista === 'function') {
    try {
      vista = await vista();
    } catch {
      principal.textContent = 'No se pudo cargar esta sección. Revisa tu conexión.';
      return;
    }
    if (mio !== turno) return;
  }
  desmontar = vista.montar(principal, ctx, ruta) ?? null;
  // Al navegar se lleva el foco al título para lectores de pantalla.
  if (!primera) principal.querySelector('h1')?.focus({ preventScroll: true });
  primera = false;
}

export function ir(ruta) {
  if (ruta === location.pathname + location.search) return;
  history.pushState(null, '', ruta);
  mostrar();
}

// Los enlaces internos cambian de vista sin recargar (la sesión vive en memoria).
document.addEventListener('click', (ev) => {
  const a = ev.target.closest?.('a[href]');
  if (!a || a.target || a.hasAttribute('download') || 'externo' in a.dataset) return;
  if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin) return;
  ev.preventDefault();
  ir(url.pathname + url.search);
});
window.addEventListener('popstate', mostrar);
window.addEventListener('message', (ev) => {
  if (ev.data?.type === 'gaceta:token') actualizarUsuario();
});
window.addEventListener('hashchange', () => sesion.token && actualizarUsuario());

try {
  [ctx.ediciones] = await Promise.all([api.ediciones(), actualizarUsuario()]);
  mostrar();
} catch (err) {
  console.error(err);
  principal.replaceChildren();
  const p = document.createElement('p');
  p.className = 'estado-texto error';
  p.textContent = navigator.onLine
    ? 'No se pudo conectar con el servidor de la gaceta.'
    : 'Sin conexión. Abre la gaceta una vez con internet para poder leerla después sin conexión.';
  principal.append(p);
}
