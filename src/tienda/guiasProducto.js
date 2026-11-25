// ============================================================
// TOKEN GAMES — Guías de activación, uso y soporte por categoría.
//
// Contenido general e informativo. Para editar el texto: modificar este
// archivo (en una fase posterior puede pasar a la base de datos y
// editarse desde el panel).
// ============================================================

export const AVISO_GENERAL =
  "¿Algo no funciona? Escríbenos por WhatsApp con tu código de pedido y lo resolvemos contigo.";

export const RECORDATORIO_BIENESTAR =
  "Antes de comprar, confirma la plataforma y la región de tu cuenta.";

const GUIAS = {
  videojuegos: {
    uso: [
      "Verifica la plataforma (PlayStation, Xbox, Nintendo o PC) y la región indicada en la ficha.",
      "Juego digital: recibirás un código por WhatsApp o correo; canjéalo en la tienda oficial de tu consola o launcher.",
      "Juego físico: inserta el disco o cartucho y descarga la actualización inicial antes de jugar.",
      "Revisa el espacio libre de tu consola: algunos títulos superan los 100 GB."
    ],
    cuidado: [
      "No compartas tu código con nadie antes de canjearlo.",
      "Guarda la captura del código hasta confirmar que se activó en tu cuenta.",
      "Discos y cartuchos: guárdalos en su caja y lejos del calor y la humedad.",
      "Si el código muestra error, no lo intentes muchas veces: escríbenos y lo revisamos."
    ]
  },

  consolas: {
    uso: [
      "Conecta la consola por HDMI y sigue el asistente de configuración inicial.",
      "Crea o inicia sesión en tu cuenta de la plataforma para descargar juegos.",
      "Instala la última actualización del sistema antes de jugar.",
      "Activa los controles parentales si la usarán menores de edad."
    ],
    cuidado: [
      "Colócala en un lugar ventilado, sin obstruir las rejillas de aire.",
      "Límpiala con un paño seco y sin químicos.",
      "Conserva la caja y la factura: las necesitarás para la garantía.",
      "Usa un regulador de voltaje para protegerla de picos eléctricos."
    ]
  },

  streaming: {
    uso: [
      "Recibirás los datos de acceso o la activación de tu plan por WhatsApp o correo.",
      "Entra desde la app oficial del servicio en tu TV, celular o computadora.",
      "Si tu plan es de perfil, usa solo el perfil asignado y no cambies la contraseña.",
      "Anota la fecha de vencimiento para renovar a tiempo y no perder tu lista."
    ],
    cuidado: [
      "No compartas los datos de acceso fuera de tu perfil.",
      "Si el servicio te pide verificación o deja de funcionar, avísanos antes de hacer cambios.",
      "Renueva con TOKEN GAMES para conservar el mismo perfil y tu historial.",
      "Nunca te pediremos la contraseña de tus cuentas personales."
    ]
  },

  "gift cards": {
    uso: [
      "Elige la tarjeta de la misma región que tu cuenta (por ejemplo, EE. UU.).",
      "Canjea el código en la sección «Canjear código» de la tienda oficial.",
      "El saldo se acredita al instante y puedes usarlo en juegos, DLC o suscripciones.",
      "¿Es un regalo? Te enviamos el código listo para reenviar."
    ],
    cuidado: [
      "Trata el código como dinero en efectivo: no lo publiques ni lo compartas.",
      "Un código canjeado no se puede devolver ni transferir a otra cuenta.",
      "Guarda la captura del código hasta confirmar el saldo.",
      "Desconfía de quien te pida el código para «verificarlo»."
    ]
  },

  accesorios: {
    uso: [
      "Revisa la compatibilidad con tu consola o PC indicada en la ficha.",
      "Carga por completo los mandos y audífonos inalámbricos antes del primer uso.",
      "Actualiza el firmware desde la app del fabricante cuando esté disponible.",
      "Configura la sensibilidad, los botones y el audio a tu gusto."
    ],
    cuidado: [
      "Límpialos con un paño seco o ligeramente húmedo, nunca sumergidos.",
      "Enrolla los cables sin doblarlos en ángulos cerrados.",
      "Guárdalos lejos del sol directo y de la humedad.",
      "Conserva el empaque y la factura para la garantía."
    ]
  }
};

function clave(categoria) {
  return String(categoria || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

// Devuelve la guía de la categoría (o la de accesorios como genérica).
export function guiaPorCategoria(categoria) {
  return GUIAS[clave(categoria)] || GUIAS.accesorios;
}
