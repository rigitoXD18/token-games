
import { Router } from "express";
import { db } from "./db.js";

const router = Router();

// =============================================
// VALIDACIONES GENERALES
// =============================================

function fechaValida(valor) {
  if (
    typeof valor !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(valor)
  ) {
    return false;
  }

  const fecha = new Date(`${valor}T00:00:00Z`);

  return (
    !Number.isNaN(fecha.getTime()) &&
    fecha.toISOString().slice(0, 10) === valor
  );
}

function validarFechas(req, res, next) {
  const { desde, hasta } = req.query;

  if (
    !fechaValida(desde) ||
    !fechaValida(hasta) ||
    desde > hasta
  ) {
    return res.status(400).json({
      mensaje: "Selecciona un rango de fechas válido"
    });
  }

  next();
}

const CATEGORIAS_GASTOS = [
  "Publicidad",
  "Empaques",
  "Envíos",
  "Comisiones",
  "Servicios",
  "Transporte",
  "Otros"
];

function validarGasto(body) {
  const {
    fecha,
    categoria,
    descripcion,
    monto,
    observaciones
  } = body || {};

  const numero = Number(monto);

  if (!fechaValida(fecha)) {
    return { error: "La fecha del gasto es inválida" };
  }

  if (!CATEGORIAS_GASTOS.includes(categoria)) {
    return { error: "La categoría del gasto es inválida" };
  }

  if (
    typeof descripcion !== "string" ||
    !descripcion.trim() ||
    descripcion.trim().length > 250
  ) {
    return {
      error: "Ingresa una descripción de hasta 250 caracteres"
    };
  }

  if (
    typeof monto !== "number" ||
    !Number.isFinite(numero) ||
    numero <= 0 ||
    numero > 9999999999.99 ||
    Math.abs(numero * 100 - Math.round(numero * 100)) > 0.000001
  ) {
    return {
      error: "Ingresa un monto positivo con máximo 2 decimales"
    };
  }

  if (
    observaciones != null &&
    (
      typeof observaciones !== "string" ||
      observaciones.length > 4000
    )
  ) {
    return {
      error: "Las observaciones no pueden superar 4000 caracteres"
    };
  }

  return {
    datos: {
      fecha,
      categoria,
      descripcion: descripcion.trim(),
      monto: numero,
      observaciones: observaciones?.trim() || null
    }
  };
}

// =============================================
// 1. CAMBIAR ESTADO DE PAGO
// =============================================

const METODOS_PAGO = ["efectivo", "transferencia", "deposito", "tarjeta", "otro"];

function textoOpcional(valor, maximo) {
  if (valor === undefined || valor === null) return { ok: true, valor: null };
  if (typeof valor !== "string" || valor.trim().length > maximo) return { ok: false };
  return { ok: true, valor: valor.trim() || null };
}

