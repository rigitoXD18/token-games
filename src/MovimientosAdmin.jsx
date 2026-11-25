
import { useEffect, useState } from "react";
import { History, RefreshCw } from "lucide-react";
import "./Admin.css";
import API from "./apiConfig.js";


const tipos = {
  entrada_inicial: "Entrada inicial",
  reserva_pedido: "Reserva por pedido",
  cancelacion_pedido: "Cancelación de pedido",
  ajuste_manual: "Ajuste manual"
};

export default function MovimientosAdmin() {
  const [movimientos, setMovimientos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  async function cargar() {
    try {
      setCargando(true);
      setError("");

      const respuesta = await fetch(
        `${API}/api/admin/movimientos`,
        { credentials: "include" }
      );

      if (!respuesta.ok) {
        throw new Error("No se pudo consultar el historial");
      }

      const datos = await respuesta.json();
      setMovimientos(datos);

    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  return (
    <section className="admin-seccion">
      <div className="admin-titulo">
        <h2>
          <History
            size={23}
            style={{
              display: "inline",
              verticalAlign: "middle",
              marginRight: 10
            }}
          />
          Historial de inventario
        </h2>

        <button
          type="button"
          className="admin-primario"
          onClick={cargar}
          disabled={cargando}
        >
          <RefreshCw size={17} />
          Actualizar
        </button>
      </div>

      {error && (
        <p className="admin-aviso" role="alert">
          {error}
        </p>
      )}

      {cargando ? (
        <p>Cargando movimientos...</p>
      ) : (
        <div className="admin-tabla-contenedor">
          <table className="admin-tabla">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Producto</th>
                <th>Movimiento</th>
                <th>Cantidad</th>
                <th>Stock anterior</th>
                <th>Stock nuevo</th>
                <th>Referencia</th>
              </tr>
            </thead>

            <tbody>
              {movimientos.map((m) => (
                <tr key={m.id}>
                  <td>
                    {new Date(m.fecha).toLocaleString("es-EC")}
                  </td>

                  <td>
                    <strong>{m.producto_nombre}</strong>
                    <div className="admin-movimiento-codigo">
                      {m.producto_codigo}
                    </div>
                  </td>

                  <td>{tipos[m.tipo] || m.tipo}</td>

                  <td>
                    <strong className={
                      m.cantidad > 0
                        ? "movimiento-entrada"
                        : "movimiento-salida"
                    }>
                      {m.cantidad > 0 ? "+" : ""}
                      {m.cantidad}
                    </strong>
                  </td>

                  <td>{m.stock_anterior}</td>
                  <td>{m.stock_nuevo}</td>

                  <td>
                    {m.pedido_codigo || m.observacion}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {movimientos.length === 0 && (
            <p className="admin-vacio">
              Aún no se han registrado movimientos.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
