// Bitácora del panel: quién hizo qué y cuándo.
// Cada ruta del panel que cambia datos tiene aquí su forma de describirse. Si se agrega una
// ruta nueva sin entrada, la API no arranca (ver rutasPanel): así nada se queda sin registro.
// Nunca se guardan contraseñas ni el contenido completo de lo editado; solo qué campos cambiaron.

export const TIPOS_BITACORA = Object.freeze(['sesion', 'cuenta', 'usuario', 'edicion', 'nota', 'trivia', 'sopa', 'comentario', 'personas']);
export const LIMITE_BITACORA = 50;
const DIA_MS = 24 * 60 * 60 * 1000;

// Borra lo que tenga más de `dias` días: al arrancar y después una vez al día.
// Devuelve una función para detenerlo. Con dias = 0 no se borra nada.
export function conservarBitacora({ store, dias, log = console, ahora = () => Date.now(), cadaMs = DIA_MS }) {
  if (!dias) return () => {};
  const limpiar = async () => {
    try {
      const borrados = await store.borrarBitacoraAntesDe(new Date(ahora() - dias * DIA_MS).toISOString());
      if (borrados) log.info?.(`Bitácora: ${borrados} registros de más de ${dias} días borrados`);
      return borrados;
    } catch (err) {
      log.error?.(err, 'No se pudo limpiar la bitácora');
      return 0;
    }
  };
  const primera = limpiar();
  const reloj = setInterval(limpiar, cadaMs);
  reloj.unref?.();
  const detener = () => clearInterval(reloj);
  detener.primera = primera;
  detener.limpiar = limpiar;
  return detener;
}
const MAX_TITULO = 160;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const corto = (texto) => {
  const t = String(texto ?? '').replace(/\s+/g, ' ').trim();
  return t.length > MAX_TITULO ? `${t.slice(0, MAX_TITULO - 1)}…` : t || null;
};
// Campos que vinieron en el cuerpo, sin valores (para no copiar textos ni contraseñas).
const campos = (cuerpo, permitidos) => Object.keys(cuerpo ?? {}).filter((k) => permitidos.includes(k));

const CAMPOS_EDICION = ['numero', 'titulo', 'publicadaEn', 'estado'];
const CAMPOS_NOTA = ['titulo', 'pagina', 'seccion', 'region', 'resumen', 'cuerpo'];
const CAMPOS_TRIVIA = ['pregunta', 'opciones', 'correcta'];

