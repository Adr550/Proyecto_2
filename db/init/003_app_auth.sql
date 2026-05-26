BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.app_usuario
(
  id_usuario integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username varchar(60) NOT NULL UNIQUE,
  password_hash text NOT NULL,
  rol_db varchar(60) NOT NULL,
  nombre varchar(120) NOT NULL,
  activo boolean NOT NULL DEFAULT true
);

COMMIT;
