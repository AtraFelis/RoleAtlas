package com.roleatlas.api.service;

import com.roleatlas.aggregation.config.AggregationProperties;
import com.roleatlas.api.config.FeatureGateProperties;
import com.roleatlas.api.dto.ExperienceGapResponse;
import com.roleatlas.api.dto.ExperienceGapResponse.ExperienceGapItemDto;
import com.roleatlas.api.dto.ExperienceGapResponse.GapTag;
import com.roleatlas.api.dto.ExperienceGapResponse.RuleSummaryDto;
import com.roleatlas.api.dto.RequirementTypeFilter;
import com.roleatlas.common.RoleCategoryCode;
import com.roleatlas.common.SkillItemType;
import com.roleatlas.posting.domain.RoleSummarySnapshot;
import com.roleatlas.posting.repository.RoleSummarySnapshotRepository;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.List;

@Service
@Transactional(readOnly = true)
public class ExperienceGapQueryService {

    private static final BigDecimal GAP_THRESHOLD = new BigDecimal("15.00");
    private static final BigDecimal NEG_GAP_THRESHOLD = new BigDecimal("-15.00");
    private static final BigDecimal COMMON_CORE_THRESHOLD = new BigDecimal("25.00");

    private static final String NO_SIGNIFICANT_GAP_SUMMARY =
            "신입·주니어와 경력 간 ±15%p 이상 뚜렷한 격차가 확인된 항목이 없습니다";

    private static final Comparator<ExperienceGapItemDto> ITEM_DISPLAY_ORDER =
            Comparator.comparing((ExperienceGapItemDto item) -> item.gapPctPoints().abs()).reversed()
                    .thenComparing(
                            Comparator.comparing((ExperienceGapItemDto item) ->
                                    item.entryJuniorPct().add(item.experiencedPct())).reversed()
                    )
                    .thenComparing(ExperienceGapItemDto::canonicalName, String.CASE_INSENSITIVE_ORDER)
                    .thenComparingLong(ExperienceGapItemDto::skillId);

    private static final Comparator<ExperienceGapItemDto> COMMON_CORE_HIGHLIGHT_ORDER =
            Comparator.comparing((ExperienceGapItemDto item) ->
                            item.entryJuniorPct().add(item.experiencedPct())).reversed()
                    .thenComparing(ExperienceGapItemDto::canonicalName, String.CASE_INSENSITIVE_ORDER)
                    .thenComparingLong(ExperienceGapItemDto::skillId);

    private static final Comparator<ExperienceGapItemDto> EXPERIENCED_KEY_HIGHLIGHT_ORDER =
            Comparator.comparing(ExperienceGapItemDto::gapPctPoints).reversed()
                    .thenComparing(Comparator.comparing(ExperienceGapItemDto::experiencedPct).reversed())
                    .thenComparing(ExperienceGapItemDto::canonicalName, String.CASE_INSENSITIVE_ORDER)
                    .thenComparingLong(ExperienceGapItemDto::skillId);

    private final RoleSummarySnapshotRepository summaryRepository;
    private final JdbcClient jdbcClient;
    private final AggregationProperties aggregationProperties;
    private final FeatureGateProperties featureGateProperties;
    private final AnalyticsWindowSupport windowSupport;

    public ExperienceGapQueryService(
            RoleSummarySnapshotRepository summaryRepository,
            JdbcClient jdbcClient,
            AggregationProperties aggregationProperties,
            FeatureGateProperties featureGateProperties,
            AnalyticsWindowSupport windowSupport
    ) {
        this.summaryRepository = summaryRepository;
        this.jdbcClient = jdbcClient;
        this.aggregationProperties = aggregationProperties;
        this.featureGateProperties = featureGateProperties;
        this.windowSupport = windowSupport;
    }

