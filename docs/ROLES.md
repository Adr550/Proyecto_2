# Esquema de roles (PostgreSQL)

Credencial de conexión de calificación: usuario `proy3`, contraseña `secret`.

Los roles se crean con `CREATE ROLE` en `db/init/004_roles.sql`. La app hace `SET ROLE` según el usuario logueado.

| Rol | Uso en la tienda | Tablas / operaciones |
|-----|------------------|----------------------|
| `rol_admin` | Administrador | SELECT, INSERT, UPDATE, DELETE en tablas de negocio |
| `rol_vendedor` | Cajero / ventas | SELECT catálogo, clientes, empleados; INSERT/UPDATE facturas y stock |
| `rol_inventario` | Bodega | CRUD en categorías, productos, stock |
| `rol_compras` | Compras | CRUD proveedores y proveedor_producto; SELECT productos |
| `rol_reportes` | Analista | Solo SELECT en tablas y vista `v_ventas_por_categoria` |

## Usuarios de prueba (login en la UI)

Contraseña para todos: `secret`

| Usuario | Rol en BD |
|---------|-----------|
| admin | rol_admin |
| vendedor | rol_vendedor |
| inventario | rol_inventario |
| compras | rol_compras |
| reportes | rol_reportes |
