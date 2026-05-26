# Proyecto 3 — Tienda (inventario, ventas y seguridad en BD)

Rama de entrega: **`proyecto-3`**

Sistema web para una tienda que vende productos por categoría, compra a proveedores y registra ventas con empleados y clientes. El Proyecto 3 suma lo del Proyecto 2 (consultas SQL, reportes, transacciones) y agrega **roles en PostgreSQL**, **stored procedures**, **ORM** y **login por sesión**.

Curso: CC3088 — Bases de Datos 1 (Ciclo 1, 2026).  
DBMS: **PostgreSQL** (mismo que en el Proyecto 2).

---

## Qué hace la tienda (negocio)

- Los **productos** pertenecen a **categorías**.
- Se compran a **proveedores** (relación proveedor–producto).
- Los **clientes** compran en la tienda; un **empleado** atiende cada venta.
- Una venta tiene **maestro** (quién vendió, a quién, fecha, estado) y **detalle** (productos, cantidades, precios).
- Hay **stock** por producto; al vender se descuenta.
- La app permite **reportes** (ventas por categoría, top productos, etc.) y cada usuario solo debe ver/hacer lo que su **rol** permite.

---

## Requisitos en tu máquina

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (incluye `docker compose`)

No hace falta instalar Node ni PostgreSQL en el host si usas Docker.

---

## Levantar el proyecto desde cero

1. Clona el repo y cambia a la rama correcta:

```bash
git clone <url-del-repo>
cd Proyecto_2
git checkout proyecto-3
```

2. Crea el archivo de variables (copia el ejemplo):

```bash
cp .env.example .env
```

No cambies usuario ni contraseña de la base si vas a entregar: la rúbrica pide **`proy3`** / **`secret`**.

3. Levanta los contenedores:

```bash
docker compose up
```

La primera vez (o si cambiaste Dockerfiles o dependencias):

```bash
docker compose up --build
```

4. Abre en el navegador:

| Servicio   | URL |
|-----------|-----|
| Frontend  | http://localhost:5173 |
| Backend   | http://localhost:3000/health |

Si el backend responde `{"ok":true,...}`, la base ya está conectada.

5. Para bajar todo: `Ctrl+C` en la terminal donde corre compose, o en otra terminal:

```bash
docker compose down
```

Para empezar la base **desde cero** (borra datos locales):

```bash
docker compose down -v
docker compose up --build
```

---

## Credenciales (calificación)

En `.env` / `.env.example`:

| Variable | Valor |
|----------|--------|
| `POSTGRES_USER` | `proy3` |
| `POSTGRES_PASSWORD` | `secret` |
| `POSTGRES_DB` | `tienda` |

`DATABASE_URL` apunta al servicio `db` dentro de Docker:

`postgresql://proy3:secret@db:5432/tienda`

El puerto expuesto al host es **5433** (por si conectas con un cliente SQL desde tu PC).

---

## Qué levanta Docker

`docker-compose.yml` define tres servicios:

- **db** — PostgreSQL 16; al crear el volumen por primera vez ejecuta los `.sql` en `db/init/`.
- **backend** — API Node.js + Express.
- **frontend** — React + Vite.

Scripts de base (orden alfabético en la carpeta):

| Archivo | Contenido |
|---------|-----------|
| `001_schema.sql` | Tablas, índices, vista `v_ventas_por_categoria` |
| `002_seed.sql` | Datos de prueba (≥25 filas por tabla principal) |
| `003_app_auth.sql` | Tabla `app_usuario` para login |
| `004_roles.sql` | 5 roles con `CREATE ROLE`, `GRANT` y `REVOKE` |
| `005_procedures.sql` | Stored procedures del negocio |
| `006_seed_users.sql` | Usuarios de prueba (uno por rol) |

Detalle de permisos: ver `docs/ROLES.md`.

---

## Login y roles

Contraseña de todos los usuarios de prueba: **`secret`**

| Usuario | Rol |
|---------|-----|
| admin | rol_admin |
| vendedor | rol_vendedor |
| inventario | rol_inventario |
| compras | rol_compras |
| reportes | rol_reportes |

El backend valida la sesión con cookies y hace `SET ROLE` en PostgreSQL según el rol del usuario.

---

## Stored procedures (invocados desde el backend)

| Procedure / función | Uso |
|---------------------|-----|
| `sp_registrar_venta` | Crear venta; `COMMIT` / `ROLLBACK` explícitos |
| `sp_anular_factura` | Anular factura y devolver stock |
| `sp_ajustar_stock` | Ajustar cantidad; parámetros OUT y excepciones |
| `sp_obtener_catalogo` | Catálogo de la tienda |
| `sp_vincular_proveedor_producto` | Compras: proveedor ↔ producto |
| `sp_buscar_usuario_login` | Login |

---

## ORM (Prisma)

CRUD de **categorías** y **productos** con Prisma (`backend/prisma/schema.prisma`).  
Reportes y ventas usan SQL o procedures.

---

## Funcionalidades del Proyecto 2 que se mantienen

### CRUD en la interfaz

- Categorías y productos (listar, crear, editar, borrar).
- Productos muestran la categoría (JOIN).

### Consultas SQL (desde el backend / pestaña Reportes)

- **JOIN**: productos con categorías; top productos; ventas por categoría (vista).
- **Subconsultas**: stock bajo del promedio; clientes con compras (`EXISTS`).
- **GROUP BY / HAVING**: top productos.
- **CTE (`WITH`)**: ventas diarias últimos 30 días.
- **Vista**: `v_ventas_por_categoria`.
- **Transacción explícita**: `POST /api/ventas` usa `BEGIN` / `COMMIT` / `ROLLBACK` si falla el stock.

### Exportar CSV

En **Reportes**, botón para exportar ventas por categoría.

### Tienda (carrito)

Pestaña **Tienda**: catálogo, carrito y registro de venta con empleado y cliente.

---

## Estructura del repositorio

```
.
├── docker-compose.yml
├── .env.example
├── docs/ROLES.md     # permisos por rol
├── db/init/          # SQL de esquema, datos, roles y procedures
├── backend/          # Express + Prisma + procedures
│   └── prisma/
└── frontend/         # React + Vite
```

---

## Notas para entregar

- Código en la rama **`proyecto-3`** del repo del Proyecto 2.
- Debe levantar con **`docker compose up`** y credenciales **`proy3`** / **`secret`**.
- Sin roles creados con `CREATE ROLE` en el DBMS no se califica la parte de seguridad.
- Revisa en Canvas la fecha límite y que todo esté en GitHub antes del cierre.
