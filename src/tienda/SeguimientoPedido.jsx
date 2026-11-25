import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Search, ShieldCheck, MessageCircle, Clock, Check, X, Package } from "lucide-react";
import API from "../apiConfig.js";
import { WHATSAPP_COMERCIAL } from "../configComercial.js";
import AnfitrionMascota from "./AnfitrionMascota.jsx";
import "./seguimiento.css";

// ============================================================
// Seguimiento privado de pedidos (/seguimiento).
// El cliente escribe su código y los últimos 4 dígitos de su
// teléfono. El servidor solo devuelve el estado, nunca nombre,
// teléfono ni costos. Bit es el anfitrión de esta página.
// ============================================================

const PASOS = [
  { id: "pendiente", titulo: "Registrado", texto: "Recibimos tu pedido y reservamos tus productos." },
  { id: "confirmado", titulo: "Confirmado", texto: "Coordinamos contigo el pago y la entrega." },
  { id: "enviado", titulo: "En camino", texto: "Tu pedido físico va en camino o tu código digital ya fue enviado." },
  { id: "entregado", titulo: "Entregado", texto: "¡Disfrútalo! Gracias por confiar en TOKEN GAMES." }
];

const PAGO = {
  pendiente: "Pendiente de pago",
  pagado: "Pago verificado"
};

const COMPROBANTE = {
  pendiente: "Comprobante recibido · en revisión",
  verificado: "Comprobante verificado",
  rechazado: "Comprobante rechazado · escríbenos por WhatsApp"
};

const MOTIVOS = {
  reserva_vencida: "La reserva venció sin recibir el pago y los productos volvieron al catálogo.",
  administrador: "El pedido fue cancelado por nuestro equipo."
};

function dinero(valor) {
  return new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(Number(valor) || 0);
}

function fecha(valor) {
  if (!valor) return "";
  return new Intl.DateTimeFormat("es-EC", { dateStyle: "medium", timeStyle: "short" }).format(new Date(valor));
}

function codigoInicial() {
  try {
    const valor = new URLSearchParams(window.location.search).get("codigo") || "";
    return /^PED-[A-Z0-9-]{4,30}$/i.test(valor) ? valor.toUpperCase() : "";
  } catch {
    return "";
  }
}

