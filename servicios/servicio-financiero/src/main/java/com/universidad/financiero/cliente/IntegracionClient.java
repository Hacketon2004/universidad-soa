package com.universidad.financiero.cliente;

import java.time.Duration;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

// Consulta a los servicios de estudiantes, matricula y cursos reenviando el token del usuario
@Component
public class IntegracionClient {

    private static final ParameterizedTypeReference<Map<String, Object>> MAPA =
            new ParameterizedTypeReference<Map<String, Object>>() {};
    private static final ParameterizedTypeReference<List<Map<String, Object>>> LISTA =
            new ParameterizedTypeReference<List<Map<String, Object>>>() {};

    private final RestClient estudiantes;
    private final RestClient matriculas;
    private final RestClient cursos;

    public IntegracionClient(
            @Value("${estudiante.url}") String estudianteUrl,
            @Value("${matricula.url}") String matriculaUrl,
            @Value("${curso.url}") String cursoUrl) {

        SimpleClientHttpRequestFactory tiempos = new SimpleClientHttpRequestFactory();
        tiempos.setConnectTimeout(Duration.ofSeconds(3));
        tiempos.setReadTimeout(Duration.ofSeconds(5));

        this.estudiantes = RestClient.builder().baseUrl(estudianteUrl).requestFactory(tiempos).build();
        this.matriculas = RestClient.builder().baseUrl(matriculaUrl).requestFactory(tiempos).build();
        this.cursos = RestClient.builder().baseUrl(cursoUrl).requestFactory(tiempos).build();
    }

    // Id de la ficha de estudiante vinculada al usuario que inicio sesion
    public Long idEstudiantePorUsuario(String usuarioId, String authorization) {
        Map<String, Object> ficha;
        try {
            ficha = estudiantes.get()
                    .uri("/api/estudiantes/usuario/{usuarioId}", usuarioId)
                    .header(HttpHeaders.AUTHORIZATION, authorization)
                    .retrieve()
                    .body(MAPA);
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == 404) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Tu usuario no esta vinculado a ningun estudiante. Pide a secretaria que registre tu ficha.");
            }
            throw errorDeServicio("estudiantes", ex);
        } catch (Exception ex) {
            throw noDisponible("estudiantes");
        }

        if (ficha == null || !(ficha.get("id") instanceof Number id)) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "El servicio de estudiantes no devolvio el id del estudiante");
        }
        return id.longValue();
    }

    // Matriculas del estudiante que inicio sesion (solo rol ESTUDIANTE)
    public List<Map<String, Object>> matriculasMias(String authorization) {
        return listar(matriculas, "/api/matriculas/mias", null, authorization, "matriculas");
    }

    // Matriculas de un estudiante (solo ADMINISTRADOR y SECRETARIA)
    public List<Map<String, Object>> matriculasDeEstudiante(String estudianteId, String authorization) {
        return listar(matriculas, "/api/matriculas/estudiante/{id}", estudianteId, authorization, "matriculas");
    }

    public List<Map<String, Object>> cursos(String authorization) {
        return listar(cursos, "/api/cursos", null, authorization, "cursos");
    }

    private List<Map<String, Object>> listar(RestClient cliente, String ruta, Object variable,
                                             String authorization, String servicio) {
        try {
            RestClient.RequestHeadersSpec<?> peticion;
            if (variable == null) {
                peticion = cliente.get().uri(ruta);
            } else {
                peticion = cliente.get().uri(ruta, variable);
            }
            List<Map<String, Object>> datos = peticion
                    .header(HttpHeaders.AUTHORIZATION, authorization)
                    .retrieve()
                    .body(LISTA);
            return datos == null ? List.of() : datos;
        } catch (RestClientResponseException ex) {
            throw errorDeServicio(servicio, ex);
        } catch (Exception ex) {
            throw noDisponible(servicio);
        }
    }

    private ResponseStatusException errorDeServicio(String servicio, RestClientResponseException ex) {
        return new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                "El servicio de " + servicio + " respondio con error " + ex.getStatusCode().value());
    }

    private ResponseStatusException noDisponible(String servicio) {
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "El servicio de " + servicio + " no esta disponible");
    }
}
