/* global process */
// TOKEN GAMES — Pruebas de caducidad de reservas y seguimiento (fase 4).
//
// SOLO para la base local de Docker, con el backend local en marcha:
//   DB_HOST=127.0.0.1 DB_PORT=5433 DB_NAME=token_local DB_SSL=false \
//   DB_USER=postgres DB_PASSWORD=... API_URL=http://127.0.0.1:3001 \
//   node --test pruebas/reservas.test.js
//
// Crea datos propios (prefijo TSR-<ejecución>) y los elimina al terminar.
// Para simular el paso del tiempo, adelanta creado_en de SUS pedidos de prueba.
// Hace 5 pedidos públicos: reinicia el backend antes si ya corriste otra suite
// (límite de 10 pedidos por hora por IP).

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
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
const TEL = "0991234567"; // últimos 4 dígitos: 4567
const db = new pg.Pool({
  host: LOCAL.host, port: Number(LOCAL.port), database: LOCAL.database,
  user: process.env.DB_USER, password: process.env.DB_PASSWORD, ssl: false, max: 3
});

const creado = { producto: null, cupon: null, admin: null, pedidos: new Set() };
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

async function pedir(cantidad, conCupon = false) {
  const r = await api("/api/pedidos", {
    metodo: "POST",
    cuerpo: {
      nombre: `Prueba Reservas ${RUN}`,
      telefono: TEL,
      productos: [{ id: Number(creado.producto), cantidad }],
      ...(conCupon && { codigoCupon: `TSR${RUN}` })
    }
  });
  assert.equal(r.status, 201, JSON.stringify(r.datos));
  const id = (await db.query("SELECT id FROM pedidos WHERE codigo = $1", [r.datos.codigo])).rows[0].id;
  creado.pedidos.add(String(id));
  return { id, codigo: r.datos.codigo, respuesta: r.datos };
}

const envejecer = (id, horas) =>
  db.query("UPDATE pedidos SET creado_en = CURRENT_TIMESTAMP - make_interval(hours => $2) WHERE id = $1", [id, horas]);
const stock = async () => (await db.query("SELECT stock FROM productos WHERE id = $1", [creado.producto])).rows[0].stock;
const pedido = async (id) => (await db.query("SELECT estado, motivo_cancelacion FROM pedidos WHERE id = $1", [id])).rows[0];
const revisar = () => api("/api/pedidos/seguimiento", { metodo: "POST", cuerpo: { codigo: "PED-REVISAR", telefono4: "0000" } });

