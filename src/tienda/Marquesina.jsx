import { useState } from "react";
import { Pause, Play } from "lucide-react";

// Franja animada de la portada. El texto es decorativo (aria-hidden), pero
// WCAG 2.2.2 exige poder detener lo que se mueve más de 5 s: botón de pausa.
// Con «reducir movimiento» del sistema, la animación ya no corre (tokens).
export default function Marquesina() {
  const [pausada, setPausada] = useState(false);

  return (
    <div className={`ad-marquee ${pausada ? "pausada" : ""}`}>
      <div className="ad-marquee-track" aria-hidden="true">
        {Array.from({ length: 4 }, (_, indice) => (
          <span key={indice}>
            VIDEOJUEGOS <b>◆</b>
            CONSOLAS <b>▲</b>
            STREAMING <b>●</b>
            GIFT CARDS <b>■</b>
            ENTREGA DIGITAL EN MINUTOS <b>◆</b>
          </span>
        ))}
      </div>
      <button
        type="button"
        className="ad-marquee-pausa"
        aria-pressed={pausada}
        aria-label={pausada ? "Reanudar la animación de la franja" : "Pausar la animación de la franja"}
        onClick={() => setPausada((valor) => !valor)}
      >
        {pausada ? <Play size={13} /> : <Pause size={13} />}
      </button>
    </div>
  );
}
