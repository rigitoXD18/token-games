import { createPortal } from "react-dom";
import { X, MessageCircle, Package, History } from "lucide-react";
import ComprobantesPedido from "./ComprobantesPedido.jsx";

// Combo vendido: cabecera con su precio y ahorro, y debajo sus productos.
// Un mismo producto puede venir en dos filas por el reparto al centavo;
// aquí se agrupan para mostrarlo una sola vez.
function ComboDelPedido({ combo, productos }) {
  const componentes = [];
  for (const p of productos.filter(p => String(p.pedido_combo_id) === String(combo.id))) {
    const existente = componentes.find(c => String(c.producto_id) === String(p.producto_id));
    if (existente) {
      existente.cantidad += p.cantidad;
      existente.subtotal += Number(p.subtotal);
    } else {
      componentes.push({ ...p, subtotal: Number(p.subtotal) });
    }
  }
  return <>
    <tr style={{background:"rgba(121, 68, 245, .10)"}}>
      <td><strong>Combo: {combo.combo_nombre}</strong>
        {Number(combo.ahorro) > 0 && <small style={{display:"block",opacity:.8}}>
          Precio normal ${Number(combo.precio_normal_unitario).toFixed(2)} · ahorro ${Number(combo.ahorro).toFixed(2)}
        </small>}
      </td>
      <td>{combo.cantidad}</td>
      <td>${Number(combo.precio_unitario).toFixed(2)}</td>
      <td>${Number(combo.subtotal).toFixed(2)}</td>
    </tr>
    {componentes.map(c => <tr key={`${combo.id}-${c.producto_id}`} style={{opacity:.8}}>
      <td style={{paddingLeft:28}}>↳ {c.producto_nombre}</td>
      <td>{c.cantidad}</td>
      <td>${(c.subtotal / c.cantidad).toFixed(2)}</td>
      <td>${c.subtotal.toFixed(2)}</td>
    </tr>)}
  </>;
}

const METODOS = { efectivo: "Efectivo", transferencia: "Transferencia", deposito: "Depósito", tarjeta: "Tarjeta", otro: "Otro" };

export default function DetallePedido({ detalle, cargando, error, cerrar, contactar, alVerificarPago }) {
  if (!detalle && !cargando && !error) return null;
  return createPortal(
    <div className="detalle-overlay" onClick={cerrar}>
      <div className="detalle-modal" role="dialog" aria-modal="true" aria-labelledby="titulo-detalle" onClick={e=>e.stopPropagation()} style={{maxHeight:"90vh",overflowY:"auto"}}>
        <div className="detalle-encabezado">
          <div><span>TOKEN GAMES</span><h2 id="titulo-detalle">Detalle del pedido</h2></div>
          <button type="button" aria-label="Cerrar" onClick={cerrar}><X size={24}/></button>
        </div>
        {cargando && <p>Cargando información...</p>}
        {error && <p role="alert">{error}</p>}
        {detalle && <>
          <div className="detalle-datos">
            <p><strong>Código:</strong> {detalle.codigo}</p>
            <p><strong>Estado:</strong> {detalle.estado}</p>
            <p><strong>Pago:</strong> {detalle.estado_pago || "pendiente"}</p>
            <p><strong>Cliente:</strong> {detalle.cliente_nombre}</p>
            <p><strong>Teléfono:</strong> {detalle.cliente_telefono}</p>
            <p><strong>Fecha:</strong> {new Date(detalle.creado_en).toLocaleString("es-EC")}</p>
            {detalle.observaciones && <p><strong>Observaciones:</strong> {detalle.observaciones}</p>}
          </div>
          <h3 className="detalle-subtitulo"><Package size={20}/> Productos solicitados</h3>
          <div className="detalle-tabla-contenedor"><table className="admin-tabla">
            <thead><tr><th>Producto</th><th>Cantidad</th><th>Precio</th><th>Subtotal</th></tr></thead>
            <tbody>{(detalle.productos || []).filter(p => !p.pedido_combo_id).map((p,i) => <tr key={i}>
              <td>{p.producto_nombre}</td><td>{p.cantidad}</td>
              <td>${Number(p.precio_unitario).toFixed(2)}</td><td>${Number(p.subtotal).toFixed(2)}</td>
            </tr>)}
            {(detalle.combos || []).map(combo => <ComboDelPedido key={`combo-${combo.id}`} combo={combo} productos={detalle.productos || []}/>)}
            </tbody>
          </table></div>
          {(detalle.combos || []).length > 0 && (
            <p style={{fontSize:12,opacity:.75,margin:"8px 0 0"}}>
              El precio de cada combo se reparte entre sus productos para inventario, costos y reportes.
            </p>
          )}
          <div className="detalle-total"><span>Total del pedido</span><strong>${Number(detalle.total).toFixed(2)}</strong></div>
          <ComprobantesPedido key={detalle.id} pedido={detalle} onActualizado={alVerificarPago}/>
          {(detalle.auditoria_pagos || []).length > 0 && <>
            <h3 className="detalle-subtitulo"><History size={20}/> Historial de pagos manuales</h3>
            <ul className="detalle-auditoria" style={{listStyle:"none",padding:0,margin:"0 0 16px",display:"grid",gap:8}}>
              {detalle.auditoria_pagos.map(a => <li key={a.id} style={{padding:"10px 12px",border:"1px solid rgba(255,255,255,.12)",borderRadius:10,fontSize:13}}>
                <strong>{a.estado_anterior} → {a.estado_nuevo}</strong>
                {a.metodo && <> · {METODOS[a.metodo] || a.metodo}</>}
                {a.referencia && <> · Ref. {a.referencia}</>}
                <span style={{display:"block",opacity:.75,marginTop:3}}>
                  {new Date(a.creado_en).toLocaleString("es-EC")} · {a.administrador_usuario}
                </span>
                {a.motivo && <span style={{display:"block",marginTop:4}}>{a.motivo}</span>}
              </li>)}
            </ul>
          </>}
          <button className="detalle-whatsapp" type="button" onClick={()=>contactar(detalle)}><MessageCircle size={20}/> Contactar por WhatsApp</button>
        </>}
      </div>
    </div>, document.body
  );
}