/*
  Cambio manual del estado de pago desde el panel.
  - Marcar como pagado exige el método de cobro (y un motivo si es «otro»).
  - Devolver a pendiente exige un motivo.
  - Si el pedido tiene un comprobante en revisión, se bloquea: primero hay
    que verificarlo o rechazarlo (evita cobros dobles).
  - Cada cambio queda en auditoria_pagos con el administrador que lo hizo.
*/
router.patch("/pedidos/:id/pago", async (req, res) => {
  const { estado_pago, metodo } = req.body || {};
  const referencia = textoOpcional(req.body?.referencia, 120);
  const motivo = textoOpcional(req.body?.motivo, 500);

  if (
    !/^[1-9]\d*$/.test(req.params.id) ||
    !["pagado", "pendiente"].includes(estado_pago) ||
    !referencia.ok ||
    !motivo.ok
  ) {
    return res.status(400).json({
      mensaje: "Datos de pago inválidos"
    });
  }

  if (estado_pago === "pagado") {
    if (!METODOS_PAGO.includes(metodo)) {
      return res.status(400).json({
        mensaje: "Indica cómo se cobró el pedido (efectivo, transferencia, depósito, tarjeta u otro)."
      });
    }
    if (metodo === "otro" && (!motivo.valor || motivo.valor.length < 5)) {
      return res.status(400).json({
        mensaje: "Describe el método de cobro en el motivo."
      });
    }
  } else if (!motivo.valor || motivo.valor.length < 5) {
    return res.status(400).json({
      mensaje: "Explica por qué el pago vuelve a pendiente (mínimo 5 caracteres)."
    });
  }

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const actual = await client.query(
      `
      SELECT id, codigo, estado, estado_pago
      FROM pedidos
      WHERE id = $1::bigint
      FOR UPDATE
      `,
      [req.params.id]
    );

    if (!actual.rowCount || actual.rows[0].estado === "cancelado") {
      await client.query("ROLLBACK");
      return res.status(404).json({
        mensaje: "Pedido no encontrado o cancelado"
      });
    }

    const pedido = actual.rows[0];

    if (pedido.estado_pago === estado_pago) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        codigo: "SIN_CAMBIOS",
        mensaje: `El pago de ${pedido.codigo} ya está ${estado_pago}.`
      });
    }

    if (estado_pago === "pagado") {
      const enRevision = await client.query(
        `
        SELECT 1
        FROM comprobantes_pago
        WHERE pedido_id = $1 AND estado = 'pendiente'
        LIMIT 1
        `,
        [pedido.id]
      );

      if (enRevision.rowCount) {
        await client.query("ROLLBACK");
        return res.status(409).json({
          codigo: "COMPROBANTE_EN_REVISION",
          mensaje: "Este pedido tiene un comprobante en revisión: verifícalo o recházalo primero."
        });
      }
    }

    const resultado = await client.query(
      `
      UPDATE pedidos
      SET
        estado_pago = $1::varchar,
        pagado_en = CASE
          WHEN $1::varchar = 'pagado' THEN CURRENT_TIMESTAMP
          ELSE NULL
        END,
        actualizado_en = CURRENT_TIMESTAMP
      WHERE id = $2::bigint
      RETURNING
        id,
        codigo,
        estado_pago,
        pagado_en
      `,
      [estado_pago, pedido.id]
    );

    await client.query(
      `
      INSERT INTO auditoria_pagos (
        pedido_id,
        administrador_id,
        administrador_usuario,
        estado_anterior,
        estado_nuevo,
        metodo,
        referencia,
        motivo
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `,
      [
        pedido.id,
        req.session.adminId,
        String(req.session.usuario || "administrador").slice(0, 80),
        pedido.estado_pago,
        estado_pago,
        estado_pago === "pagado" ? metodo : null,
        referencia.valor,
        motivo.valor
      ]
    );

    await client.query("COMMIT");

    res.json({
      mensaje: estado_pago === "pagado"
        ? "Pago registrado y guardado en el historial."
        : "El pago volvió a pendiente y quedó registrado en el historial.",
      pedido: resultado.rows[0]
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Error actualizando pago:", error);
    res.status(500).json({
      mensaje: "No se pudo actualizar el pago"
    });
  } finally {
    client.release();
  }
});

// =============================================
// 2. RESUMEN FINANCIERO GENERAL
// =============================================

router.get("/reportes/resumen", async (req, res) => {
  try {
    const resultado = await db.query(`
      SELECT
        COALESCE(SUM(total) FILTER (
          WHERE estado_pago = 'pagado'
            AND estado <> 'cancelado'
        ), 0)::float8 AS ventas_cobradas,

        COALESCE(SUM(total) FILTER (
          WHERE estado_pago = 'pendiente'
            AND estado <> 'cancelado'
        ), 0)::float8 AS por_cobrar,

        COUNT(*) FILTER (
          WHERE estado_pago = 'pagado'
            AND estado <> 'cancelado'
        )::integer AS pedidos_cobrados,

        COUNT(*) FILTER (
          WHERE estado = 'pendiente'
        )::integer AS pedidos_pendientes

      FROM pedidos
    `);

    const costos = await db.query(`
      SELECT
        COALESCE(
          SUM(d.cantidad * d.costo_unitario),
          0
        )::float8 AS costo_conocido,

        COUNT(*) FILTER (
          WHERE d.costo_unitario IS NULL
        )::integer AS lineas_sin_costo

      FROM pedido_detalles d

      INNER JOIN pedidos p
        ON p.id = d.pedido_id

      WHERE p.estado_pago = 'pagado'
        AND p.estado <> 'cancelado'
    `);

    const resumen = resultado.rows[0];
    const costo = costos.rows[0];

    const completo = costo.lineas_sin_costo === 0;

    res.json({
      ...resumen,
      costo_productos: completo
        ? costo.costo_conocido
        : null,
      margen_bruto: completo
        ? resumen.ventas_cobradas - costo.costo_conocido
        : null,
      lineas_sin_costo: costo.lineas_sin_costo
    });

  } catch (error) {
    console.error("Error resumen financiero:", error);

    res.status(500).json({
      mensaje: "No se pudo generar el resumen"
    });
  }
});

