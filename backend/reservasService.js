/* global process */
/*
  TOKEN GAMES
  Reservas de pedidos: devolución de stock y caducidad automática.

  - restaurarPedido(): devuelve el stock de cada línea, registra el
    movimiento 'cancelacion_pedido' y libera el uso del cupón. Es la misma
    lógica que tenía la cancelación del panel; ahora la comparten la
    cancelación manual y la caducidad automática.

  - liberarReservasVencidas(): cancela SOLO pedidos web en estado
    'pendiente', con pago 'pendiente', sin ningún comprobante subido,
    sin cambios manuales de pago (auditoria_pagos, migración 003) y con
    más de HORAS_RESERVA horas. Nunca toca ventas manuales, pedidos
    confirmados por el administrador, pagados ni con comprobante.
*/

import { devolverUsoCupon } from "./cuponesService.js";

const horasConfiguradas = Number(process.env.HORAS_RESERVA_PEDIDO || 48);

// Plazo de reserva (horas). Configurable con HORAS_RESERVA_PEDIDO (1–720).
export const HORAS_RESERVA =
  Number.isInteger(horasConfiguradas) && horasConfiguradas >= 1 && horasConfiguradas <= 720
    ? horasConfiguradas
    : 48;

export function venceReserva(creadoEn) {
  return new Date(new Date(creadoEn).getTime() + HORAS_RESERVA * 3600 * 1000);
}

// Debe llamarse dentro de una transacción con el pedido bloqueado (FOR UPDATE).
export async function restaurarPedido(client, { pedidoId, cuponId, observacion }) {
  const detalles = await client.query(
    `
    SELECT producto_id, cantidad
    FROM pedido_detalles
    WHERE pedido_id = $1
    ORDER BY producto_id
    `,
    [pedidoId]
  );

  for (const item of detalles.rows) {
    const actualizado = await client.query(
      `
      UPDATE productos
      SET
        stock = stock + $1,
        actualizado_en = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING stock
      `,
      [item.cantidad, item.producto_id]
    );

    if (!actualizado.rowCount) {
      throw new Error("Producto no encontrado al restaurar stock.");
    }

    const stockNuevo = Number(actualizado.rows[0].stock);
    const stockAnterior = stockNuevo - Number(item.cantidad);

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
      VALUES ($1, 'cancelacion_pedido', $2, $3, $4, $5, $6)
      `,
      [item.producto_id, item.cantidad, stockAnterior, stockNuevo, pedidoId, observacion]
    );
  }

  await devolverUsoCupon(client, cuponId);
}

// Condición SQL de "reserva vencida" (se reutiliza al buscar y al re-verificar).
const CONDICION_VENCIDA = `
  p.estado = 'pendiente'
  AND p.estado_pago = 'pendiente'
  AND p.canal_venta = 'web'
  AND p.creado_en < CURRENT_TIMESTAMP - make_interval(hours => $1::int)
  AND NOT EXISTS (
    SELECT 1 FROM comprobantes_pago c WHERE c.pedido_id = p.id
  )
  AND NOT EXISTS (
    SELECT 1 FROM auditoria_pagos a WHERE a.pedido_id = p.id
  )
`;

let revisionEnCurso = false;

/*
  Libera las reservas vencidas. Cada pedido se cancela en su propia
  transacción y se vuelve a comprobar bajo bloqueo (puede haber cambiado).
  Nunca lanza errores al llamador: si algo falla, lo registra y sigue.
*/
export async function liberarReservasVencidas(db, { limite = 50 } = {}) {
  if (revisionEnCurso) return 0;
  revisionEnCurso = true;

  let liberados = 0;

  try {
    const candidatos = await db.query(
      `
      SELECT p.id
      FROM pedidos p
      WHERE ${CONDICION_VENCIDA}
      ORDER BY p.creado_en
      LIMIT $2
      `,
      [HORAS_RESERVA, limite]
    );

    for (const { id } of candidatos.rows) {
      const client = await db.connect();

      try {
        await client.query("BEGIN");

        const pedido = await client.query(
          `
          SELECT p.id, p.codigo, p.cupon_id
          FROM pedidos p
          WHERE p.id = $2 AND ${CONDICION_VENCIDA}
          FOR UPDATE
          `,
          [HORAS_RESERVA, id]
        );

        if (!pedido.rowCount) {
          await client.query("ROLLBACK");
          continue;
        }

        await restaurarPedido(client, {
          pedidoId: id,
          cuponId: pedido.rows[0].cupon_id,
          observacion: `Reserva vencida (${HORAS_RESERVA} h sin pago)`
        });

        await client.query(
          `
          UPDATE pedidos
          SET
            estado = 'cancelado',
            motivo_cancelacion = 'reserva_vencida',
            actualizado_en = CURRENT_TIMESTAMP
          WHERE id = $1
          `,
          [id]
        );

        await client.query("COMMIT");
        liberados += 1;
        console.log(`Reserva liberada: ${pedido.rows[0].codigo} (${HORAS_RESERVA} h sin pago).`);
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        console.error(`No se pudo liberar la reserva del pedido ${id}:`, error.message);
      } finally {
        client.release();
      }
    }
  } catch (error) {
    console.error("Error revisando reservas vencidas:", error.message);
  } finally {
    revisionEnCurso = false;
  }

  return liberados;
}

/*
  Revisión periódica mientras el servidor está activo (y una al arrancar,
  porque Render puede dormir el servicio cuando no hay visitas).
*/
export function programarRevisionReservas(db, minutos = 10) {
  const revisar = () => liberarReservasVencidas(db);

  setTimeout(revisar, 5000).unref?.();
  const intervalo = setInterval(revisar, minutos * 60 * 1000);
  intervalo.unref?.();

  return intervalo;
}
