import { useEffect, useRef, useSyncExternalStore } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";
import "./tienda-componentes.css";

import {
  suscribir,
  obtenerEstado,
  cerrarAviso,
  responderConfirmacion as responder
} from "./avisos.js";

// Interfaz de los avisos: la lógica (avisar / confirmar) está en avisos.js.

const ICONOS = { exito: CheckCircle2, error: AlertCircle, info: Info };

function DialogoConfirmacion({ confirmacion }) {
  const aceptarRef = useRef(null);
  const panelRef = useRef(null);

  useEffect(() => {
    const anterior = document.activeElement;
    aceptarRef.current?.focus();

    // Fase de captura + stopPropagation: Escape y Tab no llegan a los
    // modales de debajo (p. ej. el carrito no se cierra al cancelar).
    function teclado(evento) {
      if (evento.key === "Escape") {
        evento.preventDefault();
        evento.stopPropagation();
        responder(false);
      }

      if (evento.key === "Tab" && panelRef.current) {
        evento.stopPropagation();
        const botones = [...panelRef.current.querySelectorAll("button")];
        const primero = botones[0];
        const ultimo = botones[botones.length - 1];

        if (evento.shiftKey && document.activeElement === primero) {
          evento.preventDefault();
          ultimo.focus();
        } else if (!evento.shiftKey && document.activeElement === ultimo) {
          evento.preventDefault();
          primero.focus();
        }
      }
    }

    document.addEventListener("keydown", teclado, true);
    return () => {
      document.removeEventListener("keydown", teclado, true);
      if (anterior?.isConnected) anterior.focus();
    };
  }, []);

  return (
    <div
      className="pnav-velo"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) responder(false);
      }}
    >
      <div
        ref={panelRef}
        className="pnav-dialogo"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="pnav-dialogo-titulo"
        aria-describedby="pnav-dialogo-texto"
      >
        <h2 id="pnav-dialogo-titulo">{confirmacion.titulo}</h2>
        {confirmacion.texto && (
          <p id="pnav-dialogo-texto">{confirmacion.texto}</p>
        )}
        <div className="pnav-dialogo-acciones">
          <button type="button" className="pnav-boton pnav-boton-fantasma" onClick={() => responder(false)}>
            {confirmacion.cancelar}
          </button>
          <button
            ref={aceptarRef}
            type="button"
            className={`pnav-boton ${confirmacion.peligro ? "pnav-boton-peligro" : "pnav-boton-principal"}`}
            onClick={() => responder(true)}
          >
            {confirmacion.aceptar}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AvisosToken() {
  const actual = useSyncExternalStore(suscribir, obtenerEstado);

  return (
    <>
      <div className="pnav-region" aria-live="polite" aria-relevant="additions">
        {actual.avisos.map((aviso) => {
          const Icono = ICONOS[aviso.tipo] || Info;

          return (
            <div
              key={aviso.id}
              className={`pnav-aviso pnav-${aviso.tipo}${aviso.ocultarConCarrito ? " pnav-solo-fuera-carrito" : ""}`}
              role={aviso.tipo === "error" ? "alert" : "status"}
            >
              <Icono size={20} aria-hidden="true" />
              <div className="pnav-aviso-texto">
                {aviso.titulo && <strong>{aviso.titulo}</strong>}
                {aviso.texto && <span>{aviso.texto}</span>}
              </div>
              {aviso.accion && (
                <button
                  type="button"
                  className="pnav-aviso-accion"
                  onClick={() => {
                    cerrarAviso(aviso.id);
                    aviso.accion.alPulsar();
                  }}
                >
                  {aviso.accion.texto}
                </button>
              )}
              <button
                type="button"
                className="pnav-aviso-cerrar"
                aria-label="Cerrar aviso"
                onClick={() => cerrarAviso(aviso.id)}
              >
                <X size={16} />
              </button>
            </div>
          );
        })}
      </div>

      {actual.confirmacion && (
        <DialogoConfirmacion confirmacion={actual.confirmacion} />
      )}
    </>
  );
}
