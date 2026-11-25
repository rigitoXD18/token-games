import { lazy, Suspense, useEffect, useState } from "react";
import { srcSetMascota } from "./tienda/mascotas.js";
import { rutaActual as rutaDeLaApp, urlRuta } from "./rutas.js";
import API from "./apiConfig.js";
import { WHATSAPP_COMERCIAL, WHATSAPP_VISIBLE, CORREO_COMERCIAL } from "./configComercial.js";
import AvisosToken from "./tienda/AvisosToken.jsx";
import AnfitrionMascota from "./tienda/AnfitrionMascota.jsx";
import HomeTienda from "./HomeTienda.jsx";
import { avisar, confirmar } from "./tienda/avisos.js";
import "./estilos/home.css";
import "./estilos/catalogo.css";
import {

  ShoppingCart,

  Menu,

  MessageCircle,

  Truck,

  ShieldCheck,

  Gift,

  ArrowRight,

  Package,

  Heart,

  ArrowLeft,

  X,


  LockKeyhole,
  Gamepad2,
  Joystick,
  Clapperboard,
  Headphones

} from "lucide-react";

// ICONO OFICIAL DE WHATSAPP

import { FaWhatsapp } from "react-icons/fa";

import "./App.css";

import "./FotosCatalogo.css";

import "./ContactoToken.css";
import "./EnvioGratisToken.css";

// Carga bajo demanda: no se necesitan para el primer pintado de la tienda.
const ProductoDetalle = lazy(() => import("./ProductoDetalle.jsx"));

import CarritoPremium from "./CarritoPremium.jsx";

import BuscadorPremium from "./BuscadorPremium.jsx";

import MenuMovilPremium from "./MenuMovilPremium.jsx";

import CombosToken from "./CombosToken.jsx";

import useCombos from "./useCombos.js";

import FavoritosPremium from "./FavoritosPremium.jsx";

const AdminCupones = lazy(() => import("./AdminCupones.jsx"));

const PoliticasToken = lazy(() => import("./PoliticasToken.jsx"));
const SeguimientoPedido = lazy(() => import("./tienda/SeguimientoPedido.jsx"));

// Mientras llega una página cargada bajo demanda: mismo fondo de la marca.
const cargandoPagina = <div className="pn-cargando-pagina" role="status" aria-label="Cargando" />;

import { NosotrosToken } from "./IdentidadToken.jsx";

// ============================================

// CONFIGURACIÓN
// ============================================
// El catálogo se consulta desde aquí para no depender de una URL fija
// en useCatalogo.js, que anteriormente apuntaba a localhost en producción.
function useCatalogo() {
  const [productos, setProductos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controlador = new AbortController();

    async function cargarProductos() {
      setCargando(true);
      setError("");
      try {
        const respuesta = await fetch(`${API}/api/productos`, {
          signal: controlador.signal,
          headers: { Accept: "application/json" },
        });

        if (!respuesta.ok) {
          throw new Error(`No se pudo cargar el catálogo (HTTP ${respuesta.status}).`);
        }

        const datos = await respuesta.json();
        const lista = Array.isArray(datos)
          ? datos
          : Array.isArray(datos?.productos)
            ? datos.productos
            : null;

        if (!lista) {
          throw new Error("La API devolvió un formato de productos inesperado.");
        }

        if (!controlador.signal.aborted) setProductos(lista);
      } catch (fallo) {
        if (controlador.signal.aborted) return;
        console.error("Error consultando catálogo TOKEN GAMES:", fallo);
        setError(
          import.meta.env.DEV
            ? `No se pudo conectar con el backend local (${API}). Inícialo con: cd backend · npm run dev:local`
            : "No se pudo cargar el catálogo. Intenta actualizar la página."
        );
      } finally {
        if (!controlador.signal.aborted) setCargando(false);
      }
    }

    cargarProductos();
    return () => controlador.abort();
  }, []);

  return { productos, cargando, error };
}

const WHATSAPP = WHATSAPP_COMERCIAL;

// Avisos de la marca (sustituyen a alert() y window.confirm()).
const avisoStock = (texto) =>
  avisar({ tipo: "error", titulo: "Unidades no disponibles", texto });
const avisoError = (texto) =>
  avisar({ tipo: "error", titulo: "Revisa tu pedido", texto });
const preguntarVaciar = (texto) =>
  confirmar({ titulo: "¿Vaciar tu carrito?", texto, aceptar: "Vaciar carrito", cancelar: "Conservar", peligro: true });

const categorias = [
  "Videojuegos",
  "Consolas",
  "Streaming",
  "Gift Cards",
  "Accesorios"
];

const categoriasPremium = [
  {
    numero: "01",
    nombre: "Videojuegos",
    Icono: Gamepad2,
    descripcion: "Lanzamientos, clásicos y joyas indie para PlayStation, Xbox, Nintendo y PC.",
    etiqueta: "Top ventas",
    clase: "cat-videojuegos"
  },
  {
    numero: "02",
    nombre: "Consolas",
    Icono: Joystick,
    descripcion: "Consolas nuevas y ediciones especiales listas para encender y jugar.",
    etiqueta: "Next-gen",
    clase: "cat-consolas"
  },
  {
    numero: "03",
    nombre: "Streaming",
    Icono: Clapperboard,
    descripcion: "Cuentas y suscripciones de películas, series, música y anime con activación rápida.",
    etiqueta: "Entrega digital",
    clase: "cat-streaming"
  },
  {
    numero: "04",
    nombre: "Gift Cards",
    Icono: Gift,
    descripcion: "Saldo para PlayStation Store, Xbox, Nintendo eShop, Steam y más. El regalo perfecto.",
    etiqueta: "Para regalar",
    clase: "cat-gift-cards"
  },
  {
    numero: "05",
    nombre: "Accesorios",
    Icono: Headphones,
    descripcion: "Mandos, audífonos, teclados y todo el setup para subir de nivel.",
    etiqueta: "Setup gamer",
    clase: "cat-accesorios"
  }
];

// ============================================

// FUNCIONES AUXILIARES

// ============================================

function urlImagenProducto(imagen) {

  if (typeof imagen !== "string") return null;

  const valor = imagen.trim();

  if (!valor) return null;

  // El backend guarda rutas /uploads/productos/UUID.webp.

  // También se admiten nombres .webp sin prefijo.

  if (/^\/uploads\/productos\/[a-zA-Z0-9_-]+\.webp$/i.test(valor)) {

    return `${API}${valor}`;

  }

  if (/^[a-zA-Z0-9_-]+\.webp$/i.test(valor)) {

    return `${API}/uploads/productos/${valor}`;

  }

  // Permite fotografías alojadas en HTTPS (por ejemplo, almacenamiento externo).

  if (/^https:\/\/[^\s]+$/i.test(valor)) {

    return valor;

  }

  return null;

}

// Renderizado excluyente: foto O placeholder, nunca ambos.

function FotoCatalogo({ src, nombre }) {

  const [fallo, setFallo] = useState(false);

  if (src && !fallo) {

    return (

      <img

        className="pcfoto-imagen"

        src={src}

        width="1000"

        height="1000"

        alt={`Fotografía de ${nombre}`}

        loading="lazy"

        decoding="async"

        onError={() => setFallo(true)}

      />

    );

  }

  return (

    <div className="pcfoto-placeholder ad-v4-placeholder">

      <span className="ad-v4-placeholder-shape" aria-hidden="true" />

      <span className="ad-v4-placeholder-label">

        TOKEN GAMES / ARCADE

      </span>

      <Package size={26} />

      <span>Fotografía próximamente</span>

    </div>

  );

}

