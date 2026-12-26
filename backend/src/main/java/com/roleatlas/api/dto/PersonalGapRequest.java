package com.roleatlas.api.dto;

import java.util.List;

public record PersonalGapRequest(
        String targetRoleCode,
        List<Long> ownedSkillIds,
        String seniority
) {
}
