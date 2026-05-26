import React, { useEffect, useMemo, useState, createContext, useContext } from "react";

const API_URL = import.meta.env.VITE_API_URL || "";

const AuthCtx = createContext(null);

async function api(path, opts = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    ...opts,
  });
  if (res.status === 401 && !path.includes("/auth/login")) {
    throw new Error("Sesión expirada. Vuelve a iniciar sesión.");
  }
  if (!res.ok) {
    let msg = `Error ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  if (res.status === 204) return null;
  return res.json();
}

function formatMoney(n) {
  const x = Number(n ?? 0);
  return x.toLocaleString(undefined, { style: "currency", currency: "USD" });
}

function canSeeTab(rol, tabId) {
  const map = {
    rol_admin: ["tienda", "admin", "compras", "reportes"],
    rol_vendedor: ["tienda", "admin"],
    rol_inventario: ["admin"],
    rol_compras: ["compras"],
    rol_reportes: ["reportes"],
  };
  return (map[rol] || []).includes(tabId);
}

function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    try {
      const data = await api("/api/auth/me");
      setUser(data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function login(username, password) {
    const data = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    setUser(data.user);
    return data.user;
  }

  async function logout() {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch {
      // si ya no hay sesión, igual limpiamos
    }
    setUser(null);
  }

  return (
    <AuthCtx.Provider value={{ user, loading, login, logout, refresh }}>
      {children}
    </AuthCtx.Provider>
  );
}

function useAuth() {
  return useContext(AuthCtx);
}

function Login() {
  const { login } = useAuth();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("secret");
  const [error, setError] = useState("");

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    try {
      await login(username, password);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="loginWrap">
      <form className="card loginCard" onSubmit={onSubmit}>
        <h1>Tienda UVG</h1>
        <p className="muted">Proyecto 3 — inicia sesión</p>

        <label>
          <span className="muted">Usuario</span>
          <input value={username} onChange={(e) => setUsername(e.target.value)} />
        </label>
        <label>
          <span className="muted">Contraseña</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        <button className="btn" type="submit">
          Entrar
        </button>

        {error && <div className="error">{error}</div>}

        <div className="loginHint muted">
          Prueba: admin, vendedor, inventario, compras, reportes — clave: secret
        </div>
      </form>
    </div>
  );
}

function Table({ rows, columns, keyField }) {
  return (
    <table>
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c.key}>{c.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r[keyField]}>
            {columns.map((c) => (
              <td key={c.key}>{r[c.key]}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function exportCsv(filename, rows, columns) {
  const header = columns.map((c) => c.label).join(",");
  const body = rows
    .map((r) =>
      columns
        .map((c) => {
          const v = r[c.key] ?? "";
          const s = String(v).replaceAll('"', '""');
          return `"${s}"`;
        })
        .join(",")
    )
    .join("\n");
  const csv = `${header}\n${body}\n`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function AppShell() {
  const { user, loading, logout } = useAuth();
  const allTabs = useMemo(
    () => [
      { id: "tienda", label: "Tienda" },
      { id: "admin", label: "Admin" },
      { id: "compras", label: "Compras" },
      { id: "reportes", label: "Reportes" },
    ],
    []
  );
  const tabs = useMemo(
    () => allTabs.filter((t) => canSeeTab(user?.rol_db, t.id)),
    [allTabs, user]
  );
  const [tab, setTab] = useState("tienda");

  useEffect(() => {
    if (tabs.length && !tabs.find((t) => t.id === tab)) {
      setTab(tabs[0].id);
    }
  }, [tabs, tab]);

  if (loading) return <div className="containerWide">Cargando…</div>;
  if (!user) return <Login />;

  return (
    <div className="appShell">
      <header className="topbar">
        <div className="brand">
          <div className="logoMark" aria-hidden="true" />
          <div>
            <div className="brandTitle">Tienda UVG</div>
            <div className="brandSub muted">
              {user.nombre} ({user.rol_db.replace("rol_", "")})
            </div>
          </div>
        </div>

        <nav className="tabs">
          {tabs.map((t) => (
            <button
              key={t.id}
              className={tab === t.id ? "active" : ""}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <button className="btn" onClick={() => logout()}>
          Salir
        </button>
      </header>

      <main className="containerWide">
        {tab === "tienda" && <Tienda />}
        {tab === "admin" && <Admin rol={user.rol_db} />}
        {tab === "compras" && <Compras />}
        {tab === "reportes" && <Reportes />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}

function Tienda() {
  const [catalogo, setCatalogo] = useState([]);
  const [cats, setCats] = useState([]);
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const [cart, setCart] = useState(() => new Map());
  const [clientes, setClientes] = useState([]);
  const [empleados, setEmpleados] = useState([]);
  const [idCliente, setIdCliente] = useState("");
  const [idEmpleado, setIdEmpleado] = useState("");
  const [checkoutError, setCheckoutError] = useState("");
  const [checkoutOk, setCheckoutOk] = useState("");
  const [loading, setLoading] = useState(true);

  async function refresh() {
    setLoading(true);
    setCheckoutError("");
    try {
      const [catRows, clientesRows, empleadosRows] = await Promise.all([
        api("/api/catalogo"),
        api("/api/clientes"),
        api("/api/empleados"),
      ]);
      setCatalogo(catRows);
      setCats(
        Array.from(
          new Map(catRows.map((p) => [p.id_categoria, p.nombre_categoria])).entries()
        ).map(([id_categoria, nombre_categoria]) => ({ id_categoria, nombre_categoria }))
      );
      setClientes(clientesRows);
      setEmpleados(empleadosRows);
      if (!idCliente && clientesRows[0]) setIdCliente(String(clientesRows[0].id_cliente));
      if (!idEmpleado && empleadosRows[0]) setIdEmpleado(String(empleadosRows[0].id_empleado));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh().catch((e) => setCheckoutError(e.message));
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return catalogo.filter((p) => {
      if (cat !== "all" && String(p.id_categoria) !== String(cat)) return false;
      if (!needle) return true;
      return (
        String(p.nombre_producto).toLowerCase().includes(needle) ||
        String(p.nombre_categoria).toLowerCase().includes(needle)
      );
    });
  }, [catalogo, cat, q]);

  const cartItems = useMemo(() => {
    const items = [];
    for (const [id_producto, qty] of cart.entries()) {
      const p = catalogo.find((x) => x.id_producto === id_producto);
      if (!p) continue;
      items.push({ ...p, qty });
    }
    return items.sort((a, b) => a.id_producto - b.id_producto);
  }, [cart, catalogo]);

  const totals = useMemo(() => {
    const subtotal = cartItems.reduce((acc, it) => acc + Number(it.precio) * it.qty, 0);
    return { subtotal };
  }, [cartItems]);

  function addToCart(p) {
    setCheckoutOk("");
    setCheckoutError("");
    if (Number(p.stock) <= 0) {
      setCheckoutError("Este producto está sin stock.");
      return;
    }
    setCart((prev) => {
      const next = new Map(prev);
      const curr = next.get(p.id_producto) ?? 0;
      const wanted = curr + 1;
      if (wanted > Number(p.stock)) return next;
      next.set(p.id_producto, wanted);
      return next;
    });
  }

  function setQty(id_producto, qty, stock) {
    setCheckoutOk("");
    setCheckoutError("");
    setCart((prev) => {
      const next = new Map(prev);
      const safe = Math.max(0, Math.min(Number(qty) || 0, Number(stock) || 0));
      if (safe <= 0) next.delete(id_producto);
      else next.set(id_producto, safe);
      return next;
    });
  }

  async function checkout() {
    setCheckoutOk("");
    setCheckoutError("");
    try {
      const items = cartItems.map((it) => ({
        id_producto: it.id_producto,
        cantidad: it.qty,
        precio_unitario: Number(it.precio),
      }));
      const r = await api("/api/ventas", {
        method: "POST",
        body: JSON.stringify({
          id_empleado: Number(idEmpleado),
          id_cliente: Number(idCliente),
          items,
        }),
      });
      setCart(new Map());
      setCheckoutOk(`Compra realizada. Factura #${r.id_factura_m}`);
      await refresh();
    } catch (e) {
      setCheckoutError(e.message);
    }
  }

  return (
    <div className="storeLayout">
      <section className="storeMain">
        <div className="hero cardSoft">
          <div className="heroTitle">Catálogo</div>
          <button className="btn" onClick={() => refresh().catch((e) => setCheckoutError(e.message))}>
            Refrescar
          </button>
        </div>

        <div className="filters cardSoft">
          <div className="filterGroup">
            <div className="muted">Buscar</div>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Producto…" />
          </div>
          <div className="filterGroup">
            <div className="muted">Categoría</div>
            <select value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="all">Todas</option>
              {cats.map((c) => (
                <option key={c.id_categoria} value={c.id_categoria}>
                  {c.nombre_categoria}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="cardSoft">Cargando…</div>
        ) : (
          <div className="productGrid">
            {filtered.map((p) => (
              <div key={p.id_producto} className="productCard">
                <div className="productName">{p.nombre_producto}</div>
                <div className="muted">{p.nombre_categoria}</div>
                <div className="productPrice">{formatMoney(p.precio)}</div>
                <div className="muted">Stock: {p.stock}</div>
                <button className="btn" onClick={() => addToCart(p)} disabled={Number(p.stock) <= 0}>
                  Agregar
                </button>
              </div>
            ))}
          </div>
        )}

        {checkoutOk && <div className="okBanner">{checkoutOk}</div>}
        {checkoutError && <div className="error">{checkoutError}</div>}
      </section>

      <aside className="cartSidebar">
        <div className="cartTitle">Carrito</div>
        {cartItems.map((it) => (
          <div key={it.id_producto} className="cartRow">
            <span>{it.nombre_producto}</span>
            <input
              value={String(it.qty)}
              onChange={(e) => setQty(it.id_producto, e.target.value, it.stock)}
            />
          </div>
        ))}
        <div className="total">{formatMoney(totals.subtotal)}</div>
        <select value={idCliente} onChange={(e) => setIdCliente(e.target.value)}>
          {clientes.map((c) => (
            <option key={c.id_cliente} value={c.id_cliente}>
              {c.nombre} {c.apellido}
            </option>
          ))}
        </select>
        <select value={idEmpleado} onChange={(e) => setIdEmpleado(e.target.value)}>
          {empleados.map((e1) => (
            <option key={e1.id_empleado} value={e1.id_empleado}>
              {e1.nombre} {e1.apellido}
            </option>
          ))}
        </select>
        <button className="btn" onClick={checkout} disabled={cartItems.length === 0}>
          Comprar
        </button>
      </aside>
    </div>
  );
}

