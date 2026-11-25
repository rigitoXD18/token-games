import { urlRuta } from "./rutas.js";

import {
  useCallback,
  useEffect,
  useState
} from "react";

import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  History,
  Wallet,
  Calculator,
  LogOut,
  Store,
  Menu,
  X,
  TicketPercent,
  FileDown,
  Receipt,
  Layers
} from "lucide-react";

import Admin from "./Admin.jsx";
import Login from "./Login.jsx";
import PedidosAdmin from "./PedidosAdmin.jsx";
import MovimientosAdmin from "./MovimientosAdmin.jsx";
import ReportesAdmin from "./ReportesAdmin.jsx";
import CostosHistoricos from "./CostosHistoricos.jsx";
import GraficoVentas from "./GraficoVentas.jsx";
import FinanzasPanel from "./FinanzasPanel.jsx";
import AdminCupones from "./AdminCupones.jsx";
import AdminCombos from "./AdminCombos.jsx";
import AdminCatalogoPDF from "./AdminCatalogoPDF.jsx";
import VentasManuales from "./VentasManuales.jsx";
import AvisosToken from "./tienda/AvisosToken.jsx";
import API from "./apiConfig.js";
import "./Admin.css";
import "./PremiumAdmin.css";
// Refinamiento visual del panel: siempre el último (el panel se carga diferido).
import "./estilos/admin-premium.css";
import "./estilos/contraste-aa.css";
import "./estilos/token-admin.css";

// ============================================
// SECCIONES DEL PANEL
// ============================================

const secciones = [
  {
    id: "dashboard",
    nombre: "Dashboard",
    Icono: LayoutDashboard
  },
  {
    id: "pedidos",
    nombre: "Pedidos",
    Icono: ShoppingBag
  },
  {
    id: "ventas-manuales",
    nombre: "Ventas manuales",
    Icono: Receipt
  },
  {
    id: "inventario",
    nombre: "Inventario",
    Icono: Package
  },
  {
    id: "movimientos",
    nombre: "Movimientos",
    Icono: History
  },
  {
    id: "finanzas",
    nombre: "Finanzas",
    Icono: Wallet
  },
  {
    id: "costos",
    nombre: "Costos históricos",
    Icono: Calculator
  },
  {
    id: "cupones",
    nombre: "Promociones",
    Icono: TicketPercent
  },
  {
    id: "combos",
    nombre: "Gestión de combos",
    Icono: Layers
  },
  {
    id: "catalogo-pdf",
    nombre: "Catálogo PDF",
    Icono: FileDown
  }
];

// ============================================
// COMPONENTE PRINCIPAL
// ============================================

