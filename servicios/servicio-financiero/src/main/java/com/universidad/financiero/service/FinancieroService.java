package com.universidad.financiero.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import com.universidad.financiero.cliente.IntegracionClient;
import com.universidad.financiero.dto.Dtos.CrearDeudaRequest;
import com.universidad.financiero.dto.Dtos.DescuentoRequest;
import com.universidad.financiero.dto.Dtos.DeudaResponse;
import com.universidad.financiero.dto.Dtos.PagoRequest;
import com.universidad.financiero.dto.Dtos.PagoResponse;
import com.universidad.financiero.dto.Dtos.PrecioCursoResponse;
import com.universidad.financiero.dto.Dtos.ResumenGeneralResponse;
import com.universidad.financiero.dto.Dtos.ResumenResponse;
import com.universidad.financiero.exception.RecursoNoEncontradoException;
import com.universidad.financiero.exception.ReglaNegocioException;
import com.universidad.financiero.model.Comprobante;
import com.universidad.financiero.model.Concepto;
import com.universidad.financiero.model.Deuda;
import com.universidad.financiero.model.EstadoDeuda;
import com.universidad.financiero.model.Pago;
import com.universidad.financiero.model.Tarifa;
import com.universidad.financiero.repository.ComprobanteRepository;
import com.universidad.financiero.repository.DeudaRepository;
import com.universidad.financiero.repository.PagoRepository;
import com.universidad.financiero.repository.TarifaRepository;

@Service
public class FinancieroService {

    private static final Logger log = LoggerFactory.getLogger(FinancieroService.class);

    private final DeudaRepository deudas;
    private final PagoRepository pagos;
    private final ComprobanteRepository comprobantes;
    private final TarifaRepository tarifas;
    private final IntegracionClient integracion;
    private final BigDecimal precioPorCredito;
    private final int cuotasPorCurso;

    public FinancieroService(DeudaRepository deudas,
                             PagoRepository pagos,
                             ComprobanteRepository comprobantes,
                             TarifaRepository tarifas,
                             IntegracionClient integracion,
                             @Value("${finanzas.precio-por-credito}") BigDecimal precioPorCredito,
                             @Value("${finanzas.cuotas-por-curso}") int cuotasPorCurso) {
        this.deudas = deudas;
        this.pagos = pagos;
        this.comprobantes = comprobantes;
        this.tarifas = tarifas;
        this.integracion = integracion;
        this.precioPorCredito = precioPorCredito;
        this.cuotasPorCurso = Math.max(1, cuotasPorCurso);
    }

    // ================= Deudas =================

    public DeudaResponse crearDeuda(CrearDeudaRequest req) {
        Deuda deuda = new Deuda(null, req.estudianteId(), req.concepto(), req.descripcion(), req.periodo(),
                req.monto(), BigDecimal.ZERO, null, BigDecimal.ZERO, req.fechaVencimiento(), LocalDateTime.now(),
                null, null, null, null);
        return aRespuesta(deudas.save(deuda));
    }

    public DeudaResponse obtenerDeuda(String id) {
        return aRespuesta(buscarDeuda(id));
    }

    public List<DeudaResponse> deudasDeEstudiante(String estudianteId, EstadoDeuda filtro) {
        return deudas.findByEstudianteIdOrderByFechaVencimientoAsc(estudianteId).stream()
                .map(this::aRespuesta)
                .filter(d -> filtro == null || d.estado() == filtro)
                .toList();
    }

    public DeudaResponse aplicarDescuento(String deudaId, DescuentoRequest req) {
        Deuda deuda = buscarDeuda(deudaId);
        BigDecimal nuevoDescuento = deuda.descuento().add(req.monto());
        BigDecimal maximo = deuda.montoOriginal().subtract(deuda.montoPagado());
        if (nuevoDescuento.compareTo(maximo) > 0) {
            throw new ReglaNegocioException("El descuento total (" + nuevoDescuento
                    + ") no puede superar lo que aun no se ha pagado (" + maximo + ")");
        }
        return aRespuesta(deudas.save(deuda.conDescuento(nuevoDescuento, req.motivo())));
    }

