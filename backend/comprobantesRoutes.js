

import { Router } from "express";

import multer from "multer";

import sharp from "sharp";

import { randomUUID } from "node:crypto";



import {

  mkdir,

  readFile,

  writeFile,

  unlink

} from "node:fs/promises";



import { dirname, join } from "node:path";

import { fileURLToPath } from "node:url";

import { db } from "./db.js";



// ============================================

// TOKEN GAMES

// COMPROBANTES DE PAGO

// ============================================



// Este router debe estar protegido por requiereAdmin

// desde server.js.

//

// No publicar comprobantes mediante express.static.



const router = Router();




const DIR = join(
  process.env.TOKEN_STORAGE_DIR ||
    dirname(fileURLToPath(import.meta.url)),
  "comprobantes_privados"
);



const MAX_BYTES = 5 * 1024 * 1024;



// ============================================

// CONFIGURACIÓN DE ARCHIVOS

// ============================================



const upload = multer({

  storage: multer.memoryStorage(),

  limits: {

    fileSize: MAX_BYTES,

    files: 1

  }

}).single("archivo");



// ============================================

// FUNCIONES DE VALIDACIÓN

// ============================================



const idValido = (valor) =>

  /^[1-9]\d*$/.test(String(valor));



function fechaValida(valor) {

  if (valor == null || valor === "") {

    return true;

  }



  if (

    typeof valor !== "string" ||

    !/^\d{4}-\d{2}-\d{2}$/.test(valor)

  ) {

    return false;

  }



  const fecha = new Date(

    `${valor}T00:00:00Z`

  );



  return (

    !Number.isNaN(fecha.getTime()) &&

    fecha.toISOString().slice(0, 10) === valor

  );

}



function montoValido(valor) {

  return (

    Number.isFinite(valor) &&

    valor > 0 &&

    valor <= 9999999999.99 &&

    Math.abs(

      valor * 100 - Math.round(valor * 100)

    ) < 0.000001

  );

}



const esPdf = (buffer) =>

  buffer.subarray(0, 5).toString("ascii") === "%PDF-";



function respuestaError(res, error, mensaje) {

  console.error(mensaje, error);



  return res.status(500).json({

    mensaje

  });

}



// ============================================

// 1. CONSULTAR COMPROBANTES DE UN PEDIDO

// ============================================



router.get(

  "/pedidos/:id/comprobantes",

  async (req, res) => {

    if (!idValido(req.params.id)) {

      return res.status(400).json({

        mensaje: "Pedido inválido"

      });

    }



    try {

      const pedido = await db.query(

        "SELECT id FROM pedidos WHERE id = $1",

        [req.params.id]

      );



      if (!pedido.rowCount) {

        return res.status(404).json({

          mensaje: "Pedido no encontrado"

        });

      }



      const resultado = await db.query(`

        SELECT

          id,

          pedido_id,

          metodo_pago,

          monto::float8 AS monto,

          referencia,



          TO_CHAR(

            fecha_transferencia,

            'YYYY-MM-DD'

          ) AS fecha_transferencia,



          banco,

          archivo_nombre,

          archivo_tipo,

          estado,

          observaciones,

          creado_en,

          verificado_en



        FROM comprobantes_pago



        WHERE pedido_id = $1



        ORDER BY id DESC

      `, [req.params.id]);



      return res.json(resultado.rows);



    } catch (error) {

      return respuestaError(

        res,

        error,

        "No se pudieron consultar los comprobantes"

      );

    }

  }

);



// ============================================

// 2. ADJUNTAR COMPROBANTE

// ============================================



