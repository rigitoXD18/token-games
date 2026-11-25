
import { useEffect, useState } from "react";
import {
  BarChart3,
  RefreshCw,
  TrendingUp
} from "lucide-react";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from "recharts";

import "./ComparativoAnual.css";


import API from "./apiConfig.js";

const MESES = [
  "Ene", "Feb", "Mar", "Abr", "May", "Jun",
  "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"
];

const dinero = (v) =>
  v == null
    ? "Sin datos"
    : Number(v).toLocaleString("es-EC", {
        style: "currency",
        currency: "USD"
      });

function fechaLocalEcuador() {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Guayaquil",
    year: "numeric",
    month: "numeric"
  }).formatToParts(new Date());

  const valor = (tipo) =>
    Number(partes.find((p) => p.type === tipo)?.value);

  return {
    anio: valor("year"),
    mes: valor("month")
  };
}

function sumar(filas, campo) {
  if (filas.some((f) => f[campo] == null)) {
    return null;
  }

  return filas.reduce(
    (total, fila) => total + Number(fila[campo] || 0),
    0
  );
}

export default function ComparativoAnual() {
  const fecha = fechaLocalEcuador();

  const [anio, setAnio] = useState(fecha.anio);
  const [datos, setDatos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  async function cargar() {
    setCargando(true);
    setError("");

    try {
      const respuesta = await fetch(
        `${API}/api/admin/reportes/comparativo-anual?anio=${anio}`,
        { credentials: "include" }
      );

      const resultado = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(
          resultado.mensaje || "No se pudo consultar el reporte"
        );
      }

      if (!Array.isArray(resultado.meses)) {
        throw new Error("Formato de reporte inválido");
      }

      setDatos(resultado.meses);
    } catch (err) {
      setError(err.message);
      setDatos([]);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
  }, [anio]);

  // En el año actual comparamos únicamente
  // enero hasta el mes actual para ambos años.
  const mesLimite =
    anio === fecha.anio ? fecha.mes : 12;

  const actuales = datos.filter(
    (f) => Number(f.anio) === anio &&
      Number(f.mes) <= mesLimite
  );

  const anteriores = datos.filter(
    (f) => Number(f.anio) === anio - 1 &&
      Number(f.mes) <= mesLimite
  );

  const totalActual = sumar(actuales, "ventas_cobradas");
  const totalAnterior = sumar(anteriores, "ventas_cobradas");

  const utilidadActual = sumar(
    actuales, "utilidad_operativa"
  );

  const utilidadAnterior = sumar(
    anteriores, "utilidad_operativa"
  );

  const gastosActuales = sumar(
    actuales, "gastos_operativos"
  );

  const costosActuales = sumar(
    actuales, "costo_productos"
  );

  const variacion =
    totalAnterior != null && totalAnterior > 0
      ? ((totalActual - totalAnterior) / totalAnterior) * 100
      : null;

  const grafico = MESES.map((mes, index) => {
    const numero = index + 1;

    const actual = datos.find(
      (f) => Number(f.anio) === anio &&
        Number(f.mes) === numero
    );

    const anterior = datos.find(
      (f) => Number(f.anio) === anio - 1 &&
        Number(f.mes) === numero
    );

    const mesFuturo =
      anio >= fecha.anio &&
      (anio > fecha.anio || numero > fecha.mes);

    return {
      mes,
      actual: mesFuturo
        ? null
        : Number(actual?.ventas_cobradas || 0),
      
anterior: mesFuturo
  ? null
  : Number(anterior?.ventas_cobradas || 0),

      utilidad: mesFuturo
        ? null
        : actual?.utilidad_operativa == null
          ? null
          : Number(actual.utilidad_operativa)
    };
  });

  return (
    <section className="ca-panel">
      <header className="ca-header">
        <div className="ca-titulo">
          <BarChart3 size={27} />
          <div>
            <span>ANÁLISIS ANUAL</span>
            <h2>Comparación de rentabilidad</h2>
            <p>
              Evolución frente al año anterior
            </p>
          </div>
        </div>

        <div className="ca-controles">
          <label>
            Año
            <select
              value={anio}
              onChange={(e) =>
                setAnio(Number(e.target.value))
              }
            >
              {Array.from(
                { length: fecha.anio - 2022 + 1 },
                (_, i) => fecha.anio - i
              ).map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={cargar}
            disabled={cargando}
          >
            <RefreshCw size={17} />
            Actualizar
          </button>
        </div>
      </header>

      {error && (
        <p className="ca-error" role="alert">{error}</p>
      )}

      {cargando ? (
        <p className="ca-mensaje">Cargando comparación...</p>
      ) : !error && (
        <>
          <div className="ca-metricas">
            <article>
              <span>Ventas {anio}</span>
              <strong>{dinero(totalActual)}</strong>
            </article>

            <article>
              <span>Ventas {anio - 1}</span>
              <strong>{dinero(totalAnterior)}</strong>
            </article>

            <article>
              <span>Variación de ventas</span>
              <strong className={
                variacion == null
                  ? ""
                  : variacion >= 0
                    ? "ca-positivo"
                    : "ca-negativo"
              }>
                {variacion == null
                  ? "Sin base comparable"
                  : `${variacion >= 0 ? "+" : ""}${variacion.toFixed(1)}%`}
              </strong>
            </article>

            <article className="ca-destacado">
              <span>Utilidad operativa {anio}</span>
              <strong>{dinero(utilidadActual)}</strong>
            </article>
          </div>

          <div className="ca-grafico">
            <ResponsiveContainer width="100%" height={340}>
              <BarChart data={grafico}>
                <CartesianGrid
                  stroke="#403358"
                  strokeDasharray="3 3"
                  vertical={false}
                />

                <XAxis dataKey="mes" stroke="#b6bbd0" />
                <YAxis
                  stroke="#b6bbd0"
                  tickFormatter={(v) => `$${v}`}
                />

                <Tooltip
                  formatter={(valor) => dinero(valor)}
                  contentStyle={{
                    background: "#0c0e1d",
                    border: "1px solid #553a84",
                    borderRadius: "10px",
                    color: "#fff"
                  }}
                />

                <Legend />

                <Bar
                  dataKey="anterior"
                  name={`Ventas ${anio - 1}`}
                  fill="#5a18f3"
                  radius={[5, 5, 0, 0]}
                />

                <Bar
                  dataKey="actual"
                  name={`Ventas ${anio}`}
                  fill="#7944f5"
                  radius={[5, 5, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="ca-resumen">
            <div>
              <span>Costo productos {anio}</span>
              <strong>{dinero(costosActuales)}</strong>
            </div>
            <div>
              <span>Gastos operativos {anio}</span>
              <strong>{dinero(gastosActuales)}</strong>
            </div>
            <div>
              <span>Utilidad {anio - 1}</span>
              <strong>{dinero(utilidadAnterior)}</strong>
            </div>
          </div>

          <p className="ca-nota">
            {anio === fecha.anio
              ? `Comparación de enero a ${MESES[fecha.mes - 1]} en ambos años.`
              : "Comparación de enero a diciembre de ambos años."}
            {" "}Los períodos sin costos históricos completos
            muestran la utilidad como «Sin datos».
            La utilidad operativa no incluye impuestos.
          </p>
        </>
      )}
    </section>
  );
}
