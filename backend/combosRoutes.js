/* global process */
/*
  TOKEN GAMES
  Rutas de Combos TOKEN GAMES.

  - combosPublicos -> /api/combos         (catálogo público, sin costos)
  - combosAdmin    -> /api/admin/combos   (protegido con requiereAdmin en server.js)
*/

import { Router } from "express";
import multer from "multer";
import sharp from "sharp";
import { mkdir, unlink } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { randomUUID } from "node:crypto";

import { db } from "./db.js";
import {
  LIMITES_COMBO,
  ETIQUETAS_COMBO,
  ESTADOS_COMBO,
  errorCombo,
  idValido,
  aCentavos,
  aDinero,
  consultarCombos,
  comboPublico,
  comboAdmin
} from "./combosService.js";

export const combosPublicos = Router();
export const combosAdmin = Router();

// ============================================
// AUXILIARES
// ============================================

function responderError(res, error, mensajeInterno) {
  const status =
    Number.isInteger(error.status) &&
    error.status >= 400 &&
    error.status < 500
      ? error.status
      : 500;

  if (status === 500) {
    console.error(mensajeInterno, error);
  }

  return res.status(status).json({
    mensaje:
      status === 500
        ? "Ocurrió un error interno en el servidor."
        : error.message
  });
}

async function rollbackSeguro(client) {
  try {
    await client.query("ROLLBACK");
  } catch (error) {
    console.error("Error haciendo ROLLBACK:", error.message);
  }
}

function validarDatosCombo(body, { creando }) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw errorCombo("Datos del combo inválidos.");
  }

  const nombre =
    typeof body.nombre === "string" ? body.nombre.trim() : "";

  if (nombre.length < 3 || nombre.length > 120) {
    throw errorCombo("El nombre debe tener entre 3 y 120 caracteres.");
  }

  const descripcion =
    body.descripcion === undefined || body.descripcion === null
      ? ""
      : body.descripcion;

  if (typeof descripcion !== "string" || descripcion.length > 1000) {
    throw errorCombo("La descripción admite hasta 1000 caracteres.");
  }

  const precio = body.precio_promocional;

  if (
    typeof precio !== "number" ||
    !Number.isFinite(precio) ||
    precio <= 0 ||
    precio > 99999999.99 ||
    Math.abs(precio * 100 - Math.round(precio * 100)) > 1e-6
  ) {
    throw errorCombo(
      "El precio promocional debe ser mayor que cero y tener como máximo 2 decimales."
    );
  }

  const etiqueta =
    body.etiqueta === undefined || body.etiqueta === null || body.etiqueta === ""
      ? null
      : body.etiqueta;

  if (etiqueta !== null && !ETIQUETAS_COMBO.includes(etiqueta)) {
    throw errorCombo("Etiqueta inválida.");
  }

  const orden = body.orden === undefined || body.orden === null ? 0 : body.orden;

  if (!Number.isInteger(orden) || orden < 0 || orden > 9999) {
    throw errorCombo("El orden debe ser un número entero entre 0 y 9999.");
  }

  let estado = null;

  if (body.estado !== undefined && body.estado !== null) {
    if (!ESTADOS_COMBO.includes(body.estado)) {
      throw errorCombo("Estado inválido.");
    }
    estado = body.estado;
  } else if (creando) {
    estado = "inactivo";
  }

  const productos = body.productos;

  if (
    !Array.isArray(productos) ||
    productos.length < LIMITES_COMBO.componentesMin ||
    productos.length > LIMITES_COMBO.componentesMax
  ) {
    throw errorCombo(
      `Un combo debe tener entre ${LIMITES_COMBO.componentesMin} y ${LIMITES_COMBO.componentesMax} productos distintos.`
    );
  }

  const ids = new Set();
  const componentes = [];

  for (const item of productos) {
    const id = String(item?.producto_id ?? "");

    if (!idValido(id)) {
      throw errorCombo("Producto inválido en el combo.");
    }

    if (ids.has(id)) {
      throw errorCombo("No repitas productos; ajusta su cantidad.");
    }

    if (
      !Number.isInteger(item.cantidad) ||
      item.cantidad < 1 ||
      item.cantidad > LIMITES_COMBO.unidadesPorComponente
    ) {
      throw errorCombo(
        `Las cantidades deben ser números enteros entre 1 y ${LIMITES_COMBO.unidadesPorComponente}.`
      );
    }

    ids.add(id);
    componentes.push({ producto_id: id, cantidad: item.cantidad });
  }

  return {
    nombre,
    descripcion: descripcion.trim(),
    precio,
    etiqueta,
    orden,
    estado,
    componentes
  };
}

