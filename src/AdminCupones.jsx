import API from "./apiConfig.js";
import { useCallback, useEffect, useState } from "react";

import {
  TicketPercent,
  Plus,
  Pencil,
  RefreshCw,
  Save,
  X,
  CheckCircle2,
  AlertCircle,
  TrendingUp
} from "lucide-react";

import "./AdminCupones.css";


const inicial = {
  codigo: "",
  descripcion: "",
  tipo: "porcentaje",
  valor: "10",
  compra_minima: "0",
  descuento_maximo: "",
  fecha_inicio: "",
  fecha_fin: "",
  limite_usos: "",
  activo: true
};

const moneda = (valor) =>
  new Intl.NumberFormat("es-EC", {
    style: "currency",
    currency: "USD"
  }).format(Number(valor || 0));

function fechaFormulario(fecha) {
  if (!fecha) return "";

  const d = new Date(fecha);

  if (Number.isNaN(d.getTime())) return "";

  const local = new Date(
    d.getTime() - d.getTimezoneOffset() * 60000
  );

  return local.toISOString().slice(0, 16);
}

function fechaAPI(fecha) {
  if (!fecha) return null;

  const d = new Date(fecha);

  if (Number.isNaN(d.getTime())) {
    throw new Error("Revisa las fechas del cupón.");
  }

  return d.toISOString();
}

function prepararFormulario(cupon) {
  return {
    codigo: cupon.codigo || "",
    descripcion: cupon.descripcion || "",
    tipo: cupon.tipo || "porcentaje",
    valor: String(cupon.valor ?? ""),
    compra_minima: String(cupon.compra_minima ?? 0),
    descuento_maximo:
      cupon.descuento_maximo == null
        ? ""
        : String(cupon.descuento_maximo),
    fecha_inicio: fechaFormulario(cupon.fecha_inicio),
    fecha_fin: fechaFormulario(cupon.fecha_fin),
    limite_usos:
      cupon.limite_usos == null
        ? ""
        : String(cupon.limite_usos),
    activo: Boolean(cupon.activo)
  };
}

