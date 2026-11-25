import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";

import App from "./App.jsx";
import { rutaActual } from "./rutas.js";
import "./index.css";

// Sistema visual TOKEN GAMES: se carga al final para refinar los estilos
// existentes sin modificar su estructura (ver src/estilos/).
// admin-premium.css se importa dentro de AdminProtegido.jsx.
import "./estilos/token-tokens.css";
import "./estilos/tienda-premium.css";
import "./estilos/contraste-aa.css";
import "./estilos/token-gamer.css";

// El panel administrativo se descarga solo al entrar en /admin:
// la tienda pública ya no incluye su código (gráficos, Excel, etc.).
// (main.jsx no exporta nada; la regla de recarga en caliente no aplica aquí)
// eslint-disable-next-line react-refresh/only-export-components
const AdminProtegido = lazy(() => import("./AdminProtegido.jsx"));

const esAdmin = rutaActual() === "/admin";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {esAdmin ? (
      <Suspense fallback={<div className="admin-cargando">Cargando panel administrativo…</div>}>
        <AdminProtegido />
      </Suspense>
    ) : (
      <App />
    )}
  </React.StrictMode>
);
