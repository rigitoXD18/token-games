
import { useState } from "react";
import { Download, LoaderCircle } from "lucide-react";

import "./ExportarPagosExcel.css";
import API from "./apiConfig.js";


export default function ExportarPagosExcel({ filtros = {} }) {
  const [exportando, setExportando] = useState(false);
  const [error, setError] = useState("");

  async function descargarExcel() {
    if (exportando) return;

    setExportando(true);
    setError("");

    try {
      const parametros = new URLSearchParams({
        buscar: filtros.buscar || "",
        estado: filtros.estado || "",
        desde: filtros.desde || "",
        hasta: filtros.hasta || ""
      });

      const respuesta = await fetch(
        `${API}/api/admin/pagos/exportar-excel?${parametros}`,
        {
          credentials: "include"
        }
      );

      if (!respuesta.ok) {
        const datos = await respuesta.json().catch(() => ({}));

        throw new Error(
          datos.mensaje ||
          "No se pudo descargar el reporte"
        );
      }

      const archivo = await respuesta.blob();
      const url = URL.createObjectURL(archivo);

      const enlace = document.createElement("a");
      enlace.href = url;

      const fecha = new Date()
        .toISOString()
        .slice(0, 10);

      enlace.download =
        `TOKEN_Historial_Pagos_${fecha}.xlsx`;

      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();

      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 2000);

    } catch (err) {
      setError(err.message);
    } finally {
      setExportando(false);
    }
  }

  return (
    <div className="exportar-pagos">
      <button
        type="button"
        className="exportar-pagos-boton"
        onClick={descargarExcel}
        disabled={exportando}
      >
        {exportando ? (
          <LoaderCircle size={18} className="exportar-girando" />
        ) : (
          <Download size={18} />
        )}

        {exportando
          ? "Generando Excel..."
          : "Exportar Excel"}
      </button>

      {error && (
        <p className="exportar-pagos-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
