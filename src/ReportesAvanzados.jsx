import { urlRuta } from "./rutas.js";

import { useState } from "react";
import {
  CalendarDays,
  Download,
  Search,
  TrendingUp
} from "lucide-react";
import ExcelJS from "exceljs/dist/exceljs.min.js";
import "./Admin.css";
import API from "./apiConfig.js";
// =====================================
// CONFIGURACIÓN GENERAL
// =====================================


const COLORES = {
  negro: "FF090A13",
  oscuro: "FF111425",
  alterno: "FF161A35",
  fucsia: "FF7944F5",
  rosa: "FF97EFFC",
  blanco: "FFFFFFFF",
  gris: "FFCBD0E3",
  verde: "FF64E5A0"
};

const FORMATO_DINERO = '"$"#,##0.00;[Red]("$"#,##0.00)';

const dinero = (valor) =>
  valor == null
    ? "Sin datos"
    : Number(valor).toLocaleString("es-EC", {
        style: "currency",
        currency: "USD"
      });

function hoyEcuador() {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Guayaquil",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const obtener = (tipo) =>
    partes.find((parte) => parte.type === tipo)?.value;

  return [
    obtener("year"),
    obtener("month"),
    obtener("day")
  ].join("-");
}

function inicioMes(fecha) {
  return fecha.slice(0, 7) + "-01";
}

// Evita que nombres o códigos sean interpretados
// como fórmulas en las celdas de Excel.
function textoSeguro(valor) {
  const texto = String(valor ?? "");

  return /^[\s]*[=+\-@\t\r]/.test(texto)
    ? "'" + texto
    : texto;
}

// =====================================
// COMPONENTE PRINCIPAL
// =====================================

