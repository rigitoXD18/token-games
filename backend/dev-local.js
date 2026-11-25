/* global process */
// TOKEN GAMES — Backend de DESARROLLO contra la base local de Docker.
//
// Uso (desde backend/):  npm run dev:local
//
// - Conecta solo a 127.0.0.1:5433 / token_local sin SSL.
// - No lee backend/.env: no puede alcanzar la base de Render.
// - Las fotografías se guardan en .local-db/almacen (ignorado por git).

import pg from "pg";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  DESTINO_LOCAL,
  ALMACEN_LOCAL,
  RAIZ_PROYECTO,
  prepararEntornoLocal,
  verificarBaseLocal,
  salir
} from "./conexionLocal.js";

const conexion = prepararEntornoLocal();

Object.assign(process.env, {
  NODE_ENV: "development",
  HOST: "127.0.0.1",
  PORT: "3001",
  FRONTEND_ORIGIN: "http://localhost:5173",
  // Secreto efímero: las sesiones de prueba se reinician con el servidor.
  SESSION_SECRET: randomBytes(32).toString("hex")
});

// WhatsApp comercial para el QR del catálogo PDF: si no se definió,
// se toma el número público ya usado por la tienda (src/configComercial.js).
if (!process.env.WHATSAPP_TOKEN) {
  try {
    const fuente = readFileSync(path.join(RAIZ_PROYECTO, "src", "configComercial.js"), "utf8");
    const numero = fuente.match(/WHATSAPP_COMERCIAL\s*=\s*"(\d{10,15})"/)?.[1];
    if (numero) process.env.WHATSAPP_TOKEN = numero;
  } catch {
    // Sin número: el catálogo se podrá generar sin código QR.
  }
}

// Verificar las variables que realmente usará el backend (no se asume
// que exista ni que se cargue ningún archivo .env/.env.local).
const esperado = {
  DB_HOST: "127.0.0.1",
  DB_PORT: "5433",
  DB_NAME: "token_local",
  DB_SSL: "false",
  NODE_ENV: "development",
  HOST: "127.0.0.1",
  PORT: "3001",
  FRONTEND_ORIGIN: "http://localhost:5173"
};

for (const [clave, valor] of Object.entries(esperado)) {
  if (process.env[clave] !== valor) {
    salir(`Variable ${clave} inesperada; el backend local no se iniciará.`);
  }
}

if (!process.env.DB_USER || !process.env.DB_PASSWORD) {
  salir("Faltan las credenciales del contenedor local.");
}

console.log(
  "→ Variables verificadas: " +
  Object.entries(esperado).map(([k, v]) => `${k}=${v}`).join(" ") +
  ` DB_USER=${process.env.DB_USER} DB_PASSWORD=(definida, oculta)`
);

// Comprobación previa con PostgreSQL antes de levantar Express.
const client = new pg.Client({ ...conexion, connectionTimeoutMillis: 5000 });

try {
  await client.connect();
  const { migracionCombos } = await verificarBaseLocal(client);

  if (!migracionCombos) {
    console.warn(
      "⚠ La migración 001_combos no está aplicada en la base local: " +
      "el módulo de combos responderá con error."
    );
  }
} catch (error) {
  salir(`No se pudo validar la base local: ${error.message}`);
} finally {
  await client.end().catch(() => {});
}

console.log(
  `→ Entorno LOCAL: ${DESTINO_LOCAL.database}@${DESTINO_LOCAL.host}:${DESTINO_LOCAL.port} ` +
  "(SSL desactivado · backend/.env ignorado)"
);
console.log(`→ Fotografías locales: ${ALMACEN_LOCAL}`);
console.log(
  `→ WhatsApp del catálogo: ${process.env.WHATSAPP_TOKEN ? "configurado" : "sin configurar (PDF sin QR)"}`
);

await import("./server.js");