// =============================================
// 3. VENTAS COBRADAS POR MES
// =============================================

router.get("/reportes/mensual", async (req, res) => {
  try {
    const resultado = await db.query(`
      SELECT
        TO_CHAR(
          DATE_TRUNC(
            'month',
            pagado_en AT TIME ZONE 'America/Guayaquil'
          ),
          'YYYY-MM'
        ) AS mes,

        SUM(total)::float8 AS ventas

      FROM pedidos

      WHERE estado_pago = 'pagado'
        AND estado <> 'cancelado'
        AND pagado_en IS NOT NULL

      GROUP BY DATE_TRUNC(
        'month',
        pagado_en AT TIME ZONE 'America/Guayaquil'
      )

      ORDER BY DATE_TRUNC(
        'month',
        pagado_en AT TIME ZONE 'America/Guayaquil'
      )
    `);

    res.json(resultado.rows);

  } catch (error) {
    console.error("Error reporte mensual:", error);

    res.status(500).json({
      mensaje: "No se pudo generar el reporte mensual"
    });
  }
});

// =============================================
// 4. CONSULTAR COSTOS HISTÓRICOS PENDIENTES
// =============================================

router.get("/costos-pendientes", async (req, res) => {
  try {
    const resultado = await db.query(`
      SELECT
        d.id AS detalle_id,
        p.codigo AS pedido_codigo,
        p.estado_pago,
        p.creado_en,
        d.producto_id,
        d.producto_nombre,
        d.cantidad,
        d.precio_unitario::float8 AS precio_unitario,
        d.subtotal::float8 AS subtotal

      FROM pedido_detalles d

      INNER JOIN pedidos p
        ON p.id = d.pedido_id

      WHERE d.costo_unitario IS NULL

      ORDER BY p.creado_en DESC, d.id DESC

      LIMIT 200
    `);

    res.json(resultado.rows);

  } catch (error) {
    console.error("Error consultando costos:", error);

    res.status(500).json({
      mensaje: "No se pudieron consultar los costos pendientes"
    });
  }
});

// =============================================
// 5. COMPLETAR COSTO HISTÓRICO
// =============================================

router.patch("/costos-historicos/:id", async (req, res) => {
  const { costo_unitario } = req.body || {};
  const id = req.params.id;

  if (!/^[1-9]\d*$/.test(id)) {
    return res.status(400).json({
      mensaje: "Identificador inválido"
    });
  }

  const valorValido =
    typeof costo_unitario === "number" &&
    Number.isFinite(costo_unitario) &&
    costo_unitario >= 0 &&
    costo_unitario <= 99999999.99 &&
    Math.abs(
      costo_unitario * 100 -
      Math.round(costo_unitario * 100)
    ) < 0.000001;

  if (!valorValido) {
    return res.status(400).json({
      mensaje: "Ingresa un costo válido con máximo 2 decimales"
    });
  }

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const consulta = await client.query(`
      SELECT
        id,
        producto_nombre,
        costo_unitario

      FROM pedido_detalles

      WHERE id = $1

      FOR UPDATE
    `, [id]);

    if (!consulta.rowCount) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        mensaje: "Detalle de pedido no encontrado"
      });
    }

    if (consulta.rows[0].costo_unitario !== null) {
      await client.query("ROLLBACK");

      return res.status(409).json({
        mensaje: "Esta línea ya tiene un costo histórico registrado"
      });
    }

    const actualizado = await client.query(`
      UPDATE pedido_detalles
      SET costo_unitario = $1::numeric(10,2)

      WHERE id = $2
        AND costo_unitario IS NULL

      RETURNING
        id,
        producto_nombre,
        costo_unitario
    `, [costo_unitario, id]);

    await client.query(`
      INSERT INTO auditoria_costos_historicos
        (
          detalle_id,
          administrador_id,
          costo_registrado
        )
      VALUES ($1, $2, $3)
    `, [
      id,
      req.session.adminId,
      costo_unitario
    ]);

    await client.query("COMMIT");

    res.json({
      mensaje: "Costo histórico guardado correctamente",
      detalle: actualizado.rows[0]
    });

  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Error guardando costo histórico:", error);

    res.status(500).json({
      mensaje: "No se pudo guardar el costo histórico"
    });

  } finally {
    client.release();
  }
});

