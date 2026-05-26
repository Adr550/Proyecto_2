BEGIN;

-- Contraseña de prueba para todos: secret
INSERT INTO public.app_usuario (username, password_hash, rol_db, nombre)
VALUES
  ('admin',     crypt('secret', gen_salt('bf', 10)), 'rol_admin',     'Admin sistema'),
  ('vendedor',  crypt('secret', gen_salt('bf', 10)), 'rol_vendedor',  'Cajero prueba'),
  ('inventario',crypt('secret', gen_salt('bf', 10)), 'rol_inventario','Bodega prueba'),
  ('compras',   crypt('secret', gen_salt('bf', 10)), 'rol_compras',   'Compras prueba'),
  ('reportes',  crypt('secret', gen_salt('bf', 10)), 'rol_reportes',  'Analista prueba')
ON CONFLICT (username) DO NOTHING;

COMMIT;
