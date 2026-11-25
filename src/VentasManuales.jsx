

import {

  useCallback,

  useEffect,

  useMemo,

  useState

} from "react";

import {

  ShoppingBag,

  Search,

  Plus,

  Minus,

  Trash2,

  RefreshCw,

  CheckCircle2,

  AlertCircle,

  Receipt,

  PackageCheck,

  Wallet,

  CreditCard,

  Banknote,

  Hash,

  Layers

} from "lucide-react";

import "./VentasManuales.css";
import API from "./apiConfig.js";
import { confirmar } from "./tienda/avisos.js";

const CANALES = [

  { valor: "presencial", nombre: "Venta presencial" },

  { valor: "whatsapp", nombre: "WhatsApp" },

  { valor: "telefono", nombre: "Llamada telefónica" },

  { valor: "redes_sociales", nombre: "Redes sociales" }

];

const METODOS = [

  { valor: "efectivo", nombre: "Efectivo" },

  { valor: "transferencia", nombre: "Transferencia bancaria" },

  { valor: "tarjeta", nombre: "Tarjeta" },

  { valor: "otro", nombre: "Otro método" }

];

function dinero(valor) {

  return new Intl.NumberFormat("es-EC", {

    style: "currency",

    currency: "USD"

  }).format(Number(valor) || 0);

}

function fotoProducto(imagen) {

  if (

    typeof imagen !== "string" ||

    !/^\/uploads\/productos\/[a-zA-Z0-9-]+\.webp$/.test(imagen)

  ) {

    return null;

  }

  return `${API}${imagen}`;

}

async function jsonSeguro(respuesta) {

  return respuesta.json().catch(() => ({}));

}

function nuevaSolicitudId() {

  return crypto.randomUUID();

}

