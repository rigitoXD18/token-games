
import { useEffect, useRef } from "react";
import {
  X,
  Heart,
  ShoppingBag,
  ArrowUpRight,
  Package,
  Trash2,
  ShieldCheck
} from "lucide-react";

import "./FavoritosPremium.css";
import API from "./apiConfig.js";


function obtenerImagen(imagen) {
  if (
    typeof imagen !== "string" ||
    !/^\/uploads\/productos\/[a-zA-Z0-9-]+\.webp$/.test(imagen)
  ) {
    return null;
  }

  return `${API}${imagen}`;
}

const moneda = (valor) =>
  new Intl.NumberFormat("es-EC", {
    style: "currency",
    currency: "USD"
  }).format(Number(valor || 0));

export default function FavoritosPremium({
  abierto,
  onCerrar,
  favoritos = [],
  onQuitar,
  onVerProducto,
  onAgregar,
  onExplorar
}) {
  const cerrarRef = useRef(null);
  const panelRef = useRef(null);
  const onCerrarRef = useRef(onCerrar);
  onCerrarRef.current = onCerrar;

  useEffect(() => {
    if (!abierto) return;

    const overflowAnterior = document.body.style.overflow;
    const focoAnterior = document.activeElement;

    document.body.style.overflow = "hidden";
    cerrarRef.current?.focus();

    function manejarTeclado(evento) {
      if (evento.key === "Escape") {
        evento.preventDefault();
        onCerrarRef.current?.();
      }

      if (evento.key === "Tab" && panelRef.current) {
        const elementos = [
          ...panelRef.current.querySelectorAll(
            'button:not(:disabled), a[href]'
          )
        ].filter((elemento) => elemento.getClientRects().length);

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

    document.addEventListener("keydown", manejarTeclado);

    return () => {
      document.body.style.overflow = overflowAnterior;
      document.removeEventListener("keydown", manejarTeclado);
      if (focoAnterior?.isConnected) focoAnterior.focus();
    };
  }, [abierto]);

  if (!abierto) return null;

  return (
    <div
      className="fp9-overlay"
      onMouseDown={(evento) => {
        if (evento.target === evento.currentTarget) {
          onCerrar();
        }
      }}
    >
      <aside
        className="fp9-panel"
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Mis productos favoritos"
      >
        <header className="fp9-header">
          <div>
            <span className="fp9-kicker">
              TOKEN GAMES / WISHLIST
            </span>

            <h2>
              Mis favoritos<span>.</span>
            </h2>

            <p>
              {favoritos.length}{" "}
              {favoritos.length === 1
                ? "producto guardado"
                : "productos guardados"}
            </p>
          </div>

          <button
            ref={cerrarRef}
            type="button"
            className="fp9-cerrar"
            aria-label="Cerrar favoritos"
            onClick={onCerrar}
          >
            <X size={21} />
          </button>
        </header>

        <div className="fp9-contenido">
          {favoritos.length === 0 ? (
            <div className="fp9-vacio">
              <div className="fp9-corazon-grande">
                <Heart size={43} strokeWidth={1.4} />
              </div>

              <h3>Tu wishlist está vacía.</h3>

              <p>
                Guarda los juegos y servicios que te gusten
                y vuelve por ellos cuando quieras.
              </p>

              <button
                type="button"
                className="fp9-explorar"
                onClick={onExplorar}
              >
                EXPLORAR PRODUCTOS
                <ArrowUpRight size={18} />
              </button>
            </div>
          ) : (
            <div className="fp9-lista">
              {favoritos.map((producto) => {
                const imagen = obtenerImagen(producto.imagen);
                const disponible = Number(producto.stock) > 0;

                return (
                  <article
                    className="fp9-producto"
                    key={producto.id}
                  >
                    <button
                      type="button"
                      className="fp9-foto"
                      onClick={() => onVerProducto(producto)}
                      aria-label={`Ver ${producto.nombre}`}
                    >
                      {imagen ? (
                        <img
                          src={imagen}
                          alt={producto.nombre}
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                        />
                      ) : (
                        <Package size={32} />
                      )}
                    </button>

                    <div className="fp9-info">
                      <small>{producto.categoria}</small>

                      <button
                        type="button"
                        className="fp9-nombre"
                        onClick={() => onVerProducto(producto)}
                      >
                        {producto.nombre}
                      </button>

                      <strong>{moneda(producto.precio)}</strong>

                      <span
                        className={
                          disponible
                            ? "fp9-disponible"
                            : "fp9-agotado"
                        }
                      >
                        {disponible ? "Disponible" : "Agotado"}
                      </span>

                      <div className="fp9-acciones">
                        <button
                          type="button"
                          className="fp9-agregar"
                          disabled={!disponible}
                          onClick={() => onAgregar(producto)}
                        >
                          <ShoppingBag size={15} />
                          AÑADIR
                        </button>

                        <button
                          type="button"
                          className="fp9-quitar"
                          onClick={() => onQuitar(producto.id)}
                          aria-label={`Quitar ${producto.nombre} de favoritos`}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <footer className="fp9-pie">
          <ShieldCheck size={16} />
          TU LISTA SE GUARDA EN ESTE NAVEGADOR
        </footer>
      </aside>
    </div>
  );
}
