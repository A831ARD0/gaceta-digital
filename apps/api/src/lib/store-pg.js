import { REACCIONES, PUNTOS_TRIVIA } from './store.js';

const EDICION = `id, numero, titulo, to_char(publicada_en, 'YYYY-MM-DD') AS "publicadaEn", pdf_url AS "pdfUrl"`;
const NOTA = `n.id, n.edicion_id AS "edicionId", n.pagina, n.seccion, n.titulo, n.region, n.resumen`;
const TOTAL = `(SELECT count(*)::int FROM comentarios c WHERE c.nota_id = n.id) AS "totalComentarios"`;

// Escapa los comodines de LIKE para buscar el texto tal cual.
const literalLike = (texto) => texto.replace(/[\\%_]/g, (c) => `\\${c}`);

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

  return {
    listEdiciones: () =>
      todos(
        `SELECT ${EDICION}, (SELECT count(*)::int FROM notas n WHERE n.edicion_id = e.id) AS notas
           FROM ediciones e ORDER BY publicada_en DESC, id DESC`,
      ),
    getEdicion: (id) => uno(`SELECT ${EDICION} FROM ediciones WHERE id = $1`, [id]),
    listNotas: (edicionId) =>
      todos(`SELECT ${NOTA}, ${TOTAL} FROM notas n WHERE n.edicion_id = $1 ORDER BY n.orden, n.id`, [edicionId]),
    getNota: (id) => uno(`SELECT ${NOTA}, n.cuerpo, ${TOTAL} FROM notas n WHERE n.id = $1`, [id]),
    buscarNotas: (consulta) => {
      const q = consulta.trim();
      if (!q) return [];
      return todos(
        `SELECT ${NOTA}, ${TOTAL}, e.titulo AS edicion
           FROM notas n JOIN ediciones e ON e.id = n.edicion_id
          WHERE unaccent(concat_ws(' ', n.titulo, n.seccion, n.region, n.resumen, array_to_string(n.cuerpo, ' ')))
                ILIKE '%' || unaccent($1) || '%'
          ORDER BY e.publicada_en DESC, n.orden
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
        uno(`SELECT id, edicion_id AS "edicionId", titulo, palabras FROM sopas WHERE edicion_id = $1 ORDER BY id LIMIT 1`, [
          edicionId,
        ]),
      ]);
      return { trivia, sopa };
    },
    getTrivia: (id) => uno('SELECT id, edicion_id AS "edicionId", pregunta, opciones, correcta FROM trivias WHERE id = $1', [id]),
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

    cerrar: () => pool.end(),
  };
}