// Verifica productos y compara el precio promocional con el precio individual.
async function validarComponentes(client, datos) {
  const ids = datos.componentes.map((c) => c.producto_id);

  const consulta = await client.query(
    `
    SELECT id, nombre, precio::text AS precio, activo
    FROM productos
    WHERE id = ANY($1::bigint[])
    FOR SHARE
    `,
    [ids]
  );

  if (consulta.rows.length !== ids.length) {
    throw errorCombo("Uno o más productos no existen.", 404);
  }

  const inactivo = consulta.rows.find((p) => !p.activo);

  if (inactivo) {
    throw errorCombo(
      `El producto ${inactivo.nombre} está inactivo y no puede formar parte del combo.`,
      409
    );
  }

  const mapa = new Map(consulta.rows.map((p) => [String(p.id), p]));

  let normal = 0;
  let unidades = 0;

  for (const c of datos.componentes) {
    normal += aCentavos(mapa.get(c.producto_id).precio) * c.cantidad;
    unidades += c.cantidad;
  }

  const promocional = Math.round(datos.precio * 100);

  if (promocional > normal) {
    throw errorCombo(
      `El precio promocional no puede superar el precio individual total ($${aDinero(normal).toFixed(2)}).`
    );
  }

  if (promocional < unidades) {
    throw errorCombo(
      "El precio promocional es demasiado bajo para la cantidad de unidades del combo."
    );
  }
}

async function guardarComponentes(client, comboId, componentes) {
  await client.query(
    "DELETE FROM combo_productos WHERE combo_id = $1",
    [comboId]
  );

  for (const c of componentes) {
    await client.query(
      `
      INSERT INTO combo_productos (combo_id, producto_id, cantidad)
      VALUES ($1, $2, $3)
      `,
      [comboId, c.producto_id, c.cantidad]
    );
  }
}

async function comboCompleto(conexion, id) {
  const filas = await consultarCombos(conexion, { ids: [String(id)] });
  return filas.length ? comboAdmin(filas[0]) : null;
}

// ============================================
// PÚBLICO: CATÁLOGO DE COMBOS
// ============================================

combosPublicos.get("/", async (req, res) => {
  try {
    const filas = await consultarCombos(db, { estados: ["activo"] });

    const combos = filas
      .map(comboPublico)
      .filter(
        (c) =>
          c.componentes.length > 0 &&
          c.disponibles > 0 &&
          filas
            .find((f) => Number(f.id) === c.id)
            .componentes.every((p) => p.activo)
      );

    res.setHeader("Cache-Control", "no-store");
    return res.json(combos);
  } catch (error) {
    console.error("Error cargando combos:", error);
    return res.status(500).json({
      mensaje: "No se pudieron cargar los combos."
    });
  }
});

// ============================================
// ADMIN: LISTAR Y CONSULTAR
// ============================================

combosAdmin.get("/", async (req, res) => {
  try {
    const estados =
      req.query.incluirArchivados === "1"
        ? null
        : ["activo", "inactivo"];

    const filas = await consultarCombos(db, { estados });

    return res.json(filas.map(comboAdmin));
  } catch (error) {
    return responderError(res, error, "Error listando combos:");
  }
});

