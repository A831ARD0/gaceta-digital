import { h, plural } from '../dom.js';

export const cargando = (texto = 'Cargando…') => h('p', { class: 'estado-texto', role: 'status' }, texto);
export const fallo = (texto = 'No se pudo cargar. Revisa tu conexión e inténtalo de nuevo.') =>
  h('p', { class: 'estado-texto error', role: 'alert' }, texto);

// Invitación a iniciar sesión. Con loginUrl lleva al inicio de sesión de la organización,
// que debe regresar a esta misma página con #token=.
export function cajaSesion(config, texto) {
  const volver = location.pathname + location.search;
  const destino = config.loginUrl
    ? `${config.loginUrl}${config.loginUrl.includes('?') ? '&' : '?'}volver=${encodeURIComponent(volver)}`
    : null;
  return h(
    'div',
    { class: 'caja-sesion' },
    h('p', {}, texto),
    destino
      ? h('a', { class: 'boton primario', href: destino, dataset: { externo: '' } }, 'Iniciar sesión')
      : h('p', { class: 'pista' }, 'Abre la gaceta desde la app de tu organización para participar.'),
  );
}

export const tarjetaNota = (n) =>
  h(
    'a',
    { class: 'tarjeta nota-tarjeta', href: `/nota/${encodeURIComponent(n.id)}` },
    h('span', { class: 'chip' }, n.seccion),
    h('strong', { class: 'nota-titulo' }, n.titulo),
    h('span', { class: 'meta' }, [n.region, n.edicion, plural(n.totalComentarios, 'comentario', 'comentarios')].filter(Boolean).join(' · ')),
  );