router.post(

  "/pedidos/:id/comprobantes",

  (req, res) => {

    if (!idValido(req.params.id)) {

      return res.status(400).json({

        mensaje: "Pedido inválido"

      });

    }



    upload(req, res, async (errorUpload) => {

      if (errorUpload) {

        return res.status(400).json({

          mensaje:

            errorUpload.code === "LIMIT_FILE_SIZE"

              ? "Máximo 5 MB por archivo"

              : "Archivo no válido"

        });

      }



      if (!req.file) {

        return res.status(400).json({

          mensaje: "Adjunta una imagen o PDF"

        });

      }



      const {

        monto,

        banco = "",

        referencia = "",

        fecha_transferencia = "",

        observaciones = "",

        metodo_pago = "transferencia"

      } = req.body || {};



      const montoNumerico = Number(monto);



      if (

        !montoValido(montoNumerico) ||

        !fechaValida(fecha_transferencia) ||

        !["transferencia", "deposito"].includes(

          metodo_pago

        ) ||

        [banco, referencia, observaciones].some(

          (valor) => typeof valor !== "string"

        ) ||

        banco.length > 100 ||

        referencia.length > 100 ||

        observaciones.length > 4000

      ) {

        return res.status(400).json({

          mensaje:

            "Revisa monto, fecha, referencia y observaciones"

        });

      }



      let rutaArchivo = null;



      try {

        const pedido = await db.query(`

          SELECT id, estado



          FROM pedidos



          WHERE id = $1

        `, [req.params.id]);



        if (!pedido.rowCount) {

          return res.status(404).json({

            mensaje: "Pedido no encontrado"

          });

        }



        if (pedido.rows[0].estado === "cancelado") {

          return res.status(409).json({

            mensaje:

              "No puedes adjuntar comprobantes a un pedido cancelado"

          });

        }



        const buffer = req.file.buffer;



        let contenido;

        let tipo;

        let extension;



        // ====================================

        // VERIFICAR TIPO DE ARCHIVO

        // ====================================



        if (esPdf(buffer)) {

          contenido = buffer;

          tipo = "application/pdf";

          extension = ".pdf";



        } else {

          let metadata;



          try {

            metadata = await sharp(buffer, {

              limitInputPixels: 20_000_000

            }).metadata();



          } catch {

            return res.status(400).json({

              mensaje:

                "Archivo no reconocido. Adjunta JPG, PNG, WebP o PDF"

            });

          }



          if (

            !["jpeg", "png", "webp"].includes(

              metadata.format

            )

          ) {

            return res.status(400).json({

              mensaje:

                "Solo se permiten JPG, PNG, WebP o PDF"

            });

          }



          // Convertir las imágenes a WebP.



          contenido = await sharp(buffer, {

            limitInputPixels: 20_000_000

          })

            .rotate()

            .webp({ quality: 85 })

            .toBuffer();



          tipo = "image/webp";

          extension = ".webp";

        }



        // ====================================

        // GUARDAR ARCHIVO PRIVADO

        // ====================================



        await mkdir(DIR, {

          recursive: true,

          mode: 0o700

        });



        const nombreInterno =

          randomUUID() + extension;



        rutaArchivo = join(

          DIR,

          nombreInterno

        );



        await writeFile(

          rutaArchivo,

          contenido,

          {

            flag: "wx",

            mode: 0o600

          }

        );



        const nombreOriginal = String(

          req.file.originalname || "comprobante"

        )

          .replace(/[\/\\\x00-\x1f]/g, "_")

          .slice(0, 255);



        // ====================================

        // REGISTRAR EN POSTGRESQL

        // ====================================



        const resultado = await db.query(`

          INSERT INTO comprobantes_pago (

            pedido_id,

            metodo_pago,

            monto,

            referencia,

            fecha_transferencia,

            banco,

            archivo_nombre,

            archivo_ruta,

            archivo_tipo,

            observaciones

          )



          VALUES (

            $1,

            $2,

            $3,

            $4,

            $5::date,

            $6,

            $7,

            $8,

            $9,

            $10

          )



          RETURNING id, estado

        `, [

          req.params.id,

          metodo_pago,

          montoNumerico,

          referencia.trim() || null,

          fecha_transferencia || null,

          banco.trim() || null,

          nombreOriginal,

          nombreInterno,

          tipo,

          observaciones.trim() || null

        ]);



        rutaArchivo = null;



        return res.status(201).json({

          mensaje:

            "Comprobante registrado. Falta verificar el ingreso real en el banco.",

          comprobante: resultado.rows[0]

        });



      } catch (error) {

        if (rutaArchivo) {

          await unlink(rutaArchivo).catch(() => {});

        }



        return respuestaError(

          res,

          error,

          "No se pudo guardar el comprobante"

        );

      }

    });

  }

);



