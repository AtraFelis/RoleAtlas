package com.roleatlas.api.dto;

import com.roleatlas.common.SkillItemType;

import java.math.BigDecimal;
import java.util.List;

public record DemandTrendsResponse(
        String roleCode,
        String roleName,
        TrendGranularity granularity,
        RequirementTypeFilter requirementType,
        int windowMonths,
        int validBucketCount,
        boolean sufficientData,
        List<TrendBucketDto> buckets,
        List<TrendSeriesDto> series
) {
    public record TrendBucketDto(
            String bucketKey,
            int totalPostings,
            boolean lowSample
    ) {
    }

    public record TrendSeriesDto(
            long skillId,
            String canonicalName,
            SkillItemType itemType,
            List<TrendPointDto> points
    ) {
    }

    public record TrendPointDto(
            String bucketKey,
            int postingCount,
            BigDecimal percentage,
            BigDecimal deltaPctPoints
    ) {
    }
}
