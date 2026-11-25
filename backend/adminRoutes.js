
import { Router } from "express";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";
import { db } from "./db.js";

import multer from "multer";
import sharp from "sharp";
import { mkdir, unlink } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { randomUUID } from "node:crypto";

const router = Router();

// ==========================================
// 1. PROTECCIÓN DE RUTAS ADMINISTRATIVAS
// ==========================================

export function requiereAdmin(req, res, next) {
  if (!req.session?.adminId) {
    return res.status(401).json({
      mensaje: "Debes iniciar sesión"
    });
  }

  next();
}

const limiteLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    mensaje: "Demasiados intentos. Inténtalo más tarde."
  }
});

// ==========================================
// 2. INICIO DE SESIÓN
// ==========================================

router.post("/login", limiteLogin, async (req, res) => {
  try {
    const { usuario, password } = req.body || {};

    if (
      typeof usuario !== "string" ||
      typeof password !== "string" ||
      !usuario.trim() ||
      !password ||
      usuario.length > 80 ||
      password.length > 1024
    ) {
      return res.status(400).json({
        mensaje: "Credenciales inválidas"
      });
    }

    const resultado = await db.query(
      `SELECT id, usuario, password_hash
       FROM administradores
       WHERE usuario = $1 AND activo = TRUE`,
      [usuario.trim()]
    );

    const admin = resultado.rows[0];

    const correcto = admin
      ? await bcrypt.compare(password, admin.password_hash)
      : false;

    if (!correcto) {
      return res.status(401).json({
        mensaje: "Usuario o contraseña incorrectos"
      });
    }

    req.session.regenerate((error) => {
      if (error) {
        return res.status(500).json({
          mensaje: "No se pudo iniciar sesión"
        });
      }

      req.session.adminId = admin.id;
      req.session.usuario = admin.usuario;

      req.session.save((errorGuardar) => {
        if (errorGuardar) {
          return res.status(500).json({
            mensaje: "No se pudo guardar la sesión"
          });
        }

        res.json({
          usuario: admin.usuario
        });
      });
    });

  } catch (error) {
    console.error("Error de login:", error);

    res.status(500).json({
      mensaje: "Error al iniciar sesión"
    });
  }
});

// ==========================================
// 3. COMPROBAR SESIÓN
// ==========================================

router.get("/sesion", requiereAdmin, (req, res) => {
  res.json({
    usuario: req.session.usuario
  });
});

// ==========================================
// 4. CERRAR SESIÓN
// ==========================================

router.post("/logout", requiereAdmin, (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({
        mensaje: "No se pudo cerrar sesión"
      });
    }

    res.clearCookie("token.sid", {
      path: "/",
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production"
    });

    res.json({
      mensaje: "Sesión cerrada correctamente"
    });
  });
});

// ==========================================
// 5. PROTEGER LOS ENDPOINTS SIGUIENTES
// ==========================================

router.use(requiereAdmin);

// =======================================
// FOTOGRAFÍAS DE PRODUCTOS
// =======================================

const carpetaBackend = path.dirname(
  fileURLToPath(import.meta.url)
);


const carpetaImagenes = path.join(
  process.env.TOKEN_STORAGE_DIR || carpetaBackend,
  ...(process.env.TOKEN_STORAGE_DIR
    ? ["productos"]
    : ["uploads", "productos"])
);


const recibirImagen = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1
  },
  fileFilter: (req, file, cb) => {
    const permitidos = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!permitidos.includes(file.mimetype)) {
      return cb(new Error(
        "Solo se admiten JPG, PNG o WebP"
      ));
    }

    cb(null, true);
  }
}).single("imagen");