export default function SeguimientoPedido() {
  const [codigo, setCodigo] = useState(codigoInicial);
  const [digitos, setDigitos] = useState("");
  const [estado, setEstado] = useState("inicial"); // inicial | buscando | listo | error
  const [mensaje, setMensaje] = useState("");
  const [pedido, setPedido] = useState(null);
  const refDigitos = useRef(null);
  const refResultado = useRef(null);

  useEffect(() => {
    document.title = "Seguimiento de pedido · TOKEN GAMES";
    if (codigo) refDigitos.current?.focus();
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (estado === "listo") refResultado.current?.focus();
  }, [estado]);

  async function consultar(evento) {
    evento.preventDefault();
    const codigoLimpio = codigo.trim().toUpperCase();

    if (!/^PED-[A-Z0-9-]{4,30}$/.test(codigoLimpio)) {
      setEstado("error");
      setMensaje("Revisa el código: empieza con PED- (por ejemplo PED-1A2B3C4D-123).");
      return;
    }
    if (!/^\d{4}$/.test(digitos)) {
      setEstado("error");
      setMensaje("Escribe los últimos 4 dígitos del teléfono con el que hiciste el pedido.");
      return;
    }

    setEstado("buscando");
    setMensaje("");

    try {
      const respuesta = await fetch(`${API}/api/pedidos/seguimiento`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codigo: codigoLimpio, telefono4: digitos })
      });
      const datos = await respuesta.json().catch(() => ({}));

      if (!respuesta.ok) {
        setPedido(null);
        setEstado("error");
        setMensaje(
          respuesta.status === 404
            ? "No encontramos un pedido con ese código y esos dígitos. Revisa ambos datos."
            : respuesta.status === 429
              ? "Hiciste demasiadas consultas. Espera unos minutos e inténtalo de nuevo."
              : datos.mensaje || "No pudimos consultar tu pedido. Inténtalo más tarde."
        );
        return;
      }

      setPedido(datos);
      setEstado("listo");
    } catch {
      setPedido(null);
      setEstado("error");
      setMensaje("No pudimos conectar con la tienda. Revisa tu conexión e inténtalo de nuevo.");
    }
  }

  const cancelado = pedido?.estado === "cancelado";
  const indiceActual = pedido ? PASOS.findIndex((paso) => paso.id === pedido.estado) : -1;
  const enlaceAyuda = `https://wa.me/${WHATSAPP_COMERCIAL}?text=${encodeURIComponent(
    pedido ? `Hola TOKEN GAMES, quiero consultar mi pedido ${pedido.codigo}.` : "Hola TOKEN GAMES, necesito ayuda con mi pedido."
  )}`;

  return (
    <main className="sg-pagina">
      <div className="sg-contenedor">
        <a className="sg-volver" href="/"><ArrowLeft size={18} /> Volver a la tienda</a>

        <header className="sg-encabezado">
          <span className="sg-sello"><ShieldCheck size={18} /> CONSULTA SEGURA</span>
          <h1>¿Dónde está <span>tu pedido?</span></h1>
          <p>Solo necesitas tu código de pedido y los últimos 4 dígitos de tu teléfono.</p>
        </header>

        <AnfitrionMascota mascota="bit" titulo="Tu consulta es segura" compacto>
          No mostramos tu nombre ni tu teléfono. Solo el estado de tu compra.
        </AnfitrionMascota>

        <form className="sg-formulario" onSubmit={consultar} noValidate>
          <label>
            <span>Código del pedido</span>
            <input
              className="pn-input"
              type="text"
              inputMode="text"
              autoComplete="off"
              spellCheck="false"
              placeholder="PED-XXXXXXXX-XXX"
              maxLength={34}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.toUpperCase())}
            />
          </label>
          <label>
            <span>Últimos 4 dígitos del teléfono</span>
            <input
              ref={refDigitos}
              className="pn-input"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="0000"
              maxLength={4}
              value={digitos}
              onChange={(e) => setDigitos(e.target.value.replace(/\D/g, "").slice(0, 4))}
            />
          </label>
          <button className="sg-boton" type="submit" disabled={estado === "buscando"}>
            <Search size={18} />
            {estado === "buscando" ? "Consultando…" : "Consultar pedido"}
          </button>
        </form>

        {estado === "error" && (
          <p className="sg-error" role="alert">{mensaje}</p>
        )}

        {estado === "listo" && pedido && (
          <section className="sg-resultado" ref={refResultado} tabIndex={-1} aria-label={`Pedido ${pedido.codigo}`}>
            <div className="sg-resultado-cabecera">
              <div>
                <small>Pedido</small>
                <strong>{pedido.codigo}</strong>
              </div>
              <span>Registrado el {fecha(pedido.creado_en)}</span>
            </div>

            {cancelado ? (
              <div className="sg-cancelado">
                <X size={20} />
                <div>
                  <strong>Pedido cancelado</strong>
                  <p>{MOTIVOS[pedido.motivo_cancelacion] || "Este pedido fue cancelado."}</p>
                </div>
              </div>
            ) : (
              <ol className="sg-linea">
                {PASOS.map((paso, indice) => {
                  const clase = indice < indiceActual ? "hecho" : indice === indiceActual ? "actual" : "";
                  return (
                    <li key={paso.id} className={clase} aria-current={indice === indiceActual ? "step" : undefined}>
                      <span className="sg-punto">{indice <= indiceActual ? <Check size={14} /> : indice + 1}</span>
                      <div>
                        <strong>{paso.titulo}</strong>
                        <p>{paso.texto}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}

            <div className="sg-estados">
              <span className={`sg-chip ${pedido.estado_pago === "pagado" ? "ok" : ""}`}>
                {PAGO[pedido.estado_pago] || pedido.estado_pago}
              </span>
              {pedido.comprobante_estado && (
                <span className={`sg-chip ${pedido.comprobante_estado === "verificado" ? "ok" : pedido.comprobante_estado === "rechazado" ? "mal" : ""}`}>
                  {COMPROBANTE[pedido.comprobante_estado] || pedido.comprobante_estado}
                </span>
              )}
            </div>

            {pedido.reserva_vence_en && !cancelado && (
              <div className="sg-reserva">
                <Clock size={18} />
                <p>
                  Tus productos están reservados hasta el <strong>{fecha(pedido.reserva_vence_en)}</strong>.
                  Si no recibimos el pago antes, la reserva se libera automáticamente.
                </p>
              </div>
            )}

            <div className="sg-articulos">
              <h2><Package size={17} /> Tu pedido</h2>
              <ul>
                {(pedido.combos || []).map((item) => (
                  <li key={`c-${item.nombre}`}><span className="sg-insignia">Combo</span> {item.cantidad} × {item.nombre}</li>
                ))}
                {(pedido.productos || []).map((item) => (
                  <li key={`p-${item.nombre}`}>{item.cantidad} × {item.nombre}</li>
                ))}
              </ul>
              <dl>
                <div><dt>Subtotal</dt><dd>{dinero(pedido.subtotal)}</dd></div>
                {Number(pedido.descuento) > 0 && (
                  <div><dt>Descuento</dt><dd>−{dinero(pedido.descuento)}</dd></div>
                )}
                <div className="sg-total"><dt>Total</dt><dd>{dinero(pedido.total)}</dd></div>
              </dl>
            </div>
          </section>
        )}

        <a className="sg-ayuda" href={enlaceAyuda} target="_blank" rel="noopener noreferrer">
          <MessageCircle size={18} /> ¿Dudas con tu pedido? Escríbenos por WhatsApp
        </a>
      </div>
    </main>
  );
}
