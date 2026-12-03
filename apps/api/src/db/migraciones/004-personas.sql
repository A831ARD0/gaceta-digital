-- Nombres de los autores: el nombre que trae el token al comentar, y un directorio
-- de personas importado desde el panel que tiene prioridad sobre él.
ALTER TABLE comentarios ADD COLUMN autor_nombre text;

CREATE TABLE personas (
  id          text PRIMARY KEY,
  nombre      text NOT NULL CHECK (char_length(nombre) BETWEEN 1 AND 120),
  region      text,
  actualizado timestamptz NOT NULL DEFAULT now()
);
