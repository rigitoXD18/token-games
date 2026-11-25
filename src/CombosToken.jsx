import { useEffect, useRef, useState } from "react";
import {
  X,
  Plus,
  Minus,
  Package,
  ArrowRight,
  ShoppingBag,
  Sparkles,
  ShieldCheck
} from "lucide-react";
import API from "./apiConfig.js";
import "./CombosToken.css";

// ============================================
// AUXILIARES
// ============================================

const ETIQUETAS = {
  combo_especial: "Combo especial",
  oferta: "Oferta",
  nuevo: "Nuevo",
  mas_vendido: "Más vendido"
};

const formato = new Intl.NumberFormat("es-EC", {
  style: "currency",
  currency: "USD"
});

function moneda(valor) {
  return formato.format(Number(valor) || 0);
}

function urlImagen(imagen) {
  if (typeof imagen !== "string") return null;
  const valor = imagen.trim();

  if (/^\/uploads\/productos\/[a-zA-Z0-9_-]+\.webp$/i.test(valor)) {
    return `${API}${valor}`;
  }

  if (/^https:\/\/[^\s]+$/i.test(valor)) {
    return valor;
  }

  return null;
}

function etiquetaDe(combo) {
  return ETIQUETAS[combo.etiqueta] || "Combo especial";
}

function totalPiezas(combo) {
  return combo.componentes.reduce((suma, c) => suma + c.cantidad, 0);
}

// Imagen del combo o collage con las fotografías de sus productos.
function MediaCombo({ combo, grande = false }) {
  const [fallo, setFallo] = useState(false);
  const imagen = urlImagen(combo.imagen);

  if (imagen && !fallo) {
    return (
      <img
        className="cbp-media-img"
        src={imagen}
        alt={`Combo ${combo.nombre}`}
        loading={grande ? "eager" : "lazy"}
        decoding="async"
        onError={() => setFallo(true)}
      />
    );
  }

  const fotos = combo.componentes
    .map((c) => ({ ...c, url: urlImagen(c.imagen) }))
    .filter((c) => c.url)
    .slice(0, 3);

  if (!fotos.length) {
    return (
      <div className="cbp-media-vacia" aria-hidden="true">
        <Package size={grande ? 46 : 34} strokeWidth={1.3} />
        <span>{totalPiezas(combo)} piezas · pack gamer</span>
      </div>
    );
  }

  return (
    <div className={`cbp-collage cbp-collage-${fotos.length}`} aria-hidden="true">
      {fotos.map((foto) => (
        <img
          key={foto.producto_id}
          src={foto.url}
          alt=""
          loading="lazy"
          decoding="async"
        />
      ))}
    </div>
  );
}

// ============================================
// DETALLE DEL COMBO (MODAL)
// ============================================

