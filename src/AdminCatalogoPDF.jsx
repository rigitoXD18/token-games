import { urlRuta } from "./rutas.js";
import API from "./apiConfig.js";
import { srcSetMascota } from "./tienda/mascotas.js";
import {
  useCallback,
  useEffect,
  useMemo,
  useState
} from "react";

import {
  FileDown,
  CalendarDays,
  PackageCheck,
  ShieldCheck,
  RefreshCw,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  QrCode,
  MessageCircle,
  Eye,
  EyeOff,
  Tag,
  Sparkles,
  Check,
  ExternalLink,
  LoaderCircle,
  PackageX
} from "lucide-react";

import "./AdminCatalogoPDF.css";

// ============================================
// CONFIGURACIÓN
// ============================================

const CATEGORIAS = [
  "Todas",
  "Videojuegos",
  "Consolas",
  "Streaming",
  "Gift Cards",
  "Accesorios"
];

const moneda = (valor) =>
  new Intl.NumberFormat("es-EC", {
    style: "currency",
    currency: "USD"
  }).format(Number(valor || 0));

function fechaEcuador() {
  return new Intl.DateTimeFormat("es-EC", {
    timeZone: "America/Guayaquil",
    dateStyle: "long"
  }).format(new Date());
}

function fechaArchivo() {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Guayaquil",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const valor = (tipo) =>
    partes.find((p) => p.type === tipo)?.value || "";

  return `${valor("year")}-${valor("month")}-${valor("day")}`;
}

function normalizarNombre(valor) {
  return String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .toUpperCase();
}

function imagenProducto(ruta) {
  if (
    typeof ruta !== "string" ||
    !/^\/uploads\/productos\/[a-zA-Z0-9-]+\.webp$/.test(ruta)
  ) {
    return null;
  }

  return `${API}${ruta}`;
}

async function leerRespuesta(respuesta) {
  const tipo = respuesta.headers.get("content-type") || "";

  if (tipo.includes("application/json")) {
    return respuesta.json();
  }

  return null;
}

// ============================================
// MÓDULO ADMINISTRATIVO V13
// ============================================

