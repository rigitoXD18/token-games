import { urlRuta } from "./rutas.js";
import { srcSetMascota } from "./tienda/mascotas.js";

import {
  ArrowRight,
  Heart,
  ShieldCheck,
  EyeOff,
  Truck,
  MessageCircle,
  Sparkles,
  Target,
  Compass,
  HandHeart,
  LockKeyhole,
  BadgeCheck,
  PackageCheck,
  Mail,
  MapPin,
  Send
} from "lucide-react";

import { useEffect, useState } from "react";
import "./IdentidadToken.css";
import { WHATSAPP_COMERCIAL, CORREO_COMERCIAL } from "./configComercial.js";

// ============================================
// TOKEN GAMES V16
// CONFIGURACIÓN OFICIAL
// ============================================

const WHATSAPP = WHATSAPP_COMERCIAL;
const CORREO = CORREO_COMERCIAL;

function escribirWhatsApp(mensaje) {
  window.open(
    `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(mensaje)}`,
    "_blank",
    "noopener,noreferrer"
  );
}

function escribirCorreo(asunto) {
  window.location.href =
    `mailto:${CORREO}?subject=${encodeURIComponent(asunto)}`;
}

// ============================================
// PORTADA PRINCIPAL
// TU PRÓXIMO NIVEL EMPIEZA AQUÍ
// ============================================

// Las mascotas siguen levemente al puntero (solo con ratón y si el
// dispositivo no pide reducir el movimiento). Sin estado: no re-renderiza.
function moverEscena(evento) {
  if (evento.pointerType !== "mouse") return;
  const caja = evento.currentTarget.getBoundingClientRect();
  const x = (evento.clientX - caja.left) / caja.width - 0.5;
  const y = (evento.clientY - caja.top) / caja.height - 0.5;
  evento.currentTarget.style.setProperty("--pn-mx", x.toFixed(3));
  evento.currentTarget.style.setProperty("--pn-my", y.toFixed(3));
}

export function PortadaMascotas({ onExplorar }) {
  return (
    <section
      id="inicio"
      className="pm16-hero"
      aria-labelledby="pm16-titulo"
      onPointerMove={moverEscena}
    >
      {/* CONTENIDO IZQUIERDO */}

      <div className="pm16-contenido">

        <div className="pm16-eyebrow">
          <span className="pm16-pulso" />
          TOKEN GAMES · VIDEOJUEGOS & STREAMING · ECUADOR
        </div>

        <h1
          id="pm16-titulo"
          className="pm16-titulo"
        >
          PRESS
          <br />
          <em>START</em> A TU
          <br />
          <span>PRÓXIMO NIVEL.</span>
        </h1>

        <p className="pm16-descripcion">
          Videojuegos, consolas, gift cards y
          suscripciones de streaming en un solo
          lugar. Compra en minutos, recibe tus
          códigos al instante y juega hoy mismo.
        </p>

        <p className="pm16-personajes-intro">
          <strong>Nova y Bit</strong>, tu dúo de soporte,
          te guían para elegir plataforma, región
          y el plan perfecto para ti.
        </p>

        <div className="pm16-hero-acciones">
          <button
            type="button"
            className="pm16-boton-principal"
            onClick={onExplorar}
          >
            EXPLORAR CATÁLOGO
            <ArrowRight size={18} />
          </button>

          <a
            href="#nosotros"
            className="pm16-boton-secundario"
          >
            CONÓCENOS
          </a>
        </div>

        <div className="pm16-hero-beneficios">
          <span>
            <ShieldCheck size={16} />
            Códigos oficiales
          </span>

          <span>
            <Heart size={16} />
            Entrega en minutos
          </span>

          <span>
            <MessageCircle size={16} />
            Soporte por WhatsApp
          </span>
        </div>
      </div>

      {/* ESCENA CINEMATOGRÁFICA */}

      <div className="pm16-escena">

        {/* LUCES AMBIENTALES */}

        <div
          className="pm16-aurora"
          aria-hidden="true"
        />

        <div
          className="pm16-niebla"
          aria-hidden="true"
        />

        <div
          className="pm16-particulas"
          aria-hidden="true"
        />

        {/* NOVA */}

        <img
          className="pm16-mascota pm16-nova"
          src={urlRuta("/mascotas/nova.webp")} srcSet={srcSetMascota("nova")} sizes="(max-width: 600px) 280px, 470px" width="1254" height="1254"
          alt="Nova, la guía exploradora de TOKEN GAMES"
          fetchPriority="high"
          decoding="async"
        />

        {/* BIT */}

        <img
          className="pm16-mascota pm16-bit"
          src={urlRuta("/mascotas/bit.webp")} srcSet={srcSetMascota("bit")} sizes="(max-width: 600px) 280px, 470px" width="1254" height="1254"
          alt="Bit, el robot de soporte de TOKEN GAMES"
          fetchPriority="high"
          decoding="async"
        />

        {/* ILUMINACIÓN DEL SUELO */}

        <div
          className="pm16-luz-suelo"
          aria-hidden="true"
        />

        {/* IDENTIFICACIÓN DE LAS MASCOTAS */}

        <div className="pm16-nombres">
          <span>NOVA ◆</span>
          <span>BIT ▲</span>
        </div>

        <span className="pm16-firma">
          GAME ON · STREAM ON
        </span>
      </div>
    </section>
  );
}