// =============================================
// 6. REPORTE DE VENTAS POR PERÍODO
// =============================================

router.get(
  "/reportes/periodo",
  validarFechas,
  async (req, res) => {
    const { desde, hasta } = req.query;

    try {
      const ventas = await db.query(`
        SELECT
          COUNT(*)::integer AS pedidos_cobrados,

          COALESCE(
            SUM(total),
            0
          )::float8 AS ventas_cobradas

        FROM pedidos

        WHERE estado_pago = 'pagado'
          AND estado <> 'cancelado'
          AND (
            pagado_en AT TIME ZONE 'America/Guayaquil'
          )::date BETWEEN $1::date AND $2::date
      `, [desde, hasta]);

      const costos = await db.query(`
        SELECT
          COALESCE(
            SUM(d.cantidad),
            0
          )::integer AS unidades_vendidas,

          COALESCE(
            SUM(d.cantidad * d.costo_unitario),
            0
          )::float8 AS costo_conocido,

          COUNT(*) FILTER (
            WHERE d.costo_unitario IS NULL
          )::integer AS lineas_sin_costo

        FROM pedido_detalles d

        INNER JOIN pedidos p
          ON p.id = d.pedido_id

        WHERE p.estado_pago = 'pagado'
          AND p.estado <> 'cancelado'
          AND (
            p.pagado_en AT TIME ZONE 'America/Guayaquil'
          )::date BETWEEN $1::date AND $2::date
      `, [desde, hasta]);

      const resumen = ventas.rows[0];
      const datos = costos.rows[0];

      const completo = datos.lineas_sin_costo === 0;

      res.json({
        desde,
        hasta,
        ...resumen,

        unidades_vendidas: datos.unidades_vendidas,

        lineas_sin_costo: datos.lineas_sin_costo,

        costo_productos: completo
          ? datos.costo_conocido
          : null,

        margen_bruto: completo
          ? resumen.ventas_cobradas - datos.costo_conocido
          : null
      });

    } catch (error) {
      console.error("Error reporte por período:", error);

      res.status(500).json({
        mensaje: "No se pudo generar el reporte"
      });
    }
  }
);

// =============================================
// 7. PRODUCTOS MÁS VENDIDOS
// =============================================

router.get(
  "/reportes/productos-top",
  validarFechas,
  async (req, res) => {
    const { desde, hasta } = req.query;

    try {
      const resultado = await db.query(`
        SELECT
          d.producto_id,
          pr.codigo,

          d.producto_nombre AS nombre,

          SUM(d.cantidad)::integer AS unidades,

          SUM(d.subtotal)::float8 AS ingresos,

          CASE
            WHEN COUNT(*) FILTER (
              WHERE d.costo_unitario IS NULL
            ) > 0
            THEN NULL

            ELSE SUM(
              d.cantidad * d.costo_unitario
            )::float8
          END AS costo_productos

        FROM pedido_detalles d

        INNER JOIN pedidos p
          ON p.id = d.pedido_id

        INNER JOIN productos pr
          ON pr.id = d.producto_id

        WHERE p.estado_pago = 'pagado'
          AND p.estado <> 'cancelado'
          AND (
            p.pagado_en AT TIME ZONE 'America/Guayaquil'
          )::date BETWEEN $1::date AND $2::date

        GROUP BY
          d.producto_id,
          pr.codigo,
          d.producto_nombre

        ORDER BY unidades DESC, ingresos DESC

        LIMIT 20
      `, [desde, hasta]);

      res.json(resultado.rows);

    } catch (error) {
      console.error("Error productos más vendidos:", error);

      res.status(500).json({
        mensaje: "No se pudo consultar los productos más vendidos"
      });
    }
  }
);

// =============================================
// 8. CONSULTAR GASTOS OPERATIVOS
// =============================================

