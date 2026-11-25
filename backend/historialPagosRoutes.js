
import { Router } from "express";
import { db } from "./db.js";

const router = Router();

const ESTADOS = [
  "pendiente",
  "verificado",
  "rechazado"
];

function validarFecha(valor) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;

  const fecha = new Date(`${valor}T00:00:00Z`);

  return (
    !Number.isNaN(fecha.getTime()) &&
    fecha.toISOString().slice(0, 10) === valor
  );
}

// ===========================================
// HISTORIAL CENTRALIZADO DE COMPROBANTES
// ===========================================

router.get("/pagos/historial", async (req, res) => {
  const {
    buscar = "",
    estado = "",
    desde = "",
    hasta = "",
    pagina = "1"
  } = req.query;

  if (
    [buscar, estado, desde, hasta, pagina].some(
      (v) => typeof v !== "string"
    )
  ) {
    return res.status(400).json({
      mensaje: "Los filtros no son válidos"
    });
  }

  if (buscar.length > 120) {
    return res.status(400).json({
      mensaje: "La búsqueda es demasiado larga"
    });
  }

  if (estado && !ESTADOS.includes(estado)) {
    return res.status(400).json({
      mensaje: "El estado seleccionado no es válido"
    });
  }

  if (
    (desde && !validarFecha(desde)) ||
    (hasta && !validarFecha(hasta)) ||
    (desde && hasta && desde > hasta)
  ) {
    return res.status(400).json({
      mensaje: "Revisa el rango de fechas"
    });
  }

  const numeroPagina = Number(pagina);
  const limite = 20;

  if (
    !/^[1-9]\d*$/.test(pagina) ||
    !Number.isSafeInteger(numeroPagina) ||
    numeroPagina > 100000
  ) {
    return res.status(400).json({
      mensaje: "Página inválida"
    });
  }

  const offset = (numeroPagina - 1) * limite;

  const parametros = [
    buscar.trim(),
    estado,
    desde || null,
    hasta || null
  ];

  const filtros = `
    WHERE (
      $1::text = ''
      OR p.codigo ILIKE '%' || $1::text || '%'
      OR p.cliente_nombre ILIKE '%' || $1::text || '%'
      OR COALESCE(c.referencia, '') ILIKE
        '%' || $1::text || '%'
      OR COALESCE(c.banco, '') ILIKE
        '%' || $1::text || '%'
    )
    AND (
      $2::text = ''
      OR c.estado = $2::varchar
    )
    AND (
      $3::date IS NULL
      OR (c.creado_en AT TIME ZONE
        'America/Guayaquil')::date >= $3::date
    )
    AND (
      $4::date IS NULL
      OR (c.creado_en AT TIME ZONE
        'America/Guayaquil')::date <= $4::date
    )
  `;

  try {
    const resumen = await db.query(`
      SELECT
        COUNT(*)::integer AS total,

        COUNT(*) FILTER (
          WHERE c.estado = 'pendiente'
        )::integer AS pendientes,

        COUNT(*) FILTER (
          WHERE c.estado = 'verificado'
        )::integer AS verificados,

        COUNT(*) FILTER (
          WHERE c.estado = 'rechazado'
        )::integer AS rechazados,

        COALESCE(
          SUM(c.monto) FILTER (
            WHERE c.estado = 'verificado'
          ),
          0
        )::float8 AS importe_verificado

      FROM comprobantes_pago c
      JOIN pedidos p ON p.id = c.pedido_id

      ${filtros}
    `, parametros);

    const registros = await db.query(`
      SELECT
        c.id,
        c.pedido_id,
        p.codigo AS pedido_codigo,
        p.cliente_nombre,
        p.cliente_telefono,
        p.estado AS estado_pedido,
        p.estado_pago,
        p.total::float8 AS total_pedido,

        c.metodo_pago,
        c.monto::float8 AS monto,
        c.referencia,
        c.banco,

        TO_CHAR(
          c.fecha_transferencia,
          'YYYY-MM-DD'
        ) AS fecha_transferencia,

        c.estado,
        c.archivo_nombre,
        c.archivo_tipo,
        c.observaciones,
        c.creado_en,
        c.verificado_en

      FROM comprobantes_pago c
      JOIN pedidos p ON p.id = c.pedido_id

      ${filtros}

      ORDER BY c.creado_en DESC, c.id DESC
      LIMIT $5::integer
      OFFSET $6::integer
    `, [
      ...parametros,
      limite,
      offset
    ]);

    const datos = resumen.rows[0];

    return res.json({
      registros: registros.rows,
      resumen: datos,
      pagina: numeroPagina,
      limite,
      total_paginas: Math.ceil(datos.total / limite)
    });

  } catch (error) {
    console.error(
      "Error en historial de pagos:",
      error
    );

    return res.status(500).json({
      mensaje: "No se pudo consultar el historial de pagos"
    });
  }
});

export default router;
