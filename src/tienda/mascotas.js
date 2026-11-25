// Ilustraciones originales de Nova y Bit (public/mascotas) con versiones
// reducidas del MISMO dibujo (128, 320 y 640 px). Con srcSet + sizes el
// navegador descarga solo el tamaño que necesita (de 150 KB a 4–31 KB).
//
//   <img src={MASCOTAS.nova} srcSet={srcSetMascota("nova")} sizes="64px" … />

import { urlRuta } from "../rutas.js";

export const MASCOTAS = {
  nova: urlRuta("/mascotas/nova.webp"),
  bit: urlRuta("/mascotas/bit.webp")
};

export function srcSetMascota(nombre) {
  return [128, 320, 640]
    .map((ancho) => `${urlRuta(`/mascotas/${nombre}-${ancho}.webp`)} ${ancho}w`)
    .concat(`${urlRuta(`/mascotas/${nombre}.webp`)} 1254w`)
    .join(", ");
}