// Subir o reemplazar la fotografía de un producto
router.post("/productos/:id/imagen", (req, res) => {
  if (!/^[1-9]\d*$/.test(req.params.id)) {
    return res.status(400).json({
      mensaje: "ID de producto inválido"
    });
  }

  recibirImagen(req, res, async (error) => {
    if (error) {
      return res.status(400).json({
        mensaje: error.code === "LIMIT_FILE_SIZE"
          ? "La imagen supera los 5 MB"
          : error.message
      });
    }

    if (!req.file) {
      return res.status(400).json({
        mensaje: "Debes seleccionar una fotografía"
      });
    }

    let archivoNuevo = null;

    try {
      // Verificar existencia del producto.
      const producto = await db.query(`
        SELECT id, imagen
        FROM productos
        WHERE id = $1
      `, [req.params.id]);

      if (!producto.rowCount) {
        return res.status(404).json({
          mensaje: "Producto no encontrado"
        });
      }

      // Sharp valida que el archivo sea una imagen
      // procesable, independientemente de su nombre.
      const datos = await sharp(req.file.buffer, {
        limitInputPixels: 25000000
      }).metadata();

      if (!["jpeg", "png", "webp"].includes(datos.format)) {
        return res.status(400).json({
          mensaje: "El archivo no es una imagen compatible"
        });
      }

      await mkdir(carpetaImagenes, {
        recursive: true
      });

      const nombreArchivo = `${randomUUID()}.webp`;

      archivoNuevo = path.join(
        carpetaImagenes,
        nombreArchivo
      );

      // Optimizar sin deformar la fotografía.
      await sharp(req.file.buffer, {
        limitInputPixels: 25000000
      })
        .rotate()
        .resize(1000, 1000, {
          fit: "inside",
          withoutEnlargement: true
        })
        .webp({ quality: 82 })
        .toFile(archivoNuevo);

      const rutaPublica =
        `/uploads/productos/${nombreArchivo}`;

      const anterior = producto.rows[0].imagen;

      // Guardar la dirección en PostgreSQL.
      const actualizado = await db.query(`
        UPDATE productos
        SET imagen = $1,
            actualizado_en = CURRENT_TIMESTAMP
        WHERE id = $2
        RETURNING id
      `, [
        rutaPublica,
        req.params.id
      ]);

      if (!actualizado.rowCount) {
        await unlink(archivoNuevo).catch(() => {});
        return res.status(404).json({
          mensaje: "Producto no encontrado"
        });
      }

      // Borrar la fotografía anterior solo si es
      // un archivo gestionado por nuestra aplicación.
      if (
        anterior &&
        anterior.startsWith("/uploads/productos/")
      ) {
        const anteriorNombre = path.basename(anterior);

        if (/^[a-f0-9-]{36}\.webp$/i.test(anteriorNombre)) {
          await unlink(
            path.join(carpetaImagenes, anteriorNombre)
          ).catch(() => {});
        }
      }

      res.json({
        mensaje: "Fotografía guardada correctamente",
        imagen: rutaPublica
      });

    } catch (err) {
      if (archivoNuevo) {
        await unlink(archivoNuevo).catch(() => {});
      }

      console.error("Error subiendo imagen:", err);

      res.status(500).json({
        mensaje: "No se pudo procesar la fotografía"
      });
    }
  });
});

// ==========================================
// 6. CONSULTAR INVENTARIO COMPLETO
// ==========================================

router.get("/productos", async (req, res) => {
  try {
    const resultado = await db.query(`
      SELECT
        id,
        codigo,
        nombre,
        categoria,
        descripcion,
        precio::float8 AS precio,
        costo::float8 AS costo,
        stock,
        imagen,
        activo
      FROM productos
      ORDER BY id DESC
    `);

    res.json(resultado.rows);

  } catch (error) {
    console.error("Error de inventario:", error);

    res.status(500).json({
      mensaje: "Error al consultar inventario"
    });
  }
});

// ==========================================
// 7. VALIDAR DATOS DE PRODUCTOS
// ==========================================

