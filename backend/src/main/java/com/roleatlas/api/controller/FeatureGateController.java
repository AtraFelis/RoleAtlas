package com.roleatlas.api.controller;

import com.roleatlas.api.dto.FeaturesResponse;
import com.roleatlas.api.dto.SkillCatalogResponse;
import com.roleatlas.api.service.FeatureAvailabilityService;
import com.roleatlas.api.service.SkillCatalogQueryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class FeatureGateController {

    private final FeatureAvailabilityService featureAvailabilityService;
    private final SkillCatalogQueryService skillCatalogQueryService;

    public FeatureGateController(
            FeatureAvailabilityService featureAvailabilityService,
            SkillCatalogQueryService skillCatalogQueryService
    ) {
        this.featureAvailabilityService = featureAvailabilityService;
        this.skillCatalogQueryService = skillCatalogQueryService;
    }

    @GetMapping("/features")
    public FeaturesResponse getFeatures() {
        return featureAvailabilityService.getFeatures();
    }

    @GetMapping("/skills/catalog")
    public SkillCatalogResponse getSkillCatalog() {
        return skillCatalogQueryService.getCatalog();
    }
}
