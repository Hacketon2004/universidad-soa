package com.universidad.servicio_matricula.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import com.universidad.servicio_matricula.model.Matricula;

@Repository
public interface MatriculaRepository extends JpaRepository<Matricula, Long> {

    List<Matricula> findByEstudianteId(Long estudianteId);

    Optional<Matricula> findByEstudianteIdAndCursoIdAndPeriodo(Long estudianteId, Long cursoId, String periodo);

    List<Matricula> findByPeriodo(String periodo);

    @Query("SELECT DISTINCT m.periodo FROM Matricula m ORDER BY m.periodo DESC")
    List<String> listarPeriodos();
}
