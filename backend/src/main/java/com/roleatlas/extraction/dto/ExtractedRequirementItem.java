package com.roleatlas.extraction.dto;

public record ExtractedRequirementItem(
        String itemType,
        String requirementType,
        String skillName,
        String originalSpelling,
        String evidenceQuote,
        Boolean requirementContext
) {
}