    public ExperienceGapResponse getExperienceGap(
            String rawRoleCode,
            RequirementTypeFilter requirementType
    ) {
        RoleCategoryCode role = RoleDashboardQueryService.parseRoleCode(rawRoleCode);
        RequirementTypeFilter effectiveType = requirementType != null ? requirementType : RequirementTypeFilter.ALL;
        int minPerGroup = featureGateProperties.experienceGapMinPerGroup();

        RoleSummarySnapshot summary = summaryRepository.findById(role.name()).orElse(null);
        Instant windowEnd = summary != null && summary.getComputedAt() != null
                ? summary.getComputedAt()
                : windowSupport.resolveWindowEnd();
        Instant windowStart = windowSupport.windowStart(windowEnd, aggregationProperties.windowMonths());
        OffsetDateTime windowStartParam = OffsetDateTime.ofInstant(windowStart, ZoneOffset.UTC);
        OffsetDateTime windowEndParam = OffsetDateTime.ofInstant(windowEnd, ZoneOffset.UTC);

        GroupCounts counts = fetchGroupCounts(role, windowStartParam, windowEndParam);
        boolean sufficientSample = counts.entryJuniorPostings() >= minPerGroup
                && counts.experiencedPostings() >= minPerGroup;

        if (!sufficientSample) {
            RuleSummaryDto insufficientSummary = new RuleSummaryDto(
                    List.of(),
                    List.of(),
                    "신입·주니어와 경력 각 " + minPerGroup + "건 이상 표본이 축적되면 연차별 격차 요약을 제공합니다."
            );
            return new ExperienceGapResponse(
                    role.name(),
                    role.getDisplayName(),
                    effectiveType,
                    counts.entryJuniorPostings(),
                    counts.experiencedPostings(),
                    counts.unspecifiedExcludedCount(),
                    minPerGroup,
                    false,
                    insufficientSummary,
                    List.of()
            );
        }

        List<ExperienceGapItemDto> items = fetchGapItems(
                role,
                effectiveType,
                windowStartParam,
                windowEndParam,
                counts.entryJuniorPostings(),
                counts.experiencedPostings()
        );
        RuleSummaryDto ruleSummary = buildRuleSummary(items);

        return new ExperienceGapResponse(
                role.name(),
                role.getDisplayName(),
                effectiveType,
                counts.entryJuniorPostings(),
                counts.experiencedPostings(),
                counts.unspecifiedExcludedCount(),
                minPerGroup,
                true,
                ruleSummary,
                items
        );
    }

