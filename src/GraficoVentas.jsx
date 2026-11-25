import { useEffect, useState } from "react";
import { ResponsiveContainer, BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip } from "recharts";
import "./Admin.css";
import API from "./apiConfig.js";

export default function GraficoVentas() {
  const [ventas, setVentas] = useState([]);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);

  async function cargar() {
    try {
      setCargando(true);
      setError("");
      const respuesta = await fetch(`${API}/api/admin/reportes/mensual`, {
        credentials: "include",
        cache: "no-store"
      });
      if (respuesta.status === 401) {
        window.dispatchEvent(new Event("token:sesion-expirada"));
        throw new Error("La sesión administrativa no está disponible.");
      }
      if (!respuesta.ok) throw new Error("No se pudieron cargar las ventas");
      const datos = await respuesta.json();
      if (!Array.isArray(datos)) throw new Error("Formato de datos inválido");
      setVentas(datos.map((v) => ({ mes: v.mes, ventas: Number(v.ventas) })));
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => { cargar(); }, []);

  return (
    <section className="admin-seccion">
      <div className="admin-titulo">
        <h2>Gráfico de ventas cobradas</h2>
        <button className="admin-primario" type="button" onClick={cargar} disabled={cargando}>
          Actualizar gráfico
        </button>
      </div>
      {error && <p className="admin-aviso">{error}</p>}
      {cargando ? <p>Cargando gráfico...</p> : ventas.length === 0 ? (
        <p className="admin-vacio">Todavía no hay ventas cobradas para mostrar.</p>
      ) : (
        <div className="grafico-ventas">
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={ventas}>
              <CartesianGrid stroke="#3d2d57" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="mes" stroke="#b9bfd7" />
              <YAxis stroke="#b9bfd7" tickFormatter={(valor) => `$${valor}`} />
              <Tooltip
                formatter={(valor) => [`$${Number(valor).toFixed(2)}`, "Ventas cobradas"]}
                contentStyle={{ backgroundColor: "#0b0e1e", border: "1px solid #7944f5", color: "#fff" }}
              />
              <Bar dataKey="ventas" fill="#7944f5" radius={[7, 7, 0, 0]} maxBarSize={65} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
