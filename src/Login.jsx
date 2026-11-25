import { urlRuta } from "./rutas.js";

import { useState } from "react";
import { srcSetMascota } from "./tienda/mascotas.js";
import {
  LockKeyhole,
  LogIn,
  Eye,
  EyeOff
} from "lucide-react";

import "./Admin.css";
import API from "./apiConfig.js";


export default function Login({ onLogin }) {
  const [usuario, setUsuario] = useState("");
  const [password, setPassword] = useState("");
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  async function ingresar(e) {
    e.preventDefault();
    setError("");
    setCargando(true);

    try {
      const respuesta = await fetch(`${API}/api/admin/login`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ usuario, password })
      });

      const datos = await respuesta.json();

      if (!respuesta.ok) {
        throw new Error(
          datos.mensaje || "No se pudo iniciar sesión"
        );
      }

      setPassword("");
      setMostrarPassword(false);
      onLogin(datos.usuario);

    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="admin-login-pagina">
      {/* Identidad de marca: Nova y Bit (decorativo) */}
      <aside className="pn-login-arte" aria-hidden="true">
        <div className="pn-login-arte-halo" />
        <div className="pn-login-mascotas">
          <img src={urlRuta("/mascotas/nova.webp")} srcSet={srcSetMascota("nova")} sizes="(max-width: 600px) 120px, 220px" alt="" width="1254" height="1254" decoding="async" />
          <img src={urlRuta("/mascotas/bit.webp")} srcSet={srcSetMascota("bit")} sizes="(max-width: 600px) 120px, 220px" alt="" width="1254" height="1254" decoding="async" />
        </div>
        <span className="pn-login-arte-marca">TOKEN GAMES · CONTROL CENTER</span>
        <p className="pn-login-arte-frase">
          El centro de <em>control</em> de tu tienda.
        </p>
      </aside>

      <form
        className="admin-login token-login-premium"
        onSubmit={ingresar}
      >
        <div className="token-login-logo">
          <LockKeyhole size={38} />
        </div>

        <span className="token-login-marca">
          TOKEN GAMES
        </span>

        <h1>Acceso administrativo</h1>

        <p className="token-login-subtitulo">
          Ingresa tus credenciales para administrar tu tienda.
        </p>

        <label className="token-login-campo">
          Usuario
          <input
            type="text"
            value={usuario}
            onChange={(e) => setUsuario(e.target.value)}
            autoComplete="username"
            placeholder="Ingresa tu usuario"
            required
          />
        </label>

        <label className="token-login-campo">
          Contraseña

          <div className="token-login-password">
            <input
              type={mostrarPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              placeholder="Ingresa tu contraseña"
              required
            />

            <button
              type="button"
              className="token-login-ojo"
              onClick={() =>
                setMostrarPassword((v) => !v)
              }
              aria-label={
                mostrarPassword
                  ? "Ocultar contraseña"
                  : "Mostrar contraseña"
              }
              title={
                mostrarPassword
                  ? "Ocultar contraseña"
                  : "Mostrar contraseña"
              }
            >
              {mostrarPassword
                ? <EyeOff size={20} />
                : <Eye size={20} />}
            </button>
          </div>
        </label>

        {error && (
          <p
            className="admin-login-error"
            role="alert"
          >
            {error}
          </p>
        )}

        <button
          className="admin-primario token-login-ingresar"
          type="submit"
          disabled={cargando}
        >
          <LogIn size={19} />
          {cargando ? "Verificando..." : "Ingresar"}
        </button>

        <div className="token-login-pie">
          <LockKeyhole size={13} />
          Acceso exclusivo para administradores
        </div>
      </form>
    </div>
  );
}