function Admin({ rol }) {
  const subAll = [
    { id: "categorias", label: "Categorías", roles: ["rol_admin", "rol_inventario"] },
    { id: "productos", label: "Productos", roles: ["rol_admin", "rol_inventario"] },
    { id: "ventas", label: "Venta manual", roles: ["rol_admin", "rol_vendedor"] },
  ];
  const tabs = subAll.filter((t) => t.roles.includes(rol));
  const [tab, setTab] = useState(tabs[0]?.id ?? "categorias");

  if (!tabs.length) {
    return <div className="card">Tu rol no usa esta sección.</div>;
  }

  return (
    <div>
      <div className="subnav">
        {tabs.map((t) => (
          <button
            key={t.id}
            className={tab === t.id ? "active" : ""}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "categorias" && <Categorias />}
      {tab === "productos" && <Productos />}
      {tab === "ventas" && <Ventas />}
    </div>
  );
}

function Categorias() {
  const [rows, setRows] = useState([]);
  const [nombre, setNombre] = useState("");
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState("");

  async function refresh() {
    setRows(await api("/api/categorias"));
  }

  useEffect(() => {
    refresh().catch((e) => setError(e.message));
  }, []);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    try {
      if (editId) {
        await api(`/api/categorias/${editId}`, {
          method: "PUT",
          body: JSON.stringify({ nombre_categoria: nombre }),
        });
      } else {
        await api("/api/categorias", {
          method: "POST",
          body: JSON.stringify({ nombre_categoria: nombre }),
        });
      }
      setNombre("");
      setEditId(null);
      await refresh();
    } catch (e2) {
      setError(e2.message);
    }
  }

  return (
    <div className="grid">
      <div className="card">
        <h2>Categorías</h2>
        <Table
          rows={rows}
          keyField="id_categoria"
          columns={[
            { key: "id_categoria", label: "ID" },
            { key: "nombre_categoria", label: "Nombre" },
          ]}
        />
        {error && <div className="error">{error}</div>}
      </div>
      <div className="card">
        <form onSubmit={onSubmit} className="row">
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre" />
          <button className="btn" type="submit">
            {editId ? "Guardar" : "Crear"}
          </button>
        </form>
      </div>
    </div>
  );
}

function Productos() {
  const [rows, setRows] = useState([]);
  const [cats, setCats] = useState([]);
  const [nombre, setNombre] = useState("");
  const [catId, setCatId] = useState("");
  const [error, setError] = useState("");

  async function refresh() {
    const [prods, categorias] = await Promise.all([
      api("/api/productos"),
      api("/api/categorias"),
    ]);
    setRows(prods);
    setCats(categorias);
    if (!catId && categorias[0]) setCatId(String(categorias[0].id_categoria));
  }

  useEffect(() => {
    refresh().catch((e) => setError(e.message));
  }, []);

  async function onSubmit(e) {
    e.preventDefault();
    try {
      await api("/api/productos", {
        method: "POST",
        body: JSON.stringify({
          nombre_producto: nombre,
          id_categoria: Number(catId),
        }),
      });
      setNombre("");
      await refresh();
    } catch (e2) {
      setError(e2.message);
    }
  }

  return (
    <div className="grid">
      <div className="card">
        <h2>Productos</h2>
        <Table
          rows={rows}
          keyField="id_producto"
          columns={[
            { key: "id_producto", label: "ID" },
            { key: "nombre_producto", label: "Producto" },
            { key: "nombre_categoria", label: "Categoría" },
          ]}
        />
        {error && <div className="error">{error}</div>}
      </div>
      <div className="card">
        <form onSubmit={onSubmit} className="row">
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Producto" />
          <select value={catId} onChange={(e) => setCatId(e.target.value)}>
            {cats.map((c) => (
              <option key={c.id_categoria} value={c.id_categoria}>
                {c.nombre_categoria}
              </option>
            ))}
          </select>
          <button className="btn" type="submit">
            Crear
          </button>
        </form>
      </div>
    </div>
  );
}

function Ventas() {
  const [idEmpleado, setIdEmpleado] = useState("1");
  const [idCliente, setIdCliente] = useState("1");
  const [idProducto, setIdProducto] = useState("1");
  const [cantidad, setCantidad] = useState("1");
  const [precio, setPrecio] = useState("10");
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  function addItem() {
    setItems((prev) => [
      ...prev,
      {
        id_producto: Number(idProducto),
        cantidad: Number(cantidad),
        precio_unitario: Number(precio),
      },
    ]);
  }

  async function crearVenta() {
    setError("");
    try {
      const r = await api("/api/ventas", {
        method: "POST",
        body: JSON.stringify({
          id_empleado: Number(idEmpleado),
          id_cliente: Number(idCliente),
          items,
        }),
      });
      setItems([]);
      setOk(`Venta #${r.id_factura_m}`);
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div className="card">
      <h2>Venta manual</h2>
      <div className="row two">
        <input value={idEmpleado} onChange={(e) => setIdEmpleado(e.target.value)} placeholder="id empleado" />
        <input value={idCliente} onChange={(e) => setIdCliente(e.target.value)} placeholder="id cliente" />
      </div>
      <div className="row two">
        <input value={idProducto} onChange={(e) => setIdProducto(e.target.value)} placeholder="id producto" />
        <input value={cantidad} onChange={(e) => setCantidad(e.target.value)} placeholder="cantidad" />
        <input value={precio} onChange={(e) => setPrecio(e.target.value)} placeholder="precio" />
        <button className="btn" type="button" onClick={addItem}>
          Agregar línea
        </button>
      </div>
      <button className="btn" onClick={crearVenta} disabled={!items.length}>
        Registrar venta
      </button>
      {ok && <div className="okBanner">{ok}</div>}
      {error && <div className="error">{error}</div>}
    </div>
  );
}

function Compras() {
  const [proveedores, setProveedores] = useState([]);
  const [idProveedor, setIdProveedor] = useState("1");
  const [idProducto, setIdProducto] = useState("1");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/proveedores")
      .then(setProveedores)
      .catch((e) => setError(e.message));
  }, []);

  async function vincular(e) {
    e.preventDefault();
    setError("");
    setMsg("");
    try {
      const r = await api("/api/proveedor-producto", {
        method: "POST",
        body: JSON.stringify({
          id_proveedor: Number(idProveedor),
          id_producto: Number(idProducto),
        }),
      });
      setMsg(r.p_mensaje || "Listo");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="card">
      <h2>Proveedores</h2>
      <Table
        rows={proveedores}
        keyField="id_proveedor"
        columns={[
          { key: "id_proveedor", label: "ID" },
          { key: "nombre_proveedor", label: "Nombre" },
          { key: "direccion", label: "Dirección" },
        ]}
      />
      <h2 style={{ marginTop: 16 }}>Asignar producto a proveedor</h2>
      <form className="row" onSubmit={vincular}>
        <input value={idProveedor} onChange={(e) => setIdProveedor(e.target.value)} placeholder="id proveedor" />
        <input value={idProducto} onChange={(e) => setIdProducto(e.target.value)} placeholder="id producto" />
        <button className="btn" type="submit">
          Guardar vínculo
        </button>
      </form>
      {msg && <div className="okBanner">{msg}</div>}
      {error && <div className="error">{error}</div>}
    </div>
  );
}

function Reportes() {
  const [top, setTop] = useState([]);
  const [porCat, setPorCat] = useState([]);
  const [stockBajo, setStockBajo] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [ventasDia, setVentasDia] = useState([]);
  const [error, setError] = useState("");
  const [min, setMin] = useState("0");

  async function run() {
    setError("");
    try {
      const [t, c, s, cl, vd] = await Promise.all([
        api(`/api/reportes/top-productos?min_total=${encodeURIComponent(min)}`),
        api("/api/reportes/ventas-por-categoria"),
        api("/api/consultas/stock-bajo"),
        api("/api/consultas/clientes-con-compras"),
        api("/api/consultas/cte-ventas-diarias"),
      ]);
      setTop(t);
      setPorCat(c);
      setStockBajo(s);
      setClientes(cl);
      setVentasDia(vd);
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    run();
  }, []);

  return (
    <div className="card">
      <h2>Reportes</h2>
      <div className="row">
        <input value={min} onChange={(e) => setMin(e.target.value)} placeholder="Mínimo total" />
        <button className="btn" onClick={run}>
          Actualizar
        </button>
        <button
          className="btn"
          onClick={() =>
            exportCsv("ventas-por-categoria.csv", porCat, [
              { key: "id_categoria", label: "id" },
              { key: "nombre_categoria", label: "categoria" },
              { key: "total_ventas", label: "total" },
            ])
          }
        >
          Exportar CSV
        </button>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="grid" style={{ marginTop: 16 }}>
        <div className="card">
          <h3>Top productos</h3>
          <Table
            rows={top}
            keyField="id_producto"
            columns={[
              { key: "nombre_producto", label: "Producto" },
              { key: "total_vendido", label: "Total" },
            ]}
          />
        </div>
        <div className="card">
          <h3>Ventas por categoría</h3>
          <Table
            rows={porCat}
            keyField="id_categoria"
            columns={[
              { key: "nombre_categoria", label: "Categoría" },
              { key: "total_ventas", label: "Total" },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
