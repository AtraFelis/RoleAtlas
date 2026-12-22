package com.roleatlas.api.dto;

import com.roleatlas.common.AtsType;

public record SourceLinkDto(
        AtsType atsType,
        String url,
        boolean active
) {
}
