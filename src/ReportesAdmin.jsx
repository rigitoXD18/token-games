import { useEffect, useState } from "react";
import { Wallet, Clock, TrendingUp, Package, RefreshCw } from "lucide-react";
import "./Admin.css";
import API from "./apiConfig.js";


const dinero = (valor) =>
  valor == null
    ? "Sin datos"
    : Number(valor).toLocaleString("es-EC", {
        style: "currency",
        currency: "USD"
      });

export default function ReportesAdmin() {
  const [resumen, setResumen] = useState(null);
  const [mensual, setMensual] = useState([]);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);

  async function cargar() {
    setCargando(true);
    setError("");
    try {
      const opciones = { credentials: "include", cache: "no-store" };
      const [r1, r2] = await Promise.all([
        fetch(`${API}/api/admin/reportes/resumen`, opciones),
        fetch(`${API}/api/admin/reportes/mensual`, opciones)
      ]);
      if (r1.status === 401 || r2.status === 401) {
        window.dispatchEvent(new Event("token:sesion-expirada"));
        throw new Error("La sesión administrativa no está disponible.");
      }
      if (!r1.ok || !r2.ok) {
        throw new Error("No se pudieron cargar los reportes");
      }
      const [datosResumen, datosMensual] = await Promise.all([r1.json(), r2.json()]);
      if (!Array.isArray(datosMensual)) throw new Error("Formato mensual inválido");
      setResumen(datosResumen);
      setMensual(datosMensual);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => { cargar(); }, []);

  const indicadores = resumen ? [
    { titulo: "Ventas cobradas", valor: dinero(resumen.ventas_cobradas), Icono: Wallet },
    { titulo: "Por cobrar", valor: dinero(resumen.por_cobrar), Icono: Clock },
    { titulo: "Costo de productos vendidos", valor: dinero(resumen.costo_productos), Icono: Package },
    { titulo: "Margen bruto", valor: dinero(resumen.margen_bruto), Icono: TrendingUp }
  ] : [];

  return (
    <section className="admin-seccion">
      <div className="admin-titulo">
        <h2>Reportes financieros</h2>
        <button className="admin-primario" onClick={cargar} disabled={cargando}>
          <RefreshCw size={17} /> Actualizar
        </button>
      </div>
      {error && <p className="admin-aviso" role="alert">{error}</p>}
      {cargando && <p>Cargando reportes...</p>}
      {!cargando && resumen && (
        <>
          <div className="admin-resumen">
            {indicadores.map(({ titulo, valor, Icono }) => (
              <div className="admin-indicador" key={titulo}>
                <Icono size={23} /><strong>{valor}</strong><span>{titulo}</span>
              </div>
            ))}
          </div>
          {resumen.lineas_sin_costo > 0 && (
            <p className="admin-aviso">
              Hay {resumen.lineas_sin_costo} líneas de pedidos cobrados sin costo histórico.
              El costo total y margen bruto no se mostrarán hasta completar esa información.
            </p>
          )}
          <h3>Ventas cobradas por mes</h3>
          <div className="admin-tabla-contenedor">
            <table className="admin-tabla">
              <thead><tr><th>Mes</th><th>Ventas cobradas</th></tr></thead>
              <tbody>
                {mensual.map((fila) => (
                  <tr key={fila.mes}><td>{fila.mes}</td><td>{dinero(fila.ventas)}</td></tr>
                ))}
              </tbody>
            </table>
            {mensual.length === 0 && (
              <p className="admin-vacio">Todavía no existen ventas cobradas.</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
