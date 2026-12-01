package com.universidad.servicio_matricula.controller;

import java.util.List;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.beans.factory.annotation.Value;

import com.universidad.servicio_matricula.dto.MatriculaPropiaRequest;
import com.universidad.servicio_matricula.dto.MatriculaRequest;
import com.universidad.servicio_matricula.dto.ReporteMatriculaResponse;
import com.universidad.servicio_matricula.model.Matricula;
import com.universidad.servicio_matricula.service.MatriculaService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/matriculas")
public class MatriculaController {

    private final MatriculaService matriculaService;
    private final String periodoActual;

    public MatriculaController(MatriculaService matriculaService,

@Value("${matricula.periodo-actual}") String periodoActual) {
        this.matriculaService = matriculaService;
        this.periodoActual = periodoActual;
    }

    // POST /api/matriculas → registrar
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Matricula registrar(
            @Valid @RequestBody MatriculaRequest request,
            @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization) {
        return matriculaService.registrar(
                request.estudianteId(),
                request.cursoId(),
                request.periodo(),
                authorization
        );
    }

    // GET /api/matriculas/estudiante/{estudianteId} → listar
    @GetMapping("/estudiante/{estudianteId}")
    public List<Matricula> listarPorEstudiante(@PathVariable Long estudianteId) {
        return matriculaService.listarPorEstudiante(estudianteId);
    }

    // POST /api/matriculas/mias → el estudiante se matricula a si mismo
    @PostMapping("/mias")
    @ResponseStatus(HttpStatus.CREATED)
    public Matricula registrarMia(
            @Valid @RequestBody MatriculaPropiaRequest request,
            Authentication authentication,
            @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization) {
        return matriculaService.registrarMia(
                authentication.getName(), request.cursoId(), periodoActual, authorization);
    }

    // GET /api/matriculas/mias → matriculas del estudiante que inicio sesion
    @GetMapping("/mias")
    public List<Matricula> listarMias(
            Authentication authentication,
            @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization) {
        return matriculaService.listarMias(authentication.getName(), authorization);
    }

    // GET /api/matriculas/reporte?periodo=2026-II → reporte (sin periodo usa el actual)
    @GetMapping("/reporte")
    public ReporteMatriculaResponse reporte(@RequestParam(required = false) String periodo) {
        String periodoElegido = (periodo == null || periodo.isBlank()) ? periodoActual : periodo;
        return matriculaService.generarReporte(periodoElegido);
    }

    // GET /api/matriculas/periodos → periodos que tienen matriculas (para el filtro)
    @GetMapping("/periodos")
    public List<String> periodos() {
        return matriculaService.listarPeriodos();
    }

    // PUT /api/matriculas/{id}/anular → anular
    @PutMapping("/{id}/anular")
    public Matricula anular(
            @PathVariable Long id,
            @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization) {
        return matriculaService.anular(id, authorization);
    }
}