function DetalleCombo({ combo, maximo, onCerrar, onAgregar }) {
  const panelRef = useRef(null);
  const cerrarRef = useRef(null);
  const onCerrarRef = useRef(onCerrar);
  const [cantidad, setCantidad] = useState(1);

  useEffect(() => {
    onCerrarRef.current = onCerrar;
  }, [onCerrar]);

  useEffect(() => {
    const overflowAnterior = document.body.style.overflow;
    const focoAnterior = document.activeElement;

    document.body.style.overflow = "hidden";
    cerrarRef.current?.focus();

    function teclado(evento) {
      if (evento.key === "Escape") {
        evento.preventDefault();
        onCerrarRef.current?.();
        return;
      }

      if (evento.key !== "Tab" || !panelRef.current) return;

      const elementos = [
        ...panelRef.current.querySelectorAll("button:not(:disabled), a[href]")
      ].filter((el) => el.getClientRects().length > 0);

      if (!elementos.length) return;

      const primero = elementos[0];
      const ultimo = elementos[elementos.length - 1];

      if (evento.shiftKey && document.activeElement === primero) {
        evento.preventDefault();
        ultimo.focus();
      } else if (!evento.shiftKey && document.activeElement === ultimo) {
        evento.preventDefault();
        primero.focus();
      }
    }

    document.addEventListener("keydown", teclado);

    return () => {
      document.body.style.overflow = overflowAnterior;
      document.removeEventListener("keydown", teclado);
      if (focoAnterior?.isConnected) focoAnterior.focus();
    };
  }, []);

  const tope = Math.max(0, maximo);
  const cantidadValida = Math.min(Math.max(1, cantidad), Math.max(1, tope));
  const tituloId = `cbp-detalle-${combo.id}`;

  return (
    <div
      className="cbp-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCerrar();
      }}
    >
      <div
        ref={panelRef}
        className="cbp-detalle"
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
      >
        <button
          ref={cerrarRef}
          type="button"
          className="cbp-detalle-cerrar"
          aria-label="Cerrar detalle del combo"
          onClick={onCerrar}
        >
          <X size={22} />
        </button>

        <div className="cbp-detalle-media">
          <MediaCombo combo={combo} grande />
          <span className="cbp-cinta">{etiquetaDe(combo)}</span>
          {combo.porcentaje_ahorro > 0 && (
            <span className="cbp-sello">
              <small>Ahorra</small>
              {Math.round(combo.porcentaje_ahorro)}%
            </span>
          )}
        </div>

        <div className="cbp-detalle-info">
          <span className="cbp-kicker">
            Combo TOKEN GAMES · {totalPiezas(combo)} piezas
          </span>

          <h3 id={tituloId}>{combo.nombre}</h3>

          {combo.descripcion && (
            <p className="cbp-detalle-desc">{combo.descripcion}</p>
          )}

          <div className="cbp-detalle-lista-titulo">Lo que incluye</div>

          <ul className="cbp-detalle-lista">
            {combo.componentes.map((c) => {
              const foto = urlImagen(c.imagen);

              return (
                <li key={c.producto_id}>
                  <span className="cbp-detalle-thumb">
                    {foto ? (
                      <img src={foto} alt="" loading="lazy" />
                    ) : (
                      <Package size={18} />
                    )}
                  </span>
                  <span className="cbp-detalle-nombre">
                    <strong>{c.nombre}</strong>
                    <small>
                      {c.cantidad} × {moneda(c.precio)}
                    </small>
                  </span>
                  <span className="cbp-detalle-valor">
                    {moneda(c.cantidad * c.precio)}
                  </span>
                </li>
              );
            })}
          </ul>

          <dl className="cbp-desglose">
            <div>
              <dt>Por separado</dt>
              <dd><del>{moneda(combo.precio_normal)}</del></dd>
            </div>
            <div>
              <dt>Precio del combo</dt>
              <dd className="cbp-desglose-precio">{moneda(combo.precio_promocional)}</dd>
            </div>
            {combo.ahorro > 0 && (
              <div className="cbp-desglose-ahorro">
                <dt>Tu ahorro</dt>
                <dd>{moneda(combo.ahorro)}</dd>
              </div>
            )}
          </dl>

          {combo.disponibles <= 3 && (
            <p className="cbp-escasez" role="status">
              Últimas {combo.disponibles}{" "}
              {combo.disponibles === 1 ? "unidad disponible" : "unidades disponibles"}
            </p>
          )}

          <div className="cbp-detalle-compra">
            <div className="cbp-cantidad" aria-label="Cantidad de combos">
              <button
                type="button"
                aria-label="Quitar un combo"
                disabled={cantidadValida <= 1}
                onClick={() => setCantidad(cantidadValida - 1)}
              >
                <Minus size={15} />
              </button>
              <span aria-live="polite">{cantidadValida}</span>
              <button
                type="button"
                aria-label="Añadir un combo"
                disabled={cantidadValida >= tope}
                onClick={() => setCantidad(cantidadValida + 1)}
              >
                <Plus size={15} />
              </button>
            </div>

            <button
              type="button"
              className="cbp-btn cbp-btn-principal"
              disabled={tope < 1}
              onClick={() => onAgregar(combo, cantidadValida)}
            >
              {tope < 1 ? "Ya tienes el máximo" : (
                <>
                  Agregar al carrito
                  <ShoppingBag size={17} />
                </>
              )}
            </button>
          </div>

          <p className="cbp-detalle-nota">
            <ShieldCheck size={14} />
            Pack verificado · Precio confirmado al registrar tu pedido
          </p>
        </div>
      </div>
    </div>
  );
}

// ============================================
// SECCIÓN PÚBLICA
// ============================================

