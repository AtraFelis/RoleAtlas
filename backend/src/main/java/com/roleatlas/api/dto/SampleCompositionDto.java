package com.roleatlas.api.dto;

import java.math.BigDecimal;

public record SampleCompositionDto(
        int entryInternCount,
        int juniorCount,
        int experiencedCount,
        int unspecifiedCount,
        BigDecimal entryJuniorSharePct
) {
}
