package com.roleatlas.api.controller;

import com.roleatlas.api.dto.RequirementTypeFilter;
import com.roleatlas.api.dto.RoleComparisonResponse;
import com.roleatlas.api.dto.SeniorityFilter;
import com.roleatlas.api.dto.SkillAssociationsResponse;
import com.roleatlas.api.service.RoleComparisonQueryService;
import com.roleatlas.api.service.SkillAssociationQueryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class AnalyticsExpansionController {

    private final SkillAssociationQueryService associationQueryService;
    private final RoleComparisonQueryService roleComparisonQueryService;

    public AnalyticsExpansionController(
            SkillAssociationQueryService associationQueryService,
            RoleComparisonQueryService roleComparisonQueryService
    ) {
        this.associationQueryService = associationQueryService;
        this.roleComparisonQueryService = roleComparisonQueryService;
    }

    @GetMapping("/roles/{roleCode}/associations/{skillId}")
    public SkillAssociationsResponse getSkillAssociations(
            @PathVariable("roleCode") String roleCode,
            @PathVariable("skillId") long skillId,
            @RequestParam(name = "seniority", required = false) String seniority,
            @RequestParam(name = "limit", required = false) Integer limit
    ) {
        SeniorityFilter seniorityFilter = SeniorityFilter.fromParam(seniority);
        int effectiveLimit = limit != null ? limit : SkillAssociationQueryService.DEFAULT_LIMIT;
        return associationQueryService.getSkillAssociations(roleCode, skillId, seniorityFilter, effectiveLimit);
    }

    @GetMapping("/compare/roles")
    public RoleComparisonResponse compareRoles(
            @RequestParam(name = "roleCodes") String roleCodes,
            @RequestParam(name = "requirementType", required = false) String requirementType,
            @RequestParam(name = "seniority", required = false) String seniority
    ) {
        RequirementTypeFilter reqFilter = RequirementTypeFilter.fromParam(requirementType);
        SeniorityFilter seniorityFilter = SeniorityFilter.fromParam(seniority);
        return roleComparisonQueryService.compareRoles(roleCodes, reqFilter, seniorityFilter);
    }
}
