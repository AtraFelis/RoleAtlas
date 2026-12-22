package com.roleatlas.extraction.dto;

import java.util.List;

public record ExtractedJobDto(
        String jobDomain,
        String roleCategoryCode,
        String seniorityLevel,
        List<ExtractedRequirementItem> requirements
) {
}
