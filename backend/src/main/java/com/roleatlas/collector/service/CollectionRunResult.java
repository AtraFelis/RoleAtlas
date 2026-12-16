package com.roleatlas.collector.service;

import java.util.Map;

public record CollectionRunResult(
        int totalBoardsProcessed,
        int failedBoards,
        int totalRawFetched,
        int koreaStored,
        int createdCount,
        int mergedCount,
        int updatedCount,
        int closedCount,
        Map<Long, String> inMemoryMaskedBodiesByPostingId
) {
}
