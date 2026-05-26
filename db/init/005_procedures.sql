BEGIN;

-- 1) Catálogo para la tienda
CREATE OR REPLACE FUNCTION public.sp_obtener_catalogo()
RETURNS TABLE (
  id_producto integer,
  nombre_producto varchar,
  id_categoria integer,
  nombre_categoria varchar,
  stock integer,
  precio numeric
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    p.id_producto,
    p.nombre_producto,
    c.id_categoria,
    c.nombre_categoria,
    COALESCE(s.cantidad, 0)::integer AS stock,
    (5 + (p.id_producto % 20))::numeric(10, 2) AS precio
  FROM public.productos p
  JOIN public.categorias c ON c.id_categoria = p.id_categoria
  LEFT JOIN public.stock s ON s.id_producto = p.id_producto
  ORDER BY p.id_producto;
$$;

-- 2) Ajustar stock (parámetros IN/OUT y excepciones)
CREATE OR REPLACE FUNCTION public.sp_ajustar_stock(
  p_id_producto integer,
  p_cantidad integer,
  OUT p_cantidad_final integer,
  OUT p_mensaje text
)
RETURNS record
LANGUAGE plpgsql
AS $$
BEGIN
  p_mensaje := 'OK';

  IF p_cantidad < 0 THEN
    p_mensaje := 'La cantidad no puede ser negativa';
    RAISE EXCEPTION '%', p_mensaje USING ERRCODE = '22023';
  END IF;

  UPDATE public.stock
  SET cantidad = p_cantidad
  WHERE id_producto = p_id_producto
  RETURNING cantidad INTO p_cantidad_final;

  IF NOT FOUND THEN
    p_mensaje := 'Producto sin registro de stock';
    RAISE EXCEPTION '%', p_mensaje USING ERRCODE = 'P0002';
  END IF;
END;
$$;

-- 3) Registrar venta (procedure con transacción explícita y ROLLBACK)
CREATE OR REPLACE PROCEDURE public.sp_registrar_venta(
  IN p_id_empleado integer,
  IN p_id_cliente integer,
  IN p_items jsonb
)
LANGUAGE plpgsql
AS $$
DECLARE
  r record;
  v_stock integer;
  v_subtotal numeric(10, 2);
  v_id_factura integer;
BEGIN
  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'La venta necesita al menos un producto';
  END IF;

  INSERT INTO public.factura_maestro (id_empleado, id_cliente, fecha, estado)
  VALUES (p_id_empleado, p_id_cliente, CURRENT_DATE, 'PAGADA')
  RETURNING id_factura_m INTO v_id_factura;

  FOR r IN
    SELECT *
    FROM jsonb_to_recordset(p_items) AS x(
      id_producto integer,
      cantidad integer,
      precio_unitario numeric
    )
  LOOP
    SELECT s.cantidad
    INTO v_stock
    FROM public.stock s
    WHERE s.id_producto = r.id_producto
    FOR UPDATE;

    IF NOT FOUND THEN
      ROLLBACK;
      RAISE EXCEPTION 'No hay stock para producto %', r.id_producto;
    END IF;

    IF v_stock < r.cantidad THEN
      ROLLBACK;
      RAISE EXCEPTION 'Stock insuficiente en producto %', r.id_producto;
    END IF;

    v_subtotal := (r.cantidad * r.precio_unitario)::numeric(10, 2);

    INSERT INTO public.factura_detalle (
      id_factura_m, id_producto, cantidad, precio_unitario, subtotal
    )
    VALUES (v_id_factura, r.id_producto, r.cantidad, r.precio_unitario, v_subtotal);

    UPDATE public.stock
    SET cantidad = cantidad - r.cantidad
    WHERE id_producto = r.id_producto;
  END LOOP;

  PERFORM set_config('app.last_factura', v_id_factura::text, true);
  COMMIT;
