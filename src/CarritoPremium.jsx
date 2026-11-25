import { srcSetMascota } from "./tienda/mascotas.js";
import { urlRuta } from "./rutas.js";

import {
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";
import {
  X,
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  Package,
  ArrowRight,
  ShieldCheck,
  MessageCircle,
  Truck,
  ShoppingCart,
  Check
} from "lucide-react";
import CuponCarrito from "./CuponCarrito.jsx";
import AnfitrionMascota from "./tienda/AnfitrionMascota.jsx";
import "./CarritoPremium.css";
import "./EnvioGratisCarrito.css";
import API from "./apiConfig.js";

// ============================================
// IMÁGENES
// ============================================
function obtenerImagen(imagen) {
  if (
    typeof imagen !== "string" ||
    !/^\/uploads\/productos\/[a-zA-Z0-9-]+\.webp$/.test(
      imagen
    )
  ) {
    return null;
  }
  return `${API}${imagen}`;
}
// ============================================
// FORMATO DE MONEDA
// ============================================
function formatoMoneda(valor) {
  return new Intl.NumberFormat("es-EC", {
    style: "currency",
    currency: "USD"
  }).format(Number(valor || 0));
}
// ============================================
// COMPONENTE PRINCIPAL
// ============================================
export default function CarritoPremium({
  abierto,
  onCerrar,
  productos = [],
  cantidad = 0,
  total = 0,
  cliente,
  setCliente,
  cargando = false,
  error = null,
  procesandoPedido = false,
  cambiarCantidad,
  vaciarCarrito,
  pedirPorWhatsApp,
  codigoCupon = "",
  setCodigoCupon,
  promocion,
  setPromocion,
  firmaCarrito = "",
  combos = [],
  cambiarCantidadCombo,
  maximoCombo,
  unidadesEnCombos,
  conflictosStock = [],
  sugerenciaCombo = null,
  cambiarPorCombo,
  aceptaCondiciones = false,
  setAceptaCondiciones,
  pedidoConfirmado = null,
  onCerrarConfirmacion
}) {
  const [cuponAbierto, setCuponAbierto] = useState(Boolean(codigoCupon));
  const hayArticulos = productos.length > 0 || combos.length > 0;

  const panelRef = useRef(null);
  const cerrarRef = useRef(null);
  // Evitamos reiniciar el efecto del modal
  // en cada renderizado.
  const onCerrarRef = useRef(onCerrar);
  onCerrarRef.current = onCerrar;
  // ============================================
  // GUARDAR PROMOCIÓN CON FIRMA DEL CARRITO
  // ============================================
  const guardarPromocion = useCallback(
    (resultado) => {
      if (!resultado) {
        setPromocion(null);
        return;
      }
      setPromocion({
        ...resultado,
        firmaCarrito
      });
    },
    [setPromocion, firmaCarrito]
  );
  // ============================================
  // COMPROBAR QUE EL CUPÓN ESTÉ VIGENTE
  // PARA ESTE CARRITO
  // ============================================
  const promocionVigente = Boolean(
    promocion &&
    promocion.codigo ===
      codigoCupon.trim().toUpperCase() &&
    promocion.firmaCarrito === firmaCarrito
  );
  const descuentoMostrar = promocionVigente
    ? Number(promocion.descuento)
    : 0;
  const totalFinalVisual = promocionVigente
    ? Number(promocion.total)
    : Number(total);

  // La promoción se calcula sobre el total de productos después de descuentos.
  // El servidor debe validar la misma regla al registrar el pedido.
  const UMBRAL_ENVIO = 35;
  const baseEnvio = Math.max(0, Number(totalFinalVisual) || 0);
  const faltanteEnvio = Math.max(0, UMBRAL_ENVIO - baseEnvio);
  const envioGratis = hayArticulos && faltanteEnvio < 0.005;
  const avanceEnvio = Math.min(100, (baseEnvio / UMBRAL_ENVIO) * 100);
  // ============================================
  // DATOS DEL CLIENTE
  // ============================================
  const clienteValido = Boolean(
    typeof cliente?.nombre === "string" &&
    cliente.nombre.trim().length >= 2 &&
    typeof cliente?.telefono === "string" &&
    /^\+?[0-9\s-]{7,25}$/.test(
      cliente.telefono.trim()
    )
  );
  const cuponPendiente =
    Boolean(codigoCupon.trim()) &&
    !promocionVigente;
  const puedeConfirmar =
    !cargando &&
    !error &&
    !procesandoPedido &&
    hayArticulos &&
    conflictosStock.length === 0 &&
    clienteValido &&
    aceptaCondiciones &&
    !cuponPendiente;

  // Pasos de la compra: 1 selección · 2 datos · 3 confirmar.
  const pasos = [
    { id: "cp6-paso-seleccion", texto: "Tu selección", hecho: hayArticulos && conflictosStock.length === 0 },
    { id: "cp6-paso-datos", texto: "Tus datos", hecho: clienteValido },
    { id: "cp6-paso-confirmar", texto: "Confirmar", hecho: aceptaCondiciones && clienteValido }
  ];
  const pasoActual = pasos.findIndex((p) => !p.hecho);
  // ============================================
  // MODAL Y CONTROL DE TECLADO
  // ============================================
  useEffect(() => {
    if (!abierto) return;
    const overflowAnterior =
      document.body.style.overflow;
    const focoAnterior =
      document.activeElement;
    document.body.style.overflow = "hidden";
    cerrarRef.current?.focus();
    function manejarTeclado(evento) {
      if (evento.key === "Escape") {
        evento.preventDefault();
        onCerrarRef.current?.();
        return;
      }
      if (
        evento.key !== "Tab" ||
        !panelRef.current
      ) {
        return;
      }
      const elementos = [
        ...panelRef.current.querySelectorAll(
          'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href]'
        )
      ].filter(
        (elemento) =>
          elemento.getClientRects().length > 0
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
    document.addEventListener(
      "keydown",
      manejarTeclado
    );
    return () => {
      document.body.style.overflow =
        overflowAnterior;
      document.removeEventListener(
        "keydown",
        manejarTeclado
      );
      if (focoAnterior?.isConnected) {
        focoAnterior.focus();
      }
    };
  }, [abierto]);
  // Todos los hooks están antes del return.
  if (!abierto) return null;
  return (
    <div
      className="cp6-overlay"
      onMouseDown={(evento) => {
        if (
          evento.target ===
          evento.currentTarget
        ) {
          onCerrar();
        }
      }}
    >
      <aside
        ref={panelRef}
        className="cp6-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Carrito de compras TOKEN GAMES"
      >
        {/* ==================================
            ENCABEZADO
        ================================== */}
        <div className="cp6-header">
          <div className="cp6-header-info">
            <span className="cp6-eyebrow">
              TOKEN GAMES / CHECKOUT
            </span>
            <h2>
              Tu selección<span>.</span>
            </h2>
            <p>
              {cantidad}{" "}
              {cantidad === 1
                ? "producto"
                : "productos"}{" "}
              en tu carrito
            </p>
          </div>
          <button
            ref={cerrarRef}
            type="button"
            className="cp6-cerrar"
            aria-label="Cerrar carrito"
            onClick={onCerrar}
          >
            <X size={22} />
          </button>
        </div>
        {/* ==================================
            CONTENIDO
        ================================== */}
        <div className="cp6-contenido">
          {cargando && (
            <p className="cp6-mensaje">
              Cargando tu selección...
            </p>
          )}
          {error && (
            <p className="cp6-mensaje" role="alert">
              No se pudo cargar el catálogo.
              Comprueba la conexión con el servidor.
            </p>
          )}
          {/* PEDIDO REGISTRADO: confirmación + WhatsApp */}
          {pedidoConfirmado && !hayArticulos && (
            <div className="cp6-confirmado" role="status" aria-live="polite">
              <div className="cp6-confirmado-mascotas" aria-hidden="true">
                <img src={urlRuta("/mascotas/nova.webp")} srcSet={srcSetMascota("nova")} sizes="96px" alt="" width="1254" height="1254" />
                <img src={urlRuta("/mascotas/bit.webp")} srcSet={srcSetMascota("bit")} sizes="96px" alt="" width="1254" height="1254" />
              </div>
              <span className="cp6-confirmado-etiqueta">Pedido registrado</span>
              <h3>¡Gracias! Tu pedido está reservado.</h3>
              <p className="cp6-confirmado-codigo">
                Código <strong>{pedidoConfirmado.codigo}</strong>
              </p>

              <dl className="cp6-confirmado-resumen">
                <div><dt>Subtotal</dt><dd>{formatoMoneda(pedidoConfirmado.subtotal)}</dd></div>
                {pedidoConfirmado.descuento > 0 && (
                  <div>
                    <dt>Descuento{pedidoConfirmado.cupon ? ` (${pedidoConfirmado.cupon})` : ""}</dt>
                    <dd>−{formatoMoneda(pedidoConfirmado.descuento)}</dd>
                  </div>
                )}
                <div className="cp6-confirmado-total"><dt>Total</dt><dd>{formatoMoneda(pedidoConfirmado.total)}</dd></div>
              </dl>

              <p>
                Último paso: escríbenos por WhatsApp para coordinar el pago y la entrega.
                Los productos digitales llegan en minutos. El mensaje ya va listo con tu código.
              </p>

              <a
                className="cp6-confirmar cp6-confirmado-whatsapp"
                href={pedidoConfirmado.enlaceWhatsApp}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle size={19} />
                ABRIR WHATSAPP
                <ArrowRight size={18} />
              </a>

              <button
                type="button"
                className="cp6-confirmado-seguir"
                onClick={() => {
                  onCerrarConfirmacion?.();
                  onCerrar();
                }}
              >
                Seguir explorando
              </button>

              {pedidoConfirmado.reservaVenceEn && (
                <p className="cp6-confirmado-reserva">
                  Reservamos tus productos durante {pedidoConfirmado.reservaHoras || 48} horas
                  (hasta el {new Intl.DateTimeFormat("es-EC", { dateStyle: "medium", timeStyle: "short" }).format(new Date(pedidoConfirmado.reservaVenceEn))}).
                  Si no recibimos el pago, la reserva se libera sola.
                </p>
              )}

              <a
                className="cp6-confirmado-consultar"
                href={`/seguimiento?codigo=${encodeURIComponent(pedidoConfirmado.codigo)}`}
              >
                Consultar mi pedido
              </a>

              <small>Guarda tu código: lo necesitarás para consultar tu pedido.</small>
            </div>
          )}

          {/* CARRITO VACÍO */}
          {!cargando && !hayArticulos && !pedidoConfirmado && (
            <div className="cp6-vacio">
              <div className="cp6-vacio-icono">
                <ShoppingBag
                  size={43}
                  strokeWidth={1.4}
                />
              </div>
              <h3>
                Tu inventario está vacío.
                ¡Equípate!
              </h3>
              <p>
                Explora el catálogo y añade
                juegos, consolas o suscripciones.
              </p>
              <button
                type="button"
                className="cp6-explorar"
                onClick={() => {
                  onCerrar();
                  requestAnimationFrame(() => {
                    document
                      .getElementById("productos")
                      ?.scrollIntoView({
                        behavior: "smooth"
                      });
                  });
                }}
              >
                EXPLORAR CATÁLOGO
                <ArrowRight size={18} />
              </button>
            </div>
          )}
          {/* CARRITO CON PRODUCTOS */}
          {hayArticulos && (
            <>
              {/* PASOS DE LA COMPRA */}
              <ol className="cp6-pasos" aria-label="Pasos de la compra">
                {pasos.map((paso, i) => (
                  <li
                    key={paso.id}
                    className={paso.hecho ? "hecho" : i === pasoActual ? "actual" : ""}
                    aria-current={i === pasoActual ? "step" : undefined}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        document.getElementById(paso.id)?.scrollIntoView({ behavior: "smooth", block: "start" })
                      }
                    >
                      <span className="cp6-paso-numero" aria-hidden="true">
                        {paso.hecho ? <Check size={13} /> : i + 1}
                      </span>
                      {paso.texto}
                    </button>
                  </li>
                ))}
              </ol>

              <span id="cp6-paso-seleccion" className="cp6-ancla" />

              {conflictosStock.length > 0 && (
                <div className="cp6-stock-alerta" role="alert">
                  <strong>Stock insuficiente</strong>
                  <ul>
                    {conflictosStock.map((c) => (
                      <li key={c.id}>
                        {c.nombre}: pides {c.unidades}, disponibles {c.stock}
                      </li>
                    ))}
                  </ul>
                  <span>Ajusta las cantidades para confirmar tu pedido.</span>
                </div>
              )}

              {/* SUGERENCIA: cambiar productos sueltos por un combo */}
              {sugerenciaCombo && conflictosStock.length === 0 && (
                <AnfitrionMascota
                  mascota="nova"
                  compacto
                  titulo={`Ahorra ${formatoMoneda(sugerenciaCombo.ahorro)}`}
                  accion={{
                    texto: "Cambiar por el combo",
                    alPulsar: () => cambiarPorCombo?.(sugerenciaCombo)
                  }}
                >
                  Ya tienes todo lo del combo «{sugerenciaCombo.nombre}».
                  Llévalo como combo y paga menos por lo mismo.
                </AnfitrionMascota>
              )}

              {/* LISTADO */}
              <div className="cp6-lista">
                {productos.map((producto) => {
                  const imagen = obtenerImagen(
                    producto.imagen
                  );
                  // Unidades ya incluidas en combos del carrito no se
                  // pueden volver a sumar como producto suelto.
                  const stock = Math.max(
                    0,
                    (Number(producto.stock) || 0) -
                      (unidadesEnCombos ? unidadesEnCombos(producto.id) : 0)
                  );
                  return (
                    <article
                      className="cp6-producto"
                      key={producto.id}
                    >
                      <div className="cp6-foto">
                        {imagen ? (
                          <img
                            src={imagen}
                            alt={producto.nombre}
                            loading="lazy"
                          />
                        ) : (
                          <Package size={30} />
                        )}
                      </div>
                      <div className="cp6-producto-info">
                        <small>
                          {producto.categoria}
                        </small>
                        <h3>{producto.nombre}</h3>
                        <strong>
                          {formatoMoneda(
                            producto.precio
                          )}
                        </strong>
                        <div className="cp6-producto-acciones">
                          <div className="cp6-cantidad">
                            <button
                              type="button"
                              aria-label={`Quitar una unidad de ${producto.nombre}`}
                              disabled={procesandoPedido}
                              onClick={() =>
                                cambiarCantidad(
                                  producto.id,
                                  -1
                                )
                              }
                            >
                              <Minus size={15} />
                            </button>
                            <span>
                              {producto.cantidad}
                            </span>
                            <button
                              type="button"
                              aria-label={`Añadir una unidad de ${producto.nombre}`}
                              disabled={
                                procesandoPedido ||
                                producto.cantidad >= stock
                              }
                              onClick={() =>
                                cambiarCantidad(
                                  producto.id,
                                  1
                                )
                              }
                            >
                              <Plus size={15} />
                            </button>
                          </div>
                          <button
                            type="button"
                            className="cp6-eliminar"
                            disabled={procesandoPedido}
                            aria-label={`Eliminar ${producto.nombre} del carrito`}
                            onClick={() =>
                              cambiarCantidad(
                                producto.id,
                                -producto.cantidad
                              )
                            }
                          >
                            <Trash2 size={17} />
                          </button>
                        </div>
                        <p className="cp6-subtotal-item">
                          Subtotal:{" "}
                          {formatoMoneda(
                            Number(producto.precio) *
                              producto.cantidad
                          )}
                        </p>
                      </div>
                    </article>
                  );
                })}

                {/* COMBOS TOKEN GAMES */}
                {combos.map((combo) => {
                  const imagen =
                    obtenerImagen(combo.imagen) ||
                    obtenerImagen(
                      combo.componentes.find((c) => obtenerImagen(c.imagen))?.imagen
                    );
                  const puedeSumar =
                    !maximoCombo || maximoCombo(combo) > 0;

                  return (
                    <article
                      className="cp6-producto cp6-combo"
                      key={`combo-${combo.id}`}
                    >
                      <div className="cp6-foto">
                        {imagen ? (
                          <img
                            src={imagen}
                            alt={`Combo ${combo.nombre}`}
                            loading="lazy"
                          />
                        ) : (
                          <Package size={30} />
                        )}
                        <span className="cp6-combo-insignia">Combo</span>
                      </div>
                      <div className="cp6-producto-info">
                        <small>Combo TOKEN GAMES</small>
                        <h3>{combo.nombre}</h3>
                        <strong className="cp6-combo-precio">
                          {combo.ahorro > 0 && (
                            <del>{formatoMoneda(combo.precio_normal)}</del>
                          )}
                          {formatoMoneda(combo.precio_promocional)}
                        </strong>
                        <details className="cp6-combo-incluye">
                          <summary>
                            Incluye {combo.componentes.length} productos
                          </summary>
                          <ul>
                            {combo.componentes.map((c) => (
                              <li key={c.producto_id}>
                                <span>{c.cantidad}×</span> {c.nombre}
                              </li>
                            ))}
                          </ul>
                        </details>
                        <div className="cp6-producto-acciones">
                          <div className="cp6-cantidad">
                            <button
                              type="button"
                              aria-label={`Quitar un combo ${combo.nombre}`}
                              disabled={procesandoPedido}
                              onClick={() => cambiarCantidadCombo(combo.id, -1)}
                            >
                              <Minus size={15} />
                            </button>
                            <span>{combo.cantidad}</span>
                            <button
                              type="button"
                              aria-label={`Añadir un combo ${combo.nombre}`}
                              disabled={procesandoPedido || !puedeSumar}
                              onClick={() => cambiarCantidadCombo(combo.id, 1)}
                            >
                              <Plus size={15} />
                            </button>
                          </div>
                          <button
                            type="button"
                            className="cp6-eliminar"
                            disabled={procesandoPedido}
                            aria-label={`Eliminar el combo ${combo.nombre} del carrito`}
                            onClick={() =>
                              cambiarCantidadCombo(combo.id, -combo.cantidad)
                            }
                          >
                            <Trash2 size={17} />
                          </button>
                        </div>
                        <p className="cp6-subtotal-item">
                          Subtotal:{" "}
                          {formatoMoneda(
                            Number(combo.precio_promocional) * combo.cantidad
                          )}
                          {combo.ahorro > 0 && (
                            <span className="cp6-combo-ahorro">
                              {" "}· Ahorras {formatoMoneda(combo.ahorro * combo.cantidad)}
                            </span>
                          )}
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
              <button
                type="button"
                className="cp6-vaciar"
                disabled={procesandoPedido}
                onClick={vaciarCarrito}
              >
                <Trash2 size={15} />
                Vaciar carrito
              </button>
              {/* ==================================
                  CUPÓN V10 CORREGIDO
              ================================== */}
              {/* El cupón se pliega para simplificar la compra. */}
              <button
                type="button"
                className="cp6-cupon-toggle"
                aria-expanded={cuponAbierto || Boolean(codigoCupon)}
                aria-controls="cp6-cupon"
                onClick={() => setCuponAbierto((v) => !v)}
              >
                <span>¿Tienes un cupón?</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>

              <div id="cp6-cupon" hidden={!(cuponAbierto || Boolean(codigoCupon))}>
              <CuponCarrito
                productos={productos}
                combos={combos}
                subtotal={total}
                firmaCarrito={firmaCarrito}
                cupon={codigoCupon}
                setCupon={setCodigoCupon}
                promocion={
                  promocionVigente
                    ? promocion
                    : null
                }
                setPromocion={guardarPromocion}
                disabled={
                  cargando ||
                  Boolean(error) ||
                  procesandoPedido
                }
              />
              </div>
              {/* ==================================
                  DATOS DEL CLIENTE
              ================================== */}
              <section
                id="cp6-paso-datos"
                className="cp6-cliente"
                aria-labelledby="cp6-datos-titulo"
              >
                <div className="cp6-seccion-titulo">
                  <ShoppingCart size={18} />
                  <h3 id="cp6-datos-titulo">
                    DATOS DEL PEDIDO
                  </h3>
                </div>
                <label htmlFor="cp6-nombre">
                  Nombre completo
                </label>
                <input
                  id="cp6-nombre"
                  type="text"
                  autoComplete="name"
                  maxLength={150}
                  placeholder="¿Cómo te llamas?"
                  value={cliente?.nombre || ""}
                  disabled={procesandoPedido}
                  onChange={(e) =>
                    setCliente((anterior) => ({
                      ...anterior,
                      nombre: e.target.value
                    }))
                  }
                />
                <label htmlFor="cp6-telefono">
                  Teléfono de contacto
                </label>
                <input
                  id="cp6-telefono"
                  type="tel"
                  autoComplete="tel"
                  maxLength={25}
                  placeholder="0991234567"
                  value={cliente?.telefono || ""}
                  disabled={procesandoPedido}
                  onChange={(e) =>
                    setCliente((anterior) => ({
                      ...anterior,
                      telefono: e.target.value
                    }))
                  }
                />
                <p className="cp6-privacidad">
                  <ShieldCheck size={15} />
                  Tus datos se utilizarán para
                  coordinar tu pedido.
                </p>

                {/* Aceptación real de condiciones (antes, una ventana emergente).
                    Aceptar las condiciones no equivale a consentir publicidad. */}
                <label id="cp6-paso-confirmar" className="cp6-condiciones">
                  <input
                    type="checkbox"
                    checked={aceptaCondiciones}
                    disabled={procesandoPedido}
                    onChange={(e) => setAceptaCondiciones?.(e.target.checked)}
                  />
                  <span>
                    He leído y acepto los{" "}
                    <a href={urlRuta("/politicas")} target="_blank" rel="noopener noreferrer">
                      términos de compra y la política de privacidad
                    </a>
                    .
                  </span>
                </label>
              </section>
              {/* ==================================
                  RESUMEN FINAL
              ================================== */}
              <section className="pc-cart-envio" aria-label="Promoción de envío nacional">
                <div className="pc-cart-envio-top">
                  <Truck size={20} aria-hidden="true" />
                  <span>TOKEN GAMES · ENVÍO NACIONAL</span>
                </div>
                {cuponPendiente ? (
                  <p role="status">Valida tu cupón para calcular si alcanzas el envío gratis.</p>
                ) : envioGratis ? (
                  <p role="status" className="pc-cart-envio-logrado">
                    ¡Desbloqueaste el envío GRATIS a nivel nacional!
                  </p>
                ) : (
                  <p role="status">
                    Te faltan <strong>{formatoMoneda(faltanteEnvio)}</strong> en productos
                    para disfrutar del envío GRATIS en Ecuador.
                  </p>
                )}
                <div
                  className="pc-cart-envio-barra"
                  role="progressbar"
                  aria-label="Avance hacia envío gratis"
                  aria-valuemin={0}
                  aria-valuemax={35}
                  aria-valuenow={Math.min(35, Number(baseEnvio.toFixed(2)))}
                >
                  <span style={{ width: `${avanceEnvio}%` }} />
                </div>
                <small>En compras desde $35, después de descuentos. Sujeto a confirmación del pedido.</small>
              </section>

              <div className="cp6-checkout">
                <div className="cp6-total-final">
                  <span>
                    TOTAL DE PRODUCTOS
                  </span>
                  <strong>
                    {formatoMoneda(
                      totalFinalVisual
                    )}
                  </strong>
                </div>
                {promocionVigente && (
                  <p className="cp6-ahorro">
                    ¡Ahorraste{" "}
                    {formatoMoneda(
                      descuentoMostrar
                    )}{" "}
                    con tu cupón!
                  </p>
                )}
                {cuponPendiente && (
                  <p
                    className="cp6-cupon-pendiente"
                    role="status"
                  >
                    Debes aplicar y validar
                    nuevamente el cupón.
                  </p>
                )}
                <button
                  type="button"
                  className="cp6-confirmar"
                  disabled={!puedeConfirmar}
                  onClick={pedirPorWhatsApp}
                >
                  {procesandoPedido ? (
                    "REGISTRANDO PEDIDO..."
                  ) : (
                    <>
                      CONFIRMAR PEDIDO
                      <ArrowRight size={19} />
                    </>
                  )}
                </button>
                {!clienteValido ? (
                  <p className="cp6-aviso">
                    Completa tu nombre y teléfono
                    para confirmar el pedido.
                  </p>
                ) : !aceptaCondiciones && (
                  <p className="cp6-aviso">
                    Marca la casilla de términos y privacidad
                    para confirmar el pedido.
                  </p>
                )}
                <p className="cp6-envio">
                  <Truck size={15} />
                  {cuponPendiente
                    ? "El envío se confirma tras validar el cupón."
                    : envioGratis
                      ? "Envío promocional gratis a nivel nacional. Se confirma con tu pedido."
                      : "Envío sujeto a coordinación y tarifa según destino."}
                </p>
                <p className="cp6-whatsapp">
                  <MessageCircle size={15} />
                  Después del registro podrás
                  comunicarte por WhatsApp.
                </p>
              </div>
            </>
          )}
        </div>
        {/* PIE DEL PANEL */}
        <div className="cp6-pie">
          <ShieldCheck size={15} />
          CÓDIGOS OFICIALES · PAGO SEGURO
        </div>
      </aside>
    </div>
  );
}
