package com.roleatlas.api.dto;

import com.roleatlas.common.SkillItemType;

import java.math.BigDecimal;
import java.util.List;

public record PersonalGapResponse(
        String targetRoleCode,
        String targetRoleName,
        SeniorityFilter appliedSeniority,
        int totalPostings,
        int excludedUnspecifiedCount,
        boolean lowSampleWarning,
        List<PersonalGapItemDto> matchedTechStacks,
        List<PersonalGapItemDto> missingTechStacks,
        List<PersonalGapItemDto> matchedCompetencies,
        List<PersonalGapItemDto> missingCompetencies,
        List<RecommendationDto> topRecommendations,
        List<CrossRoleMatchDto> crossRoleMatches
) {

    public enum TipSource {
        CURATED,
        RULE_FALLBACK
    }

    public record PersonalGapItemDto(
            long skillId,
            String canonicalName,
            SkillItemType itemType,
            int postingCount,
            BigDecimal percentage,
            int requiredCount,
            BigDecimal requiredPct,
            int preferredCount,
            BigDecimal preferredPct
    ) {
    }

    public record CoOccurringSkillDto(
            long skillId,
            String canonicalName
    ) {
    }

    public record RecommendationDto(
            int rank,
            long skillId,
            String canonicalName,
            SkillItemType itemType,
            String stageLabel,
            BigDecimal appearancePct,
            BigDecimal requiredPct,
            BigDecimal preferredPct,
            int postingCount,
            String actionTip,
            TipSource tipSource,
            List<CoOccurringSkillDto> coOccurringSkills
    ) {
    }

    public record CrossRoleMatchDto(
            String roleCode,
            String roleName,
            int totalPostings,
            int matchedCount,
            int totalRequiredItems,
            BigDecimal weightedMatchPct
    ) {
    }
}
