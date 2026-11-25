/* global process */
// TOKEN GAMES — Datos de DEMOSTRACIÓN para la base local.
//
// Uso (desde backend/):
//   npm run demo:local -- --bd token_local              (cargar)
//   npm run demo:local -- --bd token_local --reiniciar  (borrar demo y volver a cargar)
//
// - Solo escribe en 127.0.0.1:5433 / token_local (conexionLocal.js).
// - Todos los datos son ficticios y llevan el prefijo DEMO-.
// - Crea 10 productos con fotografías generadas, 3 combos, el cupón
//   DEMO10 y un administrador local "demo_local".
// - --reiniciar elimina SOLO datos DEMO (incluidos los pedidos de prueba
//   hechos con productos DEMO) antes de volver a crearlos.

import pg from "pg";
import bcrypt from "bcryptjs";
import sharp from "sharp";
import { Buffer } from "node:buffer";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir, unlink } from "node:fs/promises";
import path from "node:path";
import {
  DESTINO_LOCAL,
  ALMACEN_LOCAL,
  prepararEntornoLocal,
  verificarBaseLocal,
  salir
} from "../conexionLocal.js";

const argumentos = process.argv.slice(2);
const indiceBd = argumentos.indexOf("--bd");
const reiniciar = argumentos.includes("--reiniciar");

if (argumentos[indiceBd + 1] !== DESTINO_LOCAL.database || indiceBd < 0) {
  salir(`Confirma la base local con --bd ${DESTINO_LOCAL.database}.`);
}

const conexion = prepararEntornoLocal();
const carpetaFotos = path.join(ALMACEN_LOCAL, "productos");

// ============================================
// CATÁLOGO FICTICIO
// ============================================

const PRODUCTOS = [
  ["DEMO-VJ-01", "Galaxy Raiders: Edición Estándar (PS5)", "Videojuegos", "Shooter espacial cooperativo para 1-4 jugadores. Código digital región EE. UU.", "59.90", "42.00", 12, ["#22d3ee", "#0b1030"]],
  ["DEMO-VJ-02", "Kart Turbo Legends (Switch)", "Videojuegos", "Carreras arcade con 48 pistas y modo multijugador local. Cartucho físico.", "49.90", "35.00", 8, ["#a3e635", "#0f1a12"]],
  ["DEMO-CON-01", "Consola NovaStation Slim 1 TB", "Consolas", "Consola de nueva generación con mando inalámbrico y 1 TB de almacenamiento.", "499.00", "420.00", 3, ["#8b5cf6", "#120b2e"]],
  ["DEMO-CON-02", "Consola portátil PocketPlay OLED", "Consolas", "Pantalla OLED de 7\", base para TV y 64 GB internos.", "349.00", "290.00", 5, ["#6be8fb", "#0a0e27"]],
  ["DEMO-ST-01", "Streaming Películas y Series · 1 mes", "Streaming", "Perfil individual en plan premium 4K. Entrega digital en minutos.", "6.50", "3.20", 40, ["#ef4444", "#070a1c"]],
  ["DEMO-ST-02", "Música Premium · 3 meses", "Streaming", "Escucha sin anuncios y descarga tus listas. Activación en tu propia cuenta.", "14.90", "9.00", 25, ["#22c55e", "#07170d"]],
  ["DEMO-GC-01", "Gift Card PlayStation Store $25 (EE. UU.)", "Gift Cards", "Saldo para juegos, DLC y suscripciones. Código digital.", "27.50", "25.00", 30, ["#3b82f6", "#081633"]],
  ["DEMO-GC-02", "Gift Card Steam $20", "Gift Cards", "Recarga tu billetera de Steam. Válida a nivel mundial.", "22.00", "20.00", 30, ["#38bdf8", "#08182a"]],
  ["DEMO-ACC-01", "Mando inalámbrico Pulse Pro", "Accesorios", "Gatillos adaptativos, batería de 30 h y compatibilidad con PC.", "69.90", "45.00", 9, ["#e879f9", "#0b102d"]],
  ["DEMO-ACC-02", "Audífonos gamer HyperSound 7.1", "Accesorios", "Sonido envolvente, micrófono desmontable y luces RGB.", "39.90", "22.00", 4, ["#facc15", "#1f1a05"]]
];

