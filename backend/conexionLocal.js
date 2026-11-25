/* global process */
// TOKEN GAMES — Conexión EXCLUSIVA a la base local de Docker.
//
// Usado por dev-local.js (backend de desarrollo) y demo/datosDemo.js.
//
// Garantías:
//   - Destino fijo en el código: 127.0.0.1:5433 / token_local / sin SSL.
//   - Nunca lee backend/.env (bloquea dotenv con DOTENV_PATH).
//   - Rechaza variables DB_* externas que apunten a otro servidor.
//   - La contraseña se obtiene del contenedor local "token-pg"
//     (o de TOKEN_LOCAL_DB_PASSWORD) y nunca se imprime.

import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DESTINO_LOCAL = Object.freeze({
  host: "127.0.0.1",
  port: 5433,
  database: "token_local",
  ssl: false,
  contenedor: "token-pg"
});

export const RAIZ_PROYECTO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);

// Fotografías y archivos de prueba, fuera de las carpetas reales.
export const ALMACEN_LOCAL = path.join(RAIZ_PROYECTO, ".local-db", "almacen");

export function salir(mensaje) {
  console.error(`✖ ${mensaje}`);
  process.exit(1);
}

function leerContenedor() {
  let variables;
  let puerto;

  try {
    variables = execFileSync(
      "docker",
      ["inspect", DESTINO_LOCAL.contenedor, "--format", "{{range .Config.Env}}{{println .}}{{end}}"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }
    );
    puerto = execFileSync(
      "docker",
      ["port", DESTINO_LOCAL.contenedor, "5432/tcp"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }
    );
  } catch {
    salir(
      `No se encontró el contenedor Docker "${DESTINO_LOCAL.contenedor}". ` +
      "Inícialo con: docker start token-pg"
    );
  }

  const publicado = puerto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (!publicado.includes(`${DESTINO_LOCAL.host}:${DESTINO_LOCAL.port}`)) {
    salir(
      `El contenedor no publica PostgreSQL en ${DESTINO_LOCAL.host}:${DESTINO_LOCAL.port}.`
    );
  }

  const valor = (clave) =>
    variables
      .split(/\r?\n/)
      .find((l) => l.startsWith(`${clave}=`))
      ?.slice(clave.length + 1);

  return {
    usuario: valor("POSTGRES_USER") || "postgres",
    password: valor("POSTGRES_PASSWORD") || ""
  };
}

/*
  Prepara process.env para que todo el backend use solo la base local.
  Debe llamarse ANTES de importar db.js o server.js.
*/
export function prepararEntornoLocal() {
  if (process.env.NODE_ENV === "production") {
    salir("El entorno local no se ejecuta con NODE_ENV=production.");
  }

  // 1. Impedir que dotenv cargue backend/.env (archivo inexistente a propósito).
  const sinEnv = path.join(RAIZ_PROYECTO, ".local-db", "dotenv-desactivado");
  process.env.DOTENV_PATH = sinEnv;
  process.env.DOTENV_CONFIG_PATH = sinEnv;
  delete process.env.DOTENV_OVERRIDE;
  delete process.env.DOTENV_CONFIG_OVERRIDE;

  // 2. Si alguien definió variables de conexión, deben coincidir con la local.
  const esperadas = {
    DB_HOST: DESTINO_LOCAL.host,
    DB_PORT: String(DESTINO_LOCAL.port),
    DB_NAME: DESTINO_LOCAL.database,
    DB_SSL: "false"
  };

  for (const [clave, valor] of Object.entries(esperadas)) {
    if (process.env[clave] && process.env[clave] !== valor) {
      salir(
        `Conexión rechazada: ${clave}="${process.env[clave]}". ` +
        `El entorno local solo permite ${DESTINO_LOCAL.database}@${DESTINO_LOCAL.host}:${DESTINO_LOCAL.port}.`
      );
    }
  }

  // 3. Credenciales del contenedor local (nunca de producción).
  const contenedor = leerContenedor();
  const password = process.env.TOKEN_LOCAL_DB_PASSWORD || contenedor.password;

  if (!password) {
    salir("No se pudo obtener la contraseña del contenedor local.");
  }

  Object.assign(process.env, esperadas, {
    DB_USER: contenedor.usuario,
    DB_PASSWORD: password,
    TOKEN_STORAGE_DIR: ALMACEN_LOCAL
  });

  return {
    host: DESTINO_LOCAL.host,
    port: DESTINO_LOCAL.port,
    database: DESTINO_LOCAL.database,
    user: contenedor.usuario,
    password,
    ssl: false
  };
}

/*
  Tras conectar, confirma con PostgreSQL que la base es la local
  y que la migración de combos está aplicada.
*/
export async function verificarBaseLocal(client) {
  const r = await client.query(`
    SELECT
      current_database() AS base,
      to_regclass('public.combos') IS NOT NULL AS combos,
      to_regclass('public.productos') IS NOT NULL AS productos
  `);

  const fila = r.rows[0];

  if (fila.base !== DESTINO_LOCAL.database) {
    throw new Error(`La base conectada es "${fila.base}", no ${DESTINO_LOCAL.database}.`);
  }

  if (!fila.productos) {
    throw new Error("La base local no tiene el esquema de TOKEN GAMES cargado.");
  }

  return { migracionCombos: fila.combos };
}
