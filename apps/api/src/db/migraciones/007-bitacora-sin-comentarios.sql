-- La bitácora ya no guarda el texto de los comentarios de los lectores: se borra el que quedó
-- en registros anteriores. Queda quién lo escribió y en qué nota (detalle.notaId).
UPDATE bitacora SET titulo = NULL WHERE tipo = 'comentario';
