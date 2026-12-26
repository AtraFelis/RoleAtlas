package com.roleatlas.api.dto;

import com.roleatlas.common.SkillItemType;

import java.math.BigDecimal;

public record AssociatedSkillDto(
        long skillId,
        String canonicalName,
        SkillItemType itemType,
        int coOccurrenceCount,
        BigDecimal coOccurrencePct
) {
}
