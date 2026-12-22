package com.roleatlas.api.service;

import com.roleatlas.api.dto.HealthResponse;
import com.roleatlas.common.BatchRunStatus;
import com.roleatlas.posting.domain.BatchRun;
import com.roleatlas.posting.repository.BatchRunRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import java.sql.Timestamp;
import java.time.Instant;

@Service
public class HealthQueryService {

    private static final Logger log = LoggerFactory.getLogger(HealthQueryService.class);

    private final JdbcClient jdbcClient;
    private final BatchRunRepository batchRunRepository;

    public HealthQueryService(JdbcClient jdbcClient, BatchRunRepository batchRunRepository) {
        this.jdbcClient = jdbcClient;
        this.batchRunRepository = batchRunRepository;
    }

    public HealthResponse checkHealth() {
        try {
            jdbcClient.sql("SELECT 1").query(Integer.class).single();
            BatchRunStatus lastBatchStatus = batchRunRepository.findTopByOrderByStartedAtDescIdDesc()
                    .map(BatchRun::getStatus)
                    .orElse(null);
            Instant lastCollectedAt = jdbcClient.sql("SELECT MAX(last_fetched_at) FROM ats_company_sources")
                    .query(Timestamp.class)
                    .optional()
                    .map(Timestamp::toInstant)
                    .orElse(null);
            return new HealthResponse("UP", "UP", lastBatchStatus, lastCollectedAt);
        } catch (DataAccessException ex) {
            log.warn("Health check DB probe failed: {}", ex.getClass().getSimpleName());
            return new HealthResponse("DOWN", "DOWN", null, null);
        }
    }
}