// Minúsculas y sin tildes: "Acción" y "accion" coinciden.
function normalizarTexto(valor) {
  return String(valor || "")
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

function irASeccion(id) {

  requestAnimationFrame(() => {

    document.getElementById(id)?.scrollIntoView({

      behavior: "smooth"

    });

  });

}

// Enlace de WhatsApp para un mensaje (se usa en un botón que pulsa el cliente).
function enlaceWhatsApp(mensaje) {
  return `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(mensaje)}`;
}

function abrirWhatsApp(mensaje) {

  const enlace =

    `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(

      mensaje

    )}`;

  window.open(

    enlace,

    "_blank",

    "noopener,noreferrer"

  );

}

// ============================================

// CONTACTO PREMIUM PARA LOS CLIENTES

// ============================================

// ============================================
// ENVÍO GRATIS NACIONAL · CAMPAÑA TOKEN GAMES
// ============================================
const UMBRAL_ENVIO_GRATIS = 35;

function BannerEnvioGratis({ subtotal = 0, onExplorar }) {
  const faltante = Math.max(0, UMBRAL_ENVIO_GRATIS - subtotal);
  const califica = subtotal >= UMBRAL_ENVIO_GRATIS;

  return (
    <section className="pc-envio-nacional" aria-labelledby="pc-envio-titulo">
      <div className="pc-envio-nacional-brillo" aria-hidden="true" />
      <div className="pc-envio-nacional-cuerpo">
        <span className="pc-envio-nacional-kicker">⚡ BENEFICIO EXCLUSIVO TOKEN GAMES ⚡</span>
        <h2 id="pc-envio-titulo">
          Tu próxima partida llega volando.
          <span> Físico a tu puerta, digital en minutos.</span>
        </h2>
        <p className="pc-envio-nacional-destacado">
          <Truck size={21} aria-hidden="true" />
          ENVÍO GRATIS A NIVEL NACIONAL 🇪🇨
        </p>
        <span className="pc-envio-nacional-umbral">EN COMPRAS DESDE $35 USD</span>
        <p className="pc-envio-nacional-copy">
          Los códigos digitales y cuentas de streaming se entregan por WhatsApp o correo.
        </p>
        {subtotal > 0 && (
          <div className="pc-envio-nacional-progreso" aria-live="polite">
            {califica
              ? "¡Desbloqueaste el envío gratis para tu pedido!"
              : `Te faltan $${faltante.toFixed(2)} en productos para desbloquear el envío gratis.`}
          </div>
        )}
        <button type="button" className="pc-envio-nacional-accion" onClick={onExplorar}>
          Explorar el catálogo <ArrowRight size={17} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

function ContactoFlotante() {

  const [abierto, setAbierto] = useState(false);

  useEffect(() => {

    if (!abierto) return;

    const cerrarConEscape = (evento) => {

      if (evento.key === "Escape") setAbierto(false);

    };

    window.addEventListener("keydown", cerrarConEscape);

    return () => window.removeEventListener("keydown", cerrarConEscape);

  }, [abierto]);

  const opciones = [

    {

      titulo: "Consultar un juego o servicio",
      descripcion: "Disponibilidad, plataformas y región",
      mensaje: "Hola, TOKEN GAMES. Quisiera recibir información sobre un juego o servicio de su catálogo."

    },

    {

      titulo: "Consultar mi pedido",

      descripcion: "Seguimiento y confirmación",

      mensaje: "Hola, TOKEN GAMES. Quisiera consultar el estado de mi pedido. Mi código es: "

    },

    {

      titulo: "Activación o entrega",
      descripcion: "Códigos digitales, cuentas y envíos",
      mensaje: "Hola, TOKEN GAMES. Necesito ayuda con la activación o entrega de mi compra."

    }

  ];

  return (

    <aside className="pc-contacto-flotante" aria-label="Soporte de TOKEN GAMES">

      {abierto && (

        <div className="pc-contacto-panel" id="pc-contacto-panel">

          <div className="pc-contacto-cabecera">

            <div className="pc-contacto-identidad">

              <span className="pc-contacto-marca">T</span>

              <div>

                <strong>TOKEN GAMES STORE</strong>

                <small>Atención personalizada por WhatsApp</small>

              </div>

            </div>

            <button

              type="button"

              className="pc-contacto-cerrar"

              aria-label="Cerrar opciones de contacto"

              onClick={() => setAbierto(false)}

            >

              <X size={20} />

            </button>

          </div>

          <div className="pc-contacto-contenido">

            <div className="pc-contacto-saludo">

              <strong>Hola, ¿en qué podemos ayudarte?</strong>

              <p>Elige una opción y habla directo con nuestro equipo de soporte gamer.</p>

            </div>

            <div className="pc-contacto-opciones">

              {opciones.map((opcion) => (

                <button

                  key={opcion.titulo}

                  type="button"

                  className="pc-contacto-opcion"

                  onClick={() => {

                    abrirWhatsApp(opcion.mensaje);

                    setAbierto(false);

                  }}

                >

                  <span>

                    <strong>{opcion.titulo}</strong>

                    <small>{opcion.descripcion}</small>

                  </span>

                  <ArrowRight size={18} aria-hidden="true" />

                </button>

              ))}

            </div>

            <div className="pc-contacto-privacidad">

              <LockKeyhole size={15} aria-hidden="true" />

              <span>Soporte real, sin bots. Respondemos durante nuestro horario de atención.</span>

            </div>

          </div>

        </div>

      )}

      <button

        type="button"

        className="pc-contacto-abrir"

        onClick={() => setAbierto((anterior) => !anterior)}

        aria-expanded={abierto}

        aria-controls="pc-contacto-panel"

        aria-label={abierto ? "Cerrar atención por WhatsApp" : "Abrir atención por WhatsApp"}

      >

        <span className="pc-contacto-boton-icono">

          {abierto ? <X size={23} /> : <FaWhatsapp size={25} />}

        </span>

        <span className="pc-contacto-boton-texto">

          <strong>{abierto ? "Cerrar atención" : "¿Necesitas ayuda?"}</strong>

          <small>Escríbenos por WhatsApp</small>

        </span>

      </button>

    </aside>

  );

}

// ============================================

// PANTALLA ADMINISTRATIVA DE PROMOCIONES

// ============================================

function PantallaPromociones() {

  const [autorizado, setAutorizado] = useState(false);

  const [verificando, setVerificando] = useState(true);

  const [errorAcceso, setErrorAcceso] = useState("");

  useEffect(() => {

    const controlador = new AbortController();

    async function verificarSesion() {

      try {

        const respuesta = await fetch(

          `${API}/api/admin/cupones`,

          {

            credentials: "include",

            signal: controlador.signal

          }

        );

        if (!respuesta.ok) {

          throw new Error(

            respuesta.status === 401 ||

            respuesta.status === 403

              ? "Debes iniciar sesión como administrador."

              : "No se pudo verificar el acceso administrativo."

          );

        }

        if (!controlador.signal.aborted) {

          setAutorizado(true);

        }

      } catch (error) {

        if (!controlador.signal.aborted) {

          setErrorAcceso(error.message);

          setAutorizado(false);

        }

      } finally {

        if (!controlador.signal.aborted) {

          setVerificando(false);

        }

      }

    }

    verificarSesion();

    return () => controlador.abort();

  }, []);

  if (verificando) {

    return (

      <main className="pm14-admin-acceso">

        <h2>TOKEN GAMES</h2>

        <p>Verificando sesión administrativa...</p>

      </main>

    );

  }

  if (!autorizado) {

    return (

      <main className="pm14-admin-acceso">

        <h1>Acceso administrativo requerido</h1>

        <p>{errorAcceso}</p>

        <p>

          Inicia sesión desde el administrador

          y vuelve a abrir esta sección.

        </p>

        <a href="/">

          <ArrowLeft size={18} />

          Volver a la tienda

        </a>

      </main>

    );

  }

  return (

    <main className="pm14-admin-acceso">

      <a href="/">

        <ArrowLeft size={17} />

        Volver a la tienda

      </a>

      <Suspense fallback={<p>Cargando promociones…</p>}><AdminCupones /></Suspense>

    </main>

  );

}

// ============================================

// COMPONENTE PRINCIPAL

// ============================================

export default function App() {

  const rutaPromociones =

    rutaDeLaApp() === "/admin/promociones";

  // ==========================================

  // CATÁLOGO

  // ==========================================

  const {

    productos,

    cargando,

    error

  } = useCatalogo();

  const {
    combos,
    cargando: cargandoCombos
  } = useCombos();

  const [

    productoSeleccionado,

    setProductoSeleccionado

  ] = useState(null);

  const [

    carritoAbierto,

    setCarritoAbierto

  ] = useState(false);

  const [

    menuAbierto,

    setMenuAbierto

  ] = useState(false);

  const [

    favoritosAbierto,

    setFavoritosAbierto

  ] = useState(false);

  const [categoria, setCategoria] =

    useState("Todos");

  const [busqueda, setBusqueda] =

    useState("");

  const [orden, setOrden] = useState("novedades");

  // Entradas suaves de las secciones al desplazarse (home.css).
  // Sin soporte o con "reducir movimiento", todo se ve desde el inicio.
  useEffect(() => {
    if (
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const secciones = document.querySelectorAll(
      ".tienda main > section:not(#inicio), .tienda main > .pn-manifiesto"
    );

    const observador = new IntersectionObserver(
      (entradas) => {
        entradas.forEach((entrada) => {
          if (entrada.isIntersecting) {
            entrada.target.classList.add("pn-visible");
            observador.unobserve(entrada.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.06 }
    );

    secciones.forEach((seccion) => {
      seccion.classList.add("pn-revelar");
      observador.observe(seccion);
    });

    return () => observador.disconnect();
  }, []);

  const [cliente, setCliente] =

    useState({

      nombre: "",

      telefono: ""

    });

  const [

    procesandoPedido,

    setProcesandoPedido

  ] = useState(false);

  // Fase 3: casilla de condiciones y confirmación del pedido en el carrito.
  const [aceptaCondiciones, setAceptaCondiciones] = useState(false);

  const [pedidoConfirmado, setPedidoConfirmado] = useState(null);

  // ==========================================


  // ==========================================

  // CARRITO

  // ==========================================

  const [carrito, setCarrito] =

    useState(() => {

      try {

        const guardado = JSON.parse(

          localStorage.getItem(

            "token_carrito"

          ) || "[]"

        );

        if (!Array.isArray(guardado)) {

          return [];

        }

        return guardado.filter(

          (p) =>

            p &&

            p.id != null &&

            Number.isInteger(p.cantidad) &&

            p.cantidad > 0

        );

      } catch {

        return [];

      }

    });

  useEffect(() => {

    try {

      localStorage.setItem(

        "token_carrito",

        JSON.stringify(

          carrito.map((p) => ({

            id: p.id,

            cantidad: p.cantidad

          }))

        )

      );

    } catch {

      // No bloquear la tienda.

    }

  }, [carrito]);

  const carritoActualizado = carrito

    .map((item) => {

      const producto = productos.find(

        (p) =>

          String(p.id) ===

          String(item.id)

      );

      const stock = Math.max(

        0,

        Math.floor(

          Number(producto?.stock) || 0

        )

      );

      if (!producto || stock <= 0) {

        return null;

      }

      return {

        ...producto,

        cantidad: Math.min(

          item.cantidad,

          stock

        )

      };

    })

    .filter(Boolean);

  const cantidad =

    carritoActualizado.reduce(

      (suma, p) =>

        suma + p.cantidad,

      0

    );

  const total =

    carritoActualizado.reduce(

      (suma, p) =>

        suma +

        Number(p.precio) * p.cantidad,

      0

    );

  // ==========================================
  // CARRITO DE COMBOS
  // Se guarda aparte del carrito de productos para no
  // alterar su formato ni las funciones existentes.
  // El backend vuelve a validar precio, productos y stock.
  // ==========================================

  const [carritoCombos, setCarritoCombos] =
    useState(() => {
      try {
        const guardado = JSON.parse(
          localStorage.getItem("token_carrito_combos") || "[]"
        );

        if (!Array.isArray(guardado)) return [];

        return guardado.filter(
          (c) =>
            c &&
            c.id != null &&
            Number.isInteger(c.cantidad) &&
            c.cantidad > 0
        );
      } catch {
        return [];
      }
    });

  useEffect(() => {
    try {
      localStorage.setItem(
        "token_carrito_combos",
        JSON.stringify(
          carritoCombos.map((c) => ({
            id: c.id,
            cantidad: c.cantidad
          }))
        )
      );
    } catch {
      // No bloquear la tienda.
    }
  }, [carritoCombos]);

  const combosEnCarrito = carritoCombos
    .map((item) => {
      const combo = combos.find(
        (c) => String(c.id) === String(item.id)
      );

      if (!combo || Number(combo.disponibles) <= 0) {
        return null;
      }

      return {
        ...combo,
        cantidad: Math.min(item.cantidad, combo.disponibles)
      };
    })
    .filter(Boolean);

  // Unidades de un producto que ya están comprometidas en los combos
  // del carrito. Se descuentan del stock al sumar ese producto suelto.
  function unidadesEnCombos(productoId) {
    return combosEnCarrito.reduce(
      (suma, combo) =>
        suma +
        combo.componentes
          .filter((c) => String(c.producto_id) === String(productoId))
          .reduce((s, c) => s + c.cantidad * combo.cantidad, 0),
      0
    );
  }

  function mensajeSinStock(producto) {
    const enCombos = producto ? unidadesEnCombos(producto.id) : 0;

    return enCombos > 0 && Number(producto?.stock) > 0
      ? "Las unidades disponibles de este producto ya están incluidas en los combos de tu carrito."
      : "Este producto no está disponible.";
  }

  // Productos cuyo total (suelto + dentro de combos) supera el stock real.
  // Bloquea la confirmación hasta que el cliente ajuste su carrito.
  const conflictosStock = (() => {
    const demanda = new Map();
    const sumar = (id, nombre, unidades) => {
      const actual = demanda.get(String(id)) || { id, nombre, unidades: 0 };
      actual.unidades += unidades;
      demanda.set(String(id), actual);
    };

    carritoActualizado.forEach((p) => sumar(p.id, p.nombre, p.cantidad));
    combosEnCarrito.forEach((combo) =>
      combo.componentes.forEach((c) =>
        sumar(c.producto_id, c.nombre, c.cantidad * combo.cantidad)
      )
    );

    return [...demanda.values()]
      .map((d) => {
        const producto = productos.find((p) => String(p.id) === String(d.id));
        const stock = Math.max(0, Math.floor(Number(producto?.stock) || 0));
        return { ...d, stock };
      })
      .filter((d) => d.unidades > d.stock);
  })();

  // Sugerencia de combo: si los productos sueltos del carrito ya cubren
  // un combo completo, se ofrece cambiarlos por él (mismas unidades,
  // mismo stock, menor precio). Se elige el de mayor ahorro.
  const sugerenciaCombo = (() => {
    let mejor = null;

    for (const combo of combos) {
      if (!(combo.ahorro > 0) || !(combo.disponibles > 0)) continue;

      const cubre = combo.componentes.every((c) => {
        const enCarrito = carritoActualizado.find(
          (p) => String(p.id) === String(c.producto_id)
        );
        return (enCarrito?.cantidad || 0) >= c.cantidad;
      });

      if (cubre && (!mejor || combo.ahorro > mejor.ahorro)) mejor = combo;
    }

    return mejor;
  })();

  function cambiarPorCombo(combo) {
    setCarrito((anterior) =>
      anterior
        .map((item) => {
          const componente = combo.componentes.find(
            (c) => String(c.producto_id) === String(item.id)
          );
          return componente
            ? { ...item, cantidad: item.cantidad - componente.cantidad }
            : item;
        })
        .filter((item) => item.cantidad > 0)
    );

    setCarritoCombos((anterior) =>
      anterior.some((c) => String(c.id) === String(combo.id))
        ? anterior.map((c) =>
            String(c.id) === String(combo.id) ? { ...c, cantidad: c.cantidad + 1 } : c
          )
        : [...anterior, { id: combo.id, cantidad: 1 }]
    );

    setPromocion(null);

    avisar({
      tipo: "exito",
      titulo: `Ahora llevas el combo ${combo.nombre}`,
      texto: `Mismos productos, ahorras ${new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(combo.ahorro)}.`
    });
  }

  // Cuántos combos más caben según el stock real de sus productos,
  // descontando lo que ya está en el carrito (sueltos y otros combos).
  function maximoCombo(combo) {
    const usadas = new Map();
    const sumar = (id, unidades) =>
      usadas.set(String(id), (usadas.get(String(id)) || 0) + unidades);

    carritoActualizado.forEach((p) => sumar(p.id, p.cantidad));

    combosEnCarrito.forEach((c) => {
      if (String(c.id) === String(combo.id)) return;
      c.componentes.forEach((comp) =>
        sumar(comp.producto_id, comp.cantidad * c.cantidad)
      );
    });

    let limite = Math.min(20, Number(combo.disponibles) || 0);

    for (const comp of combo.componentes) {
      const producto = productos.find(
        (p) => String(p.id) === String(comp.producto_id)
      );
      const stock = Math.max(0, Math.floor(Number(producto?.stock) || 0));
      const libre = stock - (usadas.get(String(comp.producto_id)) || 0);

      limite = Math.min(limite, Math.floor(libre / comp.cantidad));
    }

    const enCarrito =
      combosEnCarrito.find((c) => String(c.id) === String(combo.id))
        ?.cantidad || 0;

    return Math.max(0, limite - enCarrito);
  }

  const totalCombos = combosEnCarrito.reduce(
    (suma, c) => suma + Number(c.precio_promocional) * c.cantidad,
    0
  );

  const totalCarrito =
    Math.round((total + totalCombos) * 100) / 100;

  const cantidadCarrito =
    cantidad +
    combosEnCarrito.reduce((suma, c) => suma + c.cantidad, 0);

  // ==========================================

  // CUPONES

  // ==========================================

  const [codigoCupon, setCodigoCupon] =

    useState("");

  const [promocion, setPromocion] =

    useState(null);

  // Incluye los combos: cualquier cambio obliga a revalidar el cupón.
  // Sin combos, la firma es idéntica a la anterior.
  const firmaCarrito =

    [
      ...carritoActualizado.map(
        (p) =>
          `${p.id}:${p.cantidad}:${p.precio}`
      ),
      ...combosEnCarrito.map(
        (c) =>
          `combo-${c.id}:${c.cantidad}:${c.precio_promocional}`
      )
    ]

      .sort()

      .join("|");

  const promocionVigente = Boolean(

    promocion &&

    promocion.codigo ===

      codigoCupon.trim().toUpperCase() &&

    promocion.firmaCarrito ===

      firmaCarrito

  );

  // ==========================================

  // FAVORITOS

  // ==========================================

  const [idsFavoritos, setIdsFavoritos] =

    useState(() => {

      try {

        const datos = JSON.parse(

          localStorage.getItem(

            "token_favoritos_v9"

          ) || "[]"

        );

        if (!Array.isArray(datos)) {

          return [];

        }

        return [

          ...new Set(

            datos

              .filter(

                (id) =>

                  typeof id === "string" ||

                  typeof id === "number"

              )

              .map(String)

          )

        ];

      } catch {

        return [];

      }

    });

  useEffect(() => {

    try {

      localStorage.setItem(

        "token_favoritos_v9",

        JSON.stringify(

          idsFavoritos

        )

      );

    } catch {

      // Continuar sin almacenamiento.

    }

  }, [idsFavoritos]);

  function esFavorito(id) {

    return idsFavoritos.includes(

      String(id)

    );

  }

  function alternarFavorito(id) {

    const clave = String(id);

    setIdsFavoritos(

      (anteriores) =>

        anteriores.includes(clave)

          ? anteriores.filter(

              (valor) => valor !== clave

            )

          : [...anteriores, clave]

    );

  }

  function quitarFavorito(id) {

    setIdsFavoritos(

      (anteriores) =>

        anteriores.filter(

          (valor) =>

            valor !== String(id)

        )

    );

  }

  const productosFavoritos =

    productos.filter(

      (p) =>

        idsFavoritos.includes(

          String(p.id)

        )

    );

  // ==========================================

  // FILTROS

  // ==========================================

  // Búsqueda unificada con el buscador: nombre, categoría y
  // descripción, sin distinguir mayúsculas ni tildes.
  const terminoBusqueda = normalizarTexto(busqueda.trim());

  const productosFiltrados = productos
    .filter((p) => {
      const categoriaValida =
        categoria === "Todos" ||
        p.categoria === categoria;

      const textoProducto = normalizarTexto(
        `${p.nombre || ""} ${p.categoria || ""} ${p.descripcion || ""}`
      );

      return categoriaValida && textoProducto.includes(terminoBusqueda);
    })
    .sort((a, b) => {
      if (orden === "precio-asc") return Number(a.precio) - Number(b.precio);
      if (orden === "precio-desc") return Number(b.precio) - Number(a.precio);
      if (orden === "nombre") return String(a.nombre).localeCompare(String(b.nombre), "es");
      return 0; // Novedades: orden del servidor (más recientes primero).
    });

  // Cuántos productos hay por categoría (para los botones del catálogo).
  const conteoCategorias = productos.reduce(
    (conteo, p) => {
      conteo[p.categoria] = (conteo[p.categoria] || 0) + 1;
      return conteo;
    },
    { Todos: productos.length }
  );

  // Venta cruzada: el combo con más ahorro en el que aparece cada producto.
  const comboPorProducto = new Map();
  for (const combo of combos) {
    for (const componente of combo.componentes) {
      const actual = comboPorProducto.get(String(componente.producto_id));
      if (!actual || combo.porcentaje_ahorro > actual.porcentaje_ahorro) {
        comboPorProducto.set(String(componente.producto_id), combo);
      }
    }
  }

  // ==========================================

  // NAVEGACIÓN

  // ==========================================

  function navegarCategoria(nombre) {

    setCategoria(nombre);

    setBusqueda("");

    setMenuAbierto(false);

    irASeccion("productos");

  }

  function irCatalogoCompleto() {

    setCategoria("Todos");

    setBusqueda("");

    setMenuAbierto(false);

    irASeccion("productos");

  }

  // ==========================================

  // AVISO "AÑADIDO" (el carrito ya no se abre solo;
  // el cliente sigue explorando y puede abrirlo desde el aviso)
  // ==========================================

  function avisarAnadido(nombre, cantidad = 1) {
    avisar({
      tipo: "exito",
      titulo: "Añadido a tu selección",
      ocultarConCarrito: true,
      texto: cantidad > 1 ? `${cantidad} × ${nombre}` : nombre,
      accion: {
        texto: "Ver carrito",
        alPulsar: () => setCarritoAbierto(true)
      }
    });
  }

  // ==========================================
  // AGREGAR PRODUCTO

  // ==========================================

  function agregar(producto) {

    const actual = productos.find(

      (p) =>

        String(p.id) ===

        String(producto.id)

    );

    const disponible = Math.max(

      0,

      Math.floor(

        (Number(actual?.stock) || 0) -
          unidadesEnCombos(producto.id)

      )

    );

    if (!actual || disponible <= 0) {

      avisoStock(mensajeSinStock(actual));

      return;

    }

    const existente = carrito.find(

      (p) =>

        String(p.id) ===

        String(producto.id)

    );

    if (

      existente &&

      existente.cantidad >= disponible

    ) {

      avisoStock(

        `Solo tenemos ${disponible} unidades disponibles.`

      );

      return;

    }

    setCarrito((anterior) => {

      const existe = anterior.some(

        (p) =>

          String(p.id) ===

          String(producto.id)

      );

      if (existe) {

        return anterior.map(

          (p) =>

            String(p.id) === String(producto.id)

              ? {

                  ...p,

                  cantidad: Math.min(

                    p.cantidad + 1,

                    disponible

                  )

                }

              : p

        );

      }

      return [

        ...anterior,

        {

          id: producto.id,

          cantidad: 1

        }

      ];

    });

    setPromocion(null);

    setFavoritosAbierto(false);

    avisarAnadido(producto.nombre);

  }

  // ==========================================

  // AGREGAR DESDE DETALLE

  // ==========================================

  function agregarDesdeDetalle(

    producto,

    cantidadSolicitada

  ) {

    const actual = productos.find(

      (p) =>

        String(p.id) ===

        String(producto.id)

    );

    const solicitada =

      Number(cantidadSolicitada);

    const disponible = Math.max(

      0,

      Math.floor(

        (Number(actual?.stock) || 0) -
          unidadesEnCombos(producto.id)

      )

    );

    const existente = carrito.find(

      (p) =>

        String(p.id) ===

        String(producto.id)

    );

    const enCarrito =

      Number(existente?.cantidad) || 0;

    if (!actual || disponible <= 0) {

      avisoStock(mensajeSinStock(actual));

      return;

    }

    if (

      !Number.isInteger(solicitada) ||

      solicitada < 1 ||

      enCarrito + solicitada > disponible

    ) {

      avisoStock(

        `Puedes agregar como máximo ${Math.max(

          0,

          disponible - enCarrito

        )} unidades adicionales.`

      );

      return;

    }

    setCarrito((anterior) => {

      const existe = anterior.some(

        (p) =>

          String(p.id) ===

          String(producto.id)

      );

      if (existe) {

        return anterior.map(

          (p) =>

            String(p.id) === String(producto.id)

              ? {

                  ...p,

                  cantidad:

                    p.cantidad + solicitada

                }

              : p

        );

      }

      return [

        ...anterior,

        {

          id: producto.id,

          cantidad: solicitada

        }

      ];

    });

    setPromocion(null);

    setProductoSeleccionado(null);

    avisarAnadido(producto.nombre, solicitada);

  }

  // ==========================================

  // CAMBIAR CANTIDAD

  // ==========================================

  function cambiarCantidad(id, cambio) {

    const producto = productos.find(

      (p) =>

        String(p.id) ===

        String(id)

    );

    if (!producto) return;

    const stock = Math.max(

      0,

      Math.floor(

        (Number(producto.stock) || 0) -
          unidadesEnCombos(id)

      )

    );

    setCarrito((anterior) =>

      anterior

        .map((p) => {

          if (String(p.id) !== String(id)) {

            return p;

          }

          return {

            ...p,

            cantidad: Math.max(

              0,

              Math.min(

                p.cantidad + cambio,

                stock

              )

            )

          };

        })

        .filter(

          (p) => p.cantidad > 0

        )

    );

    setPromocion(null);

  }

  // ==========================================
  // COMBOS EN EL CARRITO
  // ==========================================

  function agregarCombo(combo, cantidadSolicitada = 1) {
    const libre = maximoCombo(combo);

    if (
      !Number.isInteger(cantidadSolicitada) ||
      cantidadSolicitada < 1 ||
      cantidadSolicitada > libre
    ) {
      avisoStock(
        libre > 0
          ? `Puedes agregar como máximo ${libre} ${libre === 1 ? "combo adicional" : "combos adicionales"}.`
          : "No quedan unidades de este combo para tu carrito."
      );
      return;
    }

    setCarritoCombos((anterior) => {
      const existe = anterior.some(
        (c) => String(c.id) === String(combo.id)
      );

      if (existe) {
        return anterior.map((c) =>
          String(c.id) === String(combo.id)
            ? { ...c, cantidad: c.cantidad + cantidadSolicitada }
            : c
        );
      }

      return [
        ...anterior,
        { id: combo.id, cantidad: cantidadSolicitada }
      ];
    });

    setPromocion(null);
    avisarAnadido(`Combo ${combo.nombre}`, cantidadSolicitada);
  }

  function cambiarCantidadCombo(id, cambio) {
    const combo = combosEnCarrito.find(
      (c) => String(c.id) === String(id)
    );
    const limite = combo ? combo.cantidad + maximoCombo(combo) : 0;

    setCarritoCombos((anterior) =>
      anterior
        .map((c) =>
          String(c.id) !== String(id)
            ? c
            : {
                ...c,
                cantidad: Math.max(0, Math.min(c.cantidad + cambio, limite))
              }
        )
        .filter((c) => c.cantidad > 0)
    );

    setPromocion(null);
  }

  async function vaciarCarrito() {

    if (

      await preguntarVaciar(

        "¿Deseas eliminar todos los productos del carrito?"

      )

    ) {

      setCarrito([]);

      setCarritoCombos([]);

      setCodigoCupon("");

      setPromocion(null);

    }

  }

  // ==========================================

  // REGISTRAR PEDIDO POR WHATSAPP

  // ==========================================

  async function pedirPorWhatsApp() {

    if (

      cargando ||

      error ||

      (
        carritoActualizado.length === 0 &&
        combosEnCarrito.length === 0
      )

    ) {

      avisoError("El carrito no está disponible.");

      return;

    }

    if (conflictosStock.length > 0) {
      avisoStock(
        "No hay stock suficiente para:\n" +
        conflictosStock
          .map((c) => `• ${c.nombre}: pides ${c.unidades}, disponibles ${c.stock}`)
          .join("\n") +
        "\n\nAjusta tu carrito para continuar."
      );
      return;
    }

    if (

      typeof cliente.nombre !== "string" ||

      cliente.nombre.trim().length < 2 ||

      typeof cliente.telefono !== "string" ||

      !/^\+?[0-9\s-]{7,25}$/.test(

        cliente.telefono.trim()

      )

    ) {

      avisoError("Ingresa un nombre y teléfono válidos.");

      return;

    }

    if (

      codigoCupon.trim() &&

      !promocionVigente

    ) {

      avisoError(

        "Aplica nuevamente el cupón o quita el código antes de confirmar."

      );

      return;

    }

    if (procesandoPedido) return;

    // Mostrar las políticas antes de registrar el pedido.

    // Aceptar las condiciones no equivale a consentir publicidad.

    // Casilla real en el carrito (antes era una ventana de confirmación).
    if (!aceptaCondiciones) {
      avisoError(
        "Marca la casilla de términos de compra y política de privacidad para confirmar tu pedido."
      );
      return;
    }

    setProcesandoPedido(true);

    try {

      const respuesta = await fetch(

        `${API}/api/pedidos`,

        {

          method: "POST",

          headers: {

            "Content-Type": "application/json"

          },

          body: JSON.stringify({

            nombre: cliente.nombre.trim(),

            telefono: cliente.telefono.trim(),

            codigoCupon:

              promocionVigente

                ? promocion.codigo

                : "",

            productos:

              carritoActualizado.map((p) => ({

                id: p.id,

                cantidad: p.cantidad

              })),

            // Solo se envía cuando hay combos: el pedido clásico no cambia.
            ...(combosEnCarrito.length > 0 && {
              combos: combosEnCarrito.map((c) => ({
                id: c.id,
                cantidad: c.cantidad
              }))
            })

          })

        }

      );

      // Una respuesta no JSON (p. ej. servidor caído) no debe
      // mostrarse como un error técnico al cliente.
      const datos = await respuesta.json().catch(() => ({}));

      if (!respuesta.ok) {

        if (respuesta.status === 409) {
          throw new Error(
            `${datos.mensaje || "No hay stock suficiente."}\n\n` +
            "Ajusta las cantidades de tu carrito o actualiza la página para ver las existencias actuales. " +
            "Tu pedido no se registró."
          );
        }

        throw new Error(

          datos.mensaje ||

            "No se pudo registrar el pedido."

        );

      }

      const subtotalFinal = Number(

        datos.subtotal ?? datos.total

      );

      const descuentoFinal = Number(

        datos.descuento || 0

      );

      const totalFinal = Number(datos.total);

      const mensaje =

        `Hola, TOKEN GAMES.\n\n` +

        `He registrado mi pedido: ${datos.codigo}\n` +

        `Subtotal: $${subtotalFinal.toFixed(2)}\n` +

        `Descuento: -$${descuentoFinal.toFixed(2)}\n` +

        `Total de productos: $${totalFinal.toFixed(2)}\n` +

        (

          datos.cupon

            ? `Cupón aplicado: ${datos.cupon}\n`

            : ""

        ) +

        (
          Array.isArray(datos.combos) && datos.combos.length
            ? `\nCombos TOKEN GAMES:\n` +
              datos.combos
                .map(
                  (c) =>
                    `• ${c.cantidad} × ${c.nombre} — $${Number(c.subtotal).toFixed(2)}` +
                    (c.ahorro > 0 ? ` (ahorro $${Number(c.ahorro).toFixed(2)})` : "")
                )
                .join("\n") +
              "\n"
            : ""
        ) +

        `\nQuisiera coordinar el pago y la entrega (física o digital).`;

      // El carrito queda abierto con la confirmación del pedido y un
      // botón de WhatsApp que pulsa el cliente (los navegadores bloquean
      // las ventanas abiertas automáticamente después de esperar al servidor).
      setPedidoConfirmado({
        codigo: datos.codigo,
        subtotal: subtotalFinal,
        descuento: descuentoFinal,
        total: totalFinal,
        cupon: datos.cupon || null,
        combos: Array.isArray(datos.combos) ? datos.combos : [],
        reservaHoras: Number(datos.reserva_horas) || null,
        reservaVenceEn: datos.reserva_vence_en || null,
        enlaceWhatsApp: enlaceWhatsApp(mensaje)
      });

      setAceptaCondiciones(false);

      setCarrito([]);

      setCarritoCombos([]);

      setCliente({

        nombre: "",

        telefono: ""

      });

      setCodigoCupon("");

      setPromocion(null);


    } catch (err) {

      avisoError(

        err.message ||

          "Ocurrió un error al registrar el pedido."

      );

    } finally {

      setProcesandoPedido(false);

    }

  }

  // Ruta pública de información y privacidad (sin React Router).

  const rutaActual = rutaDeLaApp();
  const rutaPoliticas = rutaActual === "/politicas";
  const rutaSeguimiento = rutaActual === "/seguimiento";

  if (rutaPromociones) {

    return <PantallaPromociones />;

  }

  if (rutaPoliticas) {

    return <Suspense fallback={cargandoPagina}><PoliticasToken /></Suspense>;

  }

  if (rutaSeguimiento) {
    return <Suspense fallback={cargandoPagina}><SeguimientoPedido /></Suspense>;
  }

  // ==========================================

  // TIENDA PÚBLICA

  // ==========================================

  return (

    <div className="tienda">

      {/* Enlace para saltar la navegación (teclado y lectores de pantalla) */}
      <a className="pn-saltar" href="#contenido">Saltar al contenido</a>

      {/* BARRA SUPERIOR */}

      <div className="barra-superior">

        TOKEN GAMES STORE

          /  

        ENVÍOS A TODO ECUADOR

          /  

        ENTREGA DIGITAL EN MINUTOS

      </div>

      {/* CABECERA */}

      <header className="cabecera">

        <a

          href="#inicio"

          className="marca"

        >

          <img

            src={urlRuta("/logo-web.webp")}

            alt="TOKEN GAMES"

            width="256"

            height="256"

          />

          <span>

            TOKEN GAMES

            <small className="ad-brand-sub">

              PLAY &amp; STREAM

            </small>

          </span>

        </a>

        <nav className="nav">

          <a href="#inicio">

            Inicio

          </a>

          <a href="#categorias">

            Categorías

          </a>

          <a

            href="#productos"

            onClick={irCatalogoCompleto}

          >

            Catálogo

          </a>

          {combos.length > 0 && (
            <a href="#combos">
              Combos
            </a>
          )}

          <a href="#nosotros">

            Nosotros

          </a>

          <a href="#compromiso">

            Compromiso

          </a>

          <a href={urlRuta("/seguimiento")}>

            Mi pedido

          </a>

          <a href={urlRuta("/politicas")}>

            Políticas

          </a>

          <a href="#contacto">

            Contacto

          </a>

        </nav>

        <div className="acciones">

          <button

            type="button"

            className="fp9-header-trigger"

            aria-label={`Abrir favoritos, ${idsFavoritos.length} guardados`}

            onClick={() => {

              setMenuAbierto(false);

              setFavoritosAbierto(true);

            }}

          >

            <Heart size={22} />

            {idsFavoritos.length > 0 && (

              <span className="fp9-header-contador">

                {idsFavoritos.length}

              </span>

            )}

          </button>

          <button

            type="button"

            className="ad-cart-trigger"

            aria-label={`Ver carrito, ${cantidadCarrito} productos`}

            onClick={() =>

              setCarritoAbierto(true)

            }

          >

            <ShoppingCart size={22} />

            {cantidadCarrito > 0 && (

              <span className="contador">

                {cantidadCarrito}

              </span>

            )}

          </button>

          <button

            type="button"

            className="movil-menu"

            aria-label={

              menuAbierto

                ? "Cerrar menú"

                : "Abrir menú"

            }

            aria-expanded={menuAbierto}

            onClick={() =>

              setMenuAbierto(

                (actual) => !actual

              )

            }

          >

            <Menu size={25} />

          </button>

        </div>

      </header>

      <main id="contenido" tabIndex={-1}>
        {/* Orden: portada → beneficios → categorías → catálogo → combos
            → envío gratis → identidad → regalos (ninguna sección se elimina). */}


        {/* PORTADA, PLATAFORMAS, DESTACADOS Y CATEGORÍAS (HomeTienda.jsx) */}
        <HomeTienda
          productos={productos}
          categoriasPremium={categoriasPremium}
          conteoCategorias={conteoCategorias}
          imagenDe={urlImagenProducto}
          onAgregar={agregar}
          onVerProducto={(producto) => setProductoSeleccionado(producto)}
          onNavegarCategoria={navegarCategoria}
          onExplorar={irCatalogoCompleto}
        />

        {/* ENVÍO GRATIS: franja fina entre la portada y el catálogo */}
        <BannerEnvioGratis subtotal={totalCarrito} onExplorar={irCatalogoCompleto} />

        {/* CATÁLOGO */}

        <section

          id="productos"

          className="seccion"

        >

          <div className="titulo-seccion">

            <div>

              <p className="etiqueta">

                CATÁLOGO · JUEGOS Y SERVICIOS

              </p>

              <h2>

                El arsenal

                <span className="ad-acento">

                  .

                </span>

              </h2>

            </div>

            <span className="destacado">

              FILTRA, COMPARA Y JUEGA

            </span>

          </div>

          <div className="filtros">

            <BuscadorPremium

              productos={productos}

              busqueda={busqueda}

              setBusqueda={setBusqueda}

              onVerProducto={(producto) =>

                setProductoSeleccionado(producto)

              }

              onAgregar={agregar}

              onVerCatalogo={() =>

                irASeccion("productos")

              }

            />

            <label className="pncat-orden">
              <span>Ordenar</span>
              <select
                aria-label="Ordenar productos"
                value={orden}
                onChange={(e) => setOrden(e.target.value)}
              >
                <option value="novedades">Novedades</option>
                <option value="precio-asc">Precio: menor a mayor</option>
                <option value="precio-desc">Precio: mayor a menor</option>
                <option value="nombre">Nombre A–Z</option>
              </select>
            </label>

          </div>

          {/* Categorías como botones con su número de productos */}
          <div className="pncat-chips" role="radiogroup" aria-label="Filtrar por categoría">
            {["Todos", ...categorias].map((nombre) => (
              <button
                key={nombre}
                type="button"
                role="radio"
                aria-checked={categoria === nombre}
                className={categoria === nombre ? "activo" : ""}
                onClick={() => setCategoria(nombre)}
              >
                {nombre}
                <span>{conteoCategorias[nombre] || 0}</span>
              </button>
            ))}
          </div>

          {!cargando && !error && productos.length > 0 && (
            <p className="pncat-resultados" aria-live="polite">
              {productosFiltrados.length}{" "}
              {productosFiltrados.length === 1 ? "producto" : "productos"}
              {categoria !== "Todos" && ` en ${categoria}`}
              {busqueda.trim() && ` para «${busqueda.trim()}»`}
              {(categoria !== "Todos" || busqueda.trim()) && (
                <button
                  type="button"
                  className="pncat-limpiar"
                  onClick={() => {
                    setCategoria("Todos");
                    setBusqueda("");
                  }}
                >
                  Ver todo
                </button>
              )}
            </p>
          )}

          <div className="productos-grid">

            {cargando &&
              Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="pncat-esqueleto" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
              ))}

            {cargando && (
              <p className="pncat-oculto" role="status">
                Cargando productos de TOKEN GAMES…
              </p>
            )}

            {error && (
              <div className="pncat-estado">
                <AnfitrionMascota
                  mascota="bit"
                  titulo="No pudimos cargar el catálogo"
                  rol="alert"
                  accion={{
                    texto: "Reintentar",
                    alPulsar: () => window.location.reload()
                  }}
                >
                  {error} Tu carrito sigue guardado en este dispositivo.
                </AnfitrionMascota>
              </div>
            )}

            {!cargando &&

              !error &&

              productosFiltrados.map((p, indice) => {

                const imagen =

                  urlImagenProducto(p.imagen);

                const stock =

                  Number(p.stock) || 0;

                const claseCategoria =

                  String(p.categoria || "accesorios")

                    .toLowerCase()

                    .normalize("NFD")

                    .replace(

                      /[\u0300-\u036f]/g,

                      ""

                    );

                return (

                  <article

                    key={p.id}

                    className={

                      `producto token-producto-card ` +

                      `ad-v4-card ad-v4-${claseCategoria}`

                    }

                    onPointerMove={(e) => {

                      if (

                        e.pointerType !== "mouse"

                      ) {

                        return;

                      }

                      const rect =

                        e.currentTarget

                          .getBoundingClientRect();

                      e.currentTarget.style

                        .setProperty(

                          "--spot-x",

                          `${

                            e.clientX -

                            rect.left

                          }px`

                        );

                      e.currentTarget.style

                        .setProperty(

                          "--spot-y",

                          `${

                            e.clientY -

                            rect.top

                          }px`

                        );

                    }}

                  >

                    <div className="ad-v4-card-photo token-producto-imagen">

                      <div

                        className="ad-v4-card-ambient"

                        aria-hidden="true"

                      />

                      {/* FAVORITO */}

                      <button

                        type="button"

                        className={

                          esFavorito(p.id)

                            ? "fp9-card-heart activo"

                            : "fp9-card-heart"

                        }

                        aria-label={

                          esFavorito(p.id)

                            ? `Quitar ${p.nombre} de favoritos`

                            : `Guardar ${p.nombre} en favoritos`

                        }

                        aria-pressed={

                          esFavorito(p.id)

                        }

                        onClick={() =>

                          alternarFavorito(p.id)

                        }

                      >

                        <Heart

                          size={21}

                          fill={

                            esFavorito(p.id)

                              ? "currentColor"

                              : "none"

                          }

                        />

                      </button>

                      {/* FOTO */}

                      <button

                        type="button"

                        className="token-producto-abrir"

                        aria-label={`Ver detalles de ${p.nombre}`}

                        onClick={() =>

                          setProductoSeleccionado(p)

                        }

                      >

                        <FotoCatalogo

                          key={imagen || "sin-imagen"}

                          src={imagen}

                          nombre={p.nombre}

                        />

                      </button>

                      <span

                        className="ad-v4-card-number"

                        aria-hidden="true"

                      >

                        {String(indice + 1).padStart(2, "0")}

                        {" / "}

                        {String(

                          productosFiltrados.length

                        ).padStart(2, "0")}

                      </span>

                      <span

                        className={

                          `token-producto-etiqueta ${

                            stock <= 0

                              ? "agotado"

                              : stock <= 5

                                ? "pocas"

                                : "disponible"

                          }`

                        }

                      >

                        {stock <= 0

                          ? "AGOTADO"

                          : stock <= 5

                            ? "ÚLTIMAS UNIDADES"

                            : "EN STOCK"}

                      </span>

                      <button

                        type="button"

                        className="ad-v4-quickview"

                        onClick={() =>

                          setProductoSeleccionado(p)

                        }

                      >

                        DESCUBRIR

                        <ArrowRight size={16} />

                      </button>

                    </div>

                    <div className="producto-info token-producto-info ad-v4-card-content">

                      <div className="ad-v4-card-kicker">

                        <span className="producto-categoria">

                          {p.categoria}

                        </span>

                        <span>

                          TOKEN GAMES

                        </span>

                      </div>

                      <h3>

                        <button

                          type="button"

                          className="token-nombre-producto"

                          onClick={() =>

                            setProductoSeleccionado(p)

                          }

                        >

                          {p.nombre}

                        </button>

                      </h3>

                      <p className="token-producto-descripcion">

                        {p.descripcion?.trim() ||

                          "Descubre este título en el catálogo de TOKEN GAMES."}

                      </p>

                      {/* Venta cruzada: este producto también está en un combo */}
                      {comboPorProducto.has(String(p.id)) && (
                        <button
                          type="button"
                          className="pncat-en-combo"
                          onClick={() => irASeccion("combos")}
                        >
                          <span aria-hidden="true">✦</span>
                          También en el combo{" "}
                          <strong>{comboPorProducto.get(String(p.id)).nombre}</strong>
                          {comboPorProducto.get(String(p.id)).porcentaje_ahorro > 0 &&
                            ` · ahorra ${Math.round(comboPorProducto.get(String(p.id)).porcentaje_ahorro)}%`}
                        </button>
                      )}

                      <div className="ad-v4-price-row">

                        <p className="precio token-producto-precio">

                          $

                          {Number(

                            p.precio || 0

                          ).toFixed(2)}

                        </p>

                        <span

                          className={

                            stock <= 5

                              ? "stock-poco"

                              : "stock-disponible"

                          }

                        >

                          {stock <= 0

                            ? "Sin existencias"

                            : stock <= 5

                              ? `${stock} disponibles`

                              : "Disponible"}

                        </span>

                      </div>

                      <div className="token-producto-acciones ad-v4-card-actions">

                        <button

                          type="button"

                          className="token-producto-detalles"

                          onClick={() =>

                            setProductoSeleccionado(p)

                          }

                        >

                          VER DETALLES

                          <ArrowRight size={15} />

                        </button>

                        <button

                          type="button"

                          className="boton-rosa token-producto-comprar"

                          disabled={stock <= 0}

                          onClick={() => agregar(p)}

                        >

                          <ShoppingCart size={17} />

                          {stock <= 0

                            ? "AGOTADO"

                            : "AÑADIR"}

                        </button>

                      </div>

                    </div>

                  </article>

                );

              })

            }

          </div>

          {!cargando &&

            !error &&

            productosFiltrados.length === 0 && (
              <div className="pncat-estado">
                {productos.length === 0 ? (
                  <AnfitrionMascota
                    mascota="nova"
                    titulo="Estamos cargando el catálogo"
                  >
                    Muy pronto encontrarás aquí nuestros juegos y servicios.
                    Mientras tanto, escríbenos por WhatsApp y te asesoramos.
                  </AnfitrionMascota>
                ) : (
                  <AnfitrionMascota
                    mascota="nova"
                    titulo="No encontré nada con esa búsqueda"
                    accion={{
                      texto: "Ver todo el catálogo",
                      alPulsar: () => {
                        setCategoria("Todos");
                        setBusqueda("");
                      }
                    }}
                  >
                    Prueba con otra palabra o explora otra categoría:
                    también busco en las descripciones.
                  </AnfitrionMascota>
                )}
              </div>
            )}

        </section>

        {/* COMBOS TOKEN GAMES */}
        <CombosToken
          combos={combos}
          cargando={cargandoCombos}
          maximoCombo={maximoCombo}
          onAgregar={agregarCombo}
        />


        {/* IDENTIDAD, MISIÓN, VISIÓN Y COMPROMISO */}
        <NosotrosToken />

        {/* BANNER DE REGALOS */}

        <section

          className="nx-banner-editorial"

          aria-labelledby="ad-regalos-titulo"

        >

          <div className="nx-banner-contenido">

            <span className="nx-kicker">

              REGALA PARTIDAS, NO COSAS

            </span>

            <h2 id="ad-regalos-titulo">

              Regalos que se{" "}

              <em>juegan</em>

              <span>.</span>

            </h2>

            <p>

              Gift cards para PlayStation,

              Xbox, Nintendo, Steam y

              plataformas de streaming.

              Entrega digital inmediata.

            </p>

            <div className="nx-banner-acciones">

              <button

                type="button"

                className="nx-btn-principal"

                onClick={() =>

                  navegarCategoria("Gift Cards")

                }

              >

                Ver gift cards

                <ArrowRight size={19} />

              </button>

              <button

                type="button"

                className="nx-btn-secundario"

                onClick={() =>

                  abrirWhatsApp(

                    "Hola, TOKEN GAMES. Quisiera ayuda para elegir un regalo gamer."

                  )

                }

              >

                Te ayudamos a elegir

                <MessageCircle size={18} />

              </button>

            </div>

            <div className="nx-banner-metricas">

              <div>

                <strong>Al instante</strong>

                <span>Código digital</span>

              </div>

              <div>

                <strong>Multi</strong>

                <span>Todas las plataformas</span>

              </div>

              <div>

                <strong>Seguro</strong>

                <span>Códigos oficiales</span>

              </div>

            </div>

          </div>

          <div

            className="nx-banner-visual"

            aria-hidden="true"

          >

            <div className="nx-banner-esfera" />

            <div className="nx-banner-anillo anillo-1" />

            <div className="nx-banner-anillo anillo-2" />

            <div className="nx-banner-letra">

              T

            </div>

          </div>

        </section>

      </main>

      {/* CONTACTO Y PIE DE PÁGINA */}

      <footer id="contacto" className="pc-footer">

        <div className="pc-footer-superior">

          <div className="pc-footer-marca">

            <span className="pc-footer-kicker">JUEGA · MIRA · CONECTA</span>

            <h2>TOKEN <span>GAMES</span></h2>

            <p>

              Tu tienda de videojuegos y streaming en Ecuador.
              Nova y Bit te acompañan desde el primer clic hasta tu próxima partida.

            </p>

            <div className="pc-footer-ventajas">

              <span><ShieldCheck size={17} /> Productos oficiales</span>

              <span><Truck size={17} /> Envío nacional y entrega digital</span>

            </div>

          </div>

          <div className="pc-footer-contacto">

            <span className="pc-footer-kicker">SOPORTE TOKEN</span>

            <h3>Estamos para ayudarte.</h3>

            <p>Dudas sobre plataformas, activaciones, pagos o envíos: escríbenos por nuestros canales oficiales.</p>

            <button

              type="button"

              className="pc-footer-whatsapp"

              onClick={() => abrirWhatsApp(

                "Hola, TOKEN GAMES. Quisiera información sobre sus juegos y servicios."

              )}

            >

              <FaWhatsapp size={21} /> Iniciar conversación

              <ArrowRight size={18} />

            </button>

            <a className="pc-footer-correo" href={`mailto:${CORREO_COMERCIAL}`}>

              {CORREO_COMERCIAL}

            </a>

            <div className="pc-footer-numero">WhatsApp: {WHATSAPP_VISIBLE}</div>

          </div>

        </div>

        <div className="pc-footer-inferior">

          <nav aria-label="Información y políticas de TOKEN GAMES" className="pc-footer-enlaces">

            <a href={urlRuta("/seguimiento")}>Seguimiento de pedido</a>
            <a href={urlRuta("/politicas")}>Términos y condiciones</a>

            <a href={urlRuta("/politicas")}>Privacidad</a>

            <a href={urlRuta("/politicas")}>Cambios y devoluciones</a>

          </nav>

          <p className="legal">

            © {new Date().getFullYear()} TOKEN GAMES · Ecuador · Videojuegos y streaming. Las marcas pertenecen a sus respectivos dueños.

          </p>

        </div>

      </footer>

      {/* CONTACTO FLOTANTE CON OPCIONES DE WHATSAPP */}

      <ContactoFlotante />

      {/* AVISOS Y CONFIRMACIONES DE LA MARCA */}
      <AvisosToken />

      {/* CARRITO PREMIUM */}

      <CarritoPremium

        abierto={carritoAbierto}

        onCerrar={() =>

          setCarritoAbierto(false)

        }

        productos={carritoActualizado}

        combos={combosEnCarrito}

        cambiarCantidadCombo={cambiarCantidadCombo}

        maximoCombo={maximoCombo}

        unidadesEnCombos={unidadesEnCombos}

        conflictosStock={conflictosStock}

        aceptaCondiciones={aceptaCondiciones}

        setAceptaCondiciones={setAceptaCondiciones}

        pedidoConfirmado={pedidoConfirmado}

        onCerrarConfirmacion={() => setPedidoConfirmado(null)}

        sugerenciaCombo={sugerenciaCombo}

        cambiarPorCombo={cambiarPorCombo}

        cantidad={cantidadCarrito}

        total={totalCarrito}

        cliente={cliente}

        setCliente={setCliente}

        cargando={cargando}

        error={error}

        procesandoPedido={procesandoPedido}

        cambiarCantidad={cambiarCantidad}

        vaciarCarrito={vaciarCarrito}

        pedirPorWhatsApp={pedirPorWhatsApp}

        codigoCupon={codigoCupon}

        setCodigoCupon={setCodigoCupon}

        promocion={promocion}

        setPromocion={setPromocion}

        firmaCarrito={firmaCarrito}

      />

      {/* DETALLE DEL PRODUCTO */}

      <Suspense fallback={null}>
      {productoSeleccionado && (

        <ProductoDetalle

          producto={

            productos.find(

              (p) =>

                String(p.id) ===

                String(productoSeleccionado.id)

            ) || productoSeleccionado

          }

          productosRelacionados={

            productos

              .filter(

                (p) =>

                  String(p.id) !==

                    String(productoSeleccionado.id) &&

                  p.categoria ===

                    productoSeleccionado.categoria &&

                  p.activo !== false &&

                  Number(p.stock) > 0

              )

              .slice(0, 3)

          }

          onVerProducto={(p) =>

            setProductoSeleccionado(p)

          }

          onCerrar={() =>

            setProductoSeleccionado(null)

          }

          onAgregar={agregarDesdeDetalle}

          onWhatsApp={abrirWhatsApp}

          combo={comboPorProducto.get(String(productoSeleccionado.id)) || null}

          onVerCombo={(combo) => {
            setProductoSeleccionado(null);
            irASeccion("combos");
            // CombosToken escucha este evento y abre el detalle del combo.
            setTimeout(() => {
              window.dispatchEvent(
                new CustomEvent("token:abrir-combo", { detail: { id: combo.id } })
              );
            }, 450);
          }}

        />

      )}
      </Suspense>

      {/* MENÚ MÓVIL */}

      <MenuMovilPremium

        abierto={menuAbierto}

        onCerrar={() =>

          setMenuAbierto(false)

        }

        onCategoria={navegarCategoria}

        onCarrito={() => {

          setMenuAbierto(false);

          setCarritoAbierto(true);

        }}

        onWhatsApp={() =>

          abrirWhatsApp(

            "Hola, TOKEN GAMES. Quisiera información sobre sus juegos y servicios."

          )

        }

        cantidad={cantidadCarrito}

        mostrarCombos={combos.length > 0}

      />

      {/* FAVORITOS */}

      <FavoritosPremium

        abierto={favoritosAbierto}

        onCerrar={() =>

          setFavoritosAbierto(false)

        }

        favoritos={productosFavoritos}

        onQuitar={quitarFavorito}

        onVerProducto={(producto) => {

          setFavoritosAbierto(false);

          setProductoSeleccionado(producto);

        }}

        onAgregar={(producto) => {

          setFavoritosAbierto(false);

          agregar(producto);

        }}

        onExplorar={() => {

          setFavoritosAbierto(false);

          irCatalogoCompleto();

        }}

      />

    </div>

  );

}
