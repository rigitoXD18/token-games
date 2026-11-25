import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, CheckCircle2, Clock3, AlertCircle } from "lucide-react";
import "./HistorialCobros.css";
import API from "./apiConfig.js";

const METODOS = {
  efectivo: "Efectivo", transferencia: "Transferencia",
  deposito: "Depósito", tarjeta: "Tarjeta", otro: "Otro",
  no_especificado: "No especificado"
};
const CANALES = {
  web: "Tienda web", presencial: "Presencial",
  whatsapp: "WhatsApp", telefono: "Teléfono",
  redes_sociales: "Redes sociales"
};

function dinero(valor) {
  return new Intl.NumberFormat("es-EC", {
    style: "currency", currency: "USD"
  }).format(Number(valor) || 0);
}
function fechaLocal(valor) {
  if (!valor) return "Sin registrar";
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return "Fecha inválida";
  return fecha.toLocaleString("es-EC", {
    timeZone: "America/Guayaquil", dateStyle: "short", timeStyle: "short"
  });
}

export default function HistorialCobros() {
  const [registros, setRegistros] = useState([]);
  const [resumen, setResumen] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [filtro, setFiltro] = useState("todos");

  const cargar = useCallback(async (signal) => {
    setCargando(true);
    setError("");
    try {
      const respuesta = await fetch(`${API}/api/admin/cobros/historial`, {
        credentials: "include", cache: "no-store", signal
      });
      if (respuesta.status === 401) {
        window.dispatchEvent(new Event("token:sesion-expirada"));
        return;
      }
      const datos = await respuesta.json();
      if (!respuesta.ok) throw new Error(datos.mensaje || "No se pudo cargar el historial.");
      if (!signal?.aborted) {
        setRegistros(Array.isArray(datos.registros) ? datos.registros : []);
        setResumen(datos.resumen || null);
      }
    } catch (err) {
      if (err.name !== "AbortError" && !signal?.aborted) setError(err.message);
    } finally {
      if (!signal?.aborted) setCargando(false);
    }
  }, []);

  useEffect(() => {
    const controlador = new AbortController();
    cargar(controlador.signal);
    return () => controlador.abort();
  }, [cargar]);

  const visibles = useMemo(() => registros.filter((r) => {
    if (filtro === "todos") return true;
    if (filtro === "pagados") return r.estado_pago === "pagado" && r.estado_pedido !== "cancelado";
    if (filtro === "pendientes") return r.estado_pago === "pendiente" && r.estado_pedido !== "cancelado";
    return r.origen === filtro;
  }), [registros, filtro]);

  return (
    <section className="hc20-panel">
      <header className="hc20-header">
        <div>
          <h3>Registro de cobros</h3>
          <p>Ventas web y manuales, una fila por pedido.</p>
        </div>
        <button className="hc20-btn" type="button" onClick={() => cargar()} disabled={cargando}>
          <RefreshCw size={17} /> Actualizar
        </button>
      </header>
      {error && <div className="hc20-error" role="alert"><AlertCircle size={16} /> {error}</div>}
      <div className="hc20-resumen">
        <div className="hc20-card">
          <small>Pedidos cobrados</small>
          <strong>{dinero(resumen?.importe_cobrado)}</strong>
          <span>{resumen?.ventas_cobradas ?? 0} pedidos pagados</span>
        </div>
        <div className="hc20-card">
          <small>Saldo pendiente</small>
          <strong>{dinero(resumen?.importe_pendiente)}</strong>
          <span>{resumen?.ventas_pendientes ?? 0} pedidos por cobrar</span>
        </div>
      </div>
      <div className="hc20-filtros">
        {[
          ["todos", "Todos"], ["pagados", "Pagados"],
          ["pendientes", "Pendientes"], ["manual", "Ventas manuales"],
          ["web", "Ventas web"]
        ].map(([id, nombre]) => (
          <button key={id} type="button" className={filtro === id ? "activo" : ""}
            onClick={() => setFiltro(id)}>{nombre}</button>
        ))}
      </div>
      {cargando ? <div className="hc20-vacio">Cargando historial...</div> : (
        <div className="hc20-tabla-contenedor">
          <table className="hc20-tabla">
            <thead><tr>
              <th>Pedido</th><th>Cliente</th><th>Canal</th><th>Método</th>
              <th>Total</th><th>Pago</th><th>Fecha del cobro</th>
            </tr></thead>
            <tbody>
              {visibles.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.codigo}</strong></td>
                  <td>{r.cliente_nombre}</td>
                  <td>{CANALES[r.canal_venta] || r.canal_venta || "Tienda web"}</td>
                  <td>{METODOS[r.metodo_pago] || r.metodo_pago || "No especificado"}</td>
                  <td>{dinero(r.total)}</td>
                  <td>
                    {r.estado_pedido === "cancelado"
                      ? <span className="hc20-cancelado">Cancelado</span>
                      : r.estado_pago === "pagado"
                        ? <span className="hc20-pagado"><CheckCircle2 size={14} /> Pagado</span>
                        : <span className="hc20-pendiente"><Clock3 size={14} /> Pendiente</span>}
                  </td>
                  <td>{fechaLocal(r.fecha_cobro)}</td>
                </tr>
              ))}
              {visibles.length === 0 && <tr><td colSpan={7} className="hc20-vacio">No hay registros para este filtro.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <p className="hc20-nota">Se muestran los 500 pedidos más recientes. Los importes son del estado actual de pedidos, no un libro contable de movimientos de caja.</p>
    </section>
  );
}