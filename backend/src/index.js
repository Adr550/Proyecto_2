import "dotenv/config";
import express from "express";
import cors from "cors";
import session from "express-session";
import { z } from "zod";
import { prisma } from "./prisma.js";
import { query, queryAsRole, withRoleClient } from "./db.js";
import {
  ROLES,
  requireAuth,
  requireRoles,
  loginUser,
} from "./auth.js";

const app = express();

const frontendOrigin = process.env.FRONTEND_ORIGIN || "http://localhost:5173";

app.use(
  cors({
    origin: frontendOrigin,
    credentials: true,
  })
);
app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET || "tienda-session-dev",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      maxAge: 1000 * 60 * 60 * 8,
      sameSite: "lax",
    },
  })
);

function userRole(req) {
  return req.session.user.rol_db;
}

app.get("/health", async (_req, res) => {
  const r = await query("SELECT 1 AS ok");
  res.json({ ok: true, db: r.rows[0].ok });
});

// --- Auth ---
app.post("/api/auth/login", async (req, res) => {
  const schema = z.object({
    username: z.string().min(1),
    password: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Usuario y contraseña requeridos" });

  try {
    const user = await loginUser(parsed.data.username, parsed.data.password);
    if (!user) return res.status(401).json({ error: "Credenciales incorrectas" });

    req.session.user = user;
    res.json({ user });
  } catch (e) {
    res.status(500).json({ error: e?.message ?? "Error en login" });
  }
});

app.post("/api/auth/logout", requireAuth, (req, res) => {
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

app.get("/api/auth/me", (req, res) => {
  if (!req.session?.user) return res.status(401).json({ error: "Sin sesión" });
  res.json({ user: req.session.user });
});

// --- Catálogo (SP) ---
app.get(
  "/api/catalogo",
  requireAuth,
  requireRoles(ROLES.ADMIN, ROLES.VENDEDOR, ROLES.INVENTARIO),
  async (req, res) => {
    try {
      const r = await queryAsRole(userRole(req), "SELECT * FROM public.sp_obtener_catalogo()");
      res.json(r.rows);
    } catch (e) {
      res.status(400).json({ error: e?.message ?? "Error" });
    }
  }
);

app.get(
  "/api/clientes",
  requireAuth,
  requireRoles(ROLES.ADMIN, ROLES.VENDEDOR),
  async (req, res) => {
    const r = await queryAsRole(
      userRole(req),
      "SELECT id_cliente, nombre, apellido FROM public.cliente ORDER BY id_cliente"
    );
    res.json(r.rows);
  }
);

app.get(
  "/api/empleados",
  requireAuth,
  requireRoles(ROLES.ADMIN, ROLES.VENDEDOR),
  async (req, res) => {
    const r = await queryAsRole(
      userRole(req),
      "SELECT id_empleado, nombre, apellido FROM public.empleados ORDER BY id_empleado"
    );
    res.json(r.rows);
  }
);

// --- CRUD categorías (ORM) ---
app.get(
  "/api/categorias",
  requireAuth,
  requireRoles(ROLES.ADMIN, ROLES.INVENTARIO),
  async (_req, res) => {
    const rows = await prisma.categorias.findMany({ orderBy: { id_categoria: "asc" } });
    res.json(rows);
  }
);

app.post(
  "/api/categorias",
  requireAuth,
  requireRoles(ROLES.ADMIN, ROLES.INVENTARIO),
  async (req, res) => {
    const schema = z.object({ nombre_categoria: z.string().min(1) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.message });

    const row = await prisma.categorias.create({
      data: { nombre_categoria: parsed.data.nombre_categoria },
    });
    res.status(201).json(row);
  }
);

app.put(
  "/api/categorias/:id",
  requireAuth,
  requireRoles(ROLES.ADMIN, ROLES.INVENTARIO),
  async (req, res) => {
    const id = Number(req.params.id);
    const schema = z.object({ nombre_categoria: z.string().min(1) });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "id inválido" });
    if (!parsed.success) return res.status(400).json({ error: parsed.error.message });

    try {
      const row = await prisma.categorias.update({
        where: { id_categoria: id },
        data: { nombre_categoria: parsed.data.nombre_categoria },
      });
      res.json(row);
    } catch {
      res.status(404).json({ error: "Categoría no encontrada" });
    }
  }
);

app.delete(
  "/api/categorias/:id",
  requireAuth,
  requireRoles(ROLES.ADMIN, ROLES.INVENTARIO),
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "id inválido" });
    try {
      await prisma.categorias.delete({ where: { id_categoria: id } });
      res.status(204).send();
    } catch {
      res.status(404).json({ error: "Categoría no encontrada" });
    }
  }
);