export default function VentasManuales() {

  // ==========================================

  // CATÁLOGO Y SELECCIÓN

  // ==========================================

  const [productos, setProductos] = useState([]);

  const [seleccionados, setSeleccionados] = useState([]);

  // Combos TOKEN GAMES (el backend recalcula precio y stock)
  const [combosDisponibles, setCombosDisponibles] = useState([]);

  const [combosSeleccionados, setCombosSeleccionados] = useState([]);

  const [busqueda, setBusqueda] = useState("");

  const [categoria, setCategoria] = useState("Todas");

  // ==========================================

  // CLIENTE Y CANAL DE VENTA

  // ==========================================

  const [canal, setCanal] = useState("presencial");

  const [nombre, setNombre] = useState("");

  const [telefono, setTelefono] = useState("");

  const [observaciones, setObservaciones] = useState("");

  // ==========================================

  // TOKEN GAMES V19 - CONTROL DE COBRO

  // ==========================================

  const [metodoPago, setMetodoPago] = useState("efectivo");

  const [pagado, setPagado] = useState(false);

  const [referenciaPago, setReferenciaPago] = useState("");

  const [solicitudId, setSolicitudId] = useState(

    nuevaSolicitudId

  );

  // ==========================================

  // ESTADOS GENERALES

  // ==========================================

  const [cargando, setCargando] = useState(true);

  const [guardando, setGuardando] = useState(false);

  const [error, setError] = useState("");

  const [aviso, setAviso] = useState("");

  const [resultado, setResultado] = useState(null);

  // ==========================================

  // CARGAR PRODUCTOS

  // ==========================================

  const cargar = useCallback(async (signal) => {

    setCargando(true);

    try {

      const respuesta = await fetch(

        `${API}/api/productos`,

        {

          cache: "no-store",

          signal

        }

      );

const datos = await jsonSeguro(respuesta);

// Sesión administrativa vencida

if (respuesta.status === 401) {

  window.dispatchEvent(

    new Event("token:sesion-expirada")

  );

  return;

}

// Otros errores del servidor

if (!respuesta.ok) {

  throw new Error(

    datos.mensaje ||

      `No se pudo registrar la venta (${respuesta.status}).`

  );

}

      if (!Array.isArray(datos)) {

        throw new Error(

          "El catálogo devolvió una respuesta inválida."

        );

      }

      if (!signal?.aborted) {

        setProductos(datos);

      }

      return true;

    } catch (err) {

      if (err.name === "AbortError") {

        return false;

      }

      if (!signal?.aborted) {

        setError(err.message);

      }

      return false;

    } finally {

      if (!signal?.aborted) {

        setCargando(false);

      }

    }

  }, []);

  useEffect(() => {

    const controlador = new AbortController();

    cargar(controlador.signal);

    return () => controlador.abort();

  }, [cargar]);

  // ==========================================
  // CARGAR COMBOS ACTIVOS
  // Un fallo aquí no impide vender productos sueltos.
  // ==========================================

  const cargarCombos = useCallback(async (signal) => {
    try {
      const respuesta = await fetch(
        `${API}/api/admin/combos`,
        { credentials: "include", cache: "no-store", signal }
      );

      if (respuesta.status === 401) {
        window.dispatchEvent(new Event("token:sesion-expirada"));
        return;
      }

      const datos = await jsonSeguro(respuesta);

      if (!respuesta.ok || !Array.isArray(datos)) return;

      if (!signal?.aborted) {
        setCombosDisponibles(
          datos.filter(
            (c) =>
              c.estado === "activo" &&
              c.disponibles > 0 &&
              !c.alertas.includes("componente_inactivo")
          )
        );
      }
    } catch (err) {
      if (err.name !== "AbortError") {
        console.error("No se pudieron cargar los combos:", err);
      }
    }
  }, []);

  useEffect(() => {
    const controlador = new AbortController();
    // Carga inicial desde el servidor (mismo patrón que cargar()).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargarCombos(controlador.signal);
    return () => controlador.abort();
  }, [cargarCombos]);

  // ==========================================

  // FILTROS DEL CATÁLOGO

  // ==========================================

  const categorias = useMemo(() => {

    return [

      "Todas",

      ...new Set(

        productos

          .map((p) => p.categoria)

          .filter(Boolean)

      )

    ];

  }, [productos]);

  const filtrados = useMemo(() => {

    const texto = busqueda.trim().toLowerCase();

    return productos.filter((p) => {

      const coincideCategoria =

        categoria === "Todas" ||

        p.categoria === categoria;

      const coincideBusqueda =

        String(p.nombre || "")

          .toLowerCase()

          .includes(texto) ||

        String(p.codigo || "")

          .toLowerCase()

          .includes(texto);

      return coincideCategoria && coincideBusqueda;

    });

  }, [productos, busqueda, categoria]);

  // ==========================================

  // AGREGAR PRODUCTOS

  // ==========================================

  function agregar(producto) {

    if (guardando) return;

    setResultado(null);

    setError("");

    setAviso("");

    const stock = Math.max(

      0,

      Math.floor(Number(producto.stock) || 0)

    );

    if (stock < 1) {

      setError("Este producto no tiene existencias.");

      return;

    }

    setSeleccionados((actual) => {

      const existente = actual.find(

        (item) =>

          String(item.id) === String(producto.id)

      );

      if (existente) {

        return actual.map((item) =>

          String(item.id) === String(producto.id)

            ? {

                ...item,

                cantidad: Math.min(

                  item.cantidad + 1,

                  stock

                )

              }

            : item

        );

      }

      return [

        ...actual,

        {

          id: producto.id,

          cantidad: 1

        }

      ];

    });

  }

  // ==========================================

  // CAMBIAR CANTIDADES

  // ==========================================

  function cambiarCantidad(id, diferencia) {

    if (guardando) return;

    setSeleccionados((actual) =>

      actual

        .map((item) => {

          if (String(item.id) !== String(id)) {

            return item;

          }

          const producto = productos.find(

            (p) => String(p.id) === String(id)

          );

          const stock = Math.max(

            0,

            Math.floor(Number(producto?.stock) || 0)

          );

          return {

            ...item,

            cantidad: Math.max(

              0,

              Math.min(

                item.cantidad + diferencia,

                stock

              )

            )

          };

        })

        .filter((item) => item.cantidad > 0)

    );

    setResultado(null);

  }

  function quitar(id) {

    if (guardando) return;

    setSeleccionados((actual) =>

      actual.filter(

        (item) => String(item.id) !== String(id)

      )

    );

    setResultado(null);

  }

  // ==========================================

  // DETALLE DE LA VENTA

  // ==========================================

  const detalle = useMemo(() => {

    return seleccionados

      .map((item) => {

        const producto = productos.find(

          (p) => String(p.id) === String(item.id)

        );

        if (!producto) return null;

        const stock = Math.max(

          0,

          Math.floor(Number(producto.stock) || 0)

        );

        const cantidad = Math.min(

          item.cantidad,

          stock

        );

        if (cantidad < 1) return null;

        return {

          ...producto,

          cantidad,

          subtotal:

            Number(producto.precio) * cantidad

        };

      })

      .filter(Boolean);

  }, [productos, seleccionados]);

  // Combos en la venta, limitados a su disponibilidad.
  const detalleCombos = useMemo(() => {
    return combosSeleccionados
      .map((item) => {
        const combo = combosDisponibles.find(
          (c) => String(c.id) === String(item.id)
        );

        if (!combo) return null;

        const cantidad = Math.min(item.cantidad, combo.disponibles);

        if (cantidad < 1) return null;

        return {
          ...combo,
          cantidad,
          subtotal: Number(combo.precio_efectivo) * cantidad
        };
      })
      .filter(Boolean);
  }, [combosDisponibles, combosSeleccionados]);

  // Unidades por producto (sueltos + componentes de combos)
  // comparadas con el stock real. El backend repite esta validación.
  const stockConjuntoInsuficiente = useMemo(() => {
    if (!detalleCombos.length) return false;

    const demanda = new Map();
    const stock = new Map();
    const sumar = (id, n) =>
      demanda.set(String(id), (demanda.get(String(id)) || 0) + n);

    detalle.forEach((p) => {
      sumar(p.id, p.cantidad);
      stock.set(String(p.id), Number(p.stock));
    });

    detalleCombos.forEach((combo) =>
      combo.componentes.forEach((c) => {
        sumar(c.producto_id, c.cantidad * combo.cantidad);
        stock.set(String(c.producto_id), Number(c.stock));
      })
    );

    return [...demanda].some(([id, n]) => n > (stock.get(id) ?? 0));
  }, [detalle, detalleCombos]);

  function agregarCombo(combo) {
    setCombosSeleccionados((anterior) => {
      const existente = anterior.find(
        (c) => String(c.id) === String(combo.id)
      );

      if (existente) {
        return anterior.map((c) =>
          String(c.id) === String(combo.id)
            ? { ...c, cantidad: Math.min(c.cantidad + 1, combo.disponibles, 20) }
            : c
        );
      }

      return [...anterior, { id: combo.id, cantidad: 1 }];
    });
    setError("");
    setResultado(null);
  }

  function cambiarCantidadCombo(id, diferencia) {
    setCombosSeleccionados((anterior) =>
      anterior
        .map((c) => {
          if (String(c.id) !== String(id)) return c;
          const combo = combosDisponibles.find(
            (x) => String(x.id) === String(id)
          );
          const tope = Math.min(combo?.disponibles || 0, 20);
          return { ...c, cantidad: Math.max(0, Math.min(c.cantidad + diferencia, tope)) };
        })
        .filter((c) => c.cantidad > 0)
    );
  }

  const totalCombos = detalleCombos.reduce(
    (suma, combo) => suma + combo.subtotal,
    0
  );

  const total = detalle.reduce(

    (suma, item) => suma + item.subtotal,

    0

  ) + totalCombos;

  const unidades = detalle.reduce(

    (suma, item) => suma + item.cantidad,

    0

  );

  const hayStockInsuficiente =

    detalle.length !== seleccionados.length ||

    seleccionados.some((item) => {

      const p = productos.find(

        (producto) =>

          String(producto.id) === String(item.id)

      );

      return (

        !p ||

        item.cantidad > Number(p.stock)

      );

    });

  // ==========================================

  // REGISTRAR VENTA MANUAL

  // ==========================================

  async function registrarVenta(evento) {

    evento.preventDefault();

    if (guardando || cargando) return;

    setError("");

    setAviso("");

    if (!detalle.length && !detalleCombos.length) {

      setError("Agrega al menos un producto o un combo.");

      return;

    }

    if (stockConjuntoInsuficiente) {
      setError(
        "No hay stock suficiente para los productos sueltos y los combos seleccionados juntos."
      );
      return;
    }

    if (hayStockInsuficiente) {

      setError(

        "El stock de algunos productos ha cambiado. Actualiza el inventario antes de continuar."

      );

      return;

    }

    if (

      metodoPago === "transferencia" &&

      pagado &&

      !referenciaPago.trim()

    ) {

      setError(

        "Ingresa la referencia de la transferencia verificada."

      );

      return;

    }

    if (

      telefono.trim() &&

      !/^\+?[0-9\s-]{7,25}$/.test(telefono.trim())

    ) {

      setError("Ingresa un teléfono válido.");

      return;

    }

    const mensajeConfirmacion =

      `TOKEN GAMES\n\n` +

      `Canal: ${

        CANALES.find((c) => c.valor === canal)?.nombre

      }\n` +

      `Productos: ${unidades} unidades\n` +
      (detalleCombos.length
        ? `Combos: ${detalleCombos
            .map((c) => `${c.cantidad} × ${c.nombre}`)
            .join(", ")}\n`
        : "") +

      `Total: ${dinero(total)}\n` +

      `Método: ${

        METODOS.find(

          (m) => m.valor === metodoPago

        )?.nombre

      }\n` +

      `Pago: ${

        pagado

          ? "COBRO CONFIRMADO"

          : "PENDIENTE"

      }\n\n` +

      "¿Confirmas el registro de esta venta?\n" +

      "El inventario se descontará automáticamente.";

    const seguro = await confirmar({
      titulo: "¿Registrar esta venta?",
      texto: mensajeConfirmacion,
      aceptar: "Registrar venta"
    });

    if (!seguro) {

      return;

    }

    setGuardando(true);

    setResultado(null);

    let ventaGuardada = null;

    try {

      const respuesta = await fetch(

        `${API}/api/admin/ventas-manuales`,

        {

          method: "POST",

          credentials: "include",

          headers: {

            "Content-Type": "application/json"

          },

          body: JSON.stringify({

            solicitud_id: solicitudId,

            canal,

            nombre: nombre.trim(),

            telefono: telefono.trim(),

            observaciones: observaciones.trim(),

            metodo_pago: metodoPago,

            pagado,

            referencia_pago:

              metodoPago === "transferencia"

                ? referenciaPago.trim()

                : "",

            productos: detalle.map((item) => ({

              id: item.id,

              cantidad: item.cantidad

            })),

            ...(detalleCombos.length > 0 && {
              combos: detalleCombos.map((combo) => ({
                id: combo.id,
                cantidad: combo.cantidad
              }))
            })

          })

        }

      );

      const datos = await jsonSeguro(respuesta);

      if (!respuesta.ok) {

        throw new Error(

          datos.mensaje ||

            `No se pudo registrar la venta (${respuesta.status}).`

        );

      }

      if (!datos.venta?.codigo) {

        throw new Error(

          "El servidor no devolvió el código de la venta. Revisa Pedidos antes de volver a intentar."

        );

      }

      ventaGuardada = datos.venta;

      // La venta quedó registrada en el backend.

      setResultado(ventaGuardada);

      // Preparar una nueva operación.

      setSeleccionados([]);

      setCombosSeleccionados([]);

      setNombre("");

      setTelefono("");

      setObservaciones("");

      setBusqueda("");

      setCanal("presencial");

      setMetodoPago("efectivo");

      setPagado(false);

      setReferenciaPago("");

      // Nuevo identificador solamente tras éxito.

      setSolicitudId(nuevaSolicitudId());

    } catch (err) {

      setError(

        err.message ||

          "No se pudo registrar la venta."

      );

    } finally {

      setGuardando(false);

    }

    // Si la venta se guardó, actualizar stock.

    // Un fallo al recargar no significa que la

    // venta haya fallado.

    if (ventaGuardada) {

      const actualizada = await cargar();

      await cargarCombos();

      if (!actualizada) {

        setAviso(

          "La venta se registró, pero no se pudo actualizar el catálogo. Pulsa «Actualizar stock»."

        );

      }

    }

  }

  // ==========================================

  // INTERFAZ

  // ==========================================

  return (

    <section className="vm18-panel">

      {/* CABECERA */}

      <header className="vm18-header">

        <div>

          <span className="vm18-kicker">

            TOKEN GAMES / ADMINISTRACIÓN V19

          </span>

          <h2>

            Registrar venta<span>.</span>

          </h2>

          <p>

            Registra ventas presenciales, por

            WhatsApp o redes sociales y controla

            los cobros e inventario desde un solo lugar.

          </p>

        </div>

        <button

          type="button"

          className="vm18-secundario"

          onClick={() => {

            setError("");

            setAviso("");

            cargar();

            cargarCombos();

          }}

          disabled={cargando || guardando}

        >

          <RefreshCw

            size={17}

            className={cargando ? "vm19-girando" : ""}

          />

          Actualizar stock

        </button>

      </header>

      {/* ALERTAS */}

      {error && (

        <div

          className="vm18-alerta error"

          role="alert"

        >

          <AlertCircle size={20} />

          <span>{error}</span>

        </div>

      )}

      {aviso && (

        <div

          className="vm18-alerta aviso"

          role="status"

        >

          <AlertCircle size={20} />

          <span>{aviso}</span>

        </div>

      )}

      {resultado && (

        <div

          className="vm18-alerta exito"

          role="status"

        >

          <CheckCircle2 size={25} />

          <div className="vm19-resultado">

            <strong>

              Venta registrada correctamente

            </strong>

            <p>

              Código: <b>{resultado.codigo}</b>

            </p>

            <p>

              Total:{" "}

              <b>{dinero(resultado.total)}</b>

            </p>

            <p>

              Estado del pedido:{" "}

              <b>{resultado.estado}</b>

            </p>

            <p>

              Estado del pago:{" "}

              <b

                className={

                  resultado.estado_pago === "pagado"

                    ? "vm19-texto-pagado"

                    : "vm19-texto-pendiente"

                }

              >

                {resultado.estado_pago === "pagado"

                  ? "PAGADO"

                  : "PENDIENTE"}

              </b>

            </p>

            <p>

              Método de pago:{" "}

              <b>

                {METODOS.find(

                  (m) =>

                    m.valor ===

                    resultado.metodo_pago_manual

                )?.nombre || "No especificado"}

              </b>

            </p>

          </div>

        </div>

      )}

      <div className="vm18-columnas">

        {/* =====================================

            CATÁLOGO DE PRODUCTOS

        ===================================== */}

        <div className="vm18-catalogo">

          <div className="vm18-seccion-titulo">

            <PackageCheck size={22} />

            <h3>Seleccionar productos</h3>

          </div>

          {combosDisponibles.length > 0 && (
            <div className="vm-combos">
              <div className="vm-combos-titulo">
                <Layers size={16} />
                Combos TOKEN GAMES
              </div>
              <div className="vm-combos-lista">
                {combosDisponibles.map((combo) => {
                  const enVenta =
                    combosSeleccionados.find(
                      (c) => String(c.id) === String(combo.id)
                    )?.cantidad || 0;

                  return (
                    <button
                      key={combo.id}
                      type="button"
                      className="vm-combo"
                      onClick={() => agregarCombo(combo)}
                      disabled={guardando || enVenta >= Math.min(combo.disponibles, 20)}
                      title={combo.componentes
                        .map((c) => `${c.cantidad}× ${c.nombre}`)
                        .join(" · ")}
                    >
                      <span className="vm-combo-nombre">{combo.nombre}</span>
                      <span className="vm-combo-datos">
                        {dinero(combo.precio_efectivo)}
                        {combo.ahorro > 0 && <del>{dinero(combo.precio_normal)}</del>}
                      </span>
                      <small>
                        {combo.disponibles} disp.
                        {enVenta > 0 && ` · ${enVenta} en la venta`}
                      </small>
                      <Plus size={15} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="vm18-filtros">

            <label>

              Buscar producto

              <div className="vm18-busqueda">

                <Search size={18} />

                <input

                  type="search"

                  value={busqueda}

                  placeholder="Nombre o código..."

                  onChange={(e) =>

                    setBusqueda(e.target.value)

                  }

                  disabled={guardando}

                />

              </div>

            </label>

            <label>

              Categoría

              <select

                value={categoria}

                onChange={(e) =>

                  setCategoria(e.target.value)

                }

                disabled={guardando}

              >

                {categorias.map((c) => (

                  <option key={c} value={c}>

                    {c}

                  </option>

                ))}

              </select>

            </label>

          </div>

          {cargando ? (

            <p className="vm18-vacio">

              Cargando inventario...

            </p>

          ) : filtrados.length === 0 ? (

            <p className="vm18-vacio">

              No hay productos disponibles

              para esta búsqueda.

            </p>

          ) : (

            <div className="vm18-productos">

              {filtrados.map((p) => {

                const foto = fotoProducto(p.imagen);

                const disponible =

                  Math.max(

                    0,

                    Math.floor(Number(p.stock) || 0)

                  );

                const enCarrito =

                  seleccionados.find(

                    (item) =>

                      String(item.id) === String(p.id)

                  )?.cantidad || 0;

                return (

                  <article

                    className="vm18-producto"

                    key={p.id}

                  >

                    <div className="vm18-foto">

                      {foto ? (

                        <img

                          src={foto}

                          alt={p.nombre}

                          loading="lazy"

                        />

                      ) : (

                        <ShoppingBag size={25} />

                      )}

                    </div>

                    <div className="vm18-producto-info">

                      <small>

                        {p.categoria || "Producto"}

                      </small>

                      <strong>{p.nombre}</strong>

                      <span>

                        {dinero(p.precio)}

                      </span>

                      <span

                        className={

                          disponible <= 5

                            ? "vm19-stock-bajo"

                            : "vm19-stock"

                        }

                      >

                        Stock: {disponible}

                        {enCarrito > 0 &&

                          ` · Seleccionados: ${enCarrito}`}

                      </span>

                    </div>

                    <button

                      type="button"

                      className="vm18-agregar"

                      onClick={() => agregar(p)}

                      disabled={

                        guardando ||

                        disponible <= 0 ||

                        enCarrito >= disponible

                      }

                      aria-label={`Agregar ${p.nombre}`}

                      title="Agregar a la venta"

                    >

                      <Plus size={19} />

                    </button>

                  </article>

                );

              })}

            </div>

          )}

        </div>

        {/* =====================================

            FORMULARIO DE VENTA

        ===================================== */}

        <form

          className="vm18-venta"

          onSubmit={registrarVenta}

        >

          <div className="vm18-seccion-titulo">

            <Receipt size={22} />

            <h3>Detalle de la venta</h3>

          </div>

          {detalle.length === 0 && detalleCombos.length === 0 ? (

            <p className="vm18-vacio">

              Selecciona productos para comenzar.

            </p>

          ) : (

            <div className="vm18-detalles">

              {detalle.map((p) => (

                <div

                  key={p.id}

                  className="vm18-item"

                >

                  <div className="vm18-item-info">

                    <strong>{p.nombre}</strong>

                    <small>

                      {dinero(p.precio)} c/u

                    </small>

                  </div>

                  <div className="vm18-cantidad">

                    <button

                      type="button"

                      onClick={() =>

                        cambiarCantidad(p.id, -1)

                      }

                      disabled={guardando}

                      aria-label="Reducir cantidad"

                    >

                      <Minus size={15} />

                    </button>

                    <span>{p.cantidad}</span>

                    <button

                      type="button"

                      onClick={() =>

                        cambiarCantidad(p.id, 1)

                      }

                      disabled={

                        guardando ||

                        p.cantidad >= Number(p.stock)

                      }

                      aria-label="Aumentar cantidad"

                    >

                      <Plus size={15} />

                    </button>

                  </div>

                  <strong className="vm18-item-subtotal">

                    {dinero(p.subtotal)}

                  </strong>

                  <button

                    type="button"

                    className="vm18-quitar"

                    onClick={() => quitar(p.id)}

                    disabled={guardando}

                    aria-label={`Quitar ${p.nombre}`}

                  >

                    <Trash2 size={16} />

                  </button>

                </div>

              ))}

              {detalleCombos.map((combo) => (
                <div key={`combo-${combo.id}`} className="vm18-item vm-item-combo">
                  <div className="vm18-item-info">
                    <strong>
                      <span className="vm-insignia-combo">Combo</span>
                      {combo.nombre}
                    </strong>
                    <small>
                      {dinero(combo.precio_efectivo)} c/u ·{" "}
                      {combo.componentes
                        .map((c) => `${c.cantidad}× ${c.nombre}`)
                        .join(", ")}
                    </small>
                  </div>

                  <div className="vm18-cantidad">
                    <button
                      type="button"
                      onClick={() => cambiarCantidadCombo(combo.id, -1)}
                      disabled={guardando}
                      aria-label={`Reducir cantidad del combo ${combo.nombre}`}
                    >
                      <Minus size={15} />
                    </button>
                    <span>{combo.cantidad}</span>
                    <button
                      type="button"
                      onClick={() => cambiarCantidadCombo(combo.id, 1)}
                      disabled={guardando || combo.cantidad >= Math.min(combo.disponibles, 20)}
                      aria-label={`Aumentar cantidad del combo ${combo.nombre}`}
                    >
                      <Plus size={15} />
                    </button>
                  </div>

                  <strong className="vm18-item-subtotal">
                    {dinero(combo.subtotal)}
                  </strong>

                  <button
                    type="button"
                    className="vm18-quitar"
                    onClick={() => cambiarCantidadCombo(combo.id, -combo.cantidad)}
                    disabled={guardando}
                    aria-label={`Quitar combo ${combo.nombre}`}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}

            </div>

          )}

          {stockConjuntoInsuficiente && (
            <p className="vm-aviso-stock" role="alert">
              Los productos sueltos y los combos superan el stock disponible de algún producto.
            </p>
          )}

          <div className="vm18-total">

            <span>

              {unidades}{" "}

              {unidades === 1 ? "unidad" : "unidades"}

            </span>

            <strong>{dinero(total)}</strong>

          </div>

          {/* DATOS GENERALES */}

          <div className="vm18-campos">

            <div className="vm19-bloque-titulo">

              <ShoppingBag size={18} />

              <h4>Información de la venta</h4>

            </div>

            <label>

              Canal de venta

              <select

                value={canal}

                onChange={(e) =>

                  setCanal(e.target.value)

                }

                disabled={guardando}

              >

                {CANALES.map((c) => (

                  <option

                    key={c.valor}

                    value={c.valor}

                  >

                    {c.nombre}

                  </option>

                ))}

              </select>

            </label>

            <label>

              Nombre del cliente (opcional)

              <input

                type="text"

                maxLength={150}

                value={nombre}

                onChange={(e) =>

                  setNombre(e.target.value)

                }

                placeholder="Cliente presencial"

                disabled={guardando}

              />

            </label>

            <label>

              Teléfono (opcional)

              <input

                type="tel"

                maxLength={25}

                value={telefono}

                onChange={(e) =>

                  setTelefono(e.target.value)

                }

                placeholder="099..."

                disabled={guardando}

              />

            </label>

            <label>

              Observaciones (opcional)

              <textarea

                rows={3}

                maxLength={1000}

                value={observaciones}

                onChange={(e) =>

                  setObservaciones(e.target.value)

                }

                placeholder="Ej.: Retiro en persona, venta en feria..."

                disabled={guardando}

              />

            </label>

          </div>

          {/* =====================================

              TOKEN GAMES V19 - COBROS

          ===================================== */}

          <div className="vm19-pago">

            <div className="vm19-bloque-titulo">

              <Wallet size={20} />

              <h4>Información del cobro</h4>

            </div>

            <label>

              Método de pago

              <div className="vm19-campo-icono">

                {metodoPago === "efectivo" ? (

                  <Banknote size={19} />

                ) : (

                  <CreditCard size={19} />

                )}

                <select

                  value={metodoPago}

                  onChange={(e) => {

                    setMetodoPago(e.target.value);

                    setReferenciaPago("");

                  }}

                  disabled={guardando}

                >

                  {METODOS.map((m) => (

                    <option

                      key={m.valor}

                      value={m.valor}

                    >

                      {m.nombre}

                    </option>

                  ))}

                </select>

              </div>

            </label>

            <label className="vm19-pago-check">

              <input

                type="checkbox"

                checked={pagado}

                onChange={(e) =>

                  setPagado(e.target.checked)

                }

                disabled={guardando}

              />

              <span>

                <strong>

                  Confirmar dinero recibido

                </strong>

                <small>

                  Marca esta opción únicamente

                  cuando el dinero ya haya sido

                  recibido y verificado.

                </small>

              </span>

            </label>

            {metodoPago === "transferencia" && (

              <label>

                Referencia de transferencia

                {pagado && " *"}

                <div className="vm19-campo-icono">

                  <Hash size={18} />

                  <input

                    type="text"

                    maxLength={120}

                    value={referenciaPago}

                    onChange={(e) =>

                      setReferenciaPago(e.target.value)

                    }

                    required={pagado}

                    placeholder="Número de referencia"

                    disabled={guardando}

                  />

                </div>

              </label>

            )}

            <div className="vm19-estado">

              <span>Estado inicial del pago</span>

              <strong

                className={

                  pagado ? "pagado" : "pendiente"

                }

              >

                {pagado ? (

                  <>

                    <CheckCircle2 size={15} />

                    PAGADO

                  </>

                ) : (

                  <>

                    <AlertCircle size={15} />

                    PENDIENTE

                  </>

                )}

              </strong>

            </div>

            <p className="vm19-pago-explicacion">

              {pagado

                ? "Esta venta quedará registrada como cobrada."

                : "Esta venta quedará pendiente de cobro. Podrás gestionar el pago después desde Pedidos."}

            </p>

          </div>

          {/* BOTÓN GUARDAR */}

          <button

            type="submit"

            className="vm18-guardar"

            disabled={

              guardando ||

              cargando ||

              (detalle.length === 0 && detalleCombos.length === 0) ||

              hayStockInsuficiente ||

              stockConjuntoInsuficiente

            }

          >

            {guardando ? (

              <>

                <RefreshCw

                  size={19}

                  className="vm19-girando"

                />

                REGISTRANDO VENTA...

              </>

            ) : (

              <>

                <CheckCircle2 size={20} />

                {pagado

                  ? "REGISTRAR VENTA COBRADA"

                  : "REGISTRAR VENTA PENDIENTE"}

              </>

            )}

          </button>

          <p className="vm18-nota">

            El sistema registrará la venta

            como pedido confirmado, guardará

            el estado inicial del cobro y descontará

            el inventario en una sola transacción.

          </p>

        </form>

      </div>

    </section>

  );

}