export default function AdminCupones() {
  const [cupones, setCupones] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [ocupadoId, setOcupadoId] = useState(null);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [formularioAbierto, setFormularioAbierto] =
    useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [formulario, setFormulario] = useState(inicial);

  const cargarCupones = useCallback(async () => {
    setCargando(true);
    setError("");

    try {
      const respuesta = await fetch(
        `${API}/api/admin/cupones`,
        { credentials: "include" }
      );

      const datos = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(
          datos.mensaje || "No se pudieron cargar los cupones."
        );
      }

      setCupones(datos);
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    cargarCupones();
  }, [cargarCupones]);

  function actualizar(campo, valor) {
    setFormulario((actual) => ({
      ...actual,
      [campo]: valor
    }));
  }

  function nuevoCupon() {
    setEditandoId(null);
    setFormulario({ ...inicial });
    setMensaje("");
    setError("");
    setFormularioAbierto(true);
  }

  function editarCupon(cupon) {
    setEditandoId(cupon.id);
    setFormulario(prepararFormulario(cupon));
    setMensaje("");
    setError("");
    setFormularioAbierto(true);
  }

  function cerrarFormulario() {
    if (guardando) return;
    setFormularioAbierto(false);
    setEditandoId(null);
  }

  async function guardar(evento) {
    evento.preventDefault();

    if (guardando) return;

    setGuardando(true);
    setError("");
    setMensaje("");

    try {
      const datos = {
        ...formulario,
        codigo: formulario.codigo.trim().toUpperCase(),
        valor: Number(formulario.valor),
        compra_minima: Number(formulario.compra_minima),
        descuento_maximo:
          formulario.descuento_maximo === ""
            ? null
            : Number(formulario.descuento_maximo),
        limite_usos:
          formulario.limite_usos === ""
            ? null
            : Number(formulario.limite_usos),
        fecha_inicio: fechaAPI(formulario.fecha_inicio),
        fecha_fin: fechaAPI(formulario.fecha_fin)
      };

      const url = editandoId
        ? `${API}/api/admin/cupones/${editandoId}`
        : `${API}/api/admin/cupones`;

      const respuesta = await fetch(url, {
        method: editandoId ? "PUT" : "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(datos)
      });

      const resultado = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(
          resultado.mensaje || "No se pudo guardar el cupón."
        );
      }

      setFormularioAbierto(false);
      setEditandoId(null);
      setMensaje(resultado.mensaje);

      await cargarCupones();
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  }

  async function cambiarEstado(cupon) {
    if (ocupadoId !== null) return;

    setOcupadoId(cupon.id);
    setError("");
    setMensaje("");

    try {
      const respuesta = await fetch(
        `${API}/api/admin/cupones/${cupon.id}/estado`,
        {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            activo: !cupon.activo
          })
        }
      );

      const resultado = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(
          resultado.mensaje || "No se pudo actualizar."
        );
      }

      setMensaje(resultado.mensaje);
      await cargarCupones();
    } catch (e) {
      setError(e.message);
    } finally {
      setOcupadoId(null);
    }
  }

  const activos = cupones.filter(
    (c) => c.activo
  ).length;

  const usados = cupones.reduce(
    (suma, c) => suma + Number(c.usos_actuales || 0),
    0
  );

  const descuentosOtorgados = cupones.reduce(
    (suma, c) => suma + Number(c.ahorro_otorgado || 0),
    0
  );

  return (
    <section className="ac11-panel">
      <div className="ac11-encabezado">
        <div>
          <span className="ac11-etiqueta">
            TOKEN GAMES / ADMINISTRACIÓN V11
          </span>

          <h2>
            Promociones<span>.</span>
          </h2>

          <p>
            Administra cupones, descuentos y beneficios
            para tus clientes.
          </p>
        </div>

        <div className="ac11-encabezado-acciones">
          <button
            type="button"
            className="ac11-secundario"
            onClick={cargarCupones}
            disabled={cargando}
          >
            <RefreshCw size={17} />
            Actualizar
          </button>

          <button
            type="button"
            className="ac11-principal"
            onClick={nuevoCupon}
          >
            <Plus size={18} />
            NUEVO CUPÓN
          </button>
        </div>
      </div>

      <div className="ac11-estadisticas">
        <div>
          <TicketPercent size={22} />
          <small>TOTAL DE CUPONES</small>
          <strong>{cupones.length}</strong>
        </div>

        <div>
          <CheckCircle2 size={22} />
          <small>CUPONES ACTIVADOS</small>
          <strong>{activos}</strong>
        </div>

        <div>
          <TrendingUp size={22} />
          <small>USOS REGISTRADOS</small>
          <strong>{usados}</strong>
        </div>

        <div>
          <TicketPercent size={22} />
          <small>DESCUENTOS OTORGADOS</small>
          <strong>{moneda(descuentosOtorgados)}</strong>
        </div>
      </div>

      {error && (
        <div className="ac11-alerta error" role="alert">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      {mensaje && (
        <div className="ac11-alerta exito" role="status">
          <CheckCircle2 size={18} />
          {mensaje}
        </div>
      )}

      {formularioAbierto && (
        <form className="ac11-formulario" onSubmit={guardar}>
          <div className="ac11-form-titulo">
            <h3>
              {editandoId
                ? "Editar cupón"
                : "Crear nuevo cupón"}
            </h3>

            <button
              type="button"
              onClick={cerrarFormulario}
              disabled={guardando}
              aria-label="Cerrar formulario"
            >
              <X size={20} />
            </button>
          </div>

          <div className="ac11-form-grid">
            <label>
              Código promocional
              
<input
  required
  minLength={3}
  maxLength={50}
  value={formulario.codigo}
  onChange={(e) =>
    actualizar(
      "codigo",
      e.target.value.toUpperCase()
    )
  }
  placeholder="TOKEN15"
/>

            </label>

            <label>
              Tipo de descuento
              <select
                value={formulario.tipo}
                onChange={(e) =>
                  actualizar("tipo", e.target.value)
                }
              >
                <option value="porcentaje">
                  Porcentaje (%)
                </option>
                <option value="fijo">
                  Valor fijo (USD)
                </option>
              </select>
            </label>

            <label>
              Valor del descuento
              <input
                required
                type="number"
                step="0.01"
                min="0.01"
                max={
                  formulario.tipo === "porcentaje"
                    ? "100"
                    : undefined
                }
                value={formulario.valor}
                onChange={(e) =>
                  actualizar("valor", e.target.value)
                }
              />
            </label>

            <label>
              Compra mínima (USD)
              <input
                required
                type="number"
                step="0.01"
                min="0"
                value={formulario.compra_minima}
                onChange={(e) =>
                  actualizar("compra_minima", e.target.value)
                }
              />
            </label>

            <label>
              Descuento máximo (USD)
              <input
                type="number"
                step="0.01"
                min="0.01"
                placeholder="Sin límite"
                value={formulario.descuento_maximo}
                onChange={(e) =>
                  actualizar("descuento_maximo", e.target.value)
                }
              />
            </label>

            <label>
              Límite de usos
              <input
                type="number"
                min="1"
                step="1"
                placeholder="Sin límite"
                value={formulario.limite_usos}
                onChange={(e) =>
                  actualizar("limite_usos", e.target.value)
                }
              />
            </label>

            <label>
              Fecha de inicio
              <input
                type="datetime-local"
                value={formulario.fecha_inicio}
                onChange={(e) =>
                  actualizar("fecha_inicio", e.target.value)
                }
              />
            </label>

            <label>
              Fecha de vencimiento
              <input
                type="datetime-local"
                value={formulario.fecha_fin}
                onChange={(e) =>
                  actualizar("fecha_fin", e.target.value)
                }
              />
            </label>

            <label className="ac11-campo-ancho">
              Descripción
              <textarea
                maxLength={500}
                rows={3}
                value={formulario.descripcion}
                onChange={(e) =>
                  actualizar("descripcion", e.target.value)
                }
                placeholder="Promoción de bienvenida..."
              />
            </label>

            <label className="ac11-checkbox">
              <input
                type="checkbox"
                checked={formulario.activo}
                onChange={(e) =>
                  actualizar("activo", e.target.checked)
                }
              />
              Cupón activo
            </label>
          </div>

          <div className="ac11-form-acciones">
            <button
              type="button"
              className="ac11-secundario"
              onClick={cerrarFormulario}
              disabled={guardando}
            >
              Cancelar
            </button>

            <button
              type="submit"
              className="ac11-principal"
              disabled={guardando}
            >
              <Save size={17} />
              {guardando ? "GUARDANDO..." : "GUARDAR CUPÓN"}
            </button>
          </div>
        </form>
      )}

      <div className="ac11-listado">
        <div className="ac11-listado-titulo">
          <h3>Cupones registrados</h3>
          <span>{cupones.length} promociones</span>
        </div>

        {cargando ? (
          <p className="ac11-vacio">
            Cargando promociones...
          </p>
        ) : cupones.length === 0 ? (
          <p className="ac11-vacio">
            Todavía no existen cupones registrados.
          </p>
        ) : (
          <div className="ac11-tabla-wrap">
            <table className="ac11-tabla">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Descuento</th>
                  <th>Compra mínima</th>
                  <th>Usos</th>
                  <th>Ahorro</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>

              <tbody>
                {cupones.map((cupon) => (
                  <tr key={cupon.id}>
                    <td>
                      <strong>{cupon.codigo}</strong>
                      <small>{cupon.descripcion}</small>
                    </td>

                    <td>
                      {cupon.tipo === "porcentaje"
                        ? `${cupon.valor}%`
                        : moneda(cupon.valor)}
                    </td>

                    <td>{moneda(cupon.compra_minima)}</td>

                    <td>
                      {cupon.usos_actuales} /{" "}
                      {cupon.limite_usos ?? "∞"}
                    </td>

                    <td>
                      {moneda(cupon.ahorro_otorgado)}
                    </td>

                    <td>
                      <span
                        className={
                          cupon.activo
                            ? "ac11-estado activo"
                            : "ac11-estado inactivo"
                        }
                      >
                        {cupon.activo
                          ? "ACTIVO"
                          : "INACTIVO"}
                      </span>
                    </td>

                    <td>
                      <div className="ac11-acciones">
                        <button
                          type="button"
                          onClick={() => editarCupon(cupon)}
                          title="Editar cupón"
                        >
                          <Pencil size={17} />
                        </button>

                        <button
                          type="button"
                          disabled={ocupadoId !== null}
                          onClick={() => cambiarEstado(cupon)}
                          title={
                            cupon.activo
                              ? "Desactivar"
                              : "Activar"
                          }
                        >
                          {cupon.activo ? "Desactivar" : "Activar"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
