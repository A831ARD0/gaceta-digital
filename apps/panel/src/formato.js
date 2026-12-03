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

// ---- Directorio de personas desde CSV ----
const sinAcentos = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const COLUMNAS = {
  id: ['id', 'numero', 'numero de empleado', 'no. empleado', 'empleado', 'clave', 'usuario'],
  nombre: ['nombre', 'nombre completo'],
  region: ['region', 'zona'],
};

// Separa un CSV en filas respetando comillas ("Pérez, Ana" es un solo campo).
function filasCsv(texto, sep) {
  const filas = [];
  let fila = [];
  let campo = '';
  let comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (comillas) {
      if (ch === '"' && texto[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (ch === '"') comillas = false;
      else campo += ch;
    } else if (ch === '"') comillas = true;
    else if (ch === sep) {
      fila.push(campo);
      campo = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && texto[i + 1] === '\n') i++;
      fila.push(campo);
      filas.push(fila);
      fila = [];
      campo = '';
    } else campo += ch;
  }
  if (campo || fila.length) {
    fila.push(campo);
    filas.push(fila);
  }
  return filas.filter((f) => f.some((c) => c.trim()));
}

// Lee un CSV con encabezados (id, nombre, region; acepta coma, punto y coma o tabulador).
export function leerCsvPersonas(texto) {
  const limpio = String(texto ?? '').replace(/^\uFEFF/, '');
  const primera = limpio.split(/\r?\n/, 1)[0] ?? '';
  const sep = [';', '\t', ','].reduce((a, b) => (primera.split(b).length > primera.split(a).length ? b : a), ',');
  const [encabezado = [], ...filas] = filasCsv(limpio, sep);
  const nombres = encabezado.map(sinAcentos);
  const indice = Object.fromEntries(
    Object.entries(COLUMNAS).map(([clave, alias]) => [clave, nombres.findIndex((n) => alias.includes(n))]),
  );
  if (indice.id < 0 || indice.nombre < 0) {
    return { personas: [], errores: ['El archivo necesita las columnas "id" y "nombre" en la primera fila.'] };
  }
  const personas = [];
  const errores = [];
  filas.forEach((f, i) => {
    const id = (f[indice.id] ?? '').trim();
    const nombre = (f[indice.nombre] ?? '').trim();
    if (!id || !nombre) {
      errores.push(`Fila ${i + 2}: falta el id o el nombre`);
      return;
    }
    personas.push({ id, nombre, region: indice.region >= 0 ? (f[indice.region] ?? '').trim() || null : null });
  });
  return { personas, errores };
}

// Contraseña al azar para entregar a alguien: 12 letras y números sin los que se confunden (0/O, 1/l/I).
const ALFABETO = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function contrasenaAleatoria(azar = (n) => crypto.getRandomValues(new Uint32Array(n))) {
  const letras = [...azar(12)].map((x) => ALFABETO[x % ALFABETO.length]).join('');
  return letras.match(/.{4}/g).join('-');
}
