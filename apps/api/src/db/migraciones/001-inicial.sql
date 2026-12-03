-- Esquema inicial de Gaceta Digital.
CREATE EXTENSION IF NOT EXISTS unaccent;

CREATE TABLE ediciones (
  id           text PRIMARY KEY,
  numero       integer,
  titulo       text NOT NULL,
  publicada_en date NOT NULL,
  pdf_url      text NOT NULL
);

CREATE TABLE notas (
  id         text PRIMARY KEY,
  edicion_id text NOT NULL REFERENCES ediciones (id) ON DELETE CASCADE,
  orden      integer NOT NULL DEFAULT 0,
  pagina     integer CHECK (pagina > 0),
  seccion    text,
  titulo     text NOT NULL,
  region     text,
  resumen    text,
  cuerpo     text[] NOT NULL DEFAULT '{}'
);
CREATE INDEX notas_edicion ON notas (edicion_id, orden);

CREATE TABLE comentarios (
  id      uuid PRIMARY KEY,
  nota_id text NOT NULL REFERENCES notas (id) ON DELETE CASCADE,
  autor   text NOT NULL,
  texto   text NOT NULL CHECK (char_length(texto) BETWEEN 1 AND 500),
  fecha   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX comentarios_nota ON comentarios (nota_id, fecha);

CREATE TABLE reacciones (
  nota_id text NOT NULL REFERENCES notas (id) ON DELETE CASCADE,
  tipo    text NOT NULL CHECK (tipo IN ('me-gusta', 'felicidades', 'me-inspira')),
  usuario text NOT NULL,
  fecha   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (nota_id, tipo, usuario)
);

CREATE TABLE trivias (
  id         text PRIMARY KEY,
  edicion_id text NOT NULL REFERENCES ediciones (id) ON DELETE CASCADE,
  orden      integer NOT NULL DEFAULT 0,
  pregunta   text NOT NULL,
  opciones   text[] NOT NULL,
  correcta   integer NOT NULL CHECK (correcta >= 0)
);

-- Una fila por persona y pregunta: solo la primera respuesta cuenta.
CREATE TABLE respuestas_trivia (
  trivia_id text NOT NULL REFERENCES trivias (id) ON DELETE CASCADE,
  usuario   text NOT NULL,
  region    text,
  opcion    integer NOT NULL,
  correcta  boolean NOT NULL,
  puntos    integer NOT NULL DEFAULT 0,
  fecha     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (trivia_id, usuario)
);

CREATE TABLE sopas (
  id         text PRIMARY KEY,
  edicion_id text NOT NULL REFERENCES ediciones (id) ON DELETE CASCADE,
  titulo     text,
  palabras   text[] NOT NULL
);

-- Eventos de lectura. Nunca se guarda la IP.
CREATE TABLE eventos (
  id         bigserial PRIMARY KEY,
  tipo       text NOT NULL,
  edicion_id text NOT NULL,
  nota_id    text,
  pagina     integer,
  usuario    text,
  region     text,
  ciudad     text,
  fecha      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX eventos_tipo_fecha ON eventos (tipo, fecha);