EXCEPTION
  WHEN OTHERS THEN
    ROLLBACK;
    RAISE;
END;
$$;

-- 4) Anular factura y devolver stock
CREATE OR REPLACE PROCEDURE public.sp_anular_factura(
  IN p_id_factura integer,
  OUT p_mensaje text
)
LANGUAGE plpgsql
AS $$
DECLARE
  r record;
  v_estado varchar;
BEGIN
  p_mensaje := 'Factura anulada';

  SELECT estado INTO v_estado
  FROM public.factura_maestro
  WHERE id_factura_m = p_id_factura
  FOR UPDATE;

  IF NOT FOUND THEN
    p_mensaje := 'Factura no encontrada';
    ROLLBACK;
    RAISE EXCEPTION '%', p_mensaje;
  END IF;

  IF v_estado = 'ANULADA' THEN
    p_mensaje := 'La factura ya estaba anulada';
    ROLLBACK;
    RAISE EXCEPTION '%', p_mensaje;
  END IF;

  FOR r IN
    SELECT id_producto, cantidad
    FROM public.factura_detalle
    WHERE id_factura_m = p_id_factura
  LOOP
    UPDATE public.stock
    SET cantidad = cantidad + r.cantidad
    WHERE id_producto = r.id_producto;
  END LOOP;

  UPDATE public.factura_maestro
  SET estado = 'ANULADA'
  WHERE id_factura_m = p_id_factura;

  COMMIT;
EXCEPTION
  WHEN OTHERS THEN
    p_mensaje := COALESCE(p_mensaje, SQLERRM);
    ROLLBACK;
    RAISE;
END;
$$;

-- 5) Vincular proveedor con producto (compras)
CREATE OR REPLACE FUNCTION public.sp_vincular_proveedor_producto(
  p_id_proveedor integer,
  p_id_producto integer,
  p_fecha date,
  OUT p_id_pp integer,
  OUT p_mensaje text
)
RETURNS record
LANGUAGE plpgsql
AS $$
BEGIN
  p_mensaje := 'Vínculo creado';

  INSERT INTO public.proveedor_producto (id_proveedor, id_producto, fecha)
  VALUES (p_id_proveedor, p_id_producto, COALESCE(p_fecha, CURRENT_DATE))
  ON CONFLICT (id_proveedor, id_producto)
  DO UPDATE SET fecha = EXCLUDED.fecha
  RETURNING id_proveedor_producto INTO p_id_pp;
EXCEPTION
  WHEN foreign_key_violation THEN
    p_mensaje := 'Proveedor o producto no existe';
    RAISE EXCEPTION '%', p_mensaje;
END;
$$;

-- 6) Login: devuelve datos si el usuario existe (la app valida el hash)
CREATE OR REPLACE FUNCTION public.sp_buscar_usuario_login(p_username text)
RETURNS TABLE (
  id_usuario integer,
  username varchar,
  password_hash text,
  rol_db varchar,
  nombre varchar
)
LANGUAGE sql
STABLE
AS $$
  SELECT u.id_usuario, u.username, u.password_hash, u.rol_db, u.nombre
  FROM public.app_usuario u
  WHERE u.username = p_username AND u.activo = true;
$$;

GRANT EXECUTE ON FUNCTION public.sp_obtener_catalogo() TO PUBLIC;
GRANT EXECUTE ON FUNCTION public.sp_ajustar_stock(integer, integer) TO PUBLIC;
GRANT EXECUTE ON PROCEDURE public.sp_registrar_venta(integer, integer, jsonb) TO PUBLIC;
GRANT EXECUTE ON PROCEDURE public.sp_anular_factura(integer, text) TO PUBLIC;
GRANT EXECUTE ON FUNCTION public.sp_vincular_proveedor_producto(integer, integer, date) TO PUBLIC;
GRANT EXECUTE ON FUNCTION public.sp_buscar_usuario_login(text) TO PUBLIC;

COMMIT;
