package com.roleatlas.api.dto;

import com.roleatlas.common.BatchRunStatus;

import java.time.Instant;

public record HealthResponse(
        String status,
        String db,
        BatchRunStatus lastBatchStatus,
        Instant lastCollectedAt
) {
}
