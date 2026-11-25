
import { useEffect, useState } from "react";
import {
  Calculator, RefreshCw, Save
} from "lucide-react";
import "./Admin.css";
import API from "./apiConfig.js";
import { confirmar } from "./tienda/avisos.js";

function moneda(valor) {
  return Number(valor).toLocaleString("es-EC", {
    style: "currency",
    currency: "USD"
  });
}

export default function CostosHistoricos() {
  const [pendientes, setPendientes] = useState([]);
  const [costos, setCostos] = useState({});
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(null);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  async function cargar() {
    try {
      setCargando(true);
      setError("");
      setMensaje("");

      const respuesta = await fetch(
        `${API}/api/admin/costos-pendientes`,
        { credentials: "include" }
      );

      const datos = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(
          datos.mensaje || "No se pudieron cargar los costos"
        );
      }

      setPendientes(datos);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  async function guardar(item) {
    const texto = String(costos[item.detalle_id] ?? "").trim();

    if (!/^\d+(\.\d{1,2})?$/.test(texto)) {
      setError("Ingresa un costo válido con máximo dos decimales.");
      return;
    }

    const valor = Number(texto);

    if (!Number.isFinite(valor) || valor > 99999999.99) {
      setError("El costo ingresado no es válido.");
      return;
    }

    const seguro = await confirmar({
      titulo: `¿Registrar ${moneda(valor)} por unidad para ${item.producto_nombre}?`,
      texto: "Una vez registrado, no podrá modificarse desde este formulario.",
      aceptar: "Registrar costo"
    });
    if (!seguro) {
      return;
    }

    try {
      setGuardando(item.detalle_id);
      setError("");
      setMensaje("");

      const respuesta = await fetch(
        `${API}/api/admin/costos-historicos/${item.detalle_id}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            costo_unitario: valor
          })
        }
      );

      const datos = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(
          datos.mensaje || "No se pudo guardar el costo"
        );
      }

      setPendientes((actual) =>
        actual.filter((p) => p.detalle_id !== item.detalle_id)
      );

      setCostos((actual) => {
        const nuevo = { ...actual };
        delete nuevo[item.detalle_id];
        return nuevo;
      });

      setMensaje(
        `Costo histórico registrado para ${item.producto_nombre}.`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(null);
    }
  }

  return (
    <section className="admin-seccion">
      <div className="admin-titulo">
        <h2>
          <Calculator size={22} className="costos-icono" />
          Completar costos históricos
        </h2>

        <button
          type="button"
          className="admin-primario"
          onClick={cargar}
          disabled={cargando || guardando !== null}
        >
          <RefreshCw size={17} />
          Actualizar
        </button>
      </div>

      <p className="costos-descripcion">
        Ingresa el costo real de adquisición por unidad que tenía
        cada producto cuando se realizó la venta. Utiliza tus
        facturas o documentos de compra.
      </p>

      {error && (
        <p className="admin-aviso" role="alert">{error}</p>
      )}

      {mensaje && (
        <p className="costos-exito" role="status">{mensaje}</p>
      )}

      {cargando ? (
        <p>Cargando costos pendientes...</p>
      ) : (
        <div className="admin-tabla-contenedor">
          <table className="admin-tabla">
            <thead>
              <tr>
                <th>Pedido</th>
                <th>Producto</th>
                <th>Cantidad</th>
                <th>Precio de venta</th>
                <th>Costo por unidad</th>
                <th>Acción</th>
              </tr>
            </thead>

            <tbody>
              {pendientes.map((item) => (
                <tr key={item.detalle_id}>
                  <td>{item.pedido_codigo}</td>
                  <td>{item.producto_nombre}</td>
                  <td>{item.cantidad}</td>
                  <td>{moneda(item.precio_unitario)}</td>

                  <td>
                    <input
                      className="costos-input"
                      type="number"
                      min="0"
                      max="99999999.99"
                      step="0.01"
                      placeholder="0.00"
                      value={costos[item.detalle_id] ?? ""}
                      onChange={(e) =>
                        setCostos((actual) => ({
                          ...actual,
                          [item.detalle_id]: e.target.value
                        }))
                      }
                    />
                  </td>

                  <td>
                    <button
                      className="admin-primario"
                      type="button"
                      disabled={guardando !== null}
                      onClick={() => guardar(item)}
                    >
                      <Save size={16} />
                      {guardando === item.detalle_id
                        ? "Guardando..."
                        : "Guardar"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {pendientes.length === 0 && (
            <p className="admin-vacio">
              Todos los productos vendidos tienen su costo
              histórico registrado.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
