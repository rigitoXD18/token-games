
import { Router } from "express";
import { db } from "./db.js";

const router = Router();

// ==========================================
// TOKEN GAMES V11
// ADMINISTRACIÓN DE CUPONES
// ==========================================

function errorDatos(mensaje, status = 400) {
  const error = new Error(mensaje);
  error.status = status;
  return error;
}

function numeroMonetario(valor, nombre, permiteNull = false) {
  if (
    permiteNull &&
    (valor === null || valor === "" || valor === undefined)
  ) {
    return null;
  }

  if (
    valor === null ||
    valor === "" ||
    typeof valor === "boolean"
  ) {
    throw errorDatos(`${nombre} no es válido.`);
  }

  const numero = Number(valor);

  if (
    !Number.isFinite(numero) ||
    numero < 0 ||
    numero > 9999999999.99
  ) {
    throw errorDatos(`${nombre} no es válido.`);
  }

  return Math.round(numero * 100) / 100;
}

function validarFecha(valor, nombre) {
  if (valor === null || valor === "" || valor === undefined) {
    return null;
  }

  if (
    typeof valor !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(valor) ||
    !/(Z|[+-]\d{2}:\d{2})$/.test(valor)
  ) {
    throw errorDatos(
      `${nombre} debe tener una fecha ISO con zona horaria.`
    );
  }

  const fecha = new Date(valor);

  if (Number.isNaN(fecha.getTime())) {
    throw errorDatos(`${nombre} no es válida.`);
  }

  return fecha.toISOString();
}

function validarCupon(datos) {
  const codigo = String(datos.codigo || "")
    .trim()
    .toUpperCase();

  if (!/^[A-Z0-9_-]{3,50}$/.test(codigo)) {
    throw errorDatos(
      "El código debe tener entre 3 y 50 caracteres."
    );
  }

  if (!["porcentaje", "fijo"].includes(datos.tipo)) {
    throw errorDatos("Selecciona un tipo de descuento.");
  }

  const valor = numeroMonetario(
    datos.valor,
    "El valor"
  );

  if (
    valor <= 0 ||
    (datos.tipo === "porcentaje" && valor > 100)
  ) {
    throw errorDatos(
      "El descuento debe ser mayor que cero y el porcentaje no puede superar el 100%."
    );
  }

  const compraMinima = numeroMonetario(
    datos.compra_minima ?? 0,
    "La compra mínima"
  );

  const descuentoMaximo = numeroMonetario(
    datos.descuento_maximo,
    "El descuento máximo",
    true
  );

  if (
    descuentoMaximo !== null &&
    descuentoMaximo <= 0
  ) {
    throw errorDatos(
      "El descuento máximo debe ser mayor que cero."
    );
  }

  const limite = datos.limite_usos;

  if (
    limite !== null &&
    limite !== undefined &&
    limite !== "" &&
    (
      !Number.isSafeInteger(Number(limite)) ||
      Number(limite) < 1
    )
  ) {
    throw errorDatos("El límite de usos no es válido.");
  }

  const fechaInicio = validarFecha(
    datos.fecha_inicio,
    "La fecha de inicio"
  );

  const fechaFin = validarFecha(
    datos.fecha_fin,
    "La fecha de vencimiento"
  );

  if (
    fechaInicio &&
    fechaFin &&
    new Date(fechaFin) <= new Date(fechaInicio)
  ) {
    throw errorDatos(
      "La fecha de vencimiento debe ser posterior al inicio."
    );
  }

  if (
    datos.descripcion != null &&
    (
      typeof datos.descripcion !== "string" ||
      datos.descripcion.length > 500
    )
  ) {
    throw errorDatos(
      "La descripción no puede superar 500 caracteres."
    );
  }

  if (
    datos.activo !== undefined &&
    typeof datos.activo !== "boolean"
  ) {
    throw errorDatos("El estado activo no es válido.");
  }

  return {
    codigo,
    descripcion: (datos.descripcion || "").trim(),
    tipo: datos.tipo,
    valor,
    compra_minima: compraMinima,
    descuento_maximo: descuentoMaximo,
    fecha_inicio: fechaInicio,
    fecha_fin: fechaFin,
    limite_usos:
      limite === null ||
      limite === undefined ||
      limite === ""
        ? null
        : Number(limite),
    activo: datos.activo ?? true
  };
}

function manejarError(res, error) {
  if (error.code === "23505") {
    return res.status(409).json({
      mensaje: "Ya existe un cupón con ese código."
    });
  }

  if (
    Number.isInteger(error.status) &&
    error.status >= 400 &&
    error.status < 500
  ) {
    return res.status(error.status).json({
      mensaje: error.message
    });
  }

  console.error("Error administrando cupones:", error);

  return res.status(500).json({
    mensaje: "No se pudo completar la operación."
  });
}

