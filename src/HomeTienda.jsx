import {
  ArrowRight,
  Clock3,
  Flame,
  Gamepad2,
  ShoppingCart,
  Sparkles,
  Star,
  Trophy,
  Truck,
  ShieldCheck,
  MessageCircle,
  Zap
} from "lucide-react";
import "./estilos/home-tienda.css";

// Plataformas de la portada: cada una lleva a una categoría real del catálogo.
const PLATAFORMAS = [
  { etiqueta: "PlayStation", categoria: "Videojuegos" },
  { etiqueta: "Xbox", categoria: "Videojuegos" },
  { etiqueta: "Nintendo Switch", categoria: "Videojuegos" },
  { etiqueta: "PC · Steam", categoria: "Gift Cards" },
  { etiqueta: "Consolas", categoria: "Consolas" },
  { etiqueta: "Streaming", categoria: "Streaming" },
  { etiqueta: "Accesorios", categoria: "Accesorios" }
];

const PASOS = [
  {
    titulo: "Elige tu juego",
    texto: "Explora el catálogo o arma tu combo con los descuentos del momento."
  },
  {
    titulo: "Paga seguro",
    texto: "Confirmamos tu pedido por WhatsApp y te damos las instrucciones de pago."
  },
  {
    titulo: "Juega al instante",
    texto: "Los códigos digitales llegan en minutos. Lo físico se envía a todo el país."
  }
];

