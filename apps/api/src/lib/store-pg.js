import { REACCIONES, PUNTOS_TRIVIA } from './store.js';

const EDICION = `e.id, e.numero, e.titulo, to_char(e.publicada_en, 'YYYY-MM-DD') AS "publicadaEn", e.pdf_url AS "pdfUrl"`;
const NOTA = `n.id, n.edicion_id AS "edicionId", n.pagina, n.seccion, n.titulo, n.region, n.resumen`;
const TOTAL = `(SELECT count(*)::int FROM comentarios c WHERE c.nota_id = n.id) AS "totalComentarios"`;
const CONTEO = `(SELECT count(*)::int FROM notas n WHERE n.edicion_id = e.id) AS notas`;
const TRIVIA = `t.id, t.edicion_id AS "edicionId", t.pregunta, t.opciones, t.correcta`;
const SOPA = `id, edicion_id AS "edicionId", titulo, palabras`;
const PUBLICADA = `e.estado = 'publicada'`;

// Escapa los comodines de LIKE para buscar el texto tal cual.
const literalLike = (texto) => texto.replace(/[\\%_]/g, (c) => `\\${c}`);

// Columnas que el panel puede cambiar, con su nombre en la base.
const COLUMNAS_EDICION = { numero: 'numero', titulo: 'titulo', publicadaEn: 'publicada_en', pdfUrl: 'pdf_url', estado: 'estado' };
const COLUMNAS_NOTA = { pagina: 'pagina', seccion: 'seccion', titulo: 'titulo', region: 'region', resumen: 'resumen', cuerpo: 'cuerpo' };
const COLUMNAS_TRIVIA = { pregunta: 'pregunta', opciones: 'opciones', correcta: 'correcta' };

// Arma "col = $2, col2 = $3" con los campos presentes; $1 queda para el id.
function asignaciones(cambios, columnas) {
  const sets = [];
  const valores = [];
  for (const [campo, columna] of Object.entries(columnas)) {
    if (cambios[campo] === undefined) continue;
    valores.push(cambios[campo]);
    sets.push(`${columna} = $${valores.length + 1}`);
  }
  return { sets: sets.join(', '), valores };
}

