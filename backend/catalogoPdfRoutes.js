
import { Router } from "express";
import { db } from "./db.js";

import puppeteer from "puppeteer";
import QRCode from "qrcode";
import sharp from "sharp";

import { whatsappComercial, whatsappLegible } from "./configuracionComercial.js";

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const router = Router();

const __dirname = path.dirname(
  fileURLToPath(import.meta.url)
);


const CARPETA_PRODUCTOS = process.env.TOKEN_STORAGE_DIR
  ? path.join(process.env.TOKEN_STORAGE_DIR, "productos")
  : path.join(__dirname, "uploads", "productos");


const CATEGORIAS = [
  "Todas",
  "Videojuegos",
  "Consolas",
  "Streaming",
  "Gift Cards",
  "Accesorios"
];

function escapar(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function precio(valor) {
  return new Intl.NumberFormat("es-EC", {
    style: "currency",
    currency: "USD"
  }).format(Number(valor || 0));
}

function fechaActual() {
  return new Intl.DateTimeFormat("es-EC", {
    timeZone: "America/Guayaquil",
    dateStyle: "long",
    timeStyle: "short"
  }).format(new Date());
}

function fechaArchivo() {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Guayaquil",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const obtener = (tipo) =>
    partes.find((p) => p.type === tipo)?.value;

  return [
    obtener("year"),
    obtener("month"),
    obtener("day")
  ].join("-");
}

// ==========================================
// ARCHIVOS DE IMÁGENES
// ==========================================

function archivoDataURL(archivo) {
  if (!archivo || !fs.existsSync(archivo)) {
    return null;
  }

  const ext = path.extname(archivo).toLowerCase();

  const tipos = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".svg": "image/svg+xml"
  };

  const mime = tipos[ext];

  if (!mime) return null;

  try {
    const contenido = fs.readFileSync(archivo);

    return `data:${mime};base64,${contenido.toString("base64")}`;
  } catch (error) {
    console.error(
      "No se pudo leer imagen:",
      archivo,
      error.message
    );
    return null;
  }
}

// Fotografías reales del inventario, reducidas a 640 px en JPEG para que
// el PDF sea ligero y fácil de compartir (Chromium incrusta el JPEG tal cual).
const cacheFotos = new Map();

