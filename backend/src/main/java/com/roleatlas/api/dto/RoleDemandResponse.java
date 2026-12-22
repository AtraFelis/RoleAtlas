package com.roleatlas.api.dto;

import java.time.Instant;
import java.util.List;

public record RoleDemandResponse(
        String roleCode,
        String roleName,
        RequirementTypeFilter requirementType,
        int totalPostings,
        List<String> originalTitles,
        Instant lastCollectedAt,
        String sourceScopeLabel,
        SampleCompositionDto sampleComposition,
        List<DemandItemDto> techStacks,
        List<DemandItemDto> competencies
) {
}
