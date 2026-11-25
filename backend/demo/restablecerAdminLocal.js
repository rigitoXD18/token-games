/* global process */
// TOKEN GAMES — Restablecer la contraseña del administrador LOCAL demo_local.
//
// Uso (desde backend/, en una terminal interactiva):
//   npm run admin:local -- --bd token_local
//
// - Solo actúa sobre 127.0.0.1:5433 / token_local (conexionLocal.js).
// - Solo modifica el usuario "demo_local"; ningún otro administrador.
// - La contraseña se escribe oculta dos veces; nunca se imprime, no se
//   guarda en archivos ni se acepta por argumentos o variables de entorno.
// - Cierra las sesiones abiertas de demo_local.
// - No desactiva ni altera la autenticación del backend.

import pg from "pg";
import bcrypt from "bcryptjs";
import readline from "node:readline";
import { Buffer } from "node:buffer";
import {
  DESTINO_LOCAL,
  prepararEntornoLocal,
  verificarBaseLocal,
  salir
} from "../conexionLocal.js";

const USUARIO = "demo_local";
const argumentos = process.argv.slice(2);
const indiceBd = argumentos.indexOf("--bd");

if (indiceBd < 0 || argumentos[indiceBd + 1] !== DESTINO_LOCAL.database) {
  salir(`Confirma la base local con --bd ${DESTINO_LOCAL.database}.`);
}

if (!process.stdin.isTTY || !process.stdout.isTTY) {
  salir("Ejecuta este comando en una terminal interactiva (la contraseña se escribe oculta).");
}

// Lectura oculta: no se muestra ningún carácter mientras se escribe.
function preguntarOculto(pregunta) {
  return new Promise((resolver) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true
    });

    let mostrandoPregunta = true;

    rl._writeToOutput = (texto) => {
      if (mostrandoPregunta) {
        rl.output.write(texto);
      }
    };

    rl.question(pregunta, (respuesta) => {
      rl.output.write("\n");
      rl.close();
      resolver(respuesta);
    });

    mostrandoPregunta = false;
  });
}

const conexion = prepararEntornoLocal();
const client = new pg.Client({ ...conexion, connectionTimeoutMillis: 5000 });

try {
  await client.connect();
  await verificarBaseLocal(client);

  const existe = await client.query(
    "SELECT id FROM administradores WHERE usuario = $1",
    [USUARIO]
  );

  if (!existe.rowCount) {
    throw new Error(
      `No existe el usuario ${USUARIO}. Carga primero los datos: npm run demo:local -- --bd token_local`
    );
  }

  console.log(`Restablecer contraseña de ${USUARIO} en ${DESTINO_LOCAL.database}@${DESTINO_LOCAL.host}:${DESTINO_LOCAL.port}`);
  console.log("Usa entre 12 y 72 caracteres. No se mostrará mientras escribes.");

  const primera = await preguntarOculto("Nueva contraseña: ");
  const segunda = await preguntarOculto("Repite la contraseña: ");

  if (primera !== segunda) {
    throw new Error("Las contraseñas no coinciden. No se cambió nada.");
  }

  const bytes = Buffer.byteLength(primera, "utf8");

  if (bytes < 12 || bytes > 72) {
    throw new Error("La contraseña debe tener entre 12 y 72 caracteres. No se cambió nada.");
  }

  if (primera !== primera.trim()) {
    throw new Error("La contraseña no puede empezar ni terminar con espacios. No se cambió nada.");
  }

  const hash = await bcrypt.hash(primera, 12);

  await client.query("BEGIN");

  const actualizado = await client.query(
    "UPDATE administradores SET password_hash = $1, activo = TRUE WHERE usuario = $2 RETURNING id",
    [hash, USUARIO]
  );

  // Cerrar sesiones previas de este administrador.
  const sesiones = await client.query(
    "DELETE FROM sesiones_admin WHERE (sess::jsonb ->> 'adminId') = $1",
    [String(actualizado.rows[0].id)]
  );

  await client.query("COMMIT");

  console.log(`✔ Contraseña de ${USUARIO} actualizada. Sesiones cerradas: ${sesiones.rowCount}.`);
  console.log("  Inicia sesión en http://localhost:5173/admin con la nueva contraseña.");
} catch (error) {
  await client.query("ROLLBACK").catch(() => {});
  console.error(`✖ ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