    public ResumenResponse resumen(String estudianteId) {
        LocalDate hoy = LocalDate.now();
        List<Deuda> pendientes = deudas.findByEstudianteIdOrderByFechaVencimientoAsc(estudianteId).stream()
                .filter(d -> d.saldo().signum() > 0)
                .toList();
        List<Deuda> vencidas = pendientes.stream().filter(d -> d.fechaVencimiento().isBefore(hoy)).toList();
        LocalDate proximo = pendientes.stream()
                .map(Deuda::fechaVencimiento)
                .filter(f -> !f.isBefore(hoy))
                .min(Comparator.naturalOrder())
                .orElse(null);
        return new ResumenResponse(estudianteId, sumarSaldos(pendientes), sumarSaldos(vencidas),
                pendientes.size(), vencidas.size(), proximo);
    }

    // Totales de toda la universidad (pantalla de secretaria y administrador)
    public ResumenGeneralResponse resumenGeneral() {
        LocalDate hoy = LocalDate.now();
        List<Deuda> todas = deudas.findAll();
        List<Deuda> pendientes = todas.stream().filter(d -> d.saldo().signum() > 0).toList();
        List<Deuda> vencidas = pendientes.stream().filter(d -> d.fechaVencimiento().isBefore(hoy)).toList();
        BigDecimal cobrado = todas.stream().map(Deuda::montoPagado).reduce(BigDecimal.ZERO, BigDecimal::add);
        Set<String> estudiantes = new HashSet<>();
        pendientes.forEach(d -> estudiantes.add(d.estudianteId()));
        return new ResumenGeneralResponse(sumarSaldos(pendientes), sumarSaldos(vencidas), cobrado,
                estudiantes.size(), vencidas.size());
    }

    // ================= Pagos y comprobantes =================

    public PagoResponse registrarPago(PagoRequest req) {
        Deuda deuda = buscarDeuda(req.deudaId());
        BigDecimal saldo = deuda.saldo();
        if (saldo.signum() <= 0) {
            throw new ReglaNegocioException("La deuda ya esta pagada por completo");
        }
        if (req.monto().compareTo(saldo) > 0) {
            throw new ReglaNegocioException("El monto (" + req.monto() + ") supera el saldo pendiente (" + saldo + ")");
        }

        Pago pago = pagos.save(new Pago(null, deuda.id(), deuda.estudianteId(), req.monto(),
                req.metodo(), LocalDateTime.now()));
        Deuda actualizada = deudas.save(deuda.conMontoPagado(deuda.montoPagado().add(req.monto())));

        Comprobante comprobante = comprobantes.save(new Comprobante(null, generarNumero(), pago.id(),
                actualizada.id(), actualizada.estudianteId(), actualizada.concepto(), actualizada.descripcion(),
                req.monto(), actualizada.saldo(), req.metodo(), LocalDateTime.now()));
        return new PagoResponse(pago, comprobante);
    }

    public List<Pago> pagosDeEstudiante(String estudianteId) {
        return pagos.findByEstudianteIdOrderByFechaPagoDesc(estudianteId);
    }

    public Comprobante comprobantePorNumero(String numero) {
        return comprobantes.findByNumero(numero)
                .orElseThrow(() -> new RecursoNoEncontradoException("No existe el comprobante " + numero));
    }

    public List<Comprobante> comprobantesDeEstudiante(String estudianteId) {
        return comprobantes.findByEstudianteIdOrderByEmitidoEnDesc(estudianteId);
    }

    // ================= Precios de los cursos =================

    // Todos los cursos con su precio: tarifa propia o creditos x precio por credito
    public List<PrecioCursoResponse> listarPrecios(String authorization) {
        Map<Long, Tarifa> propias = tarifasPropias();
        return integracion.cursos(authorization).stream()
                .filter(c -> largo(c.get("id")) != null)
                .map(c -> {
                    Long cursoId = largo(c.get("id"));
                    int creditos = entero(c.get("creditos"));
                    return new PrecioCursoResponse(cursoId, texto(c.get("codigo")), texto(c.get("nombre")),
                            creditos, precioDe(cursoId, creditos, propias), propias.containsKey(cursoId));
                })
                .toList();
    }

    public Tarifa fijarTarifa(Long cursoId, BigDecimal precio, String usuario) {
        return tarifas.save(new Tarifa(cursoId, precio.setScale(2, RoundingMode.HALF_UP),
                LocalDateTime.now(), usuario));
    }

