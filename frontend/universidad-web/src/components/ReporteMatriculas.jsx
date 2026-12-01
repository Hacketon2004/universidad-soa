import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ClipboardList,
  CircleCheck,
  CircleX,
  Users,
  FileSpreadsheet,
  Printer,
  RefreshCw,
} from "lucide-react";

import {
  obtenerReporteMatriculas,
  obtenerPeriodosMatricula,
  obtenerCursos,
  obtenerEstudiantes,
} from "../services/api";
import EncabezadoOrdenable from "./EncabezadoOrdenable";
import Paginacion from "./Paginacion";
import useTablaOrdenada from "../hooks/useTablaOrdenada";
import { descargarCsv } from "../utils/exportar";
import "./GestionUsuarios.css";
import "./Impresion.css";

export default function ReporteMatriculas({ token }) {
  const [periodos, setPeriodos] = useState([]);
  const [periodo, setPeriodo] = useState("");
  const [reporte, setReporte] = useState(null);
  const [cursos, setCursos] = useState([]);
  const [estudiantes, setEstudiantes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  // Catalogos para mostrar nombres (cursos y estudiantes viven en otros servicios)
  useEffect(() => {
    obtenerPeriodosMatricula(token).then(setPeriodos).catch(() => setPeriodos([]));
    obtenerCursos(token).then(setCursos).catch(() => setCursos([]));
    obtenerEstudiantes(token).then(setEstudiantes).catch(() => setEstudiantes([]));
  }, [token]);

  async function cargarReporte(periodoElegido) {
    setCargando(true);
    setError("");
    try {
      const datos = await obtenerReporteMatriculas(token, periodoElegido);
      setReporte(datos);
      setPeriodo(datos.periodo);
    } catch (err) {
      setReporte(null);
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  // Sin periodo, el servidor devuelve el periodo actual
  useEffect(() => {
    cargarReporte("");
  }, [token]);

  const filasCursos = useMemo(() => {
    if (!reporte) return [];
    return reporte.cursos.map((resumen) => {
      const curso = cursos.find((c) => String(c.id) === String(resumen.cursoId));
      const ocupados = curso ? curso.cuposTotales - curso.cuposDisponibles : null;
      return {
        cursoId: resumen.cursoId,
        curso: curso ? `${curso.codigo} - ${curso.nombre}` : `Curso ${resumen.cursoId}`,
        ciclo: curso ? curso.ciclo : null,
        activas: resumen.activas,
        anuladas: resumen.anuladas,
        cupos: curso ? `${ocupados}/${curso.cuposTotales}` : "—",
        ocupacion:
          curso && curso.cuposTotales > 0
            ? Math.round((ocupados * 100) / curso.cuposTotales)
            : null,
      };
    });
  }, [reporte, cursos]);

  const filasDetalle = useMemo(() => {
    if (!reporte) return [];
    return reporte.detalle.map((m) => {
      const curso = cursos.find((c) => String(c.id) === String(m.cursoId));
      const estudiante = estudiantes.find((e) => String(e.id) === String(m.estudianteId));
      return {
        id: m.id,
        estudiante: estudiante
          ? `${estudiante.apellidos}, ${estudiante.nombres}`
          : `Estudiante ${m.estudianteId}`,
        codigo: estudiante ? estudiante.codigoEstudiante : "",
        curso: curso ? `${curso.codigo} - ${curso.nombre}` : `Curso ${m.cursoId}`,
        fechaMatricula: m.fechaMatricula,
        estado: m.estado,
      };
    });
  }, [reporte, cursos, estudiantes]);

  // Las filas ya traen el texto final, asi que se ordena por la propiedad directamente
  const valorDirecto = useCallback((fila, columna) => fila[columna], []);
  const tablaCursos = useTablaOrdenada(filasCursos, valorDirecto);
  const tablaDetalle = useTablaOrdenada(filasDetalle, valorDirecto);

  function formatearFecha(fecha) {
    return fecha ? new Date(fecha).toLocaleString("es-PE") : "";
  }

  function descargarExcel() {
    const filas = [
      ["Reporte de matrícula", reporte.periodo],
      ["Total de matrículas", reporte.totalMatriculas],
      ["Activas", reporte.activas],
      ["Anuladas", reporte.anuladas],
      ["Estudiantes matriculados", reporte.estudiantesMatriculados],
      [],
      ["Curso", "Ciclo", "Activas", "Anuladas", "Cupos ocupados", "Ocupación %"],
      ...tablaCursos.ordenadas.map((f) => [
        f.curso, f.ciclo, f.activas, f.anuladas, f.cupos, f.ocupacion,
      ]),
      [],
      ["ID", "Estudiante", "Código", "Curso", "Fecha", "Estado"],
      ...tablaDetalle.ordenadas.map((f) => [
        f.id, f.estudiante, f.codigo, f.curso, formatearFecha(f.fechaMatricula), f.estado,
      ]),
    ];
    descargarCsv(`reporte-matricula-${reporte.periodo}.csv`, filas);
  }

  return (
    <section className="gestion-usuarios">
      <div className="usuarios-cabecera">
        <div>
          <span className="usuarios-etiqueta">REPORTES</span>
          <h1>Reporte de matrícula</h1>
          <p>Resumen de matrículas por periodo y por curso.</p>
        </div>

        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
          <select
            className="usuarios-boton-secundario"
            value={periodo}
            onChange={(e) => cargarReporte(e.target.value)}
            aria-label="Periodo"
          >
            {[...new Set([periodo, ...periodos])].filter(Boolean).map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="usuarios-boton-secundario"
            onClick={() => cargarReporte(periodo)}
            disabled={cargando}
          >
            <RefreshCw size={18} />
            Actualizar
          </button>

          <button
            type="button"
            className="usuarios-boton-secundario"
            onClick={descargarExcel}
            disabled={!reporte}
          >
            <FileSpreadsheet size={18} />
            Descargar Excel
          </button>

          <button
            type="button"
            className="usuarios-boton-principal"
            onClick={() => window.print()}
            disabled={!reporte}
          >
            <Printer size={18} />
            Imprimir / PDF
          </button>
        </div>
      </div>

      {error && (
        <p className="usuarios-error" role="alert">
          {error}
        </p>
      )}

      {cargando ? (
        <p className="usuarios-vacio">Cargando reporte...</p>
      ) : reporte ? (
        <>
          <div
            className="usuarios-resumen"
            style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}
          >
            <div>
              <ClipboardList size={23} />
              <span>Total</span>
              <strong>{reporte.totalMatriculas}</strong>
            </div>
            <div>
              <CircleCheck size={23} />
              <span>Activas</span>
              <strong>{reporte.activas}</strong>
            </div>
            <div>
              <CircleX size={23} />
              <span>Anuladas</span>
              <strong>{reporte.anuladas}</strong>
            </div>
            <div>
              <Users size={23} />
              <span>Estudiantes matriculados</span>
              <strong>{reporte.estudiantesMatriculados}</strong>
            </div>
          </div>

          <div className="usuarios-panel">
            <h3>Matrícula por curso</h3>
            {filasCursos.length === 0 ? (
              <p className="usuarios-vacio">No hay matrículas en el periodo {reporte.periodo}.</p>
            ) : (
              <div className="usuarios-tabla-contenedor">
                <table className="usuarios-tabla">
                  <thead>
                    <tr>
                      <EncabezadoOrdenable columna="curso" orden={tablaCursos.orden} onOrdenar={tablaCursos.ordenarPor}>Curso</EncabezadoOrdenable>
                      <EncabezadoOrdenable columna="ciclo" orden={tablaCursos.orden} onOrdenar={tablaCursos.ordenarPor}>Ciclo</EncabezadoOrdenable>
                      <EncabezadoOrdenable columna="activas" orden={tablaCursos.orden} onOrdenar={tablaCursos.ordenarPor}>Activas</EncabezadoOrdenable>
                      <EncabezadoOrdenable columna="anuladas" orden={tablaCursos.orden} onOrdenar={tablaCursos.ordenarPor}>Anuladas</EncabezadoOrdenable>
                      <th>Cupos ocupados</th>
                      <EncabezadoOrdenable columna="ocupacion" orden={tablaCursos.orden} onOrdenar={tablaCursos.ordenarPor}>Ocupación</EncabezadoOrdenable>
                    </tr>
                  </thead>
                  <tbody>
                    {tablaCursos.visibles.map((f) => (
                      <tr key={f.cursoId}>
                        <td>{f.curso}</td>
                        <td>{f.ciclo ?? "—"}</td>
                        <td>{f.activas}</td>
                        <td>{f.anuladas}</td>
                        <td>{f.cupos}</td>
                        <td>{f.ocupacion === null ? "—" : `${f.ocupacion}%`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <Paginacion
                  pagina={tablaCursos.pagina}
                  totalPaginas={tablaCursos.totalPaginas}
                  total={tablaCursos.total}
                  desde={tablaCursos.desde}
                  hasta={tablaCursos.hasta}
                  onCambiar={tablaCursos.setPagina}
                />
              </div>
            )}
          </div>

          <div className="usuarios-panel" style={{ marginTop: "20px" }}>
            <h3>Detalle de matrículas</h3>
            {filasDetalle.length === 0 ? (
              <p className="usuarios-vacio">Sin registros.</p>
            ) : (
              <div className="usuarios-tabla-contenedor">
                <table className="usuarios-tabla">
                  <thead>
                    <tr>
                      <EncabezadoOrdenable columna="id" orden={tablaDetalle.orden} onOrdenar={tablaDetalle.ordenarPor}>ID</EncabezadoOrdenable>
                      <EncabezadoOrdenable columna="estudiante" orden={tablaDetalle.orden} onOrdenar={tablaDetalle.ordenarPor}>Estudiante</EncabezadoOrdenable>
                      <EncabezadoOrdenable columna="curso" orden={tablaDetalle.orden} onOrdenar={tablaDetalle.ordenarPor}>Curso</EncabezadoOrdenable>
                      <EncabezadoOrdenable columna="fechaMatricula" orden={tablaDetalle.orden} onOrdenar={tablaDetalle.ordenarPor}>Fecha</EncabezadoOrdenable>
                      <EncabezadoOrdenable columna="estado" orden={tablaDetalle.orden} onOrdenar={tablaDetalle.ordenarPor}>Estado</EncabezadoOrdenable>
                    </tr>
                  </thead>
                  <tbody>
                    {tablaDetalle.visibles.map((f) => (
                      <tr key={f.id}>
                        <td>{f.id}</td>
                        <td>{f.estudiante}</td>
                        <td>{f.curso}</td>
                        <td>{formatearFecha(f.fechaMatricula)}</td>
                        <td>
                          <span className={f.estado === "ACTIVA" ? "usuarios-estado activo" : "usuarios-estado inactivo"}>
                            {f.estado === "ACTIVA" ? "Activa" : "Anulada"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <Paginacion
                  pagina={tablaDetalle.pagina}
                  totalPaginas={tablaDetalle.totalPaginas}
                  total={tablaDetalle.total}
                  desde={tablaDetalle.desde}
                  hasta={tablaDetalle.hasta}
                  onCambiar={tablaDetalle.setPagina}
                />
              </div>
            )}
          </div>

          {/* Version para imprimir: todas las filas, sin paginar */}
          <div className="zona-impresion">
            <h1>Universidad Privada Nueva Generación</h1>
            <p className="impresion-subtitulo">
              Reporte de matrícula · Periodo {reporte.periodo}
            </p>

            <div className="impresion-datos">
              <span>Total de matrículas: {reporte.totalMatriculas}</span>
              <span>Activas: {reporte.activas}</span>
              <span>Anuladas: {reporte.anuladas}</span>
              <span>Estudiantes matriculados: {reporte.estudiantesMatriculados}</span>
            </div>

            <h2>Matrícula por curso</h2>
            <table>
              <thead>
                <tr><th>Curso</th><th>Ciclo</th><th>Activas</th><th>Anuladas</th><th>Cupos</th><th>Ocupación</th></tr>
              </thead>
              <tbody>
                {tablaCursos.ordenadas.map((f) => (
                  <tr key={f.cursoId}>
                    <td>{f.curso}</td><td>{f.ciclo ?? "—"}</td><td>{f.activas}</td>
                    <td>{f.anuladas}</td><td>{f.cupos}</td>
                    <td>{f.ocupacion === null ? "—" : `${f.ocupacion}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h2>Detalle de matrículas</h2>
            <table>
              <thead>
                <tr><th>ID</th><th>Estudiante</th><th>Código</th><th>Curso</th><th>Fecha</th><th>Estado</th></tr>
              </thead>
              <tbody>
                {tablaDetalle.ordenadas.map((f) => (
                  <tr key={f.id}>
                    <td>{f.id}</td><td>{f.estudiante}</td><td>{f.codigo}</td><td>{f.curso}</td>
                    <td>{formatearFecha(f.fechaMatricula)}</td><td>{f.estado}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <p className="impresion-pie">
              Generado el {new Date().toLocaleString("es-PE")} · Sistema de Gestión Académica
            </p>
          </div>
        </>
      ) : null}
    </section>
  );
}
