package com.roleatlas.api.dto;

import com.roleatlas.common.SkillItemType;

import java.math.BigDecimal;
import java.util.List;

public record ExperienceGapResponse(
        String roleCode,
        String roleName,
        RequirementTypeFilter requirementType,
        int entryJuniorPostings,
        int experiencedPostings,
        int unspecifiedExcludedCount,
        int minPerGroup,
        boolean sufficientSample,
        RuleSummaryDto ruleSummary,
        List<ExperienceGapItemDto> items
) {
    public enum GapTag {
        EXPERIENCED_KEY,
        COMMON_CORE,
        ENTRY_HIGHER,
        NEUTRAL
    }

    public record RuleSummaryDto(
            List<String> entryCommonHighlights,
            List<String> experiencedKeyHighlights,
            String summaryText
    ) {
    }

    public record ExperienceGapItemDto(
            long skillId,
            String canonicalName,
            SkillItemType itemType,
            int entryJuniorCount,
            BigDecimal entryJuniorPct,
            int experiencedCount,
            BigDecimal experiencedPct,
            BigDecimal gapPctPoints,
            GapTag gapTag
    ) {
    }
}
