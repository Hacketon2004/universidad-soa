import { useCallback, useEffect, useState } from "react";
import {
  Plus,
  Pencil,
  KeyRound,
  UserCheck,
  UserX,
  Search,
  Users,
  X,
  Eye,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  FilterX,
} from "lucide-react";

import {
  obtenerUsuariosPaginados,
  crearUsuario,
  editarUsuario,
  cambiarEstadoUsuario,
  restablecerPasswordUsuario,
} from "../services/api";

import FormularioUsuario from "./FormularioUsuario";
import "./GestionUsuarios.css";

export default function GestionUsuarios({ token }) {
  const [usuarios, setUsuarios] = useState([]);
  const [busqueda, setBusqueda] = useState("");
  const [busquedaAplicada, setBusquedaAplicada] = useState("");
  const [mostrarSugerencias, setMostrarSugerencias] = useState(false);
  const [sugerencias, setSugerencias] = useState([]);
  const [filtroRol, setFiltroRol] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("");
  const [pagina, setPagina] = useState(0);
  const [tamanio, setTamanio] = useState(5);
  const [ordenarPor, setOrdenarPor] = useState("nombre");
  const [direccion, setDireccion] = useState("asc");
  const [totalElementos, setTotalElementos] = useState(0);
  const [totalPaginas, setTotalPaginas] = useState(0);
  const [resumen, setResumen] = useState({
    totalUsuarios: 0,
    totalActivos: 0,
    totalInactivos: 0,
  });
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [modal, setModal] = useState(null);
  const [usuarioSeleccionado, setUsuarioSeleccionado] = useState(null);
  const [nuevaPassword, setNuevaPassword] = useState("");

  useEffect(() => {
    const temporizador = setTimeout(() => {
      setPagina(0);
      setBusquedaAplicada(busqueda.trim());
    }, 300);

    return () => clearTimeout(temporizador);
  }, [busqueda]);

  const cargarUsuarios = useCallback(
    async (signal) => {
      setCargando(true);
      setError("");

      try {
        const datos = await obtenerUsuariosPaginados(
          token,
          {
            pagina,
            tamanio,
            busqueda: busquedaAplicada,
            rol: filtroRol,
            estado: filtroEstado,
            ordenarPor,
            direccion,
          },
          signal,
        );

        if (signal?.aborted) return;

        setUsuarios(datos.contenido);
        setTotalElementos(datos.totalElementos);
        setTotalPaginas(datos.totalPaginas);
        setPagina(datos.paginaActual);

        setResumen({
          totalUsuarios: datos.totalUsuarios,
          totalActivos: datos.totalActivos,
          totalInactivos: datos.totalInactivos,
        });
      } catch (err) {
        if (!signal?.aborted && err.name !== "AbortError") {
          setError(err.message);
        }
      } finally {
        if (!signal?.aborted) {
          setCargando(false);
        }
      }
    },
    [
      token,
      pagina,
      tamanio,
      busquedaAplicada,
      filtroRol,
      filtroEstado,
      ordenarPor,
      direccion,
    ],
  );

  useEffect(() => {
    const controlador = new AbortController();

    cargarUsuarios(controlador.signal);

    return () => controlador.abort();
  }, [cargarUsuarios]);

  const usuariosFiltrados = usuarios;

  function limpiarFiltros() {
    setBusqueda("");
    setBusquedaAplicada("");
    setFiltroRol("");
    setFiltroEstado("");
    setOrdenarPor("nombre");
    setDireccion("asc");
    setPagina(0);
    setMostrarSugerencias(false);
    setSugerencias([]);
  }

  function cambiarOrden(campo) {
    setPagina(0);

    if (ordenarPor === campo) {
      setDireccion((anterior) => (anterior === "asc" ? "desc" : "asc"));
    } else {
      setOrdenarPor(campo);
      setDireccion("asc");
    }
  }

  function iconoOrden(campo) {
    if (ordenarPor !== campo) {
      return <ArrowUpDown size={14} />;
    }

    return direccion === "asc" ? (
      <ArrowUp size={14} />
    ) : (
      <ArrowDown size={14} />
    );
  }

  useEffect(() => {
    const texto = busqueda.trim();

    if (texto.length < 2 || !mostrarSugerencias) {
      setSugerencias([]);
      return;
    }

    const controlador = new AbortController();

    const temporizador = setTimeout(async () => {
      try {
        const datos = await obtenerUsuariosPaginados(
          token,
          {
            pagina: 0,
            tamanio: 5,
            busqueda: texto,
            rol: filtroRol,
            estado: filtroEstado,
            ordenarPor: "nombre",
            direccion: "asc",
          },
          controlador.signal,
        );

        if (!controlador.signal.aborted) {
          setSugerencias(datos.contenido);
        }
      } catch (err) {
        if (!controlador.signal.aborted) {
          setSugerencias([]);
        }
      }
    }, 300);

    return () => {
      clearTimeout(temporizador);
      controlador.abort();
    };
  }, [busqueda, token, filtroRol, filtroEstado, mostrarSugerencias]);

  function seleccionarSugerencia(usuario) {
    setBusqueda(usuario.nombre);
    setBusquedaAplicada(usuario.nombre);
    setPagina(0);
    setMostrarSugerencias(false);
    setSugerencias([]);
  }

  function formatearFecha(fecha) {
    if (!fecha) return "Sin registro histórico";

    const valor = new Date(fecha);

    if (Number.isNaN(valor.getTime())) {
      return "Fecha no disponible";
    }

    return new Intl.DateTimeFormat("es-PE", {
      dateStyle: "medium",
      timeStyle: "medium",
      timeZone: "America/Lima",
    }).format(valor);
  }

  function formatearResponsable(responsable) {
    if (!responsable) return "Sin registro histórico";

    if (responsable === "SISTEMA") {
      return "Sistema";
    }

    if (responsable === "AUTORREGISTRO") {
      return "Registro propio del usuario";
    }

    const usuario = usuarios.find((u) => u.id === responsable);

    return usuario ? usuario.nombre : `ID: ${responsable}`;
  }

  function abrirModal(tipo, usuario = null) {
    setModal(tipo);
    setUsuarioSeleccionado(usuario);
    setNuevaPassword("");
    setError("");
    setMensaje("");
  }

  function cerrarModal() {
    if (guardando) return;

    setModal(null);
    setUsuarioSeleccionado(null);
    setNuevaPassword("");
  }

  async function guardarUsuario(datos) {
    setGuardando(true);
    setError("");

    try {
      if (modal === "crear") {
        await crearUsuario(token, datos);
        setMensaje("Usuario registrado correctamente.");
      } else if (modal === "editar" && usuarioSeleccionado) {
        await editarUsuario(token, usuarioSeleccionado.id, datos);
        setMensaje("Usuario actualizado correctamente.");
      }

      setModal(null);
      setUsuarioSeleccionado(null);
      await cargarUsuarios();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  }

  async function cambiarEstado(usuario) {
    const accion = usuario.activo ? "desactivar" : "activar";

    if (!window.confirm(`¿Deseas ${accion} la cuenta de ${usuario.nombre}?`)) {
      return;
    }

    setGuardando(true);
    setError("");
    setMensaje("");

    try {
      await cambiarEstadoUsuario(token, usuario.id, !usuario.activo);
      setMensaje(
        `Cuenta ${usuario.activo ? "desactivada" : "activada"} correctamente.`,
      );
      await cargarUsuarios();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  }

  async function guardarPassword(evento) {
    evento.preventDefault();

    if (!usuarioSeleccionado || nuevaPassword.length < 12) {
      setError("La contraseña debe tener al menos 12 caracteres.");
      return;
    }

    setGuardando(true);
    setError("");

    try {
      await restablecerPasswordUsuario(
        token,
        usuarioSeleccionado.id,
        nuevaPassword,
      );

      setMensaje("Contraseña restablecida correctamente.");
      setNuevaPassword("");
      setModal(null);
      setUsuarioSeleccionado(null);
      await cargarUsuarios();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="gestion-usuarios">
      <div className="usuarios-cabecera">
        <div>
          <span className="usuarios-etiqueta">ADMINISTRACIÓN</span>
          <h1>Gestión de Usuarios</h1>
          <p>Administra las cuentas y permisos institucionales.</p>
        </div>

        <button
          className="usuarios-boton-principal"
          onClick={() => abrirModal("crear")}
        >
          <Plus size={18} />
          Nuevo usuario
        </button>
      </div>

      <div className="usuarios-resumen">
        {[
          {
            titulo: "Total de usuarios",
            valor: resumen.totalUsuarios,
            Icono: Users,
            tipo: "total",
          },
          {
            titulo: "Usuarios activos",
            valor: resumen.totalActivos,
            Icono: UserCheck,
            tipo: "activos",
          },
          {
            titulo: "Usuarios inactivos",
            valor: resumen.totalInactivos,
            Icono: UserX,
            tipo: "inactivos",
          },
        ].map(({ titulo, valor, Icono, tipo }) => (
          <div key={tipo} className={`usuarios-tarjeta ${tipo}`}>
            <div className="usuarios-tarjeta-datos">
              <span>{titulo}</span>
              <strong>{valor}</strong>
            </div>
            <div className="usuarios-tarjeta-icono">
              <Icono size={24} />
            </div>
          </div>
        ))}
      </div>

      <div className="usuarios-panel">
        <div className="usuarios-panel-cabecera">
          <div>
            <h2>Usuarios registrados</h2>
            <p>Consulta y administra las cuentas del sistema.</p>
          </div>
          <span>{totalElementos} registros</span>
        </div>
        <div className="usuarios-herramientas">
          <div className="usuarios-autocompletado">
            <label htmlFor="usuarios-buscar">Buscar usuario</label>
            <div className="usuarios-busqueda">
              <Search size={19} />

              <input
                id="usuarios-buscar"
                type="search"
                placeholder="Buscar por nombre, correo o rol..."
                value={busqueda}
                autoComplete="off"
                onFocus={() => setMostrarSugerencias(true)}
                onBlur={(e) => {
                  if (
                    !e.currentTarget.parentElement.parentElement.contains(
                      e.relatedTarget,
                    )
                  ) {
                    setMostrarSugerencias(false);
                  }
                }}
                onChange={(e) => {
                  setBusqueda(e.target.value);
                  setSugerencias([]);
                  setMostrarSugerencias(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setMostrarSugerencias(false);
                  }
                }}
              />
            </div>

            {mostrarSugerencias &&
              busqueda.trim().length >= 2 &&
              sugerencias.length > 0 && (
                <div className="usuarios-sugerencias">
                  <span className="usuarios-sugerencias-titulo">
                    Usuarios encontrados
                  </span>

                  {sugerencias.map((usuario) => (
                    <button
                      type="button"
                      key={usuario.id}
                      className="usuarios-sugerencia"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => seleccionarSugerencia(usuario)}
                      onBlur={(e) => {
                        if (
                          !e.currentTarget.parentElement.parentElement.contains(
                            e.relatedTarget,
                          )
                        ) {
                          setMostrarSugerencias(false);
                        }
                      }}
                    >
                      <Users size={18} />

                      <div>
                        <strong>{usuario.nombre}</strong>
                        <small>{usuario.correo}</small>
                      </div>

                      <span
                        className={`usuarios-rol rol-${usuario.rol.toLowerCase()}`}
                      >
                        {usuario.rol}
                      </span>
                    </button>
                  ))}
                </div>
              )}
          </div>

          <div className="usuarios-campo-filtro">
            <label htmlFor="usuarios-filtro-rol">Rol institucional</label>
            <select
              id="usuarios-filtro-rol"
              className="usuarios-filtro"
              aria-label="Filtrar por rol"
              value={filtroRol}
              onChange={(e) => {
                setFiltroRol(e.target.value);
                setPagina(0);
              }}
            >
              <option value="">Todos los roles</option>
              <option value="ADMINISTRADOR">Administrador</option>
              <option value="SECRETARIA">Secretaría</option>
              <option value="DOCENTE">Docente</option>
              <option value="ESTUDIANTE">Estudiante</option>
            </select>
          </div>

          <div className="usuarios-campo-filtro">
            <label htmlFor="usuarios-filtro-estado">Estado</label>
            <select
              id="usuarios-filtro-estado"
              className="usuarios-filtro"
              aria-label="Filtrar por estado"
              value={filtroEstado}
              onChange={(e) => {
                setFiltroEstado(e.target.value);
                setPagina(0);
              }}
            >
              <option value="">Todos los estados</option>
              <option value="activo">Activos</option>
              <option value="inactivo">Inactivos</option>
            </select>
          </div>

          <button
            type="button"
            className="usuarios-boton-secundario"
            onClick={limpiarFiltros}
            title="Restablecer los filtros de búsqueda"
            disabled={
              !busqueda &&
              !busquedaAplicada &&
              !filtroRol &&
              !filtroEstado &&
              ordenarPor === "nombre" &&
              direccion === "asc"
            }
          >
            <FilterX size={18} />
            Limpiar filtros
          </button>
        </div>

        {mensaje && (
          <p className="usuarios-exito" role="status">
            {mensaje}
          </p>
        )}

        {error && (
          <p className="usuarios-error" role="alert">
            {error}
          </p>
        )}

        {cargando ? (
          <p className="usuarios-vacio">Cargando usuarios...</p>
        ) : (
          <div className="usuarios-tabla-contenedor">
            <table className="usuarios-tabla">
              <thead>
                <tr>
                  {[
                    ["nombre", "Nombre"],
                    ["correo", "Correo"],
                    ["rol", "Rol"],
                    ["activo", "Estado"],
                  ].map(([campo, etiqueta]) => (
                    <th
                      key={campo}
                      aria-sort={
                        ordenarPor === campo
                          ? direccion === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <button
                        type="button"
                        className="usuarios-orden"
                        onClick={() => cambiarOrden(campo)}
                      >
                        {etiqueta}
                        {iconoOrden(campo)}
                      </button>
                    </th>
                  ))}
                  <th>Acciones</th>
                </tr>
              </thead>

              <tbody>
                {usuariosFiltrados.map((usuario) => (
                  <tr key={usuario.id}>
                    <td>
                      <div className="usuarios-identidad">
                        <span
                          aria-hidden="true"
                          className={`usuarios-avatar rol-${usuario.rol.toLowerCase()}`}
                        >
                          {usuario.nombre
                            .trim()
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((parte) => parte[0])
                            .join("")
                            .toUpperCase()}
                        </span>
                        <strong>{usuario.nombre}</strong>
                      </div>
                    </td>
                    <td className="usuarios-correo">{usuario.correo}</td>
                    <td>
                      <span
                        className={`usuarios-rol rol-${usuario.rol.toLowerCase()}`}
                      >
                        {usuario.rol}
                      </span>
                    </td>
                    <td>
                      <span
                        className={
                          usuario.activo
                            ? "usuarios-estado activo"
                            : "usuarios-estado inactivo"
                        }
                      >
                        {usuario.activo ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td>
                      <div className="usuarios-acciones">
                        <button
                          title="Ver detalle del usuario"
                          aria-label="Ver detalle del usuario"
                          onClick={() => abrirModal("detalle", usuario)}
                          disabled={guardando}
                        >
                          <Eye size={17} />
                        </button>

                        <button
                          aria-label="Editar usuario"
                          title="Editar usuario"
                          onClick={() => abrirModal("editar", usuario)}
                          disabled={guardando}
                        >
                          <Pencil size={17} />
                        </button>

                        <button
                          className={
                            usuario.activo
                              ? "accion-desactivar"
                              : "accion-activar"
                          }
                          aria-label={usuario.activo ? "Desactivar" : "Activar"}
                          title={usuario.activo ? "Desactivar" : "Activar"}
                          onClick={() => cambiarEstado(usuario)}
                          disabled={guardando}
                        >
                          {usuario.activo ? (
                            <UserX size={17} />
                          ) : (
                            <UserCheck size={17} />
                          )}
                        </button>

                        <button
                          aria-label="Restablecer contraseña"
                          title="Restablecer contraseña"
                          onClick={() => abrirModal("password", usuario)}
                          disabled={guardando}
                        >
                          <KeyRound size={17} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="usuarios-paginacion">
              <span>
                Mostrando {totalElementos === 0 ? 0 : pagina * tamanio + 1}
                {" - "}
                {Math.min((pagina + 1) * tamanio, totalElementos)}
                {" de "}
                {totalElementos} usuarios
              </span>

              <div className="usuarios-paginacion-controles">
                <select
                  className="usuarios-filtro"
                  aria-label="Usuarios por página"
                  value={tamanio}
                  onChange={(e) => {
                    setTamanio(Number(e.target.value));
                    setPagina(0);
                  }}
                >
                  <option value={2}>2 por página</option>
                  <option value={5}>5 por página</option>
                  <option value={10}>10 por página</option>
                  <option value={20}>20 por página</option>
                </select>

                <button
                  className="usuarios-boton-secundario"
                  aria-label="Página anterior"
                  disabled={pagina === 0 || cargando}
                  onClick={() => setPagina((p) => p - 1)}
                >
                  <ChevronLeft size={18} />
                </button>

                <span className="usuarios-pagina-actual">
                  {totalPaginas === 0 ? 0 : pagina + 1}
                  {" / "}
                  {totalPaginas}
                </span>

                <button
                  className="usuarios-boton-secundario"
                  aria-label="Página siguiente"
                  disabled={pagina + 1 >= totalPaginas || cargando}
                  onClick={() => setPagina((p) => p + 1)}
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>

            {usuariosFiltrados.length === 0 && (
              <p className="usuarios-vacio">No se encontraron usuarios.</p>
            )}
          </div>
        )}
      </div>

      {modal && (
        <div className="usuarios-modal-fondo">
          <div
            className={`usuarios-modal ${modal === "detalle" ? "usuarios-modal-detalle" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-label={
              modal === "detalle"
                ? "Detalle del usuario"
                : modal === "password"
                  ? "Restablecer contraseña"
                  : "Formulario de usuario"
            }
          >
            <button
              className="usuarios-modal-cerrar"
              onClick={cerrarModal}
              disabled={guardando}
              aria-label="Cerrar"
            >
              <X size={20} />
            </button>

            {modal === "detalle" ? (
              <div className="usuarios-detalle">
                <h3>Detalle del usuario</h3>
                <p>Información de la cuenta y trazabilidad.</p>

                <h4>Información general</h4>

                <div className="usuarios-detalle-grid">
                  <div>
                    <span>Nombre completo</span>
                    <strong>{usuarioSeleccionado?.nombre}</strong>
                  </div>

                  <div>
                    <span>Correo electrónico</span>
                    <strong>{usuarioSeleccionado?.correo}</strong>
                  </div>

                  <div>
                    <span>Rol asignado</span>
                    <strong>{usuarioSeleccionado?.rol}</strong>
                  </div>

                  <div>
                    <span>Estado</span>
                    <strong>
                      {usuarioSeleccionado?.activo ? "Activo" : "Inactivo"}
                    </strong>
                  </div>
                </div>

                <h4>Información de auditoría</h4>

                <div className="usuarios-detalle-grid">
                  <div>
                    <span>Fecha de creación</span>
                    <strong>
                      {formatearFecha(usuarioSeleccionado?.fechaCreacion)}
                    </strong>
                  </div>

                  <div>
                    <span>Creado por</span>
                    <strong>
                      {formatearResponsable(usuarioSeleccionado?.creadoPor)}
                    </strong>
                  </div>

                  <div>
                    <span>Última modificación</span>
                    <strong>
                      {formatearFecha(usuarioSeleccionado?.fechaModificacion)}
                    </strong>
                  </div>

                  <div>
                    <span>Modificado por</span>
                    <strong>
                      {formatearResponsable(usuarioSeleccionado?.modificadoPor)}
                    </strong>
                  </div>
                </div>

                <div className="usuarios-formulario-acciones">
                  <button type="button" onClick={cerrarModal}>
                    Cerrar
                  </button>
                </div>
              </div>
            ) : modal === "password" ? (
              <form onSubmit={guardarPassword} className="usuarios-formulario">
                <h3>Restablecer contraseña</h3>
                <p>{usuarioSeleccionado?.nombre}</p>

                <label htmlFor="nueva-password">Nueva contraseña</label>

                <input
                  id="nueva-password"
                  type="password"
                  value={nuevaPassword}
                  onChange={(e) => setNuevaPassword(e.target.value)}
                  minLength={12}
                  autoComplete="new-password"
                  required
                />

                <small>Mínimo 12 caracteres.</small>

                <div className="usuarios-formulario-acciones">
                  <button type="button" onClick={cerrarModal}>
                    Cancelar
                  </button>
                  <button type="submit" disabled={guardando}>
                    {guardando ? "Guardando..." : "Restablecer"}
                  </button>
                </div>
              </form>
            ) : (
              <FormularioUsuario
                key={`${modal}-${usuarioSeleccionado?.id || "nuevo"}`}
                usuario={usuarioSeleccionado}
                onGuardar={guardarUsuario}
                onCancelar={cerrarModal}
                guardando={guardando}
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
}
