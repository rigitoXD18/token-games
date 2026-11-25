

import { Router } from "express";

import { randomUUID } from "node:crypto";

import { rateLimit } from "express-rate-limit";

import { db } from "./db.js";

import {
  HORAS_RESERVA,
  venceReserva,
  restaurarPedido,
  liberarReservasVencidas
} from "./reservasService.js";



import {

  validarCupon,

  registrarUsoCupon

} from "./cuponesService.js";

import {
  validarListaCombos,
  cargarCombosParaVenta,
  construirDemanda,
  bloquearProductos,
  validarStockConjunto,
  subtotalSueltosCentavos,
  subtotalCombosCentavos,
  registrarVentaConCombos,
  aDinero
} from "./combosService.js";



export const pedidosPublicos = Router();

export const pedidosAdmin = Router();



console.log(

  "TOKEN GAMES V10: pedidosRoutes.js cargado"

);



// ============================================

// LIMITADORES DE SOLICITUDES

// ============================================



const limitePedidos = rateLimit({

  windowMs: 60 * 60 * 1000,

  limit: 10,

  standardHeaders: "draft-8",

  legacyHeaders: false,

  message: {

    mensaje: "Límite de solicitudes alcanzado"

  }

});



const limiteCupones = rateLimit({

  windowMs: 15 * 60 * 1000,

  limit: 30,

  standardHeaders: "draft-8",

  legacyHeaders: false,

  message: {

    mensaje:

      "Demasiados intentos. Intenta más tarde."

  }

});



// ============================================

// FUNCIONES AUXILIARES

// ============================================



function idValido(id) {

  return (

    /^[1-9]\d*$/.test(String(id)) &&

    Number.isSafeInteger(Number(id))

  );

}



function crearError(mensaje, status = 400) {

  const error = new Error(mensaje);

  error.status = status;

  return error;

}



// permitirVacio solo se usa cuando el pedido incluye combos.
function validarLista(productos, permitirVacio = false) {

  if (

    !Array.isArray(productos) ||

    productos.length < (permitirVacio ? 0 : 1) ||

    productos.length > 30

  ) {

    throw crearError(

      "El pedido debe tener entre 1 y 30 productos."

    );

  }



  const ids = new Set();



  for (const item of productos) {

    if (

      !item ||

      !idValido(item.id) ||

      !Number.isInteger(item.cantidad) ||

      item.cantidad < 1 ||

      item.cantidad > 100 ||

      ids.has(String(item.id))

    ) {

      throw crearError(

        "Productos o cantidades inválidas."

      );

    }



    ids.add(String(item.id));

  }



  return Array.from(ids);

}