export default function AdminCatalogoPDF() {
  const [productos, setProductos] = useState([]);

  const [categoria, setCategoria] = useState("Todas");
  const [mostrarPrecios, setMostrarPrecios] = useState(true);
  const [soloConImagen, setSoloConImagen] = useState(false);
  const [incluirQR, setIncluirQR] = useState(true);
  const [soloDisponibles, setSoloDisponibles] = useState(true);

  // WhatsApp comercial informado por el backend.
  const [configuracion, setConfiguracion] = useState(null);

  const [cargando, setCargando] = useState(true);
  const [generando, setGenerando] = useState(false);

  // errorInventario bloquea la descarga (no hay datos fiables);
  // error es el de la última generación y NO bloquea reintentar.
  const [errorInventario, setErrorInventario] = useState("");
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  const [ultimaActualizacion, setUltimaActualizacion] =
    useState(null);

  // ==========================================
  // CARGAR INVENTARIO
  // ==========================================

  const cargarProductos = useCallback(async (signal) => {
    setCargando(true);
    setErrorInventario("");
    setError("");

    // Configuración del catálogo (WhatsApp). Si falla, el PDF
    // se puede generar igualmente sin QR.
    fetch(`${API}/api/admin/catalogo-pdf/configuracion`, {
      credentials: "include",
      cache: "no-store",
      signal
    })
      .then(async (r) => (r.ok ? leerRespuesta(r) : null))
      .then((datos) => {
        if (!datos) return;
        setConfiguracion(datos);
        if (!datos.whatsappConfigurado) setIncluirQR(false);
      })
      .catch(() => {});

    try {
      const respuesta = await fetch(
        `${API}/api/admin/productos`,
        {
          credentials: "include",
          cache: "no-store",
          signal
        }
      );

      const datos = await leerRespuesta(respuesta);

      if (!respuesta.ok) {
        throw new Error(
          datos?.mensaje ||
            `No se pudo consultar el inventario (${respuesta.status}).`
        );
      }

      if (!Array.isArray(datos)) {
        throw new Error(
          "El servidor devolvió un inventario inválido."
        );
      }

      // Nunca se incluyen productos inactivos.
      const activos = datos.filter(
        (producto) => producto.activo === true
      );

      setProductos(activos);
      setUltimaActualizacion(new Date());
    } catch (err) {
      if (err.name !== "AbortError") {
        setErrorInventario(
          err.message || "No se pudo cargar el inventario."
        );
      }
    } finally {
      if (!signal?.aborted) {
        setCargando(false);
      }
    }
  }, []);

  useEffect(() => {
    const controlador = new AbortController();

    cargarProductos(controlador.signal);

    return () => controlador.abort();
  }, [cargarProductos]);

  // ==========================================
  // FILTROS Y ESTADÍSTICAS
  // ==========================================

  // Productos que irán en el PDF (misma regla que el backend).
  const productosCatalogo = useMemo(() => {
    return productos.filter((producto) => {
      const coincideCategoria =
        categoria === "Todas" ||
        producto.categoria === categoria;

      const coincideStock =
        !soloDisponibles || Number(producto.stock) > 0;

      return coincideCategoria && coincideStock;
    });
  }, [productos, categoria, soloDisponibles]);

  // Vista previa (el filtro de fotografía solo afecta a la vista).
  const productosFiltrados = useMemo(() => {
    return productosCatalogo.filter(
      (producto) =>
        !soloConImagen || Boolean(imagenProducto(producto.imagen))
    );
  }, [productosCatalogo, soloConImagen]);

  // Cantidad de productos por categoría para los selectores.
  const conteoCategorias = useMemo(() => {
    const conteo = { Todas: 0 };
    for (const producto of productos) {
      if (soloDisponibles && Number(producto.stock) <= 0) continue;
      conteo.Todas += 1;
      conteo[producto.categoria] = (conteo[producto.categoria] || 0) + 1;
    }
    return conteo;
  }, [productos, soloDisponibles]);

  const whatsappConfigurado = Boolean(configuracion?.whatsappConfigurado);

  const unidadesDisponibles = productosCatalogo.reduce(
    (suma, p) => suma + Number(p.stock || 0),
    0
  );

  const productosConImagen = productosCatalogo.filter(
    (p) => Boolean(imagenProducto(p.imagen))
  ).length;

  const productosSinImagen =
    productosCatalogo.length - productosConImagen;

  const valorInventario = productosCatalogo.reduce(
    (suma, p) =>
      suma +
      Number(p.precio || 0) * Number(p.stock || 0),
    0
  );

  // Un error de una generación anterior ya NO bloquea el botón:
  // solo se bloquea mientras carga, genera, o si el inventario falló.
  const puedeGenerar =
    !cargando &&
    !generando &&
    !errorInventario &&
    productosCatalogo.length > 0 &&
    (!incluirQR || whatsappConfigurado);

  // ==========================================
  // GENERAR PDF V13
  // ==========================================

  async function generarPDF() {
    if (!puedeGenerar) return;

    setGenerando(true);
    setError("");
    setMensaje("");

    let urlTemporal = null;

    try {
      const parametros = new URLSearchParams({
        categoria,
        precios: String(mostrarPrecios),
        qr: String(incluirQR),
        disponibles: String(soloDisponibles)
      });

      // Ruta del backend V13.
      // Se utiliza fetch para enviar la cookie
      // de sesión administrativa.
      const respuesta = await fetch(
        `${API}/api/admin/catalogo-pdf?${parametros.toString()}`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store"
        }
      );

      if (!respuesta.ok) {
        const datos = await leerRespuesta(respuesta);

        if (
          respuesta.status === 401 ||
          respuesta.status === 403
        ) {
          throw new Error(
            "Tu sesión administrativa ha expirado. Inicia sesión nuevamente."
          );
        }

        // Sin WhatsApp configurado: se desactiva el QR para que
        // el siguiente intento descargue el catálogo sin él.
        if (datos?.codigo === "WHATSAPP_NO_CONFIGURADO") {
          setIncluirQR(false);
        }

        throw new Error(
          datos?.mensaje ||
            `No se pudo generar el catálogo (${respuesta.status}).`
        );
      }

      const tipo = respuesta.headers.get("content-type") || "";

      if (!tipo.includes("application/pdf")) {
        throw new Error(
          "El servidor no devolvió un documento PDF válido."
        );
      }

      const archivo = await respuesta.blob();

      if (archivo.size === 0) {
        throw new Error(
          "El servidor generó un PDF vacío."
        );
      }

      urlTemporal = URL.createObjectURL(archivo);

      const enlace = document.createElement("a");

      enlace.href = urlTemporal;

      const nombreArchivo =
        `TOKEN_CATALOGO_PREMIUM_` +
        `${normalizarNombre(categoria)}_` +
        `${fechaArchivo()}.pdf`;

      enlace.download = nombreArchivo;

      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();

      setMensaje(
        `Catálogo listo: ${nombreArchivo} (${Math.max(1, Math.round(archivo.size / 1024))} KB, ` +
        `${productosCatalogo.length} productos${incluirQR ? ", con QR de WhatsApp" : ", sin QR"}). ` +
        "Revisa las descargas de tu navegador."
      );
    } catch (err) {
      setError(
        err.message || "No se pudo descargar el catálogo."
      );
    } finally {
      if (urlTemporal) {
        // Revocamos la URL después de que el
        // navegador reciba la descarga.
        setTimeout(() => {
          URL.revokeObjectURL(urlTemporal);
        }, 10000);
      }

      setGenerando(false);
    }
  }

  // ==========================================
  // INTERFAZ
  // ==========================================

  return (
    <section className="cat12-panel">
      {/* ENCABEZADO */}

      <div className="cat12-encabezado">
        {/* Identidad: logo original + Nova y Bit */}
        <div className="cat14-marca" aria-hidden="true">
          <img className="cat14-logo" src={urlRuta("/logo-web.webp")} alt="" width="256" height="256" />
          <div className="cat14-mascotas">
            <img src={urlRuta("/mascotas/nova.webp")} srcSet={srcSetMascota("nova")} sizes="96px" alt="" width="1254" height="1254" />
            <img src={urlRuta("/mascotas/bit.webp")} srcSet={srcSetMascota("bit")} sizes="96px" alt="" width="1254" height="1254" />
          </div>
        </div>

        <div>
          <span className="cat12-kicker">
            TOKEN GAMES / CATÁLOGO PARA COMPARTIR
          </span>

          <h2>
            Catálogo Premium<span>.</span>
          </h2>

          <p>
            Genera un catálogo comercial actualizado,
            con fotografías, precios y acceso a
            WhatsApp mediante código QR.
          </p>
        </div>

        <button
          type="button"
          className="cat12-actualizar"
          onClick={() => cargarProductos()}
          disabled={cargando || generando}
        >
          <RefreshCw size={17} />
          Actualizar inventario
        </button>
      </div>

      {/* ESTADÍSTICAS */}

      <div className="cat12-resumen">
        <article>
          <PackageCheck size={23} />
          <small>PRODUCTOS EN EL CATÁLOGO</small>
          <strong>{productosCatalogo.length}</strong>
        </article>

        <article>
          <ShieldCheck size={23} />
          <small>UNIDADES DISPONIBLES</small>
          <strong>{unidadesDisponibles}</strong>
        </article>

        <article>
          <CalendarDays size={23} />
          <small>FECHA DE GENERACIÓN</small>
          <strong>{fechaEcuador()}</strong>
        </article>
      </div>

      {/* CONFIGURACIÓN */}

      <div className="cat12-configuracion">
        <div className="cat13-titulo-config">
          <div>
            <span className="cat12-kicker">
              PERSONALIZA TU CATÁLOGO
            </span>

            <h3>Configurar catálogo</h3>

            <p>
              El documento se genera utilizando
              los productos disponibles en PostgreSQL.
            </p>
          </div>

          <Sparkles size={25} color="#51e4fb" />
        </div>

        {/* CATEGORÍAS */}
        <div className="cat14-bloque">
          <span className="cat14-etiqueta" id="cat14-categorias">
            Categoría del catálogo
          </span>

          <div
            className="cat14-chips"
            role="radiogroup"
            aria-labelledby="cat14-categorias"
          >
            {CATEGORIAS.map((nombre) => (
              <button
                key={nombre}
                type="button"
                role="radio"
                aria-checked={categoria === nombre}
                className={categoria === nombre ? "activo" : ""}
                disabled={generando}
                onClick={() => {
                  setCategoria(nombre);
                  setMensaje("");
                  setError("");
                }}
              >
                {nombre === "Todas" ? "Todas" : nombre}
                <span>{conteoCategorias[nombre] || 0}</span>
              </button>
            ))}
          </div>
        </div>

        {/* OPCIONES */}
        <div className="cat14-opciones">
          <label className={`cat14-interruptor ${mostrarPrecios ? "activo" : ""}`}>
            <input
              type="checkbox"
              checked={mostrarPrecios}
              disabled={generando}
              onChange={(e) => setMostrarPrecios(e.target.checked)}
            />
            <span className="cat14-pista" aria-hidden="true" />
            {mostrarPrecios ? <Eye size={18} /> : <EyeOff size={18} />}
            <span>
              <strong>Mostrar precios</strong>
              <small>Si se desactiva, aparece «Consultar precio».</small>
            </span>
          </label>

          <label className={`cat14-interruptor ${incluirQR ? "activo" : ""}`}>
            <input
              type="checkbox"
              checked={incluirQR}
              disabled={generando || !whatsappConfigurado}
              onChange={(e) => {
                setIncluirQR(e.target.checked);
                setError("");
              }}
            />
            <span className="cat14-pista" aria-hidden="true" />
            <QrCode size={18} />
            <span>
              <strong>Código QR de WhatsApp</strong>
              <small>
                {whatsappConfigurado
                  ? "Lleva directo al chat comercial."
                  : "No disponible: WhatsApp sin configurar."}
              </small>
            </span>
          </label>

          <label className={`cat14-interruptor ${soloDisponibles ? "activo" : ""}`}>
            <input
              type="checkbox"
              checked={soloDisponibles}
              disabled={generando}
              onChange={(e) => {
                setSoloDisponibles(e.target.checked);
                setMensaje("");
              }}
            />
            <span className="cat14-pista" aria-hidden="true" />
            {soloDisponibles ? <PackageCheck size={18} /> : <PackageX size={18} />}
            <span>
              <strong>Solo productos con stock</strong>
              <small>
                {soloDisponibles
                  ? "Los agotados no se incluyen."
                  : "Los agotados aparecen marcados «Agotado»."}
              </small>
            </span>
          </label>
        </div>

        {/* ESTADO DEL WHATSAPP COMERCIAL */}
        <div className={`cat14-whatsapp ${whatsappConfigurado ? "ok" : "pendiente"}`}>
          <MessageCircle size={20} />
          {configuracion === null ? (
            <span>Comprobando el WhatsApp comercial…</span>
          ) : whatsappConfigurado ? (
            <span>
              WhatsApp comercial: <strong>{configuracion.whatsapp}</strong>
              {incluirQR ? " · el QR de la portada abrirá este chat." : " · QR desactivado para este catálogo."}
            </span>
          ) : (
            <span>
              El WhatsApp comercial no está configurado en el servidor. Puedes descargar el
              catálogo sin QR. Para activarlo, define la variable <code>WHATSAPP_TOKEN</code>{" "}
              en el entorno del backend.
            </span>
          )}
        </div>

        {/* EXPLICACIÓN DE FUNCIONES */}

        <div className="cat13-funciones">
          <div>
            <CheckCircle2 size={18} />
            <span>
              Solo productos activos y disponibles
            </span>
          </div>

          <div>
            <ImageIcon size={18} />
            <span>
              Fotografías cargadas en inventario
            </span>
          </div>

          <div>
            <QrCode size={18} />
            <span>
              Código QR de WhatsApp
            </span>
          </div>

          <div>
            <Tag size={18} />
            <span>
              Precios configurables
            </span>
          </div>
        </div>

        {/* MENSAJES */}

        {errorInventario && (
          <div className="cat12-alerta error" role="alert">
            <AlertCircle size={18} />
            <span>
              {errorInventario} Pulsa «Actualizar inventario» para reintentar.
            </span>
          </div>
        )}

        {error && (
          <div className="cat12-alerta error" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {mensaje && (
          <div className="cat12-alerta exito" role="status">
            <CheckCircle2 size={18} />
            <span>{mensaje}</span>
          </div>
        )}

        {/* BOTÓN DE DESCARGA */}

        <button
          type="button"
          className="cat12-descargar"
          disabled={!puedeGenerar}
          onClick={generarPDF}
        >
          {generando ? (
            <LoaderCircle size={22} className="cat14-girando" />
          ) : (
            <FileDown size={22} />
          )}

          {generando
            ? "GENERANDO CATÁLOGO PREMIUM..."
            : "DESCARGAR CATÁLOGO PREMIUM PDF"}
        </button>

        {!generando && !puedeGenerar && !cargando && !errorInventario && (
          <p className="cat14-motivo" role="status">
            {productosCatalogo.length === 0
              ? "No hay productos para esta categoría con la configuración elegida."
              : "Desactiva el código QR o configura el WhatsApp comercial para continuar."}
          </p>
        )}

        {generando && (
          <p className="cat14-motivo" role="status" aria-live="polite">
            Preparando fotografías y maquetando el PDF… puede tardar unos segundos.
          </p>
        )}

        <p className="cat12-nota">
          La disponibilidad y los precios corresponden
          al momento de generar el documento.
          El envío se coordina por separado.
        </p>
      </div>

      {/* VISTA PREVIA */}

      <div className="cat12-productos">
        <div className="cat12-productos-titulo">
          <div>
            <span className="cat12-kicker">
              PRODUCTOS SELECCIONADOS
            </span>

            <h3>Vista previa</h3>
          </div>

          <span>
            {productosFiltrados.length} productos
          </span>
        </div>

        {/* FILTRO VISUAL */}

        <label className="cat13-filtro-imagen">
          <input
            type="checkbox"
            checked={soloConImagen}
            onChange={(e) =>
              setSoloConImagen(e.target.checked)
            }
          />

          Mostrar solo productos con fotografía
          en la vista previa
        </label>

        {cargando ? (
          <p className="cat12-vacio">
            Consultando el inventario...
          </p>
        ) : productosFiltrados.length === 0 ? (
          <p className="cat12-vacio">
            No hay productos disponibles para
            los filtros seleccionados.
          </p>
        ) : (
          <div className="cat12-grid">
            {productosFiltrados.map((producto) => {
              const foto = imagenProducto(
                producto.imagen
              );

              return (
                <article
                  key={producto.id}
                  className="cat12-producto"
                >
                  <div className="cat12-foto">
                    {foto ? (
                      <img
                        src={foto}
                        alt={producto.nombre}
                        loading="lazy"
                      />
                    ) : (
                      <ImageIcon size={28} />
                    )}
                  </div>

                  <div className="cat12-info">
                    <small>
                      {producto.categoria}
                    </small>

                    <strong>
                      {producto.nombre}
                    </strong>

                    {mostrarPrecios && (
                      <b>
                        {moneda(producto.precio)}
                      </b>
                    )}

                    {Number(producto.stock) > 0 ? (
                      <span>
                        <Check size={13} />
                        {producto.stock} disponibles
                      </span>
                    ) : (
                      <span className="cat14-agotado">
                        <PackageX size={13} />
                        Agotado
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* INFORMACIÓN INTERNA */}

      <div className="cat13-informacion">
        <div>
          <ImageIcon size={17} />
          <span>
            {productosConImagen} con fotografía
            {" · "}
            {productosSinImagen} sin fotografía
          </span>
        </div>

        <div>
          <Tag size={17} />
          <span>
            Valor referencial del inventario
            seleccionado: {moneda(valorInventario)}
          </span>
        </div>

        {ultimaActualizacion && (
          <div>
            <RefreshCw size={17} />
            <span>
              Inventario consultado:
              {" "}
              {ultimaActualizacion.toLocaleTimeString(
                "es-EC",
                {
                  timeZone: "America/Guayaquil",
                  hour: "2-digit",
                  minute: "2-digit"
                }
              )}
            </span>
          </div>
        )}
      </div>

      {/* PIE */}

      <div className="cat13-pie">
        <div>
          <MessageCircle size={21} />

          <span>
            TOKEN GAMES · Catálogos
            listos para compartir
          </span>
        </div>

        <span>
          PDF PREMIUM
          <ExternalLink size={14} />
        </span>
      </div>
    </section>
  );
}