// ==========================================
// GET /api/admin/cupones
// LISTADO CON ESTADÍSTICAS
// ==========================================

router.get("/", async (req, res) => {
  try {
    const resultado = await db.query(`
      SELECT
        c.id,
        c.codigo,
        c.descripcion,
        c.tipo,
        c.valor::float8 AS valor,
        c.compra_minima::float8 AS compra_minima,
        c.descuento_maximo::float8 AS descuento_maximo,
        c.fecha_inicio,
        c.fecha_fin,
        c.limite_usos,
        c.usos_actuales,
        c.activo,
        c.creado_en,
        COALESCE(
          SUM(p.descuento) FILTER (
            WHERE p.estado <> 'cancelado'
          ),
          0
        )::float8 AS ahorro_otorgado,
        COUNT(p.id) FILTER (
          WHERE p.estado <> 'cancelado'
        )::integer AS pedidos_con_cupon
      FROM cupones c
      LEFT JOIN pedidos p
        ON p.cupon_id = c.id
      GROUP BY c.id
      ORDER BY c.creado_en DESC, c.id DESC
    `);

    res.json(resultado.rows);
  } catch (error) {
    manejarError(res, error);
  }
});

// ==========================================
// POST /api/admin/cupones
// CREAR CUPÓN
// ==========================================

router.post("/", async (req, res) => {
  try {
    const datos = validarCupon(req.body || {});

    const resultado = await db.query(
      `
      INSERT INTO cupones (
        codigo,
        descripcion,
        tipo,
        valor,
        compra_minima,
        descuento_maximo,
        fecha_inicio,
        fecha_fin,
        limite_usos,
        activo
      )
      VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, $9, $10
      )
      RETURNING *
      `,
      [
        datos.codigo,
        datos.descripcion,
        datos.tipo,
        datos.valor,
        datos.compra_minima,
        datos.descuento_maximo,
        datos.fecha_inicio,
        datos.fecha_fin,
        datos.limite_usos,
        datos.activo
      ]
    );

    res.status(201).json({
      mensaje: "Cupón creado correctamente.",
      cupon: resultado.rows[0]
    });
  } catch (error) {
    manejarError(res, error);
  }
});

// ==========================================
// PUT /api/admin/cupones/:id
// EDITAR CUPÓN
// ==========================================

router.put("/:id", async (req, res) => {
  if (!/^[1-9]\d*$/.test(req.params.id)) {
    return res.status(400).json({
      mensaje: "ID de cupón inválido."
    });
  }

  try {
    const datos = validarCupon(req.body || {});

    const resultado = await db.query(
      `
      UPDATE cupones
      SET
        codigo = $1,
        descripcion = $2,
        tipo = $3,
        valor = $4,
        compra_minima = $5,
        descuento_maximo = $6,
        fecha_inicio = $7,
        fecha_fin = $8,
        limite_usos = $9,
        -- Sin el campo activo en la petición se conserva el estado actual.
        activo = COALESCE($10::boolean, activo)
      WHERE id = $11
        AND (
          $9::integer IS NULL
          OR $9::integer >= usos_actuales
        )
      RETURNING *
      `,
      [
        datos.codigo,
        datos.descripcion,
        datos.tipo,
        datos.valor,
        datos.compra_minima,
        datos.descuento_maximo,
        datos.fecha_inicio,
        datos.fecha_fin,
        datos.limite_usos,
        typeof req.body?.activo === "boolean" ? req.body.activo : null,
        req.params.id
      ]
    );

    if (!resultado.rowCount) {
      return res.status(409).json({
        mensaje:
          "Cupón inexistente o límite inferior a sus usos actuales."
      });
    }

    res.json({
      mensaje: "Cupón actualizado correctamente.",
      cupon: resultado.rows[0]
    });
  } catch (error) {
    manejarError(res, error);
  }
});

// ==========================================
// PATCH /api/admin/cupones/:id/estado
// ACTIVAR O DESACTIVAR
// ==========================================

router.patch("/:id/estado", async (req, res) => {
  if (
    !/^[1-9]\d*$/.test(req.params.id) ||
    typeof req.body?.activo !== "boolean"
  ) {
    return res.status(400).json({
      mensaje: "Datos de estado inválidos."
    });
  }

  try {
    const resultado = await db.query(
      `
      UPDATE cupones
      SET activo = $1
      WHERE id = $2
      RETURNING id, codigo, activo
      `,
      [req.body.activo, req.params.id]
    );

    if (!resultado.rowCount) {
      return res.status(404).json({
        mensaje: "Cupón no encontrado."
      });
    }

    res.json({
      mensaje: "Estado actualizado correctamente.",
      cupon: resultado.rows[0]
    });
  } catch (error) {
    manejarError(res, error);
  }
});

export default router;
