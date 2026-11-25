import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import "./DialogoPago.css";

// ============================================================
// Cambio manual del estado de pago (panel → Pedidos).
// Pide cómo se cobró (o por qué se revierte) y lo envía al
// servidor, que lo guarda en auditoria_pagos.
// ============================================================

const METODOS = [
  ["efectivo", "Efectivo"],
  ["transferencia", "Transferencia (sin comprobante subido)"],
  ["deposito", "Depósito"],
  ["tarjeta", "Tarjeta"],
  ["otro", "Otro (descríbelo en el motivo)"]
];

export default function DialogoPago({ pedido, nuevoEstado, onCancelar, onConfirmar }) {
  const pagar = nuevoEstado === "pagado";
  const [metodo, setMetodo] = useState("efectivo");
  const [referencia, setReferencia] = useState("");
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const primerCampo = useRef(null);

  useEffect(() => {
    const anterior = document.activeElement;
    primerCampo.current?.focus();
    function teclado(evento) {
      if (evento.key === "Escape") {
        evento.stopPropagation();
        onCancelar();
      }
    }
    document.addEventListener("keydown", teclado, true);
    return () => {
      document.removeEventListener("keydown", teclado, true);
      anterior?.focus?.();
    };
  }, [onCancelar]);

  const motivoObligatorio = !pagar || metodo === "otro";

  async function enviar(evento) {
    evento.preventDefault();
    if (motivoObligatorio && motivo.trim().length < 5) {
      setError(pagar ? "Describe el método de cobro (mínimo 5 caracteres)." : "Explica por qué se revierte el pago (mínimo 5 caracteres).");
      return;
    }
    setEnviando(true);
    setError("");
    try {
      await onConfirmar(
        pagar
          ? { estado_pago: "pagado", metodo, referencia: referencia.trim() || null, motivo: motivo.trim() || null }
          : { estado_pago: "pendiente", motivo: motivo.trim() }
      );
    } catch (e) {
      setError(e.message || "No se pudo actualizar el pago.");
      setEnviando(false);
    }
  }

  return createPortal(
    <div className="dpago-fondo" onClick={onCancelar}>
      <form
        className="dpago-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dpago-titulo"
        onClick={(e) => e.stopPropagation()}
        onSubmit={enviar}
      >
        <div className="dpago-cabecera">
          <h2 id="dpago-titulo">{pagar ? "Registrar pago" : "Revertir pago"}</h2>
          <button type="button" aria-label="Cerrar" onClick={onCancelar}><X size={20} /></button>
        </div>

        <p className="dpago-resumen">
          Pedido <strong>{pedido.codigo}</strong> · Total <strong>${Number(pedido.total).toFixed(2)}</strong>
        </p>

        {pagar ? (
          <>
            <label>
              <span>¿Cómo se cobró?</span>
              <select ref={primerCampo} value={metodo} onChange={(e) => { setMetodo(e.target.value); setError(""); }}>
                {METODOS.map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
              </select>
            </label>
            <label>
              <span>Referencia (opcional)</span>
              <input
                type="text"
                maxLength={120}
                placeholder="N.º de transacción, recibo…"
                value={referencia}
                onChange={(e) => setReferencia(e.target.value)}
              />
            </label>
            <p className="dpago-nota">
              Si el cliente subió un comprobante, verifícalo desde el detalle del pedido en lugar de marcarlo aquí.
            </p>
          </>
        ) : (
          <p className="dpago-nota dpago-alerta">
            El pedido volverá a «pendiente de pago». Si no hay comprobante, no se cancelará solo:
            un administrador ya intervino en su pago.
          </p>
        )}

        <label>
          <span>Motivo{motivoObligatorio ? "" : " (opcional)"}</span>
          <textarea
            ref={pagar ? undefined : primerCampo}
            rows={3}
            maxLength={500}
            placeholder={pagar ? "Ej.: pagó en efectivo al recibir" : "Ej.: la transferencia fue devuelta por el banco"}
            value={motivo}
            onChange={(e) => { setMotivo(e.target.value); setError(""); }}
          />
        </label>

        {error && <p className="dpago-error" role="alert">{error}</p>}

        <div className="dpago-acciones">
          <button type="button" className="dpago-secundario" onClick={onCancelar} disabled={enviando}>Cancelar</button>
          <button type="submit" className={pagar ? "dpago-primario" : "dpago-primario dpago-peligro"} disabled={enviando}>
            {enviando ? "Guardando…" : pagar ? "Registrar pago" : "Revertir a pendiente"}
          </button>
        </div>
        <small className="dpago-pie">Quedará registrado en el historial del pedido con tu usuario.</small>
      </form>
    </div>,
    document.body
  );
}
