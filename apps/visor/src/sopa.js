// Sopa de letras: generación determinista (misma sopa para todos) y comprobación de selecciones.
export const DIRECCIONES = [
  [0, 1], [1, 0], [1, 1], [-1, 1],
  [0, -1], [-1, 0], [-1, -1], [1, -1],
];
const LETRAS = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';

function azar(semilla) {
  let a = 0;
  for (const c of String(semilla)) a = (Math.imul(a ^ c.charCodeAt(0), 2654435761) + 1) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const limpiar = (palabra) =>
  String(palabra).toUpperCase().normalize('NFD').replace(/(?!̃)\p{M}/gu, '').normalize('NFC').replace(/[^A-ZÑ]/g, '');

function colocar(palabras, tam, rnd) {
  const celdas = Array.from({ length: tam }, () => Array(tam).fill(null));
  const ubicaciones = [];
  for (const palabra of palabras) {
    let puesta = false;
    for (let intento = 0; intento < 300 && !puesta; intento++) {
      const [df, dc] = DIRECCIONES[Math.floor(rnd() * DIRECCIONES.length)];
      const f0 = Math.floor(rnd() * tam);
      const c0 = Math.floor(rnd() * tam);
      const f1 = f0 + df * (palabra.length - 1);
      const c1 = c0 + dc * (palabra.length - 1);
      if (f1 < 0 || f1 >= tam || c1 < 0 || c1 >= tam) continue;
      const cabe = [...palabra].every((l, i) => {
        const actual = celdas[f0 + df * i][c0 + dc * i];
        return actual === null || actual === l;
      });
      if (!cabe) continue;
      [...palabra].forEach((l, i) => (celdas[f0 + df * i][c0 + dc * i] = l));
      ubicaciones.push({ palabra, inicio: [f0, c0], fin: [f1, c1] });
      puesta = true;
    }
    if (!puesta) return null;
  }
  return { celdas, ubicaciones };
}

export function generarSopa(palabras, { tam = 10, semilla = 'gaceta' } = {}) {
  const limpias = [...new Set(palabras.map(limpiar).filter((p) => p.length >= 2 && p.length <= tam))]
    .sort((a, b) => b.length - a.length);
  for (let vuelta = 0; vuelta < 50; vuelta++) {
    const rnd = azar(`${semilla}:${vuelta}`);
    const r = colocar(limpias, tam, rnd);
    if (!r) continue;
    const celdas = r.celdas.map((fila) => fila.map((l) => l ?? LETRAS[Math.floor(rnd() * LETRAS.length)]));
    return { tam, celdas, palabras: limpias, ubicaciones: r.ubicaciones };
  }
  throw new Error('No caben las palabras en la sopa');
}

// Celdas en línea recta (horizontal, vertical o diagonal) entre a y b, o null.
export function celdasEntre([f0, c0], [f1, c1]) {
  const df = Math.sign(f1 - f0);
  const dc = Math.sign(c1 - c0);
  const largo = Math.max(Math.abs(f1 - f0), Math.abs(c1 - c0));
  if (f0 !== f1 && c0 !== c1 && Math.abs(f1 - f0) !== Math.abs(c1 - c0)) return null;
  return Array.from({ length: largo + 1 }, (_, i) => [f0 + df * i, c0 + dc * i]);
}

// Palabra de la lista que se forma entre a y b (en cualquier sentido), o null.
export function palabraEntre(sopa, a, b) {
  const camino = celdasEntre(a, b);
  if (!camino || camino.length < 2) return null;
  const texto = camino.map(([f, c]) => sopa.celdas[f][c]).join('');
  const reves = [...texto].reverse().join('');
  return sopa.palabras.find((p) => p === texto || p === reves) ?? null;
}
