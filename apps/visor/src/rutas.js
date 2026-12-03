// Rutas del visor. Se usan rutas reales (no #) porque el fragmento lo reserva la app móvil para el token.
export const VISTAS = ['inicio', 'revista', 'nota', 'juegos', 'archivo'];

export function leerRuta(pathname, search = '') {
  const partes = String(pathname).split('/').filter(Boolean).map(decodeURIComponent);
  const params = new URLSearchParams(search);
  const [vista = 'inicio', id = null] = partes;
  if (vista === 'nota' && id) return { vista, id, params };
  if (['revista', 'juegos', 'archivo'].includes(vista) && !id) return { vista, id: null, params };
  if (partes.length === 0) return { vista: 'inicio', id: null, params };
  return { vista: 'no-encontrada', id: null, params };
}

// Pestaña que se marca como actual para cada vista.
export const pestanaDe = (vista) => (vista === 'nota' ? 'inicio' : vista);
