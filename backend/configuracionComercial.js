/* global process */
// TOKEN GAMES — Configuración comercial del backend.
//
// El número de WhatsApp comercial se define con la variable de entorno
// WHATSAPP_TOKEN (solo dígitos, con código de país; ej. 593XXXXXXXXX).
//   - Producción (Render): Environment → WHATSAPP_TOKEN.
//   - Desarrollo local: backend/dev-local.js la toma de src/configComercial.js
//     (el mismo número público que muestra la tienda) si no está definida.
// No se usa ningún número por defecto: si falta, el catálogo PDF puede
// generarse igualmente sin código QR.

export function whatsappComercial() {
  const valor = String(process.env.WHATSAPP_TOKEN || "").replace(/[\s+-]/g, "");
  return /^[0-9]{10,15}$/.test(valor) ? valor : null;
}

// Presentación legible para pantallas: +593 98 647 2613
export function whatsappLegible(numero) {
  if (!numero) return null;
  const m = numero.match(/^(\d{3})(\d{2})(\d{3})(\d+)$/);
  return m ? `+${m[1]} ${m[2]} ${m[3]} ${m[4]}` : `+${numero}`;
}
