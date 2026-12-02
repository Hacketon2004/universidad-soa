package com.universidad.financiero.controller;

import java.util.List;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.universidad.financiero.dto.Dtos.DeudaResponse;
import com.universidad.financiero.dto.Dtos.PagoRequest;
import com.universidad.financiero.dto.Dtos.PagoResponse;
import com.universidad.financiero.dto.Dtos.ResumenResponse;
import com.universidad.financiero.model.Comprobante;
import com.universidad.financiero.model.EstadoDeuda;
import com.universidad.financiero.model.Pago;
import com.universidad.financiero.service.FinancieroService;

import jakarta.validation.Valid;

// Endpoints del ESTUDIANTE: solo ve y paga lo suyo. Su identidad sale del token, nunca del cliente.
@RestController
@RequestMapping("/api/finanzas/mis")
public class FinanzasEstudianteController {

    private final FinancieroService servicio;

    public FinanzasEstudianteController(FinancieroService servicio) {
        this.servicio = servicio;
    }

    // Tambien genera las cuotas de sus matriculas nuevas
    @GetMapping("/deudas")
    public List<DeudaResponse> deudas(@RequestParam(required = false) EstadoDeuda estado,
                                      Authentication authentication,
                                      @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization) {
        return servicio.misDeudas(authentication.getName(), estado, authorization);
    }

    @GetMapping("/resumen")
    public ResumenResponse resumen(Authentication authentication,
                                   @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization) {
        return servicio.miResumen(authentication.getName(), authorization);
    }

    @GetMapping("/pagos")
    public List<Pago> pagos(Authentication authentication,
                            @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization) {
        return servicio.misPagos(authentication.getName(), authorization);
    }

    @GetMapping("/comprobantes")
    public List<Comprobante> comprobantes(Authentication authentication,
                                          @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization) {
        return servicio.misComprobantes(authentication.getName(), authorization);
    }

    @PostMapping("/pagos")
    @ResponseStatus(HttpStatus.CREATED)
    public PagoResponse pagar(@Valid @RequestBody PagoRequest req,
                              Authentication authentication,
                              @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization) {
        return servicio.pagarMia(authentication.getName(), req, authorization);
    }
}
