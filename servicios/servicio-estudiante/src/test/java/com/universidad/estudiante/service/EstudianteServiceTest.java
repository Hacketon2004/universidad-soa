
package com.universidad.estudiante.service;

import com.universidad.estudiante.dto.EstudianteRequest;
import com.universidad.estudiante.dto.EstudianteResponse;
import com.universidad.estudiante.model.Estudiante;
import com.universidad.estudiante.repository.EstudianteRepository;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class EstudianteServiceTest {

    @Mock
    private EstudianteRepository estudianteRepository;

    @InjectMocks
    private EstudianteService estudianteService;

    private EstudianteRequest request;

    @BeforeEach
    void configurar() {
        request = new EstudianteRequest();
        request.setUsuarioId("USR001");
        request.setCodigoEstudiante("EST001");
        request.setDni("12345678");
        request.setNombres("Juan");
        request.setApellidos("Perez");
        request.setTelefono("987654321");
        request.setCarrera("Ingenieria de Sistemas");
        request.setCicloActual(5);
    }

    // PRUEBA 1: REGISTRAR ESTUDIANTE CORRECTAMENTE
    @Test
    void registrarEstudianteCorrectamente() {

        when(estudianteRepository.existsByUsuarioId("USR001")).thenReturn(false);
        when(estudianteRepository.existsByDni("12345678")).thenReturn(false);
        when(estudianteRepository.existsByCodigoEstudiante("EST001")).thenReturn(false);

        when(estudianteRepository.save(any(Estudiante.class)))
                .thenAnswer(invocation -> {
                    Estudiante estudiante = invocation.getArgument(0);
                    estudiante.setId(1L);
                    return estudiante;
                });

        EstudianteResponse response = estudianteService.registrar(request);

        assertNotNull(response);
        assertEquals(1L, response.getId());
        assertEquals("USR001", response.getUsuarioId());
        assertTrue(response.isActivo());

        verify(estudianteRepository).save(any(Estudiante.class));
    }

    // PRUEBA 2: RECHAZAR USUARIO DUPLICADO
    @Test
    void rechazarRegistroConUsuarioDuplicado() {

        when(estudianteRepository.existsByUsuarioId("USR001")).thenReturn(true);

        assertThrows(
                IllegalStateException.class,
                () -> estudianteService.registrar(request)
        );

        verify(estudianteRepository, never()).save(any(Estudiante.class));
    }

    // PRUEBA 3: RECHAZAR ACTUALIZACIÓN CON USUARIO DUPLICADO
    @Test
    void rechazarActualizacionConUsuarioVinculadoAOtroEstudiante() {

        Estudiante estudiante = new Estudiante();
        estudiante.setId(1L);
        estudiante.setUsuarioId("USR001");

        when(estudianteRepository.findById(1L))
                .thenReturn(Optional.of(estudiante));

        when(estudianteRepository.existsByUsuarioIdAndIdNot("USR001", 1L))
                .thenReturn(true);

        assertThrows(
                IllegalStateException.class,
                () -> estudianteService.actualizar(1L, request)
        );

        verify(estudianteRepository, never()).save(any(Estudiante.class));
    }

    // PRUEBA 4: ELIMINACIÓN LÓGICA
    @Test
    void eliminarEstudianteCambiaEstadoAInactivo() {

        Estudiante estudiante = new Estudiante();
        estudiante.setId(1L);
        estudiante.setUsuarioId("USR001");
        estudiante.setEstado("ACTIVO");

        when(estudianteRepository.findById(1L))
                .thenReturn(Optional.of(estudiante));

        estudianteService.eliminar(1L);

        assertEquals("INACTIVO", estudiante.getEstado());

        verify(estudianteRepository).save(estudiante);
        verify(estudianteRepository, never()).delete(any(Estudiante.class));
    }
}
