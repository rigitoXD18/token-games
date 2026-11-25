import { urlRuta } from "../rutas.js";
import "./tienda-componentes.css";
import { srcSetMascota } from "./mascotas.js";

// ============================================================
// Nova y Bit como anfitriones de la tienda.
// Usa las ilustraciones ORIGINALES (public/mascotas) sin retocarlas,
// en un medallón de neón con un mensaje.
//
//   Nova → curiosidad, descubrir, recomendar.
//   Bit → confianza, soporte, resolver problemas.
// ============================================================

const MASCOTAS = {
  nova: { src: urlRuta("/mascotas/nova.webp"), nombre: "Nova" },
  bit: { src: urlRuta("/mascotas/bit.webp"), nombre: "Bit" }
};

export default function AnfitrionMascota({
  mascota = "nova",
  titulo,
  children,
  accion = null,
  compacto = false,
  rol = "status"
}) {
  const datos = MASCOTAS[mascota] || MASCOTAS.nova;

  return (
    <div
      className={`pnan ${compacto ? "pnan-compacto" : ""} pnan-${mascota}`}
      role={rol}
    >
      <img
        className="pnan-medallon"
        src={datos.src}
        srcSet={srcSetMascota(mascota === "bit" ? "bit" : "nova")}
        sizes="64px"
        alt=""
        width="1254"
        height="1254"
        loading="lazy"
        decoding="async"
      />
      <div className="pnan-burbuja">
        <span className="pnan-firma">{datos.nombre}</span>
        {titulo && <strong>{titulo}</strong>}
        {children && <p>{children}</p>}
        {accion && (
          <button type="button" className="pnan-accion" onClick={accion.alPulsar}>
            {accion.texto}
          </button>
        )}
      </div>
    </div>
  );
}