function validarProducto(datos) {
  const {
    codigo,
    nombre,
    categoria,
    descripcion,
    precio,
    costo,
    stock,
    activo
  } = datos || {};

  if (
    typeof codigo !== "string" ||
    !codigo.trim() ||
    codigo.trim().length > 30 ||

    typeof nombre !== "string" ||
    !nombre.trim() ||
    nombre.trim().length > 150 ||

    typeof categoria !== "string" ||
    !categoria.trim() ||
    categoria.trim().length > 60 ||

    (descripcion != null &&
      (typeof descripcion !== "string" ||
       descripcion.length > 10000)) ||

    typeof precio !== "number" ||
    !Number.isFinite(precio) ||
    precio <= 0 ||
    precio > 99999999.99 ||

    typeof costo !== "number" ||
    !Number.isFinite(costo) ||
    costo < 0 ||
    costo > 99999999.99 ||

    !Number.isInteger(stock) ||
    stock < 0 ||
    stock > 2147483647 ||

    (activo !== undefined &&
      typeof activo !== "boolean")
  ) {
    return null;
  }

  return {
    codigo: codigo.trim().toUpperCase(),
    nombre: nombre.trim(),
    categoria: categoria.trim(),
    descripcion: descripcion || "",
    precio,
    costo,
    stock,
    activo: activo !== false
  };
}

// ==========================================
// 8. REGISTRAR UN PRODUCTO
// CON MOVIMIENTO DE ENTRADA INICIAL
// ==========================================

router.post("/productos", async (req, res) => {
  const p = validarProducto(req.body);

  if (!p) {
    return res.status(400).json({
      mensaje: "Datos de producto inválidos"
    });
  }

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const resultado = await client.query(`
      INSERT INTO productos
        (
          codigo,
          nombre,
          categoria,
          descripcion,
          precio,
          costo,
          stock,
          activo
        )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      RETURNING id
    `, [
      p.codigo,
      p.nombre,
      p.categoria,
      p.descripcion,
      p.precio,
      p.costo,
      p.stock,
      p.activo
    ]);

    const productoId = resultado.rows[0].id;

    // Registrar las existencias iniciales.
    if (p.stock > 0) {
      await client.query(`
        INSERT INTO movimientos_inventario
          (
            producto_id,
            tipo,
            cantidad,
            stock_anterior,
            stock_nuevo,
            observacion
          )
        VALUES
          (
            $1,
            'entrada_inicial',
            $2,
            0,
            $2,
            $3
          )
      `, [
        productoId,
        p.stock,
        `Entrada inicial registrada por ${req.session.usuario}`
      ]);
    }

    await client.query("COMMIT");

    res.status(201).json({
      id: productoId,
      mensaje: "Producto registrado correctamente"
    });

  } catch (error) {
    await client.query("ROLLBACK");

    if (error.code === "23505") {
      return res.status(409).json({
        mensaje: "El código del producto ya existe"
      });
    }

    console.error("Error al crear producto:", error);

    res.status(500).json({
      mensaje: "No se pudo registrar el producto"
    });

  } finally {
    client.release();
  }
});

// ==========================================
// 9. ACTUALIZAR PRODUCTO
// CON HISTORIAL DE AJUSTES DE STOCK
// ==========================================

