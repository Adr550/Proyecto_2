import React, { useEffect, useMemo, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

async function api(path, opts) {
  const res = await fetch(`${API_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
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

export default function App() {
  const tabs = useMemo(
    () => [
      { id: "tienda", label: "Tienda" },
      { id: "admin", label: "Admin" },
      { id: "reportes", label: "Reportes" },
    ],
    []
  );
  const [tab, setTab] = useState("tienda");

  return (
    <div className="appShell">
      <header className="topbar">
        <div className="brand">
          <div className="logoMark" aria-hidden="true" />
          <div>
            <div className="brandTitle">Tienda UVG</div>
            <div className="brandSub muted">Inventario & ventas</div>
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

        <div className="apiBadge muted">Conectado</div>
      </header>

      <main className="containerWide">
        {tab === "tienda" && <Tienda />}
        {tab === "admin" && <Admin />}
        {tab === "reportes" && <Reportes />}
      </main>
    </div>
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
    items.sort((a, b) => a.id_producto - b.id_producto);
    return items;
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
      setCheckoutOk(`Compra realizada. id_factura_m=${r.id_factura_m}`);
      await refresh();
    } catch (e) {
      setCheckoutError(e.message);
    }
  }

  return (
    <div className="storeLayout">
      <section className="storeMain">
        <div className="hero cardSoft">
          <div>
            <div className="heroTitle">Bienvenido</div>
          </div>
          <div className="heroActions">
            <button className="btn" onClick={() => refresh().catch((e) => setCheckoutError(e.message))}>
              Refrescar catálogo
            </button>
          </div>
        </div>

        <div className="filters cardSoft">
          <div className="filterGroup">
            <div className="muted">Buscar</div>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Producto o categoría…" />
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
          <div className="filterGroup">
            <div className="muted">Resultados</div>
            <div className="pill">{filtered.length}</div>
          </div>
        </div>

        {loading ? (
          <div className="cardSoft">Cargando…</div>
        ) : (
          <div className="productGrid">
            {filtered.map((p) => (
              <div key={p.id_producto} className="productCard">
                <div className="productMeta">
                  <div className="productName">{p.nombre_producto}</div>
                  <div className="muted">{p.nombre_categoria}</div>
                </div>

                <div className="productBottom">
                  <div>
                    <div className="productPrice">{formatMoney(p.precio)}</div>
                    <div className={`stock ${Number(p.stock) > 0 ? "ok" : "out"}`}>
                      Stock: {p.stock}
                    </div>
                  </div>
                  <button className="btn" onClick={() => addToCart(p)} disabled={Number(p.stock) <= 0}>
                    Agregar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {checkoutOk && <div className="okBanner">{checkoutOk}</div>}
        {checkoutError && <div className="error">{checkoutError}</div>}
      </section>

      <aside className="cartSidebar">
        <div className="cartHeader">
          <div className="cartTitle">Carrito</div>
          <div className="pill">{cartItems.reduce((a, x) => a + x.qty, 0)}</div>
        </div>

        {cartItems.length === 0 ? (
          <div className="muted" style={{ padding: 12 }}>
            Agrega productos para comprar.
          </div>
        ) : (
          <div className="cartItems">
            {cartItems.map((it) => (
              <div key={it.id_producto} className="cartRow">
                <div style={{ minWidth: 0 }}>
                  <div className="cartProd">{it.nombre_producto}</div>
                  <div className="muted">{formatMoney(it.precio)} c/u • Stock {it.stock}</div>
                </div>
                <div className="qty">
                  <button className="qtyBtn" onClick={() => setQty(it.id_producto, it.qty - 1, it.stock)}>
                    −
                  </button>
                  <input
                    value={String(it.qty)}
                    onChange={(e) => setQty(it.id_producto, e.target.value, it.stock)}
                    inputMode="numeric"
                  />
                  <button className="qtyBtn" onClick={() => setQty(it.id_producto, it.qty + 1, it.stock)}>
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="cartTotals">
          <div className="line">
            <span className="muted">Subtotal</span>
            <span className="total">{formatMoney(totals.subtotal)}</span>
          </div>
        </div>

        <div className="checkout cardSoft">
          <div className="muted">Finalizar compra</div>
          <div className="row two" style={{ marginTop: 10 }}>
            <div>
              <div className="muted">Cliente</div>
              <select value={idCliente} onChange={(e) => setIdCliente(e.target.value)}>
                {clientes.map((c) => (
                  <option key={c.id_cliente} value={c.id_cliente}>
                    #{c.id_cliente} {c.nombre} {c.apellido}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="muted">Empleado</div>
              <select value={idEmpleado} onChange={(e) => setIdEmpleado(e.target.value)}>
                {empleados.map((e1) => (
                  <option key={e1.id_empleado} value={e1.id_empleado}>
                    #{e1.id_empleado} {e1.nombre} {e1.apellido}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
            <button className="btn" onClick={checkout} disabled={cartItems.length === 0}>
              Comprar
            </button>
            <button className="btn danger" onClick={() => setCart(new Map())} disabled={cartItems.length === 0}>
              Vaciar
            </button>
          </div>

        </div>
      </aside>
    </div>
  );
}

function Admin() {
  const tabs = useMemo(
    () => [
      { id: "categorias", label: "Categorías" },
      { id: "productos", label: "Productos" },
      { id: "ventas", label: "Crear venta manual" },
    ],
    []
  );
  const [tab, setTab] = useState("categorias");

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
    setError("");
    const data = await api("/api/categorias");
    setRows(data);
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

  async function onDelete(id) {
    setError("");
    try {
      await api(`/api/categorias/${id}`, { method: "DELETE" });
      await refresh();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div className="grid">
      <div className="card">
        <h2>Listado</h2>
        <Table
          rows={rows}
          keyField="id_categoria"
          columns={[
            { key: "id_categoria", label: "ID" },
            { key: "nombre_categoria", label: "Categoría" },
          ]}
        />
        {error && <div className="error">{error}</div>}
      </div>

      <div className="card">
        <h2>{editId ? `Editar #${editId}` : "Crear"}</h2>
        <form onSubmit={onSubmit} className="row">
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Nombre de categoría"
          />
          <button className="btn" type="submit">
            {editId ? "Guardar cambios" : "Crear categoría"}
          </button>
          {editId && (
            <button
              className="btn danger"
              type="button"
              onClick={() => {
                setEditId(null);
                setNombre("");
              }}
            >
              Cancelar
            </button>
          )}
        </form>

        <h2 style={{ marginTop: 18 }}>Acciones rápidas</h2>
        <div className="row">
          <select
            value={editId ?? ""}
            onChange={(e) => {
              const id = e.target.value ? Number(e.target.value) : null;
              setEditId(id);
              const r = rows.find((x) => x.id_categoria === id);
              setNombre(r?.nombre_categoria ?? "");
            }}
          >
            <option value="">Selecciona para editar…</option>
            {rows.map((r) => (
              <option key={r.id_categoria} value={r.id_categoria}>
                #{r.id_categoria} - {r.nombre_categoria}
              </option>
            ))}
          </select>
          <select
            defaultValue=""
            onChange={(e) => {
              const id = e.target.value ? Number(e.target.value) : null;
              if (id) onDelete(id);
              e.target.value = "";
            }}
          >
            <option value="">Selecciona para borrar…</option>
            {rows.map((r) => (
              <option key={r.id_categoria} value={r.id_categoria}>
                #{r.id_categoria} - {r.nombre_categoria}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}

function Productos() {
  const [rows, setRows] = useState([]);
  const [cats, setCats] = useState([]);
  const [nombre, setNombre] = useState("");
  const [catId, setCatId] = useState("");
  const [editId, setEditId] = useState(null);
  const [error, setError] = useState("");

  async function refresh() {
    setError("");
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
    setError("");
    try {
      const payload = {
        nombre_producto: nombre,
        id_categoria: Number(catId),
      };
      if (editId) {
        await api(`/api/productos/${editId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        await api("/api/productos", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setNombre("");
      setEditId(null);
      await refresh();
    } catch (e2) {
      setError(e2.message);
    }
  }

  async function onDelete(id) {
    setError("");
    try {
      await api(`/api/productos/${id}`, { method: "DELETE" });
      await refresh();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div className="grid">
      <div className="card">
        <h2>Listado de productos</h2>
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
        <h2>{editId ? `Editar #${editId}` : "Crear"}</h2>
        <form onSubmit={onSubmit} className="row">
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Nombre de producto"
          />
          <select value={catId} onChange={(e) => setCatId(e.target.value)}>
            {cats.map((c) => (
              <option key={c.id_categoria} value={c.id_categoria}>
                #{c.id_categoria} - {c.nombre_categoria}
              </option>
            ))}
          </select>
          <button className="btn" type="submit">
            {editId ? "Guardar cambios" : "Crear producto"}
          </button>
          {editId && (
            <button
              className="btn danger"
              type="button"
              onClick={() => {
                setEditId(null);
                setNombre("");
              }}
            >
              Cancelar
            </button>
          )}
        </form>

        <h2 style={{ marginTop: 18 }}>Acciones rápidas</h2>
        <div className="row">
          <select
            value={editId ?? ""}
            onChange={(e) => {
              const id = e.target.value ? Number(e.target.value) : null;
              setEditId(id);
              const r = rows.find((x) => x.id_producto === id);
              setNombre(r?.nombre_producto ?? "");
              setCatId(String(r?.id_categoria ?? catId));
            }}
          >
            <option value="">Selecciona para editar…</option>
            {rows.map((r) => (
              <option key={r.id_producto} value={r.id_producto}>
                #{r.id_producto} - {r.nombre_producto}
              </option>
            ))}
          </select>
          <select
            defaultValue=""
            onChange={(e) => {
              const id = e.target.value ? Number(e.target.value) : null;
              if (id) onDelete(id);
              e.target.value = "";
            }}
          >
            <option value="">Selecciona para borrar…</option>
            {rows.map((r) => (
              <option key={r.id_producto} value={r.id_producto}>
                #{r.id_producto} - {r.nombre_producto}
              </option>
            ))}
          </select>
        </div>
      </div>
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
      <h2>Reportes y análisis</h2>
      <div className="row two" style={{ marginTop: 12 }}>
        <div>
          <div className="muted">Filtro HAVING para Top Productos (min total vendido)</div>
          <input value={min} onChange={(e) => setMin(e.target.value)} />
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "end" }}>
          <button className="btn" onClick={run}>
            Ejecutar consultas
          </button>
          <button
            className="btn"
            onClick={() =>
              exportCsv(
                "ventas-por-categoria.csv",
                porCat,
                [
                  { key: "id_categoria", label: "id_categoria" },
                  { key: "nombre_categoria", label: "nombre_categoria" },
                  { key: "total_ventas", label: "total_ventas" },
                ]
              )
            }
          >
            Exportar CSV
          </button>
        </div>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="grid" style={{ marginTop: 16 }}>
        <div className="card">
          <h2>Top productos</h2>
          <Table
            rows={top}
            keyField="id_producto"
            columns={[
              { key: "id_producto", label: "ID" },
              { key: "nombre_producto", label: "Producto" },
              { key: "unidades_vendidas", label: "Unidades" },
              { key: "total_vendido", label: "Total" },
            ]}
          />
        </div>

        <div className="card">
          <h2>Ventas por categoría</h2>
          <Table
            rows={porCat}
            keyField="id_categoria"
            columns={[
              { key: "id_categoria", label: "ID" },
              { key: "nombre_categoria", label: "Categoría" },
              { key: "total_ventas", label: "Total" },
            ]}
          />
        </div>

        <div className="card">
          <h2>Productos con stock bajo</h2>
          <Table
            rows={stockBajo}
            keyField="id_producto"
            columns={[
              { key: "id_producto", label: "ID" },
              { key: "nombre_producto", label: "Producto" },
              { key: "cantidad", label: "Stock" },
            ]}
          />
        </div>

        <div className="card">
          <h2>Clientes con compras</h2>
          <Table
            rows={clientes}
            keyField="id_cliente"
            columns={[
              { key: "id_cliente", label: "ID" },
              { key: "nombre", label: "Nombre" },
              { key: "apellido", label: "Apellido" },
            ]}
          />
        </div>

        <div className="card">
          <h2>Ventas diarias</h2>
          <Table
            rows={ventasDia}
            keyField="fecha"
            columns={[
              { key: "fecha", label: "Fecha" },
              { key: "total", label: "Total" },
            ]}
          />
        </div>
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
    setOk("");
    setError("");
    const it = {
      id_producto: Number(idProducto),
      cantidad: Number(cantidad),
      precio_unitario: Number(precio),
    };
    if (!it.id_producto || !it.cantidad || !it.precio_unitario) {
      setError("Completa id_producto, cantidad y precio_unitario.");
      return;
    }
    setItems((prev) => [...prev, it]);
  }

  async function crearVenta() {
    setOk("");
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
      setOk(`Venta creada. id_factura_m=${r.id_factura_m}`);
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div className="grid">
      <div className="card">
        <h2>Items</h2>
        <div className="row two">
          <div>
            <div className="muted">id_empleado</div>
            <input value={idEmpleado} onChange={(e) => setIdEmpleado(e.target.value)} />
          </div>
          <div>
            <div className="muted">id_cliente</div>
            <input value={idCliente} onChange={(e) => setIdCliente(e.target.value)} />
          </div>
        </div>

        <div className="row two" style={{ marginTop: 10 }}>
          <div>
            <div className="muted">id_producto</div>
            <input value={idProducto} onChange={(e) => setIdProducto(e.target.value)} />
          </div>
          <div>
            <div className="muted">cantidad</div>
            <input value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
          </div>
        </div>
        <div className="row two" style={{ marginTop: 10 }}>
          <div>
            <div className="muted">precio_unitario</div>
            <input value={precio} onChange={(e) => setPrecio(e.target.value)} />
          </div>
          <div style={{ display: "flex", alignItems: "end" }}>
            <button className="btn" onClick={addItem}>
              Agregar item
            </button>
          </div>
        </div>

        <div style={{ marginTop: 12 }}>
          <Table
            rows={items.map((x, idx) => ({ ...x, idx }))}
            keyField="idx"
            columns={[
              { key: "id_producto", label: "id_producto" },
              { key: "cantidad", label: "cantidad" },
              { key: "precio_unitario", label: "precio_unitario" },
            ]}
          />
        </div>

        <div style={{ marginTop: 12, display: "flex", gap: 10 }}>
          <button className="btn" onClick={crearVenta} disabled={items.length === 0}>
            Crear venta
          </button>
          <button className="btn danger" onClick={() => setItems([])}>
            Limpiar
          </button>
        </div>

        {ok && <div className="card" style={{ marginTop: 12 }}>{ok}</div>}
        {error && <div className="error">{error}</div>}
        <div className="muted" style={{ marginTop: 10 }}>
          Si la cantidad supera el stock disponible, se mostrará un mensaje de error.
        </div>
      </div>

      <div className="card">
        <h2>Ayuda</h2>
        <div className="muted">
          Usa esta pantalla para registrar ventas directamente y validar existencias antes de confirmar.
        </div>
      </div>
    </div>
  );
}

