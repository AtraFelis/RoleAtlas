package com.roleatlas.api.controller;

import com.roleatlas.api.dto.ExperienceGapResponse;
import com.roleatlas.api.dto.RequirementTypeFilter;
import com.roleatlas.api.service.ExperienceGapQueryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class ExperienceGapController {

    private final ExperienceGapQueryService experienceGapQueryService;

    public ExperienceGapController(ExperienceGapQueryService experienceGapQueryService) {
        this.experienceGapQueryService = experienceGapQueryService;
    }

    @GetMapping("/roles/{roleCode}/experience-gap")
    public ExperienceGapResponse getExperienceGap(
            @PathVariable("roleCode") String roleCode,
            @RequestParam(name = "requirementType", required = false) String requirementType
    ) {
        RequirementTypeFilter filter = RequirementTypeFilter.fromParam(requirementType);
        return experienceGapQueryService.getExperienceGap(roleCode, filter);
    }
}
