package com.roleatlas.posting.repository;

import com.roleatlas.posting.domain.BatchRun;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface BatchRunRepository extends JpaRepository<BatchRun, Long> {

    Optional<BatchRun> findTopByOrderByStartedAtDescIdDesc();
}