combosAdmin.get("/:id", async (req, res) => {
  if (!idValido(req.params.id)) {
    return res.status(400).json({ mensaje: "ID de combo inválido." });
  }

  try {
    const combo = await comboCompleto(db, req.params.id);

    if (!combo) {
      return res.status(404).json({ mensaje: "Combo no encontrado." });
    }

    return res.json(combo);
  } catch (error) {
    return responderError(res, error, "Error consultando combo:");
  }
});

// ============================================
// ADMIN: CREAR
// ============================================

combosAdmin.post("/", async (req, res) => {
  let datos;

  try {
    datos = validarDatosCombo(req.body, { creando: true });
  } catch (error) {
    return responderError(res, error, "Error validando combo:");
  }

  let client;
  let transaccion = false;

  try {
    client = await db.connect();
    await client.query("BEGIN");
    transaccion = true;

    await validarComponentes(client, datos);

    const creado = await client.query(
      `
      INSERT INTO combos (
        nombre, descripcion, precio_promocional, etiqueta, estado, orden
      )
      VALUES ($1, $2, $3::numeric, $4, $5, $6)
      RETURNING id
      `,
      [
        datos.nombre,
        datos.descripcion,
        datos.precio.toFixed(2),
        datos.etiqueta,
        datos.estado,
        datos.orden
      ]
    );

    const id = creado.rows[0].id;

    await guardarComponentes(client, id, datos.componentes);

    const combo = await comboCompleto(client, id);

    await client.query("COMMIT");
    transaccion = false;

    return res.status(201).json({
      mensaje: "Combo creado correctamente.",
      combo,
      advertencias: combo.alertas
    });
  } catch (error) {
    if (client && transaccion) await rollbackSeguro(client);
    return responderError(res, error, "Error creando combo:");
  } finally {
    client?.release();
  }
});

// ============================================
// ADMIN: EDITAR
// ============================================

combosAdmin.put("/:id", async (req, res) => {
  if (!idValido(req.params.id)) {
    return res.status(400).json({ mensaje: "ID de combo inválido." });
  }

  let datos;

  try {
    datos = validarDatosCombo(req.body, { creando: false });
  } catch (error) {
    return responderError(res, error, "Error validando combo:");
  }

  let client;
  let transaccion = false;

  try {
    client = await db.connect();
    await client.query("BEGIN");
    transaccion = true;

    const actual = await client.query(
      "SELECT id, estado FROM combos WHERE id = $1 FOR UPDATE",
      [req.params.id]
    );

    if (!actual.rowCount) {
      throw errorCombo("Combo no encontrado.", 404);
    }

    await validarComponentes(client, datos);

    // Si no se envía estado, se conserva el actual (nunca se reactiva solo).
    await client.query(
      `
      UPDATE combos
      SET
        nombre = $1,
        descripcion = $2,
        precio_promocional = $3::numeric,
        etiqueta = $4,
        estado = $5,
        orden = $6,
        actualizado_en = CURRENT_TIMESTAMP
      WHERE id = $7
      `,
      [
        datos.nombre,
        datos.descripcion,
        datos.precio.toFixed(2),
        datos.etiqueta,
        datos.estado ?? actual.rows[0].estado,
        datos.orden,
        req.params.id
      ]
    );

    await guardarComponentes(client, req.params.id, datos.componentes);

    const combo = await comboCompleto(client, req.params.id);

    await client.query("COMMIT");
    transaccion = false;

    return res.json({
      mensaje: "Combo actualizado correctamente.",
      combo,
      advertencias: combo.alertas
    });
  } catch (error) {
    if (client && transaccion) await rollbackSeguro(client);
    return responderError(res, error, "Error actualizando combo:");
  } finally {
    client?.release();
  }
});

// ============================================
// ADMIN: ACTIVAR / DESACTIVAR / ARCHIVAR
// ============================================

