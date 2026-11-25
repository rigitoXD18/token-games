
import { Router } from "express";
import { randomUUID } from "node:crypto";
import { db } from "./db.js";
import {
  validarListaCombos,
  cargarCombosParaVenta,
  construirDemanda,
  bloquearProductos,
  validarStockConjunto,
  registrarVentaConCombos
} from "./combosService.js";

const router = Router();

const CANALES = [
  "presencial",
  "whatsapp",
  "telefono",
  "redes_sociales"
];

const METODOS = [
  "efectivo",
  "transferencia",
  "tarjeta",
  "otro"
];

class ErrorVenta extends Error {
  constructor(mensaje, estado = 400) {
    super(mensaje);
    this.estado = estado;
  }
}

function validarVenta(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ErrorVenta("Datos inválidos.");
  }

  const nombre = String(body.nombre ?? "").trim();
  const telefono = String(body.telefono ?? "").trim();
  const observaciones = String(body.observaciones ?? "").trim();
  const referencia = String(body.referencia_pago ?? "").trim();

  if (nombre.length > 150) {
    throw new ErrorVenta("Nombre demasiado largo.");
  }

  if (
    telefono &&
    !/^\+?[0-9\s-]{7,25}$/.test(telefono)
  ) {
    throw new ErrorVenta("Teléfono inválido.");
  }

  if (observaciones.length > 1000 || referencia.length > 120) {
    throw new ErrorVenta("Observaciones o referencia demasiado largas.");
  }

  if (!CANALES.includes(body.canal)) {
    throw new ErrorVenta("Canal de venta inválido.");
  }

  if (!METODOS.includes(body.metodo_pago)) {
    throw new ErrorVenta("Método de pago inválido.");
  }

  if (typeof body.pagado !== "boolean") {
    throw new ErrorVenta("Estado de pago inválido.");
  }

  if (
    body.pagado &&
    body.metodo_pago === "transferencia" &&
    !referencia
  ) {
    throw new ErrorVenta(
      "Ingresa la referencia de la transferencia verificada."
    );
  }

  if (
    typeof body.solicitud_id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      body.solicitud_id
    )
  ) {
    throw new ErrorVenta("Identificador de operación inválido.");
  }

  let combos;

  try {
    combos = validarListaCombos(body.combos);
  } catch (error) {
    throw new ErrorVenta(error.message);
  }

  // Con combos se permite una venta sin productos sueltos.
  const productos =
    body.productos === undefined && combos.length > 0
      ? []
      : body.productos;

  if (
    !Array.isArray(productos) ||
    (productos.length === 0 && combos.length === 0) ||
    productos.length > 30
  ) {
    throw new ErrorVenta("Selecciona entre 1 y 30 productos o al menos un combo.");
  }

  const ids = new Set();

  for (const item of productos) {
    const id = String(item?.id ?? "");

    if (
      !/^[1-9]\d*$/.test(id) ||
      !Number.isSafeInteger(Number(id)) ||
      !Number.isInteger(item.cantidad) ||
      item.cantidad < 1 ||
      item.cantidad > 100 ||
      ids.has(id)
    ) {
      throw new ErrorVenta("Productos o cantidades inválidos.");
    }

    ids.add(id);
  }

  return {
    nombre: nombre || "Cliente presencial",
    telefono: telefono || "No proporcionado",
    observaciones,
    referencia,
    canal: body.canal,
    metodo: body.metodo_pago,
    pagado: body.pagado,
    solicitudId: body.solicitud_id,
    productos,
    combos,
    ids: [...ids]
  };
}

// ============================================
// TOKEN GAMES V20 - REGISTRAR VENTA MANUAL
// ============================================

