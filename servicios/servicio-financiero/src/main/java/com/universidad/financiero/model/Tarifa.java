package com.universidad.financiero.model;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

// Precio propio de un curso. Si un curso no tiene tarifa, se usa creditos x precio por credito.
@Document("tarifas")
public record Tarifa(
        @Id Long cursoId,
        BigDecimal precio,
        LocalDateTime actualizadoEn,
        String actualizadoPor) {
}
