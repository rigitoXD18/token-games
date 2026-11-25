
import { useEffect, useState } from "react";
import {
  BarChart3,
  RefreshCw,
  TrendingUp
} from "lucide-react";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend
} from "recharts";

import "./EvolucionFinanciera.css";
import API from "./apiConfig.js";


function dinero(valor) {
  if (valor === null || valor === undefined) {
    return "Sin datos";
  }

  return Number(valor).toLocaleString("es-EC", {
    style: "currency",
    currency: "USD"
  });
}

export default function EvolucionFinanciera() {
  const [datos, setDatos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  async function cargar() {
    setCargando(true);
    setError("");

    try {
      const respuesta = await fetch(
        `${API}/api/admin/reportes/evolucion-mensual`,
        { credentials: "include" }
      );

      const resultado = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(
          resultado.mensaje || "Error consultando reportes"
        );
      }

      if (!Array.isArray(resultado)) {
        throw new Error("El reporte tiene un formato inválido");
      }

      setDatos(resultado.map((fila) => ({
        mes: fila.mes,
        ventas_cobradas: Number(fila.ventas_cobradas),
        costo_productos:
          fila.costo_productos == null
            ? null
            : Number(fila.costo_productos),
        gastos_operativos: Number(fila.gastos_operativos),
        utilidad_operativa:
          fila.utilidad_operativa == null
            ? null
            : Number(fila.utilidad_operativa),
        lineas_sin_costo: Number(fila.lineas_sin_costo),
        pedidos_cobrados: Number(fila.pedidos_cobrados)
      })));

    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  const mesesIncompletos = datos.filter(
    (fila) => fila.lineas_sin_costo > 0
  ).length;

  return (
    <section className="ef-panel">
      <div className="ef-header">
        <div className="ef-header-titulo">
          <div className="ef-icono">
            <BarChart3 size={25} />
          </div>
          <div>
            <span>ANÁLISIS DE RENTABILIDAD</span>
            <h2>Evolución financiera mensual</h2>
            <p>
              Compara tus ingresos, costos y gastos
              a lo largo del tiempo.
            </p>
          </div>
        </div>

        <button
          type="button"
          className="ef-actualizar"
          onClick={cargar}
          disabled={cargando}
        >
          <RefreshCw size={17} />
          {cargando ? "Actualizando..." : "Actualizar"}
        </button>
      </div>

      {error && (
        <p className="ef-error" role="alert">
          {error}
        </p>
      )}

      {cargando && (
        <p className="ef-vacio">
          Cargando información financiera...
        </p>
      )}

      {!cargando && !error && datos.length === 0 && (
        <p className="ef-vacio">
          Todavía no existen ventas cobradas ni gastos
          registrados para generar el gráfico.
        </p>
      )}

      {!cargando && !error && datos.length > 0 && (
        <>
          {mesesIncompletos > 0 && (
            <p className="ef-aviso">
              Hay {mesesIncompletos} mes(es) con costos
              históricos pendientes. No se calcula
              la utilidad hasta completar esos costos.
            </p>
          )}

          <div className="ef-grafico">
            <ResponsiveContainer width="100%" height={350}>
              <ComposedChart
                data={datos}
                margin={{
                  top: 20,
                  right: 15,
                  left: 5,
                  bottom: 10
                }}
              >
                <CartesianGrid
                  stroke="#403652"
                  strokeDasharray="3 3"
                  vertical={false}
                />

                <XAxis
                  dataKey="mes"
                  stroke="#b1b7ce"
                  tick={{ fontSize: 12 }}
                />

                <YAxis
                  stroke="#b1b7ce"
                  tick={{ fontSize: 12 }}
                  tickFormatter={(v) => `$${v}`}
                />

                <Tooltip
                  formatter={(valor, nombre) => [
                    dinero(valor),
                    nombre
                  ]}
                  contentStyle={{
                    backgroundColor: "#0c0f1e",
                    border: "1px solid #5c4582",
                    borderRadius: "10px",
                    color: "#fff"
                  }}
                />

                <Legend />

                <Bar
                  dataKey="ventas_cobradas"
                  name="Ventas cobradas"
                  fill="#7944f5"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={34}
                />

                <Bar
                  dataKey="costo_productos"
                  name="Costo productos"
                  fill="#6e7baf"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={34}
                />

                <Bar
                  dataKey="gastos_operativos"
                  name="Gastos operativos"
                  fill="#e0a35a"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={34}
                />

                <Line
                  type="monotone"
                  dataKey="utilidad_operativa"
                  name="Utilidad operativa"
                  stroke="#49dc9c"
                  strokeWidth={3}
                  dot={{ r: 4 }}
                  connectNulls={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="ef-tabla-scroll">
            <table className="ef-tabla">
              <thead>
                <tr>
                  <th>Mes</th>
                  <th>Ventas</th>
                  <th>Costos</th>
                  <th>Gastos</th>
                  <th>Utilidad</th>
                </tr>
              </thead>

              <tbody>
                {datos.map((fila) => (
                  <tr key={fila.mes}>
                    <td>{fila.mes}</td>
                    <td>{dinero(fila.ventas_cobradas)}</td>
                    <td>{dinero(fila.costo_productos)}</td>
                    <td>{dinero(fila.gastos_operativos)}</td>
                    <td
                      className={
                        fila.utilidad_operativa == null
                          ? ""
                          : fila.utilidad_operativa >= 0
                            ? "ef-positivo"
                            : "ef-negativo"
                      }
                    >
                      {dinero(fila.utilidad_operativa)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="ef-footer">
            <TrendingUp size={17} />
            <p>
              La utilidad operativa estimada no incluye
              impuestos ni gastos que todavía no hayas
              registrado. Los importes se muestran en USD.
            </p>
          </div>
        </>
      )}
    </section>
  );
}
