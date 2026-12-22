package com.roleatlas.api.dto;

import java.util.List;

public record EvidenceResponse(
        String roleCode,
        long skillId,
        String canonicalName,
        RequirementTypeFilter requirementType,
        long totalCount,
        int page,
        int size,
        List<EvidencePostingDto> items
) {
}
