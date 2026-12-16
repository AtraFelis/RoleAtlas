package com.roleatlas.posting.repository;

import com.roleatlas.posting.domain.BatchRun;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BatchRunRepository extends JpaRepository<BatchRun, Long> {
}
