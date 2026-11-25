
import { useEffect, useRef } from "react";
import { urlRuta } from "./rutas.js";
import {
  X,
  ArrowUpRight,
  ArrowRight,
  ShoppingBag,
  MessageCircle,
  ShieldCheck,
  Sparkles
} from "lucide-react";

import "./MenuMovilPremium.css";

const categorias = [
  { numero: "01", nombre: "Videojuegos" },
  { numero: "02", nombre: "Consolas" },
  { numero: "03", nombre: "Streaming" },
  { numero: "04", nombre: "Gift Cards" },
  { numero: "05", nombre: "Accesorios" }
];

export default function MenuMovilPremium({
  abierto,
  onCerrar,
  onCategoria,
  onCarrito,
  onWhatsApp,
  cantidad = 0,
  mostrarCombos = false
}) {
  const panelRef = useRef(null);
  const cerrarRef = useRef(null);
  const onCerrarRef = useRef(onCerrar);

  onCerrarRef.current = onCerrar;

  useEffect(() => {
    if (!abierto) return;

    const scrollAnterior = document.body.style.overflow;
    const focoAnterior = document.activeElement;

    document.body.style.overflow = "hidden";
    cerrarRef.current?.focus();

    function manejarTeclado(evento) {
      if (evento.key === "Escape") {
        onCerrarRef.current?.();
      }

      if (
        evento.key === "Tab" &&
        panelRef.current
      ) {
        const elementos = [
          ...panelRef.current.querySelectorAll(
            'button:not(:disabled), a[href]'
          )
        ];

        if (!elementos.length) return;

        const primero = elementos[0];
        const ultimo = elementos[elementos.length - 1];

        if (
          evento.shiftKey &&
          document.activeElement === primero
        ) {
          evento.preventDefault();
          ultimo.focus();
        } else if (
          !evento.shiftKey &&
          document.activeElement === ultimo
        ) {
          evento.preventDefault();
          primero.focus();
        }
      }
    }

    function cerrarEnEscritorio() {
      if (window.innerWidth > 900) {
        onCerrarRef.current?.();
      }
    }

    document.addEventListener("keydown", manejarTeclado);
    window.addEventListener("resize", cerrarEnEscritorio);

    return () => {
      document.body.style.overflow = scrollAnterior;
      document.removeEventListener("keydown", manejarTeclado);
      window.removeEventListener("resize", cerrarEnEscritorio);

      if (focoAnterior?.isConnected) {
        focoAnterior.focus();
      }
    };
  }, [abierto]);

  if (!abierto) return null;

  function irSeccion(id) {
    onCerrar();

    window.requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({
        behavior: "smooth"
      });
    });
  }

  function seleccionarCategoria(nombre) {
    onCategoria(nombre);
  }

  function abrirCarrito() {
    onCerrar();
    onCarrito();
  }

  function abrirWhatsApp() {
    onCerrar();
    onWhatsApp();
  }

  return (
    <div
      className="mm8-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onCerrar();
        }
      }}
    >
      <aside
        ref={panelRef}
        className="mm8-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Menú de TOKEN GAMES"
      >
        {/* ENCABEZADO */}

        <div className="mm8-header">
          <div className="mm8-brand">
            <span className="mm8-brand-dot" />

            <div>
              <strong>TOKEN GAMES</strong>
              <small>PLAY &amp; STREAM</small>
            </div>
          </div>

          <button
            ref={cerrarRef}
            type="button"
            className="mm8-close"
            onClick={onCerrar}
            aria-label="Cerrar menú"
          >
            <X size={22} />
          </button>
        </div>

        {/* CONTENIDO */}

        <div className="mm8-content">
          <div className="mm8-intro">
            <span className="mm8-eyebrow">
              <Sparkles size={13} />
              GAME · STREAM · REPEAT
            </span>

            <h2>
              ELIGE
              <br />
              <em>TU NIVEL.</em>
            </h2>

            <p>
              Juegos, consolas, streaming y más.
              Encuentra lo tuyo en segundos.
            </p>
          </div>

          <div className="mm8-section-title">
            <span>CATEGORÍAS</span>
            <span>01 — 05</span>
          </div>

          <div className="mm8-categories">
            {categorias.map((cat) => (
              <button
                key={cat.numero}
                type="button"
                className="mm8-category"
                onClick={() =>
                  seleccionarCategoria(cat.nombre)
                }
              >
                <span className="mm8-number">
                  {cat.numero}
                </span>

                <span className="mm8-category-name">
                  {cat.nombre}
                </span>

                <ArrowUpRight size={21} />
              </button>
            ))}
          </div>

          <div className="mm8-quick-links">
            <button
              type="button"
              onClick={() => irSeccion("inicio")}
            >
              Inicio <ArrowRight size={17} />
            </button>

            <button
              type="button"
              onClick={() => irSeccion("productos")}
            >
              Ver todo el catálogo <ArrowRight size={17} />
            </button>

            {mostrarCombos && (
              <button
                type="button"
                onClick={() => irSeccion("combos")}
              >
                Combos TOKEN GAMES <ArrowRight size={17} />
              </button>
            )}

            <button
              type="button"
              onClick={() => irSeccion("beneficios")}
            >
              Beneficios <ArrowRight size={17} />
            </button>

            <button
              type="button"
              onClick={() => irSeccion("contacto")}
            >
              Contacto <ArrowRight size={17} />
            </button>

            <button
              type="button"
              onClick={() => {
                window.location.href = urlRuta("/seguimiento");
              }}
            >
              Consultar mi pedido <ArrowRight size={17} />
            </button>
          </div>

          {/* ACCIONES */}

          <div className="mm8-actions">
            <button
              type="button"
              className="mm8-cart"
              onClick={abrirCarrito}
            >
              <ShoppingBag size={20} />

              <span>
                VER MI CARRITO
              </span>

              <strong>{cantidad}</strong>
            </button>

            <button
              type="button"
              className="mm8-whatsapp"
              onClick={abrirWhatsApp}
            >
              <MessageCircle size={20} />

              SOPORTE POR WHATSAPP

              <ArrowUpRight size={18} />
            </button>
          </div>
        </div>

        {/* PIE DEL MENÚ */}

        <div className="mm8-footer">
          <ShieldCheck size={15} />

          <span>
            CÓDIGOS OFICIALES · PAGO SEGURO
          </span>
        </div>
      </aside>
    </div>
  );
}
