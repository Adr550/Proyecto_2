BEGIN;

-- 5 roles de negocio (sin login directo; el backend hace SET ROLE)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rol_admin') THEN
    CREATE ROLE rol_admin NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rol_vendedor') THEN
    CREATE ROLE rol_vendedor NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rol_inventario') THEN
    CREATE ROLE rol_inventario NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rol_compras') THEN
    CREATE ROLE rol_compras NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rol_reportes') THEN
    CREATE ROLE rol_reportes NOLOGIN;
  END IF;
END
$$;

-- El usuario de calificación puede asumir cada rol
GRANT rol_admin, rol_vendedor, rol_inventario, rol_compras, rol_reportes TO proy3;

-- Permisos base: solo lo que cada rol necesita
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM rol_admin, rol_vendedor, rol_inventario, rol_compras, rol_reportes;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM rol_admin, rol_vendedor, rol_inventario, rol_compras, rol_reportes;

-- rol_admin: casi todo
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO rol_admin;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO rol_admin;
GRANT SELECT ON public.v_ventas_por_categoria TO rol_admin;

-- rol_vendedor: ventas y lectura de catálogo
GRANT SELECT ON public.categorias, public.productos, public.stock, public.cliente, public.empleados TO rol_vendedor;
GRANT SELECT, INSERT, UPDATE ON public.factura_maestro, public.factura_detalle TO rol_vendedor;
GRANT UPDATE ON public.stock TO rol_vendedor;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO rol_vendedor;
GRANT SELECT ON public.v_ventas_por_categoria TO rol_vendedor;
REVOKE DELETE ON public.factura_maestro, public.factura_detalle FROM rol_vendedor;

-- rol_inventario: productos, categorías, stock
GRANT SELECT, INSERT, UPDATE, DELETE ON public.categorias, public.productos, public.stock TO rol_inventario;
GRANT SELECT ON public.proveedores, public.proveedor_producto TO rol_inventario;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO rol_inventario;

-- rol_compras: proveedores
GRANT SELECT, INSERT, UPDATE, DELETE ON public.proveedores, public.proveedor_producto TO rol_compras;
GRANT SELECT ON public.productos, public.categorias TO rol_compras;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO rol_compras;

-- rol_reportes: solo lectura
GRANT SELECT ON
  public.categorias,
  public.productos,
  public.stock,
  public.cliente,
  public.empleados,
  public.proveedores,
  public.proveedor_producto,
  public.factura_maestro,
  public.factura_detalle
TO rol_reportes;
GRANT SELECT ON public.v_ventas_por_categoria TO rol_reportes;

-- Tabla de login: solo el dueño de la app escribe; roles leen su fila si hace falta
GRANT SELECT ON public.app_usuario TO rol_admin;
REVOKE ALL ON public.app_usuario FROM rol_vendedor, rol_inventario, rol_compras, rol_reportes;

COMMIT;
