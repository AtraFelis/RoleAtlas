package com.roleatlas.api.dto;

import com.roleatlas.common.SkillItemType;

import java.math.BigDecimal;
import java.util.List;

public record RoleComparisonResponse(
        RequirementTypeFilter requirementType,
        SeniorityFilter appliedSeniority,
        List<ComparedRoleHeaderDto> roles,
        boolean sampleSkewWarning,
        List<ComparedSkillItemDto> commonTechStacks,
        List<ComparedSkillItemDto> distinctTechStacks,
        List<ComparedSkillItemDto> commonCompetencies,
        List<ComparedSkillItemDto> distinctCompetencies
) {
    public record ComparedRoleHeaderDto(
            String roleCode,
            String roleName,
            int totalPostings,
            int excludedUnspecifiedCount,
            boolean lowSampleWarning
    ) {
    }

    public record RoleMetricDto(
            String roleCode,
            int postingCount,
            BigDecimal percentage,
            int requiredCount,
            int preferredCount
    ) {
    }

    public record ComparedSkillItemDto(
            long skillId,
            String canonicalName,
            SkillItemType itemType,
            int presentRoleCount,
            List<RoleMetricDto> roleMetrics
    ) {
    }
}
