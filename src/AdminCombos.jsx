import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Layers,
  Plus,
  Pencil,
  RefreshCw,
  Save,
  X,
  Search,
  Trash2,
  Archive,
  ArchiveRestore,
  Power,
  PowerOff,
  ImagePlus,
  AlertTriangle,
  CheckCircle2,
  Package
} from "lucide-react";
import API from "./apiConfig.js";
import "./AdminCombos.css";

// ============================================
// CONSTANTES Y AUXILIARES
// ============================================

const ETIQUETAS = [
  { valor: "", texto: "Sin etiqueta (Combo especial)" },
  { valor: "combo_especial", texto: "Combo especial" },
  { valor: "oferta", texto: "Oferta" },
  { valor: "nuevo", texto: "Nuevo" },
  { valor: "mas_vendido", texto: "Más vendido" }
];

const FILTROS = [
  { id: "activo", texto: "Activos" },
  { id: "inactivo", texto: "Inactivos" },
  { id: "archivado", texto: "Archivados" },
  { id: "todos", texto: "Todos" }
];

const ALERTAS = {
  no_rentable: { texto: "No rentable", nivel: "grave" },
  sin_stock: { texto: "Sin stock", nivel: "grave" },
  componente_inactivo: { texto: "Producto inactivo", nivel: "grave" },
  sin_productos: { texto: "Sin productos", nivel: "grave" },
  margen_bajo: { texto: "Margen bajo", nivel: "aviso" },
  stock_bajo: { texto: "Stock bajo", nivel: "aviso" },
  sin_ahorro: { texto: "Sin ahorro para el cliente", nivel: "aviso" }
};

const MARGEN_BAJO = 0.15;
const STOCK_BAJO = 3;

const FORMULARIO_INICIAL = {
  nombre: "",
  descripcion: "",
  etiqueta: "",
  precio: "",
  orden: "0",
  estado: "inactivo",
  productos: []
};

const formatoMoneda = new Intl.NumberFormat("es-EC", {
  style: "currency",
  currency: "USD"
});

function moneda(valor) {
  return formatoMoneda.format(Number(valor) || 0);
}

function porcentaje(valor) {
  return `${(Number(valor) || 0).toFixed(1)}%`;
}

function urlImagen(imagen) {
  if (typeof imagen !== "string") return null;
  if (/^\/uploads\/productos\/[a-zA-Z0-9_-]+\.webp$/i.test(imagen)) {
    return `${API}${imagen}`;
  }
  return null;
}

async function leerRespuesta(respuesta) {
  const tipo = respuesta.headers.get("content-type") || "";
  const datos = tipo.includes("application/json")
    ? await respuesta.json()
    : null;

  if (respuesta.status === 401) {
    window.dispatchEvent(new Event("token:sesion-expirada"));
  }

  if (!respuesta.ok) {
    throw new Error(
      datos?.mensaje || `No se pudo completar la operación (HTTP ${respuesta.status}).`
    );
  }

  return datos;
}

function peticion(ruta, { metodo = "GET", cuerpo } = {}) {
  return fetch(`${API}${ruta}`, {
    method: metodo,
    credentials: "include",
    headers: cuerpo === undefined ? undefined : { "Content-Type": "application/json" },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo)
  }).then(leerRespuesta);
}

