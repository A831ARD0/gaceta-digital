-- Panel editorial: las ediciones nacen como borrador y solo se ven al publicarlas.
-- Las ediciones que ya existían quedan publicadas.
ALTER TABLE ediciones
  ADD COLUMN estado text NOT NULL DEFAULT 'publicada' CHECK (estado IN ('borrador', 'publicada'));
ALTER TABLE ediciones ALTER COLUMN estado SET DEFAULT 'borrador';
ALTER TABLE ediciones ALTER COLUMN pdf_url SET DEFAULT '';

-- Una sola sopa de letras por edición.
CREATE UNIQUE INDEX sopas_edicion ON sopas (edicion_id);
CREATE INDEX trivias_edicion ON trivias (edicion_id, orden);