combosAdmin.patch("/:id/estado", async (req, res) => {
  if (!idValido(req.params.id)) {
    return res.status(400).json({ mensaje: "ID de combo inválido." });
  }

  const { estado } = req.body || {};

  if (!ESTADOS_COMBO.includes(estado)) {
    return res.status(400).json({ mensaje: "Estado inválido." });
  }

  try {
    const actualizado = await db.query(
      `
      UPDATE combos
      SET estado = $1, actualizado_en = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING id
      `,
      [estado, req.params.id]
    );

    if (!actualizado.rowCount) {
      return res.status(404).json({ mensaje: "Combo no encontrado." });
    }

    const combo = await comboCompleto(db, req.params.id);

    const mensajes = {
      activo: "Combo activado.",
      inactivo: "Combo desactivado.",
      archivado: "Combo archivado."
    };

    return res.json({
      mensaje: mensajes[estado],
      combo,
      advertencias: estado === "activo" ? combo.alertas : []
    });
  } catch (error) {
    return responderError(res, error, "Error cambiando estado del combo:");
  }
});

// ============================================
// ADMIN: IMAGEN DEL COMBO
// Mismo tratamiento que las fotografías de productos (adminRoutes.js):
// validación real con sharp, WebP optimizado y nombre UUID.
// ============================================

const carpetaBackend = path.dirname(fileURLToPath(import.meta.url));

const carpetaImagenes = path.join(
  process.env.TOKEN_STORAGE_DIR || carpetaBackend,
  ...(process.env.TOKEN_STORAGE_DIR
    ? ["productos"]
    : ["uploads", "productos"])
);

const recibirImagen = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) {
      return cb(new Error("Solo se admiten JPG, PNG o WebP"));
    }
    cb(null, true);
  }
}).single("imagen");

combosAdmin.post("/:id/imagen", (req, res) => {
  if (!idValido(req.params.id)) {
    return res.status(400).json({ mensaje: "ID de combo inválido." });
  }

  recibirImagen(req, res, async (error) => {
    if (error) {
      return res.status(400).json({
        mensaje:
          error.code === "LIMIT_FILE_SIZE"
            ? "La imagen supera los 5 MB"
            : error.message
      });
    }

    if (!req.file) {
      return res.status(400).json({ mensaje: "Debes seleccionar una imagen" });
    }

    let archivoNuevo = null;

    try {
      const combo = await db.query(
        "SELECT id, imagen FROM combos WHERE id = $1",
        [req.params.id]
      );

      if (!combo.rowCount) {
        return res.status(404).json({ mensaje: "Combo no encontrado." });
      }

      // Un archivo que no es imagen (aunque declare image/*) es un error
      // del usuario, no del servidor.
      const datos = await sharp(req.file.buffer, {
        limitInputPixels: 25000000
      })
        .metadata()
        .catch(() => null);

      if (!datos || !["jpeg", "png", "webp"].includes(datos.format)) {
        return res.status(400).json({
          mensaje: "El archivo no es una imagen compatible"
        });
      }

      await mkdir(carpetaImagenes, { recursive: true });

      const nombreArchivo = `${randomUUID()}.webp`;
      archivoNuevo = path.join(carpetaImagenes, nombreArchivo);

      await sharp(req.file.buffer, { limitInputPixels: 25000000 })
        .rotate()
        .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .toFile(archivoNuevo);

      const rutaPublica = `/uploads/productos/${nombreArchivo}`;

      await db.query(
        `
        UPDATE combos
        SET imagen = $1, actualizado_en = CURRENT_TIMESTAMP
        WHERE id = $2
        `,
        [rutaPublica, req.params.id]
      );

      const anterior = combo.rows[0].imagen;

      if (anterior && anterior.startsWith("/uploads/productos/")) {
        const anteriorNombre = path.basename(anterior);

        if (/^[a-f0-9-]{36}\.webp$/i.test(anteriorNombre)) {
          await unlink(path.join(carpetaImagenes, anteriorNombre)).catch(() => {});
        }
      }

      return res.json({
        mensaje: "Imagen del combo guardada correctamente",
        imagen: rutaPublica
      });
    } catch (err) {
      if (archivoNuevo) {
        await unlink(archivoNuevo).catch(() => {});
      }

      console.error("Error subiendo imagen de combo:", err);

      return res.status(500).json({
        mensaje: "No se pudo procesar la imagen"
      });
    }
  });
});