router.get(
  "/gastos",
  validarFechas,
  async (req, res) => {
    const { desde, hasta } = req.query;

    try {
      const resultado = await db.query(`
        SELECT
          id,
          TO_CHAR(fecha, 'YYYY-MM-DD') AS fecha,
          categoria,
          descripcion,
          monto::float8 AS monto,
          observaciones,
          creado_en

        FROM gastos_operativos

        WHERE fecha BETWEEN $1::date AND $2::date

        ORDER BY fecha DESC, id DESC
      `, [desde, hasta]);

      res.json(resultado.rows);

    } catch (error) {
      console.error("Error consultando gastos:", error);

      res.status(500).json({
        mensaje: "No se pudieron consultar los gastos"
      });
    }
  }
);

// =============================================
// 9. REGISTRAR GASTO OPERATIVO
// =============================================

router.post("/gastos", async (req, res) => {
  const validacion = validarGasto(req.body);

  if (validacion.error) {
    return res.status(400).json({
      mensaje: validacion.error
    });
  }

  const {
    fecha,
    categoria,
    descripcion,
    monto,
    observaciones
  } = validacion.datos;

  try {
    const resultado = await db.query(`
      INSERT INTO gastos_operativos (
        fecha,
        categoria,
        descripcion,
        monto,
        observaciones
      )
      VALUES (
        $1::date,
        $2,
        $3,
        $4::numeric(12,2),
        $5
      )
      RETURNING
        id,
        fecha,
        categoria,
        descripcion,
        monto,
        observaciones
    `, [
      fecha,
      categoria,
      descripcion,
      monto,
      observaciones
    ]);

    res.status(201).json({
      mensaje: "Gasto registrado correctamente",
      gasto: resultado.rows[0]
    });

  } catch (error) {
    console.error("Error registrando gasto:", error);

    res.status(500).json({
      mensaje: "No se pudo registrar el gasto"
    });
  }
});

// =============================================
// 10. EDITAR GASTO OPERATIVO
// =============================================

router.put("/gastos/:id", async (req, res) => {
  if (!/^[1-9]\d*$/.test(req.params.id)) {
    return res.status(400).json({
      mensaje: "Identificador inválido"
    });
  }

  const validacion = validarGasto(req.body);

  if (validacion.error) {
    return res.status(400).json({
      mensaje: validacion.error
    });
  }

  const {
    fecha,
    categoria,
    descripcion,
    monto,
    observaciones
  } = validacion.datos;

  try {
    const resultado = await db.query(`
      UPDATE gastos_operativos
      SET
        fecha = $1::date,
        categoria = $2,
        descripcion = $3,
        monto = $4::numeric(12,2),
        observaciones = $5,
        actualizado_en = CURRENT_TIMESTAMP

      WHERE id = $6::bigint

      RETURNING
        id,
        fecha,
        categoria,
        descripcion,
        monto,
        observaciones
    `, [
      fecha,
      categoria,
      descripcion,
      monto,
      observaciones,
      req.params.id
    ]);

    if (!resultado.rowCount) {
      return res.status(404).json({
        mensaje: "Gasto no encontrado"
      });
    }

    res.json({
      mensaje: "Gasto actualizado correctamente",
      gasto: resultado.rows[0]
    });

  } catch (error) {
    console.error("Error actualizando gasto:", error);

    res.status(500).json({
      mensaje: "No se pudo actualizar el gasto"
    });
  }
});

// =============================================
// 11. ELIMINAR GASTO OPERATIVO
// =============================================

router.delete("/gastos/:id", async (req, res) => {
  if (!/^[1-9]\d*$/.test(req.params.id)) {
    return res.status(400).json({
      mensaje: "Identificador inválido"
    });
  }

  try {
    const resultado = await db.query(`
      DELETE FROM gastos_operativos

      WHERE id = $1::bigint

      RETURNING id
    `, [req.params.id]);

    if (!resultado.rowCount) {
      return res.status(404).json({
        mensaje: "Gasto no encontrado"
      });
    }

    res.json({
      mensaje: "Gasto eliminado correctamente"
    });

  } catch (error) {
    console.error("Error eliminando gasto:", error);

    res.status(500).json({
      mensaje: "No se pudo eliminar el gasto"
    });
  }
});

// =============================================
// 12. REPORTE DE UTILIDAD OPERATIVA
// =============================================

