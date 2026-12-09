import { REACCIONES, PUNTOS_TRIVIA } from './store.js';

const LIMITE_MODERACION = 200;

const EDICION = `e.id, e.numero, e.titulo, to_char(e.publicada_en, 'YYYY-MM-DD') AS "publicadaEn", e.pdf_url AS "pdfUrl"`;
const NOTA = `n.id, n.edicion_id AS "edicionId", n.pagina, n.seccion, n.titulo, n.region, n.resumen`;
const TOTAL = `(SELECT count(*)::int FROM comentarios c WHERE c.nota_id = n.id AND c.estado = 'publicado') AS "totalComentarios"`;
// El nombre del directorio manda; si no está, el que traía el token al comentar.
const COMENTARIO = `c.id, c.autor,
  coalesce((SELECT p.nombre FROM personas p WHERE p.id = c.autor), c.autor_nombre) AS "autorNombre",
  c.texto, c.fecha, c.estado`;
const N_REPORTES = `(SELECT count(*)::int FROM reportes r WHERE r.comentario_id = c.id)`;
const FILTRO_MODERACION = {
  revisar: `c.estado = 'pendiente' OR EXISTS (SELECT 1 FROM reportes r WHERE r.comentario_id = c.id)`,
  ocultos: `c.estado = 'oculto'`,
  publicados: `c.estado = 'publicado'`,
  todos: 'true',
};
const CONTEO = `(SELECT count(*)::int FROM notas n WHERE n.edicion_id = e.id) AS notas`;
const TRIVIA = `t.id, t.edicion_id AS "edicionId", t.pregunta, t.opciones, t.correcta`;
const SOPA = `id, edicion_id AS "edicionId", titulo, palabras`;
const PUBLICADA = `e.estado = 'publicada'`;
const CUENTA = `id, usuario, nombre, rol, activo, creado, ultimo_acceso AS "ultimoAcceso"`;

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

    // Publicados, más los del propio lector que esperan revisión.
    listComentarios: (notaId, usuarioId) =>
      todos(
        `SELECT ${COMENTARIO} FROM comentarios c
          WHERE c.nota_id = $1 AND (c.estado = 'publicado' OR (c.estado = 'pendiente' AND c.autor = $2))
          ORDER BY c.fecha, c.id`,
        [notaId, usuarioId ?? null],
      ),
    addComentario: (notaId, { id, autor, autorNombre = null, texto, fecha, estado = 'publicado' }) =>
      uno(
        `INSERT INTO comentarios AS c (id, nota_id, autor, autor_nombre, texto, fecha, estado)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING ${COMENTARIO}`,
        [id, notaId, autor, autorNombre, texto, fecha, estado],
      ),
    getComentario: (id) =>
      uno(
        `SELECT ${COMENTARIO}, c.nota_id AS "notaId" FROM comentarios c
           JOIN notas n ON n.id = c.nota_id JOIN ediciones e ON e.id = n.edicion_id
          WHERE c.id = $1 AND ${PUBLICADA}`,
        [id],
      ),
    async reportarComentario(id, usuarioId, umbral) {
      await pool.query('INSERT INTO reportes (comentario_id, usuario) VALUES ($1, $2) ON CONFLICT DO NOTHING', [id, usuarioId]);
      // Se oculta en la misma sentencia que cuenta, para que dos reportes simultáneos no se pierdan.
      return uno(
        `UPDATE comentarios c SET estado = CASE
            WHEN $2 > 0 AND c.estado = 'publicado' AND ${N_REPORTES} >= $2 THEN 'oculto' ELSE c.estado END
          WHERE c.id = $1
          RETURNING c.estado, ${N_REPORTES} AS reportes`,
        [id, umbral],
      );
    },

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

    getPersona: (id) => uno('SELECT id, nombre, region FROM personas WHERE id = $1', [id]),

    // ---- Cuentas del panel ----
    listUsuariosPanel: () => todos(`SELECT ${CUENTA} FROM usuarios_panel ORDER BY nombre, usuario`),
    getUsuarioPanel: (id) => uno(`SELECT ${CUENTA}, hash, version FROM usuarios_panel WHERE id = $1`, [id]),
    buscarUsuarioPanel: (usuario) => uno(`SELECT ${CUENTA}, hash, version FROM usuarios_panel WHERE usuario = $1`, [usuario]),
    crearUsuarioPanel: ({ id, usuario, nombre, rol, hash }) =>
      uno(
        `INSERT INTO usuarios_panel (id, usuario, nombre, rol, hash) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (usuario) DO NOTHING RETURNING ${CUENTA}`,
        [id, usuario, nombre, rol, hash],
      ),
    // Cambiar la contraseña sube la versión y cierra las sesiones abiertas de esa cuenta.
    actualizarUsuarioPanel: (id, { nombre, rol, activo, hash }) =>
      uno(
        `UPDATE usuarios_panel SET
           nombre = coalesce($2, nombre), rol = coalesce($3, rol), activo = coalesce($4, activo),
           hash = coalesce($5, hash), version = version + CASE WHEN $5::text IS NULL THEN 0 ELSE 1 END
         WHERE id = $1 RETURNING ${CUENTA}`,
        [id, nombre ?? null, rol ?? null, activo ?? null, hash ?? null],
      ),
    contarAdminsActivos: async () =>
      (await uno(`SELECT count(*)::int AS n FROM usuarios_panel WHERE activo AND rol = 'admin'`)).n,
    // ---- Bitácora ----
    registrarBitacora: async (e) => {
      await pool.query(
        `INSERT INTO bitacora (cuenta_id, cuenta_nombre, accion, tipo, objeto_id, titulo, detalle)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [e.cuentaId, e.cuentaNombre, e.accion, e.tipo, e.objetoId, e.titulo, e.detalle],
      );
    },
    listBitacora: ({ antes, cuentaId, tipo, limite }) =>
      todos(
        `SELECT id, fecha, cuenta_id AS "cuentaId", cuenta_nombre AS "cuentaNombre", accion, tipo,
                objeto_id AS "objetoId", titulo, detalle
           FROM bitacora
          WHERE ($1::int IS NULL OR id < $1) AND ($2::text IS NULL OR cuenta_id = $2) AND ($3::text IS NULL OR tipo = $3)
          ORDER BY id DESC LIMIT $4`,
        [antes ?? null, cuentaId ?? null, tipo ?? null, limite],
      ),
    borrarBitacoraAntesDe: async (fecha) => (await pool.query('DELETE FROM bitacora WHERE fecha < $1', [fecha])).rowCount,
    registrarAccesoPanel: async (id) => {
      await pool.query('UPDATE usuarios_panel SET ultimo_acceso = now() WHERE id = $1', [id]);
    },

    // ---- Panel editorial ----
    // Carga el directorio en una transacción. Con reemplazar, quien no venga en la lista se borra.
    async guardarPersonas(lista, { reemplazar = false } = {}) {
      const cliente = await pool.connect();
      try {
        await cliente.query('BEGIN');
        const ids = lista.map((p) => p.id);
        let borradas = 0;
        if (reemplazar) {
          borradas = (await cliente.query('DELETE FROM personas WHERE NOT (id = ANY($1::text[]))', [ids])).rowCount;
        }
        await cliente.query(
          `INSERT INTO personas (id, nombre, region)
           SELECT * FROM unnest($1::text[], $2::text[], $3::text[])
           ON CONFLICT (id) DO UPDATE SET nombre = EXCLUDED.nombre, region = EXCLUDED.region, actualizado = now()`,
          [ids, lista.map((p) => p.nombre), lista.map((p) => p.region ?? null)],
        );
        const { rows } = await cliente.query('SELECT count(*)::int AS n FROM personas');
        await cliente.query('COMMIT');
        return { guardadas: lista.length, borradas, total: rows[0].n };
      } catch (err) {
        await cliente.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        cliente.release();
      }
    },
    async listPersonas(consulta = '', limite = 50) {
      const q = consulta.trim();
      const [data, total] = await Promise.all([
        todos(
          `SELECT id, nombre, region FROM personas
            WHERE $1 = '' OR unaccent(concat_ws(' ', id, nombre, region)) ILIKE '%' || unaccent($2) || '%'
            ORDER BY nombre, id LIMIT $3`,
          [q, literalLike(q), limite],
        ),
        uno('SELECT count(*)::int AS n FROM personas'),
      ]);
      return { total: total.n, data };
    },

    panelComentarios: (filtro = 'revisar') =>
      todos(
        `SELECT ${COMENTARIO}, c.moderado_en AS "moderadoEn", ${N_REPORTES} AS reportes,
                n.id AS "notaId", n.titulo AS nota, e.id AS "edicionId", e.titulo AS edicion
           FROM comentarios c JOIN notas n ON n.id = c.nota_id JOIN ediciones e ON e.id = n.edicion_id
          WHERE ${FILTRO_MODERACION[filtro] ?? FILTRO_MODERACION.revisar}
          ORDER BY c.fecha DESC, c.id DESC
          LIMIT ${LIMITE_MODERACION}`,
      ),
    conteoModeracion: () =>
      uno(
        `SELECT count(*) FILTER (WHERE estado = 'pendiente')::int AS pendientes,
                count(*) FILTER (WHERE estado <> 'pendiente' AND EXISTS (SELECT 1 FROM reportes r WHERE r.comentario_id = c.id))::int AS reportados
           FROM comentarios c`,
      ),
    // Revisar un comentario resuelve sus reportes.
    async moderarComentario(id, estado) {
      const cliente = await pool.connect();
      try {
        await cliente.query('BEGIN');
        const { rows } = await cliente.query(
          `UPDATE comentarios c SET estado = $2, moderado_en = now() WHERE c.id = $1
           RETURNING ${COMENTARIO}, c.moderado_en AS "moderadoEn", c.nota_id AS "notaId"`,
          [id, estado],
        );
        if (rows[0]) await cliente.query('DELETE FROM reportes WHERE comentario_id = $1', [id]);
        await cliente.query('COMMIT');
        return rows[0] ? { ...rows[0], reportes: 0 } : null;
      } catch (err) {
        await cliente.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        cliente.release();
      }
    },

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

    async ordenar(edicionId, { notas, trivias }) {
      const cliente = await pool.connect();
      try {
        await cliente.query('BEGIN');
        for (const [tabla, ids] of [['notas', notas], ['trivias', trivias]]) {
          if (!ids) continue;
          await cliente.query(
            `UPDATE ${tabla} t SET orden = u.i - 1
               FROM unnest($2::text[]) WITH ORDINALITY AS u(id, i)
              WHERE t.id = u.id AND t.edicion_id = $1`,
            [edicionId, ids],
          );
        }
        await cliente.query('COMMIT');
      } catch (err) {
        await cliente.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        cliente.release();
      }
    },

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