const COMBOS = [
  {
    nombre: "Pack Next-Gen",
    descripcion: "Consola NovaStation, mando extra y Galaxy Raiders para estrenar desde el primer día.",
    precio: "599.00",
    etiqueta: "combo_especial",
    orden: 1,
    imagen: ["#8b5cf6", "#05060f"],
    productos: [["DEMO-CON-01", 1], ["DEMO-ACC-01", 1], ["DEMO-VJ-01", 1]]
  },
  {
    nombre: "Combo Maratón",
    descripcion: "Streaming de películas y series más música premium: tu entretenimiento resuelto.",
    precio: "19.90",
    etiqueta: "oferta",
    orden: 2,
    imagen: null, // Sin imagen: la tienda muestra el collage de productos.
    productos: [["DEMO-ST-01", 1], ["DEMO-ST-02", 1]]
  },
  {
    nombre: "Setup Gamer Pro",
    descripcion: "Mando Pulse Pro, audífonos HyperSound y una gift card de Steam para tus próximos juegos.",
    precio: "122.00",
    etiqueta: "mas_vendido",
    orden: 3,
    imagen: ["#22d3ee", "#0b1030"],
    productos: [["DEMO-ACC-01", 1], ["DEMO-ACC-02", 1], ["DEMO-GC-02", 1]]
  }
];

// Fotografía abstracta generada (sin texto ni marcas).
function svgFoto([claro, oscuro], semilla) {
  const r = (n) => ((semilla * 9301 + n * 49297) % 233280) / 233280;
  const circulos = [0, 1, 2]
    .map((i) => {
      const cx = 200 + r(i) * 600;
      const cy = 200 + r(i + 7) * 600;
      const radio = 120 + r(i + 13) * 220;
      return `<circle cx="${cx}" cy="${cy}" r="${radio}" fill="${claro}" opacity="${0.18 + r(i + 3) * 0.3}"/>`;
    })
    .join("");

  return Buffer.from(`
    <svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000">
      <defs>
        <radialGradient id="g" cx="35%" cy="30%" r="85%">
          <stop offset="0%" stop-color="${claro}" stop-opacity="0.95"/>
          <stop offset="55%" stop-color="${oscuro}"/>
          <stop offset="100%" stop-color="#04050b"/>
        </radialGradient>
      </defs>
      <rect width="1000" height="1000" fill="url(#g)"/>
      ${circulos}
      <circle cx="500" cy="520" r="210" fill="none" stroke="#f7f9fe" stroke-opacity="0.35" stroke-width="3"/>
      <circle cx="500" cy="520" r="150" fill="#f7f9fe" fill-opacity="0.08"/>
    </svg>
  `);
}

async function guardarFoto(colores, semilla) {
  const nombre = `${randomUUID()}.webp`;
  await sharp(svgFoto(colores, semilla)).webp({ quality: 82 }).toFile(path.join(carpetaFotos, nombre));
  return `/uploads/productos/${nombre}`;
}

async function borrarFoto(ruta) {
  const nombre = path.basename(ruta || "");
  if (/^[a-f0-9-]{36}\.webp$/i.test(nombre)) {
    await unlink(path.join(carpetaFotos, nombre)).catch(() => {});
  }
}

// ============================================
// EJECUCIÓN
// ============================================

const client = new pg.Client({ ...conexion, connectionTimeoutMillis: 5000 });
await client.connect();

const fotosNuevas = [];

