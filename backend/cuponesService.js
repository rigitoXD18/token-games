
/*
  TOKEN GAMES
  V10 - Servicio de cupones
  Compatible con ES Modules y PostgreSQL.
*/

function errorCupon(mensaje, status = 400) {
  const error = new Error(mensaje);
  error.status = status;
  return error;
}

function centavos(valor) {
  const numero = Number(valor);

  if (!Number.isFinite(numero) || numero < 0) {
    throw errorCupon("Importe monetario inválido.");
  }

  return Math.round((numero + Number.EPSILON) * 100);
}

function dinero(centavosValor) {
  return Number((centavosValor / 100).toFixed(2));
}

export function normalizarCodigo(codigo) {
  if (codigo === undefined || codigo === null || codigo === "") {
    return "";
  }

  if (typeof codigo !== "string") {
    throw errorCupon("El código del cupón debe ser texto.");
  }

  return codigo.trim().toUpperCase();
}

export async function validarCupon(client, codigo, subtotal) {
  const subtotalCentavos = centavos(subtotal);
  const codigoLimpio = normalizarCodigo(codigo);

  if (!codigoLimpio) {
    return {
      cupon: null,
      subtotal: dinero(subtotalCentavos),
      descuento: 0,
      total: dinero(subtotalCentavos)
    };
  }

  if (!/^[A-Z0-9_-]{3,50}$/.test(codigoLimpio)) {
    throw errorCupon("El código promocional no es válido.");
  }

  // Bloqueo para evitar que dos pedidos utilicen
  // simultáneamente el último uso de un cupón.
  const consulta = await client.query(
    `
    SELECT
      id,
      codigo,
      tipo,
      valor,
      compra_minima,
      descuento_maximo,
      fecha_inicio,
      fecha_fin,
      limite_usos,
      usos_actuales,
      activo
    FROM cupones
    WHERE UPPER(codigo) = $1
    FOR UPDATE
    `,
    [codigoLimpio]
  );

  if (!consulta.rowCount) {
    throw errorCupon("El cupón no existe.");
  }

  const cupon = consulta.rows[0];

  if (!cupon.activo) {
    throw errorCupon("El cupón no está activo.");
  }

  const ahora = Date.now();

  if (
    cupon.fecha_inicio &&
    ahora < new Date(cupon.fecha_inicio).getTime()
  ) {
    throw errorCupon("El cupón todavía no está vigente.");
  }

  if (
    cupon.fecha_fin &&
    ahora >= new Date(cupon.fecha_fin).getTime()
  ) {
    throw errorCupon("El cupón ha vencido.");
  }

  if (
    cupon.limite_usos !== null &&
    Number(cupon.usos_actuales) >= Number(cupon.limite_usos)
  ) {
    throw errorCupon(
      "El cupón alcanzó su límite de usos.",
      409
    );
  }

  const minimoCentavos = centavos(cupon.compra_minima);

  if (subtotalCentavos < minimoCentavos) {
    throw errorCupon(
      `La compra mínima de este cupón es $${dinero(minimoCentavos).toFixed(2)}.`
    );
  }

  let descuentoCentavos = 0;

  if (cupon.tipo === "porcentaje") {
    const porcentaje = Number(cupon.valor);

    if (
      !Number.isFinite(porcentaje) ||
      porcentaje <= 0 ||
      porcentaje > 100
    ) {
      throw errorCupon("Porcentaje de descuento inválido.");
    }

    descuentoCentavos = Math.round(
      (subtotalCentavos * porcentaje) / 100
    );

    if (cupon.descuento_maximo !== null) {
      descuentoCentavos = Math.min(
        descuentoCentavos,
        centavos(cupon.descuento_maximo)
      );
    }
  } else if (cupon.tipo === "fijo") {
    descuentoCentavos = centavos(cupon.valor);
  } else {
    throw errorCupon("Tipo de descuento inválido.");
  }

  descuentoCentavos = Math.max(
    0,
    Math.min(descuentoCentavos, subtotalCentavos)
  );

  return {
    cupon,
    subtotal: dinero(subtotalCentavos),
    descuento: dinero(descuentoCentavos),
    total: dinero(subtotalCentavos - descuentoCentavos)
  };
}

export async function registrarUsoCupon(client, cuponId) {
  if (!cuponId) return;

  const resultado = await client.query(
    `
    UPDATE cupones
    SET usos_actuales = usos_actuales + 1
    WHERE id = $1
      AND activo = TRUE
      AND (
        limite_usos IS NULL
        OR usos_actuales < limite_usos
      )
    RETURNING id
    `,
    [cuponId]
  );

  if (resultado.rowCount !== 1) {
    throw errorCupon(
      "El cupón ya no está disponible.",
      409
    );
  }
}

export async function devolverUsoCupon(client, cuponId) {
  if (!cuponId) return;

  await client.query(
    `
    UPDATE cupones
    SET usos_actuales = GREATEST(usos_actuales - 1, 0)
    WHERE id = $1
    `,
    [cuponId]
  );
}
