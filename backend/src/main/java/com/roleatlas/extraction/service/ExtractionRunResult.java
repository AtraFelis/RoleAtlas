package com.roleatlas.extraction.service;

public record ExtractionRunResult(
        int attemptedCount,
        int extractedCount,
        int schemaFailedCount,
        int missingBodySkippedCount,
        boolean pausedByRateLimit,
        String pausedReason
) {
    public static ExtractionRunResult skipped() {
        return new ExtractionRunResult(0, 0, 0, 0, false, null);
    }
}
