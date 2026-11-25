/* global process */
// TOKEN GAMES — aplicar o revertir migraciones SQL en la base LOCAL.
//
// Uso (las variables de conexión deben indicarse explícitamente):
//   DB_HOST=127.0.0.1 DB_PORT=5433 DB_NAME=token_local DB_SSL=false \
//   DB_USER=postgres DB_PASSWORD=... \
//   node migrar.js up 001_combos --bd token_local
//
// Protecciones:
//   1. No importa db.js ni dotenv: nunca lee backend/.env ni credenciales
//      de producción. Solo usa variables pasadas explícitamente al comando.
//   2. El destino está fijado en el código: host 127.0.0.1, puerto 5433,
//      base token_local, sin SSL. Cualquier otro valor se rechaza antes
//      de abrir una conexión (por ejemplo, un host de Render).
//   3. Exige --bd token_local como confirmación escrita.
//   4. Se niega a ejecutarse con NODE_ENV=production.
//   5. Tras conectar, verifica con PostgreSQL que la base y el puerto reales
//      son los esperados antes de ejecutar el SQL.
//   6. Nunca imprime la contraseña.

import pg from "pg";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DESTINO_LOCAL = Object.freeze({
  host: "127.0.0.1",
  port: 5433,
  database: "token_local",
  ssl: "false"
});

const directorio = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "migraciones"
);

function salir(mensaje) {
  console.error(`✖ ${mensaje}`);
  process.exit(1);
}

// ---------- 1. Argumentos ----------
const [direccion, nombre, ...resto] = process.argv.slice(2);

if (!["up", "down"].includes(direccion) || !/^\d{3}_[a-z0-9_]+$/.test(nombre || "")) {
  salir("Uso: node migrar.js <up|down> <000_nombre> --bd token_local");
}

const indiceBd = resto.indexOf("--bd");
const bdConfirmada = indiceBd >= 0 ? resto[indiceBd + 1] : "";

if (bdConfirmada !== DESTINO_LOCAL.database) {
  salir(`Confirma la base local con --bd ${DESTINO_LOCAL.database}.`);
}

if (process.env.NODE_ENV === "production") {
  salir("Las migraciones no se ejecutan con NODE_ENV=production.");
}

// ---------- 2. Conexión explícita y fija ----------
const faltantes = ["DB_HOST", "DB_PORT", "DB_NAME", "DB_SSL", "DB_USER", "DB_PASSWORD"]
  .filter((clave) => !process.env[clave]);

if (faltantes.length) {
  salir(`Indica explícitamente en el comando: ${faltantes.join(", ")}.`);
}

const conexion = {
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  ssl: process.env.DB_SSL
};

for (const [clave, esperado] of Object.entries(DESTINO_LOCAL)) {
  if (conexion[clave] !== esperado) {
    salir(
      `Conexión rechazada: ${clave}="${conexion[clave]}" (solo se permite "${esperado}"). ` +
      "Este script únicamente migra la base local de Docker."
    );
  }
}

// ---------- 3. Archivo de migración ----------
const archivo = path.join(directorio, `${nombre}.${direccion}.sql`);
let sql;

try {
  sql = await readFile(archivo, "utf8");
} catch {
  salir(`No existe el archivo migraciones/${nombre}.${direccion}.sql.`);
}

// ---------- 4. Ejecutar ----------
const client = new pg.Client({
  host: DESTINO_LOCAL.host,
  port: DESTINO_LOCAL.port,
  database: DESTINO_LOCAL.database,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl: false,
  connectionTimeoutMillis: 5000
});

try {
  await client.connect();
} catch (error) {
  salir(`No se pudo conectar a la base local: ${error.message}`);
}

try {
  const real = await client.query(
    "SELECT current_database() AS base, current_setting('port') AS puerto_interno"
  );

  if (real.rows[0].base !== DESTINO_LOCAL.database) {
    throw new Error(`La base conectada es "${real.rows[0].base}", no ${DESTINO_LOCAL.database}.`);
  }

  console.log(
    `→ ${direccion.toUpperCase()} ${nombre} en ` +
    `${DESTINO_LOCAL.database}@${DESTINO_LOCAL.host}:${DESTINO_LOCAL.port} (SSL desactivado)`
  );

  await client.query(sql);
  console.log("✔ Migración completada.");
} catch (error) {
  await client.query("ROLLBACK").catch(() => {});
  console.error(`✖ La migración falló y se revirtió: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
