// Conversión entre lo que captura el formulario y lo que guarda la API.

export const textoDeParrafos = (parrafos = []) => parrafos.join('\n\n');

// Palabras de la sopa: separadas por comas, espacios o saltos de línea.
export const palabrasDeTexto = (texto) =>
  String(texto ?? '')
    .split(/[\s,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);

// Lee un <form> y devuelve solo los campos con nombre; los números vacíos van como null.
export function leerFormulario(form) {
  const datos = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === 'radio') {
      if (el.checked) datos[el.name] = Number(el.value);
      continue;
    }
    if (el.dataset.lista !== undefined) {
      (datos[el.name] ??= []).push(el.value);
      continue;
    }
    if (el.type === 'number') datos[el.name] = el.value === '' ? null : Number(el.value);
    else datos[el.name] = el.value;
  }
  return datos;
}

export const fechaCorta = (iso) =>
  iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export const COLOR = /^#[0-9a-f]{3,8}$/i;
const URL_SEGURA = /^(https?:\/\/|\/(?!\/))/i;

export function mergeConfig(raw) {
  const cfg = { orgName: 'Mi organización', pubName: 'Gaceta', primary: '#24527A', accent: '#E9A23B', apiUrl: '', visorUrl: '' };
  if (!raw || typeof raw !== 'object') return cfg;
  for (const k of ['orgName', 'pubName', 'apiUrl']) if (typeof raw[k] === 'string') cfg[k] = raw[k].trim();
  for (const k of ['primary', 'accent']) if (typeof raw[k] === 'string' && COLOR.test(raw[k])) cfg[k] = raw[k];
  if (typeof raw.visorUrl === 'string' && URL_SEGURA.test(raw.visorUrl.trim())) cfg.visorUrl = raw.visorUrl.trim().replace(/\/+$/, '');
  cfg.apiUrl = cfg.apiUrl.replace(/\/+$/, '');
  return cfg;
}
