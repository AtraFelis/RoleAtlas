package com.roleatlas.api.service;

import com.roleatlas.api.config.FeatureGateProperties;
import com.roleatlas.api.dto.DemandTrendsResponse;
import com.roleatlas.api.dto.DemandTrendsResponse.TrendBucketDto;
import com.roleatlas.api.dto.DemandTrendsResponse.TrendPointDto;
import com.roleatlas.api.dto.DemandTrendsResponse.TrendSeriesDto;
import com.roleatlas.api.dto.RequirementTypeFilter;
import com.roleatlas.api.dto.TrendGranularity;
import com.roleatlas.api.exception.InvalidRequestException;
import com.roleatlas.api.exception.ResourceNotFoundException;
import com.roleatlas.common.RoleCategoryCode;
import com.roleatlas.posting.domain.RoleSummarySnapshot;
import com.roleatlas.posting.domain.Skill;
import com.roleatlas.posting.repository.RoleSummarySnapshotRepository;
import com.roleatlas.posting.repository.SkillRepository;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Types;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class DemandTrendQueryService {

    private static final int MONTH_BUCKET_COUNT = 12;
    private static final int QUARTER_BUCKET_COUNT = 8;
    private static final int QUARTER_WINDOW_MONTHS = 24;
    private static final int DEFAULT_TOP_SKILL_LIMIT = 3;
    private static final int MAX_SELECTED_SKILLS = 5;

    private static final String MONTH_BUCKET_EXPR =
            "to_char(p.aggregation_base_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM')";
    private static final String QUARTER_BUCKET_EXPR =
            "to_char(p.aggregation_base_at AT TIME ZONE 'Asia/Seoul', 'YYYY') || '-Q' || to_char(p.aggregation_base_at AT TIME ZONE 'Asia/Seoul', 'Q')";

    private final RoleSummarySnapshotRepository summaryRepository;
    private final SkillRepository skillRepository;
    private final JdbcClient jdbcClient;
    private final FeatureGateProperties featureGateProperties;
    private final AnalyticsWindowSupport windowSupport;

    public DemandTrendQueryService(
            RoleSummarySnapshotRepository summaryRepository,
            SkillRepository skillRepository,
            JdbcClient jdbcClient,
            FeatureGateProperties featureGateProperties,
            AnalyticsWindowSupport windowSupport
    ) {
        this.summaryRepository = summaryRepository;
        this.skillRepository = skillRepository;
        this.jdbcClient = jdbcClient;
        this.featureGateProperties = featureGateProperties;
        this.windowSupport = windowSupport;
    }

    public DemandTrendsResponse getTrends(
            String rawRoleCode,
            TrendGranularity granularity,
            RequirementTypeFilter requirementType,
            String rawSkillIds
    ) {
        RoleCategoryCode role = RoleDashboardQueryService.parseRoleCode(rawRoleCode);
        TrendGranularity effectiveGranularity = granularity != null ? granularity : TrendGranularity.MONTH;
        RequirementTypeFilter effectiveReqType = requirementType != null ? requirementType : RequirementTypeFilter.ALL;

        List<Long> explicitSkillIds = parseSkillIds(rawSkillIds);
        List<Skill> explicitSkills = explicitSkillIds.isEmpty()
                ? List.of()
                : loadSkillsInOrder(explicitSkillIds);

        RoleSummarySnapshot summary = summaryRepository.findById(role.name()).orElse(null);
        Instant windowEnd = summary != null && summary.getComputedAt() != null
                ? summary.getComputedAt()
                : windowSupport.resolveWindowEnd();

        BucketWindow bucketWindow = buildBucketWindow(windowEnd, effectiveGranularity);
        OffsetDateTime windowStartParam = OffsetDateTime.ofInstant(bucketWindow.firstBucketStart(), ZoneOffset.UTC);
        OffsetDateTime windowEndParam = OffsetDateTime.ofInstant(windowEnd, ZoneOffset.UTC);
        String bucketExpr = effectiveGranularity == TrendGranularity.MONTH ? MONTH_BUCKET_EXPR : QUARTER_BUCKET_EXPR;

        Map<String, Integer> totalByBucket = loadTotalPostingsByBucket(
                role.name(),
                bucketExpr,
                windowStartParam,
                windowEndParam
        );

        int lowSampleThreshold = featureGateProperties.lowSampleThreshold();
        List<TrendBucketDto> buckets = new ArrayList<>(bucketWindow.bucketKeys().size());
        int validBucketCount = 0;
        for (String bucketKey : bucketWindow.bucketKeys()) {
            int totalPostings = totalByBucket.getOrDefault(bucketKey, 0);
            if (totalPostings > 0) {
                validBucketCount++;
            }
            boolean lowSample = totalPostings > 0 && totalPostings < lowSampleThreshold;
            buckets.add(new TrendBucketDto(bucketKey, totalPostings, lowSample));
        }

        boolean sufficientData = validBucketCount >= featureGateProperties.trendsMinMonths();

        List<Skill> selectedSkills;
        if (!explicitSkills.isEmpty()) {
            selectedSkills = explicitSkills;
        } else if (validBucketCount == 0) {
            List<Long> fallbackIds = resolveFallbackTopSkillsFromSnapshot(role.name(), effectiveReqType);
            selectedSkills = fallbackIds.isEmpty() ? List.of() : loadSkillsInOrder(fallbackIds);
        } else {
            selectedSkills = resolveDefaultTopSkills(role.name(), effectiveReqType, windowStartParam, windowEndParam);
        }

        Map<Long, Map<String, Integer>> countsBySkillAndBucket =
                (selectedSkills.isEmpty() || validBucketCount == 0)
                        ? Map.of()
                        : loadSkillCountsByBucket(
                                role.name(),
                                effectiveReqType,
                                bucketExpr,
                                windowStartParam,
                                windowEndParam,
                                selectedSkills.stream().map(Skill::getId).toList()
                        );

        List<TrendSeriesDto> series = new ArrayList<>(selectedSkills.size());
        for (Skill skill : selectedSkills) {
            Map<String, Integer> bucketCounts = countsBySkillAndBucket.getOrDefault(skill.getId(), Map.of());
            List<TrendPointDto> points = new ArrayList<>(buckets.size());
            BigDecimal previousValidPct = null;

            for (TrendBucketDto bucket : buckets) {
                if (bucket.totalPostings() == 0) {
                    points.add(new TrendPointDto(bucket.bucketKey(), 0, null, null));
                    continue;
                }
                int postingCount = bucketCounts.getOrDefault(bucket.bucketKey(), 0);
                BigDecimal percentage = pct(postingCount, bucket.totalPostings());
                BigDecimal delta = previousValidPct != null
                        ? percentage.subtract(previousValidPct).setScale(2, RoundingMode.HALF_UP)
                        : null;
                previousValidPct = percentage;
                points.add(new TrendPointDto(bucket.bucketKey(), postingCount, percentage, delta));
            }

            series.add(new TrendSeriesDto(
                    skill.getId(),
                    skill.getCanonicalName(),
                    skill.getItemType(),
                    points
            ));
        }

        return new DemandTrendsResponse(
                role.name(),
                role.getDisplayName(),
                effectiveGranularity,
                effectiveReqType,
                bucketWindow.windowMonths(),
                validBucketCount,
                sufficientData,
                buckets,
                series
        );
    }

    private List<Long> parseSkillIds(String rawSkillIds) {
        if (rawSkillIds == null || rawSkillIds.isBlank()) {
            return List.of();
        }
        String[] parts = rawSkillIds.split(",", -1);
        Set<Long> uniqueIds = new LinkedHashSet<>();
        for (String part : parts) {
            String trimmed = part.trim();
            if (trimmed.isEmpty()) {
                throw new InvalidRequestException("skillIds contains an empty item.");
            }
            long id;
            try {
                id = Long.parseLong(trimmed);
            } catch (NumberFormatException ex) {
                throw new InvalidRequestException("Invalid skillId in skillIds: " + trimmed);
            }
            if (id <= 0) {
                throw new InvalidRequestException("skillId must be positive: " + trimmed);
            }
            uniqueIds.add(id);
        }
        if (uniqueIds.isEmpty() || uniqueIds.size() > MAX_SELECTED_SKILLS) {
            throw new InvalidRequestException(
                    "skillIds must contain between 1 and " + MAX_SELECTED_SKILLS + " distinct skill IDs."
            );
        }
        return new ArrayList<>(uniqueIds);
    }

    private List<Skill> loadSkillsInOrder(List<Long> skillIds) {
        Map<Long, Skill> byId = skillRepository.findAllById(skillIds).stream()
                .collect(Collectors.toMap(Skill::getId, Function.identity()));
        List<Skill> ordered = new ArrayList<>(skillIds.size());
        for (Long id : skillIds) {
            Skill skill = byId.get(id);
            if (skill == null) {
                throw new ResourceNotFoundException("Unknown skillId: " + id);
            }
            ordered.add(skill);
        }
        return ordered;
    }

    private BucketWindow buildBucketWindow(Instant windowEnd, TrendGranularity granularity) {
        ZonedDateTime endKst = windowEnd.atZone(AnalyticsWindowSupport.KST);
        if (granularity == TrendGranularity.MONTH) {
            YearMonth endMonth = YearMonth.from(endKst);
            YearMonth firstMonth = endMonth.minusMonths(MONTH_BUCKET_COUNT - 1L);
            List<String> keys = new ArrayList<>(MONTH_BUCKET_COUNT);
            for (int i = 0; i < MONTH_BUCKET_COUNT; i++) {
                keys.add(firstMonth.plusMonths(i).toString());
            }
            Instant firstStart = firstMonth.atDay(1).atStartOfDay(AnalyticsWindowSupport.KST).toInstant();
            return new BucketWindow(MONTH_BUCKET_COUNT, firstStart, keys);
        }

        int endQuarterIndex = endKst.getYear() * 4 + ((endKst.getMonthValue() - 1) / 3);
        int firstQuarterIndex = endQuarterIndex - (QUARTER_BUCKET_COUNT - 1);
        List<String> keys = new ArrayList<>(QUARTER_BUCKET_COUNT);
        for (int i = 0; i < QUARTER_BUCKET_COUNT; i++) {
            int qIdx = firstQuarterIndex + i;
            int year = Math.floorDiv(qIdx, 4);
            int quarter = Math.floorMod(qIdx, 4) + 1;
            keys.add(String.format("%04d-Q%d", year, quarter));
        }
        int firstYear = Math.floorDiv(firstQuarterIndex, 4);
        int firstQuarter = Math.floorMod(firstQuarterIndex, 4) + 1;
        LocalDate firstDate = LocalDate.of(firstYear, (firstQuarter - 1) * 3 + 1, 1);
        Instant firstStart = firstDate.atStartOfDay(AnalyticsWindowSupport.KST).toInstant();
        return new BucketWindow(QUARTER_WINDOW_MONTHS, firstStart, keys);
    }

    private Map<String, Integer> loadTotalPostingsByBucket(
            String roleCode,
            String bucketExpr,
            OffsetDateTime windowStartParam,
            OffsetDateTime windowEndParam
    ) {
        String sql = """
                SELECT
                    %s AS bucket_key,
                    COUNT(*) AS total_postings
                FROM job_postings p
                WHERE p.job_domain = 'IT'
                  AND p.extraction_status = 'EXTRACTED'
                  AND COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') = :roleCode
                  AND p.aggregation_base_at >= :windowStart
                  AND p.aggregation_base_at <= :windowEnd
                GROUP BY bucket_key
                """.formatted(bucketExpr);

        Map<String, Integer> result = new HashMap<>();
        jdbcClient.sql(sql)
                .param("roleCode", roleCode)
                .param("windowStart", windowStartParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", windowEndParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .query((rs, rowNum) -> Map.entry(rs.getString("bucket_key"), rs.getInt("total_postings")))
                .list()
                .forEach(entry -> result.put(entry.getKey(), entry.getValue()));
        return result;
    }

    private List<Skill> resolveDefaultTopSkills(
            String roleCode,
            RequirementTypeFilter requirementType,
            OffsetDateTime windowStartParam,
            OffsetDateTime windowEndParam
    ) {
        String reqFilter = requirementType == RequirementTypeFilter.ALL
                ? ""
                : "AND jr.requirement_type = :reqType";
        String sql = """
                SELECT jr.skill_id
                FROM job_postings p
                JOIN job_requirements jr ON jr.posting_id = p.id
                JOIN skills s ON s.id = jr.skill_id
                WHERE p.job_domain = 'IT'
                  AND p.extraction_status = 'EXTRACTED'
                  AND COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') = :roleCode
                  AND p.aggregation_base_at >= :windowStart
                  AND p.aggregation_base_at <= :windowEnd
                  %s
                GROUP BY jr.skill_id, s.canonical_name
                ORDER BY
                    COUNT(DISTINCT p.id) DESC,
                    COUNT(DISTINCT p.id) FILTER (WHERE jr.requirement_type = 'REQUIRED') DESC,
                    LOWER(s.canonical_name) ASC,
                    jr.skill_id ASC
                LIMIT :limit
                """.formatted(reqFilter);

        JdbcClient.StatementSpec spec = jdbcClient.sql(sql)
                .param("roleCode", roleCode)
                .param("windowStart", windowStartParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", windowEndParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("limit", DEFAULT_TOP_SKILL_LIMIT);
        if (requirementType != RequirementTypeFilter.ALL) {
            spec = spec.param("reqType", requirementType.name());
        }

        List<Long> topIds = spec.query(Long.class).list();
        if (topIds.isEmpty()) {
            topIds = resolveFallbackTopSkillsFromSnapshot(roleCode, requirementType);
        }
        if (topIds.isEmpty()) {
            return List.of();
        }
        return loadSkillsInOrder(topIds);
    }

    private List<Long> resolveFallbackTopSkillsFromSnapshot(
            String roleCode,
            RequirementTypeFilter requirementType
    ) {
        String countColumn = switch (requirementType) {
            case ALL -> "d.total_count";
            case REQUIRED -> "d.required_count";
            case PREFERRED -> "d.preferred_count";
        };
        String sql = """
                SELECT d.skill_id
                FROM role_item_demand_snapshots d
                JOIN skills s ON s.id = d.skill_id
                WHERE d.role_code = :roleCode
                  AND %s > 0
                ORDER BY %s DESC, d.required_count DESC, LOWER(s.canonical_name) ASC, d.skill_id ASC
                LIMIT :limit
                """.formatted(countColumn, countColumn);

        return jdbcClient.sql(sql)
                .param("roleCode", roleCode)
                .param("limit", DEFAULT_TOP_SKILL_LIMIT)
                .query(Long.class)
                .list();
    }

    private Map<Long, Map<String, Integer>> loadSkillCountsByBucket(
            String roleCode,
            RequirementTypeFilter requirementType,
            String bucketExpr,
            OffsetDateTime windowStartParam,
            OffsetDateTime windowEndParam,
            List<Long> skillIds
    ) {
        String reqFilter = requirementType == RequirementTypeFilter.ALL
                ? ""
                : "AND jr.requirement_type = :reqType";
        String sql = """
                SELECT
                    jr.skill_id,
                    %s AS bucket_key,
                    COUNT(DISTINCT p.id) AS posting_count
                FROM job_postings p
                JOIN job_requirements jr ON jr.posting_id = p.id
                WHERE p.job_domain = 'IT'
                  AND p.extraction_status = 'EXTRACTED'
                  AND COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') = :roleCode
                  AND p.aggregation_base_at >= :windowStart
                  AND p.aggregation_base_at <= :windowEnd
                  AND jr.skill_id IN (:skillIds)
                  %s
                GROUP BY jr.skill_id, bucket_key
                """.formatted(bucketExpr, reqFilter);

        JdbcClient.StatementSpec spec = jdbcClient.sql(sql)
                .param("roleCode", roleCode)
                .param("windowStart", windowStartParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", windowEndParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("skillIds", skillIds);
        if (requirementType != RequirementTypeFilter.ALL) {
            spec = spec.param("reqType", requirementType.name());
        }

        Map<Long, Map<String, Integer>> map = new LinkedHashMap<>();
        spec.query((rs, rowNum) -> new SkillBucketRow(
                rs.getLong("skill_id"),
                rs.getString("bucket_key"),
                rs.getInt("posting_count")
        )).list().forEach(row ->
                map.computeIfAbsent(row.skillId(), k -> new HashMap<>())
                        .put(row.bucketKey(), row.postingCount())
        );
        return map;
    }

    private static BigDecimal pct(int numerator, int denominator) {
        return BigDecimal.valueOf((long) numerator * 100L)
                .divide(BigDecimal.valueOf(denominator), 2, RoundingMode.HALF_UP);
    }

    private record BucketWindow(int windowMonths, Instant firstBucketStart, List<String> bucketKeys) {
    }

    private record SkillBucketRow(long skillId, String bucketKey, int postingCount) {
    }
}
