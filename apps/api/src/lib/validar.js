// Validación de lo que envía el panel. Cada regla recibe el valor crudo y devuelve
// { valor } o { error }. `validar` aplica las reglas; con parcial = true solo revisa
// los campos presentes (para PATCH/PUT parciales).
export class ErrorValidacion extends Error {}

export const texto = (etiqueta, max, { requerido = false } = {}) => (v) => {
  if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) {
    return requerido ? { error: `${etiqueta} es obligatorio` } : { valor: null };
  }
  if (typeof v !== 'string') return { error: `${etiqueta} debe ser texto` };
  const t = v.trim();
  if (t.length > max) return { error: `${etiqueta} admite hasta ${max} caracteres` };
  return { valor: t };
};

export const entero = (etiqueta, min, max, { requerido = false } = {}) => (v) => {
  if (v === undefined || v === null || v === '') return requerido ? { error: `${etiqueta} es obligatorio` } : { valor: null };
  const n = typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v) : v;
  if (!Number.isInteger(n) || n < min || n > max) return { error: `${etiqueta} debe ser un número entre ${min} y ${max}` };
  return { valor: n };
};

export const fecha = (etiqueta) => (v) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return { error: `${etiqueta} debe tener el formato AAAA-MM-DD` };
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) return { error: `${etiqueta} no es una fecha válida` };
  return { valor: v };
};

export const unoDe = (etiqueta, opciones) => (v) =>
  opciones.includes(v) ? { valor: v } : { error: `${etiqueta} debe ser uno de: ${opciones.join(', ')}` };

// Párrafos: acepta una lista o un texto separado por líneas en blanco.
export const parrafos = (etiqueta, { maxParrafos = 200, maxTotal = 40000 } = {}) => (v) => {
  let lista;
  if (v === undefined || v === null) lista = [];
  else if (typeof v === 'string') lista = v.split(/\n\s*\n/);
  else if (Array.isArray(v) && v.every((p) => typeof p === 'string')) lista = v;
  else return { error: `${etiqueta} debe ser texto` };
  lista = lista.map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
  if (lista.length > maxParrafos) return { error: `${etiqueta} admite hasta ${maxParrafos} párrafos` };
  if (lista.join('').length > maxTotal) return { error: `${etiqueta} admite hasta ${maxTotal} caracteres` };
  return { valor: lista };
};

export const listaTextos = (etiqueta, { min, max, maxLargo }) => (v) => {
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) return { error: `${etiqueta} debe ser una lista de textos` };
  const lista = v.map((x) => x.trim()).filter(Boolean);
  if (lista.length < min || lista.length > max) return { error: `${etiqueta} debe tener entre ${min} y ${max} elementos` };
  if (lista.some((x) => x.length > maxLargo)) return { error: `Cada elemento de ${etiqueta} admite hasta ${maxLargo} caracteres` };
  return { valor: lista };
};

export function validar(cuerpo, reglas, { parcial = false } = {}) {
  if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) throw new ErrorValidacion('Se esperaba un objeto JSON');
  const datos = {};
  for (const [campo, regla] of Object.entries(reglas)) {
    if (parcial && !(campo in cuerpo)) continue;
    const { valor, error } = regla(cuerpo[campo]);
    if (error) throw new ErrorValidacion(error);
    datos[campo] = valor;
  }
  return datos;
}

// Mismas reglas que el visor para las letras de la sopa: mayúsculas, sin acentos, conserva la Ñ.
export const letrasSopa = (palabra) =>
  String(palabra).toUpperCase().normalize('NFD').replace(/(?!̃)\p{M}/gu, '').normalize('NFC').replace(/[^A-ZÑ]/g, '');

export const palabrasSopa = (v) => {
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) return { error: 'palabras debe ser una lista de textos' };
  const limpias = [...new Set(v.map(letrasSopa).filter(Boolean))];
  if (limpias.length < 3 || limpias.length > 10) return { error: 'La sopa necesita entre 3 y 10 palabras distintas' };
  const mala = limpias.find((p) => p.length < 3 || p.length > 10);
  if (mala) return { error: `"${mala}" debe tener entre 3 y 10 letras` };
  return { valor: limpias };
};
