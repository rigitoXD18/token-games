import { useState } from "react";
import {
  LayoutDashboard,
  ChartColumnIncreasing,
  Receipt,
  Calculator,
  Wallet
} from "lucide-react";

import EvolucionFinanciera from "./EvolucionFinanciera.jsx";
import ReportesAdmin from "./ReportesAdmin.jsx";
import GraficoVentas from "./GraficoVentas.jsx";
import ReportesAvanzados from "./ReportesAvanzados.jsx";
import GastosAdmin from "./GastosAdmin.jsx";
import CostosHistoricos from "./CostosHistoricos.jsx";
import ComparativoAnual from "./ComparativoAnual.jsx";
import HistorialPagos from "./HistorialPagos.jsx";
import HistorialCobros from "./HistorialCobros.jsx";

import "./FinanzasPanel.css";

const PESTANAS = [
  { id: "resumen", nombre: "Resumen", Icono: LayoutDashboard },
  { id: "ventas", nombre: "Ventas", Icono: ChartColumnIncreasing },
  { id: "gastos", nombre: "Gastos", Icono: Receipt },
  { id: "cobros", nombre: "Registro de cobros", Icono: Wallet },
  { id: "pagos", nombre: "Historial de pagos", Icono: Receipt },
  { id: "costos", nombre: "Costos históricos", Icono: Calculator }
];

export default function FinanzasPanel() {
  const [pestana, setPestana] = useState("resumen");

  function mostrarContenido() {
    switch (pestana) {
      case "pagos":
        return <HistorialPagos />;
      case "cobros":
        return <HistorialCobros />;
      case "resumen":
        return (
          <>
            <ReportesAdmin />
            <EvolucionFinanciera />
            <ComparativoAnual />
          </>
        );
      case "ventas":
        return (
          <>
            <GraficoVentas />
            <ReportesAvanzados />
          </>
        );
      case "gastos":
        return <GastosAdmin />;
      case "costos":
        return <CostosHistoricos />;
      default:
        return <ReportesAdmin />;
    }
  }

  return (
    <div className="token-finanzas">
      <header className="token-finanzas-encabezado">
        <div className="token-finanzas-marca">
          <div className="token-finanzas-icono">
            <Wallet size={26} />
          </div>
          <div>
            <span>GESTIÓN FINANCIERA</span>
            <h2>Centro financiero</h2>
            <p>
              Consulta tus ventas, gastos y rentabilidad
              desde un solo lugar.
            </p>
          </div>
        </div>
      </header>

      <nav
        className="token-finanzas-pestanas"
        aria-label="Secciones de finanzas"
      >
        {PESTANAS.map(({ id, nombre, Icono }) => (
          <button
            key={id}
            type="button"
            className={
              pestana === id
                ? "token-finanzas-pestana activa"
                : "token-finanzas-pestana"
            }
            onClick={() => setPestana(id)}
            aria-current={pestana === id ? "page" : undefined}
          >
            <Icono size={19} />
            <span>{nombre}</span>
          </button>
        ))}
      </nav>

      <div className="token-finanzas-contenido" key={pestana}>
        {mostrarContenido()}
      </div>
    </div>
  );
}