// --- CRUD productos (ORM + JOIN manual en listado) ---
app.get(
  "/api/productos",
  requireAuth,
  requireRoles(ROLES.ADMIN, ROLES.INVENTARIO),
  async (req, res) => {
    const r = await queryAsRole(
      userRole(req),
      `SELECT p.id_producto, p.nombre_producto, c.id_categoria, c.nombre_categoria
       FROM public.productos p
       JOIN public.categorias c ON c.id_categoria = p.id_categoria
       ORDER BY p.id_producto`
    );
    res.json(r.rows);
  }
);

app.post(
  "/api/productos",
  requireAuth,
  requireRoles(ROLES.ADMIN, ROLES.INVENTARIO),
  async (req, res) => {
    const schema = z.object({
      nombre_producto: z.string().min(1),
      id_categoria: z.number().int().positive(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.message });

    const row = await prisma.productos.create({ data: parsed.data });
    res.status(201).json(row);
  }
);

app.put(
  "/api/productos/:id",
  requireAuth,
  requireRoles(ROLES.ADMIN, ROLES.INVENTARIO),
  async (req, res) => {
    const id = Number(req.params.id);
    const schema = z.object({
      nombre_producto: z.string().min(1),
      id_categoria: z.number().int().positive(),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "id inválido" });
    if (!parsed.success) return res.status(400).json({ error: parsed.error.message });

    try {
      const row = await prisma.productos.update({
        where: { id_producto: id },
        data: parsed.data,
      });
      res.json(row);
    } catch {
      res.status(404).json({ error: "Producto no encontrado" });
    }
  }
);

app.delete(
  "/api/productos/:id",
  requireAuth,
  requireRoles(ROLES.ADMIN, ROLES.INVENTARIO),
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "id inválido" });
    try {
      await prisma.productos.delete({ where: { id_producto: id } });
      res.status(204).send();
    } catch {
      res.status(404).json({ error: "Producto no encontrado" });
    }
  }
);

// --- Stock (SP ajustar) ---
app.put(
  "/api/stock/:id_producto",
  requireAuth,
  requireRoles(ROLES.ADMIN, ROLES.INVENTARIO),
  async (req, res) => {
    const id_producto = Number(req.params.id_producto);
    const schema = z.object({ cantidad: z.number().int().min(0) });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(id_producto)) return res.status(400).json({ error: "id inválido" });
    if (!parsed.success) return res.status(400).json({ error: parsed.error.message });

    try {
      const r = await query(
        `SELECT * FROM public.sp_ajustar_stock($1, $2)`,
        [id_producto, parsed.data.cantidad]
      );
      res.json(r.rows[0]);
    } catch (e) {
      res.status(400).json({ error: e?.message ?? "No se pudo ajustar stock" });
    }
  }
);

// --- Proveedores (compras) ---
app.get(
  "/api/proveedores",
  requireAuth,
  requireRoles(ROLES.ADMIN, ROLES.COMPRAS),
  async (req, res) => {
    const r = await queryAsRole(
      userRole(req),
      "SELECT id_proveedor, nombre_proveedor, direccion FROM public.proveedores ORDER BY id_proveedor"
    );
    res.json(r.rows);
  }
);

app.post(
  "/api/proveedor-producto",
  requireAuth,
  requireRoles(ROLES.ADMIN, ROLES.COMPRAS),
  async (req, res) => {
    const schema = z.object({
      id_proveedor: z.number().int().positive(),
      id_producto: z.number().int().positive(),
      fecha: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.message });

    try {
      const r = await query(
        `SELECT * FROM public.sp_vincular_proveedor_producto($1, $2, $3::date)`,
        [parsed.data.id_proveedor, parsed.data.id_producto, parsed.data.fecha ?? null]
      );
      res.status(201).json(r.rows[0]);
    } catch (e) {
      res.status(400).json({ error: e?.message ?? "Error" });
    }
  }
);

// --- Reportes ---
const reportRoles = [ROLES.ADMIN, ROLES.REPORTES, ROLES.VENDEDOR];

