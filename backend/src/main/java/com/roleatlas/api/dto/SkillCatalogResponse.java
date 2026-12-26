package com.roleatlas.api.dto;

import java.util.List;

public record SkillCatalogResponse(
        List<SkillCatalogItemDto> skills
) {
}
