
import { useEffect, useState } from "react";
import {
  Search,
  RefreshCw,
  Download,
  Receipt,
  CheckCircle2,
  Clock3,
  XCircle,
  ChevronLeft,
  ChevronRight,
  ExternalLink
} from "lucide-react";

import ExportarPagosExcel from "./ExportarPagosExcel.jsx";

import "./HistorialPagos.css";
import API from "./apiConfig.js";

const MONEDA = new Intl.NumberFormat("es-EC", {
  style: "currency",
  currency: "USD"
});

const money = (valor) =>
  MONEDA.format(Number(valor || 0));

const fecha = (valor) =>
  valor
    ? new Date(valor).toLocaleString("es-EC", {
        timeZone: "America/Guayaquil",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
      })
    : "—";

export default function HistorialPagos() {
  const [buscar, setBuscar] = useState("");
  const [estado, setEstado] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");

  const [filtros, setFiltros] = useState({
    buscar: "",
    estado: "",
    desde: "",
    hasta: ""
  });

  const [pagina, setPagina] = useState(1);
  const [registros, setRegistros] = useState([]);
  const [resumen, setResumen] = useState(null);
  const [totalPaginas, setTotalPaginas] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [descargando, setDescargando] = useState(null);
  const [actualizar, setActualizar] = useState(0);

  useEffect(() => {
    const controlador = new AbortController();

    async function consultar() {
      setCargando(true);
      setError("");

      try {
        const parametros = new URLSearchParams({
          ...filtros,
          pagina: String(pagina)
        });

        const respuesta = await fetch(
          `${API}/api/admin/pagos/historial?${parametros}`,
          {
            credentials: "include",
            signal: controlador.signal
          }
        );

        const datos = await respuesta.json();

        if (!respuesta.ok) {
          throw new Error(
            datos.mensaje || "No se pudo cargar el historial"
          );
        }

        if (!controlador.signal.aborted) {
          setRegistros(datos.registros || []);
          setResumen(datos.resumen);
          setTotalPaginas(datos.total_paginas || 0);
        }

      } catch (err) {
        if (!controlador.signal.aborted) {
          setError(err.message);
        }

      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    consultar();

    return () => controlador.abort();
  }, [filtros, pagina, actualizar]);

  function aplicarFiltros(e) {
    e.preventDefault();

    if (desde && hasta && desde > hasta) {
      setError("La fecha inicial no puede superar la final");
      return;
    }

    setPagina(1);
    setFiltros({
      buscar: buscar.trim(),
      estado,
      desde,
      hasta
    });
  }

  function limpiarFiltros() {
    setBuscar("");
    setEstado("");
    setDesde("");
    setHasta("");
    setPagina(1);

    setFiltros({
      buscar: "",
      estado: "",
      desde: "",
      hasta: ""
    });
  }

  async function descargar(registro) {
    if (descargando) return;

    setDescargando(registro.id);
    setError("");

    try {
      const respuesta = await fetch(
        `${API}/api/admin/pedidos/${registro.pedido_id}` +
        `/comprobantes/${registro.id}/archivo`,
        { credentials: "include" }
      );

      if (!respuesta.ok) {
        const datos = await respuesta.json().catch(() => ({}));

        throw new Error(
          datos.mensaje || "No se pudo descargar el archivo"
        );
      }

      const archivo = await respuesta.blob();
      const url = URL.createObjectURL(archivo);
      const enlace = document.createElement("a");

      const extension =
        registro.archivo_tipo === "application/pdf"
          ? "pdf"
          : "webp";

      enlace.href = url;
      enlace.download =
        `TOKEN_${registro.pedido_codigo}_` +
        `comprobante_${registro.id}.${extension}`;

      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);

    } catch (err) {
      setError(err.message);
    } finally {
      setDescargando(null);
    }
  }

  return (
    <section className="hp-panel">
      <header className="hp-header">
        
<ExportarPagosExcel filtros={filtros} />

        <div>
          <span className="hp-eyebrow">
            TOKEN GAMES / CONTROL DE PAGOS
          </span>
          <h2>Historial de comprobantes</h2>
          <p>
            Consulta los respaldos asociados a tus ventas.
          </p>
        </div>

        <button
          className="hp-button hp-button-secondary"
          type="button"
          onClick={() => setActualizar((n) => n + 1)}
          disabled={cargando}
        >
          <RefreshCw size={17} />
          Actualizar
        </button>
      </header>

      <div className="hp-metricas">
        <article>
          <Receipt size={20} />
          <span>Total de comprobantes</span>
          <strong>{resumen?.total ?? "—"}</strong>
        </article>

        <article>
          <Clock3 size={20} />
          <span>Pendientes</span>
          <strong>{resumen?.pendientes ?? "—"}</strong>
        </article>

        <article>
          <CheckCircle2 size={20} />
          <span>Verificados</span>
          <strong>{resumen?.verificados ?? "—"}</strong>
        </article>

        <article className="hp-metrica-destacada">
          <Receipt size={20} />
          <span>Importe verificado</span>
          <strong>
            {resumen
              ? money(resumen.importe_verificado)
              : "—"}
          </strong>
        </article>
      </div>

      <form className="hp-filtros" onSubmit={aplicarFiltros}>
        <div className="hp-busqueda">
          <label htmlFor="hp-buscar">
            Buscar comprobantes
          </label>

          <div className="hp-input-icono">
            <Search size={18} />
            <input
              id="hp-buscar"
              value={buscar}
              maxLength={120}
              onChange={(e) => setBuscar(e.target.value)}
              placeholder="Pedido, cliente, banco o referencia"
            />
          </div>
        </div>

        <div className="hp-filtros-grid">
          <label>
            Estado
            <select
              value={estado}
              onChange={(e) => setEstado(e.target.value)}
            >
              <option value="">Todos los estados</option>
              <option value="pendiente">Pendiente</option>
              <option value="verificado">Verificado</option>
              <option value="rechazado">Rechazado</option>
            </select>
          </label>

          <label>
            Desde
            <input
              type="date"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
            />
          </label>

          <label>
            Hasta
            <input
              type="date"
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
            />
          </label>
        </div>

        <div className="hp-filtro-acciones">
          <button
            type="submit"
            className="hp-button hp-button-primary"
          >
            <Search size={17} />
            Buscar
          </button>

          <button
            type="button"
            className="hp-button hp-button-secondary"
            onClick={limpiarFiltros}
          >
            Limpiar filtros
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className="hp-error">
          {error}
        </p>
      )}

      <div className="hp-listado-header">
        <div>
          <h3>Comprobantes registrados</h3>
          <p>
            {resumen?.rechazados ?? 0} rechazados
            dentro de los filtros aplicados
          </p>
        </div>
      </div>

      <div className="hp-tabla-scroll">
        <table className="hp-tabla">
          <thead>
            <tr>
              <th>Pedido</th>
              <th>Cliente</th>
              <th>Registrado</th>
              <th>Banco / referencia</th>
              <th>Monto</th>
              <th>Estado</th>
              <th>Respaldo</th>
            </tr>
          </thead>

          <tbody>
            {registros.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong>{r.pedido_codigo}</strong>
                  <small>Comprobante #{r.id}</small>
                </td>

                <td>
                  {r.cliente_nombre}
                  <small>{r.cliente_telefono || "—"}</small>
                </td>

                <td>{fecha(r.creado_en)}</td>

                <td>
                  {r.banco || "Banco no indicado"}
                  <small>
                    {r.referencia || "Sin referencia"}
                  </small>
                </td>

                <td className="hp-monto">
                  {money(r.monto)}
                </td>

                <td>
                  <span
                    className={`hp-estado hp-${r.estado}`}
                  >
                    {r.estado}
                  </span>
                </td>

                <td>
                  <button
                    className="hp-descargar"
                    type="button"
                    disabled={descargando === r.id}
                    onClick={() => descargar(r)}
                    title="Descargar archivo privado"
                  >
                    <Download size={17} />
                    {descargando === r.id
                      ? "Descargando..."
                      : "Descargar"}
                  </button>
                </td>
              </tr>
            ))}

            {!cargando && registros.length === 0 && (
              <tr>
                <td colSpan={7} className="hp-vacio">
                  No hay comprobantes para estos filtros.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {cargando && (
          <p className="hp-cargando">
            Consultando historial...
          </p>
        )}
      </div>

      <div className="hp-paginacion">
        <span>
          Página {pagina} de {Math.max(1, totalPaginas)}
        </span>

        <div>
          <button
            type="button"
            disabled={cargando || pagina === 1}
            onClick={() => setPagina((p) => p - 1)}
            aria-label="Página anterior"
          >
            <ChevronLeft size={18} />
          </button>

          <button
            type="button"
            disabled={
              cargando ||
              totalPaginas === 0 ||
              pagina >= totalPaginas
            }
            onClick={() => setPagina((p) => p + 1)}
            aria-label="Página siguiente"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      <p className="hp-nota">
        <ExternalLink size={15} />
        Para verificar o rechazar comprobantes,
        abre el pedido correspondiente en la sección
        Pedidos. Este historial es de consulta y descarga.
      </p>
    </section>
  );
}
