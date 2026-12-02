package com.universidad.financiero.repository;

import org.springframework.data.mongodb.repository.MongoRepository;

import com.universidad.financiero.model.Tarifa;

public interface TarifaRepository extends MongoRepository<Tarifa, Long> {
}
