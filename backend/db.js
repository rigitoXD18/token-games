import pg from "pg";
import "dotenv/config";

const { Pool } = pg;

const port = Number(process.env.DB_PORT || 5432);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("DB_PORT debe ser un puerto válido.");
}

for (const key of ["DB_HOST", "DB_NAME", "DB_USER", "DB_PASSWORD"]) {
  if (!process.env[key]) {
    throw new Error(`Falta ${key} en las variables de entorno.`);
  }
}

// En producción, usa DB_SSL=true cuando tu proveedor requiera TLS.
// Si el servidor utiliza un certificado privado, configura correctamente
// la cadena de confianza de Node; no desactives la validación TLS.
const ssl = process.env.DB_SSL === "true"
  ? { rejectUnauthorized: true }
  : undefined;

export const db = new Pool({
  host: process.env.DB_HOST,
  port,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  ssl,
  max: 10,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000,
  keepAlive: true
});

db.on("error", (error) => {
  console.error("Error inesperado en una conexión PostgreSQL inactiva:", error);
});