router.get(
  "/reportes/utilidad-operativa",
  validarFechas,
  async (req, res) => {
    const { desde, hasta } = req.query;

    try {
      // Ventas cobradas durante el período.
      const ventas = await db.query(`
        SELECT
          COALESCE(
            SUM(total),
            0
          )::float8 AS ventas_cobradas,

          COUNT(*)::integer AS pedidos_cobrados

        FROM pedidos

        WHERE estado_pago = 'pagado'
          AND estado <> 'cancelado'
          AND (
            pagado_en AT TIME ZONE 'America/Guayaquil'
          )::date BETWEEN $1::date AND $2::date
      `, [desde, hasta]);

      // Costos históricos de los pedidos cobrados.
      const costos = await db.query(`
        SELECT
          COALESCE(
            SUM(d.cantidad * d.costo_unitario),
            0
          )::float8 AS costo_conocido,

          COUNT(*) FILTER (
            WHERE d.costo_unitario IS NULL
          )::integer AS lineas_sin_costo

        FROM pedido_detalles d

        INNER JOIN pedidos p
          ON p.id = d.pedido_id

        WHERE p.estado_pago = 'pagado'
          AND p.estado <> 'cancelado'
          AND (
            p.pagado_en AT TIME ZONE 'America/Guayaquil'
          )::date BETWEEN $1::date AND $2::date
      `, [desde, hasta]);

      // Gastos operativos del mismo período.
      const gastos = await db.query(`
        SELECT
          COALESCE(
            SUM(monto),
            0
          )::float8 AS gastos_operativos

        FROM gastos_operativos

        WHERE fecha BETWEEN $1::date AND $2::date
      `, [desde, hasta]);

      const totalVentas = ventas.rows[0].ventas_cobradas;
      const datosCostos = costos.rows[0];
      const totalGastos = gastos.rows[0].gastos_operativos;

      const costosCompletos =
        datosCostos.lineas_sin_costo === 0;

      const costoProductos = costosCompletos
        ? datosCostos.costo_conocido
        : null;

      const utilidadOperativa = costosCompletos
        ? totalVentas - costoProductos - totalGastos
        : null;

      res.json({
        desde,
        hasta,

        ventas_cobradas: totalVentas,

        pedidos_cobrados:
          ventas.rows[0].pedidos_cobrados,

        costo_productos: costoProductos,

        gastos_operativos: totalGastos,

        utilidad_operativa: utilidadOperativa,

        lineas_sin_costo:
          datosCostos.lineas_sin_costo
      });

    } catch (error) {
      console.error(
        "Error calculando utilidad operativa:",
        error
      );

      res.status(500).json({
        mensaje: "No se pudo calcular la utilidad operativa"
      });
    }
  }
);

/* ==========================================
   TOKEN GAMES - EVOLUCIÓN FINANCIERA MENSUAL
========================================== */

