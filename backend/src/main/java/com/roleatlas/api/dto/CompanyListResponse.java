package com.roleatlas.api.dto;

import java.time.Instant;
import java.util.List;

public record CompanyListResponse(
        int windowMonths,
        Instant windowStart,
        Instant windowEnd,
        List<CompanySummaryDto> companies
) {
    public record CompanySummaryDto(
            String companyName,
            int totalPostings,
            List<CompanyRoleCountDto> roleCounts,
            String firstSeenMonth,
            String lastSeenMonth
    ) {
    }

    public record CompanyRoleCountDto(
            String roleCode,
            String roleName,
            int postingCount
    ) {
    }
}
