
import "dotenv/config";
import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import bcrypt from "bcryptjs";
import { db } from "./db.js";

const rl = readline.createInterface({
  input: stdin,
  output: stdout
});

try {
  const usuario = (await rl.question("Usuario administrador: ")).trim();
  const password = await rl.question(
    "Contraseña (visible en esta terminal local): "
  );

  if (!usuario || usuario.length > 80 || password.length < 12 ||
      Buffer.byteLength(password, "utf8") > 72) {
    throw new Error(
      "Usuario inválido o contraseña fuera del rango de 12 a 72 bytes"
    );
  }

  const hash = await bcrypt.hash(password, 12);

  await db.query(
    `INSERT INTO administradores
     (usuario, password_hash)
     VALUES ($1, $2)`,
    [usuario, hash]
  );

  console.log("Administrador creado correctamente.");
} catch (error) {
  console.error("No se pudo crear:", error.message);
} finally {
  rl.close();
  await db.end();
}