export default function CombosToken({
  combos = [],
  cargando = false,
  maximoCombo,
  onAgregar
}) {
  const [seleccionado, setSeleccionado] = useState(null);

  // Otras partes de la tienda (p. ej. la ficha de un producto) pueden
  // pedir abrir un combo concreto.
  useEffect(() => {
    function abrir(evento) {
      if (evento.detail?.id != null) setSeleccionado(evento.detail.id);
    }

    window.addEventListener("token:abrir-combo", abrir);
    return () => window.removeEventListener("token:abrir-combo", abrir);
  }, []);

  if (!cargando && combos.length === 0) {
    return null;
  }

  const comboActivo = seleccionado
    ? combos.find((c) => c.id === seleccionado)
    : null;

  return (
    <section id="combos" className="cbp-seccion" aria-labelledby="cbp-titulo">
      <div className="cbp-halo" aria-hidden="true" />

      <header className="cbp-encabezado">
        <div>
          <p className="cbp-eyebrow">
            <Sparkles size={13} />
            Bundles · Ahorra jugando
          </p>
          <h2 id="cbp-titulo">
            Combos <em>TOKEN GAMES</em>
            <span className="cbp-punto">.</span>
          </h2>
        </div>

        <div className="cbp-encabezado-lado">
          <p>
            Packs de juegos, accesorios y suscripciones que combinan perfecto,
            a un precio que no encontrarás por separado.
          </p>
          {!cargando && (
            <span className="cbp-contador">
              {String(combos.length).padStart(2, "0")}
              <small>{combos.length === 1 ? "combo disponible" : "combos disponibles"}</small>
            </span>
          )}
        </div>
      </header>

      <div className="cbp-rejilla" aria-busy={cargando}>
        {cargando &&
          [0, 1, 2].map((n) => (
            <div key={n} className="cbp-tarjeta cbp-esqueleto" aria-hidden="true">
              <div className="cbp-media" />
              <div className="cbp-cuerpo">
                <span />
                <span />
                <span />
              </div>
            </div>
          ))}

        {!cargando &&
          combos.map((combo, indice) => {
            const maximo = maximoCombo ? maximoCombo(combo) : combo.disponibles;
            const piezas = totalPiezas(combo);
            const visibles = combo.componentes.slice(0, 3);
            const restantes = combo.componentes.length - visibles.length;

            return (
              <article key={combo.id} className="cbp-tarjeta">
                <button
                  type="button"
                  className="cbp-media"
                  onClick={() => setSeleccionado(combo.id)}
                  aria-label={`Ver combo ${combo.nombre}`}
                >
                  <MediaCombo combo={combo} />
                  <span className="cbp-cinta">{etiquetaDe(combo)}</span>
                  {combo.porcentaje_ahorro > 0 && (
                    <span className="cbp-sello">
                      <small>Ahorra</small>
                      {Math.round(combo.porcentaje_ahorro)}%
                    </span>
                  )}
                  <span className="cbp-indice" aria-hidden="true">
                    {String(indice + 1).padStart(2, "0")}
                  </span>
                </button>

                <div className="cbp-cuerpo">
                  <span className="cbp-kicker">
                    {piezas} piezas · {combo.componentes.length} productos
                  </span>

                  <h3>{combo.nombre}</h3>

                  {combo.descripcion && (
                    <p className="cbp-desc">{combo.descripcion}</p>
                  )}

                  <ul className="cbp-incluye" aria-label="Productos incluidos">
                    {visibles.map((c) => (
                      <li key={c.producto_id}>
                        <span>{c.cantidad}×</span>
                        {c.nombre}
                      </li>
                    ))}
                    {restantes > 0 && (
                      <li className="cbp-incluye-mas">
                        + {restantes} {restantes === 1 ? "producto más" : "productos más"}
                      </li>
                    )}
                  </ul>

                  <div className="cbp-precios">
                    {combo.ahorro > 0 && (
                      <del aria-label={`Precio normal ${moneda(combo.precio_normal)}`}>
                        {moneda(combo.precio_normal)}
                      </del>
                    )}
                    <strong>{moneda(combo.precio_promocional)}</strong>
                  </div>

                  <div className="cbp-meta">
                    {combo.ahorro > 0 && (
                      <span className="cbp-ahorro">
                        Ahorras {moneda(combo.ahorro)}
                      </span>
                    )}
                    {combo.disponibles <= 3 && (
                      <span className="cbp-escasez">
                        {combo.disponibles === 1
                          ? "Última unidad"
                          : `Últimas ${combo.disponibles}`}
                      </span>
                    )}
                  </div>

                  <div className="cbp-acciones">
                    <button
                      type="button"
                      className="cbp-btn cbp-btn-fantasma"
                      onClick={() => setSeleccionado(combo.id)}
                    >
                      Ver combo
                    </button>
                    <button
                      type="button"
                      className="cbp-btn cbp-btn-principal"
                      disabled={maximo < 1}
                      onClick={() => onAgregar(combo, 1)}
                    >
                      {maximo < 1 ? "Sin unidades" : (
                        <>
                          Agregar
                          <ArrowRight size={16} />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
      </div>

      {comboActivo && (
        <DetalleCombo
          combo={comboActivo}
          maximo={maximoCombo ? maximoCombo(comboActivo) : comboActivo.disponibles}
          onCerrar={() => setSeleccionado(null)}
          onAgregar={(combo, cantidad) => {
            setSeleccionado(null);
            onAgregar(combo, cantidad);
          }}
        />
      )}
    </section>
  );
}
