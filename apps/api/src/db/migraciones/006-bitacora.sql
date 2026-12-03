-- Bitácora del panel: quién hizo qué y cuándo. Se guarda el nombre de la cuenta en ese
-- momento para que la historia no cambie si después se renombra o desactiva la cuenta.
CREATE TABLE bitacora (
  id             integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  fecha          timestamptz NOT NULL DEFAULT now(),
  cuenta_id      text,
  cuenta_nombre  text,
  accion         text NOT NULL,
  tipo           text NOT NULL,
  objeto_id      text,
  titulo         text,
  detalle        jsonb
);
CREATE INDEX bitacora_cuenta ON bitacora (cuenta_id, id DESC);
CREATE INDEX bitacora_tipo ON bitacora (tipo, id DESC);