before(async () => {
  const salud = await fetch(`${API}/api/salud`).catch(() => null);
  assert.ok(salud?.ok, "El backend local no responde");

  const migracion = await db.query("SELECT 1 FROM information_schema.columns WHERE table_name='pedidos' AND column_name='motivo_cancelacion'");
  assert.equal(migracion.rowCount, 1, "Falta la migración 002_reservas en la base local");

  const p = await db.query(
    `INSERT INTO productos (codigo, nombre, categoria, descripcion, precio, costo, stock, activo)
     VALUES ($1, $2, 'Pruebas', '', 10, 4, 50, TRUE) RETURNING id`,
    [`TSR-${RUN}`, `Producto reservas ${RUN}`]
  );
  creado.producto = String(p.rows[0].id);

  const c = await db.query(
    `INSERT INTO cupones (codigo, tipo, valor, compra_minima, activo) VALUES ($1, 'porcentaje', 10, 0, TRUE) RETURNING id`,
    [`TSR${RUN}`]
  );
  creado.cupon = c.rows[0].id;

  const usuario = `tsr_${RUN.toLowerCase()}`;
  const password = randomBytes(18).toString("base64url");
  creado.admin = (await db.query(
    "INSERT INTO administradores (usuario, password_hash, activo) VALUES ($1, $2, TRUE) RETURNING id",
    [usuario, await bcrypt.hash(password, 10)]
  )).rows[0].id;

  const login = await fetch(`${API}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: ORIGEN },
    body: JSON.stringify({ usuario, password })
  });
  assert.equal(login.status, 200, "No se pudo iniciar sesión con el administrador de prueba");
  cookie = (login.headers.get("set-cookie") || "").split(";")[0];
});

after(async () => {
  try {
    const pedidos = [...creado.pedidos];
    await db.query("DELETE FROM comprobantes_pago WHERE pedido_id = ANY($1::bigint[])", [pedidos]);
    await db.query("DELETE FROM movimientos_inventario WHERE pedido_id = ANY($1::bigint[]) OR producto_id = $2", [pedidos, creado.producto]);
    await db.query("DELETE FROM pedido_detalles WHERE pedido_id = ANY($1::bigint[])", [pedidos]);
    await db.query("DELETE FROM pedido_combos WHERE pedido_id = ANY($1::bigint[])", [pedidos]);
    await db.query("DELETE FROM pedidos WHERE id = ANY($1::bigint[])", [pedidos]);
    await db.query("DELETE FROM cupones WHERE id = $1", [creado.cupon]);
    await db.query("DELETE FROM productos WHERE id = $1", [creado.producto]);
    await db.query("DELETE FROM sesiones_admin WHERE sess::jsonb->>'adminId' = $1", [String(creado.admin)]);
    await db.query("DELETE FROM administradores WHERE id = $1", [creado.admin]);
  } finally {
    await db.end();
  }
});

test("el pedido informa el plazo de su reserva", async () => {
  const { respuesta } = await pedir(1);
  assert.equal(respuesta.reserva_horas, 48);
  const horas = (new Date(respuesta.reserva_vence_en) - Date.now()) / 3600000;
  assert.ok(horas > 47.9 && horas <= 48, `vence en ${horas} h`);
});

test("reserva vencida: se cancela, devuelve stock y cupón; las demás no se tocan", async () => {
  const inicial = await stock();

  const vencido = await pedir(3, true);                 // web, pendiente, sin comprobante → caduca
  const conComprobante = await pedir(2);                 // tiene comprobante → no caduca
  const confirmado = await pedir(2);                     // confirmado por el admin → no caduca
  const reciente = await pedir(1);                       // 47 h → aún no caduca

  const venta = await api("/api/admin/ventas-manuales", {  // venta manual → nunca caduca
    metodo: "POST",
    admin: true,
    cuerpo: { solicitud_id: randomUUID(), canal: "presencial", metodo_pago: "efectivo", pagado: false,
      nombre: `Prueba Reservas ${RUN}`, productos: [{ id: Number(creado.producto), cantidad: 1 }] }
  });
  assert.equal(venta.status, 201, JSON.stringify(venta.datos));
  creado.pedidos.add(String(venta.datos.venta.id));

  await db.query(
    `INSERT INTO comprobantes_pago (pedido_id, monto, archivo_nombre, archivo_ruta, archivo_tipo)
     VALUES ($1, 20, 'prueba.pdf', 'prueba.pdf', 'application/pdf')`,
    [conComprobante.id]
  );
  const conf = await api(`/api/admin/pedidos/${confirmado.id}/estado`, { metodo: "PATCH", admin: true, cuerpo: { estado: "confirmado" } });
  assert.equal(conf.status, 200);

  for (const p of [vencido, conComprobante, confirmado]) await envejecer(p.id, 49);
  await envejecer(reciente.id, 47);
  await envejecer(venta.datos.venta.id, 49);

  const usosAntes = (await db.query("SELECT usos_actuales FROM cupones WHERE id = $1", [creado.cupon])).rows[0].usos_actuales;
  const stockAntes = await stock();
  assert.equal(stockAntes, inicial - 3 - 2 - 2 - 1 - 1);

  await revisar(); // la consulta de seguimiento dispara la revisión

  assert.deepEqual(await pedido(vencido.id), { estado: "cancelado", motivo_cancelacion: "reserva_vencida" });
  assert.equal(await stock(), stockAntes + 3, "devuelve exactamente las 3 unidades");
  const usosDespues = (await db.query("SELECT usos_actuales FROM cupones WHERE id = $1", [creado.cupon])).rows[0].usos_actuales;
  assert.equal(usosDespues, usosAntes - 1, "libera el uso del cupón");

  const mov = await db.query(
    "SELECT cantidad, observacion FROM movimientos_inventario WHERE pedido_id = $1 AND tipo = 'cancelacion_pedido'",
    [vencido.id]
  );
  assert.equal(mov.rowCount, 1);
  assert.match(mov.rows[0].observacion, /Reserva vencida \(48 h sin pago\)/);

  assert.equal((await pedido(conComprobante.id)).estado, "pendiente", "con comprobante no caduca");
  assert.equal((await pedido(confirmado.id)).estado, "confirmado", "confirmado no caduca");
  assert.equal((await pedido(reciente.id)).estado, "pendiente", "47 h aún no caduca");
  assert.equal((await pedido(venta.datos.venta.id)).estado, "confirmado", "venta manual no caduca");

  // Idempotente: una segunda revisión no devuelve stock otra vez.
  const stockTras = await stock();
  await revisar();
  assert.equal(await stock(), stockTras);
});

test("cancelación desde el panel: sigue funcionando y guarda el motivo", async () => {
  const p = await pedir(4);
  const antes = await stock();
  const r = await api(`/api/admin/pedidos/${p.id}/estado`, { metodo: "PATCH", admin: true, cuerpo: { estado: "cancelado" } });
  assert.equal(r.status, 200, JSON.stringify(r.datos));
  assert.deepEqual(await pedido(p.id), { estado: "cancelado", motivo_cancelacion: "administrador" });
  assert.equal(await stock(), antes + 4);

  const detalle = await api(`/api/admin/pedidos/${p.id}`, { admin: true });
  assert.equal(detalle.datos.motivo_cancelacion, "administrador");
});

test("seguimiento: datos correctos, privacidad y respuestas uniformes", async () => {
  const pendiente = [...creado.pedidos][0];
  const { codigo } = (await db.query("SELECT codigo FROM pedidos WHERE id = $1", [pendiente])).rows[0];

  const ok = await api("/api/pedidos/seguimiento", { metodo: "POST", cuerpo: { codigo: codigo.toLowerCase(), telefono4: "4567" } });
  assert.equal(ok.status, 200, JSON.stringify(ok.datos));
  assert.equal(ok.datos.codigo, codigo);
  assert.equal(ok.datos.estado, "pendiente");
  assert.ok(ok.datos.reserva_vence_en, "pendiente muestra hasta cuándo dura la reserva");
  assert.deepEqual(ok.datos.productos, [{ nombre: `Producto reservas ${RUN}`, cantidad: 1 }]);

  const texto = JSON.stringify(ok.datos);
  assert.ok(!texto.includes(TEL) && !texto.includes("Prueba Reservas") && !/costo|telefono|cliente/i.test(texto),
    "no expone teléfono, nombre ni costos");

  const digitosMal = await api("/api/pedidos/seguimiento", { metodo: "POST", cuerpo: { codigo, telefono4: "1111" } });
  const noExiste = await api("/api/pedidos/seguimiento", { metodo: "POST", cuerpo: { codigo: "PED-NOEXISTE00", telefono4: "4567" } });
  assert.equal(digitosMal.status, 404);
  assert.equal(noExiste.status, 404);
  assert.deepEqual(digitosMal.datos, noExiste.datos, "misma respuesta: no revela qué códigos existen");

  const formato = await api("/api/pedidos/seguimiento", { metodo: "POST", cuerpo: { codigo: "hola", telefono4: "12" } });
  assert.equal(formato.status, 400);

  const vencido = (await db.query(
    "SELECT codigo FROM pedidos WHERE id = ANY($1::bigint[]) AND motivo_cancelacion = 'reserva_vencida'",
    [[...creado.pedidos]]
  )).rows[0];
  const cancel = await api("/api/pedidos/seguimiento", { metodo: "POST", cuerpo: { codigo: vencido.codigo, telefono4: "4567" } });
  assert.equal(cancel.datos.estado, "cancelado");
  assert.equal(cancel.datos.motivo_cancelacion, "reserva_vencida");
  assert.equal(cancel.datos.reserva_vence_en, null);
});
