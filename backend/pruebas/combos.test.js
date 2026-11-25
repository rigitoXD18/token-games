/* global process */
// TOKEN GAMES — Pruebas del módulo de Combos.
//
// SOLO para la base local de Docker. Requiere el backend local corriendo y
// las variables de conexión explícitas (igual que migrar.js):
//
//   DB_HOST=127.0.0.1 DB_PORT=5433 DB_NAME=token_local DB_SSL=false \
//   DB_USER=postgres DB_PASSWORD=... API_URL=http://127.0.0.1:3001 \
//   node --test pruebas/combos.test.js
//
// Crea sus propios productos, cupones, combos y administrador de prueba
// (prefijo TST-<ejecución>) y los elimina al terminar.
// El limitador público permite 10 pedidos por hora: reinicia el backend
// local antes de repetir la suite.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import pg from "pg";
import bcrypt from "bcryptjs";

// ---------- Protección: solo base local ----------
const LOCAL = { host: "127.0.0.1", port: "5433", database: "token_local", ssl: "false" };

if (
  process.env.DB_HOST !== LOCAL.host ||
  process.env.DB_PORT !== LOCAL.port ||
  process.env.DB_NAME !== LOCAL.database ||
  process.env.DB_SSL !== LOCAL.ssl ||
  process.env.NODE_ENV === "production"
) {
  console.error("Estas pruebas solo se ejecutan contra 127.0.0.1:5433/token_local sin SSL.");
  process.exit(1);
}

const API = (process.env.API_URL || "http://127.0.0.1:3001").replace(/\/$/, "");

if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(API)) {
  console.error("API_URL debe ser un backend local.");
  process.exit(1);
}

const ORIGEN = process.env.FRONTEND_ORIGIN || "http://localhost:5173";
const RUN = randomBytes(3).toString("hex").toUpperCase();
const db = new pg.Pool({
  host: LOCAL.host,
  port: Number(LOCAL.port),
  database: LOCAL.database,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: false,
  max: 3
});

const creado = { productos: {}, cupones: [], admin: null, pedidos: new Set(), combos: {} };
let cookie = "";

// ---------- Auxiliares ----------
async function api(ruta, { metodo = "GET", cuerpo, admin = false, origen = ORIGEN } = {}) {
  const headers = { "Content-Type": "application/json" };

  if (admin && cookie) headers.Cookie = cookie;
  if (metodo !== "GET" && origen) headers.Origin = origen;

  const respuesta = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers,
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo)
  });

  const texto = await respuesta.text();
  let datos;

  try { datos = texto ? JSON.parse(texto) : null; } catch { datos = texto; }

  return { status: respuesta.status, datos, headers: respuesta.headers };
}

async function stock(...claves) {
  const ids = claves.map((c) => creado.productos[c]);
  const r = await db.query("SELECT id, stock FROM productos WHERE id = ANY($1::bigint[])", [ids]);
  const mapa = new Map(r.rows.map((f) => [String(f.id), f.stock]));
  return Object.fromEntries(claves.map((c) => [c, mapa.get(String(creado.productos[c]))]));
}

async function idPedido(codigo) {
  const r = await db.query("SELECT id FROM pedidos WHERE codigo = $1", [codigo]);
  creado.pedidos.add(String(r.rows[0].id));
  return r.rows[0].id;
}

async function cuadreDetalles(pedidoId) {
  const r = await db.query(
    `SELECT p.subtotal::text AS subtotal, p.descuento::text AS descuento, p.total::text AS total,
            (SELECT COALESCE(SUM(subtotal),0)::text FROM pedido_detalles WHERE pedido_id = p.id) AS suma_detalles,
            (SELECT COUNT(*)::int FROM pedido_detalles WHERE pedido_id = p.id AND precio_unitario <= 0) AS precios_cero
     FROM pedidos p WHERE p.id = $1`,
    [pedidoId]
  );
  return r.rows[0];
}

