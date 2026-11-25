
import { useEffect, useId, useRef, useState } from "react";
import {
  X,
  ShoppingBag,
  MessageCircle,
  Plus,
  Minus,
  Package,
  ShieldCheck,
  ArrowUpRight,
  ZoomIn,
  ChevronRight,
  Sparkles
} from "lucide-react";

import "./ProductoDetalle.css";
import GuiaProducto from "./tienda/GuiaProducto.jsx";
import API from "./apiConfig.js";


// Solo admitir imágenes alojadas en nuestro backend.
function obtenerImagen(imagen) {
  if (typeof imagen !== "string") return null;

  if (
    !/^\/uploads\/productos\/[a-zA-Z0-9-]+\.webp$/.test(imagen)
  ) {
    return null;
  }

  return `${API}${imagen}`;
}

const moneda = (importe) =>
  new Intl.NumberFormat("es-EC", {
    style: "currency",
    currency: "USD"
  }).format(Number(importe || 0));

export default function ProductoDetalle({
  producto,
  productosRelacionados = [],
  onVerProducto,
  onCerrar,
  onAgregar,
  onWhatsApp,
  combo = null,
  onVerCombo
}) {
  const [cantidad, setCantidad] = useState(1);
  const [ampliada, setAmpliada] = useState(false);
  const [falloImagen, setFalloImagen] = useState(false);

  const tituloId = useId();
  const dialogoRef = useRef(null);
  const cerrarRef = useRef(null);
  const cerrarActual = useRef(onCerrar);

  cerrarActual.current = onCerrar;

  // Reiniciar al abrir otro producto.
  useEffect(() => {
    setCantidad(1);
    setAmpliada(false);
    setFalloImagen(false);
  }, [producto?.id]);

  // Cerrar con Escape y bloquear scroll de fondo.
  useEffect(() => {
    if (!producto) return;

    const anterior = document.body.style.overflow;
    const focoAnterior = document.activeElement;

    document.body.style.overflow = "hidden";
    cerrarRef.current?.focus();

    function manejarTeclado(evento) {
      if (evento.key === "Escape") {
        evento.preventDefault();

        if (ampliada) {
          setAmpliada(false);
        } else {
          cerrarActual.current?.();
        }
      }

      if (
        evento.key === "Tab" &&
        dialogoRef.current &&
        !ampliada
      ) {
        const elementos = [
          ...dialogoRef.current.querySelectorAll(
            'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ].filter(
          (elemento) => elemento.getClientRects().length
        );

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
      document.body.style.overflow = anterior;
      document.removeEventListener("keydown", manejarTeclado);

      if (focoAnterior?.isConnected) {
        focoAnterior.focus();
      }
    };
  }, [Boolean(producto), ampliada]);

  if (!producto) return null;

  const stock = Math.max(
    0,
    Math.floor(Number(producto.stock) || 0)
  );

  const precio = Number(producto.precio) || 0;

  const imagen = !falloImagen
    ? obtenerImagen(producto.imagen)
    : null;

  const relacionados = productosRelacionados
    .filter(
      (p) =>
        p &&
        String(p.id) !== String(producto.id) &&
        Number(p.stock) > 0
    )
    .slice(0, 3);

  function consultar() {
    onWhatsApp?.(
      `Hola, TOKEN GAMES.\n\n` +
      `Quisiera información sobre:\n` +
      `${producto.nombre}\n` +
      `Precio: ${moneda(precio)}\n` +
      `Cantidad: ${cantidad}\n\n` +
      `¿Me pueden ayudar?`
    );
  }

  return (
    <div
      className="pd5-overlay"
      onMouseDown={(evento) => {
        if (evento.target === evento.currentTarget) {
          onCerrar();
        }
      }}
    >
      <section
        className="pd5-modal"
        ref={dialogoRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
      >
        {/* ENCABEZADO */}

        <header className="pd5-barra">
          <div className="pd5-marca">
            <span className="pd5-punto" />
            TOKEN GAMES
            <em> / GAME DETAILS</em>
          </div>

          <button
            ref={cerrarRef}
            className="pd5-cerrar"
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar detalles"
          >
            <X size={20} />
          </button>
        </header>

        <div className="pd5-grid">
          {/* GALERÍA DEL PRODUCTO */}

          <div className="pd5-galeria">
            <div className="pd5-stage">
              <div
                className="pd5-halo"
                aria-hidden="true"
              />

              <span className="pd5-edicion">
                THE ARSENAL

                <strong>
                  NO. {String(producto.id).padStart(3, "0")}
                </strong>
              </span>

              {imagen ? (
                <button
                  type="button"
                  className="pd5-zoom-trigger"
                  onClick={() => setAmpliada(true)}
                  aria-label="Ampliar fotografía"
                >
                  <img
                    src={imagen}
                    alt={`Fotografía de ${producto.nombre}`}
                    onError={() => setFalloImagen(true)}
                  />

                  <span className="pd5-zoom-label">
                    <ZoomIn size={16} />
                    AMPLIAR VISTA
                  </span>
                </button>
              ) : (
                <div className="pd5-vacio">
                  <Package
                    size={57}
                    strokeWidth={1.1}
                  />

                  <span>
                    FOTOGRAFÍA PRÓXIMAMENTE
                  </span>
                </div>
              )}

              <span className="pd5-categoria-vertical">
                {producto.categoria || "TOKEN GAMES"}
              </span>
            </div>

            <div className="pd5-sello">
              <Sparkles size={16} />

              SELECCIÓN TOKEN GAMES

              <span>•</span>

              PRODUCTO ORIGINAL · SOPORTE INCLUIDO
            </div>
          </div>

          {/* INFORMACIÓN DEL PRODUCTO */}

          <div className="pd5-contenido">
            <p className="pd5-ceja">
              COLECCIÓN /{" "}
              {producto.categoria || "EXCLUSIVA"}
            </p>

            <h2 id={tituloId}>
              {producto.nombre}
            </h2>

            <div className="pd5-precio-linea">
              <strong>{moneda(precio)}</strong>

              <span
                className={
                  `pd5-disponibilidad ${
                    stock ? "pd5-hay" : "pd5-nohay"
                  }`
                }
              >
                <span />

                {stock
                  ? stock <= 5
                    ? `ÚLTIMAS ${stock} UNIDADES`
                    : `${stock} UNIDADES DISPONIBLES`
                  : "AGOTADO"}
              </span>
            </div>

            <div className="pd5-divisor" />

            <p className="pd5-label">
              CONOCE EL PRODUCTO
            </p>

            {/* Descripción · Cómo se usa · Higiene y cuidado */}
            <GuiaProducto key={producto.id} producto={producto} />

            {/* SELECTOR DE CANTIDAD */}

            {stock > 0 && (
              <div className="pd5-selector-linea">
                <div>
                  <strong>Cantidad</strong>

                  <small>
                    Selecciona las unidades que deseas.
                  </small>
                </div>

                <div className="pd5-cantidad">
                  <button
                    type="button"
                    aria-label="Disminuir cantidad"
                    disabled={cantidad <= 1}
                    onClick={() =>
                      setCantidad((n) =>
                        Math.max(1, n - 1)
                      )
                    }
                  >
                    <Minus size={17} />
                  </button>

                  <output aria-live="polite">
                    {cantidad}
                  </output>

                  <button
                    type="button"
                    aria-label="Aumentar cantidad"
                    disabled={cantidad >= stock}
                    onClick={() =>
                      setCantidad((n) =>
                        Math.min(stock, n + 1)
                      )
                    }
                  >
                    <Plus size={17} />
                  </button>
                </div>
              </div>
            )}

            {/* AGREGAR AL CARRITO */}

            <button
              type="button"
              className="pd5-comprar"
              disabled={!stock}
              onClick={() =>
                onAgregar(producto, cantidad)
              }
            >
              <span>
                <ShoppingBag size={19} />

                {stock
                  ? "AGREGAR AL CARRITO"
                  : "PRODUCTO AGOTADO"}
              </span>

              <strong>
                {stock
                  ? moneda(precio * cantidad)
                  : "—"}

                <ArrowUpRight size={19} />
              </strong>
            </button>

            {/* CONSULTA POR WHATSAPP */}

            <button
              className="pd5-consultar"
              type="button"
              onClick={consultar}
            >
              <MessageCircle size={19} />

              CONSULTAR POR WHATSAPP

              <ArrowUpRight size={16} />
            </button>

            {/* COMBO QUE INCLUYE ESTE PRODUCTO */}

            {combo && (
              <div className="pngp-combo">
                <div>
                  <span className="pngp-combo-etiqueta">✦ También en combo</span>
                  <strong>{combo.nombre}</strong>
                  <small>
                    {combo.componentes.length} productos por {moneda(combo.precio_promocional)}
                    {combo.ahorro > 0 && ` · ahorras ${moneda(combo.ahorro)}`}
                  </small>
                </div>
                <button type="button" onClick={() => onVerCombo?.(combo)}>
                  Ver combo
                  <ChevronRight size={16} />
                </button>
              </div>
            )}

            {/* INFORMACIÓN DE CONFIANZA */}

            <div className="pd5-confianza">
              <ShieldCheck size={19} />

              <p>
                <strong>
                  Soporte gamer
                </strong>

                <span>
                  Te ayudamos con la activación, el envío
                  o cualquier duda de tu compra.
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* PRODUCTOS RELACIONADOS */}

        {relacionados.length > 0 && (
          <aside className="pd5-relacionados">
            <div className="pd5-relacionados-titulo">
              <p>CONTINÚA EXPLORANDO</p>

              <h3>
                También podría interesarte
                <span>.</span>
              </h3>
            </div>

            <div className="pd5-relacionados-lista">
              {relacionados.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  className="pd5-relacionado"
                  onClick={() => {
                    if (
                      typeof onVerProducto === "function"
                    ) {
                      onVerProducto(p);
                    }
                  }}
                  disabled={
                    typeof onVerProducto !== "function"
                  }
                >
                  <div className="pd5-mini-foto">
                    {obtenerImagen(p.imagen) ? (
                      <img
                        src={obtenerImagen(p.imagen)}
                        alt=""
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.style.visibility =
                            "hidden";
                        }}
                      />
                    ) : (
                      <Package size={28} />
                    )}
                  </div>

                  <span>
                    <small>{p.categoria}</small>

                    <strong>{p.nombre}</strong>

                    <b>{moneda(p.precio)}</b>
                  </span>

                  <ChevronRight size={19} />
                </button>
              ))}
            </div>
          </aside>
        )}
      </section>

      {/* IMAGEN AMPLIADA */}

      {ampliada && imagen && (
        <div
          className="pd5-lightbox"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setAmpliada(false);
            }
          }}
        >
          <button
            type="button"
            aria-label="Cerrar imagen ampliada"
            onClick={() => setAmpliada(false)}
          >
            <X size={24} />
          </button>

          <img
            src={imagen}
            alt={`Vista ampliada de ${producto.nombre}`}
          />

          <p>{producto.nombre}</p>
        </div>
      )}
    </div>
  );
}
