package com.roleatlas.api.dto;

public record RoleSummaryItemDto(
        String roleCode,
        String roleName,
        int totalPostings
) {
}