// ============================================
// NOSOTROS
// ============================================

// Manifiesto TOKEN GAMES: Nosotros, Propósito y Compromiso en pestañas.
// Todo el contenido se conserva; solo se muestra una parte a la vez.
const PESTANAS = [
  { id: "nosotros", texto: "Quiénes somos", mascota: urlRuta("/mascotas/nova.webp") },
  { id: "proposito", texto: "Nuestro propósito", mascota: urlRuta("/mascotas/nova.webp") },
  { id: "compromiso", texto: "Nuestro compromiso", mascota: urlRuta("/mascotas/bit.webp") }
];

function pestanaDesdeHash() {
  const hash = typeof window !== "undefined" ? window.location.hash.slice(1) : "";
  return PESTANAS.some((p) => p.id === hash) ? hash : "nosotros";
}

export function NosotrosToken() {
  const [pestana, setPestana] = useState(pestanaDesdeHash);

  // Los enlaces del menú (#nosotros, #compromiso…) abren su pestaña.
  useEffect(() => {
    function alPulsar(evento) {
      const enlace = evento.target.closest?.('a[href^="#"]');
      const destino = enlace?.getAttribute("href").slice(1);

      if (!PESTANAS.some((p) => p.id === destino)) return;

      evento.preventDefault();
      setPestana(destino);
      window.history.replaceState(null, "", `#${destino}`);
      requestAnimationFrame(() =>
        document.getElementById("manifiesto")?.scrollIntoView({ behavior: "smooth" })
      );
    }

    document.addEventListener("click", alPulsar);
    return () => document.removeEventListener("click", alPulsar);
  }, []);

  return (
    <div id="manifiesto" className="pn-manifiesto">
      <div className="pn-manifiesto-pestanas" role="tablist" aria-label="Manifiesto TOKEN GAMES">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            id={`pestana-${p.id}`}
            type="button"
            role="tab"
            aria-selected={pestana === p.id}
            aria-controls={p.id}
            tabIndex={pestana === p.id ? 0 : -1}
            className={pestana === p.id ? "activa" : ""}
            onClick={() => setPestana(p.id)}
            onKeyDown={(e) => {
              if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
              const i = PESTANAS.findIndex((x) => x.id === pestana);
              const siguiente = PESTANAS[(i + (e.key === "ArrowRight" ? 1 : PESTANAS.length - 1)) % PESTANAS.length];
              setPestana(siguiente.id);
              document.getElementById(`pestana-${siguiente.id}`)?.focus();
            }}
          >
            <img src={p.mascota} srcSet={srcSetMascota(p.mascota.includes("bit") ? "bit" : "nova")} sizes="34px" alt="" width="1254" height="1254" loading="lazy" decoding="async" />
            {p.texto}
          </button>
        ))}
      </div>

      <section
        id="nosotros"
        className="pm16-nosotros"
        aria-labelledby="pm16-nosotros-titulo"
        role="tabpanel"
        hidden={pestana !== "nosotros"}
      >
        <div className="pm16-seccion-encabezado">

          <div>
            <span className="pm16-kicker">
              NUESTRA IDENTIDAD
            </span>

            <h2 id="pm16-nosotros-titulo">
              Hecho por gamers,
              <br />
              para gamers<span>.</span>
            </h2>
          </div>

          <div className="pm16-texto-encabezado">
            <p>
              <strong>Todo tu entretenimiento digital, en un solo lugar.</strong>
            </p>

            <p>
              Somos una <strong>tienda 100% virtual</strong> de videojuegos y
              servicios de streaming. TOKEN GAMES nace para que comprar juegos,
              consolas, gift cards y suscripciones en Ecuador sea rápido,
              seguro y sin complicaciones.
            </p>

            <p>
              Creemos que el tiempo es para jugar, no para esperar.
              Por eso entregamos los productos digitales en minutos,
              enviamos los físicos a todo el país y te acompañamos
              con soporte real antes y después de tu compra.
            </p>
          </div>
        </div>

        {/* NOVA Y BIT */}

        <div className="pm16-personajes-grid">

          <article className="pm16-personaje pm16-personaje-nova">
            <div className="pm16-personaje-visual">
              <div
                className="pm16-personaje-brillo"
                aria-hidden="true"
              />

              <img
                src={urlRuta("/mascotas/nova.webp")} srcSet={srcSetMascota("nova")} sizes="(max-width: 600px) 344px, 636px" width="1254" height="1254"
                alt="Nova, personaje oficial de TOKEN GAMES"
                loading="lazy"
                decoding="async"
              />

              <span className="pm16-personaje-numero">
                01 / NOVA
              </span>
            </div>

            <div className="pm16-personaje-informacion">
              <span className="pm16-kicker">
                LA EXPLORADORA DE TOKEN GAMES
              </span>

              <h3>Nova ◆</h3>

              <p>
                Nova es curiosa, rápida y
                competitiva. Siempre está al día
                con los lanzamientos, los estrenos
                de streaming y las mejores
                ofertas de la semana.
              </p>

              <p>
                Te recomienda qué jugar o ver
                según tus gustos, tu plataforma
                y tu presupuesto, para que cada
                compra sea un acierto.
              </p>

              <strong>
                Descubrir · Jugar · Ganar
              </strong>
            </div>
          </article>

          <article className="pm16-personaje pm16-personaje-bit">
            <div className="pm16-personaje-visual">
              <div
                className="pm16-personaje-brillo"
                aria-hidden="true"
              />

              <img
                src={urlRuta("/mascotas/bit.webp")} srcSet={srcSetMascota("bit")} sizes="(max-width: 600px) 344px, 636px" width="1254" height="1254"
                alt="Bit, personaje oficial de TOKEN GAMES"
                loading="lazy"
                decoding="async"
              />

              <span className="pm16-personaje-numero">
                02 / BIT
              </span>
            </div>

            <div className="pm16-personaje-informacion">
              <span className="pm16-kicker">
                EL ROBOT DE SOPORTE DE TOKEN GAMES
              </span>

              <h3>Bit ▲</h3>

              <p>
                Bit es preciso, confiable y
                nunca se desconecta. Se encarga
                de que tus códigos lleguen bien,
                tus cuentas funcionen y tu
                pedido esté siempre bajo control.
              </p>

              <p>
                Si algo falla, Bit lo resuelve:
                activaciones, regiones, renovaciones
                y seguimiento de envíos, con
                información clara en cada paso.
              </p>

              <strong>
                Seguridad · Precisión · Soporte
              </strong>
            </div>
          </article>

        </div>
      </section>

      {/* NUESTRA MOTIVACIÓN, MISIÓN Y VISIÓN */}

      <section
        id="proposito"
        className="pm16-proposito"
        aria-labelledby="pm16-proposito-titulo"
        role="tabpanel"
        hidden={pestana !== "proposito"}
      >
        <div className="pm16-proposito-encabezado">
          <span className="pm16-kicker">
            NUESTRA ESENCIA
          </span>

          <h2 id="pm16-proposito-titulo">
            Lo que nos mueve<span>.</span>
          </h2>

          <p>
            TOKEN GAMES se construye sobre tres
            principios: productos originales,
            entregas rápidas y un soporte que
            habla tu mismo idioma: el gamer.
          </p>
        </div>

        <div className="pm16-valores">

          <article>
            <div className="pm16-icono">
              <Heart size={25} />
            </div>

            <span className="pm16-numero-valor">
              01 / MOTIVACIÓN
            </span>

            <h3>Nuestra motivación</h3>

            <p>
              Nos mueve acercar el gaming y el
              entretenimiento digital a más
              personas en Ecuador, sin tarjetas
              internacionales ni procesos
              complicados.
            </p>

            <p>
              Queremos que TOKEN GAMES sea el lugar
              al que vuelves cada vez que sale
              un juego nuevo o se estrena tu
              serie favorita.
            </p>
          </article>

          <article>
            <div className="pm16-icono">
              <Target size={25} />
            </div>

            <span className="pm16-numero-valor">
              02 / MISIÓN
            </span>

            <h3>Nuestra misión</h3>

            <p>
              Ofrecer videojuegos, consolas,
              accesorios y servicios de streaming
              con una experiencia de compra
              digital rápida, segura y accesible,
              con pagos locales y soporte
              personalizado.
            </p>

            <p>
              Buscamos que cada cliente juegue
              o vea lo que quiere, cuando
              quiere, con la tranquilidad de
              comprar en una tienda confiable.
            </p>
          </article>

          <article>
            <div className="pm16-icono">
              <Compass size={25} />
            </div>

            <span className="pm16-numero-valor">
              03 / VISIÓN
            </span>

            <h3>Nuestra visión</h3>

            <p>
              Convertirnos en la tienda gamer
              y de streaming de referencia en
              Ecuador, reconocida por su
              rapidez, su catálogo y su
              comunidad.
            </p>

            <p>
              Aspiramos a crecer junto a
              nuestra comunidad con torneos,
              lanzamientos y beneficios
              exclusivos para nuestros
              jugadores.
            </p>
          </article>

        </div>
      </section>

      <CompromisoToken oculto={pestana !== "compromiso"} />
    </div>
  );
}

