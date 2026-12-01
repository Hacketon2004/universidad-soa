package com.universidad.servicio_matricula.service;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import com.universidad.servicio_matricula.cliente.CursoClient;
import com.universidad.servicio_matricula.cliente.EstudianteClient;
import com.universidad.servicio_matricula.dto.ReporteMatriculaResponse;
import com.universidad.servicio_matricula.dto.ReporteMatriculaResponse.ResumenCurso;
import com.universidad.servicio_matricula.model.EstadoMatricula;
import com.universidad.servicio_matricula.model.Matricula;
import com.universidad.servicio_matricula.repository.MatriculaRepository;

@Service
public class MatriculaService {

    private final MatriculaRepository matriculaRepository;
    private final EstudianteClient estudianteClient;
    private final CursoClient cursoClient;

    public MatriculaService(MatriculaRepository matriculaRepository,
                            EstudianteClient estudianteClient,
                            CursoClient cursoClient) {
        this.matriculaRepository = matriculaRepository;
        this.estudianteClient = estudianteClient;
        this.cursoClient = cursoClient;
    }

    // 1. REGISTRAR (secretaria o administrador elige al estudiante)
    public Matricula registrar(Long estudianteId, Long cursoId, String periodo, String authorization) {
        // a) Regla local: no matricular dos veces (no hace falta preguntar a nadie)
        Optional<Matricula> existente = validarQueNoEsteDuplicada(estudianteId, cursoId, periodo);

        // b) Servicio de estudiantes: ¿existe y está activo?
        estudianteClient.verificarEstudianteActivo(estudianteId, authorization);

        // c) y d) Reservar cupo y guardar
        return reservarCupoYGuardar(existente, estudianteId, cursoId, periodo, authorization);
    }

    // 1b. AUTOMATRICULA (el estudiante se matricula a si mismo)
    public Matricula registrarMia(String usuarioId, Long cursoId, String periodo, String authorization) {
        // a) Su ficha sale del token: no puede matricular a otro. Ademas debe estar activo
        Long estudianteId = estudianteClient.obtenerIdActivoPorUsuario(usuarioId, authorization);

        // b) Regla local: no matricularse dos veces
        Optional<Matricula> existente = validarQueNoEsteDuplicada(estudianteId, cursoId, periodo);

        // c) y d) Reservar cupo y guardar
        return reservarCupoYGuardar(existente, estudianteId, cursoId, periodo, authorization);
    }

    private Optional<Matricula> validarQueNoEsteDuplicada(Long estudianteId, Long cursoId, String periodo) {
        Optional<Matricula> existente =
                matriculaRepository.findByEstudianteIdAndCursoIdAndPeriodo(estudianteId, cursoId, periodo);

        if (existente.isPresent() && existente.get().getEstado() == EstadoMatricula.ACTIVA) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "El estudiante ya está matriculado en este curso para el periodo " + periodo);
        }
        return existente;
    }

    private Matricula reservarCupoYGuardar(Optional<Matricula> existente, Long estudianteId,
                                           Long cursoId, String periodo, String authorization) {
        // c) Servicio de cursos: ¿existe, está activo y tiene cupo? (descuenta 1)
        cursoClient.reservarCupo(cursoId, authorization);

        // d) Guardar. Si falla, se devuelve el cupo reservado (compensación)
        try {
            if (existente.isPresent()) {
                // Estaba ANULADA: se reactiva en vez de crear otra fila
                Matricula matricula = existente.get();
                matricula.setEstado(EstadoMatricula.ACTIVA);
                matricula.setFechaMatricula(LocalDateTime.now());
                return matriculaRepository.save(matricula);
            }

            Matricula nueva = new Matricula();
            nueva.setEstudianteId(estudianteId);
            nueva.setCursoId(cursoId);
            nueva.setPeriodo(periodo);
            return matriculaRepository.save(nueva);

        } catch (RuntimeException ex) {
            cursoClient.liberarCupoSinFallar(cursoId, authorization);
            throw ex;
        }
    }


    // 2. LISTAR
    public List<Matricula> listarPorEstudiante(Long estudianteId) {
        return matriculaRepository.findByEstudianteId(estudianteId);
    }


    // 2b. LISTAR LAS MATRICULAS DEL ESTUDIANTE QUE INICIO SESION
    public List<Matricula> listarMias(String usuarioId, String authorization) {
        Long estudianteId = estudianteClient.obtenerIdPorUsuario(usuarioId, authorization);
        return matriculaRepository.findByEstudianteId(estudianteId);
    }

    // 4. REPORTE de un periodo: totales, resumen por curso (mas matriculados primero) y detalle
    public ReporteMatriculaResponse generarReporte(String periodo) {
        List<Matricula> matriculas = matriculaRepository.findByPeriodo(periodo);

        long activas = matriculas.stream()
                .filter(m -> m.getEstado() == EstadoMatricula.ACTIVA)
                .count();

        long estudiantes = matriculas.stream()
                .filter(m -> m.getEstado() == EstadoMatricula.ACTIVA)
                .map(Matricula::getEstudianteId)
                .distinct()
                .count();

        Map<Long, List<Matricula>> porCurso = matriculas.stream()
                .collect(Collectors.groupingBy(Matricula::getCursoId));

        List<ResumenCurso> cursos = porCurso.entrySet().stream()
                .map(e -> new ResumenCurso(
                        e.getKey(),
                        contar(e.getValue(), EstadoMatricula.ACTIVA),
                        contar(e.getValue(), EstadoMatricula.ANULADA)))
                .sorted(Comparator.comparingLong(ResumenCurso::activas).reversed()
                        .thenComparing(ResumenCurso::cursoId))
                .toList();

        return new ReporteMatriculaResponse(
                periodo,
                matriculas.size(),
                activas,
                matriculas.size() - activas,
                estudiantes,
                cursos,
                matriculas);
    }

    // 5. PERIODOS que tienen matriculas (para el filtro del reporte)
    public List<String> listarPeriodos() {
        return matriculaRepository.listarPeriodos();
    }

    private long contar(List<Matricula> matriculas, EstadoMatricula estado) {
        return matriculas.stream().filter(m -> m.getEstado() == estado).count();
    }

    // 3. ANULAR
    public Matricula anular(Long id, String authorization) {
        Matricula matricula = matriculaRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "No existe la matrícula con id " + id));

        if (matricula.getEstado() == EstadoMatricula.ANULADA) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "La matrícula ya está anulada");
        }

        // Primero se devuelve el cupo; si cursos no responde, la matrícula NO se anula
        cursoClient.liberarCupo(matricula.getCursoId(), authorization);

        matricula.setEstado(EstadoMatricula.ANULADA);
        return matriculaRepository.save(matricula);
    }
}
