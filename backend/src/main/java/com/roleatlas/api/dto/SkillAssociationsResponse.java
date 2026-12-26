package com.roleatlas.api.dto;

import com.roleatlas.common.SkillItemType;

import java.util.List;

public record SkillAssociationsResponse(
        String roleCode,
        String roleName,
        SeniorityFilter appliedSeniority,
        int roleTotalPostings,
        BaseSkillDto baseSkill,
        int basePostingCount,
        int minBasePostings,
        boolean sufficientSample,
        List<AssociatedSkillDto> associatedItems
) {
    public record BaseSkillDto(long skillId, String canonicalName, SkillItemType itemType) {
    }
}