// Mismo cálculo que el backend (combosService.calcularMetricasCombo),
// para mostrar el resultado en vivo mientras se edita.
function calcularVistaPrevia(formulario, inventario) {
  let normal = 0;
  let costo = 0;
  let disponibles = formulario.productos.length ? Infinity : 0;
  let inactivo = false;

  for (const item of formulario.productos) {
    const p = inventario.get(String(item.producto_id));
    const cantidad = Number(item.cantidad);

    if (!p || !Number.isInteger(cantidad) || cantidad < 1) continue;

    normal += Math.round(Number(p.precio) * 100) * cantidad;
    costo += Math.round(Number(p.costo) * 100) * cantidad;

    if (!p.activo) {
      inactivo = true;
      disponibles = 0;
    } else {
      disponibles = Math.min(disponibles, Math.floor(Number(p.stock) / cantidad));
    }
  }

  if (!Number.isFinite(disponibles)) disponibles = 0;

  const precio = Math.round((Number(formulario.precio) || 0) * 100);
  const efectivo = normal > 0 && precio > 0 ? Math.min(precio, normal) : precio;
  const ahorro = Math.max(0, normal - efectivo);
  const margen = efectivo - costo;

  const alertas = [];
  if (inactivo) alertas.push("componente_inactivo");
  if (precio > 0 && margen <= 0) alertas.push("no_rentable");
  else if (precio > 0 && margen / efectivo < MARGEN_BAJO) alertas.push("margen_bajo");
  if (formulario.productos.length && disponibles === 0) alertas.push("sin_stock");
  else if (disponibles > 0 && disponibles <= STOCK_BAJO) alertas.push("stock_bajo");
  if (precio > 0 && precio >= normal) alertas.push("sin_ahorro");

  return {
    precioNormal: normal / 100,
    costoTotal: costo / 100,
    precio: precio / 100,
    ahorro: ahorro / 100,
    porcentajeAhorro: normal > 0 ? (ahorro / normal) * 100 : 0,
    margen: margen / 100,
    porcentajeMargen: efectivo > 0 ? (margen / efectivo) * 100 : 0,
    disponibles,
    alertas,
    superaNormal: precio > normal && normal > 0
  };
}

// Validación previa (el backend vuelve a validar todo).
function erroresFormulario(formulario, vista) {
  const errores = [];
  const nombre = formulario.nombre.trim();
  const precio = Number(formulario.precio);
  const orden = Number(formulario.orden);

  if (nombre.length < 3 || nombre.length > 120) {
    errores.push("El nombre debe tener entre 3 y 120 caracteres.");
  }

  if (formulario.descripcion.length > 1000) {
    errores.push("La descripción admite hasta 1000 caracteres.");
  }

  if (
    formulario.precio === "" ||
    !Number.isFinite(precio) ||
    precio <= 0 ||
    !/^\d+(\.\d{1,2})?$/.test(String(formulario.precio).trim())
  ) {
    errores.push("El precio promocional debe ser mayor que cero y tener como máximo 2 decimales.");
  }

  if (!Number.isInteger(orden) || orden < 0 || orden > 9999) {
    errores.push("El orden debe ser un número entero entre 0 y 9999.");
  }

  if (formulario.productos.length < 2 || formulario.productos.length > 10) {
    errores.push("Selecciona entre 2 y 10 productos distintos.");
  }

  const cantidadesInvalidas = formulario.productos.some((p) => {
    const n = Number(p.cantidad);
    return !Number.isInteger(n) || n < 1 || n > 100 || !/^\d+$/.test(String(p.cantidad));
  });

  if (cantidadesInvalidas) {
    errores.push("Las cantidades deben ser números enteros entre 1 y 100.");
  }

  if (vista.superaNormal) {
    errores.push(
      `El precio promocional no puede superar el precio individual total (${moneda(vista.precioNormal)}).`
    );
  }

  return errores;
}

// ============================================
// COMPONENTE PRINCIPAL
// ============================================

