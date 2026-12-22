package com.roleatlas.api.dto;

import java.math.BigDecimal;

public record DemandItemDto(
        long skillId,
        String canonicalName,
        int postingCount,
        BigDecimal percentage,
        int requiredCount,
        int preferredCount
) {
}
