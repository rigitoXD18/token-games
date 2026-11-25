import API from "./apiConfig.js";
import { useEffect, useState } from "react";
import {
  Package, Plus, Pencil, Trash2, Search, ArrowLeft,
  LogOut, ImagePlus, Image as ImageIcon, FileDown
} from "lucide-react";
import "./Admin.css";
import { confirmar } from "./tienda/avisos.js";





const MAX_IMAGEN = 5 * 1024 * 1024;
const TIPOS_IMAGEN = ["image/jpeg", "image/png", "image/webp"];

const vacio = {
  codigo: "",
  nombre: "",
  categoria: "Videojuegos",
  precio: "",
  costo: "",
  stock: "",
  descripcion: "",
  activo: true
};

function urlImagen(ruta) {
  // Las imágenes deben ser rutas generadas por nuestro backend.
  return typeof ruta === "string" &&
    /^\/uploads\/productos\/[a-zA-Z0-9_-]+\.webp$/.test(ruta)
    ? `${API}${ruta}`
    : null;
}

export default function Admin({ usuario, onSalir }) {
  const [productos, setProductos] = useState([]);
  const [formulario, setFormulario] = useState({ ...vacio });
  const [editando, setEditando] = useState(null);
  // Stock que tenía el producto al abrir el formulario (control de concurrencia).
  const [stockOriginal, setStockOriginal] = useState(null);
  const [mostrar, setMostrar] = useState(false);
  const [buscar, setBuscar] = useState("");
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [cargando, setCargando] = useState(true);
  const [generandoReporte, setGenerandoReporte] = useState(false);
  const [errorReporte, setErrorReporte] = useState("");
  const [guardandoProducto, setGuardandoProducto] = useState(false);
  const [imagenArchivo, setImagenArchivo] = useState(null);
  const [vistaPrevia, setVistaPrevia] = useState("");
  const [imagenActual, setImagenActual] = useState(null);
  const [versionSelector, setVersionSelector] = useState(0);

  useEffect(() => {
    if (!imagenArchivo) {
      setVistaPrevia("");
      return;
    }
    const url = URL.createObjectURL(imagenArchivo);
    setVistaPrevia(url);
    return () => URL.revokeObjectURL(url);
  }, [imagenArchivo]);

  async function peticion(ruta, opciones = {}) {
    const respuesta = await fetch(`${API}${ruta}`, {
      ...opciones,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(opciones.headers || {})
      }
    });
    const datos = await respuesta.json().catch(() => null);
    if (respuesta.status === 401) {
      throw new Error("La sesión ha expirado. Vuelve a iniciar sesión.");
    }
    if (!respuesta.ok) {
      const fallo = new Error(datos?.mensaje || `Error del servidor (${respuesta.status})`);
      fallo.estado = respuesta.status;
      fallo.datos = datos;
      throw fallo;
    }
    return datos;
  }

  async function descargarReporte() {
    setGenerandoReporte(true);
    setErrorReporte("");
    try {
      const respuesta = await fetch(`${API}/api/admin/inventario/pdf`, {
        credentials: "include"
      });
      if (!respuesta.ok) {
        const datos = await respuesta.json().catch(() => null);
        throw new Error(respuesta.status === 401
          ? "La sesión ha expirado. Vuelve a iniciar sesión."
          : datos?.mensaje || "No se pudo descargar el reporte.");
      }
      if (!respuesta.headers.get("content-type")?.includes("application/pdf")) {
        throw new Error("El servidor no devolvió un archivo PDF.");
      }

      const url = URL.createObjectURL(await respuesta.blob());
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = respuesta.headers.get("content-disposition")
        ?.match(/filename="([^"]+)"/)?.[1] || "TOKEN_INVENTARIO.pdf";
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setErrorReporte(error.message);
    } finally {
      setGenerandoReporte(false);
    }
  }

  async function cargar() {
    try {
      setCargando(true);
      const datos = await peticion("/api/admin/productos");
      if (!Array.isArray(datos)) throw new Error("Inventario inválido");
      setProductos(datos);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  function limpiarImagen() {
    setImagenArchivo(null);
    setVistaPrevia("");
    setImagenActual(null);
    setVersionSelector((n) => n + 1);
  }

  function nuevo() {
    setError("");
    setAviso("");
    setFormulario({ ...vacio });
    setEditando(null);
    limpiarImagen();
    setMostrar(true);
  }

  function editar(producto) {
    setError("");
    setAviso("");
    setFormulario({
      codigo: producto.codigo || "",
      nombre: producto.nombre || "",
      categoria: producto.categoria || "Videojuegos",
      precio: String(producto.precio ?? ""),
      costo: String(producto.costo ?? ""),
      stock: String(producto.stock ?? ""),
      descripcion: producto.descripcion || "",
      activo: Boolean(producto.activo)
    });
    setEditando(producto.id);
    setStockOriginal(Number(producto.stock));
    limpiarImagen();
    setImagenActual(producto.imagen || null);
    setMostrar(true);
  }

  function cancelar() {
    if (guardandoProducto) return;
    setMostrar(false);
    limpiarImagen();
    setError("");
  }

  function cambiar(e) {
    setFormulario((actual) => ({
      ...actual,
      [e.target.name]: e.target.value
    }));
  }

  function seleccionarImagen(e) {
    const archivo = e.target.files?.[0] || null;
    if (!archivo) {
      setImagenArchivo(null);
      return;
    }
    if (!TIPOS_IMAGEN.includes(archivo.type)) {
      setError("Solo se admiten imágenes JPG, PNG o WebP.");
      e.target.value = "";
      setImagenArchivo(null);
      return;
    }
    if (archivo.size > MAX_IMAGEN) {
      setError("La fotografía no puede superar los 5 MB.");
      e.target.value = "";
      setImagenArchivo(null);
      return;
    }
    setError("");
    setImagenArchivo(archivo);
  }

  async function guardar(e) {
    e.preventDefault();
    if (guardandoProducto) return;

    const datos = {
      ...formulario,
      precio: Number(formulario.precio),
      costo: Number(formulario.costo),
      stock: Number(formulario.stock)
    };

    if (
      formulario.precio === "" || formulario.costo === "" ||
      formulario.stock === "" ||
      !Number.isFinite(datos.precio) || datos.precio <= 0 ||
      !Number.isFinite(datos.costo) || datos.costo < 0 ||
      !Number.isInteger(datos.stock) || datos.stock < 0
    ) {
      setError("Verifica el precio, costo y stock.");
      return;
    }

    setGuardandoProducto(true);
    setError("");
    setAviso("");

    let guardadoEnBD = false;
    let productoId = editando;

    try {
      const resultado = await peticion(
        editando === null
          ? "/api/admin/productos"
          : `/api/admin/productos/${editando}`,
        {
          method: editando === null ? "POST" : "PUT",
          body: JSON.stringify(
            editando === null ? datos : { ...datos, stock_original: stockOriginal }
          )
        }
      );
      guardadoEnBD = true;
      // Si luego falla la foto y se reintenta, el stock de referencia es el guardado.
      setStockOriginal(datos.stock);
      if (editando === null) {
        productoId = resultado.id;
        setEditando(productoId);
      }

      if (imagenArchivo) {
        const formData = new FormData();
        formData.append("imagen", imagenArchivo);

        // No incluir Content-Type: el navegador genera multipart/form-data.
        const respuesta = await fetch(
          `${API}/api/admin/productos/${productoId}/imagen`,
          {
            method: "POST",
            credentials: "include",
            body: formData
          }
        );
        const datosImagen = await respuesta.json().catch(() => null);
        if (!respuesta.ok) {
          throw new Error(
            datosImagen?.mensaje || `Error al subir la fotografía (${respuesta.status})`
          );
        }
      }

      setMostrar(false);
      setEditando(null);
      setFormulario({ ...vacio });
      limpiarImagen();
      setAviso("Producto guardado correctamente. La tienda mostrará los cambios al actualizar.");
      await cargar();
    } catch (err) {
      if (err.datos?.codigo === "STOCK_CAMBIO") {
        // Hubo ventas o reservas mientras se editaba: se muestra el stock
        // real para que el administrador decida y vuelva a guardar.
        const real = Number(err.datos.stock_actual);
        setStockOriginal(real);
        setFormulario((actual) => ({ ...actual, stock: String(real) }));
        setError(`${err.message} El campo «Stock» ya muestra el valor real.`);
        await cargar();
        return;
      }
      setError(
        guardadoEnBD
          ? `Los datos del producto se guardaron, pero ocurrió un error con la fotografía: ${err.message}. Puedes intentar guardar nuevamente este producto.`
          : err.message
      );
      if (guardadoEnBD) {
        // No cerramos el formulario ni creamos de nuevo el producto.
        await cargar();
      }
    } finally {
      setGuardandoProducto(false);
    }
  }

  async function eliminar(p) {
    const seguro = await confirmar({
      titulo: `¿Desactivar ${p.nombre}?`,
      texto: "Dejará de mostrarse en la tienda. Su historial y sus ventas se conservan.",
      aceptar: "Desactivar",
      peligro: true
    });
    if (!seguro) return;
    try {
      setError("");
      setAviso("");
      await peticion(`/api/admin/productos/${p.id}`, { method: "DELETE" });
      await cargar();
      setAviso("Producto desactivado.");
    } catch (err) {
      setError(err.message);
    }
  }

  const filtrados = productos.filter((p) =>
    `${p.codigo} ${p.nombre} ${p.categoria}`
      .toLowerCase()
      .includes(buscar.toLowerCase())
  );
  const activos = productos.filter((p) => p.activo);
  const unidades = activos.reduce((s, p) => s + Number(p.stock), 0);
  const costoInventario = activos.reduce(
    (s, p) => s + Number(p.costo) * Number(p.stock), 0
  );
  const imagenMostrada = vistaPrevia || urlImagen(imagenActual);

  return (
    <div className="admin">
      <header className="admin-header">
        <div>
          <span>TOKEN GAMES</span>
          <h1>Panel administrativo</h1>
          <p>Bienvenido, {usuario}</p>
        </div>
        <div className="admin-acciones-header">
          <a className="admin-regresar" href="/">
            <ArrowLeft size={18} /> Ver tienda
          </a>
          <button className="admin-primario" type="button" onClick={onSalir}>
            <LogOut size={18} /> Cerrar sesión
          </button>
        </div>
      </header>

      <main className="admin-contenido">
        {error && <p className="admin-aviso" role="alert">{error}</p>}
        {aviso && <p role="status" style={{ color: "#65e8a4" }}>{aviso}</p>}

        <section className="admin-resumen">
          <div className="admin-indicador">
            <Package />
            <strong>{activos.length}</strong>
            <span>Productos activos</span>
          </div>
          <div className="admin-indicador">
            <Package />
            <strong>{unidades}</strong>
            <span>Unidades disponibles</span>
          </div>
          <div className="admin-indicador">
            <Package />
            <strong>${costoInventario.toFixed(2)}</strong>
            <span>Valor al costo</span>
          </div>
          <div className="admin-indicador">
            <Package />
            <strong>{activos.filter((p) => Number(p.stock) <= 5).length}</strong>
            <span>Productos con stock bajo</span>
          </div>
        </section>

        <section className="admin-seccion" aria-labelledby="reporte-inventario">
          <div className="admin-titulo">
            <h2 id="reporte-inventario">Reporte de inventario disponible</h2>
            <button className="admin-primario" type="button" onClick={descargarReporte} disabled={generandoReporte}>
              <FileDown size={18} aria-hidden="true" />
              {generandoReporte ? "Generando PDF…" : "Descargar PDF"}
            </button>
          </div>
          <p>Incluye todos los productos activos con stock, sus fotos, precios, costos y totales.</p>
          <div role="status">{generandoReporte && "Preparando el reporte de inventario…"}</div>
          {errorReporte && <p className="admin-aviso" role="alert">{errorReporte}</p>}
        </section>

        <section className="admin-seccion">
          <div className="admin-titulo">
            <h2>Inventario</h2>
            <button className="admin-primario" type="button" onClick={nuevo}>
              <Plus size={18} /> Nuevo producto
            </button>
          </div>

          <div className="admin-busqueda">
            <Search size={18} />
            <input
              placeholder="Buscar productos..."
              value={buscar}
              onChange={(e) => setBuscar(e.target.value)}
            />
          </div>

          <div className="admin-tabla-contenedor">
            {cargando ? <p>Cargando inventario...</p> : (
              <table className="admin-tabla">
                <thead>
                  <tr>
                    <th>Foto</th>
                    <th>Código</th>
                    <th>Producto</th>
                    <th>Precio</th>
                    <th>Costo</th>
                    <th>Stock</th>
                    <th>Estado</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filtrados.map((p) => (
                    <tr key={p.id}>
                      <td>
                        {urlImagen(p.imagen) ? (
                          <img
                            src={urlImagen(p.imagen)}
                            alt={`Foto de ${p.nombre}`}
                            style={{ width: 58, height: 58, objectFit: "contain", borderRadius: 8, background: "#0a0c18" }}
                            loading="lazy"
                          />
                        ) : <ImageIcon size={25} color="#976ef7" />}
                      </td>
                      <td>{p.codigo}</td>
                      <td>{p.nombre}</td>
                      <td>${Number(p.precio).toFixed(2)}</td>
                      <td>${Number(p.costo).toFixed(2)}</td>
                      <td>{p.stock}</td>
                      <td>{p.activo ? "Activo" : "Inactivo"}</td>
                      <td>
                        <button type="button" onClick={() => editar(p)} aria-label={`Editar ${p.nombre}`}>
                          <Pencil size={18} />
                        </button>
                        {p.activo && (
                          <button type="button" onClick={() => eliminar(p)} aria-label={`Desactivar ${p.nombre}`}>
                            <Trash2 size={18} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {!cargando && filtrados.length === 0 && (
              <p className="admin-vacio">No hay productos que coincidan con la búsqueda.</p>
            )}
          </div>
        </section>

        {mostrar && (
          <section className="admin-seccion admin-formulario">
            <div className="admin-titulo">
              <h2>{editando === null ? "Nuevo producto" : "Editar producto"}</h2>
              <button type="button" onClick={cancelar} disabled={guardandoProducto}>
                Cancelar
              </button>
            </div>

            <form onSubmit={guardar}>
              <div className="admin-campos">
                {[
                  ["codigo", "Código"],
                  ["nombre", "Nombre"],
                  ["precio", "Precio de venta"],
                  ["costo", "Costo de compra"],
                  ["stock", "Stock"]
                ].map(([campo, titulo]) => (
                  <label key={campo}>
                    {titulo}
                    <input
                      name={campo}
                      type={["precio", "costo", "stock"].includes(campo) ? "number" : "text"}
                      step={campo === "stock" ? "1" : ["precio", "costo"].includes(campo) ? "0.01" : undefined}
                      min={campo === "precio" ? "0.01" : ["costo", "stock"].includes(campo) ? "0" : undefined}
                      value={formulario[campo]}
                      onChange={cambiar}
                      required
                    />
                  </label>
                ))}
                <label>
                  Categoría
                  <select name="categoria" value={formulario.categoria} onChange={cambiar}>
                    {Array.from(new Set([
                      "Videojuegos", "Consolas", "Streaming", "Gift Cards", "Accesorios",
                      formulario.categoria
                    ])).map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
                <label>
                  Estado
                  <select
                    value={String(formulario.activo)}
                    onChange={(e) => setFormulario((p) => ({ ...p, activo: e.target.value === "true" }))}
                  >
                    <option value="true">Activo</option>
                    <option value="false">Inactivo</option>
                  </select>
                </label>
              </div>

              <label className="admin-descripcion">
                Descripción
                <textarea
                  name="descripcion"
                  value={formulario.descripcion}
                  onChange={cambiar}
                  rows={4}
                />
              </label>

              <div className="admin-campo-imagen">
                <h3><ImagePlus size={20} style={{ verticalAlign: "middle", marginRight: 8 }} /> Fotografía del producto</h3>
                <label htmlFor="imagen-producto">Selecciona JPG, PNG o WebP (máximo 5 MB)</label>
                <input
                  key={versionSelector}
                  id="imagen-producto"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={seleccionarImagen}
                  disabled={guardandoProducto}
                />
                {imagenMostrada ? (
                  <div className="admin-imagen-preview">
                    <img src={imagenMostrada} alt="Vista previa de la fotografía" />
                  </div>
                ) : (
                  <p>Sin fotografía seleccionada. Puedes agregarla ahora o editar el producto después.</p>
                )}
                {imagenArchivo && <p>Imagen seleccionada: {imagenArchivo.name}</p>}
              </div>

              <button type="submit" className="admin-primario" disabled={guardandoProducto}>
                {guardandoProducto ? "Guardando producto..." : "Guardar producto"}
              </button>
            </form>
          </section>
        )}
      </main>
    </div>
  );
}