router.get("/reportes/evolucion-mensual", async (req, res) => {
  try {
    const resultado = await db.query(`
      WITH ventas_mes AS (
        SELECT
          DATE_TRUNC(
            'month',
            pagado_en AT TIME ZONE 'America/Guayaquil'
          )::date AS mes,

          SUM(total) AS ventas_cobradas,
          COUNT(*)::integer AS pedidos_cobrados

        FROM pedidos

        WHERE estado_pago = 'pagado'
          AND estado <> 'cancelado'
          AND pagado_en IS NOT NULL

        GROUP BY 1
      ),

      costos_mes AS (
        SELECT
          DATE_TRUNC(
            'month',
            p.pagado_en AT TIME ZONE 'America/Guayaquil'
          )::date AS mes,

          COALESCE(
            SUM(d.cantidad * d.costo_unitario),
            0
          ) AS costo_conocido,

          COUNT(*) FILTER (
            WHERE d.costo_unitario IS NULL
          )::integer AS lineas_sin_costo

        FROM pedido_detalles d

        JOIN pedidos p ON p.id = d.pedido_id

        WHERE p.estado_pago = 'pagado'
          AND p.estado <> 'cancelado'
          AND p.pagado_en IS NOT NULL

        GROUP BY 1
      ),

      gastos_mes AS (
        SELECT
          DATE_TRUNC('month', fecha)::date AS mes,
          SUM(monto) AS gastos_operativos

        FROM gastos_operativos

        GROUP BY 1
      ),

      meses AS (
        SELECT mes FROM ventas_mes
        UNION
        SELECT mes FROM gastos_mes
      )

      SELECT
        TO_CHAR(m.mes, 'YYYY-MM') AS mes,

        COALESCE(
          v.ventas_cobradas, 0
        )::float8 AS ventas_cobradas,

        CASE
          WHEN COALESCE(c.lineas_sin_costo, 0) > 0
          THEN NULL
          ELSE COALESCE(
            c.costo_conocido, 0
          )::float8
        END AS costo_productos,

        COALESCE(
          g.gastos_operativos, 0
        )::float8 AS gastos_operativos,

        COALESCE(
          c.lineas_sin_costo, 0
        )::integer AS lineas_sin_costo,

        COALESCE(
          v.pedidos_cobrados, 0
        )::integer AS pedidos_cobrados,

        CASE
          WHEN COALESCE(c.lineas_sin_costo, 0) > 0
          THEN NULL
          ELSE (
            COALESCE(v.ventas_cobradas, 0)
            - COALESCE(c.costo_conocido, 0)
            - COALESCE(g.gastos_operativos, 0)
          )::float8
        END AS utilidad_operativa

      FROM meses m

      LEFT JOIN ventas_mes v ON v.mes = m.mes
      LEFT JOIN costos_mes c ON c.mes = m.mes
      LEFT JOIN gastos_mes g ON g.mes = m.mes

      ORDER BY m.mes ASC
    `);

    res.json(resultado.rows);

  } catch (error) {
    console.error("Error evolución financiera:", error);

    res.status(500).json({
      mensaje: "No se pudo obtener la evolución mensual"
    });
  }
});


/* ==========================================
   PASO 41 - COMPARACIÓN ANUAL
========================================== */

router.get("/reportes/comparativo-anual", async (req, res) => {
  const anio = Number(req.query.anio);

  if (
    !Number.isInteger(anio) ||
    anio < 2020 ||
    anio > 2100
  ) {
    return res.status(400).json({
      mensaje: "Selecciona un año válido"
    });
  }

  try {
    const resultado = await db.query(`
      WITH meses AS (
        SELECT
          a.anio,
          m.mes
        FROM (
          VALUES ($1::integer), ($1::integer - 1)
        ) AS a(anio)
        CROSS JOIN generate_series(1, 12) AS m(mes)
      ),

      ventas AS (
        SELECT
          EXTRACT(YEAR FROM fecha_local)::integer AS anio,
          EXTRACT(MONTH FROM fecha_local)::integer AS mes,
          SUM(total)::float8 AS ventas_cobradas,
          COUNT(*)::integer AS pedidos_cobrados

        FROM (
          SELECT
            total,
            pagado_en AT TIME ZONE
              'America/Guayaquil' AS fecha_local
          FROM pedidos
          WHERE estado_pago = 'pagado'
            AND estado <> 'cancelado'
            AND pagado_en IS NOT NULL
        ) p

        WHERE EXTRACT(YEAR FROM fecha_local)
          IN ($1::integer, $1::integer - 1)

        GROUP BY 1, 2
      ),

      costos AS (
        SELECT
          EXTRACT(
            YEAR FROM p.pagado_en AT TIME ZONE
              'America/Guayaquil'
          )::integer AS anio,

          EXTRACT(
            MONTH FROM p.pagado_en AT TIME ZONE
              'America/Guayaquil'
          )::integer AS mes,

          COALESCE(
            SUM(d.cantidad * d.costo_unitario),
            0
          )::float8 AS costo_conocido,

          COUNT(*) FILTER (
            WHERE d.costo_unitario IS NULL
          )::integer AS faltantes

        FROM pedido_detalles d
        INNER JOIN pedidos p ON p.id = d.pedido_id

        WHERE p.estado_pago = 'pagado'
          AND p.estado <> 'cancelado'
          AND p.pagado_en IS NOT NULL
          AND EXTRACT(
            YEAR FROM p.pagado_en AT TIME ZONE
              'America/Guayaquil'
          ) IN ($1::integer, $1::integer - 1)

        GROUP BY 1, 2
      ),

      gastos AS (
        SELECT
          EXTRACT(YEAR FROM fecha)::integer AS anio,
          EXTRACT(MONTH FROM fecha)::integer AS mes,
          SUM(monto)::float8 AS gastos_operativos

        FROM gastos_operativos

        WHERE EXTRACT(YEAR FROM fecha)
          IN ($1::integer, $1::integer - 1)

        GROUP BY 1, 2
      )

      SELECT
        m.anio,
        m.mes,
        COALESCE(v.ventas_cobradas, 0)
          AS ventas_cobradas,
        COALESCE(v.pedidos_cobrados, 0)
          AS pedidos_cobrados,

        CASE
          WHEN COALESCE(c.faltantes, 0) > 0 THEN NULL
          ELSE COALESCE(c.costo_conocido, 0)
        END AS costo_productos,

        COALESCE(g.gastos_operativos, 0)
          AS gastos_operativos,

        COALESCE(c.faltantes, 0)
          AS lineas_sin_costo,

        CASE
          WHEN COALESCE(c.faltantes, 0) > 0 THEN NULL
          ELSE
            COALESCE(v.ventas_cobradas, 0)
            - COALESCE(c.costo_conocido, 0)
            - COALESCE(g.gastos_operativos, 0)
        END AS utilidad_operativa

      FROM meses m
      LEFT JOIN ventas v
        ON v.anio = m.anio AND v.mes = m.mes
      LEFT JOIN costos c
        ON c.anio = m.anio AND c.mes = m.mes
      LEFT JOIN gastos g
        ON g.anio = m.anio AND g.mes = m.mes

      ORDER BY m.anio, m.mes
    `, [anio]);

    res.json({
      anio,
      anio_anterior: anio - 1,
      meses: resultado.rows
    });

  } catch (error) {
    console.error("Error comparativo anual:", error);
    res.status(500).json({
      mensaje: "No se pudo consultar el comparativo anual"
    });
  }
});

