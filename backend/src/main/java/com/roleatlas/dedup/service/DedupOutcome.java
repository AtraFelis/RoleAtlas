package com.roleatlas.dedup.service;

import com.roleatlas.posting.domain.JobPosting;

public record DedupOutcome(
        JobPosting posting,
        Action action,
        boolean needsExtraction
) {
    public enum Action {
        CREATED,
        MERGED_DUPLICATE,
        UPDATED_EXISTING_SOURCE
    }
}
