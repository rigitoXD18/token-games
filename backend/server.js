import "dotenv/config";

import express from "express";
import cors from "cors";
import helmet from "helmet";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { db } from "./db.js";
import adminRoutes, { requiereAdmin } from "./adminRoutes.js";
import cuponesAdminRoutes from "./cuponesAdminRoutes.js";
import catalogoPdfRoutes from "./catalogoPdfRoutes.js";
import ventasManualesRoutes from "./ventasManualesRoutes.js";
import reportesRoutes from "./reportesRoutes.js";
import comprobantesRoutes from "./comprobantesRoutes.js";
import historialPagosRoutes from "./historialPagosRoutes.js";
import exportacionPagosRoutes from "./exportacionPagosRoutes.js";
import { pedidosPublicos, pedidosAdmin } from "./pedidosRoutes.js";
import { combosPublicos, combosAdmin } from "./combosRoutes.js";
import { programarRevisionReservas, HORAS_RESERVA } from "./reservasService.js";

// TOKEN GAMES — backend para desarrollo local y Render.
const app = express();
const produccion = process.env.NODE_ENV === "production";
const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || (produccion ? "0.0.0.0" : "127.0.0.1");
const ORIGEN_FRONTEND = (process.env.FRONTEND_ORIGIN || "http://localhost:5173").replace(/\/$/, "");
const SESSION_SECRET = process.env.SESSION_SECRET || "";

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error("PORT debe ser un puerto válido.");
}
if (SESSION_SECRET.length < 32) {
  throw new Error("Configura SESSION_SECRET con al menos 32 caracteres.");
}

let frontendUrl;
try {
  frontendUrl = new URL(ORIGEN_FRONTEND);
} catch {
  throw new Error("FRONTEND_ORIGIN debe ser una URL válida.");
}
if (!["http:", "https:"].includes(frontendUrl.protocol) ||
    frontendUrl.origin !== ORIGEN_FRONTEND) {
  throw new Error("FRONTEND_ORIGIN debe ser un origen sin rutas ni barra final.");
}
if (produccion && frontendUrl.protocol !== "https:") {
  throw new Error("En producción FRONTEND_ORIGIN debe usar HTTPS.");
}

// Render termina HTTPS en su proxy inverso. Necesario para cookies Secure.
// Configurar 1 salto, no 'true' sin límites.

if (produccion) {
  app.set("trust proxy", 1);
}


const PgStore = connectPgSimple(session);
const directorioBackend = path.dirname(fileURLToPath(import.meta.url));
const carpetaProductos = process.env.TOKEN_STORAGE_DIR
  ? path.join(process.env.TOKEN_STORAGE_DIR, "productos")
  : path.join(directorioBackend, "uploads", "productos");

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: ORIGEN_FRONTEND, credentials: true, exposedHeaders: ["Content-Disposition"] }));
app.use(express.json({ limit: "100kb" }));

// Solo las fotografías son públicas; nunca los comprobantes de pago.
app.use(
  "/uploads/productos",
  (req, res, next) => {
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    next();
  },
  express.static(carpetaProductos, {
    dotfiles: "deny",
    fallthrough: false,
    maxAge: "1d"
  })
);

// Mantener la protección de origen para operaciones administrativas de escritura.
app.use("/api/admin", (req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  if (req.get("Origin") !== ORIGEN_FRONTEND) {
    return res.status(403).json({ mensaje: "Origen no autorizado" });
  }
  next();
});


app.use(session({
  store: new PgStore({
    pool: db,
    tableName: "sesiones_admin",
    createTableIfMissing: true
  }),
  name: "token.sid",
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: produccion,
    sameSite: produccion ? "none" : "lax",
    maxAge: 2 * 60 * 60 * 1000,
    path: "/"
  }
}));


app.use("/api/admin", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

// Administración y módulos de la aplicación original.
app.use("/api/admin", adminRoutes);
app.use("/api/admin/cupones", requiereAdmin, cuponesAdminRoutes);
app.use("/api/admin/combos", requiereAdmin, combosAdmin);
app.use("/api/admin", requiereAdmin, catalogoPdfRoutes);
app.use("/api/admin/ventas-manuales", requiereAdmin, ventasManualesRoutes);

// Health check opcional en Render: /healthz
async function comprobarSalud(req, res) {
  try {
    await db.query("SELECT 1");
    res.json({ ok: true, mensaje: "TOKEN GAMES conectado con PostgreSQL" });
  } catch (error) {
    console.error("Error conectando PostgreSQL:", error);
    res.status(503).json({ ok: false, mensaje: "No se pudo conectar con PostgreSQL" });
  }
}
app.get("/api/salud", comprobarSalud);
app.get("/healthz", comprobarSalud);

app.get("/api/diagnostico-v10", (req, res) => {
  res.json({ ok: true, version: "TOKEN-V23", mensaje: "Servidor actualizado correctamente" });
});

app.get("/api/productos", async (req, res) => {
  try {
    const resultado = await db.query(`
      SELECT id, codigo, nombre, categoria, descripcion,
             precio::float8 AS precio, stock, imagen
      FROM productos
      WHERE activo = TRUE AND stock > 0
      ORDER BY id DESC
    `);
    res.json(resultado.rows);
  } catch (error) {
    console.error("Error cargando catálogo:", error);
    res.status(500).json({ mensaje: "No se pudo cargar el catálogo" });
  }
});

app.use("/api/combos", combosPublicos);
app.use("/api/pedidos", pedidosPublicos);
app.use("/api/admin/pedidos", requiereAdmin, pedidosAdmin);
app.use("/api/admin", requiereAdmin, comprobantesRoutes);
app.use("/api/admin", requiereAdmin, historialPagosRoutes);
app.use("/api/admin", requiereAdmin, exportacionPagosRoutes);
app.use("/api/admin", requiereAdmin, reportesRoutes);

app.use("/api", (req, res) => {
  res.status(404).json({ mensaje: "Ruta API no encontrada" });
});

app.use((error, req, res, next) => {
  console.error("Error del servidor TOKEN GAMES:", error);
  if (res.headersSent) return next(error);
  if (error?.type === "entity.too.large") {
    return res.status(413).json({ mensaje: "Solicitud demasiado grande" });
  }
  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return res.status(400).json({ mensaje: "JSON de solicitud inválido" });
  }
  res.status(500).json({ mensaje: "Ocurrió un error interno en el servidor" });
});

const servidor = app.listen(PORT, HOST, () => {
  console.log("====================================");
  console.log("TOKEN GAMES - BACKEND V23");
  console.log(`Servidor: http://${HOST}:${PORT}`);
  console.log(`Frontend autorizado: ${ORIGEN_FRONTEND}`);
  console.log("Sesiones administrativas con PostgreSQL");
  console.log("Ventas, reportes, inventario y comprobantes habilitados");
  console.log(`Reservas web sin pago: se liberan a las ${HORAS_RESERVA} h`);
  console.log("====================================");

  // Libera reservas vencidas al arrancar y cada 10 minutos.
  programarRevisionReservas(db, 10);
});

async function cerrarServidor(senal) {
  console.log(`Recibida señal ${senal}. Cerrando TOKEN GAMES...`);
  servidor.close(async () => {
    try {
      await db.end();
      process.exit(0);
    } catch (error) {
      console.error("Error cerrando PostgreSQL:", error);
      process.exit(1);
    }
  });
}
process.once("SIGINT", () => cerrarServidor("SIGINT"));
process.once("SIGTERM", () => cerrarServidor("SIGTERM"));