// ============================================
// COMPROMISO CON EL CLIENTE
// ============================================

function CompromisoToken({ oculto = false }) {
  const compromisos = [
    {
      Icono: EyeOff,
      titulo: "Productos originales",
      texto:
        "Vendemos códigos, cuentas, juegos y consolas de origen oficial. Si algo no funciona, lo solucionamos o te devolvemos tu dinero."
    },
    {
      Icono: ShieldCheck,
      titulo: "Información clara",
      texto:
        "Cada producto indica plataforma, región, duración o requisitos para que sepas exactamente qué estás comprando."
    },
    {
      Icono: PackageCheck,
      titulo: "Inventario actualizado",
      texto:
        "Mostramos solo productos con existencias. Confirmamos la disponibilidad de cada código o unidad al procesar tu pedido."
    },
    {
      Icono: MessageCircle,
      titulo: "Soporte gamer",
      texto:
        "Te ayudamos a activar tu código, configurar tu cuenta de streaming o elegir el juego ideal, sin bots ni respuestas automáticas."
    },
    {
      Icono: Truck,
      titulo: "Entrega rápida",
      texto:
        "Los productos digitales se entregan en minutos por WhatsApp o correo; los físicos se envían a todo Ecuador."
    },
    {
      Icono: LockKeyhole,
      titulo: "Compra segura",
      texto:
        "Solicitamos solo los datos necesarios para tu pedido y los protegemos con control de acceso. Nunca te pedimos contraseñas de tus cuentas."
    }
  ];

  return (
    <section
      id="compromiso"
      className="pm16-compromiso"
      aria-labelledby="pm16-compromiso-titulo"
      role="tabpanel"
      hidden={oculto}
    >
      <div className="pm16-compromiso-encabezado">
        <span className="pm16-kicker">
          NUESTRA PROMESA
        </span>

        <h2 id="pm16-compromiso-titulo">
          Tu partida,
          <br />
          nuestra misión<span>.</span>
        </h2>

        <p>
          Queremos que cada jugador que llegue
          a TOKEN GAMES compre con confianza,
          reciba rápido y tenga a quién
          acudir si necesita ayuda.
        </p>
      </div>

      <div className="pm16-compromisos-grid">
        {compromisos.map(
          ({ Icono, titulo, texto }) => (
            <article key={titulo}>
              <div className="pm16-icono">
                <Icono size={24} />
              </div>

              <h3>{titulo}</h3>
              <p>{texto}</p>
            </article>
          )
        )}
      </div>

      {/* CONFIANZA PARA ECUADOR */}

      <div className="pm16-ecuador">
        <div className="pm16-ecuador-texto">
          <span className="pm16-kicker">
            TOKEN GAMES · ECUADOR
          </span>

          <h3>
            Compra en minutos.
            <br />
            Juega al instante.
          </h3>

          <p>
            En TOKEN GAMES queremos ofrecerte
            una experiencia de compra rápida,
            segura y transparente.
          </p>

          <p>
            Somos una tienda 100% virtual con atención desde Quito.
            Enviamos productos físicos a nivel nacional, con envío gratis
            en compras desde $35 USD, y entregamos códigos y cuentas
            digitales por WhatsApp o correo.
          </p>

          <div className="pm16-sellos">
            <span>
              <BadgeCheck size={16} />
              100% original
            </span>

            <span>
              <ShieldCheck size={16} />
              Pago seguro
            </span>

            <span>
              <HandHeart size={16} />
              Soporte real
            </span>
          </div>
        </div>

        {/* CONTACTO DEL NEGOCIO */}

        <div className="pm16-contacto">
          <div className="pm16-contacto-superior">
            <Sparkles size={27} />

            <span>
              ESTAMOS PARA AYUDARTE
            </span>
          </div>

          <h3>
            ¿Listo para
            jugar<span>?</span>
          </h3>

          <p>
            Escríbenos para consultar juegos,
            plataformas, regiones, planes de
            streaming, precios, pagos y
            tiempos de entrega.
          </p>

          <button
            type="button"
            className="pm16-contacto-whatsapp"
            onClick={() =>
              escribirWhatsApp(
                "Hola, TOKEN GAMES. Quisiera información sobre sus juegos, servicios de streaming, precios y entrega."
              )
            }
          >
            <MessageCircle size={19} />
            ESCRÍBENOS POR WHATSAPP
            <ArrowRight size={17} />
          </button>

          <a
            className="pm16-contacto-correo"
            href={`mailto:${CORREO}?subject=${encodeURIComponent(
              "Consulta - TOKEN GAMES"
            )}`}
          >
            <Mail size={18} />
            {CORREO}
            <Send size={15} />
          </a>

          <div className="pm16-contacto-ubicacion">
            <MapPin size={16} />
            Tienda 100% virtual · Quito, Ecuador
          </div>
        </div>
      </div>

      {/* FRANJA DE CONTACTO OFICIAL */}

      <div className="pm16-contacto-footer">
        <div>
          <Mail size={21} />

          <div>
            <strong>
              Correo oficial de TOKEN GAMES
            </strong>

            <span>{CORREO}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            escribirCorreo(
              "Consulta comercial - TOKEN GAMES"
            )
          }
        >
          ENVIAR CORREO
          <ArrowRight size={17} />
        </button>
      </div>

    </section>
  );
}