export default function AdminCombos() {
  const [combos, setCombos] = useState([]);
  const [productos, setProductos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [advertencias, setAdvertencias] = useState([]);
  const [filtro, setFiltro] = useState("activo");

  const [formularioAbierto, setFormularioAbierto] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [formulario, setFormulario] = useState(FORMULARIO_INICIAL);
  const [busqueda, setBusqueda] = useState("");
  const [imagen, setImagen] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [intentoGuardar, setIntentoGuardar] = useState(false);

  const [ocupadoId, setOcupadoId] = useState(null);
  const [confirmarArchivo, setConfirmarArchivo] = useState(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");

    try {
      const [listaCombos, listaProductos] = await Promise.all([
        peticion("/api/admin/combos?incluirArchivados=1"),
        peticion("/api/admin/productos")
      ]);

      setCombos(Array.isArray(listaCombos) ? listaCombos : []);
      setProductos(Array.isArray(listaProductos) ? listaProductos : []);
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    // Carga inicial de datos desde el servidor.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar();
  }, [cargar]);

  const inventario = useMemo(
    () => new Map(productos.map((p) => [String(p.id), p])),
    [productos]
  );

  const vista = useMemo(
    () => calcularVistaPrevia(formulario, inventario),
    [formulario, inventario]
  );

  const errores = erroresFormulario(formulario, vista);

  const combosFiltrados = combos.filter(
    (c) => filtro === "todos" || c.estado === filtro
  );

  const estadisticas = {
    activos: combos.filter((c) => c.estado === "activo").length,
    conAlertas: combos.filter(
      (c) =>
        c.estado === "activo" &&
        c.alertas.some((a) => ALERTAS[a]?.nivel === "grave")
    ).length,
    disponiblesTienda: combos.filter(
      (c) =>
        c.estado === "activo" &&
        c.disponibles > 0 &&
        !c.alertas.includes("componente_inactivo")
    ).length,
    margenMedio: (() => {
      const activos = combos.filter((c) => c.estado === "activo");
      if (!activos.length) return 0;
      return activos.reduce((s, c) => s + c.porcentaje_margen, 0) / activos.length;
    })()
  };

  const candidatos = useMemo(() => {
    const termino = busqueda.trim().toLowerCase();
    const elegidos = new Set(formulario.productos.map((p) => String(p.producto_id)));

    return productos
      .filter((p) => p.activo && !elegidos.has(String(p.id)))
      .filter(
        (p) =>
          !termino ||
          p.nombre.toLowerCase().includes(termino) ||
          String(p.codigo).toLowerCase().includes(termino) ||
          String(p.categoria).toLowerCase().includes(termino)
      )
      .slice(0, 8);
  }, [busqueda, productos, formulario.productos]);

  // ---------- Formulario ----------

  function actualizar(campo, valor) {
    setFormulario((actual) => ({ ...actual, [campo]: valor }));
  }

  function nuevoCombo() {
    setEditandoId(null);
    setFormulario({ ...FORMULARIO_INICIAL, productos: [] });
    setImagen(null);
    setBusqueda("");
    setIntentoGuardar(false);
    setMensaje("");
    setError("");
    setAdvertencias([]);
    setFormularioAbierto(true);
  }

  function editarCombo(combo) {
    setEditandoId(combo.id);
    setFormulario({
      nombre: combo.nombre,
      descripcion: combo.descripcion || "",
      etiqueta: combo.etiqueta || "",
      precio: Number(combo.precio_promocional).toFixed(2),
      orden: String(combo.orden ?? 0),
      estado: combo.estado,
      productos: combo.componentes.map((c) => ({
        producto_id: String(c.producto_id),
        cantidad: String(c.cantidad)
      }))
    });
    setImagen(null);
    setBusqueda("");
    setIntentoGuardar(false);
    setMensaje("");
    setError("");
    setAdvertencias([]);
    setFormularioAbierto(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cerrarFormulario() {
    setFormularioAbierto(false);
    setEditandoId(null);
    setImagen(null);
  }

  function agregarProducto(producto) {
    setFormulario((actual) => ({
      ...actual,
      productos: [
        ...actual.productos,
        { producto_id: String(producto.id), cantidad: "1" }
      ]
    }));
    setBusqueda("");
  }

  function cambiarCantidad(productoId, valor) {
    setFormulario((actual) => ({
      ...actual,
      productos: actual.productos.map((p) =>
        p.producto_id === productoId ? { ...p, cantidad: valor.replace(/[^\d]/g, "").slice(0, 3) } : p
      )
    }));
  }

  function quitarProducto(productoId) {
    setFormulario((actual) => ({
      ...actual,
      productos: actual.productos.filter((p) => p.producto_id !== productoId)
    }));
  }

  async function subirImagen(comboId) {
    const datos = new FormData();
    datos.append("imagen", imagen);

    const respuesta = await fetch(`${API}/api/admin/combos/${comboId}/imagen`, {
      method: "POST",
      credentials: "include",
      body: datos
    });

    return leerRespuesta(respuesta);
  }

  async function guardar(evento) {
    evento.preventDefault();
    setIntentoGuardar(true);
    setMensaje("");
    setError("");

    if (errores.length) return;

    setGuardando(true);

    const cuerpo = {
      nombre: formulario.nombre.trim(),
      descripcion: formulario.descripcion.trim(),
      etiqueta: formulario.etiqueta || null,
      precio_promocional: Number(Number(formulario.precio).toFixed(2)),
      orden: Number(formulario.orden),
      estado: formulario.estado,
      productos: formulario.productos.map((p) => ({
        producto_id: Number(p.producto_id),
        cantidad: Number(p.cantidad)
      }))
    };

    try {
      const resultado = editandoId
        ? await peticion(`/api/admin/combos/${editandoId}`, { metodo: "PUT", cuerpo })
        : await peticion("/api/admin/combos", { metodo: "POST", cuerpo });

      let textoImagen = "";

      if (imagen) {
        try {
          await subirImagen(resultado.combo.id);
          textoImagen = " Imagen actualizada.";
        } catch (e) {
          textoImagen = ` El combo se guardó, pero la imagen no: ${e.message}`;
        }
      }

      setMensaje(`${resultado.mensaje}${textoImagen}`);
      setAdvertencias(resultado.advertencias || []);
      cerrarFormulario();
      await cargar();
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  }

  async function cambiarEstado(combo, estado) {
    setOcupadoId(combo.id);
    setMensaje("");
    setError("");
    setAdvertencias([]);

    try {
      const resultado = await peticion(`/api/admin/combos/${combo.id}/estado`, {
        metodo: "PATCH",
        cuerpo: { estado }
      });

      setMensaje(`${resultado.mensaje} (${combo.nombre})`);
      setAdvertencias(resultado.advertencias || []);
      setConfirmarArchivo(null);
      await cargar();
    } catch (e) {
      setError(e.message);
    } finally {
      setOcupadoId(null);
    }
  }

  // ============================================
  // INTERFAZ
  // ============================================

  return (
    <section className="acb-panel">
      <header className="acb-encabezado">
        <div>
          <span className="acb-etiqueta">TOKEN GAMES · PROMOCIONES</span>
          <h2>
            Gestión de combos<span>.</span>
          </h2>
          <p>
            Arma combos con productos del inventario. El stock se calcula con
            las existencias reales de cada producto; los combos no tienen stock propio.
          </p>
        </div>

        <div className="acb-encabezado-acciones">
          <button type="button" className="acb-secundario" onClick={cargar} disabled={cargando}>
            <RefreshCw size={16} />
            Actualizar
          </button>
          <button type="button" className="acb-principal" onClick={nuevoCombo}>
            <Plus size={16} />
            Nuevo combo
          </button>
        </div>
      </header>

      <div className="acb-estadisticas">
        <div>
          <Layers size={20} />
          <small>COMBOS ACTIVOS</small>
          <strong>{estadisticas.activos}</strong>
        </div>
        <div>
          <CheckCircle2 size={20} />
          <small>VISIBLES EN TIENDA</small>
          <strong>{estadisticas.disponiblesTienda}</strong>
        </div>
        <div className={estadisticas.conAlertas ? "acb-stat-alerta" : ""}>
          <AlertTriangle size={20} />
          <small>ACTIVOS CON ALERTAS</small>
          <strong>{estadisticas.conAlertas}</strong>
        </div>
        <div>
          <Package size={20} />
          <small>MARGEN MEDIO (ACTIVOS)</small>
          <strong>{porcentaje(estadisticas.margenMedio)}</strong>
        </div>
      </div>

      {error && (
        <div className="acb-alerta error" role="alert">
          <AlertTriangle size={18} />
          {error}
        </div>
      )}

      {mensaje && (
        <div className="acb-alerta exito" role="status">
          <CheckCircle2 size={18} />
          <span>
            {mensaje}
            {advertencias.length > 0 && (
              <>
                {" "}Revisa:{" "}
                {advertencias.map((a) => ALERTAS[a]?.texto || a).join(", ")}.
              </>
            )}
          </span>
        </div>
      )}

      {/* ---------- FORMULARIO ---------- */}
      {formularioAbierto && (
        <form className="acb-formulario" onSubmit={guardar} noValidate>
          <div className="acb-form-titulo">
            <h3>{editandoId ? "Editar combo" : "Nuevo combo"}</h3>
            <button type="button" className="acb-icono" onClick={cerrarFormulario} aria-label="Cerrar formulario">
              <X size={18} />
            </button>
          </div>

          <div className="acb-form-columnas">
            <div className="acb-form-datos">
              <label>
                Nombre del combo
                <input
                  type="text"
                  maxLength={120}
                  value={formulario.nombre}
                  onChange={(e) => actualizar("nombre", e.target.value)}
                  placeholder="Ej. Noche de spa para dos"
                  required
                />
              </label>

              <label>
                Descripción
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={formulario.descripcion}
                  onChange={(e) => actualizar("descripcion", e.target.value)}
                  placeholder="Qué hace especial a este combo"
                />
              </label>

              <div className="acb-fila">
                <label>
                  Precio promocional (USD)
                  <input
                    type="text"
                    inputMode="decimal"
                    value={formulario.precio}
                    onChange={(e) => actualizar("precio", e.target.value.replace(",", ".").replace(/[^\d.]/g, ""))}
                    placeholder="0.00"
                    required
                  />
                </label>

                <label>
                  Etiqueta
                  <select value={formulario.etiqueta} onChange={(e) => actualizar("etiqueta", e.target.value)}>
                    {ETIQUETAS.map((et) => (
                      <option key={et.valor} value={et.valor}>{et.texto}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="acb-fila">
                <label>
                  Orden en la tienda
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formulario.orden}
                    onChange={(e) => actualizar("orden", e.target.value.replace(/[^\d]/g, "").slice(0, 4))}
                  />
                </label>

                <label>
                  Estado
                  <select value={formulario.estado} onChange={(e) => actualizar("estado", e.target.value)}>
                    <option value="activo">Activo (visible si hay stock)</option>
                    <option value="inactivo">Inactivo</option>
                    {editandoId && <option value="archivado">Archivado</option>}
                  </select>
                </label>
              </div>

              <label className="acb-archivo">
                <ImagePlus size={18} />
                <span>{imagen ? imagen.name : "Imagen del combo (JPG, PNG o WebP, máx. 5 MB)"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setImagen(e.target.files?.[0] || null)}
                />
              </label>
              <small className="acb-ayuda">
                Sin imagen propia, la tienda muestra un collage con las fotos de los productos.
              </small>
            </div>

            <div className="acb-form-productos">
              <div className="acb-subtitulo">Productos del combo</div>

              <div className="acb-buscador">
                <Search size={16} />
                <input
                  type="search"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar en el inventario por nombre, código o categoría"
                  aria-label="Buscar productos del inventario"
                />
              </div>

              {busqueda.trim() && (
                <ul className="acb-candidatos">
                  {candidatos.length === 0 && <li className="acb-vacio">Sin coincidencias activas.</li>}
                  {candidatos.map((p) => (
                    <li key={p.id}>
                      <button type="button" onClick={() => agregarProducto(p)} disabled={formulario.productos.length >= 10}>
                        <span>
                          <strong>{p.nombre}</strong>
                          <small>{p.codigo} · {p.categoria}</small>
                        </span>
                        <span className="acb-candidato-datos">
                          {moneda(p.precio)} · stock {p.stock}
                        </span>
                        <Plus size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {formulario.productos.length === 0 ? (
                <p className="acb-vacio">Agrega al menos 2 productos.</p>
              ) : (
                <ul className="acb-seleccion">
                  {formulario.productos.map((item) => {
                    const p = inventario.get(item.producto_id);

                    return (
                      <li key={item.producto_id} className={!p?.activo ? "acb-inactivo" : ""}>
                        <span className="acb-seleccion-nombre">
                          <strong>{p?.nombre || `Producto #${item.producto_id}`}</strong>
                          <small>
                            {moneda(p?.precio)} · costo {moneda(p?.costo)} · stock {p?.stock ?? 0}
                            {!p?.activo && " · INACTIVO"}
                          </small>
                        </span>
                        <label className="acb-cantidad">
                          <span className="acb-oculto">Cantidad de {p?.nombre}</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={item.cantidad}
                            onChange={(e) => cambiarCantidad(item.producto_id, e.target.value)}
                          />
                        </label>
                        <button
                          type="button"
                          className="acb-icono"
                          onClick={() => quitarProducto(item.producto_id)}
                          aria-label={`Quitar ${p?.nombre || "producto"}`}
                        >
                          <Trash2 size={16} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Cálculo en vivo */}
              <dl className="acb-calculo">
                <div><dt>Precio individual total</dt><dd>{moneda(vista.precioNormal)}</dd></div>
                <div><dt>Costo total</dt><dd>{moneda(vista.costoTotal)}</dd></div>
                <div><dt>Precio promocional</dt><dd>{moneda(vista.precio)}</dd></div>
                <div><dt>Descuento al cliente</dt><dd>{moneda(vista.ahorro)} · {porcentaje(vista.porcentajeAhorro)}</dd></div>
                <div className={vista.margen <= 0 ? "acb-negativo" : ""}>
                  <dt>Margen estimado</dt>
                  <dd>{moneda(vista.margen)} · {porcentaje(vista.porcentajeMargen)}</dd>
                </div>
                <div><dt>Combos posibles con el stock actual</dt><dd>{vista.disponibles}</dd></div>
              </dl>

              {vista.alertas.length > 0 && (
                <div className="acb-insignias">
                  {vista.alertas.map((a) => (
                    <span key={a} className={`acb-insignia ${ALERTAS[a]?.nivel}`}>
                      <AlertTriangle size={13} />
                      {ALERTAS[a]?.texto || a}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {intentoGuardar && errores.length > 0 && (
            <ul className="acb-errores" role="alert">
              {errores.map((e) => <li key={e}>{e}</li>)}
            </ul>
          )}

          <div className="acb-form-acciones">
            <button type="button" className="acb-secundario" onClick={cerrarFormulario} disabled={guardando}>
              Cancelar
            </button>
            <button type="submit" className="acb-principal" disabled={guardando}>
              <Save size={16} />
              {guardando ? "Guardando..." : editandoId ? "Guardar cambios" : "Crear combo"}
            </button>
          </div>
        </form>
      )}

      {/* ---------- LISTADO ---------- */}
      <div className="acb-filtros" role="tablist" aria-label="Filtrar combos por estado">
        {FILTROS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filtro === f.id}
            className={filtro === f.id ? "activo" : ""}
            onClick={() => setFiltro(f.id)}
          >
            {f.texto}
            <span>{f.id === "todos" ? combos.length : combos.filter((c) => c.estado === f.id).length}</span>
          </button>
        ))}
      </div>

      {cargando && <p className="acb-vacio">Cargando combos...</p>}

      {!cargando && combosFiltrados.length === 0 && (
        <p className="acb-vacio">No hay combos en esta vista.</p>
      )}

      <div className="acb-lista">
        {combosFiltrados.map((combo) => {
          const foto =
            urlImagen(combo.imagen) ||
            urlImagen(combo.componentes.find((c) => urlImagen(c.imagen))?.imagen);
          const ocupado = ocupadoId === combo.id;

          return (
            <article key={combo.id} className={`acb-combo estado-${combo.estado}`}>
              <div className="acb-combo-foto">
                {foto ? <img src={foto} alt="" loading="lazy" /> : <Layers size={28} />}
              </div>

              <div className="acb-combo-info">
                <div className="acb-combo-cabecera">
                  <h3>{combo.nombre}</h3>
                  <span className={`acb-estado ${combo.estado}`}>{combo.estado}</span>
                </div>

                <p className="acb-combo-componentes">
                  {combo.componentes.map((c) => `${c.cantidad}× ${c.nombre}`).join(" · ")}
                </p>

                <dl className="acb-combo-metricas">
                  <div><dt>Individual</dt><dd>{moneda(combo.precio_normal)}</dd></div>
                  <div><dt>Combo</dt><dd>{moneda(combo.precio_promocional)}</dd></div>
                  <div><dt>Costo</dt><dd>{moneda(combo.costo_total)}</dd></div>
                  <div><dt>Descuento</dt><dd>{moneda(combo.ahorro)} ({porcentaje(combo.porcentaje_ahorro)})</dd></div>
                  <div className={combo.margen <= 0 ? "acb-negativo" : ""}>
                    <dt>Margen</dt><dd>{moneda(combo.margen)} ({porcentaje(combo.porcentaje_margen)})</dd>
                  </div>
                  <div><dt>Disponibles</dt><dd>{combo.disponibles}</dd></div>
                </dl>

                {combo.alertas.length > 0 && (
                  <div className="acb-insignias">
                    {combo.alertas.map((a) => (
                      <span key={a} className={`acb-insignia ${ALERTAS[a]?.nivel}`}>
                        <AlertTriangle size={13} />
                        {ALERTAS[a]?.texto || a}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="acb-combo-acciones">
                {combo.estado !== "archivado" && (
                  <button type="button" className="acb-secundario" onClick={() => editarCombo(combo)} disabled={ocupado}>
                    <Pencil size={15} /> Editar
                  </button>
                )}

                {combo.estado === "activo" && (
                  <button type="button" className="acb-secundario" onClick={() => cambiarEstado(combo, "inactivo")} disabled={ocupado}>
                    <PowerOff size={15} /> Desactivar
                  </button>
                )}

                {combo.estado === "inactivo" && (
                  <button type="button" className="acb-principal" onClick={() => cambiarEstado(combo, "activo")} disabled={ocupado}>
                    <Power size={15} /> Activar
                  </button>
                )}

                {combo.estado === "archivado" ? (
                  <button type="button" className="acb-secundario" onClick={() => cambiarEstado(combo, "inactivo")} disabled={ocupado}>
                    <ArchiveRestore size={15} /> Restaurar
                  </button>
                ) : confirmarArchivo === combo.id ? (
                  <span className="acb-confirmar">
                    ¿Archivar?
                    <button type="button" className="acb-peligro" onClick={() => cambiarEstado(combo, "archivado")} disabled={ocupado}>
                      Sí, archivar
                    </button>
                    <button type="button" className="acb-secundario" onClick={() => setConfirmarArchivo(null)}>
                      No
                    </button>
                  </span>
                ) : (
                  <button type="button" className="acb-secundario" onClick={() => setConfirmarArchivo(combo.id)} disabled={ocupado}>
                    <Archive size={15} /> Archivar
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
