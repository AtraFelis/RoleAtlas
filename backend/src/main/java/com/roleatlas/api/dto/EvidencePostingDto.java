package com.roleatlas.api.dto;

import com.roleatlas.common.PostingStatus;
import com.roleatlas.common.RequirementType;

import java.util.List;

public record EvidencePostingDto(
        long postingId,
        String companyName,
        String originalTitle,
        List<RequirementType> requirementTypes,
        List<String> originalSpellings,
        List<SourceLinkDto> sourceLinks,
        PostingStatus status,
        List<String> evidenceSnippets
) {
}
