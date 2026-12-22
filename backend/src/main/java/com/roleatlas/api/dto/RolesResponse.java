package com.roleatlas.api.dto;

import java.time.Instant;
import java.util.List;

public record RolesResponse(
        String defaultRoleCode,
        String sourceScopeLabel,
        int windowMonths,
        Instant lastCollectedAt,
        List<RoleSummaryItemDto> roles
) {
}
