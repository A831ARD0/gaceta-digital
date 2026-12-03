// Matemática del zoom (pura, se prueba sin navegador).
// Estado: escala `s` y desplazamiento `tx, ty` en píxeles; el origen de la
// transformación es la esquina superior izquierda del área del libro.
export const ESCALA_MAX = 4;
export const ESCALA_DOBLE_TOQUE = 2.5;

export const inicial = () => ({ s: 1, tx: 0, ty: 0 });

export const limitar = (s) => Math.min(Math.max(s, 1), ESCALA_MAX);

// Cambia la escala manteniendo fijo el punto (px, py) bajo el dedo o el cursor.
export function zoomEn(estado, nuevaEscala, px, py) {
  const s = limitar(nuevaEscala);
  const cx = (px - estado.tx) / estado.s;
  const cy = (py - estado.ty) / estado.s;
  return { s, tx: px - cx * s, ty: py - cy * s };
}

// Pellizco: escala relativa a la distancia inicial entre dedos y arrastre con el punto medio.
export function pellizco(inicio, distancia, mx, my) {
  const s = limitar(inicio.s * (distancia / inicio.distancia));
  const cx = (inicio.mx - inicio.tx) / inicio.s;
  const cy = (inicio.my - inicio.ty) / inicio.s;
  return { s, tx: mx - cx * s, ty: my - cy * s };
}

// Evita que el contenido ampliado deje huecos dentro del área del libro.
export function acotar(estado, ancho, alto) {
  const { s } = estado;
  if (s <= 1) return inicial();
  return {
    s,
    tx: Math.min(0, Math.max(ancho * (1 - s), estado.tx)),
    ty: Math.min(0, Math.max(alto * (1 - s), estado.ty)),
  };
}

export const ampliado = (estado) => estado.s > 1.01;