// Almacén sobre PostgreSQL con la misma interfaz que el de memoria (métodos asíncronos).
export function createPgStore(pool) {
  const uno = async (sql, params) => (await pool.query(sql, params)).rows[0] ?? null;
  const todos = async (sql, params) => (await pool.query(sql, params)).rows;

  async function reacciones(notaId, usuarioId) {
    const filas = await todos(
      `SELECT tipo, count(*)::int AS n, bool_or(usuario = $2) AS mia
         FROM reacciones WHERE nota_id = $1 GROUP BY tipo`,
      [notaId, usuarioId ?? null],
    );
    const conteo = Object.fromEntries(REACCIONES.map((t) => [t, 0]));
    const mias = [];
    for (const f of filas) {
      conteo[f.tipo] = f.n;
      if (f.mia) mias.push(f.tipo);
    }
    return { conteo, mias: REACCIONES.filter((t) => mias.includes(t)) };
  }

  const panelEdicionFila = (id) => uno(`SELECT ${EDICION}, e.estado FROM ediciones e WHERE e.id = $1`, [id]);
  const panelNota = (id) => uno(`SELECT ${NOTA}, n.cuerpo, ${TOTAL} FROM notas n WHERE n.id = $1`, [id]);
  const panelTrivia = (id) => uno(`SELECT ${TRIVIA} FROM trivias t WHERE t.id = $1`, [id]);

  async function actualizar(tabla, id, cambios, columnas, leer) {
    const { sets, valores } = asignaciones(cambios, columnas);
    if (sets) {
      const hecho = await uno(`UPDATE ${tabla} SET ${sets} WHERE id = $1 RETURNING id`, [id, ...valores]);
      if (!hecho) return null;
    }
    return leer(id);
  }

  const borrar = async (tabla, id) => (await pool.query(`DELETE FROM ${tabla} WHERE id = $1`, [id])).rowCount > 0;

  return {
    listEdiciones: () =>
      todos(`SELECT ${EDICION}, ${CONTEO} FROM ediciones e WHERE ${PUBLICADA} ORDER BY e.publicada_en DESC, e.id DESC`),
    getEdicion: (id) => uno(`SELECT ${EDICION} FROM ediciones e WHERE e.id = $1 AND ${PUBLICADA}`, [id]),
    listNotas: (edicionId) =>
      todos(`SELECT ${NOTA}, ${TOTAL} FROM notas n WHERE n.edicion_id = $1 ORDER BY n.orden, n.id`, [edicionId]),
    getNota: (id) =>
      uno(
        `SELECT ${NOTA}, n.cuerpo, ${TOTAL} FROM notas n JOIN ediciones e ON e.id = n.edicion_id
          WHERE n.id = $1 AND ${PUBLICADA}`,
        [id],
      ),
    buscarNotas: (consulta) => {
      const q = consulta.trim();
      if (!q) return [];
      return todos(
        `SELECT ${NOTA}, ${TOTAL}, e.titulo AS edicion
           FROM notas n JOIN ediciones e ON e.id = n.edicion_id
          WHERE ${PUBLICADA}
            AND unaccent(concat_ws(' ', n.titulo, n.seccion, n.region, n.resumen, array_to_string(n.cuerpo, ' ')))
                ILIKE '%' || unaccent($1) || '%'
          ORDER BY e.publicada_en DESC, e.id DESC, n.orden
          LIMIT 50`,
        [literalLike(q)],
      );
    },

    listComentarios: (notaId) =>
      todos(`SELECT id, autor, texto, fecha FROM comentarios WHERE nota_id = $1 ORDER BY fecha, id`, [notaId]),
    addComentario: (notaId, { id, autor, texto, fecha }) =>
      uno(
        `INSERT INTO comentarios (id, nota_id, autor, texto, fecha) VALUES ($1, $2, $3, $4, $5)
         RETURNING id, autor, texto, fecha`,
        [id, notaId, autor, texto, fecha],
      ),

    reacciones,
    async alternarReaccion(notaId, tipo, usuarioId) {
      const quitada = await uno(
        'DELETE FROM reacciones WHERE nota_id = $1 AND tipo = $2 AND usuario = $3 RETURNING 1 AS ok',
        [notaId, tipo, usuarioId],
      );
      if (!quitada) {
        await pool.query(
          'INSERT INTO reacciones (nota_id, tipo, usuario) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
          [notaId, tipo, usuarioId],
        );
      }
      return reacciones(notaId, usuarioId);
    },

    async juegos(edicionId) {
      const [trivia, sopa] = await Promise.all([
        todos(
          `SELECT id, edicion_id AS "edicionId", pregunta, opciones FROM trivias
            WHERE edicion_id = $1 ORDER BY orden, id`,
          [edicionId],
        ),
        uno(`SELECT ${SOPA} FROM sopas WHERE edicion_id = $1`, [edicionId]),
      ]);
      return { trivia, sopa };
    },
    getTrivia: (id) =>
      uno(`SELECT ${TRIVIA} FROM trivias t JOIN ediciones e ON e.id = t.edicion_id WHERE t.id = $1 AND ${PUBLICADA}`, [id]),
    // La llave (trivia, usuario) garantiza que solo la primera respuesta cuente, aun con peticiones simultáneas.
    async responderTrivia(trivia, opcion, usuario) {
      const correcta = opcion === trivia.correcta;
      let sumados = 0;
      let yaRespondida = false;
      if (usuario) {
        const puntos = correcta && usuario.region ? PUNTOS_TRIVIA : 0;
        const nueva = await uno(
          `INSERT INTO respuestas_trivia (trivia_id, usuario, region, opcion, correcta, puntos)
           VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING RETURNING puntos`,
          [trivia.id, usuario.id, usuario.region ?? null, opcion, correcta, puntos],
        );
        yaRespondida = !nueva;
        sumados = nueva?.puntos ?? 0;
      }
      return { correcta, respuesta: trivia.correcta, puntos: sumados, yaRespondida };
    },
    ranking: () =>
      todos(
        `SELECT region, sum(puntos)::int AS puntos FROM respuestas_trivia
          WHERE region IS NOT NULL AND puntos > 0
          GROUP BY region ORDER BY puntos DESC, region`,
      ),

    async addEvento(e) {
      await pool.query(
        `INSERT INTO eventos (tipo, edicion_id, nota_id, pagina, usuario, region, ciudad, fecha)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [e.tipo, e.edicionId, e.notaId, e.pagina, e.usuario, e.region, e.ciudad, e.fecha],
      );
      return e;
    },
    async resumenVisitas() {
      const filas = await todos(
        `SELECT coalesce(ciudad, 'Desconocida') AS ciudad, count(*)::int AS n,
                count(usuario)::int AS identificadas
           FROM eventos WHERE tipo = 'vista' GROUP BY 1`,
      );
      const porCiudad = Object.fromEntries(filas.map((f) => [f.ciudad, f.n]));
      return {
        total: filas.reduce((a, f) => a + f.n, 0),
        identificadas: filas.reduce((a, f) => a + f.identificadas, 0),
        porCiudad,
      };
    },

    // ---- Panel editorial ----
    panelEdiciones: () =>
      todos(`SELECT ${EDICION}, e.estado, ${CONTEO} FROM ediciones e ORDER BY e.publicada_en DESC, e.id DESC`),
    async panelEdicion(id) {
      const edicion = await panelEdicionFila(id);
      if (!edicion) return null;
      const [notas, trivia, sopa] = await Promise.all([
        todos(`SELECT ${NOTA}, n.cuerpo, ${TOTAL} FROM notas n WHERE n.edicion_id = $1 ORDER BY n.orden, n.id`, [id]),
        todos(`SELECT ${TRIVIA} FROM trivias t WHERE t.edicion_id = $1 ORDER BY t.orden, t.id`, [id]),
        uno(`SELECT ${SOPA} FROM sopas WHERE edicion_id = $1`, [id]),
      ]);
      return { ...edicion, notas, trivia, sopa };
    },
    async crearEdicion({ id, numero, titulo, publicadaEn }) {
      await pool.query(
        `INSERT INTO ediciones (id, numero, titulo, publicada_en, pdf_url, estado) VALUES ($1, $2, $3, $4, '', 'borrador')`,
        [id, numero, titulo, publicadaEn],
      );
      return panelEdicionFila(id);
    },
    actualizarEdicion: (id, cambios) => actualizar('ediciones', id, cambios, COLUMNAS_EDICION, panelEdicionFila),
    borrarEdicion: (id) => borrar('ediciones', id),

    panelNota,
    async crearNota(edicionId, n) {
      await pool.query(
        `INSERT INTO notas (id, edicion_id, orden, pagina, seccion, titulo, region, resumen, cuerpo)
         VALUES ($1, $2, (SELECT coalesce(max(orden) + 1, 0) FROM notas WHERE edicion_id = $2), $3, $4, $5, $6, $7, $8)`,
        [n.id, edicionId, n.pagina, n.seccion, n.titulo, n.region, n.resumen, n.cuerpo],
      );
      return panelNota(n.id);
    },
    actualizarNota: (id, datos) => actualizar('notas', id, datos, COLUMNAS_NOTA, panelNota),
    borrarNota: (id) => borrar('notas', id),

    panelTrivia,
    async crearTrivia(edicionId, t) {
      await pool.query(
        `INSERT INTO trivias (id, edicion_id, orden, pregunta, opciones, correcta)
         VALUES ($1, $2, (SELECT coalesce(max(orden) + 1, 0) FROM trivias WHERE edicion_id = $2), $3, $4, $5)`,
        [t.id, edicionId, t.pregunta, t.opciones, t.correcta],
      );
      return panelTrivia(t.id);
    },
    actualizarTrivia: (id, datos) => actualizar('trivias', id, datos, COLUMNAS_TRIVIA, panelTrivia),
    borrarTrivia: (id) => borrar('trivias', id),

    guardarSopa: (edicionId, { titulo, palabras }) =>
      uno(
        `INSERT INTO sopas (id, edicion_id, titulo, palabras) VALUES ($1, $2, $3, $4)
         ON CONFLICT (edicion_id) DO UPDATE SET titulo = EXCLUDED.titulo, palabras = EXCLUDED.palabras
         RETURNING ${SOPA}`,
        [`sopa-${edicionId}`, edicionId, titulo, palabras],
      ),
    borrarSopa: async (edicionId) =>
      (await pool.query('DELETE FROM sopas WHERE edicion_id = $1', [edicionId])).rowCount > 0,

    cerrar: () => pool.end(),
  };
}
