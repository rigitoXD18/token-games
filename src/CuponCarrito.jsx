
import {
  useEffect,
  useRef,
  useState
} from "react";

import {
  TicketPercent,
  CheckCircle2,
  XCircle,
  LoaderCircle,
  X
} from "lucide-react";

import "./CuponCarrito.css";
import API from "./apiConfig.js";

// ============================================
// FORMATO MONETARIO
// ============================================

function moneda(valor) {
  return new Intl.NumberFormat("es-EC", {
    style: "currency",
    currency: "USD"
  }).format(Number(valor || 0));
}

// ============================================
// COMPONENTE DE CUPONES V10
// ============================================

export default function CuponCarrito({
  productos = [],
  combos = [],
  subtotal = 0,
  firmaCarrito = "",
  cupon = "",
  setCupon,
  promocion,
  setPromocion,
  disabled = false
}) {
  const [validando, setValidando] =
    useState(false);

  const [mensaje, setMensaje] =
    useState("");

  const [tipoMensaje, setTipoMensaje] =
    useState("");

  // Número identificador de cada solicitud.
  const solicitudRef = useRef(0);

  // Guardar la firma anterior del carrito.
  const firmaAnteriorRef = useRef(firmaCarrito);

  // Referencia actual de la función de cambio
  // de promoción. Evita ejecutar efectos
  // cuando la función cambia de referencia.
  const setPromocionRef = useRef(setPromocion);

  setPromocionRef.current = setPromocion;

  // Mantener la firma actual disponible
  // para ignorar respuestas antiguas.
  const firmaActualRef = useRef(firmaCarrito);
  firmaActualRef.current = firmaCarrito;

  // ============================================
  // INVALIDAR PROMOCIÓN SI CAMBIA EL CARRITO
  // ============================================

  useEffect(() => {
    // En el primer montaje no borramos
    // una promoción que ya estaba aplicada.
    if (
      firmaAnteriorRef.current ===
      firmaCarrito
    ) {
      return;
    }

    firmaAnteriorRef.current = firmaCarrito;

    // Invalidar respuestas pendientes.
    solicitudRef.current += 1;

    setPromocionRef.current(null);

    setMensaje("");
    setTipoMensaje("");
    setValidando(false);
  }, [firmaCarrito]);

  // ============================================
  // COMPROBAR SI LA PROMOCIÓN CORRESPONDE
  // AL CÓDIGO Y CARRITO ACTUALES
  // ============================================

  const codigoNormalizado =
    cupon.trim().toUpperCase();

  const promocionVigente = Boolean(
    promocion &&
    promocion.codigo === codigoNormalizado &&
    promocion.firmaCarrito === firmaCarrito
  );

  const descuentoVisual = promocionVigente
    ? Number(promocion.descuento)
    : 0;

  const subtotalVisual = promocionVigente
    ? Number(promocion.subtotal)
    : Number(subtotal);

  const totalVisual = promocionVigente
    ? Number(promocion.total)
    : Number(subtotal);

  // ============================================
  // APLICAR CUPÓN
  // ============================================

  async function aplicarCupon(evento) {
    evento.preventDefault();

    if (
      validando ||
      disabled ||
      productos.length === 0
    ) {
      return;
    }

    const codigo =
      cupon.trim().toUpperCase();

    if (!codigo) {
      setMensaje(
        "Escribe un código promocional."
      );
      setTipoMensaje("error");
      return;
    }

    if (!/^[A-Z0-9_-]{3,50}$/.test(codigo)) {
      setMensaje(
        "El código debe contener entre 3 y 50 caracteres válidos."
      );
      setTipoMensaje("error");
      return;
    }

    const solicitudActual =
      ++solicitudRef.current;

    const firmaAlSolicitar =
      firmaActualRef.current;

    setValidando(true);
    setMensaje("");
    setTipoMensaje("");

    // Retiramos el descuento antiguo antes
    // de realizar una nueva comprobación.
    setPromocionRef.current(null);

    try {
      const respuesta = await fetch(
        `${API}/api/pedidos/validar-cupon`,
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json"
          },

          body: JSON.stringify({
            codigoCupon: codigo,

            productos: productos.map(
              (producto) => ({
                id: producto.id,
                cantidad: producto.cantidad
              })
            ),

            // Los cupones aplican solo a productos sueltos;
            // los combos se envían para calcular el total.
            ...(combos.length > 0 && {
              combos: combos.map((combo) => ({
                id: combo.id,
                cantidad: combo.cantidad
              }))
            })
          })
        }
      );

      // Intentamos leer el mensaje del backend
      // incluso cuando responde 400 o 409.
      const datos = await respuesta.json();

      // No aceptar respuestas anteriores si
      // el usuario cambió el carrito o cupón
      // mientras se validaba.
      if (
        solicitudActual !== solicitudRef.current ||
        firmaAlSolicitar !== firmaActualRef.current
      ) {
        return;
      }

      if (
        !respuesta.ok ||
        datos.valido !== true
      ) {
        throw new Error(
          datos.mensaje ||
          "El cupón no se pudo validar."
        );
      }

      const descuento =
        Number(datos.descuento);

      const subtotalConfirmado =
        Number(datos.subtotal);

      const totalConfirmado =
        Number(datos.total);

      if (
        !Number.isFinite(descuento) ||
        !Number.isFinite(subtotalConfirmado) ||
        !Number.isFinite(totalConfirmado) ||
        descuento < 0 ||
        totalConfirmado < 0
      ) {
        throw new Error(
          "El servidor devolvió importes inválidos."
        );
      }

      // Guardar el cupón normalizado.
      setCupon(datos.codigo);

      // La función que recibimos del carrito
      // agrega la firma de los productos.
      setPromocionRef.current({
        codigo: datos.codigo,
        subtotal: subtotalConfirmado,
        descuento,
        total: totalConfirmado
      });

      setMensaje(
        `¡Cupón ${datos.codigo} aplicado! Ahorras ${moneda(descuento)}.`
      );

      setTipoMensaje("exito");

    } catch (error) {
      if (
        solicitudActual !== solicitudRef.current ||
        firmaAlSolicitar !== firmaActualRef.current
      ) {
        return;
      }

      setPromocionRef.current(null);

      setMensaje(
        error.message ||
          "Error al validar el cupón."
      );

      setTipoMensaje("error");

    } finally {
      if (
        solicitudActual === solicitudRef.current
      ) {
        setValidando(false);
      }
    }
  }

  // ============================================
  // MODIFICAR CÓDIGO
  // ============================================

  function cambiarCodigo(valor) {
    // Cualquier modificación invalida
    // la promoción anterior.
    solicitudRef.current += 1;

    setCupon(valor.toUpperCase());

    setPromocionRef.current(null);

    setValidando(false);
    setMensaje("");
    setTipoMensaje("");
  }

  // ============================================
  // QUITAR CUPÓN
  // ============================================

  function quitarCupon() {
    solicitudRef.current += 1;

    setCupon("");
    setPromocionRef.current(null);

    setValidando(false);
    setMensaje("");
    setTipoMensaje("");
  }

  // ============================================
  // INTERFAZ
  // ============================================

  return (
    <section
      className="cc10-contenedor"
      aria-label="Cupón promocional y resumen de compra"
    >
      {/* ENCABEZADO */}

      <div className="cc10-cabecera">
        <TicketPercent size={19} />

        <div>
          <strong>
            ¿TIENES UN CUPÓN?
          </strong>

          <span>
            Activa un beneficio especial
          </span>
        </div>
      </div>

      {combos.length > 0 && (
        <p className="cc10-nota-combos" role="note">
          {productos.length === 0
            ? "Los cupones aplican solo a productos individuales. Tus combos ya incluyen su precio promocional."
            : "El cupón se aplica solo a los productos individuales; los combos mantienen su precio promocional."}
        </p>
      )}

      {/* FORMULARIO */}

      <form
        className="cc10-formulario"
        onSubmit={aplicarCupon}
      >
        <input
          type="text"
          value={cupon}
          maxLength={50}
          placeholder="CÓDIGO PROMOCIONAL"
          aria-label="Código promocional"
          autoComplete="off"
          disabled={disabled || validando}
          onChange={(evento) =>
            cambiarCodigo(
              evento.target.value
            )
          }
        />

        <button
          type="submit"
          disabled={
            disabled ||
            validando ||
            !codigoNormalizado ||
            productos.length === 0
          }
        >
          {validando ? (
            <>
              <LoaderCircle
                size={16}
                className="cc10-spinner"
              />
              VALIDANDO
            </>
          ) : promocionVigente ? (
            "APLICADO"
          ) : (
            "APLICAR"
          )}
        </button>
      </form>

      {/* QUITAR CÓDIGO */}

      {Boolean(cupon) && (
        <button
          type="button"
          className="cc10-limpiar"
          disabled={disabled}
          onClick={quitarCupon}
        >
          <X size={13} />
          Quitar código
        </button>
      )}

      {/* MENSAJES */}

      {mensaje && (
        <div
          className={
            tipoMensaje === "exito"
              ? "cc10-mensaje exito"
              : "cc10-mensaje error"
          }
          role="status"
        >
          {tipoMensaje === "exito" ? (
            <CheckCircle2 size={16} />
          ) : (
            <XCircle size={16} />
          )}

          <span>{mensaje}</span>
        </div>
      )}

      {/* DESCUENTO APLICADO */}

      {promocionVigente && (
        <div className="cc10-mensaje exito">
          <CheckCircle2 size={17} />

          <span>
            Descuento confirmado para
            los productos actuales.
          </span>
        </div>
      )}

      {/* RESUMEN */}

      <div className="cc10-resumen">
        <div className="cc10-fila">
          <span>
            Subtotal
          </span>

          <strong>
            {moneda(subtotalVisual)}
          </strong>
        </div>

        {promocionVigente && (
          <div className="cc10-fila descuento">
            <span>
              Descuento ({promocion.codigo})
            </span>

            <strong>
              -{moneda(descuentoVisual)}
            </strong>
          </div>
        )}

        <div className="cc10-total">
          <span>
            TOTAL DE PRODUCTOS
          </span>

          <strong>
            {moneda(totalVisual)}
          </strong>
        </div>

        <p className="cc10-nota">
          El cupón se verificará nuevamente
          al registrar el pedido.
          El envío se coordina por separado.
        </p>
      </div>
    </section>
  );
}
