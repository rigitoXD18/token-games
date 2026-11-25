
import { Router } from "express";
import ExcelJS from "exceljs";
import { db } from "./db.js";

const router = Router();

function fechaValida(valor) {
  if (!valor) return true;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return false;
  }

  const fecha = new Date(`${valor}T00:00:00Z`);

  return (
    !Number.isNaN(fecha.getTime()) &&
    fecha.toISOString().slice(0, 10) === valor
  );
}

function textoSeguro(valor) {
  const texto = String(valor ?? "");

  return /^[\s]*[=+\-@\t\r]/.test(texto)
    ? "'" + texto
    : texto;
}

const dinero = (valor) => Number(valor || 0);

router.get("/pagos/exportar-excel", async (req, res) => {
  const {
    buscar = "",
    estado = "",
    desde = "",
    hasta = ""
  } = req.query;

  if (
    [buscar, estado, desde, hasta].some(
      (v) => typeof v !== "string"
    ) ||
    buscar.length > 120 ||
    !["", "pendiente", "verificado", "rechazado"].includes(
      estado
    ) ||
    !fechaValida(desde) ||
    !fechaValida(hasta) ||
    (desde && hasta && desde > hasta)
  ) {
    return res.status(400).json({
      mensaje: "Los filtros del reporte no son válidos"
    });
  }

  const parametros = [
    buscar.trim(),
    estado,
    desde || null,
    hasta || null
  ];

  const filtros = `
    WHERE (
      $1::text = ''
      OR p.codigo ILIKE '%' || $1::text || '%'
      OR p.cliente_nombre ILIKE '%' || $1::text || '%'
      OR COALESCE(c.referencia, '') ILIKE
        '%' || $1::text || '%'
      OR COALESCE(c.banco, '') ILIKE
        '%' || $1::text || '%'
    )
    AND (
      $2::text = ''
      OR c.estado = $2::varchar
    )
    AND (
      $3::date IS NULL
      OR (
        c.creado_en AT TIME ZONE 'America/Guayaquil'
      )::date >= $3::date
    )
    AND (
      $4::date IS NULL
      OR (
        c.creado_en AT TIME ZONE 'America/Guayaquil'
      )::date <= $4::date
    )
  `;

  try {
    // Evitar generar archivos demasiado grandes.
    const conteo = await db.query(`
      SELECT COUNT(*)::integer AS total
      FROM comprobantes_pago c
      JOIN pedidos p ON p.id = c.pedido_id
      ${filtros}
    `, parametros);

    const total = conteo.rows[0].total;

    if (total > 10000) {
      return res.status(413).json({
        mensaje:
          "El reporte supera los 10.000 comprobantes. Aplica filtros más específicos."
      });
    }

    const consulta = await db.query(`
      SELECT
        c.id,
        p.codigo AS pedido,
        p.cliente_nombre AS cliente,
        p.cliente_telefono AS telefono,
        p.estado_pago,
        p.total::float8 AS total_pedido,
        c.metodo_pago,
        c.banco,
        c.referencia,
        c.monto::float8 AS monto,
        c.estado,
        c.archivo_nombre,
        c.observaciones,

        TO_CHAR(
          c.fecha_transferencia,
          'YYYY-MM-DD'
        ) AS fecha_transferencia,

        TO_CHAR(
          c.creado_en AT TIME ZONE 'America/Guayaquil',
          'YYYY-MM-DD HH24:MI'
        ) AS registrado_en,

        TO_CHAR(
          c.verificado_en AT TIME ZONE 'America/Guayaquil',
          'YYYY-MM-DD HH24:MI'
        ) AS verificado_en

      FROM comprobantes_pago c
      JOIN pedidos p ON p.id = c.pedido_id

      ${filtros}

      ORDER BY c.creado_en DESC, c.id DESC
    `, parametros);

    const filas = consulta.rows;

    const cantidadEstado = (estadoBuscado) =>
      filas.filter((f) => f.estado === estadoBuscado).length;

    const sumaEstado = (estadoBuscado) =>
      filas.reduce(
        (suma, f) =>
          suma + (f.estado === estadoBuscado
            ? dinero(f.monto)
            : 0),
        0
      );

    const libro = new ExcelJS.Workbook();

    libro.creator = "TOKEN GAMES";
    libro.subject = "Control de pagos y comprobantes";
    libro.title = "Reporte de comprobantes";
    libro.created = new Date();

    const resumen = libro.addWorksheet("Resumen", {
      views: [{ showGridLines: false }]
    });

    const detalle = libro.addWorksheet("Comprobantes", {
      views: [{
        state: "frozen",
        ySplit: 6,
        showGridLines: false
      }]
    });

    const ROSA = "FF723AF5";
    const NEGRO = "FF0F111D";
    const OSCURO = "FF181B31";
    const BLANCO = "FFFFFFFF";
    const ROSA_SUAVE = "FFB5F3FD";

    const formatoMoneda = '"$"#,##0.00;[Red]("$"#,##0.00)';

    function titulo(hoja, rango, texto) {
      hoja.mergeCells(rango);
      const celda = hoja.getCell(
        rango.split(":")[0]
      );

      celda.value = texto;
      celda.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: NEGRO }
      };
      celda.font = {
        bold: true,
        size: 20,
        color: { argb: BLANCO }
      };
      celda.alignment = {
        vertical: "middle",
        horizontal: "center"
      };
    }

    function cabecera(celda) {
      celda.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: ROSA }
      };
      celda.font = {
        bold: true,
        color: { argb: BLANCO }
      };
      celda.alignment = {
        vertical: "middle",
        wrapText: true
      };
    }

    // ========================================
    // HOJA 1 - RESUMEN
    // ========================================

    resumen.columns = [
      { width: 30 },
      { width: 25 },
      { width: 25 },
      { width: 25 }
    ];

    titulo(resumen, "A1:D2", "TOKEN GAMES");
    resumen.getRow(1).height = 30;
    resumen.getRow(2).height = 30;

    resumen.mergeCells("A4:D4");
    resumen.getCell("A4").value =
      "REPORTE DE PAGOS Y COMPROBANTES";
    resumen.getCell("A4").font = {
      bold: true,
      size: 14,
      color: { argb: ROSA }
    };

    const indicadores = [
      ["Comprobantes registrados", filas.length],
      ["Comprobantes pendientes", cantidadEstado("pendiente")],
      ["Comprobantes verificados", cantidadEstado("verificado")],
      ["Comprobantes rechazados", cantidadEstado("rechazado")],
      ["Importe verificado", sumaEstado("verificado")],
      ["Importe pendiente de revisión", sumaEstado("pendiente")]
    ];

    indicadores.forEach(([nombre, valor], i) => {
      const fila = 6 + i;

      resumen.getCell(`A${fila}`).value = nombre;
      resumen.getCell(`B${fila}`).value = valor;

      resumen.getCell(`A${fila}`).font = {
        bold: true,
        color: { argb: ROSA_SUAVE }
      };

      if (fila >= 10) {
        resumen.getCell(`B${fila}`).numFmt =
          formatoMoneda;
      }

      resumen.getRow(fila).height = 25;
    });

    resumen.getCell("A14").value = "FILTROS APLICADOS";
    resumen.getCell("A14").font = {
      bold: true,
      color: { argb: ROSA }
    };

    const datosFiltros = [
      ["Búsqueda", buscar || "Todas"],
      ["Estado", estado || "Todos"],
      ["Desde", desde || "Sin límite"],
      ["Hasta", hasta || "Sin límite"]
    ];

    datosFiltros.forEach(([nombre, valor], i) => {
      resumen.getCell(`A${16 + i}`).value = nombre;
      resumen.getCell(`B${16 + i}`).value =
        textoSeguro(valor);
    });

    resumen.mergeCells("A22:D23");
    resumen.getCell("A22").value =
      "El importe verificado es un respaldo de los pagos registrados. " +
      "No debe sumarse nuevamente a las ventas cobradas.";
    resumen.getCell("A22").alignment = {
      wrapText: true,
      vertical: "middle"
    };
    resumen.getCell("A22").font = {
      italic: true,
      color: { argb: ROSA }
    };

    // ========================================
    // HOJA 2 - DETALLE
    // ========================================

    detalle.columns = [
      { width: 12 },
      { width: 25 },
      { width: 30 },
      { width: 17 },
      { width: 17 },
      { width: 17 },
      { width: 18 },
      { width: 18 },
      { width: 24 },
      { width: 18 },
      { width: 19 },
      { width: 20 },
      { width: 20 },
      { width: 18 },
      { width: 36 },
      { width: 40 }
    ];

    titulo(
      detalle,
      "A1:P2",
      "TOKEN GAMES | HISTORIAL DE COMPROBANTES"
    );

    detalle.mergeCells("A4:P4");
    detalle.getCell("A4").value =
      `Registros exportados: ${filas.length}`;
    detalle.getCell("A4").font = {
      bold: true,
      color: { argb: ROSA }
    };

    const encabezados = [
      "ID",
      "Pedido",
      "Cliente",
      "Teléfono",
      "Estado pago",
      "Total pedido",
      "Método",
      "Banco",
      "Referencia",
      "Monto",
      "Estado comprobante",
      "Fecha transferencia",
      "Registrado",
      "Verificado",
      "Nombre del archivo",
      "Observaciones"
    ];

    const filaCabecera = detalle.getRow(6);
    filaCabecera.values = encabezados;
    filaCabecera.height = 33;

    filaCabecera.eachCell((celda) => {
      cabecera(celda);
    });

    filas.forEach((f, indice) => {
      const fila = detalle.getRow(indice + 7);

      fila.values = [
        Number(f.id),
        textoSeguro(f.pedido),
        textoSeguro(f.cliente),
        textoSeguro(f.telefono),
        textoSeguro(f.estado_pago),
        dinero(f.total_pedido),
        textoSeguro(f.metodo_pago),
        textoSeguro(f.banco),
        textoSeguro(f.referencia),
        dinero(f.monto),
        textoSeguro(f.estado),
        f.fecha_transferencia || "",
        f.registrado_en || "",
        f.verificado_en || "",
        textoSeguro(f.archivo_nombre),
        textoSeguro(f.observaciones)
      ];

      fila.height = 25;

      fila.eachCell((celda) => {
        celda.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: {
            argb: indice % 2 === 0
              ? "FFEDEFF6"
              : "FFFFFFFF"
          }
        };

        celda.font = {
          color: { argb: OSCURO },
          size: 10
        };

        celda.alignment = {
          vertical: "middle"
        };
      });

      fila.getCell(6).numFmt = formatoMoneda;
      fila.getCell(10).numFmt = formatoMoneda;
    });

    detalle.autoFilter = {
      from: "A6",
      to: `P${Math.max(6, filas.length + 6)}`
    };

    const buffer = await libro.xlsx.writeBuffer();

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    res.setHeader(
      "Content-Disposition",
      'attachment; filename="TOKEN_Historial_Pagos.xlsx"'
    );

    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");

    return res.send(Buffer.from(buffer));

  } catch (error) {
    console.error(
      "Error exportando historial de pagos:",
      error
    );

    return res.status(500).json({
      mensaje: "No se pudo generar el reporte Excel"
    });
  }
});

export default router;
