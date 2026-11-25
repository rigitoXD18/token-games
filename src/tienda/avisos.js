// ============================================================
// Avisos y confirmaciones con la identidad TOKEN GAMES (lógica).
// Sustituyen a alert() y window.confirm() de la tienda.
//
//   avisar({ tipo, titulo, texto, accion: { texto, alPulsar } })
//   const ok = await confirmar({ titulo, texto, aceptar, cancelar })
//
// La interfaz está en AvisosToken.jsx (montado una vez en App.jsx).
// ============================================================

let estado = { avisos: [], confirmacion: null };
const oyentes = new Set();
let siguienteId = 1;

function emitir(cambio) {
  estado = { ...estado, ...cambio };
  oyentes.forEach((oyente) => oyente());
}

export function suscribir(oyente) {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}

export function obtenerEstado() {
  return estado;
}

export function cerrarAviso(id) {
  emitir({ avisos: estado.avisos.filter((a) => a.id !== id) });
}

export function avisar({ tipo = "info", titulo, texto = "", accion = null, duracion, ocultarConCarrito = false } = {}) {
  const id = siguienteId++;

  // Máximo 3 avisos visibles a la vez.
  emitir({ avisos: [...estado.avisos.slice(-2), { id, tipo, titulo, texto, accion, ocultarConCarrito }] });

  const ms = duracion ?? (tipo === "error" ? 7000 : 4200);
  setTimeout(() => cerrarAviso(id), ms);
  return id;
}

export function confirmar({
  titulo,
  texto = "",
  aceptar = "Aceptar",
  cancelar = "Cancelar",
  peligro = false
} = {}) {
  return new Promise((resolver) => {
    // Si hubiera otra confirmación abierta, se resuelve como cancelada.
    estado.confirmacion?.resolver(false);
    emitir({ confirmacion: { titulo, texto, aceptar, cancelar, peligro, resolver } });
  });
}

export function responderConfirmacion(valor) {
  const actual = estado.confirmacion;
  emitir({ confirmacion: null });
  actual?.resolver(valor);
}