function pedidoPublico(extra) {
  return {
    nombre: `Prueba Combos ${RUN}`,
    telefono: "0999999999",
    observaciones: "Prueba automatizada",
    productos: [],
    ...extra
  };
}

// ---------- Preparación ----------
before(async () => {
  const salud = await fetch(`${API}/api/salud`).catch(() => null);
  assert.ok(salud?.ok, "El backend local no responde en " + API);

  const productos = [
    ["A", "Producto A", "10.00", "4.00", 10, true],
    ["B", "Producto B", "7.50", "3.00", 6, true],
    ["C", "Producto C", "3.33", "1.00", 9, true],
    ["D", "Producto D inactivo", "5.00", "2.00", 5, false]
  ];

  for (const [clave, nombre, precio, costo, stockInicial, activo] of productos) {
    const r = await db.query(
      `INSERT INTO productos (codigo, nombre, categoria, descripcion, precio, costo, stock, activo)
       VALUES ($1, $2, 'Pruebas', '', $3, $4, $5, $6) RETURNING id`,
      [`TST-${RUN}-${clave}`, `${nombre} ${RUN}`, precio, costo, stockInicial, activo]
    );
    creado.productos[clave] = String(r.rows[0].id);
  }

  for (const [codigo, minima] of [[`TST${RUN}DIEZ`, "0"], [`TST${RUN}MIN20`, "20"]]) {
    const r = await db.query(
      `INSERT INTO cupones (codigo, descripcion, tipo, valor, compra_minima, activo)
       VALUES ($1, 'Prueba', 'porcentaje', 10, $2, TRUE) RETURNING id`,
      [codigo, minima]
    );
    creado.cupones.push(r.rows[0].id);
  }

  const usuario = `tst_combos_${RUN.toLowerCase()}`;
  const password = randomBytes(18).toString("base64url");
  const hash = await bcrypt.hash(password, 10);
  const admin = await db.query(
    "INSERT INTO administradores (usuario, password_hash, activo) VALUES ($1, $2, TRUE) RETURNING id",
    [usuario, hash]
  );
  creado.admin = admin.rows[0].id;

  const login = await fetch(`${API}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: ORIGEN },
    body: JSON.stringify({ usuario, password })
  });
  assert.equal(login.status, 200, "No se pudo iniciar sesión con el administrador de prueba");
  cookie = (login.headers.get("set-cookie") || "").split(";")[0];
  assert.ok(cookie.startsWith("token.sid="));
});

after(async () => {
  try {
    const pedidos = [...creado.pedidos];
    const prods = Object.values(creado.productos);

    await db.query("DELETE FROM movimientos_inventario WHERE pedido_id = ANY($1::bigint[]) OR producto_id = ANY($2::bigint[])", [pedidos, prods]);
    await db.query("DELETE FROM pedido_detalles WHERE pedido_id = ANY($1::bigint[])", [pedidos]);
    await db.query("DELETE FROM pedido_combos WHERE pedido_id = ANY($1::bigint[])", [pedidos]);
    await db.query("DELETE FROM pedidos WHERE id = ANY($1::bigint[])", [pedidos]);
    await db.query("DELETE FROM combos WHERE nombre LIKE $1", [`%${RUN}%`]);
    await db.query("DELETE FROM cupones WHERE id = ANY($1::bigint[])", [creado.cupones]);
    await db.query("DELETE FROM productos WHERE id = ANY($1::bigint[])", [prods]);
    // adminId se guarda como texto ("7"): comparar como jsonb, no con LIKE.
    await db.query("DELETE FROM sesiones_admin WHERE sess::jsonb->>'adminId' = $1", [String(creado.admin)]);
    await db.query("DELETE FROM administradores WHERE id = $1", [creado.admin]);
  } finally {
    await db.end();
  }
});

// ---------- Administración de combos ----------
test("seguridad: sin sesión 401 y origen ajeno 403", async () => {
  const sinSesion = await api("/api/admin/combos");
  assert.equal(sinSesion.status, 401);

  const origenAjeno = await api("/api/admin/combos", {
    metodo: "POST", admin: true, origen: "https://evil.example", cuerpo: {}
  });
  assert.equal(origenAjeno.status, 403);
});

test("validaciones al crear combos", async () => {
  const { A, B, D } = creado.productos;
  const base = {
    nombre: `Combo inválido ${RUN}`,
    precio_promocional: 10,
    productos: [{ producto_id: A, cantidad: 1 }, { producto_id: B, cantidad: 1 }]
  };
  const casos = [
    [{ precio_promocional: -5 }, 400, "precio negativo"],
    [{ precio_promocional: 0 }, 400, "precio cero"],
    [{ precio_promocional: 10.555 }, 400, "más de 2 decimales"],
    [{ productos: [{ producto_id: A, cantidad: 0 }, { producto_id: B, cantidad: 1 }] }, 400, "cantidad 0"],
    [{ productos: [{ producto_id: A, cantidad: 1.5 }, { producto_id: B, cantidad: 1 }] }, 400, "cantidad decimal"],
    [{ productos: [{ producto_id: A, cantidad: 1 }, { producto_id: A, cantidad: 2 }] }, 400, "producto repetido"],
    [{ productos: [{ producto_id: A, cantidad: 1 }] }, 400, "un solo producto"],
    [{ precio_promocional: 20 }, 400, "precio mayor al normal (17.50)"],
    [{ productos: [{ producto_id: A, cantidad: 1 }, { producto_id: D, cantidad: 1 }] }, 409, "producto inactivo"],
    [{ nombre: "ab" }, 400, "nombre corto"],
    [{ etiqueta: "gratis" }, 400, "etiqueta inválida"]
  ];

  for (const [cambio, esperado, descripcion] of casos) {
    const r = await api("/api/admin/combos", { metodo: "POST", admin: true, cuerpo: { ...base, ...cambio } });
    assert.equal(r.status, esperado, `${descripcion}: ${JSON.stringify(r.datos)}`);
  }

  const total = await db.query("SELECT COUNT(*)::int AS n FROM combos WHERE nombre LIKE $1", [`%inválido ${RUN}%`]);
  assert.equal(total.rows[0].n, 0, "ningún combo inválido debe guardarse");
});

test("crear combo con métricas, alertas y edición sin reactivar", async () => {
  const { A, B, C } = creado.productos;

  const r = await api("/api/admin/combos", {
    metodo: "POST",
    admin: true,
    cuerpo: {
      nombre: `Combo X ${RUN}`,
      descripcion: "Combo de prueba",
      precio_promocional: 25,
      etiqueta: "oferta",
      estado: "activo",
      productos: [
        { producto_id: A, cantidad: 1 },
        { producto_id: B, cantidad: 2 },
        { producto_id: C, cantidad: 3 }
      ]
    }
  });

  assert.equal(r.status, 201, JSON.stringify(r.datos));
  const combo = r.datos.combo;
  creado.combos.X = String(combo.id);

  assert.equal(combo.precio_normal, 34.99);
  assert.equal(combo.costo_total, 13);
  assert.equal(combo.ahorro, 9.99);
  assert.equal(combo.margen, 12);
  assert.equal(combo.disponibles, 3);
  assert.ok(combo.alertas.includes("stock_bajo"));

  const inactivo = await api("/api/admin/combos", {
    metodo: "POST",
    admin: true,
    cuerpo: {
      nombre: `Combo Y ${RUN}`,
      precio_promocional: 12,
      productos: [{ producto_id: A, cantidad: 1 }, { producto_id: C, cantidad: 1 }]
    }
  });
  assert.equal(inactivo.status, 201);
  assert.equal(inactivo.datos.combo.estado, "inactivo");
  creado.combos.Y = String(inactivo.datos.combo.id);

  const noRentable = await api("/api/admin/combos", {
    metodo: "POST",
    admin: true,
    cuerpo: {
      nombre: `Combo pérdida ${RUN}`,
      precio_promocional: 4.5,
      productos: [{ producto_id: A, cantidad: 1 }, { producto_id: C, cantidad: 1 }]
    }
  });
  assert.equal(noRentable.status, 201);
  assert.ok(noRentable.datos.advertencias.includes("no_rentable"));

  // PUT sin estado: conserva "activo".
  const editado = await api(`/api/admin/combos/${creado.combos.X}`, {
    metodo: "PUT",
    admin: true,
    cuerpo: {
      nombre: `Combo X ${RUN}`,
      descripcion: "Descripción editada",
      precio_promocional: 25,
      etiqueta: "combo_especial",
      productos: [
        { producto_id: A, cantidad: 1 },
        { producto_id: B, cantidad: 2 },
        { producto_id: C, cantidad: 3 }
      ]
    }
  });
  assert.equal(editado.status, 200, JSON.stringify(editado.datos));
  assert.equal(editado.datos.combo.estado, "activo");
  assert.equal(editado.datos.combo.descripcion, "Descripción editada");
});

test("catálogo público: solo combos activos con stock y sin costos", async () => {
  const r = await api("/api/combos");
  assert.equal(r.status, 200);

  const ids = r.datos.map((c) => String(c.id));
  assert.ok(ids.includes(creado.combos.X));
  assert.ok(!ids.includes(creado.combos.Y), "el combo inactivo no debe mostrarse");

  const texto = JSON.stringify(r.datos);
  assert.ok(!/costo|margen|alertas/i.test(texto), "no debe exponer costos ni márgenes");

  const x = r.datos.find((c) => String(c.id) === creado.combos.X);
  assert.equal(x.precio_promocional, 25);
  assert.equal(x.precio_normal, 34.99);
  assert.equal(x.disponibles, 3);
});

// ---------- Pedidos en línea ----------
test("pedido con combo: descuenta stock exacto y cuadra al centavo", async () => {
  const antes = await stock("A", "B", "C");

  const r = await api("/api/pedidos", {
    metodo: "POST",
    cuerpo: pedidoPublico({ combos: [{ id: Number(creado.combos.X), cantidad: 1 }] })
  });
  assert.equal(r.status, 201, JSON.stringify(r.datos));
  assert.equal(r.datos.total, 25);
  assert.equal(r.datos.combos[0].ahorro, 9.99);

  const despues = await stock("A", "B", "C");
  assert.deepEqual(despues, { A: antes.A - 1, B: antes.B - 2, C: antes.C - 3 });

  const id = await idPedido(r.datos.codigo);
  const cuadre = await cuadreDetalles(id);
  assert.equal(cuadre.suma_detalles, "25.00");
  assert.equal(cuadre.subtotal, "25.00");
  assert.equal(cuadre.precios_cero, 0);

  const vinculados = await db.query(
    "SELECT COUNT(*)::int AS n FROM pedido_detalles WHERE pedido_id = $1 AND pedido_combo_id IS NULL",
    [id]
  );
  assert.equal(vinculados.rows[0].n, 0, "todas las filas del combo deben estar vinculadas");

  const movimientos = await db.query(
    "SELECT COALESCE(SUM(cantidad),0)::int AS total FROM movimientos_inventario WHERE pedido_id = $1",
    [id]
  );
  assert.equal(movimientos.rows[0].total, -6, "1 + 2 + 3 unidades descontadas una sola vez");

  const detalle = await api(`/api/admin/pedidos/${id}`, { admin: true });
  assert.equal(detalle.status, 200);
  assert.equal(detalle.datos.combos.length, 1);
  assert.equal(detalle.datos.combos[0].combo_nombre, `Combo X ${RUN}`);
});

test("el servidor ignora precios enviados por el cliente", async () => {
  const r = await api("/api/pedidos", {
    metodo: "POST",
    cuerpo: pedidoPublico({
      productos: [{ id: Number(creado.productos.A), cantidad: 1, precio: 0.01 }],
      combos: [{ id: Number(creado.combos.X), cantidad: 1, precio: 0.01 }],
      total: 0.02
    })
  });
  assert.equal(r.status, 201, JSON.stringify(r.datos));
  assert.equal(r.datos.total, 35);
  await idPedido(r.datos.codigo);
});

test("stock conjunto: producto suelto + combo (insuficiente y exacto) y cancelación", async () => {
  // Tras las pruebas anteriores: A=7, B=2, C=3.
  const antes = await stock("A", "B", "C");
  assert.deepEqual(antes, { A: 7, B: 2, C: 3 });

  const insuficiente = await api("/api/pedidos", {
    metodo: "POST",
    cuerpo: pedidoPublico({
      productos: [{ id: Number(creado.productos.B), cantidad: 1 }],
      combos: [{ id: Number(creado.combos.X), cantidad: 1 }]
    })
  });
  assert.equal(insuficiente.status, 409, JSON.stringify(insuficiente.datos));
  assert.deepEqual(await stock("A", "B", "C"), antes, "un pedido rechazado no debe tocar el stock");

  const exacto = await api("/api/pedidos", {
    metodo: "POST",
    cuerpo: pedidoPublico({
      productos: [{ id: Number(creado.productos.A), cantidad: 6 }],
      combos: [{ id: Number(creado.combos.X), cantidad: 1 }]
    })
  });
  assert.equal(exacto.status, 201, JSON.stringify(exacto.datos));
  assert.deepEqual(await stock("A", "B", "C"), { A: 0, B: 0, C: 0 });

  const id = await idPedido(exacto.datos.codigo);

  const movimientos = await db.query(
    "SELECT stock_anterior, stock_nuevo, cantidad FROM movimientos_inventario WHERE pedido_id = $1 AND producto_id = $2 ORDER BY id",
    [id, creado.productos.A]
  );
  assert.deepEqual(
    movimientos.rows.map((m) => [m.stock_anterior, m.stock_nuevo]),
    [[7, 1], [1, 0]],
    "el stock corriente debe encadenarse entre la fila suelta y la del combo"
  );

  const publico = await api("/api/combos");
  assert.ok(!publico.datos.some((c) => String(c.id) === creado.combos.X), "sin stock no se muestra");

  const cancelar = await api(`/api/admin/pedidos/${id}/estado`, {
    metodo: "PATCH", admin: true, cuerpo: { estado: "cancelado" }
  });
  assert.equal(cancelar.status, 200, JSON.stringify(cancelar.datos));
  assert.deepEqual(await stock("A", "B", "C"), antes, "la cancelación devuelve todo el stock");

  const devueltos = await db.query(
    "SELECT COALESCE(SUM(cantidad),0)::int AS total FROM movimientos_inventario WHERE pedido_id = $1 AND tipo = 'cancelacion_pedido'",
    [id]
  );
  assert.equal(devueltos.rows[0].total, 6 + 1 + 2 + 3);

  // Reponer existencias de prueba para los casos siguientes.
  await db.query(
    "UPDATE productos SET stock = 20 WHERE id = ANY($1::bigint[])",
    [[creado.productos.A, creado.productos.B, creado.productos.C]]
  );
});

test("cupones: solo sobre productos sueltos, sin duplicar descuentos", async () => {
  const X = Number(creado.combos.X);
  const A = Number(creado.productos.A);

  const soloCombos = await api("/api/pedidos/validar-cupon", {
    metodo: "POST",
    cuerpo: { codigoCupon: `TST${RUN}DIEZ`, productos: [], combos: [{ id: X, cantidad: 1 }] }
  });
  assert.equal(soloCombos.status, 409);
  assert.match(soloCombos.datos.mensaje, /solo a productos individuales/);

  const mixto = await api("/api/pedidos/validar-cupon", {
    metodo: "POST",
    cuerpo: { codigoCupon: `TST${RUN}DIEZ`, productos: [{ id: A, cantidad: 1 }], combos: [{ id: X, cantidad: 1 }] }
  });
  assert.equal(mixto.status, 200, JSON.stringify(mixto.datos));
  assert.equal(mixto.datos.descuento, 1, "10% de $10, no de $35");
  assert.equal(mixto.datos.total, 34);

  const minimo = await api("/api/pedidos/validar-cupon", {
    metodo: "POST",
    cuerpo: { codigoCupon: `TST${RUN}MIN20`, productos: [{ id: A, cantidad: 1 }], combos: [{ id: X, cantidad: 1 }] }
  });
  assert.equal(minimo.status, 400, "la compra mínima ignora el valor de los combos");

  const pedidoSoloCombos = await api("/api/pedidos", {
    metodo: "POST",
    cuerpo: pedidoPublico({ codigoCupon: `TST${RUN}DIEZ`, combos: [{ id: X, cantidad: 1 }] })
  });
  assert.equal(pedidoSoloCombos.status, 409);

  const pedido = await api("/api/pedidos", {
    metodo: "POST",
    cuerpo: pedidoPublico({
      codigoCupon: `TST${RUN}DIEZ`,
      productos: [{ id: A, cantidad: 1 }],
      combos: [{ id: X, cantidad: 1 }]
    })
  });
  assert.equal(pedido.status, 201, JSON.stringify(pedido.datos));
  assert.equal(pedido.datos.descuento, 1);
  assert.equal(pedido.datos.total, 34);

  const id = await idPedido(pedido.datos.codigo);
  const cuadre = await cuadreDetalles(id);
  assert.deepEqual(
    [cuadre.subtotal, cuadre.descuento, cuadre.total, cuadre.suma_detalles],
    ["35.00", "1.00", "34.00", "35.00"]
  );

  const usos = await db.query("SELECT usos_actuales FROM cupones WHERE codigo = $1", [`TST${RUN}DIEZ`]);
  assert.equal(usos.rows[0].usos_actuales, 1);
});

test("reparto con decimales no exactos sigue cuadrando al centavo", async () => {
  const { A, C } = creado.productos;

  const z = await api("/api/admin/combos", {
    metodo: "POST",
    admin: true,
    cuerpo: {
      nombre: `Combo Z ${RUN}`,
      precio_promocional: 9.99,
      estado: "activo",
      productos: [{ producto_id: A, cantidad: 1 }, { producto_id: C, cantidad: 2 }]
    }
  });
  assert.equal(z.status, 201, JSON.stringify(z.datos));

  const r = await api("/api/pedidos", {
    metodo: "POST",
    cuerpo: pedidoPublico({ combos: [{ id: z.datos.combo.id, cantidad: 1 }] })
  });
  assert.equal(r.status, 201, JSON.stringify(r.datos));
  assert.equal(r.datos.total, 9.99);

  const id = await idPedido(r.datos.codigo);
  const cuadre = await cuadreDetalles(id);
  assert.equal(cuadre.suma_detalles, "9.99");
  assert.equal(cuadre.precios_cero, 0);
});

test("regresión: pedido sin combos funciona igual que antes", async () => {
  const r = await api("/api/pedidos", {
    metodo: "POST",
    cuerpo: pedidoPublico({ productos: [{ id: Number(creado.productos.B), cantidad: 1 }] })
  });
  assert.equal(r.status, 201, JSON.stringify(r.datos));
  assert.equal(r.datos.total, 7.5);
  assert.equal(r.datos.combos, undefined, "la respuesta clásica no cambia");

  const id = await idPedido(r.datos.codigo);
  const filas = await db.query(
    "SELECT cantidad, precio_unitario::text AS precio, pedido_combo_id FROM pedido_detalles WHERE pedido_id = $1",
    [id]
  );
  assert.deepEqual(filas.rows, [{ cantidad: 1, precio: "7.50", pedido_combo_id: null }]);
});

// ---------- Ventas manuales ----------
test("venta manual con combo: total, stock e idempotencia", async () => {
  const antes = await stock("A", "B", "C");
  const solicitud = randomUUID();
  const cuerpo = {
    solicitud_id: solicitud,
    canal: "presencial",
    metodo_pago: "efectivo",
    pagado: true,
    nombre: `Prueba Combos ${RUN}`,
    productos: [{ id: Number(creado.productos.A), cantidad: 1 }],
    combos: [{ id: Number(creado.combos.X), cantidad: 1 }]
  };

  const r = await api("/api/admin/ventas-manuales", { metodo: "POST", admin: true, cuerpo });
  assert.equal(r.status, 201, JSON.stringify(r.datos));
  assert.equal(r.datos.venta.total, 35);
  creado.pedidos.add(String(r.datos.venta.id));

  const repetida = await api("/api/admin/ventas-manuales", { metodo: "POST", admin: true, cuerpo });
  assert.equal(repetida.status, 200);
  assert.equal(repetida.datos.repetida, true);

  assert.deepEqual(await stock("A", "B", "C"), { A: antes.A - 2, B: antes.B - 2, C: antes.C - 3 });

  const soloCombo = await api("/api/admin/ventas-manuales", {
    metodo: "POST",
    admin: true,
    cuerpo: { ...cuerpo, solicitud_id: randomUUID(), productos: [], combos: [{ id: Number(creado.combos.Y), cantidad: 1 }] }
  });
  assert.equal(soloCombo.status, 409, "un combo inactivo no se puede vender");

  const sinStock = await api("/api/admin/ventas-manuales", {
    metodo: "POST",
    admin: true,
    cuerpo: { ...cuerpo, solicitud_id: randomUUID(), productos: [], combos: [{ id: Number(creado.combos.X), cantidad: 5 }] }
  });
  assert.equal(sinStock.status, 409, JSON.stringify(sinStock.datos));
});

// ---------- Estados y reportes ----------
test("desactivar y archivar combos", async () => {
  const X = creado.combos.X;

  const off = await api(`/api/admin/combos/${X}/estado`, { metodo: "PATCH", admin: true, cuerpo: { estado: "inactivo" } });
  assert.equal(off.status, 200);

  const publico = await api("/api/combos");
  assert.ok(!publico.datos.some((c) => String(c.id) === X));

  const pedido = await api("/api/pedidos", {
    metodo: "POST",
    cuerpo: pedidoPublico({ combos: [{ id: Number(X), cantidad: 1 }] })
  });
  assert.equal(pedido.status, 409, "no se vende un combo desactivado");

  const archivar = await api(`/api/admin/combos/${X}/estado`, { metodo: "PATCH", admin: true, cuerpo: { estado: "archivado" } });
  assert.equal(archivar.status, 200);

  const lista = await api("/api/admin/combos", { admin: true });
  assert.ok(!lista.datos.some((c) => String(c.id) === X), "archivados ocultos por defecto");

  const todos = await api("/api/admin/combos?incluirArchivados=1", { admin: true });
  assert.ok(todos.datos.some((c) => String(c.id) === X && c.estado === "archivado"));
});

test("reportes siguen respondiendo y todos los pedidos cuadran", async () => {
  for (const ruta of ["/api/admin/reportes/resumen", "/api/admin/cobros/historial", "/api/admin/pedidos"]) {
    const r = await api(ruta, { admin: true });
    assert.equal(r.status, 200, `${ruta}: ${JSON.stringify(r.datos)}`);
  }

  const descuadres = await db.query(
    `SELECT p.codigo FROM pedidos p
     WHERE p.id = ANY($1::bigint[])
       AND p.subtotal <> (SELECT COALESCE(SUM(subtotal),0) FROM pedido_detalles WHERE pedido_id = p.id)`,
    [[...creado.pedidos]]
  );
  assert.deepEqual(descuadres.rows, [], "subtotal del pedido = suma de detalles en todos los casos");
});
