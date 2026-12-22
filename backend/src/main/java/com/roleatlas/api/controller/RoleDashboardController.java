package com.roleatlas.api.controller;

import com.roleatlas.api.config.ApiProperties;
import com.roleatlas.api.dto.EvidenceResponse;
import com.roleatlas.api.dto.RequirementTypeFilter;
import com.roleatlas.api.dto.RoleDemandResponse;
import com.roleatlas.api.dto.RolesResponse;
import com.roleatlas.api.service.EvidenceQueryService;
import com.roleatlas.api.service.RoleDashboardQueryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class RoleDashboardController {

    private final RoleDashboardQueryService dashboardQueryService;
    private final EvidenceQueryService evidenceQueryService;
    private final ApiProperties apiProperties;

    public RoleDashboardController(
            RoleDashboardQueryService dashboardQueryService,
            EvidenceQueryService evidenceQueryService,
            ApiProperties apiProperties
    ) {
        this.dashboardQueryService = dashboardQueryService;
        this.evidenceQueryService = evidenceQueryService;
        this.apiProperties = apiProperties;
    }

    @GetMapping("/roles")
    public RolesResponse getRoles() {
        return dashboardQueryService.getRoles();
    }

    @GetMapping("/roles/{roleCode}/demand")
    public RoleDemandResponse getRoleDemand(
            @PathVariable("roleCode") String roleCode,
            @RequestParam(name = "requirementType", required = false) String requirementType
    ) {
        RequirementTypeFilter filter = RequirementTypeFilter.fromParam(requirementType);
        return dashboardQueryService.getRoleDemand(roleCode, filter);
    }

    @GetMapping("/roles/{roleCode}/items/{skillId}/evidence")
    public EvidenceResponse getEvidence(
            @PathVariable("roleCode") String roleCode,
            @PathVariable("skillId") long skillId,
            @RequestParam(name = "requirementType", required = false) String requirementType,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", required = false) Integer size
    ) {
        RequirementTypeFilter filter = RequirementTypeFilter.fromParam(requirementType);
        int effectiveSize = size != null ? size : apiProperties.defaultPageSize();
        return evidenceQueryService.getEvidence(roleCode, skillId, filter, page, effectiveSize);
    }
}