try {
  const { migracionCombos } = await verificarBaseLocal(client);

  if (!migracionCombos) {
    throw new Error("Aplica primero la migración 001_combos en la base local.");
  }

  const existentes = await client.query(
    "SELECT id, imagen FROM productos WHERE codigo LIKE 'DEMO-%'"
  );

  if (existentes.rowCount && !reiniciar) {
    throw new Error(
      "Ya existen datos DEMO. Usa --reiniciar para borrarlos y crearlos de nuevo."
    );
  }

  await mkdir(carpetaFotos, { recursive: true });
  await client.query("BEGIN");

  const fotosAnteriores = [];

  if (existentes.rowCount) {
    const ids = existentes.rows.map((p) => p.id);
    fotosAnteriores.push(...existentes.rows.map((p) => p.imagen));

    // Pedidos de prueba hechos con productos DEMO (nunca otros).
    const pedidos = (await client.query(
      `SELECT DISTINCT pedido_id AS id FROM pedido_detalles WHERE producto_id = ANY($1::bigint[])`,
      [ids]
    )).rows.map((p) => p.id);

    const ajenos = await client.query(
      `SELECT COUNT(*)::int AS n FROM pedido_detalles
       WHERE pedido_id = ANY($1::bigint[]) AND NOT (producto_id = ANY($2::bigint[]))`,
      [pedidos, ids]
    );

    if (ajenos.rows[0].n > 0) {
      throw new Error("Hay pedidos que mezclan productos DEMO con otros productos; no se borrará nada.");
    }

    // Combos DEMO y combos de prueba creados solo con productos DEMO.
    const combosDemo = await client.query(
      `SELECT c.id, c.imagen FROM combos c
       WHERE c.nombre = ANY($1::text[])
          OR (
            EXISTS (SELECT 1 FROM combo_productos cp WHERE cp.combo_id = c.id)
            AND NOT EXISTS (
              SELECT 1 FROM combo_productos cp
              WHERE cp.combo_id = c.id AND NOT (cp.producto_id = ANY($2::bigint[]))
            )
          )`,
      [COMBOS.map((c) => c.nombre), ids]
    );
    fotosAnteriores.push(...combosDemo.rows.map((c) => c.imagen));

    await client.query("DELETE FROM comprobantes_pago WHERE pedido_id = ANY($1::bigint[])", [pedidos]);
    await client.query("DELETE FROM movimientos_inventario WHERE pedido_id = ANY($1::bigint[]) OR producto_id = ANY($2::bigint[])", [pedidos, ids]);
    await client.query("DELETE FROM pedido_detalles WHERE pedido_id = ANY($1::bigint[])", [pedidos]);
    await client.query("DELETE FROM pedido_combos WHERE pedido_id = ANY($1::bigint[])", [pedidos]);
    await client.query("DELETE FROM pedidos WHERE id = ANY($1::bigint[])", [pedidos]);
    await client.query("DELETE FROM combos WHERE id = ANY($1::bigint[])", [combosDemo.rows.map((c) => c.id)]);
    await client.query("DELETE FROM combo_productos WHERE producto_id = ANY($1::bigint[])", [ids]);
    await client.query("DELETE FROM productos WHERE id = ANY($1::bigint[])", [ids]);
    await client.query("DELETE FROM cupones WHERE codigo = 'DEMO10'");

    console.log(`↺ Datos DEMO anteriores eliminados (${pedidos.length} pedidos de prueba).`);
  }

  // Productos con entrada inicial de inventario (como el panel admin).
  const idPorCodigo = new Map();

  for (const [i, [codigo, nombre, categoria, descripcion, precio, costo, stock, colores]] of PRODUCTOS.entries()) {
    const imagen = await guardarFoto(colores, i + 1);
    fotosNuevas.push(imagen);

    const r = await client.query(
      `INSERT INTO productos (codigo, nombre, categoria, descripcion, precio, costo, stock, imagen, activo)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE) RETURNING id`,
      [codigo, nombre, categoria, descripcion, precio, costo, stock, imagen]
    );

    idPorCodigo.set(codigo, r.rows[0].id);

    await client.query(
      `INSERT INTO movimientos_inventario (producto_id, tipo, cantidad, stock_anterior, stock_nuevo, observacion)
       VALUES ($1, 'entrada_inicial', $2, 0, $2, 'Datos de demostración')`,
      [r.rows[0].id, stock]
    );
  }

  for (const [i, combo] of COMBOS.entries()) {
    const imagen = combo.imagen ? await guardarFoto(combo.imagen, 50 + i) : null;
    if (imagen) fotosNuevas.push(imagen);

    const r = await client.query(
      `INSERT INTO combos (nombre, descripcion, imagen, precio_promocional, etiqueta, estado, orden)
       VALUES ($1, $2, $3, $4, $5, 'activo', $6) RETURNING id`,
      [combo.nombre, combo.descripcion, imagen, combo.precio, combo.etiqueta, combo.orden]
    );

    for (const [codigo, cantidad] of combo.productos) {
      await client.query(
        "INSERT INTO combo_productos (combo_id, producto_id, cantidad) VALUES ($1, $2, $3)",
        [r.rows[0].id, idPorCodigo.get(codigo), cantidad]
      );
    }
  }

  await client.query(
    `INSERT INTO cupones (codigo, descripcion, tipo, valor, compra_minima, activo)
     VALUES ('DEMO10', 'Cupón de demostración: 10% en productos individuales', 'porcentaje', 10, 0, TRUE)`
  );

  // Administrador local de demostración.
  const passwordDemo = process.env.DEMO_ADMIN_PASSWORD || randomBytes(9).toString("base64url");

  if (passwordDemo.length < 12) {
    throw new Error("DEMO_ADMIN_PASSWORD debe tener al menos 12 caracteres.");
  }

  await client.query(
    `INSERT INTO administradores (usuario, password_hash, activo)
     VALUES ('demo_local', $1, TRUE)
     ON CONFLICT (usuario) DO UPDATE SET password_hash = EXCLUDED.password_hash, activo = TRUE`,
    [await bcrypt.hash(passwordDemo, 12)]
  );

  await client.query("COMMIT");

  for (const foto of fotosAnteriores) await borrarFoto(foto);

  console.log("✔ Datos de demostración cargados en token_local:");
  console.log(`  · ${PRODUCTOS.length} productos ficticios con fotografía`);
  console.log(`  · ${COMBOS.length} combos activos: ${COMBOS.map((c) => c.nombre).join(", ")}`);
  console.log("  · Cupón DEMO10 (10% solo en productos individuales)");
  console.log("  · Administrador local: usuario demo_local");

  if (!process.env.DEMO_ADMIN_PASSWORD) {
    console.log(`    contraseña generada (solo local, cámbiala con --reiniciar): ${passwordDemo}`);
  }
} catch (error) {
  await client.query("ROLLBACK").catch(() => {});
  for (const foto of fotosNuevas) await borrarFoto(foto);
  console.error(`✖ No se cargaron los datos: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
