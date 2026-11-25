// Rutas de la aplicación compatibles con cualquier subcarpeta de despliegue.
// En local, BASE_URL es "/" (BASE vacío). En GitHub Pages es "/token-games/".
const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

// Ruta lógica de la app (sin la subcarpeta), por ejemplo "/admin" o "/seguimiento".
export function rutaActual() {
  const ruta = window.location.pathname.replace(/\/+$/, "");
  if (BASE && ruta.startsWith(BASE)) {
    return ruta.slice(BASE.length) || "/";
  }
  return ruta;
}

// Convierte una ruta lógica en una URL válida para el despliegue actual.
export function urlRuta(ruta) {
  return `${BASE}${ruta}`;
}