export default function HomeTienda({
  productos = [],
  categoriasPremium = [],
  conteoCategorias = {},
  imagenDe,
  onAgregar,
  onVerProducto,
  onNavegarCategoria,
  onExplorar
}) {
  const disponibles = productos.filter((p) => Number(p.stock) > 0);
  const destacados = (disponibles.length ? disponibles : productos).slice(0, 8);
  const heroes = productos.filter((p) => p.imagen).slice(0, 3);

  return (
    <div className="ht-home">
      {/* ===== PORTADA ===== */}
      <section className="ht-hero" aria-labelledby="ht-hero-titulo">
        <div className="ht-hero-fondo" aria-hidden="true">
          <span className="ht-orbe ht-orbe-1" />
          <span className="ht-orbe ht-orbe-2" />
          <span className="ht-cuadricula" />
        </div>

        <div className="ht-hero-texto">
          <span className="ht-chip-vivo">
            <Zap size={15} aria-hidden="true" /> Nueva temporada de juegos
          </span>

          <h1 id="ht-hero-titulo">
            Tu próximo nivel{" "}
            <span className="ht-hero-neon">empieza aquí</span>
          </h1>

          <p className="ht-hero-copia">
            Juegos, consolas, suscripciones y gift cards con entrega digital en minutos.
            Y si quieres algo físico, lo enviamos a todo el país.
          </p>

          <div className="ht-hero-acciones">
            <button type="button" className="ht-btn ht-btn-primario" onClick={onExplorar}>
              Explorar catálogo <ArrowRight size={19} aria-hidden="true" />
            </button>
            <a className="ht-btn ht-btn-secundario" href="#combos">
              <Sparkles size={18} aria-hidden="true" /> Ver combos
            </a>
          </div>

          <ul className="ht-hero-confianza">
            <li><Clock3 size={17} aria-hidden="true" /> Entrega digital en minutos</li>
            <li><Truck size={17} aria-hidden="true" /> Envío gratis desde $35</li>
            <li><MessageCircle size={17} aria-hidden="true" /> Soporte por WhatsApp</li>
          </ul>
        </div>

        <div className="ht-hero-escena" aria-hidden="true">
          {heroes.map((p, i) => (
            <figure key={p.id} className={`ht-hero-carta ht-carta-${i + 1}`}>
              <img src={imagenDe ? imagenDe(p.imagen) : p.imagen} alt="" loading="eager" />
              <figcaption>
                <span>{p.categoria}</span>
                <strong>{p.nombre}</strong>
              </figcaption>
            </figure>
          ))}
          {heroes.length === 0 && (
            <div className="ht-hero-vacio">
              <Gamepad2 size={96} strokeWidth={1.2} />
            </div>
          )}
          <div className="ht-hero-insignia">
            <Trophy size={20} aria-hidden="true" />
            <span>
              <strong>{productos.length || "+"}</strong> títulos y productos
            </span>
          </div>
        </div>
      </section>

      {/* ===== PLATAFORMAS ===== */}
      <nav className="ht-plataformas" aria-label="Explorar por plataforma">
        {PLATAFORMAS.map((item) => (
          <button
            key={item.etiqueta}
            type="button"
            className="ht-plataforma"
            onClick={() => onNavegarCategoria(item.categoria)}
          >
            {item.etiqueta}
          </button>
        ))}
      </nav>

      {/* ===== DESTACADOS ===== */}
      {destacados.length > 0 && (
        <section className="ht-seccion" aria-labelledby="ht-destacados-titulo">
          <header className="ht-seccion-cabecera">
            <div>
              <span className="ht-etiqueta">
                <Flame size={15} aria-hidden="true" /> Lo más jugado
              </span>
              <h2 id="ht-destacados-titulo">Destacados de la semana</h2>
            </div>
            <button type="button" className="ht-enlace" onClick={onExplorar}>
              Ver todo <ArrowRight size={16} aria-hidden="true" />
            </button>
          </header>

          <div className="ht-carrusel">
            {destacados.map((p) => {
              const sinStock = Number(p.stock) <= 0;
              return (
                <article key={p.id} className="ht-juego">
                  <button
                    type="button"
                    className="ht-juego-imagen"
                    aria-label={`Ver detalles de ${p.nombre}`}
                    onClick={() => onVerProducto(p)}
                  >
                    {p.imagen ? (
                      <img src={imagenDe ? imagenDe(p.imagen) : p.imagen} alt="" loading="lazy" />
                    ) : (
                      <Gamepad2 size={52} strokeWidth={1.3} aria-hidden="true" />
                    )}
                    <span className={`ht-juego-estado ${sinStock ? "agotado" : ""}`}>
                      {sinStock ? "Agotado" : Number(p.stock) <= 5 ? "Últimas unidades" : "En stock"}
                    </span>
                  </button>

                  <div className="ht-juego-cuerpo">
                    <span className="ht-juego-categoria">{p.categoria}</span>
                    <h3>{p.nombre}</h3>
                    <div className="ht-juego-fila">
                      <strong className="ht-precio">${Number(p.precio || 0).toFixed(2)}</strong>
                      <button
                        type="button"
                        className="ht-btn-carrito"
                        disabled={sinStock}
                        onClick={() => onAgregar(p)}
                        aria-label={`Añadir ${p.nombre} al carrito`}
                      >
                        <ShoppingCart size={17} aria-hidden="true" />
                        {sinStock ? "Agotado" : "Añadir"}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* ===== CATEGORÍAS ===== */}
      <section className="ht-seccion" aria-labelledby="ht-categorias-titulo">
        <header className="ht-seccion-cabecera">
          <div>
            <span className="ht-etiqueta">
              <Star size={15} aria-hidden="true" /> Elige tu mundo
            </span>
            <h2 id="ht-categorias-titulo">Categorías</h2>
          </div>
        </header>

        <div className="ht-categorias">
          {categoriasPremium.map((cat) => (
            <button
              key={cat.nombre}
              type="button"
              className={`ht-categoria ${cat.clase}`}
              onClick={() => onNavegarCategoria(cat.nombre)}
            >
              <span className="ht-categoria-icono" aria-hidden="true">
                <cat.Icono size={34} strokeWidth={1.6} />
              </span>
              <span className="ht-categoria-texto">
                <strong>{cat.nombre}</strong>
                <span>{cat.descripcion}</span>
              </span>
              <span className="ht-categoria-pie">
                {conteoCategorias[cat.nombre] || 0} productos
                <ArrowRight size={18} aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* ===== CÓMO FUNCIONA ===== */}
      <section className="ht-pasos" aria-labelledby="ht-pasos-titulo">
        <h2 id="ht-pasos-titulo" className="ht-pasos-titulo">
          Así de fácil se juega
        </h2>
        <ol className="ht-pasos-lista">
          {PASOS.map((paso, i) => (
            <li key={paso.titulo} className="ht-paso">
              <span className="ht-paso-numero">{i + 1}</span>
              <div>
                <strong>{paso.titulo}</strong>
                <p>{paso.texto}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="ht-pasos-garantias">
          <span><ShieldCheck size={17} aria-hidden="true" /> Productos oficiales</span>
          <span><Truck size={17} aria-hidden="true" /> Envío nacional</span>
        </div>
      </section>
    </div>
  );
}