    // Vuelve al precio por creditos. No cambia las cuotas ya generadas.
    public void quitarTarifa(Long cursoId) {
        tarifas.deleteById(cursoId);
    }

    // ================= Cuotas generadas desde la matricula =================

    // Secretaria/administrador: genera las cuotas pendientes de un estudiante y devuelve sus deudas
    public List<DeudaResponse> sincronizarEstudiante(String estudianteId, String authorization) {
        sincronizar(estudianteId,
                integracion.matriculasDeEstudiante(estudianteId, authorization),
                integracion.cursos(authorization));
        return deudasDeEstudiante(estudianteId, null);
    }

    // Estudiante: genera sus cuotas desde sus matriculas y devuelve sus deudas
    public List<DeudaResponse> misDeudas(String usuarioId, EstadoDeuda filtro, String authorization) {
        String estudianteId = estudianteDe(usuarioId, authorization);
        try {
            sincronizar(estudianteId, integracion.matriculasMias(authorization), integracion.cursos(authorization));
        } catch (RuntimeException ex) {
            // Si matricula o cursos no responden, igual se muestran las deudas ya registradas
            log.warn("No se pudieron sincronizar las matriculas del estudiante {}: {}", estudianteId, ex.getMessage());
        }
        return deudasDeEstudiante(estudianteId, filtro);
    }

    public ResumenResponse miResumen(String usuarioId, String authorization) {
        return resumen(estudianteDe(usuarioId, authorization));
    }

    public List<Pago> misPagos(String usuarioId, String authorization) {
        return pagosDeEstudiante(estudianteDe(usuarioId, authorization));
    }

    public List<Comprobante> misComprobantes(String usuarioId, String authorization) {
        return comprobantesDeEstudiante(estudianteDe(usuarioId, authorization));
    }

    // El estudiante paga una cuota suya (el pago es una simulacion: no hay pasarela real)
    public PagoResponse pagarMia(String usuarioId, PagoRequest req, String authorization) {
        String estudianteId = estudianteDe(usuarioId, authorization);
        Deuda deuda = buscarDeuda(req.deudaId());

        // No se revela si la deuda existe pero es de otra persona
        if (!estudianteId.equals(deuda.estudianteId())) {
            throw new RecursoNoEncontradoException("No existe la deuda " + req.deudaId());
        }

        if (deuda.matriculaId() != null && deuda.cuota() != null && deuda.cuota() > 1) {
            boolean hayAnteriorSinPagar = deudas.findByMatriculaId(deuda.matriculaId()).stream()
                    .anyMatch(d -> d.cuota() != null && d.cuota() < deuda.cuota() && d.saldo().signum() > 0);
            if (hayAnteriorSinPagar) {
                throw new ReglaNegocioException("Primero debes pagar las cuotas anteriores de este curso");
            }
        }
        return registrarPago(req);
    }

    // Crea las cuotas de las matriculas activas que aun no las tienen y
    // elimina las cuotas sin pagos de las matriculas anuladas. Se puede repetir sin duplicar.
    private synchronized void sincronizar(String estudianteId, List<Map<String, Object>> matriculas,
                                          List<Map<String, Object>> cursos) {
        Map<Long, Map<String, Object>> cursosPorId = new HashMap<>();
        for (Map<String, Object> curso : cursos) {
            Long id = largo(curso.get("id"));
            if (id != null) {
                cursosPorId.put(id, curso);
            }
        }
        Map<Long, Tarifa> propias = tarifasPropias();

        for (Map<String, Object> matricula : matriculas) {
            Long matriculaId = largo(matricula.get("id"));
            Long cursoId = largo(matricula.get("cursoId"));
            if (matriculaId == null || cursoId == null) {
                continue;
            }

            List<Deuda> existentes = deudas.findByMatriculaId(matriculaId);
            boolean activa = "ACTIVA".equals(String.valueOf(matricula.get("estado")));

            if (!activa) {
                existentes.stream()
                        .filter(d -> d.montoPagado().signum() == 0)
                        .forEach(d -> deudas.delete(d));
            } else if (existentes.isEmpty()) {
                crearCuotas(estudianteId, matricula, matriculaId, cursoId, cursosPorId.get(cursoId), propias);
            }
        }
    }