// ============================================
// V20 - HISTORIAL UNIFICADO DE COBROS
// Una sola fila por pedido; no duplica comprobantes.
// ============================================
router.get("/cobros/historial", async (req, res) => {
  try {
    const [lista, totales] = await Promise.all([
      db.query(`
        SELECT
          p.id, p.codigo, p.cliente_nombre, p.canal_venta,
          p.estado AS estado_pedido, p.estado_pago,
          p.total::float8 AS total,
          CASE WHEN p.estado_pago = 'pagado'
            THEN COALESCE(p.pagado_en, p.cobrado_manual_en)
            ELSE NULL
          END AS fecha_cobro,
          COALESCE(p.metodo_pago_manual, c.metodo_pago,
            'no_especificado') AS metodo_pago,
          CASE WHEN COALESCE(p.canal_venta, 'web') = 'web'
            THEN 'web' ELSE 'manual'
          END AS origen,
          p.referencia_pago_manual,
          c.referencia AS referencia_comprobante,
          c.estado AS estado_comprobante,
          p.creado_en
        FROM pedidos p
        LEFT JOIN LATERAL (
          SELECT cp.metodo_pago, cp.referencia, cp.estado
          FROM comprobantes_pago cp
          WHERE cp.pedido_id = p.id
            AND cp.estado = 'verificado'
          ORDER BY cp.verificado_en DESC NULLS LAST, cp.id DESC
          LIMIT 1
        ) c ON TRUE
        ORDER BY p.creado_en DESC, p.id DESC
        LIMIT 500
      `),
      db.query(`
        SELECT
          COUNT(*) FILTER (WHERE estado_pago = 'pagado'
            AND estado <> 'cancelado')::integer AS ventas_cobradas,
          COALESCE(SUM(total) FILTER (WHERE estado_pago = 'pagado'
            AND estado <> 'cancelado'), 0)::float8 AS importe_cobrado,
          COUNT(*) FILTER (WHERE estado_pago = 'pendiente'
            AND estado <> 'cancelado')::integer AS ventas_pendientes,
          COALESCE(SUM(total) FILTER (WHERE estado_pago = 'pendiente'
            AND estado <> 'cancelado'), 0)::float8 AS importe_pendiente
        FROM pedidos
      `)
    ]);
    return res.json({registros: lista.rows, resumen: totales.rows[0]});
  } catch (error) {
    console.error("Error consultando cobros V20:", error);
    return res.status(500).json({mensaje: "No se pudo cargar el historial de cobros."});
  }
});

export default router;