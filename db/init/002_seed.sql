BEGIN;

-- categorias (25)
INSERT INTO public.categorias (nombre_categoria)
SELECT 'Categoria ' || gs
FROM generate_series(1, 25) gs;

-- cliente (25)
INSERT INTO public.cliente (nombre, apellido)
SELECT
  'Cliente' || gs,
  'Apellido' || gs
FROM generate_series(1, 25) gs;

-- empleados (25)
INSERT INTO public.empleados (nombre, apellido, edad)
SELECT
  'Empleado' || gs,
  'Apellido' || gs,
  18 + (gs % 30)
FROM generate_series(1, 25) gs;

-- proveedores (25)
INSERT INTO public.proveedores (nombre_proveedor, direccion)
SELECT
  'Proveedor ' || gs,
  'Direccion ' || gs || ', Ciudad'
FROM generate_series(1, 25) gs;

-- productos (25)
INSERT INTO public.productos (nombre_producto, id_categoria)
SELECT
  'Producto ' || gs,
  1 + ((gs - 1) % 25)
FROM generate_series(1, 25) gs;

-- stock (25)
INSERT INTO public.stock (id_producto, cantidad)
SELECT
  p.id_producto,
  10 + (p.id_producto % 40)
FROM public.productos p
ORDER BY p.id_producto
LIMIT 25;

-- proveedor_producto (>=25)
INSERT INTO public.proveedor_producto (id_proveedor, id_producto, fecha)
SELECT
  1 + ((p.id_producto - 1) % 25),
  p.id_producto,
  (CURRENT_DATE - ((p.id_producto % 90))::int)
FROM public.productos p;

-- factura_maestro (25)
INSERT INTO public.factura_maestro (id_empleado, id_cliente, fecha, estado)
SELECT
  1 + ((gs - 1) % 25),
  1 + ((gs - 1) % 25),
  (CURRENT_DATE - ((gs % 30))::int),
  CASE WHEN gs % 10 = 0 THEN 'ANULADA' ELSE 'PAGADA' END
FROM generate_series(1, 25) gs;

-- factura_detalle (>=50; 2 lineas por factura)
INSERT INTO public.factura_detalle (id_factura_m, id_producto, cantidad, precio_unitario, subtotal)
SELECT
  fm.id_factura_m,
  1 + ((fm.id_factura_m + gs) % 25),
  1 + (gs % 3),
  (5 + ((fm.id_factura_m + gs) % 20))::numeric(10,2),
  ((1 + (gs % 3)) * (5 + ((fm.id_factura_m + gs) % 20)))::numeric(10,2)
FROM public.factura_maestro fm
CROSS JOIN generate_series(1, 2) gs;

COMMIT;

