import { urlRuta } from "../rutas.js";
import { useId, useState } from "react";
import { srcSetMascota } from "./mascotas.js";
import { BookOpen, Sparkles, ShieldCheck, Check } from "lucide-react";
import { guiaPorCategoria, AVISO_GENERAL, RECORDATORIO_BIENESTAR } from "./guiasProducto.js";
import "./tienda-componentes.css";

// ============================================================
// Pestañas de la ficha: Descripción · Cómo se usa · Soporte y cuidado.
// Nova presenta el uso; Bit, el soporte y el cuidado.
// ============================================================

const PESTANAS = [
  { id: "descripcion", texto: "Descripción", Icono: BookOpen },
  { id: "uso", texto: "Cómo activarlo", Icono: Sparkles },
  { id: "cuidado", texto: "Soporte y cuidado", Icono: ShieldCheck }
];

export default function GuiaProducto({ producto }) {
  const [activa, setActiva] = useState("descripcion");
  const base = useId();
  const guia = guiaPorCategoria(producto.categoria);

  const descripcion =
    producto.descripcion?.trim() ||
    "Un título del catálogo TOKEN GAMES. Próximamente encontrarás más información sobre plataforma, región y requisitos.";

  function teclado(evento) {
    if (evento.key !== "ArrowRight" && evento.key !== "ArrowLeft") return;
    evento.preventDefault();
    const i = PESTANAS.findIndex((p) => p.id === activa);
    const paso = evento.key === "ArrowRight" ? 1 : PESTANAS.length - 1;
    const siguiente = PESTANAS[(i + paso) % PESTANAS.length];
    setActiva(siguiente.id);
    document.getElementById(`${base}-${siguiente.id}`)?.focus();
  }

  return (
    <div className="pngp">
      <div className="pngp-pestanas" role="tablist" aria-label="Información del producto">
        {PESTANAS.map(({ id, texto, Icono }) => (
          <button
            key={id}
            id={`${base}-${id}`}
            type="button"
            role="tab"
            aria-selected={activa === id}
            aria-controls={`${base}-panel-${id}`}
            tabIndex={activa === id ? 0 : -1}
            className={activa === id ? "activa" : ""}
            onClick={() => setActiva(id)}
            onKeyDown={teclado}
          >
            <Icono size={15} aria-hidden="true" />
            {texto}
          </button>
        ))}
      </div>

      <div
        id={`${base}-panel-descripcion`}
        role="tabpanel"
        aria-labelledby={`${base}-descripcion`}
        hidden={activa !== "descripcion"}
        className="pngp-panel"
      >
        <p className="pngp-descripcion">{descripcion}</p>
      </div>

      <div
        id={`${base}-panel-uso`}
        role="tabpanel"
        aria-labelledby={`${base}-uso`}
        hidden={activa !== "uso"}
        className="pngp-panel"
      >
        <p className="pngp-anfitrion">
          <img src={urlRuta("/mascotas/nova.webp")} srcSet={srcSetMascota("nova")} sizes="64px" alt="" width="1254" height="1254" loading="lazy" />
          <span><strong>Nova te explica</strong> cómo empezar a jugar.</span>
        </p>
        <ul className="pngp-lista">
          {guia.uso.map((linea) => (
            <li key={linea}><Check size={14} aria-hidden="true" />{linea}</li>
          ))}
        </ul>
        <p className="pngp-nota">{RECORDATORIO_BIENESTAR}</p>
      </div>

      <div
        id={`${base}-panel-cuidado`}
        role="tabpanel"
        aria-labelledby={`${base}-cuidado`}
        hidden={activa !== "cuidado"}
        className="pngp-panel"
      >
        <p className="pngp-anfitrion pngp-bit">
          <img src={urlRuta("/mascotas/bit.webp")} srcSet={srcSetMascota("bit")} sizes="64px" alt="" width="1254" height="1254" loading="lazy" />
          <span><strong>Bit te cubre</strong>: seguridad y soporte.</span>
        </p>
        <ul className="pngp-lista">
          {guia.cuidado.map((linea) => (
            <li key={linea}><Check size={14} aria-hidden="true" />{linea}</li>
          ))}
        </ul>
        <p className="pngp-nota">{AVISO_GENERAL}</p>
      </div>
    </div>
  );
}
