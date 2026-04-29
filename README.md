# Proyecto 2 — Inventario y Ventas (Docker + PostgreSQL)

Aplicación web para gestionar inventario y ventas de una tienda.

## Requisitos

- Docker Desktop (incluye `docker compose`)

## Levantar el proyecto (desde cero)

1) Crear tu `.env` a partir del ejemplo:

```bash
cp .env.example .env
```

2) Levantar todo:

```bash
docker compose up --build
```

3) Abrir:

- **Frontend**: `http://localhost:5173`
- **Backend**: `http://localhost:3000/health`

La base de datos se inicializa automáticamente con:

- `db/init/001_schema.sql` (DDL + índices + VIEW)
- `db/init/002_seed.sql` (datos de prueba, >=25 por tabla)

## Credenciales DB (fijas por rúbrica)

En `.env`:

- `POSTGRES_USER=proy2`
- `POSTGRES_PASSWORD=secret`

## Funcionalidades incluidas (rúbrica)

### CRUD (UI)

- `categorias`: crear/listar/editar/borrar
- `productos`: crear/listar/editar/borrar (incluye JOIN con categorías)

### SQL visible en UI (ejecutado desde la app)

- **JOIN (múltiples tablas)**:
  - `/api/productos` (productos + categorías)
  - `/api/reportes/top-productos` (detalle + maestro + productos)
  - `/api/reportes/ventas-por-categoria` (VIEW)
- **Subqueries**:
  - `/api/consultas/stock-bajo` (subquery con `AVG`)
  - `/api/consultas/clientes-con-compras` (`EXISTS`)
- **GROUP BY + HAVING + agregación**:
  - `/api/reportes/top-productos`
- **CTE (WITH)**:
  - `/api/consultas/cte-ventas-diarias`
- **VIEW**:
  - `public.v_ventas_por_categoria` consumida por `/api/reportes/ventas-por-categoria`
- **Transacción explícita (BEGIN/COMMIT/ROLLBACK)**:
  - `POST /api/ventas` crea una venta, inserta maestro/detalle y descuenta stock; hace `ROLLBACK` si no hay stock.

### Exportar CSV (UI)

En la pestaña **Reportes/Consultas SQL** hay botón **Exportar CSV** para `Ventas por categoría`.

## Estructura

- `docker-compose.yml`
- `db/init/*.sql`
- `backend/` (Node.js + Express + `pg` con SQL explícito)
- `frontend/` (React + Vite)

