import { useEffect, useState } from "react";
import API from "./apiConfig.js";

// Combos TOKEN GAMES: catálogo público.
// Si la API falla, la tienda sigue funcionando y la sección se oculta.
export default function useCombos() {
  const [combos, setCombos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controlador = new AbortController();

    async function cargar() {
      try {
        const respuesta = await fetch(`${API}/api/combos`, {
          signal: controlador.signal,
          headers: { Accept: "application/json" }
        });

        if (!respuesta.ok) {
          throw new Error(`HTTP ${respuesta.status}`);
        }

        const datos = await respuesta.json();

        if (!controlador.signal.aborted) {
          setCombos(Array.isArray(datos) ? datos : []);
        }
      } catch (fallo) {
        if (controlador.signal.aborted) return;
        console.error("Error consultando combos TOKEN GAMES:", fallo);
        setError(true);
      } finally {
        if (!controlador.signal.aborted) setCargando(false);
      }
    }

    cargar();
    return () => controlador.abort();
  }, []);

  return { combos, cargando, error };
}