    private void crearCuotas(String estudianteId, Map<String, Object> matricula, Long matriculaId,
                             Long cursoId, Map<String, Object> curso, Map<Long, Tarifa> propias) {
        int creditos = curso == null ? 0 : entero(curso.get("creditos"));
        BigDecimal total = precioDe(cursoId, creditos, propias);
        if (total.signum() <= 0) {
            log.warn("El curso {} no tiene precio (sin creditos ni tarifa): no se generan cuotas", cursoId);
            return;
        }

        String etiqueta = curso == null
                ? "Curso " + cursoId
                : texto(curso.get("codigo")) + " - " + texto(curso.get("nombre"));
        String periodo = texto(matricula.get("periodo"));
        LocalDate primerVencimiento = fechaDe(matricula.get("fechaMatricula")).plusDays(7);

        int n = cuotasPorCurso;
        BigDecimal cuota = total.divide(BigDecimal.valueOf(n), 2, RoundingMode.DOWN);

        for (int i = 1; i <= n; i++) {
            // La ultima cuota absorbe los centimos que sobran de la division
            BigDecimal monto = (i == n) ? total.subtract(cuota.multiply(BigDecimal.valueOf(n - 1L))) : cuota;
            deudas.save(new Deuda(null, estudianteId, Concepto.MATRICULA,
                    "Matricula " + etiqueta + " (cuota " + i + "/" + n + ")", periodo,
                    monto, BigDecimal.ZERO, null, BigDecimal.ZERO, primerVencimiento.plusMonths(i - 1L),
                    LocalDateTime.now(), matriculaId, cursoId, i, n));
        }
    }

    // ================= Auxiliares =================

    private String estudianteDe(String usuarioId, String authorization) {
        return String.valueOf(integracion.idEstudiantePorUsuario(usuarioId, authorization));
    }

    private Map<Long, Tarifa> tarifasPropias() {
        Map<Long, Tarifa> mapa = new HashMap<>();
        tarifas.findAll().forEach(t -> mapa.put(t.cursoId(), t));
        return mapa;
    }

    private BigDecimal precioDe(Long cursoId, int creditos, Map<Long, Tarifa> propias) {
        Tarifa propia = propias.get(cursoId);
        if (propia != null) {
            return propia.precio();
        }
        return precioPorCredito.multiply(BigDecimal.valueOf(creditos)).setScale(2, RoundingMode.HALF_UP);
    }

    private Long largo(Object valor) {
        return valor instanceof Number numero ? numero.longValue() : null;
    }

    private int entero(Object valor) {
        return valor instanceof Number numero ? numero.intValue() : 0;
    }

    private String texto(Object valor) {
        return valor == null ? "" : String.valueOf(valor);
    }

    private LocalDate fechaDe(Object valor) {
        try {
            return LocalDateTime.parse(String.valueOf(valor)).toLocalDate();
        } catch (RuntimeException ex) {
            return LocalDate.now();
        }
    }

    private Deuda buscarDeuda(String id) {
        return deudas.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("No existe la deuda " + id));
    }

    private String generarNumero() {
        return "CMP-" + LocalDate.now().getYear() + "-"
                + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
    }

    private BigDecimal sumarSaldos(List<Deuda> lista) {
        return lista.stream().map(Deuda::saldo).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private DeudaResponse aRespuesta(Deuda d) {
        LocalDate hoy = LocalDate.now();
        EstadoDeuda estado;
        if (d.saldo().signum() <= 0) {
            estado = EstadoDeuda.PAGADA;
        } else if (d.fechaVencimiento().isBefore(hoy)) {
            estado = EstadoDeuda.VENCIDA;
        } else if (d.montoPagado().signum() > 0) {
            estado = EstadoDeuda.PARCIAL;
        } else {
            estado = EstadoDeuda.PENDIENTE;
        }
        return new DeudaResponse(d.id(), d.estudianteId(), d.concepto(), d.descripcion(), d.periodo(),
                d.montoOriginal(), d.descuento(), d.motivoDescuento(), d.montoFinal(), d.montoPagado(),
                d.saldo(), d.fechaVencimiento(), ChronoUnit.DAYS.between(hoy, d.fechaVencimiento()), estado,
                d.cursoId(), d.cuota(), d.totalCuotas());
    }
}
