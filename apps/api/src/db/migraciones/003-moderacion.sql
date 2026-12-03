-- Moderación de comentarios: estado, fecha de revisión y reportes de lectores.
ALTER TABLE comentarios
  ADD COLUMN estado text NOT NULL DEFAULT 'publicado' CHECK (estado IN ('pendiente', 'publicado', 'oculto')),
  ADD COLUMN moderado_en timestamptz;
CREATE INDEX comentarios_estado ON comentarios (estado, fecha DESC);

-- Un reporte por lector y comentario. Al moderar el comentario se borran sus reportes.
CREATE TABLE reportes (
  comentario_id uuid NOT NULL REFERENCES comentarios (id) ON DELETE CASCADE,
  usuario       text NOT NULL,
  fecha         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (comentario_id, usuario)
);
