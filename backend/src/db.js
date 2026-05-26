import pg from "pg";

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const ROLES = new Set([
  "rol_admin",
  "rol_vendedor",
  "rol_inventario",
  "rol_compras",
  "rol_reportes",
]);

export async function query(text, params) {
  return pool.query(text, params);
}

export async function withClient(fn) {
  const client = await pool.connect();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
}

export async function queryAsRole(rolDb, text, params) {
  if (!ROLES.has(rolDb)) throw new Error("Rol de base inválido");
  return withClient(async (client) => {
    await client.query(`SET ROLE ${rolDb}`);
    try {
      return await client.query(text, params);
    } finally {
      await client.query("RESET ROLE");
    }
  });
}

export async function withRoleClient(rolDb, fn) {
  if (!ROLES.has(rolDb)) throw new Error("Rol de base inválido");
  return withClient(async (client) => {
    await client.query(`SET ROLE ${rolDb}`);
    try {
      return await fn(client);
    } finally {
      await client.query("RESET ROLE");
    }
  });
}
