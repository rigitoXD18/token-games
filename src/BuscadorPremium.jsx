
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  X,
  ArrowUpRight,
  Package,
  ShoppingBag
} from "lucide-react";
import "./BuscadorPremium.css";
import API from "./apiConfig.js";

function obtenerImagen(imagen) {
  if (
    typeof imagen !== "string" ||
    !/^\/uploads\/productos\/[a-zA-Z0-9-]+\.webp$/.test(imagen)
  ) {
    return null;
  }

  return `${API}${imagen}`;
}

const formatoPrecio = (precio) =>
  new Intl.NumberFormat("es-EC", {
    style: "currency",
    currency: "USD"
  }).format(Number(precio || 0));

export default function BuscadorPremium({
  productos = [],
  busqueda,
  setBusqueda,
  onVerProducto,
  onAgregar,
  onVerCatalogo
}) {
  const [abierto, setAbierto] = useState(false);
  const [indiceActivo, setIndiceActivo] = useState(-1);
  const contenedorRef = useRef(null);

  const resultados = useMemo(() => {
    // Mismo criterio que la cuadrícula del catálogo (App.jsx):
    // nombre, categoría y descripción, sin distinguir tildes.
    const sinTildes = (valor) =>
      valor.normalize("NFD").replace(/[̀-ͯ]/g, "");
    const texto = sinTildes(busqueda.trim().toLocaleLowerCase("es"));

    if (!texto) return [];

    return productos
      .filter((producto) => {
        const contenido = [
          producto.nombre,
          producto.categoria,
          producto.descripcion
        ]
          .filter(Boolean)
          .join(" ")
          .toLocaleLowerCase("es");

        return sinTildes(contenido).includes(texto);
      })
      .slice(0, 6);
  }, [productos, busqueda]);

  useEffect(() => {
    function cerrarFuera(evento) {
      if (
        contenedorRef.current &&
        !contenedorRef.current.contains(evento.target)
      ) {
        setAbierto(false);
      }
    }

    document.addEventListener("pointerdown", cerrarFuera);

    return () =>
      document.removeEventListener(
        "pointerdown",
        cerrarFuera
      );
  }, []);

  function seleccionarProducto(producto) {
    setAbierto(false);
    setIndiceActivo(-1);
    onVerProducto(producto);
  }

  function manejarTeclado(evento) {
    if (evento.key === "Escape") {
      setAbierto(false);
      setIndiceActivo(-1);
    }

    if (!abierto || !resultados.length) return;

    if (evento.key === "ArrowDown") {
      evento.preventDefault();
      setIndiceActivo((actual) =>
        actual >= resultados.length - 1 ? 0 : actual + 1
      );
    }

    if (evento.key === "ArrowUp") {
      evento.preventDefault();
      setIndiceActivo((actual) =>
        actual <= 0 ? resultados.length - 1 : actual - 1
      );
    }

    if (evento.key === "Enter" && indiceActivo >= 0) {
      evento.preventDefault();
      seleccionarProducto(resultados[indiceActivo]);
    }
  }

  return (
    <div className="bp7-buscador" ref={contenedorRef}>
      <div className="bp7-input-wrap">
        <Search size={19} />

        <input
          type="search"
          role="combobox"
          value={busqueda}
          placeholder="¿Qué te gustaría descubrir?"
          aria-label="Buscar productos"
          aria-autocomplete="list"
          aria-expanded={abierto && !!busqueda.trim()}
          aria-controls="bp7-resultados"
          aria-activedescendant={
            indiceActivo >= 0 && abierto
              ? `bp7-resultado-${indiceActivo}`
              : undefined
          }
          onChange={(evento) => {
            setBusqueda(evento.target.value);
            setAbierto(true);
            setIndiceActivo(-1);
          }}
          onFocus={() => setAbierto(true)}
          onKeyDown={manejarTeclado}
        />

        {busqueda && (
          <button
            type="button"
            aria-label="Limpiar búsqueda"
            onClick={() => {
              setBusqueda("");
              setAbierto(false);
              setIndiceActivo(-1);
            }}
          >
            <X size={17} />
          </button>
        )}
      </div>

      {abierto && busqueda.trim() && (
        <div
          className="bp7-resultados"
          id="bp7-resultados"
          role="listbox"
          aria-label="Sugerencias de productos"
        >
          <div className="bp7-encabezado">
            <span>RESULTADOS EN TOKEN GAMES</span>
            <span>{resultados.length} sugerencias</span>
          </div>

          {resultados.length ? (
            resultados.map((producto, indice) => (
              <div
                key={producto.id}
                id={`bp7-resultado-${indice}`}
                role="option"
                aria-selected={indice === indiceActivo}
                className={
                  indice === indiceActivo
                    ? "bp7-resultado activo"
                    : "bp7-resultado"
                }
              >
                <button
                  type="button"
                  className="bp7-producto"
                  onClick={() =>
                    seleccionarProducto(producto)
                  }
                >
                  <div className="bp7-foto">
                    {obtenerImagen(producto.imagen) ? (
                      <img
                        src={obtenerImagen(producto.imagen)}
                        alt=""
                      />
                    ) : (
                      <Package size={25} />
                    )}
                  </div>

                  <span className="bp7-informacion">
                    <small>{producto.categoria}</small>
                    <strong>{producto.nombre}</strong>
                    <b>{formatoPrecio(producto.precio)}</b>
                  </span>

                  <ArrowUpRight size={17} />
                </button>

                <button
                  type="button"
                  className="bp7-agregar"
                  disabled={Number(producto.stock) <= 0}
                  title="Agregar al carrito"
                  aria-label={`Agregar ${producto.nombre} al carrito`}
                  onClick={() => {
                    setAbierto(false);
                    onAgregar(producto);
                  }}
                >
                  <ShoppingBag size={17} />
                </button>
              </div>
            ))
          ) : (
            <div className="bp7-sin-resultados">
              <Search size={24} />
              <p>No encontramos coincidencias.</p>
              <small>Prueba con otra palabra o categoría.</small>
            </div>
          )}

          <button
            type="button"
            className="bp7-ver-todos"
            onClick={() => {
              setAbierto(false);
              onVerCatalogo();
            }}
          >
            VER RESULTADOS EN EL CATÁLOGO
            <ArrowUpRight size={17} />
          </button>
        </div>
      )}
    </div>
  );
}
