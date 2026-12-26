package com.roleatlas.api.service;

import com.roleatlas.aggregation.config.AggregationProperties;
import com.roleatlas.api.config.FeatureGateProperties;
import com.roleatlas.api.dto.DemandItemDto;
import com.roleatlas.api.dto.PersonalGapRequest;
import com.roleatlas.api.dto.PersonalGapResponse;
import com.roleatlas.api.dto.PersonalGapResponse.CoOccurringSkillDto;
import com.roleatlas.api.dto.PersonalGapResponse.CrossRoleMatchDto;
import com.roleatlas.api.dto.PersonalGapResponse.PersonalGapItemDto;
import com.roleatlas.api.dto.PersonalGapResponse.RecommendationDto;
import com.roleatlas.api.dto.RequirementTypeFilter;
import com.roleatlas.api.dto.RoleDemandResponse;
import com.roleatlas.api.dto.SeniorityFilter;
import com.roleatlas.api.exception.InvalidRequestException;
import com.roleatlas.api.service.SkillLearningGuideCatalog.ResolvedTip;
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
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class PersonalGapAnalysisService {

    private static final int TOP_RECOMMENDATION_LIMIT = 3;
    private static final int TOP_CO_OCCURRING_LIMIT = 3;
    private static final BigDecimal STAGE_1_MIN_REQUIRED_PCT = new BigDecimal("25.0");
    private static final BigDecimal STAGE_2_MIN_APPEARANCE_PCT = new BigDecimal("20.0");
    private static final BigDecimal HUNDRED = new BigDecimal("100");
    private static final BigDecimal ZERO_ONE_DECIMAL = new BigDecimal("0.0");
    private static final BigDecimal HUNDRED_ONE_DECIMAL = new BigDecimal("100.0");
    private static final BigDecimal MISSING_NUM_SENTINEL = new BigDecimal("-1");

    private static final Comparator<PersonalGapItemDto> MISSING_PRIORITY_ORDER =
            Comparator.comparing((PersonalGapItemDto item) -> nullSafePct(item.requiredPct())).reversed()
                    .thenComparing(Comparator.comparing((PersonalGapItemDto item) -> nullSafePct(item.percentage())).reversed())
                    .thenComparing(Comparator.comparingInt(PersonalGapItemDto::postingCount).reversed())
                    .thenComparing(PersonalGapItemDto::canonicalName, String.CASE_INSENSITIVE_ORDER)
                    .thenComparingLong(PersonalGapItemDto::skillId);

    private static final Comparator<PersonalGapItemDto> MATCHED_ORDER =
            Comparator.comparing((PersonalGapItemDto item) -> nullSafePct(item.percentage())).reversed()
                    .thenComparing(Comparator.comparingInt(PersonalGapItemDto::postingCount).reversed())
                    .thenComparing(Comparator.comparing((PersonalGapItemDto item) -> nullSafePct(item.requiredPct())).reversed())
                    .thenComparing(PersonalGapItemDto::canonicalName, String.CASE_INSENSITIVE_ORDER)
                    .thenComparingLong(PersonalGapItemDto::skillId);

    private final RoleDashboardQueryService dashboardQueryService;
    private final RoleSummarySnapshotRepository summaryRepository;
    private final JdbcClient jdbcClient;
    private final AggregationProperties aggregationProperties;
    private final FeatureGateProperties featureGateProperties;
    private final AnalyticsWindowSupport windowSupport;
    private final SkillLearningGuideCatalog learningGuideCatalog;

    public PersonalGapAnalysisService(
            RoleDashboardQueryService dashboardQueryService,
            RoleSummarySnapshotRepository summaryRepository,
            JdbcClient jdbcClient,
            AggregationProperties aggregationProperties,
            FeatureGateProperties featureGateProperties,
            AnalyticsWindowSupport windowSupport,
            SkillLearningGuideCatalog learningGuideCatalog
    ) {
        this.dashboardQueryService = dashboardQueryService;
        this.summaryRepository = summaryRepository;
        this.jdbcClient = jdbcClient;
        this.aggregationProperties = aggregationProperties;
        this.featureGateProperties = featureGateProperties;
        this.windowSupport = windowSupport;
        this.learningGuideCatalog = learningGuideCatalog;
    }

    public PersonalGapResponse analyze(PersonalGapRequest request) {
        if (request.targetRoleCode() == null || request.targetRoleCode().isBlank()) {
            throw new InvalidRequestException("targetRoleCode must not be blank.");
        }
        SeniorityFilter seniority = SeniorityFilter.fromParam(request.seniority());
        RoleCategoryCode targetRole = RoleDashboardQueryService.parseRoleCode(
                request.targetRoleCode().trim().toUpperCase(Locale.ROOT)
        );

        Set<Long> ownedSkillIds = sanitizeOwnedSkillIds(request.ownedSkillIds());

        RoleDemandResponse targetDemand = dashboardQueryService.getRoleDemand(
                targetRole.name(),
                RequirementTypeFilter.ALL,
                seniority
        );

        int totalPostings = targetDemand.totalPostings();

        List<PersonalGapItemDto> matchedTechStacks = new ArrayList<>();
        List<PersonalGapItemDto> missingTechStacks = new ArrayList<>();
        partitionItems(
                targetDemand.techStacks(),
                SkillItemType.TECH_STACK,
                totalPostings,
                ownedSkillIds,
                matchedTechStacks,
                missingTechStacks
        );

        List<PersonalGapItemDto> matchedCompetencies = new ArrayList<>();
        List<PersonalGapItemDto> missingCompetencies = new ArrayList<>();
        partitionItems(
                targetDemand.competencies(),
                SkillItemType.COMPETENCY,
                totalPostings,
                ownedSkillIds,
                matchedCompetencies,
                missingCompetencies
        );

        matchedTechStacks.sort(MATCHED_ORDER);
        missingTechStacks.sort(MISSING_PRIORITY_ORDER);
        matchedCompetencies.sort(MATCHED_ORDER);
        missingCompetencies.sort(MISSING_PRIORITY_ORDER);

        List<RecommendationDto> topRecommendations = buildTopRecommendations(
                targetRole,
                targetDemand.roleName(),
                seniority,
                totalPostings,
                missingTechStacks,
                missingCompetencies
        );

        List<CrossRoleMatchDto> crossRoleMatches = buildCrossRoleMatches(
                targetRole,
                seniority,
                targetDemand,
                ownedSkillIds
        );

        return new PersonalGapResponse(
                targetDemand.roleCode(),
                targetDemand.roleName(),
                targetDemand.appliedSeniority(),
                totalPostings,
                targetDemand.excludedUnspecifiedCount(),
                targetDemand.lowSampleWarning(),
                List.copyOf(matchedTechStacks),
                List.copyOf(missingTechStacks),
                List.copyOf(matchedCompetencies),
                List.copyOf(missingCompetencies),
                List.copyOf(topRecommendations),
                List.copyOf(crossRoleMatches)
        );
    }

    private void partitionItems(
            List<DemandItemDto> source,
            SkillItemType itemType,
            int totalPostings,
            Set<Long> ownedSkillIds,
            List<PersonalGapItemDto> matchedOut,
            List<PersonalGapItemDto> missingOut
    ) {
        for (DemandItemDto item : source) {
            PersonalGapItemDto gapItem = new PersonalGapItemDto(
                    item.skillId(),
                    item.canonicalName(),
                    itemType,
                    item.postingCount(),
                    item.percentage(),
                    item.requiredCount(),
                    pct(item.requiredCount(), totalPostings),
                    item.preferredCount(),
                    pct(item.preferredCount(), totalPostings)
            );
            if (ownedSkillIds.contains(item.skillId())) {
                matchedOut.add(gapItem);
            } else {
                missingOut.add(gapItem);
            }
        }
    }

    private List<RecommendationDto> buildTopRecommendations(
            RoleCategoryCode targetRole,
            String targetRoleName,
            SeniorityFilter seniority,
            int totalPostings,
            List<PersonalGapItemDto> missingTechStacks,
            List<PersonalGapItemDto> missingCompetencies
    ) {
        if (totalPostings <= 0) {
            return List.of();
        }

        List<PersonalGapItemDto> combinedMissing = new ArrayList<>(
                missingTechStacks.size() + missingCompetencies.size()
        );
        combinedMissing.addAll(missingTechStacks);
        combinedMissing.addAll(missingCompetencies);
        combinedMissing.sort(MISSING_PRIORITY_ORDER);

        int limit = Math.min(TOP_RECOMMENDATION_LIMIT, combinedMissing.size());
        if (limit == 0) {
            return List.of();
        }
        List<PersonalGapItemDto> topCandidates = combinedMissing.subList(0, limit);

        int minBasePostings = featureGateProperties.associationMinBasePostings();
        List<Long> eligibleBaseSkillIds = topCandidates.stream()
                .filter(item -> item.postingCount() >= minBasePostings)
                .map(PersonalGapItemDto::skillId)
                .toList();

        Map<Long, List<CoOccurringSkillDto>> coOccurringBySkillId = eligibleBaseSkillIds.isEmpty()
                ? Map.of()
                : loadCoOccurringSkills(targetRole, seniority, eligibleBaseSkillIds);

        List<RecommendationDto> recommendations = new ArrayList<>(limit);
        for (int i = 0; i < topCandidates.size(); i++) {
            PersonalGapItemDto candidate = topCandidates.get(i);
            List<CoOccurringSkillDto> coSkills = coOccurringBySkillId.getOrDefault(candidate.skillId(), List.of());
            List<String> coSkillNames = coSkills.stream()
                    .map(CoOccurringSkillDto::canonicalName)
                    .toList();
            ResolvedTip resolvedTip = learningGuideCatalog.resolveTip(
                    candidate.canonicalName(),
                    targetRoleName,
                    candidate.percentage(),
                    coSkillNames
            );
            recommendations.add(new RecommendationDto(
                    i + 1,
                    candidate.skillId(),
                    candidate.canonicalName(),
                    candidate.itemType(),
                    resolveStageLabel(candidate),
                    candidate.percentage(),
                    candidate.requiredPct(),
                    candidate.preferredPct(),
                    candidate.postingCount(),
                    resolvedTip.actionTip(),
                    resolvedTip.tipSource(),
                    coSkills
            ));
        }
        return recommendations;
    }

    private Map<Long, List<CoOccurringSkillDto>> loadCoOccurringSkills(
            RoleCategoryCode targetRole,
            SeniorityFilter seniority,
            List<Long> baseSkillIds
    ) {
        RoleSummarySnapshot summary = summaryRepository.findById(targetRole.name()).orElse(null);
        if (summary == null || summary.getTotalPostings() == 0) {
            return Map.of();
        }

        Instant windowEnd = summary.getComputedAt();
        Instant windowStart = windowSupport.windowStart(windowEnd, aggregationProperties.windowMonths());
        OffsetDateTime windowStartParam = OffsetDateTime.ofInstant(windowStart, ZoneOffset.UTC);
        OffsetDateTime windowEndParam = OffsetDateTime.ofInstant(windowEnd, ZoneOffset.UTC);

        String seniorityClause = seniority != SeniorityFilter.ALL
                ? "AND p.seniority_level = :seniority"
                : "";

        String sql = """
                WITH eligible_postings AS (
                    SELECT p.id
                    FROM job_postings p
                    WHERE p.job_domain = 'IT'
                      AND p.extraction_status = 'EXTRACTED'
                      AND COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') = :roleCode
                      AND p.aggregation_base_at >= :windowStart
                      AND p.aggregation_base_at <= :windowEnd
                      %s
                ),
                base_postings AS (
                    SELECT DISTINCT jr.skill_id AS base_skill_id, jr.posting_id
                    FROM job_requirements jr
                    JOIN eligible_postings ep ON ep.id = jr.posting_id
                    WHERE jr.skill_id IN (:baseSkillIds)
                ),
                co_counts AS (
                    SELECT
                        bp.base_skill_id,
                        jr_co.skill_id AS co_skill_id,
                        s_co.canonical_name AS co_canonical_name,
                        COUNT(DISTINCT bp.posting_id) AS co_count
                    FROM base_postings bp
                    JOIN job_requirements jr_co
                      ON jr_co.posting_id = bp.posting_id
                     AND jr_co.skill_id <> bp.base_skill_id
                    JOIN skills s_co ON s_co.id = jr_co.skill_id
                    GROUP BY bp.base_skill_id, jr_co.skill_id, s_co.canonical_name
                ),
                ranked AS (
                    SELECT
                        base_skill_id,
                        co_skill_id,
                        co_canonical_name,
                        ROW_NUMBER() OVER (
                            PARTITION BY base_skill_id
                            ORDER BY co_count DESC, LOWER(co_canonical_name) ASC, co_skill_id ASC
                        ) AS rn
                    FROM co_counts
                )
                SELECT base_skill_id, co_skill_id, co_canonical_name
                FROM ranked
                WHERE rn <= :coLimit
                ORDER BY base_skill_id ASC, rn ASC
                """.formatted(seniorityClause);

        JdbcClient.StatementSpec spec = jdbcClient.sql(sql)
                .param("roleCode", targetRole.name())
                .param("windowStart", windowStartParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", windowEndParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("baseSkillIds", baseSkillIds)
                .param("coLimit", TOP_CO_OCCURRING_LIMIT);
        if (seniority != SeniorityFilter.ALL) {
            spec = spec.param("seniority", seniority.name());
        }

        Map<Long, List<CoOccurringSkillDto>> result = new LinkedHashMap<>();
        spec.query((rs, rowNum) -> new CoRow(
                rs.getLong("base_skill_id"),
                rs.getLong("co_skill_id"),
                rs.getString("co_canonical_name")
        )).list().forEach(row -> result
                .computeIfAbsent(row.baseSkillId(), k -> new ArrayList<>())
                .add(new CoOccurringSkillDto(row.coSkillId(), row.coCanonicalName())));

        Map<Long, List<CoOccurringSkillDto>> immutable = new LinkedHashMap<>();
        result.forEach((k, v) -> immutable.put(k, List.copyOf(v)));
        return immutable;
    }

    private List<CrossRoleMatchDto> buildCrossRoleMatches(
            RoleCategoryCode targetRole,
            SeniorityFilter seniority,
            RoleDemandResponse targetDemand,
            Set<Long> ownedSkillIds
    ) {
        RoleCategoryCode[] allRoles = RoleCategoryCode.values();
        List<IndexedCrossRoleMatch> matches = new ArrayList<>(allRoles.length);

        for (int ordinal = 0; ordinal < allRoles.length; ordinal++) {
            RoleCategoryCode role = allRoles[ordinal];
            RoleDemandResponse roleDemand = (role == targetRole && seniority == SeniorityFilter.ALL)
                    ? targetDemand
                    : dashboardQueryService.getRoleDemand(
                            role.name(),
                            RequirementTypeFilter.ALL,
                            SeniorityFilter.ALL
                    );

            List<DemandItemDto> allItems = new ArrayList<>(
                    roleDemand.techStacks().size() + roleDemand.competencies().size()
            );
            allItems.addAll(roleDemand.techStacks());
            allItems.addAll(roleDemand.competencies());

            int matchedCount = 0;
            BigDecimal totalWeight = BigDecimal.ZERO;
            BigDecimal ownedWeight = BigDecimal.ZERO;

            for (DemandItemDto item : allItems) {
                BigDecimal weight = item.percentage() != null ? item.percentage() : BigDecimal.ZERO;
                totalWeight = totalWeight.add(weight);
                if (ownedSkillIds.contains(item.skillId())) {
                    matchedCount++;
                    ownedWeight = ownedWeight.add(weight);
                }
            }

            BigDecimal weightedMatchPct = null;
            if (roleDemand.totalPostings() > 0 && totalWeight.compareTo(BigDecimal.ZERO) > 0) {
                BigDecimal raw = ownedWeight.multiply(HUNDRED)
                        .divide(totalWeight, 1, RoundingMode.HALF_UP);
                if (raw.compareTo(ZERO_ONE_DECIMAL) < 0) {
                    weightedMatchPct = ZERO_ONE_DECIMAL;
                } else if (raw.compareTo(HUNDRED_ONE_DECIMAL) > 0) {
                    weightedMatchPct = HUNDRED_ONE_DECIMAL;
                } else {
                    weightedMatchPct = raw;
                }
            }

            matches.add(new IndexedCrossRoleMatch(
                    ordinal,
                    new CrossRoleMatchDto(
                            role.name(),
                            role.getDisplayName(),
                            roleDemand.totalPostings(),
                            matchedCount,
                            allItems.size(),
                            weightedMatchPct
                    )
            ));
        }

        matches.sort(
                Comparator.comparing(
                                (IndexedCrossRoleMatch entry) -> entry.dto().weightedMatchPct(),
                                Comparator.nullsLast(Comparator.reverseOrder())
                        )
                        .thenComparing(Comparator.comparingInt((IndexedCrossRoleMatch entry) -> entry.dto().totalPostings()).reversed())
                        .thenComparingInt(IndexedCrossRoleMatch::ordinal)
        );

        return matches.stream().map(IndexedCrossRoleMatch::dto).toList();
    }

    static String resolveStageLabel(PersonalGapItemDto item) {
        BigDecimal requiredPct = item.requiredPct() != null ? item.requiredPct() : BigDecimal.ZERO;
        BigDecimal preferredPct = item.preferredPct() != null ? item.preferredPct() : BigDecimal.ZERO;
        BigDecimal appearancePct = item.percentage() != null ? item.percentage() : BigDecimal.ZERO;

        if (requiredPct.compareTo(preferredPct) >= 0 && requiredPct.compareTo(STAGE_1_MIN_REQUIRED_PCT) >= 0) {
            return "1단계 · 필수 핵심";
        }
        if (requiredPct.compareTo(preferredPct) >= 0 || appearancePct.compareTo(STAGE_2_MIN_APPEARANCE_PCT) >= 0) {
            return "2단계 · 실무 확장";
        }
        return "3단계 · 심화·우대";
    }

    private static Set<Long> sanitizeOwnedSkillIds(List<Long> rawIds) {
        if (rawIds == null || rawIds.isEmpty()) {
            return Set.of();
        }
        return rawIds.stream()
                .filter(id -> id != null && id > 0)
                .collect(Collectors.toUnmodifiableSet());
    }

    private static BigDecimal pct(int numerator, int denominator) {
        if (denominator <= 0) {
            return null;
        }
        return BigDecimal.valueOf((long) numerator * 100L)
                .divide(BigDecimal.valueOf(denominator), 2, RoundingMode.HALF_UP);
    }

    private static BigDecimal nullSafePct(BigDecimal value) {
        return value != null ? value : MISSING_NUM_SENTINEL;
    }

    private record CoRow(long baseSkillId, long coSkillId, String coCanonicalName) {
    }

    private record IndexedCrossRoleMatch(int ordinal, CrossRoleMatchDto dto) {
    }
}
