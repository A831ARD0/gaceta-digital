import { h, plural } from '../dom.js';

const FILTROS = [
  ['revisar', 'Por revisar'],
  ['ocultos', 'Ocultos'],
  ['publicados', 'Publicados'],
];
const ESTADOS = { pendiente: 'Pendiente', publicado: 'Publicado', oculto: 'Oculto' };
const VACIO = {
  revisar: 'No hay comentarios por revisar.',
  ocultos: 'No hay comentarios ocultos.',
  publicados: 'No hay comentarios publicados.',
};

const fechaHora = (iso) =>
  new Date(iso).toLocaleString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function montar(raiz, { api, avisar, pendientes, config }) {
  let filtro = 'revisar';
  let vivo = true;
  let turno = 0;

  const modo = h('p', { class: 'tenue metricas' });
  const lista = h('div', { class: 'lista' });
  const botones = FILTROS.map(([clave, etiqueta]) =>
    h('button', { type: 'button', 'aria-pressed': String(clave === filtro), onclick: () => cambiar(clave) }, etiqueta),
  );

  raiz.append(
    h('div', { class: 'encabezado' }, h('h1', { tabindex: -1 }, 'Comentarios')),
    modo,
    h('div', { class: 'filtros', role: 'group', 'aria-label': 'Filtrar comentarios' }, botones),
    lista,
  );

  function cambiar(clave) {
    filtro = clave;
    botones.forEach((b, i) => b.setAttribute('aria-pressed', String(FILTROS[i][0] === clave)));
    cargar();
  }

  async function cargar() {
    const mio = ++turno;
    lista.replaceChildren(h('p', { class: 'tenue' }, 'Cargando comentarios…'));
    try {
      const r = await api.comentarios(filtro);
      if (!vivo || mio !== turno) return;
      pendientes(r.conteo);
      modo.textContent =
        r.moderacion === 'previa'
          ? 'Moderación previa: los comentarios nuevos esperan tu aprobación antes de publicarse.'
          : 'Moderación posterior: los comentarios se publican al enviarse; aquí llegan los que reportan los lectores.';
      lista.replaceChildren(...(r.data.length ? r.data.map(tarjeta) : [h('p', { class: 'tenue' }, VACIO[filtro])]));
    } catch (err) {
      if (vivo && mio === turno) lista.replaceChildren(h('p', { class: 'error' }, err.message));
    }
  }

  async function moderar(boton, c, estado) {
    boton.disabled = true;
    try {
      await api.moderar(c.id, estado);
      avisar(estado === 'publicado' ? 'Comentario publicado' : 'Comentario oculto');
      await cargar();
    } catch (err) {
      avisar(err.message, 'mal');
      boton.disabled = false;
    }
  }

  function tarjeta(c) {
    const enlaceNota = config.visorUrl
      ? h('a', { href: `${config.visorUrl}/nota/${encodeURIComponent(c.notaId)}`, target: '_blank', rel: 'noopener' }, c.nota)
      : h('strong', {}, c.nota);
    const acciones = h('div', { class: 'acciones' });
    // "Aprobar" en pendientes; "Mantener" resuelve reportes de uno publicado; "Restaurar" en ocultos.
    const publicar = c.estado === 'pendiente' ? 'Aprobar' : c.estado === 'oculto' ? 'Restaurar' : c.reportes ? 'Mantener publicado' : null;
    if (publicar) {
      acciones.append(h('button', { type: 'button', class: 'boton chico', onclick: (ev) => moderar(ev.currentTarget, c, 'publicado') }, publicar));
    }
    if (c.estado !== 'oculto' || c.reportes) {
      acciones.append(
        h('button', { type: 'button', class: 'boton peligro chico', onclick: (ev) => moderar(ev.currentTarget, c, 'oculto') },
          c.estado === 'oculto' ? 'Dejar oculto' : 'Ocultar'),
      );
    }
    return h('article', { class: 'tarjeta comentario-panel' },
      h('div', { class: 'marcas' },
        h('span', { class: `estado estado-${c.estado}` }, ESTADOS[c.estado] ?? c.estado),
        c.reportes ? h('span', { class: 'estado estado-reportes' }, plural(c.reportes, 'reporte', 'reportes')) : null,
      ),
      h('p', { class: 'texto' }, c.texto),
      h('p', { class: 'meta tenue' }, `${c.autorNombre ? `${c.autorNombre} (${c.autor})` : c.autor} · ${fechaHora(c.fecha)} · `, enlaceNota, c.edicion ? ` · ${c.edicion}` : ''),
      acciones,
    );
  }

  cargar();
  return () => (vivo = false);
}
