import { query } from "./db.js";

export const ROLES = {
  ADMIN: "rol_admin",
  VENDEDOR: "rol_vendedor",
  INVENTARIO: "rol_inventario",
  COMPRAS: "rol_compras",
  REPORTES: "rol_reportes",
};

export function requireAuth(req, res, next) {
  if (!req.session?.user) {
    return res.status(401).json({ error: "Debes iniciar sesión" });
  }
  next();
}

export function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.session?.user) {
      return res.status(401).json({ error: "Debes iniciar sesión" });
    }
    if (!roles.includes(req.session.user.rol_db)) {
      return res.status(403).json({ error: "No tienes permiso para esta acción" });
    }
    next();
  };
}

export async function loginUser(username, password) {
  const found = await query(`SELECT * FROM public.sp_buscar_usuario_login($1)`, [username]);
  const row = found.rows[0];
  if (!row) return null;

  const check = await query(
    `SELECT (password_hash = crypt($2, password_hash)) AS valid
     FROM public.app_usuario WHERE id_usuario = $1`,
    [row.id_usuario, password]
  );
  if (!check.rows[0]?.valid) return null;

  return {
    id_usuario: row.id_usuario,
    username: row.username,
    rol_db: row.rol_db,
    nombre: row.nombre,
  };
}
