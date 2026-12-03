import { ejemplo } from '../lib/ejemplo.js';

// Carga el contenido ficticio de ejemplo solo si la base no tiene ediciones.
export async function sembrarEjemplo(pool, datos = ejemplo()) {
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const { rows } = await cliente.query('SELECT count(*)::int AS n FROM ediciones');
    if (rows[0].n > 0) {
      await cliente.query('ROLLBACK');
      return false;
    }
    for (const e of datos.ediciones) {
      await cliente.query(
        'INSERT INTO ediciones (id, numero, titulo, publicada_en, pdf_url, estado) VALUES ($1, $2, $3, $4, $5, $6)',
        [e.id, e.numero ?? null, e.titulo, e.publicadaEn, e.pdfUrl, e.estado ?? 'publicada'],
      );
    }
    for (const [i, n] of datos.notas.entries()) {
      await cliente.query(
        `INSERT INTO notas (id, edicion_id, orden, pagina, seccion, titulo, region, resumen, cuerpo)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [n.id, n.edicionId, i, n.pagina ?? null, n.seccion ?? null, n.titulo, n.region ?? null, n.resumen ?? null, n.cuerpo ?? []],
      );
      for (const c of n.comentarios ?? []) {
        await cliente.query(
          'INSERT INTO comentarios (id, nota_id, autor, texto, fecha) VALUES (coalesce($5::uuid, gen_random_uuid()), $1, $2, $3, $4)',
          [n.id, c.autor, c.texto, c.fecha ?? new Date().toISOString(), c.id ?? null],
        );
      }
    }
    for (const [i, t] of datos.trivias.entries()) {
      await cliente.query(
        'INSERT INTO trivias (id, edicion_id, orden, pregunta, opciones, correcta) VALUES ($1, $2, $3, $4, $5, $6)',
        [t.id, t.edicionId, i, t.pregunta, t.opciones, t.correcta],
      );
    }
    for (const s of datos.sopas) {
      await cliente.query('INSERT INTO sopas (id, edicion_id, titulo, palabras) VALUES ($1, $2, $3, $4)', [
        s.id,
        s.edicionId,
        s.titulo ?? null,
        s.palabras,
      ]);
    }
    await cliente.query('COMMIT');
    return true;
  } catch (err) {
    await cliente.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    cliente.release();
  }
}