async function obtenerProductos(

  client,

  productos,

  bloquear = false

) {

  const ids = validarLista(productos);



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

    ${bloquear ? "FOR UPDATE" : ""}

    `,

    [ids]

  );



  if (consulta.rows.length !== productos.length) {

    throw crearError(

      "Hay productos que ya no están disponibles.",

      409

    );

  }



  const mapa = new Map(

    consulta.rows.map((p) => [

      String(p.id),

      p

    ])

  );



  let subtotalCentavos = 0;



  for (const item of productos) {

    const producto = mapa.get(String(item.id));



    if (

      !producto ||

      item.cantidad > Number(producto.stock)

    ) {

      throw crearError(

        `Stock insuficiente para ${

          producto?.nombre || "un producto"

        }.`,

        409

      );

    }



    const precio = Number(producto.precio);



    if (

      !Number.isFinite(precio) ||

      precio < 0

    ) {

      throw new Error(

        "Precio inválido en el catálogo."

      );

    }



    subtotalCentavos +=

      Math.round(

        (precio + Number.EPSILON) * 100

      ) * item.cantidad;

  }



  return {

    mapa,

    subtotal: subtotalCentavos / 100

  };

}



async function rollbackSeguro(client) {

  try {

    await client.query("ROLLBACK");

  } catch (error) {

    console.error(

      "Error haciendo ROLLBACK:",

      error.message

    );

  }

}



// ============================================
// CARRITO CON COMBOS
// Los cupones se calculan solo sobre los productos sueltos.
// Los combos ya traen su propio descuento y no lo acumulan.
// ============================================

async function calcularCarritoConCombos(
  client,
  { productos, listaCombos, codigoCupon, bloquear }
) {
  const combos = await cargarCombosParaVenta(client, listaCombos);
  const demanda = construirDemanda(productos, combos);
  const mapa = await bloquearProductos(
    client,
    [...demanda.keys()],
    bloquear
  );

  validarStockConjunto(mapa, demanda);

  const sueltosCentavos = subtotalSueltosCentavos(productos, mapa);
  const combosCentavos = subtotalCombosCentavos(combos, mapa);

  const tieneCupon =
    typeof codigoCupon === "string" &&
    codigoCupon.trim() !== "";

  if (tieneCupon && productos.length === 0) {
    throw crearError(
      "Los cupones aplican solo a productos individuales, no a combos.",
      409
    );
  }

  const promocion = await validarCupon(
    client,
    tieneCupon ? codigoCupon : "",
    aDinero(sueltosCentavos)
  );

  const descuentoCentavos = Math.round(promocion.descuento * 100);
  const subtotalCentavos = sueltosCentavos + combosCentavos;

  return {
    mapa,
    combos,
    promocion,
    subtotal: aDinero(subtotalCentavos),
    subtotalProductos: aDinero(sueltosCentavos),
    subtotalCombos: aDinero(combosCentavos),
    descuento: aDinero(descuentoCentavos),
    total: aDinero(subtotalCentavos - descuentoCentavos)
  };
}



function responderError(res, error, mensajeInterno) {

  console.error(mensajeInterno, error.message);



  const status =

    Number.isInteger(error.status) &&

    error.status >= 400 &&

    error.status < 500

      ? error.status

      : 500;



  return res.status(status).json({

    mensaje:

      status === 500

        ? "Ocurrió un error interno en el servidor."

        : error.message

  });

}



// ============================================

// RUTA PÚBLICA: VALIDAR CUPÓN V10

// ============================================



pedidosPublicos.post(

  "/validar-cupon",

  limiteCupones,

  async (req, res) => {

    const {

      codigoCupon,

      productos,

      combos

    } = req.body || {};



    if (

      typeof codigoCupon !== "string" ||

      codigoCupon.trim().length < 3 ||

      codigoCupon.length > 50

    ) {

      return res.status(400).json({

        valido: false,

        mensaje:

          "Introduce un código promocional válido."

      });

    }



    let client;

    let transaccion = false;



    try {

      // Las reservas vencidas devuelven su stock antes de comprobar el nuestro.
      await liberarReservasVencidas(db);

      const listaCombos = validarListaCombos(combos);

      validarLista(productos, listaCombos.length > 0);



      client = await db.connect();



      await client.query("BEGIN");

      transaccion = true;



      if (listaCombos.length > 0) {

        const carrito = await calcularCarritoConCombos(client, {
          productos,
          listaCombos,
          codigoCupon,
          bloquear: false
        });

        // No se crea pedido ni se consume cupón.
        await client.query("ROLLBACK");
        transaccion = false;

        return res.json({
          valido: true,
          codigo: carrito.promocion.cupon.codigo,
          subtotal: carrito.subtotal,
          subtotalProductos: carrito.subtotalProductos,
          subtotalCombos: carrito.subtotalCombos,
          descuento: carrito.descuento,
          total: carrito.total,
          mensaje:
            "Cupón aplicado a los productos individuales."
        });

      }



      const { subtotal } = await obtenerProductos(

        client,

        productos,

        false

      );



      const promocion = await validarCupon(

        client,

        codigoCupon,

        subtotal

      );



      // No se crea pedido ni se consume cupón.

      await client.query("ROLLBACK");

      transaccion = false;



      return res.json({

        valido: true,

        codigo: promocion.cupon.codigo,

        subtotal: promocion.subtotal,

        descuento: promocion.descuento,

        total: promocion.total,

        mensaje:

          "Cupón aplicado correctamente."

      });



    } catch (error) {

      if (client && transaccion) {

        await rollbackSeguro(client);

      }



      console.error(

        "Error validando cupón:",

        error.message

      );



      const status =

        Number.isInteger(error.status) &&

        error.status >= 400 &&

        error.status < 500

          ? error.status

          : 500;



      return res.status(status).json({

        valido: false,

        mensaje:

          status === 500

            ? "No se pudo comprobar el cupón."

            : error.message

      });



    } finally {

      if (client) client.release();

    }

  }

);



// ============================================

// RUTA PÚBLICA: REGISTRAR PEDIDO

// ============================================



pedidosPublicos.post(

  "/",

  limitePedidos,

  async (req, res) => {

    const {

      nombre,

      telefono,

      observaciones,

      productos,

      codigoCupon,

      combos

    } = req.body || {};



    if (

      typeof nombre !== "string" ||

      nombre.trim().length < 2 ||

      nombre.length > 150 ||

      typeof telefono !== "string" ||

      !/^\+?[0-9\s-]{7,25}$/.test(telefono) ||

      (

        observaciones !== undefined &&

        (

          typeof observaciones !== "string" ||

          observaciones.length > 1000

        )

      ) ||

      (

        codigoCupon !== undefined &&

        codigoCupon !== null &&

        typeof codigoCupon !== "string"

      )

    ) {

      return res.status(400).json({

        mensaje: "Revisa los datos del pedido."

      });

    }



    let client;

    let transaccion = false;



    try {

      // Las reservas vencidas devuelven su stock antes de comprobar el nuestro.
      await liberarReservasVencidas(db);

      const listaCombos = validarListaCombos(combos);

      validarLista(productos, listaCombos.length > 0);



      client = await db.connect();



      await client.query("BEGIN");

      transaccion = true;



      // Pedido con combos: stock conjunto, reparto exacto del precio
      // y cupón solo sobre productos sueltos.
      if (listaCombos.length > 0) {

        const carrito = await calcularCarritoConCombos(client, {
          productos,
          listaCombos,
          codigoCupon,
          bloquear: true
        });

        const codigo =
          "PED-" +
          randomUUID().slice(0, 12).toUpperCase();

        const pedido = await client.query(
          `
          INSERT INTO pedidos (
            codigo,
            cliente_nombre,
            cliente_telefono,
            observaciones,
            subtotal,
            descuento,
            cupon_id,
            total
          )
          VALUES ($1, $2, $3, $4, $5::numeric, $6::numeric, $7::bigint, $8::numeric)
          RETURNING id, codigo
          `,
          [
            codigo,
            nombre.trim(),
            telefono.trim(),
            observaciones || "",
            carrito.subtotal.toFixed(2),
            carrito.descuento.toFixed(2),
            carrito.promocion.cupon?.id ?? null,
            carrito.total.toFixed(2)
          ]
        );

        const combosRegistrados = await registrarVentaConCombos(
          client,
          {
            pedidoId: pedido.rows[0].id,
            codigo,
            productosSueltos: productos,
            combos: carrito.combos,
            mapa: carrito.mapa,
            observacion: `Reserva del pedido ${codigo}`
          }
        );

        await registrarUsoCupon(
          client,
          carrito.promocion.cupon?.id
        );

        await client.query("COMMIT");
        transaccion = false;

        return res.status(201).json({
          mensaje: "Pedido registrado correctamente",
          codigo,
          subtotal: carrito.subtotal,
          subtotalProductos: carrito.subtotalProductos,
          subtotalCombos: carrito.subtotalCombos,
          descuento: carrito.descuento,
          total: carrito.total,
          cupon: carrito.promocion.cupon?.codigo ?? null,
          combos: combosRegistrados,
          reserva_horas: HORAS_RESERVA,
          reserva_vence_en: venceReserva(Date.now()),
          estado: "pendiente"
        });

      }



      // Bloqueamos productos durante la compra.

      const { mapa, subtotal } =

        await obtenerProductos(

          client,

          productos,

          true

        );



      // Revalidación definitiva del cupón.

      const promocion = await validarCupon(

        client,

        codigoCupon || "",

        subtotal

      );



      const codigo =

        "PED-" +

        randomUUID()

          .slice(0, 12)

          .toUpperCase();



      const pedido = await client.query(

        `

        INSERT INTO pedidos (

          codigo,

          cliente_nombre,

          cliente_telefono,

          observaciones,

          subtotal,

          descuento,

          cupon_id,

          total

        )

        VALUES (

          $1,

          $2,

          $3,

          $4,

          $5::numeric,

          $6::numeric,

          $7::bigint,

          $8::numeric

        )

        RETURNING id, codigo

        `,

        [

          codigo,

          nombre.trim(),

          telefono.trim(),

          observaciones || "",

          promocion.subtotal,

          promocion.descuento,

          promocion.cupon?.id ?? null,

          promocion.total

        ]

      );



      const pedidoId = pedido.rows[0].id;



      // Registrar los detalles y reservar stock.

      for (const item of productos) {

        const producto = mapa.get(

          String(item.id)

        );



        const stockAnterior =

          Number(producto.stock);



        const stockNuevo =

          stockAnterior - item.cantidad;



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

            producto.id,

            producto.nombre,

            item.cantidad,

            producto.precio,

            producto.costo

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

            producto.id,

            -item.cantidad,

            stockAnterior,

            stockNuevo,

            pedidoId,

            `Reserva del pedido ${codigo}`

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

          [

            item.cantidad,

            producto.id

          ]

        );

      }



      // Consumir cupón dentro de la transacción.

      await registrarUsoCupon(

        client,

        promocion.cupon?.id

      );



      await client.query("COMMIT");

      transaccion = false;



      return res.status(201).json({

        mensaje:

          "Pedido registrado correctamente",

        codigo,

        subtotal: promocion.subtotal,

        descuento: promocion.descuento,

        total: promocion.total,

        cupon: promocion.cupon?.codigo ?? null,

        reserva_horas: HORAS_RESERVA,
          reserva_vence_en: venceReserva(Date.now()),
          estado: "pendiente"

      });



    } catch (error) {

      if (client && transaccion) {

        await rollbackSeguro(client);

      }



      return responderError(

        res,

        error,

        "Error registrando pedido:"

      );



    } finally {

      if (client) client.release();

    }

  }

);



// ============================================

// ADMIN: LISTAR PEDIDOS

// ============================================



pedidosAdmin.get("/", async (req, res) => {

  try {

    const resultado = await db.query(

      `

      SELECT

        p.id,

        p.codigo,

        p.cliente_nombre,

        p.cliente_telefono,

        p.estado,

        p.estado_pago,

        p.total::float8 AS total,

        p.subtotal::float8 AS subtotal,

        p.descuento::float8 AS descuento,

        p.cupon_id,

        c.codigo AS codigo_cupon,

        p.observaciones,

        p.motivo_cancelacion,

        p.creado_en

      FROM pedidos p

      LEFT JOIN cupones c

        ON c.id = p.cupon_id

      ORDER BY

        p.creado_en DESC,

        p.id DESC

      `

    );



    return res.json(resultado.rows);



  } catch (error) {

    console.error(

      "Error listando pedidos:",

      error

    );



    return res.status(500).json({

      mensaje:

        "No se pudieron cargar los pedidos."

    });

  }

});



// ============================================

// ADMIN: CAMBIAR ESTADO

// ============================================



pedidosAdmin.patch(

  "/:id/estado",

  async (req, res) => {

    const { estado } = req.body || {};



    if (

      !idValido(req.params.id) ||

      ![

        "confirmado",

        "enviado",

        "entregado",

        "cancelado"

      ].includes(estado)

    ) {

      return res.status(400).json({

        mensaje: "Datos de estado inválidos."

      });

    }



    let client;

    let transaccion = false;



    try {

      client = await db.connect();



      await client.query("BEGIN");

      transaccion = true;



      const consulta = await client.query(

        `

        SELECT id, estado, estado_pago, cupon_id

        FROM pedidos

        WHERE id = $1

        FOR UPDATE

        `,

        [req.params.id]

      );



      if (!consulta.rowCount) {

        await client.query("ROLLBACK");

        transaccion = false;



        return res.status(404).json({

          mensaje: "Pedido no encontrado."

        });

      }



      const pedido = consulta.rows[0];

      // V20: no restaurar inventario de un pedido ya cobrado
      // sin gestionar antes la devolución del dinero.
      if (estado === "cancelado" && pedido.estado_pago === "pagado") {
        await client.query("ROLLBACK");
        transaccion = false;
        return res.status(409).json({
          mensaje: "El pedido ya está pagado. Gestiona el reembolso antes de cancelarlo."
        });
      }




      const permitido = {

        pendiente: [

          "confirmado",

          "cancelado"

        ],

        confirmado: [

          "enviado",

          "cancelado"

        ],

        enviado: ["entregado"],

        entregado: [],

        cancelado: []

      };



      if (

        !permitido[pedido.estado]?.includes(estado)

      ) {

        await client.query("ROLLBACK");

        transaccion = false;



        return res.status(409).json({

          mensaje:

            "Cambio de estado no permitido."

        });

      }



      if (estado === "cancelado") {
        // Misma lógica de siempre, ahora compartida con la caducidad
        // automática de reservas (reservasService.js).
        await restaurarPedido(client, {
          pedidoId: req.params.id,
          cuponId: pedido.cupon_id,
          observacion: "Devolución por cancelación"
        });
      }



      await client.query(

        `

        UPDATE pedidos

        SET

          estado = $1::varchar,

          motivo_cancelacion = CASE
            WHEN $1::varchar = 'cancelado' THEN 'administrador'
            ELSE motivo_cancelacion
          END,

          actualizado_en = CURRENT_TIMESTAMP

        WHERE id = $2

        `,

        [estado, req.params.id]

      );



      await client.query("COMMIT");

      transaccion = false;



      return res.json({

        mensaje: "Estado actualizado.",

        estado

      });



    } catch (error) {

      if (client && transaccion) {

        await rollbackSeguro(client);

      }



      console.error(

        "Error cambiando estado:",

        error

      );



      return res.status(500).json({

        mensaje:

          "No se pudo actualizar el pedido."

      });



    } finally {

      if (client) client.release();

    }

  }

);



// ============================================

// ADMIN: DETALLE DEL PEDIDO

// ============================================



pedidosAdmin.get(

  "/:id",

  async (req, res) => {

    if (!idValido(req.params.id)) {

      return res.status(400).json({

        mensaje: "ID de pedido inválido."

      });

    }



    try {

      const pedido = await db.query(

        `

        SELECT

          p.id,

          p.codigo,

          p.cliente_nombre,

          p.cliente_telefono,

          p.estado,

          p.estado_pago,

          p.subtotal::float8 AS subtotal,

          p.descuento::float8 AS descuento,

          p.total::float8 AS total,

          p.cupon_id,

          c.codigo AS codigo_cupon,

          p.observaciones,

          p.motivo_cancelacion,

          p.creado_en

        FROM pedidos p

        LEFT JOIN cupones c

          ON c.id = p.cupon_id

        WHERE p.id = $1

        `,

        [req.params.id]

      );



      if (!pedido.rows.length) {

        return res.status(404).json({

          mensaje: "Pedido no encontrado."

        });

      }



      const detalles = await db.query(

        `

        SELECT

          producto_id,

          producto_nombre,

          cantidad,

          precio_unitario::float8 AS precio_unitario,

          subtotal::float8 AS subtotal,

          pedido_combo_id

        FROM pedido_detalles

        WHERE pedido_id = $1

        ORDER BY id

        `,

        [req.params.id]

      );



      const combos = await db.query(
        `
        SELECT
          id,
          combo_id,
          combo_nombre,
          cantidad,
          precio_unitario::float8 AS precio_unitario,
          precio_normal_unitario::float8 AS precio_normal_unitario,
          subtotal::float8 AS subtotal,
          ahorro::float8 AS ahorro
        FROM pedido_combos
        WHERE pedido_id = $1
        ORDER BY id
        `,
        [req.params.id]
      );

      // Historial de cambios manuales de pago (migración 003).
      const auditoriaPagos = await db.query(
        `
        SELECT
          id,
          administrador_usuario,
          estado_anterior,
          estado_nuevo,
          metodo,
          referencia,
          motivo,
          creado_en
        FROM auditoria_pagos
        WHERE pedido_id = $1
        ORDER BY creado_en DESC, id DESC
        `,
        [req.params.id]
      );

      return res.json({

        ...pedido.rows[0],

        productos: detalles.rows,

        combos: combos.rows,

        auditoria_pagos: auditoriaPagos.rows

      });



    } catch (error) {

      console.error(

        "Error consultando pedido:",

        error

      );



      return res.status(500).json({

        mensaje:

          "No se pudo consultar el pedido."

      });

    }

  }

);
// ============================================
// RUTA PÚBLICA: SEGUIMIENTO PRIVADO DE PEDIDOS
// POST /api/pedidos/seguimiento  { codigo, telefono4 }
//
// - Se consulta con el código del pedido y los últimos 4 dígitos del
//   teléfono. Por POST: no quedan en URLs ni registros de acceso.
// - Cualquier dato incorrecto recibe la MISMA respuesta (no revela qué
//   códigos existen).
// - Nunca devuelve nombre, teléfono, costos ni datos administrativos.
// ============================================

const limiteSeguimiento = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 12,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    mensaje: "Demasiadas consultas. Espera unos minutos e inténtalo de nuevo."
  }
});

const NO_ENCONTRADO = {
  mensaje: "No encontramos un pedido con esos datos. Revisa el código y los últimos 4 dígitos de tu teléfono."
};

pedidosPublicos.post("/seguimiento", limiteSeguimiento, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  const codigo = String(req.body?.codigo ?? "").trim().toUpperCase();
  const telefono4 = String(req.body?.telefono4 ?? "").trim();

  if (!/^PED-[A-Z0-9-]{4,30}$/.test(codigo) || !/^\d{4}$/.test(telefono4)) {
    return res.status(400).json({
      mensaje: "Escribe el código de tu pedido (PED-…) y los últimos 4 dígitos de tu teléfono."
    });
  }

  try {
    // Mantener el estado al día antes de responder.
    await liberarReservasVencidas(db);

    const consulta = await db.query(
      `
      SELECT
        p.id,
        p.codigo,
        p.cliente_telefono,
        p.estado,
        p.estado_pago,
        p.motivo_cancelacion,
        p.canal_venta,
        p.creado_en,
        p.actualizado_en,
        p.pagado_en,
        p.subtotal::float8 AS subtotal,
        p.descuento::float8 AS descuento,
        p.total::float8 AS total,
        (
          SELECT c.estado
          FROM comprobantes_pago c
          WHERE c.pedido_id = p.id
          ORDER BY c.creado_en DESC, c.id DESC
          LIMIT 1
        ) AS comprobante_estado
      FROM pedidos p
      WHERE p.codigo = $1
      `,
      [codigo]
    );

    const pedido = consulta.rows[0];
    const digitos = String(pedido?.cliente_telefono || "").replace(/\D/g, "");

    if (!pedido || digitos.length < 4 || digitos.slice(-4) !== telefono4) {
      return res.status(404).json(NO_ENCONTRADO);
    }

    const [detalles, combos] = await Promise.all([
      db.query(
        `
        SELECT producto_nombre AS nombre, SUM(cantidad)::int AS cantidad
        FROM pedido_detalles
        WHERE pedido_id = $1 AND pedido_combo_id IS NULL
        GROUP BY producto_nombre
        ORDER BY producto_nombre
        `,
        [pedido.id]
      ),
      db.query(
        `
        SELECT combo_nombre AS nombre, cantidad
        FROM pedido_combos
        WHERE pedido_id = $1
        ORDER BY id
        `,
        [pedido.id]
      )
    ]);

    const reservaActiva =
      pedido.estado === "pendiente" &&
      pedido.estado_pago === "pendiente" &&
      pedido.canal_venta === "web" &&
      !pedido.comprobante_estado;

    return res.json({
      codigo: pedido.codigo,
      estado: pedido.estado,
      estado_pago: pedido.estado_pago,
      motivo_cancelacion: pedido.motivo_cancelacion,
      creado_en: pedido.creado_en,
      actualizado_en: pedido.actualizado_en,
      pagado_en: pedido.pagado_en,
      subtotal: pedido.subtotal,
      descuento: pedido.descuento,
      total: pedido.total,
      comprobante_estado: pedido.comprobante_estado,
      reserva_vence_en: reservaActiva ? venceReserva(pedido.creado_en) : null,
      reserva_horas: HORAS_RESERVA,
      productos: detalles.rows,
      combos: combos.rows
    });
  } catch (error) {
    console.error("Error consultando seguimiento:", error.message);
    return res.status(500).json({
      mensaje: "No se pudo consultar el pedido. Inténtalo más tarde."
    });
  }
});