export default function AdminProtegido() {
  const [usuario, setUsuario] = useState(null);

  const [verificando, setVerificando] =
    useState(true);

  const [seccion, setSeccion] =
    useState("dashboard");

  const [menuAbierto, setMenuAbierto] =
    useState(false);

  const [error, setError] = useState("");

  // ==========================================
  // VERIFICAR SESIÓN
  // ==========================================

  const verificarSesion = useCallback(
    async (signal) => {
      try {
        const respuesta = await fetch(
          `${API}/api/admin/sesion`,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            signal
          }
        );

        if (signal?.aborted) return;

        if (respuesta.status === 401) {
          setUsuario(null);
          setSeccion("dashboard");
          setMenuAbierto(false);

          return;
        }

        if (!respuesta.ok) {
          throw new Error(
            "No se pudo verificar la sesión administrativa."
          );
        }

        const datos = await respuesta.json();

        if (signal?.aborted) return;

        if (!datos.usuario) {
          setUsuario(null);
          return;
        }

        setUsuario(datos.usuario);
        setError("");

      } catch (err) {
        if (err.name === "AbortError") {
          return;
        }

        if (!signal?.aborted) {
          setError(err.message);
        }
      } finally {
        if (!signal?.aborted) {
          setVerificando(false);
        }
      }
    },
    []
  );

  // ==========================================
  // VERIFICACIÓN INICIAL
  // ==========================================

  useEffect(() => {
    const controlador = new AbortController();

    verificarSesion(controlador.signal);

    return () => {
      controlador.abort();
    };
  }, [verificarSesion]);

  // ==========================================
  // COMPROBAR SESIÓN AL VOLVER A LA PESTAÑA
  // ==========================================

  useEffect(() => {
    if (!usuario) return;

    function comprobarAlVolver() {
      if (document.visibilityState === "visible") {
        verificarSesion();
      }
    }

    document.addEventListener(
      "visibilitychange",
      comprobarAlVolver
    );

    return () => {
      document.removeEventListener(
        "visibilitychange",
        comprobarAlVolver
      );
    };
  }, [usuario, verificarSesion]);

  // ==========================================
  // NOTIFICACIÓN DE SESIÓN CADUCADA
  // ==========================================

  useEffect(() => {
    function sesionCaducada() {
      setUsuario(null);
      setSeccion("dashboard");
      setMenuAbierto(false);
      setError(
        "Tu sesión ha expirado. Inicia sesión nuevamente para continuar."
      );
    }

    window.addEventListener(
      "token:sesion-expirada",
      sesionCaducada
    );

    return () => {
      window.removeEventListener(
        "token:sesion-expirada",
        sesionCaducada
      );
    };
  }, []);

  // ==========================================
  // CERRAR SESIÓN
  // ==========================================

  async function cerrarSesion() {
    try {
      setError("");

      const respuesta = await fetch(
        `${API}/api/admin/logout`,
        {
          method: "POST",
          credentials: "include"
        }
      );

      if (!respuesta.ok) {
        if (respuesta.status === 401) {
          setUsuario(null);
          setSeccion("dashboard");
          setMenuAbierto(false);
          return;
        }

        const datos = await respuesta
          .json()
          .catch(() => ({}));

        throw new Error(
          datos.mensaje ||
            "No se pudo cerrar la sesión."
        );
      }

      setUsuario(null);
      setSeccion("dashboard");
      setMenuAbierto(false);

    } catch (err) {
      setError(err.message);
    }
  }

  // ==========================================
  // NAVEGACIÓN
  // ==========================================

  function navegar(id) {
    setSeccion(id);
    setMenuAbierto(false);
    setError("");

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  // ==========================================
  // CONTENIDO SEGÚN SECCIÓN
  // ==========================================

  function contenido() {
    switch (seccion) {
      case "dashboard":
        return (
          <>
            <ReportesAdmin />
            <GraficoVentas />
          </>
        );

      case "pedidos":
        return <PedidosAdmin />;

      case "ventas-manuales":
        return <VentasManuales />;

      case "inventario":
        return (
          <Admin
            usuario={usuario}
            onSalir={cerrarSesion}
          />
        );

      case "movimientos":
        return <MovimientosAdmin />;

      case "finanzas":
        return <FinanzasPanel />;

      case "costos":
        return <CostosHistoricos />;

      case "cupones":
        return <AdminCupones />;

      case "combos":
        return <AdminCombos />;

      case "catalogo-pdf":
        return <AdminCatalogoPDF />;

      default:
        return (
          <>
            <ReportesAdmin />
            <GraficoVentas />
          </>
        );
    }
  }

  // ==========================================
  // PANTALLA DE CARGA
  // ==========================================

  if (verificando) {
    return (
      <div className="admin-cargando">
        Verificando sesión administrativa...
      </div>
    );
  }

  // ==========================================
  // MOSTRAR LOGIN SI NO HAY SESIÓN
  // ==========================================

  if (!usuario) {
    return (
      <div>
        {error && (
          <p
            className="admin-aviso"
            role="alert"
            style={{
              maxWidth: "480px",
              margin: "18px auto",
              padding: "12px 16px"
            }}
          >
            {error}
          </p>
        )}

        <Login
          onLogin={(nuevoUsuario) => {
            setUsuario(nuevoUsuario);
            setError("");
            setSeccion("dashboard");
          }}
        />
      </div>
    );
  }

  const titulo =
    secciones.find(
      (item) => item.id === seccion
    )?.nombre || "Dashboard";

  // ==========================================
  // PANEL ADMINISTRATIVO
  // ==========================================

  return (
    <div className="token-admin-layout">

      {/* MENÚ LATERAL */}

      <aside
        className={
          menuAbierto
            ? "token-sidebar abierto"
            : "token-sidebar"
        }
      >
        <div className="token-sidebar-logo">
          <img
            src={urlRuta("/logo-web.webp")}
            alt="TOKEN GAMES"
          />

          <div>
            <strong>TOKEN GAMES</strong>
            <small>Administración</small>
          </div>
        </div>

        {/* OPCIONES */}

        <nav className="token-sidebar-nav">
          {secciones.map(
            ({ id, nombre, Icono }) => (
              <button
                type="button"
                key={id}
                className={
                  seccion === id
                    ? "token-nav-item activo"
                    : "token-nav-item"
                }
                onClick={() => navegar(id)}
              >
                <Icono size={19} />
                <span>{nombre}</span>
              </button>
            )
          )}
        </nav>

        {/* PARTE INFERIOR */}

        <div className="token-sidebar-footer">

          <a
            href="/"
            className="token-nav-item"
          >
            <Store size={19} />
            <span>Ver tienda</span>
          </a>

          <button
            type="button"
            className="token-nav-item"
            onClick={cerrarSesion}
          >
            <LogOut size={19} />
            <span>Cerrar sesión</span>
          </button>

        </div>
      </aside>

      {/* CONTENIDO PRINCIPAL */}

      <div className="token-admin-principal">

        <header className="token-admin-topbar">

          <div className="token-admin-topbar-titulo">

            <button
              type="button"
              className="token-boton-menu"
              aria-label="Abrir o cerrar menú"
              aria-expanded={menuAbierto}
              onClick={() =>
                setMenuAbierto((anterior) => !anterior)
              }
            >
              {menuAbierto ? (
                <X size={24} />
              ) : (
                <Menu size={24} />
              )}
            </button>

            <div>
              <small>TOKEN GAMES</small>
              <h1>{titulo}</h1>
            </div>

          </div>

          <span className="token-admin-usuario">
            {usuario}
          </span>

        </header>

        <main className="token-admin-contenido">

          {error && (
            <p
              className="admin-aviso"
              role="alert"
            >
              {error}
            </p>
          )}

          {contenido()}

        </main>

      </div>

      {/* FONDO DEL MENÚ MÓVIL */}

      {menuAbierto && (
        <button
          type="button"
          className="token-menu-fondo"
          aria-label="Cerrar menú"
          onClick={() => setMenuAbierto(false)}
        />
      )}

      {/* Avisos y confirmaciones de la marca (sustituyen a alert/confirm) */}
      <AvisosToken />

    </div>
  );
}
