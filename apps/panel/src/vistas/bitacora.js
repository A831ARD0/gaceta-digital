import { h } from '../dom.js';
import { enlaceBitacora, fraseBitacora, plazoBitacora } from '../bitacora.js';

const TIPOS = {
  edicion: 'Ediciones',
  nota: 'Notas',
  trivia: 'Trivia',
  sopa: 'Sopa de letras',
  comentario: 'Comentarios',
  personas: 'Directorio de personas',
  usuario: 'Cuentas',
  cuenta: 'Contraseñas propias',
  sesion: 'Entradas al panel',
};

const dia = (iso) => new Date(iso).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const hora = (iso) => new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

// Bitácora: quién hizo qué en el panel, de lo más reciente a lo más antiguo.
export function montar(raiz, { api }) {
  let vivo = true;
  let turno = 0;
  let siguiente = null;
  let ultimoDia = null;

  const cuenta = h('select', { 'aria-label': 'Filtrar por persona', onchange: () => cargar() }, h('option', { value: '' }, 'Todas las personas'));
  const tipo = h('select', { 'aria-label': 'Filtrar por tipo', onchange: () => cargar() },
    h('option', { value: '' }, 'Todo'),
    Object.entries(TIPOS).map(([id, nombre]) => h('option', { value: id }, nombre)),
  );
  const lista = h('div', { class: 'bitacora' });
  const DESCRIPCION = 'Quién hizo cada cambio en el panel. No se guardan contraseñas ni el texto de lo editado, solo qué cambió.';
  const descripcion = h('p', { class: 'tenue' }, DESCRIPCION);
  const mas = h('button', { type: 'button', class: 'boton secundario', hidden: true, onclick: () => cargar(true) }, 'Ver más');

  raiz.append(
    h('div', { class: 'encabezado' }, h('h1', { tabindex: -1 }, 'Bitácora')),
    descripcion,
    h('div', { class: 'filtros-bitacora' }, cuenta, tipo),
    lista,
    h('div', { class: 'acciones' }, mas),
  );

  // Las personas del filtro salen de las cuentas del panel.
  api.usuarios().then(
    (r) => {
      if (!vivo) return;
      cuenta.append(
        ...r.data.map((u) => h('option', { value: u.id }, `${u.nombre}${u.activo ? '' : ' (desactivada)'}`)),
        h('option', { value: 'maestra' }, 'Clave del servidor'),
      );
    },
    () => {},
  );

  function renglon(b) {
    const { quien, que } = fraseBitacora(b);
    const enlace = enlaceBitacora(b);
    return h('li', { class: `registro${b.accion === 'sesion.fallo' ? ' fallo' : ''}` },
      h('time', { datetime: b.fecha, class: 'tenue' }, hora(b.fecha)),
      h('p', {}, h('strong', {}, quien), ' ', que, enlace ? [' · ', h('a', { href: enlace, 'aria-label': `Ver ${b.titulo ?? 'en el panel'}` }, 'ver')] : null),
    );
  }

  async function cargar(seguir = false) {
    const mio = ++turno;
    if (!seguir) {
      siguiente = null;
      ultimoDia = null;
      lista.replaceChildren(h('p', { class: 'tenue' }, 'Cargando…'));
    }
    mas.disabled = true;
    try {
      const r = await api.bitacora({ cuenta: cuenta.value, tipo: tipo.value, antes: seguir ? siguiente : null });
      if (!vivo || mio !== turno) return;
      if (!seguir) lista.replaceChildren();
      const plazo = plazoBitacora(r.conservarDias);
      descripcion.textContent = plazo ? `${DESCRIPCION} Se conserva ${plazo}; lo más antiguo se borra solo.` : DESCRIPCION;
      if (!r.data.length && !seguir) lista.append(h('p', { class: 'tenue' }, 'No hay registros con estos filtros.'));
      // Agrupa por día; un día puede continuar en la siguiente página.
      for (const b of r.data) {
        const d = dia(b.fecha);
        if (d !== ultimoDia) {
          ultimoDia = d;
          lista.append(h('h2', { class: 'dia' }, d), h('ul', { class: 'items registros' }));
        }
        lista.lastElementChild.append(renglon(b));
      }
      siguiente = r.siguiente;
      mas.hidden = !siguiente;
    } catch (err) {
      if (vivo && mio === turno) lista.replaceChildren(h('p', { class: 'error' }, err.message));
    } finally {
      mas.disabled = false;
    }
  }

  cargar();
  return () => (vivo = false);
}
