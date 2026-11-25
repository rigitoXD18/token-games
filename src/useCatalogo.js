import API from "./apiConfig.js";
import { useEffect, useState } from "react";

export default function useCatalogo() {
  const [productos, setProductos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controlador = new AbortController();

    async function cargarProductos() {
      try {
        setCargando(true);
        setError("");

        const respuesta = await fetch(`${API}/api/productos`, {
          signal: controlador.signal
        });

        if (!respuesta.ok) {
          throw new Error("No se pudo consultar el catálogo");
        }

        const datos = await respuesta.json();

        if (!Array.isArray(datos)) {
          throw new Error("Respuesta de catálogo inválida");
        }

        const catalogo = datos.map((p) => ({
          id: String(p.id),
          codigo: p.codigo,
          nombre: p.nombre,
          categoria: p.categoria,
          descripcion: p.descripcion || "",
          precio: Number(p.precio),
          stock: Number(p.stock),
          imagen: p.imagen || null,
          emoji: "📦"
        }));

        setProductos(catalogo);
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error(err);
          setError("No se pudo conectar con el servidor.");
        }
      } finally {
        if (!controlador.signal.aborted) {
          setCargando(false);
        }
      }
    }

    cargarProductos();

    return () => controlador.abort();
  }, []);

  return { productos, cargando, error };
}
