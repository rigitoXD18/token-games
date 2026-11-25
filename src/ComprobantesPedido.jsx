import { useCallback, useEffect, useMemo, useState } from "react";
import API from "./apiConfig.js";
import { confirmar } from "./tienda/avisos.js";

const MAX_BYTES = 5 * 1024 * 1024;
const ORIGEN_API = String(API).replace(/\/+$/, "");

const USD = (n) =>
  Number(n || 0).toLocaleString("es-EC", {
    style: "currency",
    currency: "USD",
  });

async function leerRespuesta(respuesta) {
  const tipo = respuesta.headers.get("content-type") || "";
  if (!tipo.includes("application/json")) {
    throw new Error(
      `El backend respondió ${respuesta.status} con contenido no JSON. ` +
        "Comprueba que la ruta de comprobantes esté publicada en Render."
    );
  }
  const datos = await respuesta.json();
  if (!respuesta.ok) {
    if (respuesta.status === 401) throw new Error("La sesión ha expirado. Inicia sesión nuevamente.");
    if (respuesta.status === 404) {
      throw new Error(datos.mensaje || "Ruta o pedido no encontrado (404). Revisa el backend de Render.");
    }
    throw new Error(datos.mensaje || `Error del servidor (${respuesta.status})`);
  }
  return datos;
}