// ============================================

// 3. DESCARGAR COMPROBANTE PRIVADO

// ============================================



router.get(

  "/pedidos/:id/comprobantes/:comprobanteId/archivo",

  async (req, res) => {

    if (

      !idValido(req.params.id) ||

      !idValido(req.params.comprobanteId)

    ) {

      return res.status(400).json({

        mensaje: "Identificador inválido"

      });

    }



    try {

      const resultado = await db.query(`

        SELECT

          archivo_ruta,

          archivo_tipo



        FROM comprobantes_pago



        WHERE id = $1

          AND pedido_id = $2

      `, [

        req.params.comprobanteId,

        req.params.id

      ]);



      if (!resultado.rowCount) {

        return res.status(404).json({

          mensaje: "Archivo no encontrado"

        });

      }



      const nombre =

        resultado.rows[0].archivo_ruta;



      // Solo permitir nombres UUID generados

      // por el servidor.



      if (

        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|webp)$/.test(nombre)

      ) {

        return res.status(500).json({

          mensaje: "Ruta de archivo inválida"

        });

      }



      let archivo;



      try {

        archivo = await readFile(

          join(DIR, nombre)

        );



      } catch (error) {

        if (error.code === "ENOENT") {

          return res.status(404).json({

            mensaje: "Archivo físico no encontrado"

          });

        }



        throw error;

      }



      const extension =

        nombre.endsWith(".pdf") ? "pdf" : "webp";



      res.set(

        "Content-Type",

        extension === "pdf"

          ? "application/pdf"

          : "image/webp"

      );



      res.set(

        "Content-Disposition",

        `attachment; filename="comprobante-${req.params.comprobanteId}.${extension}"`

      );



      res.set(

        "Cache-Control",

        "private, no-store"

      );



      res.set(

        "X-Content-Type-Options",

        "nosniff"

      );



      return res.send(archivo);



    } catch (error) {

      return respuestaError(

        res,

        error,

        "No se pudo descargar el comprobante"

      );

    }

  }

);



// ============================================

// 4. VERIFICAR O RECHAZAR COMPROBANTE

// ============================================



