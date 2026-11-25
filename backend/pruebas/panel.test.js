/* global process */
// TOKEN GAMES — Pruebas del panel administrativo (fase 5).
//
// SOLO para la base local de Docker, con el backend local en marcha:
//   DB_HOST=127.0.0.1 DB_PORT=5433 DB_NAME=token_local DB_SSL=false \
//   DB_USER=postgres DB_PASSWORD=... API_URL=http://127.0.0.1:3001 \
//   node --test pruebas/panel.test.js
//
// Cubre: stock pisado al editar (error 2), cupón reactivado (error 5) y
// cambio manual de pago con auditoría (error 6). Crea datos propios
// (prefijo TPN-<ejecución>) y los elimina al terminar. Hace 3 pedidos públicos.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import pg from "pg";
import bcrypt from "bcryptjs";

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

const ORIGEN = "http://localhost:5173";
const RUN = randomBytes(3).toString("hex").toUpperCase();
const db = new pg.Pool({
  host: LOCAL.host, port: Number(LOCAL.port), database: LOCAL.database,
  user: process.env.DB_USER, password: process.env.DB_PASSWORD, ssl: false, max: 3
});

const creado = { producto: null, cupon: null, admin: null, usuario: "", pedidos: new Set() };
let cookie = "";

async function api(ruta, { metodo = "GET", cuerpo, admin = false } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (admin && cookie) headers.Cookie = cookie;
  if (metodo !== "GET") headers.Origin = ORIGEN;
  const r = await fetch(`${API}${ruta}`, { method: metodo, headers, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
  const texto = await r.text();
  let datos;
  try { datos = texto ? JSON.parse(texto) : null; } catch { datos = texto; }
  return { status: r.status, datos };
}

async function pedir() {
  const r = await api("/api/pedidos", {
    metodo: "POST",
    cuerpo: { nombre: `Prueba Panel ${RUN}`, telefono: "0991234567", productos: [{ id: Number(creado.producto), cantidad: 1 }] }
  });
  assert.equal(r.status, 201, JSON.stringify(r.datos));
  const id = String((await db.query("SELECT id FROM pedidos WHERE codigo = $1", [r.datos.codigo])).rows[0].id);
  creado.pedidos.add(id);
  return id;
}

const fila = async (sql, params) => (await db.query(sql, params)).rows[0];
const auditoria = (id) => db.query("SELECT * FROM auditoria_pagos WHERE pedido_id = $1 ORDER BY id", [id]);
const pago = (id, cuerpo, admin = true) => api(`/api/admin/pedidos/${id}/pago`, { metodo: "PATCH", admin, cuerpo });

before(async () => {
  const salud = await fetch(`${API}/api/salud`).catch(() => null);
  assert.ok(salud?.ok, "El backend local no responde");

  const tabla = await db.query("SELECT 1 FROM information_schema.tables WHERE table_name = 'auditoria_pagos'");
  assert.equal(tabla.rowCount, 1, "Falta la migración 003_auditoria_pagos en la base local");

  creado.producto = String((await fila(
    `INSERT INTO productos (codigo, nombre, categoria, descripcion, precio, costo, stock, activo)
     VALUES ($1, $2, 'Pruebas', '', 10, 4, 20, TRUE) RETURNING id`,
    [`TPN-${RUN}`, `Producto panel ${RUN}`]
  )).id);

  creado.cupon = (await fila(
    "INSERT INTO cupones (codigo, tipo, valor, compra_minima, activo) VALUES ($1, 'porcentaje', 10, 0, FALSE) RETURNING id",
    [`TPN${RUN}`]
  )).id;

  creado.usuario = `tpn_${RUN.toLowerCase()}`;
  const password = randomBytes(18).toString("base64url");
  creado.admin = (await fila(
    "INSERT INTO administradores (usuario, password_hash, activo) VALUES ($1, $2, TRUE) RETURNING id",
    [creado.usuario, await bcrypt.hash(password, 10)]
  )).id;

  const login = await fetch(`${API}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: ORIGEN },
    body: JSON.stringify({ usuario: creado.usuario, password })
  });
  assert.equal(login.status, 200, "No se pudo iniciar sesión con el administrador de prueba");
  cookie = (login.headers.get("set-cookie") || "").split(";")[0];
});

after(async () => {
  try {
    const pedidos = [...creado.pedidos];
    await db.query("DELETE FROM auditoria_pagos WHERE pedido_id = ANY($1::bigint[])", [pedidos]);
    await db.query("DELETE FROM comprobantes_pago WHERE pedido_id = ANY($1::bigint[])", [pedidos]);
    await db.query("DELETE FROM movimientos_inventario WHERE pedido_id = ANY($1::bigint[]) OR producto_id = $2", [pedidos, creado.producto]);
    await db.query("DELETE FROM pedido_detalles WHERE pedido_id = ANY($1::bigint[])", [pedidos]);
    await db.query("DELETE FROM pedidos WHERE id = ANY($1::bigint[])", [pedidos]);
    await db.query("DELETE FROM cupones WHERE id = $1", [creado.cupon]);
    await db.query("DELETE FROM productos WHERE id = $1", [creado.producto]);
    await db.query("DELETE FROM sesiones_admin WHERE sess::jsonb->>'adminId' = $1", [String(creado.admin)]);
    await db.query("DELETE FROM administradores WHERE id = $1", [creado.admin]);
  } finally {
    await db.end();
  }
});

// ---------- Error 2: editar un producto no pisa el stock real ----------
test("producto: el stock no se pisa si cambió mientras se editaba", async () => {
  const base = {
    codigo: `TPN-${RUN}`, nombre: `Producto panel ${RUN}`, categoria: "Pruebas",
    descripcion: "", precio: 10, costo: 4, activo: true
  };

  // El panel abrió el formulario con 20; entretanto se vendieron 2 (queda 18).
  await db.query("UPDATE productos SET stock = 18 WHERE id = $1", [creado.producto]);

  const conflicto = await api(`/api/admin/productos/${creado.producto}`, {
    metodo: "PUT", admin: true, cuerpo: { ...base, stock: 25, stock_original: 20 }
  });
  assert.equal(conflicto.status, 409, JSON.stringify(conflicto.datos));
  assert.equal(conflicto.datos.codigo, "STOCK_CAMBIO");
  assert.equal(conflicto.datos.stock_actual, 18);
  assert.equal((await fila("SELECT stock FROM productos WHERE id = $1", [creado.producto])).stock, 18, "el stock real no debe cambiar");

  const correcto = await api(`/api/admin/productos/${creado.producto}`, {
    metodo: "PUT", admin: true, cuerpo: { ...base, stock: 23, stock_original: 18 }
  });
  assert.equal(correcto.status, 200, JSON.stringify(correcto.datos));
  assert.equal(correcto.datos.ajuste_stock, 5);

  const mov = await fila(
    "SELECT tipo, cantidad, stock_anterior, stock_nuevo FROM movimientos_inventario WHERE producto_id = $1 ORDER BY id DESC LIMIT 1",
    [creado.producto]
  );
  assert.deepEqual(
    { tipo: mov.tipo, cantidad: mov.cantidad, anterior: mov.stock_anterior, nuevo: mov.stock_nuevo },
    { tipo: "ajuste_manual", cantidad: 5, anterior: 18, nuevo: 23 }
  );

  // Compatibilidad: sin stock_original sigue funcionando como antes.
  const sinReferencia = await api(`/api/admin/productos/${creado.producto}`, {
    metodo: "PUT", admin: true, cuerpo: { ...base, stock: 20 }
  });
  assert.equal(sinReferencia.status, 200, JSON.stringify(sinReferencia.datos));
});

// ---------- Error 5: guardar un cupón no lo reactiva ----------
test("cupón: editarlo sin el campo activo conserva su estado", async () => {
  const cuerpo = { codigo: `TPN${RUN}`, descripcion: "Editado", tipo: "porcentaje", valor: 12, compra_minima: 0 };

  const sinActivo = await api(`/api/admin/cupones/${creado.cupon}`, { metodo: "PUT", admin: true, cuerpo });
  assert.equal(sinActivo.status, 200, JSON.stringify(sinActivo.datos));
  const tras = await fila("SELECT activo, valor::float8 AS valor FROM cupones WHERE id = $1", [creado.cupon]);
  assert.equal(tras.activo, false, "un cupón inactivo no debe reactivarse");
  assert.equal(tras.valor, 12);

  const activar = await api(`/api/admin/cupones/${creado.cupon}`, { metodo: "PUT", admin: true, cuerpo: { ...cuerpo, activo: true } });
  assert.equal(activar.status, 200);
  assert.equal((await fila("SELECT activo FROM cupones WHERE id = $1", [creado.cupon])).activo, true);
});

// ---------- Error 6: pago manual con auditoría ----------
test("pago manual: validaciones, registro y reversión con historial", async () => {
  const id = await pedir();

  assert.equal((await pago(id, { estado_pago: "pagado", metodo: "efectivo" }, false)).status, 401, "sin sesión");
  assert.equal((await pago(id, { estado_pago: "pagado" })).status, 400, "falta el método");
  assert.equal((await pago(id, { estado_pago: "pagado", metodo: "bitcoin" })).status, 400, "método no válido");
  assert.equal((await pago(id, { estado_pago: "pagado", metodo: "otro" })).status, 400, "«otro» sin motivo");
  assert.equal((await auditoria(id)).rowCount, 0, "los intentos inválidos no se registran");

  const pagar = await pago(id, { estado_pago: "pagado", metodo: "efectivo", referencia: "Recibo 001" });
  assert.equal(pagar.status, 200, JSON.stringify(pagar.datos));
  const tras = await fila("SELECT estado_pago, pagado_en FROM pedidos WHERE id = $1", [id]);
  assert.equal(tras.estado_pago, "pagado");
  assert.ok(tras.pagado_en);

  const repetido = await pago(id, { estado_pago: "pagado", metodo: "efectivo" });
  assert.equal(repetido.status, 409);
  assert.equal(repetido.datos.codigo, "SIN_CAMBIOS");

  assert.equal((await pago(id, { estado_pago: "pendiente" })).status, 400, "revertir exige motivo");
  const revertir = await pago(id, { estado_pago: "pendiente", motivo: "La transferencia fue devuelta" });
  assert.equal(revertir.status, 200, JSON.stringify(revertir.datos));
  assert.equal((await fila("SELECT pagado_en FROM pedidos WHERE id = $1", [id])).pagado_en, null);

  const filas = (await auditoria(id)).rows;
  assert.equal(filas.length, 2);
  assert.deepEqual(
    filas.map((a) => [a.estado_anterior, a.estado_nuevo, a.metodo, a.referencia, a.motivo, a.administrador_usuario, String(a.administrador_id)]),
    [
      ["pendiente", "pagado", "efectivo", "Recibo 001", null, creado.usuario, String(creado.admin)],
      ["pagado", "pendiente", null, null, "La transferencia fue devuelta", creado.usuario, String(creado.admin)]
    ]
  );

  const detalle = await api(`/api/admin/pedidos/${id}`, { admin: true });
  assert.equal(detalle.status, 200);
  assert.equal(detalle.datos.auditoria_pagos.length, 2);
  assert.equal(detalle.datos.auditoria_pagos[0].estado_nuevo, "pendiente", "el más reciente primero");
});

test("pago manual: se bloquea si hay un comprobante en revisión", async () => {
  const id = await pedir();
  await db.query(
    `INSERT INTO comprobantes_pago (pedido_id, monto, archivo_nombre, archivo_ruta, archivo_tipo, estado)
     VALUES ($1, 10, 'prueba.pdf', $2, 'application/pdf', 'pendiente')`,
    [id, `prueba-${RUN}.pdf`]
  );

  const r = await pago(id, { estado_pago: "pagado", metodo: "transferencia" });
  assert.equal(r.status, 409, JSON.stringify(r.datos));
  assert.equal(r.datos.codigo, "COMPROBANTE_EN_REVISION");
  assert.equal((await fila("SELECT estado_pago FROM pedidos WHERE id = $1", [id])).estado_pago, "pendiente");
  assert.equal((await auditoria(id)).rowCount, 0);
});

test("reservas: un pedido con pago tocado por el administrador no caduca solo", async () => {
  const tocado = [...creado.pedidos][0];           // pagado y revertido en una prueba anterior
  const libre = await pedir();                      // sin intervención → sí caduca

  await db.query(
    "UPDATE pedidos SET creado_en = CURRENT_TIMESTAMP - interval '49 hours' WHERE id = ANY($1::bigint[])",
    [[tocado, libre]]
  );
  // La consulta de seguimiento dispara la revisión de reservas vencidas.
  await api("/api/pedidos/seguimiento", { metodo: "POST", cuerpo: { codigo: "PED-REVISAR", telefono4: "0000" } });

  assert.equal((await fila("SELECT estado FROM pedidos WHERE id = $1", [tocado])).estado, "pendiente");
  const caducado = await fila("SELECT estado, motivo_cancelacion FROM pedidos WHERE id = $1", [libre]);
  assert.deepEqual({ ...caducado }, { estado: "cancelado", motivo_cancelacion: "reserva_vencida" });
});