// Props esperadas:
// pedido = { id, total, estado_pago } (el componente no altera el pedido directamente)
// onActualizado = función opcional que recarga el detalle del pedido
export default function ComprobantesPedido({ pedido, onActualizado }) {
  const pedidoId = pedido?.id;
  const total = Number(pedido?.total || 0);
  const ruta = useMemo(
    () => `${ORIGEN_API}/api/admin/pedidos/${encodeURIComponent(pedidoId || "")}/comprobantes`,
    [pedidoId]
  );

  const [lista, setLista] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [metodo, setMetodo] = useState("transferencia");
  const [monto, setMonto] = useState(total ? total.toFixed(2) : "");
  const [banco, setBanco] = useState("");
  const [referencia, setReferencia] = useState("");
  const [fecha, setFecha] = useState(new Date().toLocaleDateString("en-CA"));
  const [observaciones, setObservaciones] = useState("");
  const [archivo, setArchivo] = useState(null);

  useEffect(() => {
    setMonto(total ? total.toFixed(2) : "");
  }, [total, pedidoId]);

  const cargar = useCallback(async () => {
    if (!pedidoId) return;
    setCargando(true);
    setError("");
    try {
      const respuesta = await fetch(ruta, { credentials: "include", cache: "no-store" });
      const datos = await leerRespuesta(respuesta);
      if (!Array.isArray(datos)) throw new Error("Formato inesperado al consultar comprobantes.");
      setLista(datos);
    } catch (e) {
      setError(e.message || "No se pudieron cargar los comprobantes.");
    } finally {
      setCargando(false);
    }
  }, [pedidoId, ruta]);

  useEffect(() => { cargar(); }, [cargar]);

  async function adjuntar(evento) {
    evento.preventDefault();
    if (!archivo) return setError("Selecciona una imagen o PDF.");
    if (archivo.size > MAX_BYTES) return setError("El archivo supera el límite de 5 MB.");
    if (!(Number(monto) > 0)) return setError("Ingresa un monto válido.");
    if (pedido?.estado === "cancelado") return setError("No se permiten comprobantes para pedidos cancelados.");

    const datos = new FormData();
    datos.append("archivo", archivo);
    datos.append("metodo_pago", metodo);
    datos.append("monto", Number(monto).toFixed(2));
    datos.append("banco", banco.trim());
    datos.append("referencia", referencia.trim());
    datos.append("fecha_transferencia", fecha || "");
    datos.append("observaciones", observaciones.trim());

    setGuardando(true);
    setError("");
    setAviso("");
    try {
      const respuesta = await fetch(ruta, {
        method: "POST",
        credentials: "include",
        body: datos, // No fijar Content-Type: el navegador añade el boundary multipart.
      });
      const resultado = await leerRespuesta(respuesta);
      setAviso(resultado.mensaje || "Respaldo guardado para revisión.");
      setArchivo(null);
      setReferencia("");
      setObservaciones("");
      const campo = document.getElementById(`archivo-comprobante-${pedidoId}`);
      if (campo) campo.value = "";
      await cargar();
      onActualizado?.();
    } catch (e) {
      setError(e.message || "No se pudo adjuntar el archivo.");
    } finally {
      setGuardando(false);
    }
  }

  async function descargar(comprobante) {
    setError("");
    try {
      const respuesta = await fetch(
        `${ruta}/${encodeURIComponent(comprobante.id)}/archivo`,
        { credentials: "include", cache: "no-store" }
      );
      if (!respuesta.ok) {
        await leerRespuesta(respuesta);
        return;
      }
      const blob = await respuesta.blob();
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement("a");
      const ext = comprobante.archivo_tipo === "application/pdf" ? "pdf" : "webp";
      enlace.href = url;
      enlace.download = `comprobante-${comprobante.id}.${ext}`;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(e.message || "No se pudo descargar el comprobante.");
    }
  }

  async function actualizarEstado(comprobante, estado) {
    const accion = estado === "verificado" ? "VERIFICAR el ingreso real del dinero" : "RECHAZAR el comprobante";
    const seguro = await confirmar({
      titulo: `¿Confirmas que deseas ${accion}?`,
      texto: estado === "verificado"
        ? "El pedido quedará como pagado. Esta acción no se puede deshacer desde este módulo."
        : "El cliente deberá enviar un nuevo comprobante. Esta acción no se puede deshacer desde este módulo.",
      aceptar: estado === "verificado" ? "Verificar" : "Rechazar",
      peligro: estado !== "verificado"
    });
    if (!seguro) return;
    setError("");
    setAviso("");
    try {
      const respuesta = await fetch(
        `${ruta}/${encodeURIComponent(comprobante.id)}/estado`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ estado }),
        }
      );
      const datos = await leerRespuesta(respuesta);
      setAviso(datos.mensaje || "Comprobante actualizado.");
      await cargar();
      onActualizado?.();
    } catch (e) {
      setError(e.message || "No se pudo cambiar el estado.");
    }
  }

  if (!pedidoId) return <p>Selecciona un pedido para consultar los comprobantes.</p>;

  const estiloCampo = { width: "100%", padding: "10px", color: "#fff", background: "#0c0e1d", border: "1px solid #4c3573", borderRadius: 8 };
  const boton = { padding: "10px 14px", borderRadius: 9, border: "1px solid #7038f4", color: "#fff", background: "#450aab", cursor: "pointer" };
  const label = { display: "grid", gap: 6, fontSize: 13 };

  return (
    <section style={{ display: "grid", gap: 18, color: "#fff" }}>
      <div>
        <h3 style={{ marginBottom: 4 }}>Respaldos de transferencia</h3>
        <p style={{ opacity: 0.7, margin: 0 }}>Pedido #{pedidoId} · Total {USD(total)} · Pago: {pedido?.estado_pago || "pendiente"}</p>
      </div>
      {error && <div role="alert" style={{ color: "#d4dbf7", background: "#3a245f", padding: 12, borderRadius: 8 }}>{error}</div>}
      {aviso && <div role="status" style={{ color: "#ddffe8", background: "#17422f", padding: 12, borderRadius: 8 }}>{aviso}</div>}

      <form onSubmit={adjuntar} style={{ display: "grid", gap: 12 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
          <label style={label}>Método de pago
            <select style={estiloCampo} value={metodo} onChange={e => setMetodo(e.target.value)}>
              <option value="transferencia">Transferencia</option>
              <option value="deposito">Depósito</option>
            </select>
          </label>
          <label style={label}>Monto (USD)
            <input required style={estiloCampo} type="number" min="0.01" step="0.01" value={monto} onChange={e => setMonto(e.target.value)} />
          </label>
          <label style={label}>Banco
            <input style={estiloCampo} maxLength={100} value={banco} onChange={e => setBanco(e.target.value)} placeholder="Ej. Banco Pichincha" />
          </label>
          <label style={label}>Referencia
            <input style={estiloCampo} maxLength={100} value={referencia} onChange={e => setReferencia(e.target.value)} placeholder="N.º de transacción" />
          </label>
          <label style={label}>Fecha de transferencia
            <input style={estiloCampo} type="date" value={fecha} onChange={e => setFecha(e.target.value)} />
          </label>
          <label style={label}>Archivo (máximo 5 MB)
            <input id={`archivo-comprobante-${pedidoId}`} style={estiloCampo} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e => setArchivo(e.target.files?.[0] || null)} />
          </label>
        </div>
        <label style={label}>Observaciones
          <textarea style={estiloCampo} maxLength={4000} value={observaciones} onChange={e => setObservaciones(e.target.value)} rows={2} />
        </label>
        <button type="submit" disabled={guardando || !archivo} style={boton}>
          {guardando ? "Guardando..." : "Adjuntar respaldo (pendiente de verificación)"}
        </button>
      </form>

      <div style={{ borderTop: "1px solid #4c3573", paddingTop: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <h4>Comprobantes registrados</h4>
          <button type="button" onClick={cargar} disabled={cargando} style={boton}>Actualizar</button>
        </div>
        {cargando ? <p>Cargando comprobantes...</p> : lista.length === 0 ? <p>Aún no hay comprobantes asociados a este pedido.</p> : (
          <div style={{ display: "grid", gap: 10 }}>
            {lista.map(comprobante => (
              <div key={comprobante.id} style={{ border: "1px solid #4c3573", borderRadius: 10, padding: 14 }}>
                <div><strong>#{comprobante.id}</strong> · {USD(comprobante.monto)} · {comprobante.estado || "pendiente"}</div>
                <div style={{ opacity: 0.8, fontSize: 13 }}>{comprobante.banco || "Sin banco"} · {comprobante.referencia || "Sin referencia"} · {comprobante.fecha_transferencia || "Sin fecha"}</div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                  <button type="button" style={boton} onClick={() => descargar(comprobante)}>Descargar respaldo</button>
                  {comprobante.estado === "pendiente" && pedido?.estado_pago !== "pagado" && (
                    <button type="button" style={boton} onClick={() => actualizarEstado(comprobante, "verificado")}>Verificar pago recibido</button>
                  )}
                  {comprobante.estado === "pendiente" && (
                    <button type="button" style={boton} onClick={() => actualizarEstado(comprobante, "rechazado")}>Rechazar</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