router.patch(

  "/pedidos/:id/comprobantes/:comprobanteId/estado",

  async (req, res) => {

    if (

      !idValido(req.params.id) ||

      !idValido(req.params.comprobanteId)

    ) {

      return res.status(400).json({

        mensaje: "Identificador inválido"

      });

    }



    const { estado } = req.body || {};



    if (

      !["verificado", "rechazado"].includes(

        estado

      )

    ) {

      return res.status(400).json({

        mensaje: "Estado inválido"

      });

    }



    const client = await db.connect();



    try {

      await client.query("BEGIN");



      // Bloquear pedido para evitar

      // verificaciones simultáneas.



      const pedido = await client.query(`

        SELECT

          id,

          estado,

          estado_pago,

          total



        FROM pedidos



        WHERE id = $1



        FOR UPDATE

      `, [req.params.id]);



      if (!pedido.rowCount) {

        await client.query("ROLLBACK");



        return res.status(404).json({

          mensaje: "Pedido no encontrado"

        });

      }



      // Bloquear comprobante.



      const comprobante = await client.query(`

        SELECT

          id,

          monto,

          estado



        FROM comprobantes_pago



        WHERE id = $1

          AND pedido_id = $2



        FOR UPDATE

      `, [

        req.params.comprobanteId,

        req.params.id

      ]);



      if (!comprobante.rowCount) {

        await client.query("ROLLBACK");



        return res.status(404).json({

          mensaje: "Comprobante no encontrado"

        });

      }



      // ====================================

      // VALIDAR ESTADO DEL COMPROBANTE

      // ====================================



      if (

        comprobante.rows[0].estado !== "pendiente"

      ) {

        await client.query("ROLLBACK");



        return res.status(409).json({

          mensaje: "El comprobante ya fue evaluado"

        });

      }



      // ====================================

      // VALIDACIONES AL VERIFICAR

      // ====================================



      if (estado === "verificado") {
        // V20: bloquear una segunda confirmación de cobro.
        // La evidencia puede permanecer adjunta, sin verificar.
        if (pedido.rows[0].estado_pago === "pagado") {
          await client.query("ROLLBACK");
          return res.status(409).json({
            mensaje: "Este pedido ya figura como pagado. No se puede verificar otro cobro."
          });
        }


        if (

          pedido.rows[0].estado === "cancelado"

        ) {

          await client.query("ROLLBACK");



          return res.status(409).json({

            mensaje:

              "No puedes verificar un comprobante de un pedido cancelado"

          });

        }



        // Esta versión solamente acepta

        // el pago completo del pedido.



        const montoComprobante = Math.round(

          Number(comprobante.rows[0].monto) * 100

        );



        const montoPedido = Math.round(

          Number(pedido.rows[0].total) * 100

        );



        if (montoComprobante !== montoPedido) {

          await client.query("ROLLBACK");



          return res.status(409).json({

            mensaje:

              "El comprobante no coincide con el total del pedido. No se admiten abonos parciales."

          });

        }



        // Evitar que un pedido tenga dos

        // comprobantes verificados.



        const yaVerificado = await client.query(`

          SELECT id



          FROM comprobantes_pago



          WHERE pedido_id = $1

            AND estado = 'verificado'

            AND id <> $2



          LIMIT 1

        `, [

          req.params.id,

          req.params.comprobanteId

        ]);



        if (yaVerificado.rowCount) {

          await client.query("ROLLBACK");



          return res.status(409).json({

            mensaje:

              "Este pedido ya tiene otro comprobante verificado"

          });

        }

      }



      // ====================================

      // ACTUALIZAR COMPROBANTE

      // ====================================





await client.query(`

  UPDATE comprobantes_pago

  SET

    estado = $1::varchar,



    verificado_en = CASE

      WHEN $1::varchar = 'verificado'

      THEN CURRENT_TIMESTAMP

      ELSE NULL

    END,



    administrador_id = $2



  WHERE id = $3::bigint

`, [

  estado,

  req.session?.adminId || null,

  req.params.comprobanteId

]);



      // ====================================

      // ACTUALIZAR ESTADO DEL PEDIDO

      // ====================================



      // Si el pedido ya figura como pagado,

      // conservar su fecha original de cobro.

      //

      // Si está pendiente y el comprobante

      // fue verificado, marcarlo como pagado.



      if (

        estado === "verificado" &&

        pedido.rows[0].estado_pago !== "pagado"

      ) {

        await client.query(`

          UPDATE pedidos



          SET

            estado_pago = 'pagado',

            pagado_en = CURRENT_TIMESTAMP,

            actualizado_en = CURRENT_TIMESTAMP



          WHERE id = $1

            AND estado_pago <> 'pagado'

        `, [req.params.id]);

      }



      // ====================================

      // CONFIRMAR TRANSACCIÓN

      // ====================================



      await client.query("COMMIT");



      const pagoYaRegistrado =

        pedido.rows[0].estado_pago === "pagado";



      return res.json({

        mensaje:

          estado === "rechazado"

            ? "Comprobante rechazado; se conservó el historial"

            : pagoYaRegistrado

              ? "Respaldo verificado correctamente. La fecha y el estado del pago existente no cambiaron."

              : "Comprobante verificado y pedido marcado como pagado"

      });



    } catch (error) {

      await client.query("ROLLBACK").catch(() => {});



      return respuestaError(

        res,

        error,

        "No se pudo revisar el comprobante"

      );



    } finally {

      client.release();

    }

  }

);



export default router;