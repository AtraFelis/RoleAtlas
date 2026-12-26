package com.roleatlas.api.service;

import com.roleatlas.aggregation.config.AggregationProperties;
import com.roleatlas.api.config.FeatureGateProperties;
import com.roleatlas.api.dto.FeatureStatusDto;
import com.roleatlas.api.dto.FeaturesResponse;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
@Transactional(readOnly = true)
public class FeatureAvailabilityService {

    private static final int TRENDS_MAX_WINDOW_MONTHS = 24;

    private final JdbcClient jdbcClient;
    private final AnalyticsWindowSupport windowSupport;
    private final AggregationProperties aggregationProperties;
    private final FeatureGateProperties featureGateProperties;

    public FeatureAvailabilityService(
            JdbcClient jdbcClient,
            AnalyticsWindowSupport windowSupport,
            AggregationProperties aggregationProperties,
            FeatureGateProperties featureGateProperties
    ) {
        this.jdbcClient = jdbcClient;
        this.windowSupport = windowSupport;
        this.aggregationProperties = aggregationProperties;
        this.featureGateProperties = featureGateProperties;
    }

    public FeaturesResponse getFeatures() {
        Instant windowEnd = windowSupport.resolveWindowEnd();
        OffsetDateTime windowEndParam = OffsetDateTime.ofInstant(windowEnd, ZoneOffset.UTC);
        OffsetDateTime sixMonthStartParam = OffsetDateTime.ofInstant(
                windowSupport.windowStart(windowEnd, aggregationProperties.windowMonths()),
                ZoneOffset.UTC
        );
        OffsetDateTime companiesStartParam = OffsetDateTime.ofInstant(
                windowSupport.windowStart(windowEnd, featureGateProperties.companiesWindowMonths()),
                ZoneOffset.UTC
        );
        OffsetDateTime trendsStartParam = OffsetDateTime.ofInstant(
                windowSupport.windowStart(windowEnd, TRENDS_MAX_WINDOW_MONTHS),
                ZoneOffset.UTC
        );

        FeatureStatusDto trendsStatus = evaluateTrends(trendsStartParam, windowEndParam);
        FeatureStatusDto companiesStatus = evaluateCompanies(companiesStartParam, windowEndParam);
        FeatureStatusDto experienceGapStatus = evaluateExperienceGap(sixMonthStartParam, windowEndParam);

        int sixMonthItPostings = countSixMonthItPostings(sixMonthStartParam, windowEndParam);
        FeatureStatusDto roleComparisonStatus = sixMonthItPostings >= 1
                ? FeatureStatusDto.ready(sixMonthItPostings, 1)
                : FeatureStatusDto.unavailable(sixMonthItPostings, 1, "INSUFFICIENT_POSTINGS");
        FeatureStatusDto personalGapStatus = sixMonthItPostings >= 1
                ? FeatureStatusDto.ready(sixMonthItPostings, 1)
                : FeatureStatusDto.unavailable(sixMonthItPostings, 1, "INSUFFICIENT_POSTINGS");

        Map<String, FeatureStatusDto> features = new LinkedHashMap<>();
        features.put("trends", trendsStatus);
        features.put("companies", companiesStatus);
        features.put("experienceGap", experienceGapStatus);
        features.put("roleComparison", roleComparisonStatus);
        features.put("personalGap", personalGapStatus);

        return new FeaturesResponse(windowEnd, features);
    }

    private FeatureStatusDto evaluateTrends(OffsetDateTime startParam, OffsetDateTime endParam) {
        String sql = """
                SELECT
                    COUNT(*) AS posting_count,
                    COUNT(DISTINCT to_char(aggregation_base_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM')) AS month_count
                FROM job_postings
                WHERE job_domain = 'IT'
                  AND extraction_status = 'EXTRACTED'
                  AND aggregation_base_at >= :windowStart
                  AND aggregation_base_at <= :windowEnd
                """;
        TrendsStats stats = jdbcClient.sql(sql)
                .param("windowStart", startParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", endParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .query((rs, rowNum) -> new TrendsStats(
                        rs.getInt("posting_count"),
                        rs.getInt("month_count")
                ))
                .single();

        int minMonths = featureGateProperties.trendsMinMonths();
        int minPostings = featureGateProperties.trendsMinPostings();
        if (stats.monthCount() < minMonths) {
            return FeatureStatusDto.unavailable(stats.monthCount(), minMonths, "INSUFFICIENT_MONTHS");
        }
        if (stats.postingCount() < minPostings) {
            return FeatureStatusDto.unavailable(stats.postingCount(), minPostings, "INSUFFICIENT_POSTINGS");
        }
        return FeatureStatusDto.ready(stats.monthCount(), minMonths);
    }

    private FeatureStatusDto evaluateCompanies(OffsetDateTime startParam, OffsetDateTime endParam) {
        String sql = """
                SELECT COUNT(*)
                FROM (
                    SELECT company_name
                    FROM job_postings
                    WHERE job_domain = 'IT'
                      AND extraction_status = 'EXTRACTED'
                      AND aggregation_base_at >= :windowStart
                      AND aggregation_base_at <= :windowEnd
                    GROUP BY company_name
                    HAVING COUNT(*) >= :minPostings
                ) qualified
                """;
        int qualifiedCompanies = jdbcClient.sql(sql)
                .param("windowStart", startParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", endParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("minPostings", featureGateProperties.companiesMinPostings())
                .query(Integer.class)
                .single();

        if (qualifiedCompanies >= 1) {
            return FeatureStatusDto.ready(qualifiedCompanies, 1);
        }
        return FeatureStatusDto.unavailable(0, 1, "INSUFFICIENT_COMPANIES");
    }

    private FeatureStatusDto evaluateExperienceGap(OffsetDateTime startParam, OffsetDateTime endParam) {
        String sql = """
                SELECT COUNT(*)
                FROM (
                    SELECT COALESCE(NULLIF(role_category_code, ''), 'OTHER') AS role_code
                    FROM job_postings
                    WHERE job_domain = 'IT'
                      AND extraction_status = 'EXTRACTED'
                      AND aggregation_base_at >= :windowStart
                      AND aggregation_base_at <= :windowEnd
                    GROUP BY COALESCE(NULLIF(role_category_code, ''), 'OTHER')
                    HAVING COUNT(*) FILTER (WHERE seniority_level IN ('ENTRY_INTERN', 'JUNIOR')) >= :minPerGroup
                       AND COUNT(*) FILTER (WHERE seniority_level = 'EXPERIENCED') >= :minPerGroup
                ) qualified
                """;
        int qualifiedRoles = jdbcClient.sql(sql)
                .param("windowStart", startParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", endParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("minPerGroup", featureGateProperties.experienceGapMinPerGroup())
                .query(Integer.class)
                .single();

        if (qualifiedRoles >= 1) {
            return FeatureStatusDto.ready(qualifiedRoles, 1);
        }
        return FeatureStatusDto.unavailable(0, 1, "INSUFFICIENT_SENIORITY_SAMPLE");
    }

    private int countSixMonthItPostings(OffsetDateTime startParam, OffsetDateTime endParam) {
        String sql = """
                SELECT COUNT(*)
                FROM job_postings
                WHERE job_domain = 'IT'
                  AND extraction_status = 'EXTRACTED'
                  AND aggregation_base_at >= :windowStart
                  AND aggregation_base_at <= :windowEnd
                """;
        return jdbcClient.sql(sql)
                .param("windowStart", startParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", endParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .query(Integer.class)
                .single();
    }

    private record TrendsStats(int postingCount, int monthCount) {
    }
}