router.post("/", async (req, res) => {
  let datos;

  try {
    datos = validarVenta(req.body);
  } catch (error) {
    return res.status(error.estado || 400).json({
      mensaje: error.message
    });
  }

  let client;
  let transaccionActiva = false;

  try {
    client = await db.connect();

    await client.query("BEGIN");
    transaccionActiva = true;

    // Identificador para evitar ventas duplicadas.
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
      [datos.solicitudId]
    );

    const existente = await client.query(
      `
      SELECT
        id,
        codigo,
        total::float8 AS total,
        estado,
        estado_pago,
        canal_venta,
        metodo_pago_manual,
        pagado_en,
        cobrado_manual_en
      FROM pedidos
      WHERE solicitud_manual_id = $1
      `,
      [datos.solicitudId]
    );

    if (existente.rowCount) {
      await client.query("COMMIT");
      transaccionActiva = false;

      return res.status(200).json({
        mensaje: "Esta venta ya estaba registrada.",
        venta: existente.rows[0],
        repetida: true
      });
    }

    // Combos: se valida el stock conjunto (sueltos + componentes).
    const combosVenta = await cargarCombosParaVenta(client, datos.combos);
    let mapa;

    if (combosVenta.length) {
      const demanda = construirDemanda(datos.productos, combosVenta);

      mapa = await bloquearProductos(client, [...demanda.keys()]);
      validarStockConjunto(mapa, demanda);
    } else {
      // Bloquear el stock durante la operación.
      const consulta = await client.query(
        `
        SELECT
          id,
          nombre,
          precio,
          costo,
          stock
        FROM productos
        WHERE activo = TRUE
          AND id = ANY($1::bigint[])
        ORDER BY id
        FOR UPDATE
        `,
        [datos.ids]
      );

      if (consulta.rows.length !== datos.productos.length) {
        throw new ErrorVenta(
          "Uno o más productos no están disponibles.",
          409
        );
      }

      mapa = new Map(
        consulta.rows.map((p) => [String(p.id), p])
      );

      for (const item of datos.productos) {
        const p = mapa.get(String(item.id));

        if (!p || item.cantidad > Number(p.stock)) {
          throw new ErrorVenta(
            `Stock insuficiente para ${p?.nombre || "un producto"}.`,
            409
          );
        }
      }
    }

    const codigo =
      "MAN-" + randomUUID().slice(0, 12).toUpperCase();

    const nota = [
      `Venta manual (${datos.canal})`,
      datos.observaciones
    ].filter(Boolean).join(" | ");

    // El pago se guarda con una fecha oficial
    // y otra específica del registro manual.
    const pedido = await client.query(
      `
      INSERT INTO pedidos (
        codigo,
        cliente_nombre,
        cliente_telefono,
        observaciones,
        subtotal,
        descuento,
        total,
        canal_venta,
        estado,
        estado_pago,
        metodo_pago_manual,
        referencia_pago_manual,
        pagado_en,
        cobrado_manual_en,
        solicitud_manual_id
      )
      VALUES (
        $1,
        $2,
        $3,
        $4,
        0,
        0,
        0,
        $5,
        'confirmado',
        $6,
        $7,
        $8,
        CASE
          WHEN $9::boolean
          THEN CURRENT_TIMESTAMP
          ELSE NULL
        END,
        CASE
          WHEN $9::boolean
          THEN CURRENT_TIMESTAMP
          ELSE NULL
        END,
        $10
      )
      RETURNING id, codigo
      `,
      [
        codigo,
        datos.nombre,
        datos.telefono,
        nota,
        datos.canal,
        datos.pagado ? "pagado" : "pendiente",
        datos.metodo,
        datos.referencia || null,
        datos.pagado,
        datos.solicitudId
      ]
    );

    const pedidoId = pedido.rows[0].id;

    // Con combos, los productos sueltos y los componentes se registran
    // juntos para llevar un stock corriente correcto por producto.
    if (combosVenta.length) {
      await registrarVentaConCombos(client, {
        pedidoId,
        codigo,
        productosSueltos: datos.productos,
        combos: combosVenta,
        mapa,
        observacion: `Venta manual ${codigo}`
      });
    }

    const productosSinCombos = combosVenta.length ? [] : datos.productos;

    // Registrar detalles y descontar existencias.
    for (const item of productosSinCombos) {
      const p = mapa.get(String(item.id));

      const stockAnterior = Number(p.stock);
      const stockNuevo = stockAnterior - item.cantidad;

      await client.query(
        `
        INSERT INTO pedido_detalles (
          pedido_id,
          producto_id,
          producto_nombre,
          cantidad,
          precio_unitario,
          costo_unitario,
          subtotal
        )
        VALUES (
          $1,
          $2,
          $3,
          $4::integer,
          $5::numeric,
          $6::numeric,
          $4::integer * $5::numeric
        )
        `,
        [
          pedidoId,
          p.id,
          p.nombre,
          item.cantidad,
          p.precio,
          p.costo
        ]
      );

      await client.query(
        `
        INSERT INTO movimientos_inventario (
          producto_id,
          tipo,
          cantidad,
          stock_anterior,
          stock_nuevo,
          pedido_id,
          observacion
        )
        VALUES (
          $1,
          'reserva_pedido',
          $2,
          $3,
          $4,
          $5,
          $6
        )
        `,
        [
          p.id,
          -item.cantidad,
          stockAnterior,
          stockNuevo,
          pedidoId,
          `Venta manual ${codigo}`
        ]
      );

      await client.query(
        `
        UPDATE productos
        SET
          stock = stock - $1,
          actualizado_en = CURRENT_TIMESTAMP
        WHERE id = $2
        `,
        [item.cantidad, p.id]
      );
    }

    // El importe se calcula en PostgreSQL,
    // nunca a partir del total enviado por el navegador.
    const final = await client.query(
      `
      UPDATE pedidos
      SET
        subtotal = (
          SELECT COALESCE(SUM(subtotal), 0)
          FROM pedido_detalles
          WHERE pedido_id = $1
        ),
        total = (
          SELECT COALESCE(SUM(subtotal), 0)
          FROM pedido_detalles
          WHERE pedido_id = $1
        ),
        actualizado_en = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING
        id,
        codigo,
        subtotal::float8 AS subtotal,
        descuento::float8 AS descuento,
        total::float8 AS total,
        estado,
        estado_pago,
        canal_venta,
        metodo_pago_manual,
        pagado_en,
        cobrado_manual_en
      `,
      [pedidoId]
    );

    await client.query("COMMIT");
    transaccionActiva = false;

    return res.status(201).json({
      mensaje: "Venta manual registrada correctamente.",
      venta: final.rows[0],
      repetida: false
    });

  } catch (error) {
    if (client && transaccionActiva) {
      try {
        await client.query("ROLLBACK");
      } catch (errorRollback) {
        console.error(
          "Error en ROLLBACK:",
          errorRollback
        );
      }
    }

    if (error instanceof ErrorVenta) {
      return res.status(error.estado).json({
        mensaje: error.message
      });
    }

    // Errores controlados del servicio de combos (stock, disponibilidad).
    if (
      Number.isInteger(error.status) &&
      error.status >= 400 &&
      error.status < 500
    ) {
      return res.status(error.status).json({
        mensaje: error.message
      });
    }

    console.error(
      "Error V20 en ventas manuales:",
      error
    );

    return res.status(500).json({
      mensaje:
        "No se pudo registrar la venta. Revisa la terminal del backend."
    });

  } finally {
    client?.release();
  }
});

export default router;
