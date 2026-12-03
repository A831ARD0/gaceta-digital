import { ejemplo } from './ejemplo.js';

export const REACCIONES = Object.freeze(['me-gusta', 'felicidades', 'me-inspira']);
export const PUNTOS_TRIVIA = 10;

const normalizar = (texto) =>
  String(texto ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();

// Almacén en memoria para el esqueleto. Se reemplazará por PostgreSQL
// manteniendo esta misma interfaz.
export function createMemoryStore(datos = ejemplo()) {
  const ediciones = [...datos.ediciones].sort((a, b) => b.publicadaEn.localeCompare(a.publicadaEn));
  const notas = datos.notas.map((n) => ({ comentarios: [], ...n }));
  const trivias = datos.trivias;
  const sopas = datos.sopas;
  const eventos = [];
  const reacciones = new Map(); // notaId -> Map(tipo -> Set(usuarioId))
  const respuestas = new Map(); // triviaId -> Map(usuarioId -> correcta)
  const puntos = new Map(); // región -> puntos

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

  const resumenNota = ({ comentarios, cuerpo, ...n }) => ({ ...n, totalComentarios: comentarios.length });

  return {
    listEdiciones: () =>
      ediciones.map((e) => ({ ...e, notas: notas.filter((n) => n.edicionId === e.id).length })),
    getEdicion: (id) => ediciones.find((e) => e.id === id) ?? null,
    listNotas: (edicionId) => notas.filter((n) => n.edicionId === edicionId).map(resumenNota),
    getNota: (id) => {
      const n = notas.find((x) => x.id === id);
      if (!n) return null;
      const { comentarios, ...resto } = n;
      return { ...resto, totalComentarios: comentarios.length };
    },
    listComentarios: (notaId) => [...(notas.find((n) => n.id === notaId)?.comentarios ?? [])],
    buscarNotas: (consulta) => {
      const q = normalizar(consulta).trim();
      if (!q) return [];
      return notas
        .filter((n) => normalizar([n.titulo, n.seccion, n.region, n.resumen, ...n.cuerpo].join(' ')).includes(q))
        .slice(0, 50)
        .map((n) => ({ ...resumenNota(n), edicion: ediciones.find((e) => e.id === n.edicionId)?.titulo ?? null }));
    },

    addComentario: (notaId, comentario) => {
      const nota = notas.find((n) => n.id === notaId);
      nota.comentarios.push(comentario);
      return comentario;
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

    // Juegos de la edición; la respuesta correcta nunca sale de la API.
    juegos: (edicionId) => ({
      trivia: trivias
        .filter((t) => t.edicionId === edicionId)
        .map(({ correcta, ...t }) => t),
      sopa: sopas.find((s) => s.edicionId === edicionId) ?? null,
    }),
    getTrivia: (id) => trivias.find((t) => t.id === id) ?? null,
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
          porUsuario.set(usuario.id, correcta);
          if (correcta && usuario.region) {
            sumados = PUNTOS_TRIVIA;
            puntos.set(usuario.region, (puntos.get(usuario.region) ?? 0) + sumados);
          }
        }
      }
      return { correcta, respuesta: trivia.correcta, puntos: sumados, yaRespondida };
    },
    ranking: () =>
      [...puntos].map(([region, pts]) => ({ region, puntos: pts })).sort((a, b) => b.puntos - a.puntos),

    addEvento: (evento) => {
      eventos.push(evento);
      return evento;
    },
    cerrar: () => {},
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
  };
}