export default function ReportesAvanzados() {
  const hoy = hoyEcuador();

  const [desde, setDesde] = useState(inicioMes(hoy));
  const [hasta, setHasta] = useState(hoy);

  const [resumen, setResumen] = useState(null);
  const [productos, setProductos] = useState([]);

  const [cargando, setCargando] = useState(false);
  const [exportando, setExportando] = useState(false);

  const [error, setError] = useState("");
  const [consultado, setConsultado] = useState(false);

  // =====================================
  // 1. CONSULTAR REPORTES EN POSTGRESQL
  // =====================================

  async function consultar() {
    if (!desde || !hasta || desde > hasta) {
      setError("Selecciona un rango de fechas válido.");
      return;
    }

    setCargando(true);
    setError("");
    setConsultado(false);
    setResumen(null);
    setProductos([]);

    try {
      const parametros = new URLSearchParams({
        desde,
        hasta
      });

      const opciones = {
        credentials: "include"
      };

      const [r1, r2] = await Promise.all([
        fetch(
          `${API}/api/admin/reportes/periodo?${parametros}`,
          opciones
        ),
        fetch(
          `${API}/api/admin/reportes/productos-top?${parametros}`,
          opciones
        )
      ]);

      const [datosResumen, datosProductos] =
        await Promise.all([
          r1.json(),
          r2.json()
        ]);

      if (!r1.ok || !r2.ok) {
        throw new Error(
          datosResumen.mensaje ||
          datosProductos.mensaje ||
          "No se pudo generar el reporte."
        );
      }

      if (!Array.isArray(datosProductos)) {
        throw new Error("Formato de productos inválido.");
      }

      setResumen(datosResumen);
      setProductos(datosProductos);
      setConsultado(true);

    } catch (err) {
      console.error("Error consultando reportes:", err);
      setError(err.message);

    } finally {
      setCargando(false);
    }
  }

  // =====================================
  // 2. GENERAR EXCEL PROFESIONAL
  // =====================================

  async function exportarExcel() {
    if (!resumen || !consultado || exportando) return;

    setExportando(true);
    setError("");

    try {
      const libro = new ExcelJS.Workbook();

      libro.creator = "TOKEN GAMES";
      libro.title = "Reporte financiero TOKEN GAMES";
      libro.subject = "Ventas, costos y rentabilidad";
      libro.created = new Date();

      // -------------------------------------
      // ESTILOS DE CELDAS
      // -------------------------------------

      function estilo(
        celda,
        fondo = COLORES.oscuro,
        color = COLORES.blanco,
        negrita = false
      ) {
        celda.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: fondo }
        };

        celda.font = {
          name: "Aptos",
          size: 11,
          bold: negrita,
          color: { argb: color }
        };

        celda.alignment = {
          vertical: "middle",
          wrapText: true
        };

        celda.border = {
          bottom: {
            style: "hair",
            color: { argb: "FF463563" }
          }
        };
      }

      function colorearFila(
        hoja,
        numero,
        inicio,
        fin,
        fondo
      ) {
        for (let col = inicio; col <= fin; col++) {
          estilo(
            hoja.getRow(numero).getCell(col),
            fondo
          );
        }
      }

      // -------------------------------------
      // INSERTAR LOGO ORIGINAL
      // -------------------------------------

      async function insertarLogo(hoja) {
        try {
          const respuesta = await fetch(urlRuta("/logo.png"));

          if (!respuesta.ok) {
            console.warn("No se encontró public/logo.png");
            return;
          }

          const blob = await respuesta.blob();

          const imagenBase64 = await new Promise(
            (resolve, reject) => {
              const lector = new FileReader();

              lector.onload = () =>
                resolve(lector.result);

              lector.onerror = () =>
                reject(new Error("Error leyendo el logo"));

              lector.readAsDataURL(blob);
            }
          );

          const imagenId = libro.addImage({
            base64: imagenBase64,
            extension: "png"
          });

          hoja.addImage(imagenId, {
            tl: { col: 0.25, row: 0.4 },
            ext: {
              width: 110,
              height: 110
            },
            editAs: "oneCell"
          });

        } catch (err) {
          console.warn(
            "No se pudo incorporar el logo:",
            err
          );
        }
      }

      // -------------------------------------
      // ENCABEZADO CORPORATIVO
      // -------------------------------------

      async function crearEncabezado(hoja, titulo) {
        
hoja.views = [
  {
    state: "normal",
    showGridLines: false
  }
];


        hoja.pageSetup.orientation = "landscape";
        hoja.pageSetup.fitToPage = true;
        hoja.pageSetup.fitToWidth = 1;
        hoja.pageSetup.fitToHeight = 0;

        for (let fila = 1; fila <= 5; fila++) {
          hoja.getRow(fila).height = 24;

          colorearFila(
            hoja,
            fila,
            1,
            6,
            COLORES.negro
          );
        }

        // Reservamos las columnas A-B para el logo.
        hoja.mergeCells("C2:F3");

        const marca = hoja.getCell("C2");

        marca.value = "TOKEN GAMES";

        marca.font = {
          name: "Aptos Display",
          size: 23,
          bold: true,
          color: { argb: COLORES.blanco }
        };

        marca.alignment = {
          horizontal: "center",
          vertical: "middle"
        };

        hoja.mergeCells("C4:F4");

        const subtitulo = hoja.getCell("C4");

        subtitulo.value = titulo;

        subtitulo.font = {
          name: "Aptos",
          size: 13,
          bold: true,
          color: { argb: COLORES.rosa }
        };

        subtitulo.alignment = {
          horizontal: "center",
          vertical: "middle"
        };

        hoja.mergeCells("A7:F7");

        const periodo = hoja.getCell("A7");

        periodo.value =
          `PERÍODO DEL ${resumen.desde} AL ${resumen.hasta}`;

        estilo(
          periodo,
          COLORES.fucsia,
          COLORES.blanco,
          true
        );

        periodo.alignment = {
          horizontal: "center",
          vertical: "middle"
        };

        hoja.getRow(7).height = 32;

        await insertarLogo(hoja);
      }

      // =====================================
      // HOJA 1 - RESUMEN FINANCIERO
      // =====================================

      const hoja = libro.addWorksheet(
        "Resumen financiero"
      );

      hoja.columns = [
        { width: 23 },
        { width: 19 },
        { width: 18 },
        { width: 19 },
        { width: 20 },
        { width: 22 }
      ];

      await crearEncabezado(
        hoja,
        "REPORTE FINANCIERO"
      );

      hoja.mergeCells("A9:F9");

      const tituloResumen = hoja.getCell("A9");

      tituloResumen.value = "RESUMEN DEL PERÍODO";

      estilo(
        tituloResumen,
        COLORES.alterno,
        COLORES.rosa,
        true
      );

      hoja.getRow(9).height = 30;

      const indicadores = [
        {
          nombre: "Ventas cobradas",
          valor: Number(resumen.ventas_cobradas),
          moneda: true
        },
        {
          nombre: "Pedidos cobrados",
          valor: Number(resumen.pedidos_cobrados),
          moneda: false
        },
        {
          nombre: "Unidades vendidas",
          valor: Number(resumen.unidades_vendidas),
          moneda: false
        },
        {
          nombre: "Costo de productos vendidos",
          valor: resumen.costo_productos,
          moneda: true
        },
        {
          nombre: "Margen bruto",
          valor: resumen.margen_bruto,
          moneda: true
        }
      ];

      let numeroFila = 11;

      for (const indicador of indicadores) {
        hoja.mergeCells(
          `A${numeroFila}:C${numeroFila}`
        );

        hoja.mergeCells(
          `D${numeroFila}:F${numeroFila}`
        );

        const etiqueta = hoja.getCell(
          `A${numeroFila}`
        );

        const valor = hoja.getCell(
          `D${numeroFila}`
        );

        etiqueta.value = indicador.nombre;

        valor.value =
          indicador.valor === null ||
          indicador.valor === undefined
            ? "Sin datos"
            : Number(indicador.valor);

        estilo(
          etiqueta,
          COLORES.oscuro,
          COLORES.rosa,
          true
        );

        estilo(
          valor,
          COLORES.oscuro,
          COLORES.blanco,
          true
        );

        valor.alignment = {
          horizontal: "right",
          vertical: "middle"
        };

        if (
          indicador.moneda &&
          typeof valor.value === "number"
        ) {
          valor.numFmt = FORMATO_DINERO;
        }

        hoja.getRow(numeroFila).height = 32;
        numeroFila++;
      }

      // Margen bruto porcentual
      hoja.mergeCells("A17:C17");
      hoja.mergeCells("D17:F17");

      hoja.getCell("A17").value =
        "Margen bruto porcentual";

      const porcentaje = hoja.getCell("D17");

      const ventas = Number(
        resumen.ventas_cobradas
      );

      if (
        resumen.margen_bruto !== null &&
        resumen.margen_bruto !== undefined &&
        ventas > 0
      ) {
        porcentaje.value =
          Number(resumen.margen_bruto) / ventas;

        porcentaje.numFmt = "0.00%";
      } else {
        porcentaje.value = "Sin datos";
      }

      estilo(
        hoja.getCell("A17"),
        COLORES.alterno,
        COLORES.rosa,
        true
      );

      estilo(
        porcentaje,
        COLORES.alterno,
        COLORES.verde,
        true
      );

      porcentaje.alignment = {
        horizontal: "right",
        vertical: "middle"
      };

      hoja.getRow(17).height = 35;

      // Observaciones
      hoja.mergeCells("A20:F20");

      hoja.getCell("A20").value =
        "OBSERVACIONES FINANCIERAS";

      estilo(
        hoja.getCell("A20"),
        COLORES.fucsia,
        COLORES.blanco,
        true
      );

      hoja.getRow(20).height = 30;

      hoja.mergeCells("A21:F23");

      const observacion = hoja.getCell("A21");

      observacion.value =
        Number(resumen.lineas_sin_costo) > 0
          ? `Existen ${resumen.lineas_sin_costo} líneas ` +
            "sin costo histórico. El margen no está completo."
          : "Todos los pedidos cobrados del período " +
            "tienen sus costos históricos registrados.";

      estilo(
        observacion,
        COLORES.oscuro,
        COLORES.gris
      );

      observacion.alignment = {
        vertical: "middle",
        wrapText: true,
        indent: 1
      };

      hoja.mergeCells("A25:F26");

      hoja.getCell("A25").value =
        "Los resultados corresponden a pedidos marcados " +
        "como pagados y no cancelados. El margen bruto " +
        "no incluye gastos operativos, entregas, publicidad, " +
        "comisiones ni impuestos.";

      hoja.getCell("A25").alignment = {
        wrapText: true,
        vertical: "middle"
      };

      // =====================================
      // HOJA 2 - PRODUCTOS MÁS VENDIDOS
      // =====================================

      const hojaProductos = libro.addWorksheet(
        "Productos vendidos"
      );

      hojaProductos.columns = [
        { width: 19 },
        { width: 43 },
        { width: 16 },
        { width: 19 },
        { width: 19 },
        { width: 21 }
      ];

      await crearEncabezado(
        hojaProductos,
        "PRODUCTOS MÁS VENDIDOS"
      );

      const titulos = [
        "Código",
        "Producto",
        "Unidades",
        "Ingresos",
        "Costo",
        "Margen bruto"
      ];

      const filaTitulos = hojaProductos.getRow(9);

      titulos.forEach((titulo, indice) => {
        const celda = filaTitulos.getCell(
          indice + 1
        );

        celda.value = titulo;

        estilo(
          celda,
          COLORES.fucsia,
          COLORES.blanco,
          true
        );

        celda.alignment = {
          horizontal: "center",
          vertical: "middle",
          wrapText: true
        };
      });

      filaTitulos.height = 36;

      productos.forEach((producto, indice) => {
        const fila = hojaProductos.getRow(
          indice + 10
        );

        const costo =
          producto.costo_productos === null ||
          producto.costo_productos === undefined
            ? null
            : Number(producto.costo_productos);

        const ingresos = Number(
          producto.ingresos
        );

        const valores = [
          textoSeguro(producto.codigo),
          textoSeguro(producto.nombre),
          Number(producto.unidades),
          ingresos,
          costo === null ? "Sin datos" : costo,
          costo === null
            ? "Sin datos"
            : ingresos - costo
        ];

        const fondo =
          indice % 2 === 0
            ? COLORES.oscuro
            : COLORES.alterno;

        valores.forEach((valor, columna) => {
          const celda = fila.getCell(
            columna + 1
          );

          celda.value = valor;

          estilo(
            celda,
            fondo,
            COLORES.blanco
          );

          if (
            columna >= 3 &&
            typeof valor === "number"
          ) {
            celda.numFmt = FORMATO_DINERO;
          }

          if (columna === 5) {
            celda.font = {
              name: "Aptos",
              bold: true,
              color: {
                argb: COLORES.verde
              }
            };
          }
        });

        fila.height = 31;
      });

      // Filtros para ordenar y buscar datos.
      if (productos.length > 0) {
        hojaProductos.autoFilter = {
          from: "A9",
          to: `F${productos.length + 9}`
        };
      }

      hojaProductos.views = [{
        state: "frozen",
        ySplit: 9,
        showGridLines: false
      }];

      if (productos.length === 0) {
        hojaProductos.mergeCells("A10:F11");

        hojaProductos.getCell("A10").value =
          "No existen productos vendidos en el período.";

        estilo(
          hojaProductos.getCell("A10"),
          COLORES.oscuro,
          COLORES.gris
        );
      }

      // =====================================
      // 3. DESCARGAR EL ARCHIVO XLSX
      // =====================================

      const buffer = await libro.xlsx.writeBuffer();

      const archivo = new Blob([buffer], {
        type:
          "application/vnd.openxmlformats-officedocument." +
          "spreadsheetml.sheet"
      });

      const url = URL.createObjectURL(archivo);

      const enlace = document.createElement("a");

      enlace.href = url;

      enlace.download =
        `TOKEN_Reporte_Financiero_` +
        `${resumen.desde}_${resumen.hasta}.xlsx`;

      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();

      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);

    } catch (err) {
      console.error(
        "Error generando Excel:",
        err
      );

      setError(
        "No se pudo generar el archivo Excel. " +
        "Revisa la consola del navegador."
      );

    } finally {
      setExportando(false);
    }
  }

  // =====================================
  // 4. GRÁFICO DE PRODUCTOS MÁS VENDIDOS
  // =====================================

  const maxUnidades = Math.max(
    1,
    ...productos.map((p) => Number(p.unidades))
  );

  // =====================================
  // 5. INTERFAZ PRINCIPAL
  // =====================================

  return (
    <section className="admin-seccion">

      <div className="admin-titulo">
        <h2>
          <TrendingUp
            size={23}
            className="reporte-icono"
          />
          Reportes avanzados
        </h2>
      </div>

      {/* FILTROS POR FECHA */}
      <div className="reporte-filtros">

        <label>
          Fecha desde
          <input
            type="date"
            value={desde}
            max={hasta}
            onChange={(e) =>
              setDesde(e.target.value)
            }
          />
        </label>

        <label>
          Fecha hasta
          <input
            type="date"
            value={hasta}
            min={desde}
            onChange={(e) =>
              setHasta(e.target.value)
            }
          />
        </label>

        <button
          type="button"
          className="admin-primario"
          disabled={cargando || exportando}
          onClick={consultar}
        >
          <Search size={18} />
          {cargando
            ? "Consultando..."
            : "Consultar"}
        </button>

      </div>

      {/* ERRORES */}
      {error && (
        <p
          className="admin-aviso"
          role="alert"
        >
          {error}
        </p>
      )}

      {/* MENSAJE INICIAL */}
      {!consultado && !cargando && (
        <p className="costos-descripcion">
          <CalendarDays size={16} />
          {" "}Selecciona el período y presiona Consultar.
        </p>
      )}

      {/* RESULTADOS */}
      {consultado && resumen && (
        <>

          {/* INDICADORES */}
          <div className="admin-resumen">
            {[
              [
                "Ventas cobradas",
                dinero(resumen.ventas_cobradas)
              ],
              [
                "Unidades vendidas",
                resumen.unidades_vendidas
              ],
              [
                "Costo productos",
                dinero(resumen.costo_productos)
              ],
              [
                "Margen bruto",
                dinero(resumen.margen_bruto)
              ]
            ].map(([titulo, valor]) => (
              <div
                className="admin-indicador"
                key={titulo}
              >
                <TrendingUp size={22} />
                <strong>{valor}</strong>
                <span>{titulo}</span>
              </div>
            ))}
          </div>

          {/* AVISO DE COSTOS FALTANTES */}
          {resumen.lineas_sin_costo > 0 && (
            <p className="admin-aviso">
              Existen {resumen.lineas_sin_costo}
              {" "}líneas sin costo histórico.
              El margen no estará completo
              hasta registrar esa información.
            </p>
          )}

          {/* PRODUCTOS MÁS VENDIDOS */}
          <div className="admin-titulo">
            <h3>Productos más vendidos</h3>

            <button
              type="button"
              className="admin-primario"
              onClick={exportarExcel}
              disabled={exportando || cargando}
            >
              <Download size={18} />
              {exportando
                ? "Generando Excel..."
                : "Descargar Excel profesional"}
            </button>
          </div>

          {/* RANKING DE PRODUCTOS */}
          <div className="reporte-ranking">

            {productos.map((p) => (
              <div
                className="reporte-producto"
                key={`${p.producto_id}-${p.nombre}`}
              >
                <div className="reporte-producto-cabecera">

                  <div>
                    <strong>{p.nombre}</strong>
                    <small>{p.codigo}</small>
                  </div>

                  <div className="reporte-producto-numeros">
                    <strong>
                      {p.unidades} unidades
                    </strong>
                    <span>
                      {dinero(p.ingresos)}
                    </span>
                  </div>

                </div>

                <div className="reporte-barra-fondo">
                  <div
                    className="reporte-barra"
                    style={{
                      width: `${
                        Number(p.unidades) /
                        maxUnidades * 100
                      }%`
                    }}
                  />
                </div>

              </div>
            ))}

            {productos.length === 0 && (
              <p className="admin-vacio">
                No existen ventas cobradas
                en este período.
              </p>
            )}
          </div>

        </>
      )}

    </section>
  );
}
