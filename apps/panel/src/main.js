import { createApi, createSesion } from './api.js';
import { mergeConfig } from './formato.js';
import * as entrar from './vistas/entrar.js';
import * as ediciones from './vistas/ediciones.js';
import * as edicion from './vistas/edicion.js';
import * as comentarios from './vistas/comentarios.js';
import * as personas from './vistas/personas.js';

const $ = (sel) => document.querySelector(sel);

async function cargarConfig() {
  try {
    const res = await fetch('/config.json', { cache: 'no-cache' });
    return mergeConfig(res.ok ? await res.json() : null);
  } catch {
    return mergeConfig(null);
  }
}

const config = await cargarConfig();
document.documentElement.style.setProperty('--primario', config.primary);
document.documentElement.style.setProperty('--acento', config.accent);
$('[data-org]').textContent = config.orgName;
$('[data-pub]').textContent = config.pubName;

const sesion = createSesion();
const principal = $('[data-vista]');
const salir = $('[data-salir]');
const menu = $('[data-menu]');
let turnoAviso = 0;

// Mensaje breve al pie (guardado, error, etc.).
function avisar(texto, tipo = 'bien') {
  const caja = $('[data-aviso]');
  caja.textContent = texto;
  caja.className = `aviso aviso-${tipo}`;
  caja.hidden = false;
  const mio = ++turnoAviso;
  setTimeout(() => mio === turnoAviso && (caja.hidden = true), tipo === 'mal' ? 6000 : 3000);
}

const api = createApi({
  base: config.apiUrl,
  sesion,
  alCaducar: () => {
    avisar('La sesión caducó. Vuelve a entrar.', 'mal');
    mostrar();
  },
});

// Globo con lo que espera revisión; las vistas lo actualizan al moderar.
function pendientes(conteo) {
  const n = (conteo?.pendientes ?? 0) + (conteo?.reportados ?? 0);
  const globo = $('[data-globo]');
  globo.textContent = String(n);
  globo.hidden = n === 0;
  globo.setAttribute('aria-label', `${n} por revisar`);
}

const ctx = { api, config, avisar, pendientes, ir: (ruta) => (location.hash = ruta) };

// Rutas con # para que el panel funcione en cualquier servidor estático.
function leerRuta() {
  if (location.hash === '#/comentarios') return { vista: 'comentarios' };
  if (location.hash === '#/personas') return { vista: 'personas' };
  const [, vista, id] = location.hash.match(/^#\/(edicion)\/(.+)$/) ?? [];
  return vista ? { vista, id: decodeURIComponent(id) } : { vista: 'ediciones' };
}
const VISTAS = { ediciones, edicion, comentarios, personas };

let desmontar = null;

function mostrar() {
  desmontar?.();
  desmontar = null;
  principal.replaceChildren();
  menu.hidden = !sesion.token;
  if (!sesion.token) return entrar.montar(principal, ctx, mostrar);
  const ruta = leerRuta();
  const seccion = ruta.vista === 'edicion' ? 'ediciones' : ruta.vista;
  for (const a of menu.querySelectorAll('[data-seccion]')) {
    if (a.dataset.seccion === seccion) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  desmontar = VISTAS[ruta.vista].montar(principal, ctx, ruta) ?? null;
  if (ruta.vista !== 'comentarios') api.comentarios().then((r) => pendientes(r.conteo), () => {});
  principal.querySelector('h1')?.focus({ preventScroll: true });
}

salir.addEventListener('click', () => {
  sesion.cerrar();
  location.hash = '#/';
  mostrar();
});
window.addEventListener('hashchange', mostrar);
mostrar();
