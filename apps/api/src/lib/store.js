import { ejemplo } from './ejemplo.js';

export const REACCIONES = Object.freeze(['me-gusta', 'felicidades', 'me-inspira']);
export const PUNTOS_TRIVIA = 10;
export const FILTROS_MODERACION = Object.freeze(['revisar', 'ocultos', 'publicados', 'todos']);
const LIMITE_MODERACION = 200;

const normalizar = (texto) =>
  String(texto ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();

const porFecha = (a, b) => b.publicadaEn.localeCompare(a.publicadaEn) || b.id.localeCompare(a.id);

// Almacén en memoria para desarrollo y pruebas; misma interfaz que el de PostgreSQL.
// Lo público solo ve ediciones publicadas; los métodos panel* ven también los borradores.
export function createMemoryStore(datos = ejemplo()) {
  const ediciones = datos.ediciones.map((e) => ({ estado: 'publicada', numero: null, ...e }));
  const notas = datos.notas.map((n, i) => ({
    orden: i,
    ...n,
    comentarios: (n.comentarios ?? []).map((c) => ({ estado: 'publicado', moderadoEn: null, ...c })),
  }));
  const reportes = new Map(); // comentarioId -> Set(usuarioId)
  const personas = new Map(); // id -> { id, nombre, region }
  const usuariosPanel = new Map(); // id -> cuenta del panel (con hash y versión)
  let bitacora = []; // de la más vieja a la más nueva
  let siguienteBitacora = 1;
  const MAX_BITACORA = 50000;
  const sinHash = ({ hash, version, ...u }) => u;
  let trivias = datos.trivias.map((t, i) => ({ orden: i, ...t }));
  let sopas = [...datos.sopas];
  const eventos = [];
  const reacciones = new Map(); // notaId -> Map(tipo -> Set(usuarioId))
  const respuestas = new Map(); // triviaId -> Map(usuarioId -> {region, puntos})

  const edicion = (id) => ediciones.find((e) => e.id === id) ?? null;
  const publicada = (id) => edicion(id)?.estado === 'publicada';
  const notasDe = (edicionId) =>
    notas.filter((n) => n.edicionId === edicionId).sort((a, b) => a.orden - b.orden || a.id.localeCompare(b.id));
  const siguiente = (lista) => Math.max(-1, ...lista.map((x) => x.orden)) + 1;

  const conteoReacciones = (notaId, usuarioId) => {
    const porTipo = reacciones.get(notaId);
    const conteo = {};
    const mias = [];
    for (const tipo of REACCIONES) {
      const quienes = porTipo?.get(tipo);
      conteo[tipo] = quienes?.size ?? 0;
      if (usuarioId && quienes?.has(usuarioId)) mias.push(tipo);
    }
    return { conteo, mias };
  };

  // Los conteos públicos solo cuentan comentarios publicados.
  const publicados = (comentarios) => comentarios.filter((c) => c.estado === 'publicado').length;
  const resumenNota = ({ comentarios, cuerpo, orden, ...n }) => ({ ...n, totalComentarios: publicados(comentarios) });
  const notaCompleta = ({ comentarios, ...n }) => ({ ...n, totalComentarios: publicados(comentarios) });
  // El nombre del directorio manda; si no está, el que traía el token al comentar.
  const vistaComentario = ({ id, autor, autorNombre, texto, fecha, estado }) => ({
    id,
    autor,
    autorNombre: personas.get(autor)?.nombre ?? autorNombre ?? null,
    texto,
    fecha,
    estado,
  });
  const buscarComentario = (id) => {
    for (const nota of notas) {
      const c = nota.comentarios.find((x) => x.id === id);
      if (c) return { c, nota };
    }
    return null;
  };
  const vistaEdicion = ({ estado, ...e }) => e;
  const conConteo = (e) => ({ ...e, notas: notas.filter((n) => n.edicionId === e.id).length });
  const olvidarNota = (id) => reacciones.delete(id);
  const olvidarTrivia = (id) => respuestas.delete(id);

  return {
    listEdiciones: () =>
      ediciones
        .filter((e) => e.estado === 'publicada')
        .sort(porFecha)
        .map((e) => conConteo(vistaEdicion(e))),
    getEdicion: (id) => (publicada(id) ? vistaEdicion(edicion(id)) : null),
    listNotas: (edicionId) => notasDe(edicionId).map(resumenNota),
    getNota: (id) => {
      const n = notas.find((x) => x.id === id);
      if (!n || !publicada(n.edicionId)) return null;
      const { orden, ...resto } = notaCompleta(n);
      return resto;
    },
    // Publicados, más los del propio lector que esperan revisión.
    listComentarios: (notaId, usuarioId) =>
      (notas.find((n) => n.id === notaId)?.comentarios ?? [])
        .filter((c) => c.estado === 'publicado' || (c.estado === 'pendiente' && usuarioId && c.autor === usuarioId))
        .map(vistaComentario),
    buscarNotas: (consulta) => {
      const q = normalizar(consulta).trim();
      if (!q) return [];
      return ediciones
        .filter((e) => e.estado === 'publicada')
        .sort(porFecha)
        .flatMap((e) => notasDe(e.id).map((n) => ({ n, e })))
        .filter(({ n }) => normalizar([n.titulo, n.seccion, n.region, n.resumen, ...n.cuerpo].join(' ')).includes(q))
        .slice(0, 50)
        .map(({ n, e }) => ({ ...resumenNota(n), edicion: e.titulo }));
    },

    addComentario: (notaId, { id, autor, autorNombre = null, texto, fecha, estado = 'publicado' }) => {
      const c = { id, autor, autorNombre, texto, fecha, estado, moderadoEn: null };
      notas.find((n) => n.id === notaId).comentarios.push(c);
      return vistaComentario(c);
    },
    // Comentario visible al público (de una edición publicada), o null.
    getComentario: (id) => {
      const r = buscarComentario(id);
      if (!r || !publicada(r.nota.edicionId)) return null;
      return { ...vistaComentario(r.c), notaId: r.nota.id };
    },
    reportarComentario: (id, usuarioId, umbral) => {
      const { c } = buscarComentario(id);
      if (!reportes.has(id)) reportes.set(id, new Set());
      const quienes = reportes.get(id);
      quienes.add(usuarioId);
      if (umbral > 0 && quienes.size >= umbral && c.estado === 'publicado') c.estado = 'oculto';
      return { reportes: quienes.size, estado: c.estado };
    },

    reacciones: conteoReacciones,
    alternarReaccion: (notaId, tipo, usuarioId) => {
      if (!reacciones.has(notaId)) reacciones.set(notaId, new Map());
      const porTipo = reacciones.get(notaId);
      if (!porTipo.has(tipo)) porTipo.set(tipo, new Set());
      const quienes = porTipo.get(tipo);
      if (quienes.has(usuarioId)) quienes.delete(usuarioId);
      else quienes.add(usuarioId);
      return conteoReacciones(notaId, usuarioId);
    },

    // Juegos de la edición; la respuesta correcta nunca sale de la API pública.
    juegos: (edicionId) => ({
      trivia: trivias
        .filter((t) => t.edicionId === edicionId)
        .sort((a, b) => a.orden - b.orden)
        .map(({ correcta, orden, ...t }) => t),
      sopa: sopas.find((s) => s.edicionId === edicionId) ?? null,
    }),
    getTrivia: (id) => {
      const t = trivias.find((x) => x.id === id);
      if (!t || !publicada(t.edicionId)) return null;
      const { orden, ...resto } = t;
      return resto;
    },
    // Solo la primera respuesta de cada persona suma puntos a su región.
    responderTrivia: (trivia, opcion, usuario) => {
      const correcta = opcion === trivia.correcta;
      let sumados = 0;
      let yaRespondida = false;
      if (usuario) {
        if (!respuestas.has(trivia.id)) respuestas.set(trivia.id, new Map());
        const porUsuario = respuestas.get(trivia.id);
        yaRespondida = porUsuario.has(usuario.id);
        if (!yaRespondida) {
          sumados = correcta && usuario.region ? PUNTOS_TRIVIA : 0;
          porUsuario.set(usuario.id, { region: usuario.region ?? null, puntos: sumados });
        }
      }
      return { correcta, respuesta: trivia.correcta, puntos: sumados, yaRespondida };
    },
    ranking: () => {
      const puntos = new Map();
      for (const porUsuario of respuestas.values()) {
        for (const { region, puntos: p } of porUsuario.values()) {
          if (region && p > 0) puntos.set(region, (puntos.get(region) ?? 0) + p);
        }
      }
      return [...puntos]
        .map(([region, pts]) => ({ region, puntos: pts }))
        .sort((a, b) => b.puntos - a.puntos || a.region.localeCompare(b.region));
    },

    addEvento: (evento) => {
      eventos.push(evento);
      return evento;
    },
    resumenVisitas: () => {
      const porCiudad = {};
      let identificadas = 0;
      for (const e of eventos) {
        if (e.tipo !== 'vista') continue;
        if (e.usuario) identificadas++;
        const ciudad = e.ciudad ?? 'Desconocida';
        porCiudad[ciudad] = (porCiudad[ciudad] ?? 0) + 1;
      }
      const total = Object.values(porCiudad).reduce((a, b) => a + b, 0);
      return { total, identificadas, porCiudad };
    },

    getPersona: (id) => personas.get(id) ?? null,

    // ---- Cuentas del panel ----
    listUsuariosPanel: () =>
      [...usuariosPanel.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map(sinHash),
    getUsuarioPanel: (id) => (usuariosPanel.has(id) ? { ...usuariosPanel.get(id) } : null),
    buscarUsuarioPanel: (usuario) => {
      const u = [...usuariosPanel.values()].find((x) => x.usuario === usuario);
      return u ? { ...u } : null;
    },
    crearUsuarioPanel: ({ id, usuario, nombre, rol, hash }) => {
      if ([...usuariosPanel.values()].some((x) => x.usuario === usuario)) return null;
      const u = { id, usuario, nombre, rol, hash, activo: true, version: 1, creado: new Date().toISOString(), ultimoAcceso: null };
      usuariosPanel.set(id, u);
      return sinHash(u);
    },
    // Cambiar la contraseña sube la versión y cierra las sesiones abiertas de esa cuenta.
    actualizarUsuarioPanel: (id, cambios) => {
      const u = usuariosPanel.get(id);
      if (!u) return null;
      for (const k of ['nombre', 'rol', 'activo', 'hash']) if (cambios[k] !== undefined) u[k] = cambios[k];
      if (cambios.hash !== undefined) u.version++;
      return sinHash(u);
    },
    contarAdminsActivos: () => [...usuariosPanel.values()].filter((u) => u.activo && u.rol === 'admin').length,
    // ---- Bitácora ----
    registrarBitacora: (entrada) => {
      bitacora.push({ id: siguienteBitacora++, fecha: new Date().toISOString(), ...entrada });
      if (bitacora.length > MAX_BITACORA) bitacora = bitacora.slice(-MAX_BITACORA);
    },
    // De la más nueva a la más vieja; `antes` es el id desde donde seguir (paginación).
    listBitacora: ({ antes, cuentaId, tipo, limite }) => {
      const data = [];
      for (let i = bitacora.length - 1; i >= 0 && data.length < limite; i--) {
        const b = bitacora[i];
        if ((antes && b.id >= antes) || (cuentaId && b.cuentaId !== cuentaId) || (tipo && b.tipo !== tipo)) continue;
        data.push({ ...b });
      }
      return data;
    },
    borrarBitacoraAntesDe: (fecha) => {
      const antes = bitacora.length;
      bitacora = bitacora.filter((b) => b.fecha >= fecha);
      return antes - bitacora.length;
    },
    registrarAccesoPanel: (id) => {
      const u = usuariosPanel.get(id);
      if (u) u.ultimoAcceso = new Date().toISOString();
    },

    // ---- Panel editorial ----
    // Carga el directorio. Con reemplazar, quien no venga en la lista se borra.
    guardarPersonas: (lista, { reemplazar = false } = {}) => {
      let borradas = 0;
      if (reemplazar) {
        const nuevas = new Set(lista.map((p) => p.id));
        for (const id of personas.keys()) {
          if (!nuevas.has(id)) {
            personas.delete(id);
            borradas++;
          }
        }
      }
      for (const p of lista) personas.set(p.id, { id: p.id, nombre: p.nombre, region: p.region ?? null });
      return { guardadas: lista.length, borradas, total: personas.size };
    },
    listPersonas: (consulta = '', limite = 50) => {
      const q = normalizar(consulta).trim();
      const todas = [...personas.values()].filter((p) => !q || normalizar(`${p.id} ${p.nombre} ${p.region ?? ''}`).includes(q));
      return {
        total: personas.size,
        data: todas.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).slice(0, limite),
      };
    },

    panelComentarios: (filtro = 'revisar') => {
      const lista = [];
      for (const nota of notas) {
        const e = edicion(nota.edicionId);
        for (const c of nota.comentarios) {
          const n = reportes.get(c.id)?.size ?? 0;
          const entra =
            filtro === 'todos' ||
            (filtro === 'revisar' && (c.estado === 'pendiente' || n > 0)) ||
            (filtro === 'ocultos' && c.estado === 'oculto') ||
            (filtro === 'publicados' && c.estado === 'publicado');
          if (!entra) continue;
          lista.push({
            ...vistaComentario(c),
            moderadoEn: c.moderadoEn,
            reportes: n,
            notaId: nota.id,
            nota: nota.titulo,
            edicionId: e?.id ?? null,
            edicion: e?.titulo ?? null,
          });
        }
      }
      return lista.sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id)).slice(0, LIMITE_MODERACION);
    },
    conteoModeracion: () => {
      let pendientes = 0;
      let reportados = 0;
      for (const nota of notas) {
        for (const c of nota.comentarios) {
          if (c.estado === 'pendiente') pendientes++;
          else if (reportes.get(c.id)?.size) reportados++;
        }
      }
      return { pendientes, reportados };
    },
    // Revisar un comentario resuelve sus reportes.
    moderarComentario: (id, estado) => {
      const r = buscarComentario(id);
      if (!r) return null;
      r.c.estado = estado;
      r.c.moderadoEn = new Date().toISOString();
      reportes.delete(id);
      return { ...vistaComentario(r.c), moderadoEn: r.c.moderadoEn, reportes: 0, notaId: r.nota.id };
    },

    panelEdiciones: () => [...ediciones].sort(porFecha).map((e) => conConteo({ ...e })),
    panelEdicion: (id) => {
      const e = edicion(id);
      if (!e) return null;
      return {
        ...e,
        notas: notasDe(id).map(({ orden, ...n }) => notaCompleta(n)),
        trivia: trivias
          .filter((t) => t.edicionId === id)
          .sort((a, b) => a.orden - b.orden)
          .map(({ orden, ...t }) => t),
        sopa: sopas.find((s) => s.edicionId === id) ?? null,
      };
    },
    crearEdicion: ({ id, numero, titulo, publicadaEn }) => {
      const e = { id, numero, titulo, publicadaEn, pdfUrl: '', estado: 'borrador' };
      ediciones.push(e);
      return { ...e };
    },
    actualizarEdicion: (id, cambios) => {
      const e = edicion(id);
      if (!e) return null;
      Object.assign(e, cambios);
      return { ...e };
    },
    borrarEdicion: (id) => {
      const i = ediciones.findIndex((e) => e.id === id);
      if (i < 0) return false;
      ediciones.splice(i, 1);
      for (let j = notas.length - 1; j >= 0; j--) {
        if (notas[j].edicionId === id) olvidarNota(notas.splice(j, 1)[0].id);
      }
      trivias = trivias.filter((t) => (t.edicionId === id ? (olvidarTrivia(t.id), false) : true));
      sopas = sopas.filter((s) => s.edicionId !== id);
      return true;
    },

    panelNota: (id) => {
      const n = notas.find((x) => x.id === id);
      return n ? notaCompleta(n) : null;
    },
    crearNota: (edicionId, datos) => {
      const n = { ...datos, edicionId, orden: siguiente(notasDe(edicionId)), comentarios: [] };
      notas.push(n);
      return notaCompleta(n);
    },
    actualizarNota: (id, datos) => {
      const n = notas.find((x) => x.id === id);
      if (!n) return null;
      Object.assign(n, datos);
      return notaCompleta(n);
    },
    borrarNota: (id) => {
      const i = notas.findIndex((n) => n.id === id);
      if (i < 0) return false;
      notas.splice(i, 1);
      olvidarNota(id);
      return true;
    },

    // Recibe los ids de la edición en el orden nuevo (la ruta ya revisó que estén todos).
    ordenar: (edicionId, { notas: idsNotas, trivias: idsTrivias }) => {
      const aplicar = (lista, ids) => ids?.forEach((id, i) => {
        const x = lista.find((y) => y.id === id && y.edicionId === edicionId);
        if (x) x.orden = i;
      });
      aplicar(notas, idsNotas);
      aplicar(trivias, idsTrivias);
    },

    panelTrivia: (id) => trivias.find((t) => t.id === id) ?? null,
    crearTrivia: (edicionId, datos) => {
      const t = { ...datos, edicionId, orden: siguiente(trivias.filter((x) => x.edicionId === edicionId)) };
      trivias.push(t);
      const { orden, ...resto } = t;
      return resto;
    },
    actualizarTrivia: (id, datos) => {
      const t = trivias.find((x) => x.id === id);
      if (!t) return null;
      Object.assign(t, datos);
      const { orden, ...resto } = t;
      return resto;
    },
    borrarTrivia: (id) => {
      const antes = trivias.length;
      trivias = trivias.filter((t) => t.id !== id);
      olvidarTrivia(id);
      return trivias.length < antes;
    },

    guardarSopa: (edicionId, { titulo, palabras }) => {
      const sopa = { id: `sopa-${edicionId}`, edicionId, titulo, palabras };
      sopas = [...sopas.filter((s) => s.edicionId !== edicionId), sopa];
      return sopa;
    },
    borrarSopa: (edicionId) => {
      const antes = sopas.length;
      sopas = sopas.filter((s) => s.edicionId !== edicionId);
      return sopas.length < antes;
    },

    cerrar: () => {},
  };
}
