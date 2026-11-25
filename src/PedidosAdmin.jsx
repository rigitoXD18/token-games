
import { useCallback, useEffect, useState } from "react";
import { Eye, RefreshCw } from "lucide-react";
import DetallePedido from "./DetallePedido.jsx";
import DialogoPago from "./DialogoPago.jsx";
import { avisar, confirmar } from "./tienda/avisos.js";
import "./Admin.css";
import API from "./apiConfig.js";

const transiciones = {
  pendiente: ["confirmado", "cancelado"],
  confirmado: ["enviado", "cancelado"],
  enviado: ["entregado"],
  entregado: [],
  cancelado: []
};

export default function PedidosAdmin() {
  // =====================================
  // ESTADOS DEL COMPONENTE
  // =====================================

  const [pedidos, setPedidos] = useState([]);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);

  const [detalle, setDetalle] = useState(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [errorDetalle, setErrorDetalle] = useState("");
  const [detalleAbierto, setDetalleAbierto] = useState(false);

  const [procesando, setProcesando] = useState(false);

  // Diálogo de pago manual: { pedido, nuevoEstado } o null.
  const [dialogoPago, setDialogoPago] = useState(null);
  const cerrarDialogoPago = useCallback(() => setDialogoPago(null), []);

  // =====================================
  // CONSULTAR PEDIDOS
  // =====================================

  async function cargar() {
    try {
      setCargando(true);
      setError("");

      const respuesta = await fetch(
        `${API}/api/admin/pedidos`,
        {
          credentials: "include"
        }
      );

      const datos = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(
          datos.mensaje || "No se pudieron consultar los pedidos."
        );
      }

      setPedidos(Array.isArray(datos) ? datos : []);

    } catch (err) {
      console.error("Error al cargar pedidos:", err);
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  // =====================================
  // CONSULTAR DETALLE DEL PEDIDO
  // =====================================

  // conservar = true: refresca sin vaciar la ventana (no se pierden los avisos).
  async function verDetalle(id, { conservar = false } = {}) {
    setDetalleAbierto(true);
    if (!conservar) setDetalle(null);
    setErrorDetalle("");
    setCargandoDetalle(true);

    try {
      const respuesta = await fetch(
        `${API}/api/admin/pedidos/${id}`,
        {
          credentials: "include"
        }
      );

      const datos = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(
          datos.mensaje || "No se pudo consultar el detalle."
        );
      }

      setDetalle(datos);

    } catch (err) {
      console.error("Error al consultar detalle:", err);
      setErrorDetalle(err.message);
    } finally {
      setCargandoDetalle(false);
    }
  }

  // =====================================
  // CERRAR DETALLE
  // =====================================

  function cerrarDetalle() {
    setDetalleAbierto(false);
    setDetalle(null);
    setErrorDetalle("");
    setCargandoDetalle(false);
  }

  // =====================================
  // CAMBIAR ESTADO DEL PEDIDO
  // =====================================

  async function cambiarEstado(pedido, nuevoEstado) {
    if (procesando) return;

    const cancelar = nuevoEstado === "cancelado";
    const seguro = await confirmar({
      titulo: `¿Cambiar ${pedido.codigo} a «${nuevoEstado}»?`,
      texto: cancelar
        ? "Se devolverá el stock de sus productos y, si usó un cupón, se liberará su uso. No se puede deshacer."
        : "El cliente verá el nuevo estado en el seguimiento de su pedido.",
      aceptar: cancelar ? "Cancelar pedido" : "Cambiar estado",
      cancelar: "Volver",
      peligro: cancelar
    });

    if (!seguro) return;

    try {
      setProcesando(true);
      setError("");

      const respuesta = await fetch(
        `${API}/api/admin/pedidos/${pedido.id}/estado`,
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            estado: nuevoEstado
          })
        }
      );

      const datos = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(
          datos.mensaje || "No se pudo actualizar el estado."
        );
      }

      await cargar();

      if (
        detalleAbierto &&
        String(detalle?.id) === String(pedido.id)
      ) {
        await verDetalle(pedido.id);
      }

    } catch (err) {
      console.error("Error al cambiar estado:", err);
      setError(err.message);
    } finally {
      setProcesando(false);
    }
  }

  // =====================================
  // CAMBIAR ESTADO DEL PAGO
  // =====================================

  function cambiarPago(pedido, nuevoEstadoPago) {
    if (procesando) return;
    setDialogoPago({ pedido, nuevoEstado: nuevoEstadoPago });
  }

  // Envía el cambio de pago con método/motivo. Los errores se muestran
  // dentro del diálogo (se relanzan).
  async function enviarPago(pedido, cuerpo) {
    setProcesando(true);
    setError("");

    try {

      const respuesta = await fetch(
        `${API}/api/admin/pedidos/${pedido.id}/pago`,
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(cuerpo)
        }
      );

      const datos = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(
          datos.mensaje || "No se pudo actualizar el pago."
        );
      }

      setDialogoPago(null);
      avisar({ tipo: "exito", titulo: datos.mensaje || "Pago actualizado." });

      await cargar();

      if (
        detalleAbierto &&
        String(detalle?.id) === String(pedido.id)
      ) {
        await verDetalle(pedido.id, { conservar: true });
      }

    } finally {
      setProcesando(false);
    }
  }

  // =====================================
  // CONTACTAR POR WHATSAPP
  // =====================================

  function contactarWhatsApp(pedido) {
    const telefono = String(
      pedido.cliente_telefono || ""
    ).replace(/\D/g, "");

    let numero = "";

    if (/^09\d{8}$/.test(telefono)) {
      numero = "593" + telefono.slice(1);

    } else if (/^5939\d{8}$/.test(telefono)) {
      numero = telefono;

    } else {
      avisar({
        tipo: "error",
        titulo: "Teléfono no válido",
        texto: "El teléfono del comprador no tiene un formato ecuatoriano válido."
      });
      return;
    }

    const mensaje =
      `Hola, te escribimos de TOKEN GAMES.\n\n` +
      `Nos comunicamos por tu pedido ${pedido.codigo}.\n` +
      `Queremos coordinar los detalles de tu compra.\n\n` +
      `Gracias por confiar en nosotros.`;

    const enlace =
      `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;

    window.open(
      enlace,
      "_blank",
      "noopener,noreferrer"
    );
  }

  // =====================================
  // PANTALLA DE PEDIDOS
  // =====================================

  return (
    <>
      <section className="admin-seccion">

        <div className="admin-titulo">
          <h2>Pedidos registrados</h2>

          <button
            type="button"
            className="admin-primario"
            onClick={cargar}
            disabled={cargando || procesando}
          >
            <RefreshCw size={18} />
            {cargando ? "Cargando..." : "Actualizar"}
          </button>
        </div>

        {/* ERRORES */}
        {error && (
          <p className="admin-aviso" role="alert">
            {error}
          </p>
        )}

        {/* TABLA */}
        {cargando ? (
          <p>Cargando pedidos...</p>
        ) : (
          <div className="admin-tabla-contenedor">
            <table className="admin-tabla">

              <thead>
                <tr>
                  <th>Pedido</th>
                  <th>Detalles</th>
                  <th>Cliente</th>
                  <th>Teléfono</th>
                  <th>Fecha</th>
                  <th>Total</th>
                  <th>Estado</th>
                  <th>Pago</th>
                  <th>Actualizar</th>
                </tr>
              </thead>

              <tbody>
                {pedidos.map((pedido) => (
                  <tr key={pedido.id}>

                    {/* CÓDIGO DEL PEDIDO */}
                    <td>{pedido.codigo}</td>

                    {/* VER DETALLES */}
                    <td>
                      <button
                        type="button"
                        className="admin-ver-detalle"
                        onClick={() => verDetalle(pedido.id)}
                      >
                        <Eye size={17} />
                        Ver detalles
                      </button>
                    </td>

                    {/* CLIENTE */}
                    <td>{pedido.cliente_nombre}</td>

                    {/* TELÉFONO */}
                    <td>{pedido.cliente_telefono}</td>

                    {/* FECHA */}
                    <td>
                      {new Date(
                        pedido.creado_en
                      ).toLocaleString("es-EC")}
                    </td>

                    {/* TOTAL */}
                    <td>
                      ${Number(pedido.total).toFixed(2)}
                    </td>

                    {/* ESTADO DEL PEDIDO */}
                    <td>
                      <span
                        className={
                          `pedido-estado estado-${pedido.estado}`
                        }
                      >
                        {pedido.estado}
                      </span>
                      {pedido.motivo_cancelacion === "reserva_vencida" && (
                        <small
                          className="pedido-motivo"
                          title="Cancelado automáticamente: 48 h sin pago ni comprobante. El stock se devolvió."
                          style={{ display: "block", marginTop: 4, fontSize: 11, opacity: 0.75 }}
                        >
                          Reserva vencida
                        </small>
                      )}
                    </td>

                    {/* ESTADO DEL PAGO */}
                    <td>
                      <div className="admin-pago-columna">

                        <span
                          className={
                            pedido.estado_pago === "pagado"
                              ? "pago-pagado"
                              : "pago-pendiente"
                          }
                        >
                          {pedido.estado_pago || "pendiente"}
                        </span>

                        {pedido.estado !== "cancelado" && (
                          <button
                            type="button"
                            className="admin-estado-boton"
                            disabled={procesando}
                            onClick={() =>
                              cambiarPago(
                                pedido,
                                pedido.estado_pago === "pagado"
                                  ? "pendiente"
                                  : "pagado"
                              )
                            }
                          >
                            {pedido.estado_pago === "pagado"
                              ? "Revertir marca"
                              : "Marcar pagado"}
                          </button>
                        )}
                      </div>
                    </td>

                    {/* CAMBIAR ESTADO */}
                    <td>
                      <div className="admin-acciones-pedido">
                        {transiciones[pedido.estado]?.map(
                          (estado) => (
                            <button
                              type="button"
                              key={estado}
                              className="admin-estado-boton"
                              disabled={procesando}
                              onClick={() =>
                                cambiarEstado(pedido, estado)
                              }
                            >
                              {estado}
                            </button>
                          )
                        )}
                      </div>
                    </td>

                  </tr>
                ))}
              </tbody>

            </table>

            {pedidos.length === 0 && (
              <p className="admin-vacio">
                Todavía no hay pedidos registrados.
              </p>
            )}

          </div>
        )}

      </section>

      {/* PAGO MANUAL */}
      {dialogoPago && (
        <DialogoPago
          pedido={dialogoPago.pedido}
          nuevoEstado={dialogoPago.nuevoEstado}
          onCancelar={cerrarDialogoPago}
          onConfirmar={(cuerpo) => enviarPago(dialogoPago.pedido, cuerpo)}
        />
      )}

      {/* VENTANA DE DETALLES */}
      {detalleAbierto && (
        <DetallePedido
          detalle={detalle}
          cargando={cargandoDetalle}
          error={errorDetalle}
          cerrar={cerrarDetalle}
          contactar={contactarWhatsApp}
          alVerificarPago={async () => {
            await cargar();
            if (detalle?.id) await verDetalle(detalle.id, { conservar: true });
          }}
        />
      )}
    </>
  );
}
