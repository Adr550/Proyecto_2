BEGIN;

-- Core tables (based on your schema, using identity PKs for easier seeding)
CREATE TABLE IF NOT EXISTS public.categorias
(
  id_categoria integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre_categoria varchar NOT NULL
);

CREATE TABLE IF NOT EXISTS public.cliente
(
  id_cliente integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre varchar NOT NULL,
  apellido varchar NOT NULL
);

CREATE TABLE IF NOT EXISTS public.empleados
(
  id_empleado integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre varchar NOT NULL,
  apellido varchar NOT NULL,
  edad integer NOT NULL CHECK (edad >= 16)
);

CREATE TABLE IF NOT EXISTS public.proveedores
(
  id_proveedor integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre_proveedor varchar NOT NULL,
  direccion varchar NOT NULL
);

CREATE TABLE IF NOT EXISTS public.productos
(
  id_producto integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre_producto varchar NOT NULL,
  id_categoria integer NOT NULL REFERENCES public.categorias (id_categoria)
    ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.stock
(
  id_stock integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_producto integer NOT NULL UNIQUE REFERENCES public.productos (id_producto)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  cantidad integer NOT NULL CHECK (cantidad >= 0)
);

CREATE TABLE IF NOT EXISTS public.proveedor_producto
(
  id_proveedor_producto integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_proveedor integer NOT NULL REFERENCES public.proveedores (id_proveedor)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  id_producto integer NOT NULL REFERENCES public.productos (id_producto)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  fecha date NOT NULL,
  CONSTRAINT uq_proveedor_producto UNIQUE (id_proveedor, id_producto)
);

CREATE TABLE IF NOT EXISTS public.factura_maestro
(
  id_factura_m integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_empleado integer NOT NULL REFERENCES public.empleados (id_empleado)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  id_cliente integer NOT NULL REFERENCES public.cliente (id_cliente)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  fecha date NOT NULL,
  estado varchar NOT NULL CHECK (estado IN ('PAGADA', 'ANULADA'))
);

CREATE TABLE IF NOT EXISTS public.factura_detalle
(
  id_factura_d integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  id_factura_m integer NOT NULL REFERENCES public.factura_maestro (id_factura_m)
    ON UPDATE CASCADE ON DELETE CASCADE,
  id_producto integer NOT NULL REFERENCES public.productos (id_producto)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  cantidad integer NOT NULL CHECK (cantidad > 0),
  precio_unitario numeric(10, 2) NOT NULL CHECK (precio_unitario >= 0),
  subtotal numeric(10, 2) NOT NULL CHECK (subtotal >= 0)
);

-- Explicit indexes (2+ columns justified by typical access patterns)
CREATE INDEX IF NOT EXISTS idx_factura_maestro_fecha ON public.factura_maestro (fecha);
CREATE INDEX IF NOT EXISTS idx_factura_maestro_cliente ON public.factura_maestro (id_cliente);
CREATE INDEX IF NOT EXISTS idx_factura_detalle_factura ON public.factura_detalle (id_factura_m);
CREATE INDEX IF NOT EXISTS idx_factura_detalle_producto ON public.factura_detalle (id_producto);
CREATE INDEX IF NOT EXISTS idx_productos_categoria ON public.productos (id_categoria);
CREATE INDEX IF NOT EXISTS idx_stock_cantidad ON public.stock (cantidad);

-- VIEW used by backend to feed UI reports
CREATE OR REPLACE VIEW public.v_ventas_por_categoria AS
SELECT
  c.id_categoria,
  c.nombre_categoria,
  SUM(fd.subtotal) AS total_ventas
FROM public.factura_detalle fd
JOIN public.factura_maestro fm ON fm.id_factura_m = fd.id_factura_m
JOIN public.productos p ON p.id_producto = fd.id_producto
JOIN public.categorias c ON c.id_categoria = p.id_categoria
WHERE fm.estado = 'PAGADA'
GROUP BY c.id_categoria, c.nombre_categoria;

COMMIT;