    private GroupCounts fetchGroupCounts(
            RoleCategoryCode role,
            OffsetDateTime windowStartParam,
            OffsetDateTime windowEndParam
    ) {
        String sql = """
                SELECT
                    COUNT(*) FILTER (WHERE p.seniority_level IN ('ENTRY_INTERN', 'JUNIOR')) AS entry_junior_count,
                    COUNT(*) FILTER (WHERE p.seniority_level = 'EXPERIENCED') AS experienced_count,
                    COUNT(*) FILTER (WHERE p.seniority_level = 'UNSPECIFIED') AS unspecified_count
                FROM job_postings p
                WHERE p.job_domain = 'IT'
                  AND p.extraction_status = 'EXTRACTED'
                  AND COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') = :roleCode
                  AND p.aggregation_base_at >= :windowStart
                  AND p.aggregation_base_at <= :windowEnd
                """;
        return jdbcClient.sql(sql)
                .param("roleCode", role.name())
                .param("windowStart", windowStartParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", windowEndParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .query((rs, rowNum) -> new GroupCounts(
                        rs.getInt("entry_junior_count"),
                        rs.getInt("experienced_count"),
                        rs.getInt("unspecified_count")
                ))
                .single();
    }

    private List<ExperienceGapItemDto> fetchGapItems(
            RoleCategoryCode role,
            RequirementTypeFilter requirementType,
            OffsetDateTime windowStartParam,
            OffsetDateTime windowEndParam,
            int entryJuniorPostings,
            int experiencedPostings
    ) {
        StringBuilder sql = new StringBuilder("""
                SELECT
                    jr.skill_id,
                    s.canonical_name,
                    jr.item_type,
                    COUNT(DISTINCT p.id) FILTER (WHERE p.seniority_level IN ('ENTRY_INTERN', 'JUNIOR')) AS entry_junior_count,
                    COUNT(DISTINCT p.id) FILTER (WHERE p.seniority_level = 'EXPERIENCED') AS experienced_count
                FROM job_postings p
                JOIN job_requirements jr ON jr.posting_id = p.id
                JOIN skills s ON s.id = jr.skill_id
                WHERE p.job_domain = 'IT'
                  AND p.extraction_status = 'EXTRACTED'
                  AND COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') = :roleCode
                  AND p.seniority_level IN ('ENTRY_INTERN', 'JUNIOR', 'EXPERIENCED')
                  AND p.aggregation_base_at >= :windowStart
                  AND p.aggregation_base_at <= :windowEnd
                """);

        if (requirementType != RequirementTypeFilter.ALL) {
            sql.append("  AND jr.requirement_type = :requirementType\n");
        }
        sql.append("""
                GROUP BY jr.skill_id, s.canonical_name, jr.item_type
                HAVING COUNT(DISTINCT p.id) > 0
                """);

        JdbcClient.StatementSpec spec = jdbcClient.sql(sql.toString())
                .param("roleCode", role.name())
                .param("windowStart", windowStartParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", windowEndParam, Types.TIMESTAMP_WITH_TIMEZONE);
        if (requirementType != RequirementTypeFilter.ALL) {
            spec = spec.param("requirementType", requirementType.name());
        }

        List<ExperienceGapItemDto> items = spec.query((rs, rowNum) -> {
            int entryCount = rs.getInt("entry_junior_count");
            int expCount = rs.getInt("experienced_count");
            BigDecimal entryPct = pct(entryCount, entryJuniorPostings);
            BigDecimal expPct = pct(expCount, experiencedPostings);
            BigDecimal gapPctPoints = expPct.subtract(entryPct).setScale(2, RoundingMode.HALF_UP);
            GapTag gapTag = classifyGapTag(entryPct, expPct, gapPctPoints);
            return new ExperienceGapItemDto(
                    rs.getLong("skill_id"),
                    rs.getString("canonical_name"),
                    SkillItemType.valueOf(rs.getString("item_type")),
                    entryCount,
                    entryPct,
                    expCount,
                    expPct,
                    gapPctPoints,
                    gapTag
            );
        }).list();

        return items.stream()
                .sorted(ITEM_DISPLAY_ORDER)
                .toList();
    }

    private static GapTag classifyGapTag(
            BigDecimal entryJuniorPct,
            BigDecimal experiencedPct,
            BigDecimal gapPctPoints
    ) {
        if (gapPctPoints.compareTo(GAP_THRESHOLD) >= 0) {
            return GapTag.EXPERIENCED_KEY;
        }
        if (gapPctPoints.compareTo(NEG_GAP_THRESHOLD) <= 0) {
            return GapTag.ENTRY_HIGHER;
        }
        if (entryJuniorPct.compareTo(COMMON_CORE_THRESHOLD) >= 0
                && experiencedPct.compareTo(COMMON_CORE_THRESHOLD) >= 0) {
            return GapTag.COMMON_CORE;
        }
        return GapTag.NEUTRAL;
    }

    private static RuleSummaryDto buildRuleSummary(List<ExperienceGapItemDto> items) {
        List<String> commonHighlights = items.stream()
                .filter(item -> item.gapTag() == GapTag.COMMON_CORE)
                .sorted(COMMON_CORE_HIGHLIGHT_ORDER)
                .limit(2)
                .map(ExperienceGapItemDto::canonicalName)
                .toList();

        List<String> expHighlights = items.stream()
                .filter(item -> item.gapTag() == GapTag.EXPERIENCED_KEY)
                .sorted(EXPERIENCED_KEY_HIGHLIGHT_ORDER)
                .limit(2)
                .map(ExperienceGapItemDto::canonicalName)
                .toList();

        List<String> entryHigherHighlights = items.stream()
                .filter(item -> item.gapTag() == GapTag.ENTRY_HIGHER)
                .sorted(Comparator.comparing(ExperienceGapItemDto::gapPctPoints)
                        .thenComparing(ExperienceGapItemDto::canonicalName, String.CASE_INSENSITIVE_ORDER))
                .limit(2)
                .map(ExperienceGapItemDto::canonicalName)
                .toList();

        String summaryText;
        if (!commonHighlights.isEmpty() && !expHighlights.isEmpty()) {
            summaryText = "공통 핵심 역량은 " + String.join(", ", commonHighlights)
                    + "이며, 경력직에서는 " + String.join(", ", expHighlights)
                    + " 요구 비중이 +15%p 이상 크게 높아집니다.";
        } else if (!commonHighlights.isEmpty()) {
            summaryText = "신입·주니어와 경력 모두에서 " + String.join(", ", commonHighlights)
                    + " 역량이 공통 핵심으로 요구됩니다.";
        } else if (!expHighlights.isEmpty()) {
            summaryText = "경력직에서는 " + String.join(", ", expHighlights)
                    + " 요구 비중이 신입·주니어 대비 +15%p 이상 크게 높아집니다.";
        } else if (!entryHigherHighlights.isEmpty()) {
            summaryText = "신입·주니어 공고에서는 " + String.join(", ", entryHigherHighlights)
                    + " 요구 비중이 경력 대비 15%p 이상 높게 나타납니다.";
        } else {
            summaryText = NO_SIGNIFICANT_GAP_SUMMARY;
        }

        return new RuleSummaryDto(commonHighlights, expHighlights, summaryText);
    }

    private static BigDecimal pct(int numerator, int denominator) {
        return BigDecimal.valueOf((long) numerator * 100L)
                .divide(BigDecimal.valueOf(denominator), 2, RoundingMode.HALF_UP);
    }

    private record GroupCounts(
            int entryJuniorPostings,
            int experiencedPostings,
            int unspecifiedExcludedCount
    ) {
    }
}