// `antes` lee lo que se va a borrar (para guardar su título); corre antes de la ruta.
// `describir` recibe { req, res, antes } y devuelve la entrada, o null para no registrar.
export const ACCIONES = {
  'POST /v1/panel/sesion': {
    registrarFallos: true,
    describir: ({ req, res, status }) =>
      status === 200
        ? { accion: 'sesion.entrar', tipo: 'sesion', cuenta: res.cuenta }
        : status === 401
          ? {
              accion: 'sesion.fallo',
              tipo: 'sesion',
              titulo: corto(typeof req.body?.usuario === 'string' && req.body.usuario.trim() ? req.body.usuario.trim().toLowerCase() : 'clave del servidor'),
              detalle: { ip: req.ip },
            }
          : null,
  },
  'PUT /v1/panel/yo/contrasena': {
    describir: ({ req }) => ({ accion: 'cuenta.contrasena', tipo: 'cuenta', objetoId: req.cuenta.id, titulo: req.cuenta.nombre }),
  },
  'POST /v1/panel/usuarios': {
    describir: ({ res }) => ({ accion: 'usuario.crear', tipo: 'usuario', objetoId: res.id, titulo: `${res.nombre} (${res.usuario})`, detalle: { rol: res.rol } }),
  },
  'PATCH /v1/panel/usuarios/:id': {
    describir: ({ req, res }) => {
      const b = req.body ?? {};
      const detalle = {};
      if (b.rol !== undefined) detalle.rol = res.rol;
      if (b.activo !== undefined) detalle.activo = res.activo;
      if (b.nombre !== undefined) detalle.nombre = true;
      if (b.contrasena !== undefined) detalle.contrasena = true;
      return { accion: 'usuario.editar', tipo: 'usuario', objetoId: res.id, titulo: `${res.nombre} (${res.usuario})`, detalle };
    },
  },

  'POST /v1/panel/ediciones': {
    describir: ({ res }) => ({ accion: 'edicion.crear', tipo: 'edicion', objetoId: res.id, titulo: res.titulo }),
  },
  'PATCH /v1/panel/ediciones/:id': {
    describir: ({ req, res }) => {
      const estado = req.body?.estado;
      const resto = campos(req.body, CAMPOS_EDICION).filter((k) => k !== 'estado');
      const accion = estado === 'publicada' ? 'edicion.publicar' : estado === 'borrador' ? 'edicion.despublicar' : 'edicion.editar';
      return { accion, tipo: 'edicion', objetoId: res.id, titulo: res.titulo, detalle: resto.length ? { campos: resto } : null };
    },
  },
  'DELETE /v1/panel/ediciones/:id': {
    antes: (req, store) => store.panelEdicion(req.params.id),
    describir: ({ req, antes }) => ({ accion: 'edicion.borrar', tipo: 'edicion', objetoId: req.params.id, titulo: antes?.titulo }),
  },
  'PUT /v1/panel/ediciones/:id/pdf': {
    describir: ({ res }) => ({ accion: 'edicion.pdf', tipo: 'edicion', objetoId: res.id, titulo: res.titulo }),
  },
  'PUT /v1/panel/ediciones/:id/orden': {
    describir: ({ req, res }) => ({
      accion: 'edicion.orden',
      tipo: 'edicion',
      objetoId: res.id,
      titulo: res.titulo,
      detalle: { notas: Array.isArray(req.body?.notas), trivias: Array.isArray(req.body?.trivias) },
    }),
  },

  'POST /v1/panel/ediciones/:id/notas': {
    describir: ({ req, res }) => ({ accion: 'nota.crear', tipo: 'nota', objetoId: res.id, titulo: res.titulo, detalle: { edicionId: req.params.id } }),
  },
  'PATCH /v1/panel/notas/:id': {
    describir: ({ req, res }) => ({
      accion: 'nota.editar',
      tipo: 'nota',
      objetoId: res.id,
      titulo: res.titulo,
      detalle: { edicionId: res.edicionId, campos: campos(req.body, CAMPOS_NOTA) },
    }),
  },
  'DELETE /v1/panel/notas/:id': {
    antes: (req, store) => store.panelNota(req.params.id),
    describir: ({ req, antes }) => ({ accion: 'nota.borrar', tipo: 'nota', objetoId: req.params.id, titulo: antes?.titulo, detalle: { edicionId: antes?.edicionId ?? null } }),
  },

  'POST /v1/panel/ediciones/:id/trivias': {
    describir: ({ req, res }) => ({ accion: 'trivia.crear', tipo: 'trivia', objetoId: res.id, titulo: res.pregunta, detalle: { edicionId: req.params.id } }),
  },
  'PATCH /v1/panel/trivias/:id': {
    describir: ({ req, res }) => ({
      accion: 'trivia.editar',
      tipo: 'trivia',
      objetoId: res.id,
      titulo: res.pregunta,
      detalle: { edicionId: res.edicionId, campos: campos(req.body, CAMPOS_TRIVIA) },
    }),
  },
  'DELETE /v1/panel/trivias/:id': {
    antes: (req, store) => store.panelTrivia(req.params.id),
    describir: ({ req, antes }) => ({ accion: 'trivia.borrar', tipo: 'trivia', objetoId: req.params.id, titulo: antes?.pregunta, detalle: { edicionId: antes?.edicionId ?? null } }),
  },

  'PUT /v1/panel/ediciones/:id/sopa': {
    antes: (req, store) => store.panelEdicion(req.params.id),
    describir: ({ req, antes }) => ({ accion: 'sopa.guardar', tipo: 'sopa', objetoId: req.params.id, titulo: antes?.titulo }),
  },
  'DELETE /v1/panel/ediciones/:id/sopa': {
    antes: (req, store) => store.panelEdicion(req.params.id),
    describir: ({ req, antes }) => ({ accion: 'sopa.quitar', tipo: 'sopa', objetoId: req.params.id, titulo: antes?.titulo }),
  },

  // Lo que escriben los lectores no se copia: solo quién lo escribió y en qué nota.
  'PATCH /v1/panel/comentarios/:id': {
    antes: async (req, store) => {
      if (!UUID.test(req.params.id)) return null;
      const comentario = await store.getComentario(req.params.id);
      return comentario ? store.panelNota(comentario.notaId) : null;
    },
    describir: ({ res, antes }) => ({
      accion: res.estado === 'oculto' ? 'comentario.ocultar' : 'comentario.publicar',
      tipo: 'comentario',
      objetoId: res.id,
      titulo: antes?.titulo ?? null,
      detalle: { notaId: res.notaId ?? null, autor: res.autor, autorNombre: res.autorNombre ?? null },
    }),
  },

  'POST /v1/panel/personas': {
    describir: ({ req, res }) => ({
      accion: 'personas.importar',
      tipo: 'personas',
      titulo: null,
      detalle: { guardadas: res.guardadas, borradas: res.borradas, total: res.total, reemplazar: req.body?.reemplazar === true },
    }),
  },
};

// Arma la fila a guardar. `cuenta` viene de la sesión (o de la respuesta, al entrar).
export function entradaBitacora(descripcion, cuenta) {
  const quien = descripcion.cuenta ?? cuenta ?? null;
  return {
    cuentaId: quien?.id ?? null,
    cuentaNombre: quien?.nombre ?? null,
    accion: descripcion.accion,
    tipo: descripcion.tipo,
    objetoId: descripcion.objetoId == null ? null : String(descripcion.objetoId),
    titulo: corto(descripcion.titulo),
    detalle: descripcion.detalle && Object.keys(descripcion.detalle).length ? descripcion.detalle : null,
  };
}
