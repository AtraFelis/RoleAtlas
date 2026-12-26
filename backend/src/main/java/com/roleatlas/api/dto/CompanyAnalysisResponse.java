package com.roleatlas.api.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record CompanyAnalysisResponse(
        String companyName,
        String roleCode,
        String roleName,
        RequirementTypeFilter requirementType,
        int windowMonths,
        Instant windowStart,
        Instant windowEnd,
        int totalPostings,
        int distinctMonths,
        boolean lowSampleWarning,
        List<CompanyListResponse.CompanyRoleCountDto> availableRoles,
        List<CompanySkillItemDto> techStacks,
        List<CompanySkillItemDto> competencies
) {
    public enum RepeatBasis {
        MULTI_MONTH,
        MULTI_POSTING,
        NONE
    }

    public record CompanySkillItemDto(
            long skillId,
            String canonicalName,
            int postingCount,
            BigDecimal percentage,
            int requiredCount,
            int preferredCount,
            RepeatBasis repeatBasis,
            List<String> activeMonths
    ) {
    }
}