router.put("/productos/:id", async (req, res) => {
  const p = validarProducto(req.body);

  if (
    !p ||
    !/^[1-9]\d*$/.test(req.params.id)
  ) {
    return res.status(400).json({
      mensaje: "Datos inválidos"
    });
  }

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    // Bloquear el producto mientras se actualiza.
    const anterior = await client.query(`
      SELECT id, stock
      FROM productos
      WHERE id = $1
      FOR UPDATE
    `, [req.params.id]);

    if (!anterior.rowCount) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        mensaje: "Producto no encontrado"
      });
    }

    const stockAnterior = anterior.rows[0].stock;

    // Control de concurrencia: el panel envía el stock que tenía al abrir
    // el formulario. Si entretanto hubo ventas, reservas o cancelaciones,
    // no se pisa el stock real: se avisa para que el administrador revise.
    const stockOriginal = req.body?.stock_original;
    if (
      stockOriginal !== undefined &&
      (!Number.isInteger(stockOriginal) || stockOriginal !== Number(stockAnterior))
    ) {
      await client.query("ROLLBACK");

      return res.status(409).json({
        codigo: "STOCK_CAMBIO",
        mensaje: `El stock cambió mientras editabas (ahora hay ${stockAnterior} unidades). Revisa la cantidad y guarda de nuevo.`,
        stock_actual: Number(stockAnterior)
      });
    }
    const diferencia = p.stock - stockAnterior;

    await client.query(`
      UPDATE productos
      SET
        codigo = $1,
        nombre = $2,
        categoria = $3,
        descripcion = $4,
        precio = $5,
        costo = $6,
        stock = $7,
        activo = $8,
        actualizado_en = CURRENT_TIMESTAMP
      WHERE id = $9
    `, [
      p.codigo,
      p.nombre,
      p.categoria,
      p.descripcion,
      p.precio,
      p.costo,
      p.stock,
      p.activo,
      req.params.id
    ]);

    // Guardar movimiento solo si cambia el stock.
    if (diferencia !== 0) {
      await client.query(`
        INSERT INTO movimientos_inventario
          (
            producto_id,
            tipo,
            cantidad,
            stock_anterior,
            stock_nuevo,
            observacion
          )
        VALUES
          (
            $1,
            'ajuste_manual',
            $2,
            $3,
            $4,
            $5
          )
      `, [
        req.params.id,
        diferencia,
        stockAnterior,
        p.stock,
        `Ajuste manual realizado por ${req.session.usuario}`
      ]);
    }

    await client.query("COMMIT");

    res.json({
      mensaje: "Producto actualizado correctamente",
      ajuste_stock: diferencia
    });

  } catch (error) {
    await client.query("ROLLBACK");

    if (error.code === "23505") {
      return res.status(409).json({
        mensaje: "El código del producto ya existe"
      });
    }

    console.error("Error al actualizar producto:", error);

    res.status(500).json({
      mensaje: "No se pudo actualizar el producto"
    });

  } finally {
    client.release();
  }
});

// ==========================================
// 10. DESACTIVAR PRODUCTO
// BAJA LÓGICA, SIN BORRAR HISTORIAL
// ==========================================

router.delete("/productos/:id", async (req, res) => {
  if (!/^[1-9]\d*$/.test(req.params.id)) {
    return res.status(400).json({
      mensaje: "ID de producto inválido"
    });
  }

  try {
    const resultado = await db.query(`
      UPDATE productos
      SET
        activo = FALSE,
        actualizado_en = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING id
    `, [req.params.id]);

    if (!resultado.rowCount) {
      return res.status(404).json({
        mensaje: "Producto no encontrado"
      });
    }

    res.json({
      mensaje: "Producto desactivado correctamente"
    });

  } catch (error) {
    console.error("Error al desactivar producto:", error);

    res.status(500).json({
      mensaje: "No se pudo desactivar el producto"
    });
  }
});

// ==========================================
// 11. CONSULTAR HISTORIAL DE INVENTARIO
// ==========================================

router.get("/movimientos", async (req, res) => {
  try {
    const resultado = await db.query(`
      SELECT
        m.id,
        m.fecha,
        m.tipo,
        m.cantidad,
        m.stock_anterior,
        m.stock_nuevo,
        m.observacion,

        p.codigo AS producto_codigo,
        p.nombre AS producto_nombre,

        pe.codigo AS pedido_codigo

      FROM movimientos_inventario m

      INNER JOIN productos p
        ON p.id = m.producto_id

      LEFT JOIN pedidos pe
        ON pe.id = m.pedido_id

      ORDER BY m.fecha DESC, m.id DESC

      LIMIT 100
    `);

    res.json(resultado.rows);

  } catch (error) {
    console.error("Error al cargar movimientos:", error);

    res.status(500).json({
      mensaje: "No se pudo consultar el historial de inventario"
    });
  }
});

// ==========================================
// 12. EXPORTAR EL ROUTER
// ==========================================

export default router;