app.get("/api/reportes/top-productos", requireAuth, requireRoles(...reportRoles), async (req, res) => {
  const min = Number(req.query.min_total ?? 0);
  const r = await queryAsRole(
    userRole(req),
    `SELECT p.id_producto, p.nombre_producto,
            SUM(fd.cantidad) AS unidades_vendidas,
            SUM(fd.subtotal) AS total_vendido
     FROM public.factura_detalle fd
     JOIN public.factura_maestro fm ON fm.id_factura_m = fd.id_factura_m
     JOIN public.productos p ON p.id_producto = fd.id_producto
     WHERE fm.estado = 'PAGADA'
     GROUP BY p.id_producto, p.nombre_producto
     HAVING SUM(fd.subtotal) >= $1
     ORDER BY total_vendido DESC
     LIMIT 20`,
    [Number.isFinite(min) ? min : 0]
  );
  res.json(r.rows);
});

app.get(
  "/api/reportes/ventas-por-categoria",
  requireAuth,
  requireRoles(...reportRoles),
  async (req, res) => {
    const r = await queryAsRole(
      userRole(req),
      "SELECT id_categoria, nombre_categoria, total_ventas FROM public.v_ventas_por_categoria ORDER BY total_ventas DESC"
    );
    res.json(r.rows);
  }
);

app.get(
  "/api/consultas/stock-bajo",
  requireAuth,
  requireRoles(...reportRoles, ROLES.INVENTARIO),
  async (req, res) => {
    const r = await queryAsRole(
      userRole(req),
      `SELECT p.id_producto, p.nombre_producto, s.cantidad
       FROM public.stock s
       JOIN public.productos p ON p.id_producto = s.id_producto
       WHERE s.cantidad < (SELECT AVG(s2.cantidad) FROM public.stock s2)
       ORDER BY s.cantidad ASC`
    );
    res.json(r.rows);
  }
);

app.get(
  "/api/consultas/clientes-con-compras",
  requireAuth,
  requireRoles(...reportRoles),
  async (req, res) => {
    const r = await queryAsRole(
      userRole(req),
      `SELECT c.id_cliente, c.nombre, c.apellido
       FROM public.cliente c
       WHERE EXISTS (
         SELECT 1 FROM public.factura_maestro fm
         WHERE fm.id_cliente = c.id_cliente AND fm.estado = 'PAGADA'
       )
       ORDER BY c.id_cliente`
    );
    res.json(r.rows);
  }
);

app.get(
  "/api/consultas/cte-ventas-diarias",
  requireAuth,
  requireRoles(...reportRoles),
  async (req, res) => {
    const r = await queryAsRole(
      userRole(req),
      `WITH ventas AS (
         SELECT fm.fecha, SUM(fd.subtotal) AS total
         FROM public.factura_maestro fm
         JOIN public.factura_detalle fd ON fd.id_factura_m = fm.id_factura_m
         WHERE fm.estado = 'PAGADA' AND fm.fecha >= (CURRENT_DATE - 30)
         GROUP BY fm.fecha
       )
       SELECT fecha, total FROM ventas ORDER BY fecha DESC`
    );
    res.json(r.rows);
  }
);

// --- Ventas (procedure) ---
app.post(
  "/api/ventas",
  requireAuth,
  requireRoles(ROLES.ADMIN, ROLES.VENDEDOR),
  async (req, res) => {
    const schema = z.object({
      id_empleado: z.number().int().positive(),
      id_cliente: z.number().int().positive(),
      items: z
        .array(
          z.object({
            id_producto: z.number().int().positive(),
            cantidad: z.number().int().positive(),
            precio_unitario: z.number().positive(),
          })
        )
        .min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.message });

    try {
      const itemsJson = JSON.stringify(parsed.data.items);
      const result = await withRoleClient(userRole(req), async (client) => {
        await client.query(
          `CALL public.sp_registrar_venta($1::int, $2::int, $3::jsonb)`,
          [parsed.data.id_empleado, parsed.data.id_cliente, itemsJson]
        );
        const last = await client.query(
          `SELECT current_setting('app.last_factura', true)::int AS id_factura_m`
        );
        return { id_factura_m: last.rows[0]?.id_factura_m };
      });
      res.status(201).json(result);
    } catch (e) {
      res.status(400).json({ error: e?.message ?? "Error creando venta" });
    }
  }
);

app.post(
  "/api/ventas/:id/anular",
  requireAuth,
  requireRoles(ROLES.ADMIN, ROLES.VENDEDOR),
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "id inválido" });

    try {
      await withRoleClient(userRole(req), async (client) => {
        await client.query(`CALL public.sp_anular_factura($1::int, NULL::text)`, [id]);
      });
      res.json({ ok: true, id_factura_m: id });
    } catch (e) {
      res.status(400).json({ error: e?.message ?? "No se pudo anular" });
    }
  }
);

const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => {
  console.log(`Backend listening on ${port}`);
});
