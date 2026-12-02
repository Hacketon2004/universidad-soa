import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus,
  RefreshCw,
  ClipboardList,
  CircleCheck,
  CircleX,
  X,
  FileDown,
} from "lucide-react";

import {
  obtenerMisMatriculas,
  obtenerCursos,
  matricularme,
  obtenerMiFicha,
  obtenerPrecios,
} from "../services/api";
import { soles } from "../utils/dinero";
import SelectorBuscable from "./SelectorBuscable";
import EncabezadoOrdenable from "./EncabezadoOrdenable";
import Paginacion from "./Paginacion";
import useTablaOrdenada from "../hooks/useTablaOrdenada";
import "./GestionUsuarios.css";
import "./Impresion.css";

export default function MisMatriculas({ token, usuarioId }) {
  const [matriculas, setMatriculas] = useState([]);
  const [cursos, setCursos] = useState([]);
  const [precios, setPrecios] = useState({});
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  const [modalAbierto, setModalAbierto] = useState(false);
  const [cursoElegido, setCursoElegido] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [errorModal, setErrorModal] = useState("");
  const [ficha, setFicha] = useState(null);

  async function cargar() {
    setCargando(true);
    setError("");
    try {
      const [datosMatriculas, datosCursos, datosPrecios] = await Promise.all([
        obtenerMisMatriculas(token),
        obtenerCursos(token).catch(() => []),
        obtenerPrecios(token).catch(() => []),
      ]);
      setMatriculas(Array.isArray(datosMatriculas) ? datosMatriculas : []);
      setCursos(Array.isArray(datosCursos) ? datosCursos : []);
      // Precio de cada curso por su id (si finanzas no responde, simplemente no se muestran)
      setPrecios(
        Object.fromEntries(
          (Array.isArray(datosPrecios) ? datosPrecios : []).map((p) => [p.cursoId, p.precio])
        )
      );
    } catch (err) {
      setMatriculas([]);
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
  }, [token]);

  // Datos del alumno para la constancia (si falla, la constancia sale sin ellos)
  useEffect(() => {
    if (usuarioId) {
      obtenerMiFicha(token, usuarioId).then(setFicha).catch(() => setFicha(null));
    }
  }, [token, usuarioId]);

  function precioDe(cursoId) {
    return precios[cursoId] !== undefined ? soles(precios[cursoId]) : "—";
  }

  function nombreCurso(cursoId) {
    const curso = cursos.find((c) => String(c.id) === String(cursoId));
    return curso ? `${curso.codigo} - ${curso.nombre}` : `Curso ${cursoId}`;
  }

  // Valor por el que se ordena cada columna (en "curso" se ordena por el nombre, no por el id)
  const valorColumna = useCallback(
    (matricula, columna) => {
      if (columna === "curso") {
        const curso = cursos.find((c) => String(c.id) === String(matricula.cursoId));
        return curso ? `${curso.codigo} - ${curso.nombre}` : `Curso ${matricula.cursoId}`;
      }
      return matricula[columna];
    },
    [cursos]
  );

  const tabla = useTablaOrdenada(matriculas, valorColumna);

  // Cursos donde se puede matricular: activos, con cupo y donde aun no tiene matricula activa
  const opcionesCursos = useMemo(() => {
    const yaMatriculado = new Set(
      matriculas
        .filter((m) => m.estado === "ACTIVA")
        .map((m) => String(m.cursoId))
    );

    return cursos
      .filter(
        (c) =>
          c.activo === true &&
          c.estado === "ACTIVO" &&
          c.cuposDisponibles > 0 &&
          !yaMatriculado.has(String(c.id))
      )
      .map((c) => ({
        valor: String(c.id),
        titulo: `${c.codigo} - ${c.nombre}`,
        detalle: `Ciclo ${c.ciclo} · ${c.creditos} créditos · ${c.cuposDisponibles}/${c.cuposTotales} cupos${
          precios[c.id] !== undefined ? ` · ${soles(precios[c.id])}` : ""
        }`,
      }));
  }, [cursos, matriculas, precios]);

  function abrirModal() {
    setCursoElegido("");
    setErrorModal("");
    setMensaje("");
    setModalAbierto(true);
  }

  function cerrarModal() {
    if (!guardando) {
      setModalAbierto(false);
    }
  }

  async function confirmarMatricula(evento) {
    evento.preventDefault();

    if (!cursoElegido) {
      setErrorModal("Elige un curso.");
      return;
    }

    setGuardando(true);
    setErrorModal("");
    try {
      await matricularme(token, Number(cursoElegido));
      setModalAbierto(false);
      setMensaje("Te matriculaste correctamente. Tus cuotas de pago ya están en el módulo Finanzas.");
      await cargar();
    } catch (err) {
      setErrorModal(err.message);
    } finally {
      setGuardando(false);
    }
  }

  // Constancia: cursos activos del periodo mas reciente
  const periodoConstancia = matriculas
    .filter((m) => m.estado === "ACTIVA")
    .map((m) => m.periodo)
    .sort()
    .at(-1);

  const cursosConstancia = matriculas
    .filter((m) => m.estado === "ACTIVA" && m.periodo === periodoConstancia)
    .map((m) => cursos.find((c) => String(c.id) === String(m.cursoId)) || { id: m.cursoId, codigo: "", nombre: `Curso ${m.cursoId}` });

  const totalCreditos = cursosConstancia.reduce((suma, c) => suma + (c.creditos || 0), 0);

  const activas = matriculas.filter((m) => m.estado === "ACTIVA").length;
  const anuladas = matriculas.filter((m) => m.estado === "ANULADA").length;

  return (
    <section className="gestion-usuarios">
      <div className="usuarios-cabecera">
        <div>
          <span className="usuarios-etiqueta">ACADÉMICO</span>
          <h1>Mis matrículas</h1>
          <p>Consulta tus cursos y matricúlate en los cursos disponibles.</p>
        </div>

        <div style={{ display: "flex", gap: "12px" }}>
          <button
            type="button"
            className="usuarios-boton-secundario"
            onClick={cargar}
            disabled={cargando}
          >
            <RefreshCw size={18} />
            Actualizar
          </button>

          <button
            type="button"
            className="usuarios-boton-secundario"
            onClick={() => window.print()}
            disabled={cargando || cursosConstancia.length === 0}
          >
            <FileDown size={18} />
            Descargar constancia (PDF)
          </button>

          <button
            type="button"
            className="usuarios-boton-principal"
            onClick={abrirModal}
            disabled={cargando || Boolean(error)}
          >
            <Plus size={18} />
            Matricularme
          </button>
        </div>
      </div>

      <div className="usuarios-resumen">
        <div>
          <ClipboardList size={23} />
          <span>Total</span>
          <strong>{matriculas.length}</strong>
        </div>
        <div>
          <CircleCheck size={23} />
          <span>Activas</span>
          <strong>{activas}</strong>
        </div>
        <div>
          <CircleX size={23} />
          <span>Anuladas</span>
          <strong>{anuladas}</strong>
        </div>
      </div>

      <div className="usuarios-panel">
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
          <p className="usuarios-vacio">Cargando tus matrículas...</p>
        ) : !error && matriculas.length === 0 ? (
          <p className="usuarios-vacio">Todavía no tienes matrículas registradas.</p>
        ) : !error ? (
          <div className="usuarios-tabla-contenedor">
            <table className="usuarios-tabla">
              <thead>
                <tr>
                  <EncabezadoOrdenable columna="curso" orden={tabla.orden} onOrdenar={tabla.ordenarPor}>
                    Curso
                  </EncabezadoOrdenable>
                  <th>Precio</th>
                  <EncabezadoOrdenable columna="periodo" orden={tabla.orden} onOrdenar={tabla.ordenarPor}>
                    Periodo
                  </EncabezadoOrdenable>
                  <EncabezadoOrdenable columna="fechaMatricula" orden={tabla.orden} onOrdenar={tabla.ordenarPor}>
                    Fecha
                  </EncabezadoOrdenable>
                  <EncabezadoOrdenable columna="estado" orden={tabla.orden} onOrdenar={tabla.ordenarPor}>
                    Estado
                  </EncabezadoOrdenable>
                </tr>
              </thead>
              <tbody>
                {tabla.visibles.map((matricula) => (
                  <tr key={matricula.id}>
                    <td>{nombreCurso(matricula.cursoId)}</td>
                    <td>{precioDe(matricula.cursoId)}</td>
                    <td>{matricula.periodo}</td>
                    <td>
                      {new Date(matricula.fechaMatricula).toLocaleString("es-PE")}
                    </td>
                    <td>
                      <span
                        className={
                          matricula.estado === "ACTIVA"
                            ? "usuarios-estado activo"
                            : "usuarios-estado inactivo"
                        }
                      >
                        {matricula.estado === "ACTIVA" ? "Activa" : "Anulada"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <Paginacion
              pagina={tabla.pagina}
              totalPaginas={tabla.totalPaginas}
              total={tabla.total}
              desde={tabla.desde}
              hasta={tabla.hasta}
              onCambiar={tabla.setPagina}
            />
          </div>
        ) : null}
      </div>

      {/* Constancia: solo aparece al imprimir o guardar como PDF */}
      {cursosConstancia.length > 0 && (
        <div className="zona-impresion">
          <h1>Universidad Privada Nueva Generación</h1>
          <p className="impresion-subtitulo">
            Constancia de matrícula · Periodo {periodoConstancia}
          </p>

          <div className="impresion-datos">
            <span>
              Estudiante: {ficha ? `${ficha.apellidos}, ${ficha.nombres}` : "—"}
            </span>
            <span>Código: {ficha?.codigo ?? "—"}</span>
            <span>DNI: {ficha?.dni ?? "—"}</span>
            <span>Carrera: {ficha?.carrera ?? "—"}</span>
            <span>Ciclo: {ficha?.cicloActual ?? "—"}</span>
          </div>

          <h2>Cursos matriculados</h2>
          <table>
            <thead>
              <tr>
                <th>Código</th>
                <th>Curso</th>
                <th>Ciclo</th>
                <th>Créditos</th>
              </tr>
            </thead>
            <tbody>
              {cursosConstancia.map((c) => (
                <tr key={c.id}>
                  <td>{c.codigo}</td>
                  <td>{c.nombre}</td>
                  <td>{c.ciclo ?? "—"}</td>
                  <td>{c.creditos ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="impresion-pie">
            Total de créditos: {totalCreditos}
            <br />
            Emitida el {new Date().toLocaleString("es-PE")}
            <br />
            Documento informativo generado por el Sistema de Gestión Académica.
          </p>
        </div>
      )}

      {modalAbierto && (
        <div className="usuarios-modal-fondo">
          <div
            className="usuarios-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Matricularme"
          >
            <button
              className="usuarios-modal-cerrar"
              onClick={cerrarModal}
              disabled={guardando}
              aria-label="Cerrar"
            >
              <X size={20} />
            </button>

            <form onSubmit={confirmarMatricula} className="usuarios-formulario">
              <h3>Matricularme</h3>

              <label htmlFor="mi-curso">Curso (activos con cupo)</label>
              <SelectorBuscable
                id="mi-curso"
                opciones={opcionesCursos}
                valor={cursoElegido}
                onChange={setCursoElegido}
                placeholder="Buscar curso por código o nombre..."
                vacio="No hay cursos disponibles para ti en este momento"
                deshabilitado={guardando}
              />

              {cursoElegido && precios[cursoElegido] !== undefined && (
                <small>
                  Precio del curso: <strong>{soles(precios[cursoElegido])}</strong>. Se paga en
                  cuotas desde el módulo Finanzas.
                </small>
              )}

              {errorModal && (
                <p className="usuarios-error" role="alert">
                  {errorModal}
                </p>
              )}

              <div className="usuarios-formulario-acciones">
                <button type="button" onClick={cerrarModal} disabled={guardando}>
                  Cancelar
                </button>
                <button type="submit" disabled={guardando}>
                  {guardando ? "Matriculando..." : "Confirmar matrícula"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
