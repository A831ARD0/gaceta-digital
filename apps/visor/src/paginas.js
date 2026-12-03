// Utilidades puras del visor (se prueban sin navegador).

// Texto del contador: en vista doble muestra el par visible, p. ej. "2–3 de 12".
export function textoContador(indice, total, orientacion) {
  if (!total) return '';
  const actual = indice + 1;
  if (orientacion === 'landscape' && indice > 0 && actual < total) {
    return `${actual}–${actual + 1} de ${total}`;
  }
  return `${actual} de ${total}`;
}

// Orden en que conviene renderizar: primero la página actual y sus vecinas.
export function ordenDeCarga(actual, total, radio = 2) {
  const orden = [];
  for (let d = 0; d <= radio; d++) {
    for (const i of d === 0 ? [actual] : [actual + d, actual - d]) {
      if (i >= 0 && i < total && !orden.includes(i)) orden.push(i);
    }
  }
  for (let i = 0; i < total; i++) if (!orden.includes(i)) orden.push(i);
  return orden;
}

// Escala de render para que la página se vea nítida sin gastar memoria de más.
// `maxPx` limita el ancho final en píxeles (memoria del celular).
export function escalaRender(anchoPdf, anchoPantalla, dpr = 1, maxPx = 2000) {
  const objetivo = Math.min(Math.max(anchoPantalla, 320) * Math.min(dpr, 2), maxPx);
  return objetivo / anchoPdf;
}

// Ancho redondeado para reutilizar renders cercanos en lugar de repetirlos.
export const cubeta = (px) => Math.ceil(px / 250) * 250;

// Índices de páginas visibles a partir de las clases que pone StPageFlip.
export function visibles(clasesYDisplay) {
  return clasesYDisplay
    .map((p, i) => (p.display !== 'none' && /--(left|right)/.test(p.clase) ? i : -1))
    .filter((i) => i >= 0);
}