async function obtenerFotoProducto(imagen) {
  if (
    typeof imagen !== "string" ||
    !/^\/uploads\/productos\/[a-zA-Z0-9-]+\.webp$/.test(
      imagen
    )
  ) {
    return null;
  }

  const archivo = path.join(
    CARPETA_PRODUCTOS,
    path.basename(imagen)
  );

  if (cacheFotos.has(archivo)) return cacheFotos.get(archivo);
  if (!fs.existsSync(archivo)) return null;

  let foto;

  try {
    const jpeg = await sharp(archivo, { limitInputPixels: 25000000 })
      .resize(640, 640, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#090a16" })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();

    foto = `data:image/jpeg;base64,${jpeg.toString("base64")}`;
  } catch {
    foto = archivoDataURL(archivo);
  }

  if (cacheFotos.size > 500) cacheFotos.clear();
  cacheFotos.set(archivo, foto);
  return foto;
}

// Logo original de TOKEN GAMES, reducido una sola vez (1.2 MB → ~40 KB)
// para no incrustar la imagen completa en cada PDF.
let logoEnCache;

async function obtenerLogo() {
  if (logoEnCache !== undefined) return logoEnCache;

  const candidatos = [
    path.join(__dirname, "assets", "logo-token.png"),
    path.join(__dirname, "assets", "logo-token.jpg"),
    path.join(__dirname, "assets", "logo.png"),
    path.join(__dirname, "..", "public", "logo.png")
  ];

  logoEnCache = null;

  for (const archivo of candidatos) {
    if (!fs.existsSync(archivo)) continue;

    try {
      // El logo tiene fondo oscuro opaco: JPEG pesa mucho menos en el PDF.
      const jpeg = await sharp(archivo)
        .resize(420, 420, { fit: "inside" })
        .flatten({ background: "#090a16" })
        .jpeg({ quality: 86, mozjpeg: true })
        .toBuffer();
      logoEnCache = `data:image/jpeg;base64,${jpeg.toString("base64")}`;
    } catch {
      logoEnCache = archivoDataURL(archivo);
    }

    break;
  }

  return logoEnCache;
}

// Nova y Bit (copias reducidas de public/mascotas en backend/assets),
// convertidas una vez a JPEG: Chromium incrusta WebP como mapa de bits.
let mascotasEnCache;

async function obtenerMascotas() {
  if (mascotasEnCache) return mascotasEnCache;

  const carpeta = path.join(__dirname, "assets", "mascotas");
  const cargar = async (nombre) => {
    const archivo = path.join(carpeta, `${nombre}.webp`);
    if (!fs.existsSync(archivo)) return null;

    try {
      const jpeg = await sharp(archivo)
        .resize(400, 400)
        .flatten({ background: "#07080f" })
        .jpeg({ quality: 84, mozjpeg: true })
        .toBuffer();
      return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
    } catch {
      return archivoDataURL(archivo);
    }
  };

  mascotasEnCache = {
    nova: await cargar("nova"),
    bit: await cargar("bit")
  };

  return mascotasEnCache;
}

// ==========================================
// TARJETA INDIVIDUAL
// ==========================================

function generarTarjeta(producto, mostrarPrecios) {
  // La foto se prepara antes (asíncrona) en la ruta.
  const foto = producto.fotoDataURL;

  const imagenHTML = foto
    ? `
      <img
        class="producto-imagen"
        src="${foto}"
        alt=""
      />
    `
    : `
      <div class="producto-placeholder">
        <strong>TOKEN GAMES</strong>
        <span>IMAGEN PRÓXIMAMENTE</span>
      </div>
    `;

  return `
    <article class="producto-card">
      <div class="producto-foto">
        ${imagenHTML}
      </div>

      <div class="producto-info">
        <div class="producto-categoria">
          ${escapar(producto.categoria)}
        </div>

        <h3 class="producto-nombre">
          ${escapar(producto.nombre)}
        </h3>

        <p class="producto-descripcion">
          ${escapar(
            producto.descripcion ||
            "Producto de nuestra colección."
          )}
        </p>

        <div class="producto-inferior">
          <strong class="producto-precio">
            ${
              mostrarPrecios
                ? precio(producto.precio)
                : "CONSULTAR PRECIO"
            }
          </strong>

          ${
            Number(producto.stock) > 0
              ? `<span class="producto-disponible">● DISPONIBLE</span>`
              : `<span class="producto-agotado">AGOTADO</span>`
          }
        </div>
      </div>
    </article>
  `;
}

// ==========================================
// PÁGINAS DE PRODUCTOS
// ==========================================

function generarPaginasProductos(
  productos,
  mostrarPrecios,
  categoria
) {
  const POR_PAGINA = 4;

  const totalPaginas = Math.ceil(
    productos.length / POR_PAGINA
  );

  let html = "";

  for (
    let inicio = 0;
    inicio < productos.length;
    inicio += POR_PAGINA
  ) {
    const pagina = Math.floor(inicio / POR_PAGINA) + 1;

    const grupo = productos.slice(
      inicio,
      inicio + POR_PAGINA
    );

    const tarjetas = grupo.map(
      (p) => generarTarjeta(p, mostrarPrecios)
    ).join("");

    html += `
      <section class="pagina pagina-productos">
        <header class="pagina-header">
          <div class="marca-mini">
            <strong>TOKEN GAMES</strong>
            <span>VIDEOJUEGOS / STREAMING</span>
          </div>

          <span class="pagina-numero">
            COLECCIÓN ${pagina} / ${totalPaginas}
          </span>
        </header>

        <div class="coleccion-titulo">
          <div>
            <span class="eyebrow">
              CATÁLOGO ACTUALIZADO
            </span>

            <h2>
              ${
                categoria === "Todas"
                  ? "Nuestra colección"
                  : escapar(categoria)
              }<em>.</em>
            </h2>

            <p>
              Productos disponibles · ${escapar(fechaActual())}
            </p>
          </div>
        </div>

        <div class="productos-grid">
          ${tarjetas}
        </div>

        <footer class="pagina-pie">
          <div>
            <strong>TOKEN GAMES STORE</strong>
            <span>
              Entrega digital en minutos · Pedidos por WhatsApp
            </span>
          </div>

          <span>
            CÓDIGOS OFICIALES
          </span>
        </footer>
      </section>
    `;
  }

  return html;
}

// ==========================================
// CONSTRUIR DOCUMENTO HTML
// ==========================================

function construirHTML({
  productos,
  mostrarPrecios,
  categoria,
  logo,
  qr,
  whatsapp,
  mascotas
}) {
  // Privacidad: el catálogo es para clientes, así que no se publica
  // el total de unidades en inventario (dato interno).
  const totalCategorias = new Set(
    productos.map((p) => p.categoria)
  ).size;

  const paginasProductos = generarPaginasProductos(
    productos,
    mostrarPrecios,
    categoria
  );

  return `
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />

<title>TOKEN GAMES - Catálogo Premium</title>

<style>
  @page {
    size: A4;
    margin: 0;
  }

  * {
    box-sizing: border-box;
  }

  html,
  body {
    margin: 0;
    padding: 0;
    font-family: Arial, Helvetica, sans-serif;
    background: #090a16;
    color: #ffffff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .pagina {
    width: 210mm;
    height: 297mm;
    padding: 13mm;
    position: relative;
    overflow: hidden;
    break-after: page;
    page-break-after: always;
    background:
      radial-gradient(
        circle at 95% 0%,
        rgba(139, 93, 246, 0.16),
        transparent 42%
      ),
      #090a16;
  }

  .pagina:last-child {
    break-after: auto;
    page-break-after: auto;
  }

  /* ===================================
     PORTADA
  =================================== */

  .portada {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }

  .portada-superior {
    display: flex;
    justify-content: space-between;
    gap: 12mm;
    align-items: flex-start;
  }

  .portada-logo {
    width: 27mm;
    height: 27mm;
    object-fit: contain;
    border-radius: 5mm;
    border: 1px solid #463563;
    background: #16192d;
  }

  .portada-marca {
    display: flex;
    align-items: center;
    gap: 5mm;
  }

  .portada-marca strong {
    display: block;
    font-size: 24px;
    letter-spacing: 1px;
  }

  .portada-marca span {
    display: block;
    margin-top: 3mm;
    color: #81ebfc;
    font-size: 10px;
    letter-spacing: 2px;
  }

  .portada-qr {
    width: 43mm;
    padding: 4mm;
    text-align: center;
    background: #12152a;
    border: 1px solid #453561;
    border-radius: 5mm;
  }

  .portada-qr img {
    width: 31mm;
    height: 31mm;
    background: white;
    border-radius: 3mm;
    padding: 2mm;
  }

  .portada-qr strong {
    display: block;
    margin-top: 3mm;
    font-size: 10px;
    letter-spacing: 1px;
  }

  .portada-qr span {
    display: block;
    margin-top: 2mm;
    font-size: 8px;
    line-height: 1.5;
    color: #b7bccf;
  }

  .eyebrow {
    font-size: 10px;
    color: #7aeafc;
    font-weight: 800;
    letter-spacing: 2px;
  }

  .portada-central {
    padding: 0 2mm;
  }

  .portada-central h1 {
    font-size: 57px;
    line-height: 1.04;
    margin: 12mm 0 8mm;
    letter-spacing: -2px;
  }

  .rosa {
    color: #8e61f7;
  }

  .portada-central p {
    max-width: 135mm;
    color: #c0c4d6;
    font-size: 15px;
    line-height: 1.7;
  }

  .portada-estadisticas {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 4mm;
    margin-top: 15mm;
  }

  .estadistica {
    border: 1px solid #49366a;
    border-radius: 4mm;
    padding: 5mm;
    background: #14172c;
  }

  .estadistica small {
    display: block;
    color: #aeb3c9;
    font-size: 9px;
    letter-spacing: 1px;
  }

  .estadistica strong {
    display: block;
    font-size: 25px;
    margin-top: 3mm;
  }

  .portada-inferior {
    padding-top: 8mm;
    border-top: 1px solid #49366a;
    color: #b8bdd3;
    font-size: 11px;
    line-height: 1.7;
  }

  .portada-inferior strong {
    display: block;
    font-size: 15px;
    color: white;
    margin-bottom: 2mm;
  }

  /* ===================================
     PÁGINAS DE PRODUCTOS
  =================================== */

  .pagina-productos {
    display: flex;
    flex-direction: column;
  }

  .pagina-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-bottom: 5mm;
    border-bottom: 1px solid #4b376d;
    flex-shrink: 0;
  }

  .marca-mini strong {
    display: block;
    font-size: 19px;
    color: #7bebfc;
  }

  .marca-mini span {
    display: block;
    font-size: 8px;
    color: #adb3ca;
    letter-spacing: 2px;
    margin-top: 1mm;
  }

  .pagina-numero {
    font-size: 9px;
    color: #9fa8cb;
    letter-spacing: 1px;
  }

  .coleccion-titulo {
    display: flex;
    align-items: center;
    padding: 7mm 0;
    flex-shrink: 0;
  }

  .coleccion-titulo h2 {
    margin: 3mm 0 2mm;
    font-size: 30px;
  }

  .coleccion-titulo em {
    font-style: normal;
    color: #8b5df6;
  }

  .coleccion-titulo p {
    margin: 0;
    color: #aaaebd;
    font-size: 10px;
  }

  .productos-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: repeat(2, 99mm);
    gap: 5mm;
    flex-shrink: 0;
  }

  .producto-card {
    min-width: 0;
    height: 99mm;
    display: flex;
    flex-direction: column;
    border-radius: 5mm;
    overflow: hidden;
    border: 1px solid #3f2d5e;
    background: #15182c;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .producto-foto {
    height: 49mm;
    padding: 3mm;
    background: #222641;
    flex-shrink: 0;
  }

  .producto-imagen {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    border-radius: 3mm;
  }

  .producto-placeholder {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    background: #302c47;
    border-radius: 3mm;
    color: #8aedfc;
  }

  .producto-placeholder strong {
    font-size: 18px;
  }

  .producto-placeholder span {
    font-size: 8px;
    margin-top: 3mm;
  }

  .producto-info {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    padding: 4mm;
  }

  .producto-categoria {
    color: #61e6fb;
    font-size: 9px;
    font-weight: 800;
    text-transform: uppercase;
    margin-bottom: 2mm;
  }

  .producto-nombre {
    margin: 0 0 2mm;
    color: #ffffff;
    font-size: 15px;
    line-height: 1.2;
    max-height: 13mm;
    overflow: hidden;
  }

  .producto-descripcion {
    margin: 0;
    color: #c1c5d4;
    font-size: 10px;
    line-height: 1.4;
    max-height: 13mm;
    overflow: hidden;
  }

  .producto-inferior {
    margin-top: auto;
    display: flex;
    flex-direction: column;
    gap: 2mm;
    padding-top: 2mm;
  }

  .producto-precio {
    color: #9064f7;
    font-size: 19px;
  }

  .producto-disponible {
    color: #a7f2c4;
    font-size: 9px;
    font-weight: 800;
  }

  .pagina-pie {
    margin-top: auto;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 4mm;
    padding-top: 4mm;
    border-top: 1px solid #49366a;
    flex-shrink: 0;
  }

  .pagina-pie strong {
    display: block;
    font-size: 10px;
    color: #ffffff;
  }

  .pagina-pie span {
    display: block;
    font-size: 8px;
    color: #aeb3c9;
    margin-top: 2mm;
  }

  /* ===================================
     IDENTIDAD TOKEN GAMES (V14)
  =================================== */

  .portada-central h1,
  .coleccion-titulo h2,
  .producto-nombre,
  .producto-precio {
    font-family: Georgia, "DejaVu Serif", "Times New Roman", serif;
    font-weight: 400;
  }

  .portada-central h1 {
    letter-spacing: -1px;
  }

  .portada-qr b {
    display: block;
    margin-top: 1.5mm;
    color: #ffffff;
    font-size: 10px;
    letter-spacing: 0.5px;
  }

  .portada-qr-texto {
    padding: 6mm 4mm;
  }

  .portada-qr-texto span {
    font-size: 10px;
  }

  .portada-mascotas {
    position: absolute;
    right: 10mm;
    top: 86mm;
    display: flex;
    align-items: flex-end;
    pointer-events: none;
  }

  .portada-mascotas img {
    width: 46mm;
    height: 46mm;
    object-fit: cover;
    border-radius: 50%;
    border: 0.6mm solid rgba(151, 110, 247, 0.75);
    box-shadow: 0 0 10mm rgba(121, 68, 245, 0.45);
  }

  .portada-mascotas img:first-child {
    transform: translateX(6mm) translateY(-8mm);
  }

  .portada-mascotas img:last-child {
    transform: translateX(-6mm) translateY(8mm);
  }

  .producto-agotado {
    font-size: 8px;
    font-weight: 800;
    letter-spacing: 1px;
    color: #ffc879;
  }
</style>
</head>

<body>

<!-- ==================================
     PORTADA EN PÁGINA INDEPENDIENTE
================================== -->

<section class="pagina portada">

  <div class="portada-superior">
    <div class="portada-marca">

      ${
        logo
          ? `<img
               class="portada-logo"
               src="${logo}"
               alt="Logo TOKEN GAMES"
             />`
          : `<div class="portada-logo"></div>`
      }

      <div>
        <strong>TOKEN GAMES</strong>
        <span>VIDEOJUEGOS / STREAMING</span>
      </div>
    </div>

    ${
      qr
        ? `<div class="portada-qr">
            <img src="${qr}" alt="QR WhatsApp" />
            <strong>ESCANEA Y COMPRA</strong>
            <span>
              Escríbenos directamente por WhatsApp${
                whatsapp ? `<br /><b>${escapar(whatsapp)}</b>` : "."
              }
            </span>
          </div>`
        : `<div class="portada-qr portada-qr-texto">
            <strong>PEDIDOS POR WHATSAPP</strong>
            <span>
              ${
                whatsapp
                  ? `WhatsApp<br /><b>${escapar(whatsapp)}</b>`
                  : "Soporte gamer personalizado."
              }
            </span>
          </div>`
    }
  </div>

  ${
    mascotas?.nova && mascotas?.bit
      ? `<div class="portada-mascotas">
          <img src="${mascotas.nova}" alt="Nova" />
          <img src="${mascotas.bit}" alt="Bit" />
        </div>`
      : ""
  }

  <div class="portada-central">

    <span class="eyebrow">
      CATÁLOGO DISPONIBLE DEL DÍA
    </span>

    <h1>
      EL CATÁLOGO<br />
      GAMER<br />
      <span class="rosa">DISPONIBLE.</span>
    </h1>

    <p>
      Videojuegos, consolas, gift cards y
      servicios de streaming disponibles hoy.
      Pide por WhatsApp y juega en minutos.
    </p>

    <div class="portada-estadisticas">
      <div class="estadistica">
        <small>PRODUCTOS</small>
        <strong>${productos.length}</strong>
      </div>

      <div class="estadistica">
        <small>CATEGORÍAS</small>
        <strong>${totalCategorias}</strong>
      </div>

      <div class="estadistica">
        <small>COLECCIÓN</small>
        <strong style="font-size:14px">
          ${escapar(categoria)}
        </strong>
      </div>
    </div>
  </div>

  <div class="portada-inferior">
    <strong>TOKEN GAMES STORE</strong>
    Actualizado: ${escapar(fechaActual())}<br />
    Marcas registradas de sus respectivos dueños.<br />
    Disponibilidad y precios sujetos a cambios.
    Productos digitales con entrega inmediata.
  </div>

</section>

<!-- ==================================
     PRODUCTOS EN PÁGINAS INDEPENDIENTES
================================== -->

${paginasProductos}

</body>
</html>
`;
}

// ==========================================
// GENERAR PDF
// GET /api/admin/catalogo-pdf
// ==========================================

// ==========================================
// CONFIGURACIÓN PARA EL PANEL
// GET /api/admin/catalogo-pdf/configuracion
// (sin datos sensibles: el número es el público de la tienda)
// ==========================================

router.get("/catalogo-pdf/configuracion", async (req, res) => {
  try {
    const conteo = await db.query(`
      SELECT
        categoria,
        COUNT(*) FILTER (WHERE stock > 0)::int AS disponibles,
        COUNT(*)::int AS activos
      FROM productos
      WHERE activo = TRUE
      GROUP BY categoria
    `);

    const whatsapp = whatsappComercial();

    return res.json({
      whatsappConfigurado: Boolean(whatsapp),
      whatsapp: whatsappLegible(whatsapp),
      categorias: conteo.rows
    });
  } catch (error) {
    console.error("Error consultando configuración del catálogo:", error);
    return res.status(500).json({
      mensaje: "No se pudo consultar la configuración del catálogo."
    });
  }
});

// Un solo Chromium a la vez: cada generación consume ~200 MB.
let generacionEnCurso = false;

const opcionVerdadera = (valor, porDefecto) =>
  valor === undefined ? porDefecto : !(valor === "false" || valor === "0");

router.get("/catalogo-pdf", async (req, res) => {
  let navegador;
  let bloqueoTomado = false;

  try {
    const categoria =
      typeof req.query.categoria === "string"
        ? req.query.categoria
        : "Todas";

    const mostrarPrecios = opcionVerdadera(req.query.precios, true);
    const incluirQR = opcionVerdadera(req.query.qr, true);
    const soloDisponibles = opcionVerdadera(req.query.disponibles, true);

    if (!CATEGORIAS.includes(categoria)) {
      return res.status(400).json({
        mensaje: "Categoría de catálogo inválida."
      });
    }

    const whatsapp = whatsappComercial();

    // El QR es opcional: solo se exige el número si se pidió el QR.
    if (incluirQR && !whatsapp) {
      console.error(
        "Catálogo PDF: falta WHATSAPP_TOKEN para generar el código QR."
      );

      return res.status(409).json({
        codigo: "WHATSAPP_NO_CONFIGURADO",
        mensaje:
          "El WhatsApp comercial no está configurado. Desactiva el código QR para descargar el catálogo, o configura WHATSAPP_TOKEN en el servidor."
      });
    }

    if (generacionEnCurso) {
      return res.status(429).json({
        mensaje: "Ya se está generando un catálogo. Espera unos segundos e inténtalo de nuevo."
      });
    }

    generacionEnCurso = true;
    bloqueoTomado = true;

    // Productos activos (nunca inactivos); con stock si así se eligió.
    const consulta = await db.query(
      `
      SELECT
        id,
        codigo,
        nombre,
        categoria,
        descripcion,
        precio,
        stock,
        imagen
      FROM productos
      WHERE activo = TRUE
        AND (NOT $2::boolean OR stock > 0)
        AND (
          $1::text = 'Todas'
          OR categoria = $1::text
        )
      ORDER BY categoria, (stock = 0), nombre, id
      `,
      [categoria, soloDisponibles]
    );

    const productos = await Promise.all(
      consulta.rows.map(async (producto) => ({
        ...producto,
        fotoDataURL: await obtenerFotoProducto(producto.imagen)
      }))
    );

    if (!productos.length) {
      return res.status(404).json({
        mensaje:
          "No hay productos disponibles para este catálogo."
      });
    }

    const mensaje =
      "Hola, TOKEN GAMES. Vi su catálogo y quisiera consultar por sus productos disponibles.";

    const qr = incluirQR
      ? await QRCode.toDataURL(
          `https://wa.me/${whatsapp}?text=${encodeURIComponent(mensaje)}`,
          {
            width: 300,
            margin: 2,
            color: {
              dark: "#111111",
              light: "#FFFFFF"
            }
          }
        )
      : null;

    const html = construirHTML({
      productos,
      mostrarPrecios,
      categoria,
      logo: await obtenerLogo(),
      qr,
      whatsapp: whatsappLegible(whatsapp),
      mascotas: await obtenerMascotas()
    });

    try {
      navegador = await puppeteer.launch({
        headless: true,
        args: ["--disable-dev-shm-usage"]
      });
    } catch (errorNavegador) {
      console.error("Catálogo PDF: no se pudo iniciar Chromium:", errorNavegador.message);

      return res.status(503).json({
        mensaje:
          "No se pudo iniciar el generador de PDF (Chromium de Puppeteer). Revisa la instalación del navegador en el servidor."
      });
    }

    const pagina = await navegador.newPage();

    await pagina.setContent(html, {
      waitUntil: "load"
    });

    // Esperar a que todas las fotografías
    // estén cargadas antes de imprimir.
    await pagina.evaluate(async () => {
      await Promise.all(
        Array.from(document.images).map((img) => {
          if (img.complete) return Promise.resolve();

          return new Promise((resolve) => {
            img.addEventListener("load", resolve, { once: true });
            img.addEventListener("error", resolve, { once: true });
          });
        })
      );
    });

    const pdf = await pagina.pdf({
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
      margin: {
        top: 0,
        right: 0,
        bottom: 0,
        left: 0
      }
    });

    res.setHeader(
      "Content-Type",
      "application/pdf"
    );

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="TOKEN_CATALOGO_${fechaArchivo()}.pdf"`
    );

    res.setHeader(
      "Cache-Control",
      "no-store"
    );

    return res.send(pdf);

  } catch (error) {
    console.error(
      "Error generando catálogo premium:",
      error
    );

    if (!res.headersSent) {
      return res.status(500).json({
        mensaje: "No se pudo generar el catálogo PDF."
      });
    }

    return res.end();

  } finally {
    // Liberar el turno antes de cerrar Chromium: en Windows el cierre
    // puede tardar o quedarse colgado y bloquearía el siguiente catálogo.
    if (bloqueoTomado) {
      generacionEnCurso = false;
    }

    if (navegador) {
      await cerrarNavegador(navegador);
    }
  }
});

// Cierra Chromium con un tiempo máximo; si no responde, termina el proceso.
async function cerrarNavegador(navegador) {
  const cerrado = await Promise.race([
    navegador.close().then(() => true, () => false),
    new Promise((resolver) => setTimeout(() => resolver(false), 5000))
  ]);

  if (!cerrado) {
    try {
      navegador.process()?.kill("SIGKILL");
    } catch {
      // El proceso ya terminó.
    }
  }
}

let reporteInventarioEnCurso = false;

router.get("/inventario/pdf", async (req, res) => {
  if (reporteInventarioEnCurso) {
    return res.status(429).json({
      mensaje: "Ya se está generando un reporte de inventario. Inténtalo de nuevo en unos segundos."
    });
  }

  reporteInventarioEnCurso = true;
  let navegador;

  try {
    const { rows: productos } = await db.query(`
      SELECT id, codigo, nombre, categoria, descripcion, precio, costo, stock, imagen, activo
      FROM productos
      WHERE activo = TRUE AND stock > 0
      ORDER BY categoria, nombre, id
    `);

    let unidades = 0;
    let totalCosto = 0;
    let totalVenta = 0;
    const fichas = [];

    for (const producto of productos) {
      const valorCosto = producto.stock * Number(producto.costo);
      const valorVenta = producto.stock * Number(producto.precio);
      unidades += producto.stock;
      totalCosto += valorCosto;
      totalVenta += valorVenta;
      const foto = await obtenerFotoProducto(producto.imagen);

      fichas.push(`
        <article>
          <header>
            ${foto ? `<img src="${escapar(foto)}" alt="">` : ""}
            <div>
              <h2>${escapar(producto.nombre)}</h2>
              <p>Código ${escapar(producto.codigo)} · ID ${producto.id} · ${escapar(producto.categoria)} · Activo</p>
              <p><strong>${producto.stock} unidades disponibles</strong> · Precio unitario ${precio(producto.precio)} · Costo unitario ${precio(producto.costo)}</p>
              <p>Valor al costo ${precio(valorCosto)} · Valor a precio de venta ${precio(valorVenta)}</p>
            </div>
          </header>
          <p class="descripcion">${escapar(producto.descripcion || "Sin descripción")}</p>
        </article>
      `);
    }

    const html = `<!doctype html>
      <html lang="es">
      <head>
        <meta charset="utf-8">
        <title>Reporte de inventario disponible</title>
        <style>
          body { font: 11pt Arial, sans-serif; color: #1b1d2a; overflow-wrap: anywhere; }
          h1 { font-size: 22pt; margin: 0; }
          h2 { font-size: 14pt; margin: 0 0 4px; }
          p { margin: 4px 0; }
          .resumen { background: #edeff6; padding: 12px; margin: 15px 0; break-inside: avoid; }
          article { border-top: 1px solid #b8bbc9; padding: 12px 0; }
          header { display: flex; gap: 12px; align-items: start; break-inside: avoid; break-after: avoid; }
          img { width: 60px; height: 60px; object-fit: contain; }
          .descripcion { white-space: pre-wrap; margin-top: 8px; }
        </style>
      </head>
      <body>
        <h1>Reporte de inventario disponible</h1>
        <p>Token Games · ${escapar(fechaActual())}</p>
        <section class="resumen">
          <p><strong>${productos.length} productos · ${unidades} unidades</strong></p>
          <p>Valor total al costo ${precio(totalCosto)} · Valor total a precio de venta ${precio(totalVenta)}</p>
          <p>Productos activos con stock disponible. Valores en USD.</p>
        </section>
        ${fichas.length ? fichas.join("") : "<p>No hay productos disponibles en el inventario.</p>"}
      </body>
      </html>`;

    navegador = await puppeteer.launch({
      headless: true,
      args: ["--disable-dev-shm-usage"]
    });
    const pagina = await navegador.newPage();
    await pagina.setContent(html, { waitUntil: "load" });
    const pdf = await pagina.pdf({
      format: "A4",
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate: '<div style="width:100%;text-align:center;font:9px Arial">Página <span class="pageNumber"></span> de <span class="totalPages"></span></div>',
      margin: { top: "15mm", right: "15mm", bottom: "18mm", left: "15mm" }
    });

    return res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="TOKEN_INVENTARIO_${fechaArchivo()}.pdf"`,
      "Cache-Control": "no-store"
    }).send(pdf);
  } catch (error) {
    console.error("Error al generar el reporte de inventario:", error);
    return res.status(500).json({ mensaje: "No se pudo generar el reporte de inventario." });
  } finally {
    try {
      await navegador?.close();
    } catch (error) {
      console.error("Error al cerrar Chromium:", error);
    } finally {
      reporteInventarioEnCurso = false;
    }
  }
});

export default router;
