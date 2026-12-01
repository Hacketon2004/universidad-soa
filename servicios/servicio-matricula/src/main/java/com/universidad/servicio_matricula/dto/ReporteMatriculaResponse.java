package com.universidad.servicio_matricula.dto;

import java.util.List;

import com.universidad.servicio_matricula.model.Matricula;

// Reporte de matricula de un periodo: totales, resumen por curso y detalle
public record ReporteMatriculaResponse(
        String periodo,
        long totalMatriculas,
        long activas,
        long anuladas,
        long estudiantesMatriculados,
        List<ResumenCurso> cursos,
        List<Matricula> detalle
) {

    public record ResumenCurso(
            Long cursoId,
            long activas,
            long anuladas
    ) {}
}
