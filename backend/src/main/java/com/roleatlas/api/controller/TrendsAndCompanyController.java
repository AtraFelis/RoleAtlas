package com.roleatlas.api.controller;

import com.roleatlas.api.dto.CompanyAnalysisResponse;
import com.roleatlas.api.dto.CompanyListResponse;
import com.roleatlas.api.dto.DemandTrendsResponse;
import com.roleatlas.api.dto.RequirementTypeFilter;
import com.roleatlas.api.dto.TrendGranularity;
import com.roleatlas.api.service.CompanyAnalysisQueryService;
import com.roleatlas.api.service.DemandTrendQueryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class TrendsAndCompanyController {

    private final DemandTrendQueryService demandTrendQueryService;
    private final CompanyAnalysisQueryService companyAnalysisQueryService;

    public TrendsAndCompanyController(
            DemandTrendQueryService demandTrendQueryService,
            CompanyAnalysisQueryService companyAnalysisQueryService
    ) {
        this.demandTrendQueryService = demandTrendQueryService;
        this.companyAnalysisQueryService = companyAnalysisQueryService;
    }

    @GetMapping("/roles/{roleCode}/trends")
    public DemandTrendsResponse getDemandTrends(
            @PathVariable("roleCode") String roleCode,
            @RequestParam(name = "granularity", required = false) String granularity,
            @RequestParam(name = "requirementType", required = false) String requirementType,
            @RequestParam(name = "skillIds", required = false) String skillIds
    ) {
        TrendGranularity parsedGranularity = TrendGranularity.fromParam(granularity);
        RequirementTypeFilter parsedReqType = RequirementTypeFilter.fromParam(requirementType);
        return demandTrendQueryService.getTrends(roleCode, parsedGranularity, parsedReqType, skillIds);
    }

    @GetMapping("/companies")
    public CompanyListResponse getCompanies() {
        return companyAnalysisQueryService.listCompanies();
    }

    @GetMapping("/companies/analysis")
    public CompanyAnalysisResponse getCompanyAnalysis(
            @RequestParam(name = "companyName", required = false) String companyName,
            @RequestParam(name = "roleCode", required = false) String roleCode,
            @RequestParam(name = "requirementType", required = false) String requirementType
    ) {
        RequirementTypeFilter parsedReqType = RequirementTypeFilter.fromParam(requirementType);
        return companyAnalysisQueryService.analyzeCompany(companyName, roleCode, parsedReqType);
    }
}
