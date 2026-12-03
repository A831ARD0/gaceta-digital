-- Cuentas del panel editorial: cada persona con su usuario, contraseña y rol.
CREATE TABLE usuarios_panel (
  id             uuid PRIMARY KEY,
  usuario        text NOT NULL UNIQUE CHECK (usuario = lower(usuario) AND char_length(usuario) BETWEEN 3 AND 60),
  nombre         text NOT NULL CHECK (char_length(nombre) BETWEEN 1 AND 120),
  rol            text NOT NULL CHECK (rol IN ('admin', 'editor', 'moderador')),
  hash           text NOT NULL,
  activo         boolean NOT NULL DEFAULT true,
  version        integer NOT NULL DEFAULT 1,
  creado         timestamptz NOT NULL DEFAULT now(),
  ultimo_acceso  timestamptz
);
