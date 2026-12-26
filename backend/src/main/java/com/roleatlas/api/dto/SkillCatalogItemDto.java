package com.roleatlas.api.dto;

import com.roleatlas.common.SkillItemType;

import java.util.List;

public record SkillCatalogItemDto(
        long skillId,
        String canonicalName,
        SkillItemType itemType,
        List<String> aliases
) {
}
