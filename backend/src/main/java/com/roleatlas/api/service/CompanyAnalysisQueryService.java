package com.roleatlas.api.service;

import com.roleatlas.api.config.FeatureGateProperties;
import com.roleatlas.api.dto.CompanyAnalysisResponse;
import com.roleatlas.api.dto.CompanyAnalysisResponse.CompanySkillItemDto;
import com.roleatlas.api.dto.CompanyAnalysisResponse.RepeatBasis;
import com.roleatlas.api.dto.CompanyListResponse;
import com.roleatlas.api.dto.CompanyListResponse.CompanyRoleCountDto;
import com.roleatlas.api.dto.CompanyListResponse.CompanySummaryDto;
import com.roleatlas.api.dto.RequirementTypeFilter;
import com.roleatlas.api.exception.InvalidRequestException;
import com.roleatlas.api.exception.ResourceNotFoundException;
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
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional(readOnly = true)
public class CompanyAnalysisQueryService {

    private static final String ALL_ROLES_CODE = "ALL";
    private static final String ALL_ROLES_NAME = "전체 IT 직무";

    private static final Comparator<CompanySkillItemDto> SKILL_ITEM_ORDER =
            Comparator.comparingInt(CompanySkillItemDto::postingCount).reversed()
                    .thenComparing(Comparator.comparingInt(
                            (CompanySkillItemDto item) -> repeatBasisPriority(item.repeatBasis())).reversed())
                    .thenComparing(Comparator.comparingInt(CompanySkillItemDto::requiredCount).reversed())
                    .thenComparing(CompanySkillItemDto::canonicalName, String.CASE_INSENSITIVE_ORDER)
                    .thenComparingLong(CompanySkillItemDto::skillId);

    private final RoleSummarySnapshotRepository summaryRepository;
    private final JdbcClient jdbcClient;
    private final FeatureGateProperties featureGateProperties;
    private final AnalyticsWindowSupport windowSupport;

    public CompanyAnalysisQueryService(
            RoleSummarySnapshotRepository summaryRepository,
            JdbcClient jdbcClient,
            FeatureGateProperties featureGateProperties,
            AnalyticsWindowSupport windowSupport
    ) {
        this.summaryRepository = summaryRepository;
        this.jdbcClient = jdbcClient;
        this.featureGateProperties = featureGateProperties;
        this.windowSupport = windowSupport;
    }

    public CompanyListResponse listCompanies() {
        int windowMonths = featureGateProperties.companiesWindowMonths();
        Instant windowEnd = windowSupport.resolveWindowEnd();
        Instant windowStart = windowSupport.windowStart(windowEnd, windowMonths);
        OffsetDateTime windowStartParam = OffsetDateTime.ofInstant(windowStart, ZoneOffset.UTC);
        OffsetDateTime windowEndParam = OffsetDateTime.ofInstant(windowEnd, ZoneOffset.UTC);

        String companiesSql = """
                SELECT
                    p.company_name,
                    COUNT(*) AS total_postings,
                    MIN(to_char(p.aggregation_base_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM')) AS first_seen_month,
                    MAX(to_char(p.aggregation_base_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM')) AS last_seen_month
                FROM job_postings p
                WHERE p.job_domain = 'IT'
                  AND p.extraction_status = 'EXTRACTED'
                  AND p.aggregation_base_at >= :windowStart
                  AND p.aggregation_base_at <= :windowEnd
                GROUP BY p.company_name
                HAVING COUNT(*) >= 1
                ORDER BY COUNT(*) DESC, p.company_name ASC
                """;

        List<CompanySummaryRow> summaryRows = jdbcClient.sql(companiesSql)
                .param("windowStart", windowStartParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", windowEndParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .query((rs, rowNum) -> new CompanySummaryRow(
                        rs.getString("company_name"),
                        rs.getInt("total_postings"),
                        rs.getString("first_seen_month"),
                        rs.getString("last_seen_month")
                ))
                .list();

        if (summaryRows.isEmpty()) {
            return new CompanyListResponse(windowMonths, windowStart, windowEnd, List.of());
        }

        String roleCountsSql = """
                SELECT
                    p.company_name,
                    COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') AS role_code,
                    COUNT(*) AS posting_count
                FROM job_postings p
                WHERE p.job_domain = 'IT'
                  AND p.extraction_status = 'EXTRACTED'
                  AND p.aggregation_base_at >= :windowStart
                  AND p.aggregation_base_at <= :windowEnd
                GROUP BY p.company_name, COALESCE(NULLIF(p.role_category_code, ''), 'OTHER')
                ORDER BY COUNT(*) DESC, role_code ASC
                """;

        Map<String, List<CompanyRoleCountDto>> roleCountsByCompany = new HashMap<>();
        jdbcClient.sql(roleCountsSql)
                .param("windowStart", windowStartParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", windowEndParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .query((rs, rowNum) -> new CompanyRoleRow(
                        rs.getString("company_name"),
                        rs.getString("role_code"),
                        rs.getInt("posting_count")
                ))
                .list()
                .forEach(row -> roleCountsByCompany
                        .computeIfAbsent(row.companyName(), k -> new ArrayList<>())
                        .add(toRoleCountDto(row.roleCode(), row.postingCount())));

        List<CompanySummaryDto> companies = new ArrayList<>(summaryRows.size());
        for (CompanySummaryRow row : summaryRows) {
            companies.add(new CompanySummaryDto(
                    row.companyName(),
                    row.totalPostings(),
                    roleCountsByCompany.getOrDefault(row.companyName(), List.of()),
                    row.firstSeenMonth(),
                    row.lastSeenMonth()
            ));
        }

        return new CompanyListResponse(windowMonths, windowStart, windowEnd, companies);
    }

    public CompanyAnalysisResponse analyzeCompany(
            String rawCompanyName,
            String rawRoleCode,
            RequirementTypeFilter requirementType
    ) {
        if (rawCompanyName == null || rawCompanyName.isBlank()) {
            throw new InvalidRequestException("companyName must not be blank.");
        }
        String companyName = rawCompanyName.trim();
        RequirementTypeFilter effectiveReqType = requirementType != null ? requirementType : RequirementTypeFilter.ALL;

        RoleCategoryCode role = null;
        String responseRoleCode = ALL_ROLES_CODE;
        String responseRoleName = ALL_ROLES_NAME;
        if (rawRoleCode != null && !rawRoleCode.isBlank() && !ALL_ROLES_CODE.equalsIgnoreCase(rawRoleCode.trim())) {
            role = RoleDashboardQueryService.parseRoleCode(rawRoleCode);
            responseRoleCode = role.name();
            responseRoleName = role.getDisplayName();
        }

        int windowMonths = featureGateProperties.companiesWindowMonths();
        Instant windowEnd = resolveWindowEndForRole(role);
        Instant windowStart = windowSupport.windowStart(windowEnd, windowMonths);
        OffsetDateTime windowStartParam = OffsetDateTime.ofInstant(windowStart, ZoneOffset.UTC);
        OffsetDateTime windowEndParam = OffsetDateTime.ofInstant(windowEnd, ZoneOffset.UTC);

        List<CompanyRoleCountDto> availableRoles = loadAvailableRoles(companyName, windowStartParam, windowEndParam);
        if (availableRoles.isEmpty()) {
            throw new ResourceNotFoundException("Company not found in recent window: " + companyName);
        }

        ScopeStats scopeStats = loadScopeStats(companyName, role, windowStartParam, windowEndParam);
        if (scopeStats.totalPostings() == 0) {
            return new CompanyAnalysisResponse(
                    companyName,
                    responseRoleCode,
                    responseRoleName,
                    effectiveReqType,
                    windowMonths,
                    windowStart,
                    windowEnd,
                    0,
                    0,
                    false,
                    availableRoles,
                    List.of(),
                    List.of()
            );
        }

        boolean lowSampleWarning = scopeStats.totalPostings() > 0
                && scopeStats.totalPostings() < featureGateProperties.companiesMinPostings();

        List<SkillAggregationRow> rows = loadSkillAggregations(companyName, role, windowStartParam, windowEndParam);
        List<CompanySkillItemDto> techStacks = new ArrayList<>();
        List<CompanySkillItemDto> competencies = new ArrayList<>();

        for (SkillAggregationRow row : rows) {
            int postingCount = switch (effectiveReqType) {
                case ALL -> row.totalCount();
                case REQUIRED -> row.requiredCount();
                case PREFERRED -> row.preferredCount();
            };
            if (postingCount <= 0) {
                continue;
            }
            String rawMonths = switch (effectiveReqType) {
                case ALL -> row.allMonths();
                case REQUIRED -> row.requiredMonths();
                case PREFERRED -> row.preferredMonths();
            };
            List<String> activeMonths = parseSortedMonths(rawMonths);
            RepeatBasis repeatBasis = determineRepeatBasis(activeMonths.size(), postingCount);
            BigDecimal percentage = pct(postingCount, scopeStats.totalPostings());

            CompanySkillItemDto item = new CompanySkillItemDto(
                    row.skillId(),
                    row.canonicalName(),
                    postingCount,
                    percentage,
                    row.requiredCount(),
                    row.preferredCount(),
                    repeatBasis,
                    activeMonths
            );
            if (row.itemType() == SkillItemType.TECH_STACK) {
                techStacks.add(item);
            } else {
                competencies.add(item);
            }
        }

        techStacks.sort(SKILL_ITEM_ORDER);
        competencies.sort(SKILL_ITEM_ORDER);

        return new CompanyAnalysisResponse(
                companyName,
                responseRoleCode,
                responseRoleName,
                effectiveReqType,
                windowMonths,
                windowStart,
                windowEnd,
                scopeStats.totalPostings(),
                scopeStats.distinctMonths(),
                lowSampleWarning,
                availableRoles,
                techStacks,
                competencies
        );
    }

    private Instant resolveWindowEndForRole(RoleCategoryCode role) {
        if (role != null) {
            RoleSummarySnapshot summary = summaryRepository.findById(role.name()).orElse(null);
            if (summary != null && summary.getComputedAt() != null) {
                return summary.getComputedAt();
            }
        }
        return windowSupport.resolveWindowEnd();
    }

    private List<CompanyRoleCountDto> loadAvailableRoles(
            String companyName,
            OffsetDateTime windowStartParam,
            OffsetDateTime windowEndParam
    ) {
        String sql = """
                SELECT
                    COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') AS role_code,
                    COUNT(*) AS posting_count
                FROM job_postings p
                WHERE p.job_domain = 'IT'
                  AND p.extraction_status = 'EXTRACTED'
                  AND p.company_name = :companyName
                  AND p.aggregation_base_at >= :windowStart
                  AND p.aggregation_base_at <= :windowEnd
                GROUP BY COALESCE(NULLIF(p.role_category_code, ''), 'OTHER')
                ORDER BY COUNT(*) DESC, role_code ASC
                """;

        return jdbcClient.sql(sql)
                .param("companyName", companyName)
                .param("windowStart", windowStartParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", windowEndParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .query((rs, rowNum) -> toRoleCountDto(rs.getString("role_code"), rs.getInt("posting_count")))
                .list();
    }

    private ScopeStats loadScopeStats(
            String companyName,
            RoleCategoryCode role,
            OffsetDateTime windowStartParam,
            OffsetDateTime windowEndParam
    ) {
        String roleClause = role != null
                ? "AND COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') = :roleCode"
                : "";
        String sql = """
                SELECT
                    COUNT(*) AS total_postings,
                    COUNT(DISTINCT to_char(p.aggregation_base_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM')) AS distinct_months
                FROM job_postings p
                WHERE p.job_domain = 'IT'
                  AND p.extraction_status = 'EXTRACTED'
                  AND p.company_name = :companyName
                  AND p.aggregation_base_at >= :windowStart
                  AND p.aggregation_base_at <= :windowEnd
                  %s
                """.formatted(roleClause);

        JdbcClient.StatementSpec spec = jdbcClient.sql(sql)
                .param("companyName", companyName)
                .param("windowStart", windowStartParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", windowEndParam, Types.TIMESTAMP_WITH_TIMEZONE);
        if (role != null) {
            spec = spec.param("roleCode", role.name());
        }

        return spec.query((rs, rowNum) -> new ScopeStats(
                rs.getInt("total_postings"),
                rs.getInt("distinct_months")
        )).single();
    }

    private List<SkillAggregationRow> loadSkillAggregations(
            String companyName,
            RoleCategoryCode role,
            OffsetDateTime windowStartParam,
            OffsetDateTime windowEndParam
    ) {
        String roleClause = role != null
                ? "AND COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') = :roleCode"
                : "";
        String sql = """
                SELECT
                    jr.skill_id,
                    s.canonical_name,
                    jr.item_type,
                    COUNT(DISTINCT p.id) AS total_count,
                    COUNT(DISTINCT p.id) FILTER (WHERE jr.requirement_type = 'REQUIRED') AS required_count,
                    COUNT(DISTINCT p.id) FILTER (WHERE jr.requirement_type = 'PREFERRED') AS preferred_count,
                    STRING_AGG(DISTINCT to_char(p.aggregation_base_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM'), ',') AS all_months,
                    STRING_AGG(DISTINCT to_char(p.aggregation_base_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM'), ',')
                        FILTER (WHERE jr.requirement_type = 'REQUIRED') AS required_months,
                    STRING_AGG(DISTINCT to_char(p.aggregation_base_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM'), ',')
                        FILTER (WHERE jr.requirement_type = 'PREFERRED') AS preferred_months
                FROM job_postings p
                JOIN job_requirements jr ON jr.posting_id = p.id
                JOIN skills s ON s.id = jr.skill_id
                WHERE p.job_domain = 'IT'
                  AND p.extraction_status = 'EXTRACTED'
                  AND p.company_name = :companyName
                  AND p.aggregation_base_at >= :windowStart
                  AND p.aggregation_base_at <= :windowEnd
                  %s
                GROUP BY jr.skill_id, s.canonical_name, jr.item_type
                """.formatted(roleClause);

        JdbcClient.StatementSpec spec = jdbcClient.sql(sql)
                .param("companyName", companyName)
                .param("windowStart", windowStartParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", windowEndParam, Types.TIMESTAMP_WITH_TIMEZONE);
        if (role != null) {
            spec = spec.param("roleCode", role.name());
        }

        return spec.query((rs, rowNum) -> new SkillAggregationRow(
                rs.getLong("skill_id"),
                rs.getString("canonical_name"),
                SkillItemType.valueOf(rs.getString("item_type")),
                rs.getInt("total_count"),
                rs.getInt("required_count"),
                rs.getInt("preferred_count"),
                rs.getString("all_months"),
                rs.getString("required_months"),
                rs.getString("preferred_months")
        )).list();
    }

    private static CompanyRoleCountDto toRoleCountDto(String roleCode, int postingCount) {
        RoleCategoryCode parsed = parseRoleSafe(roleCode);
        return new CompanyRoleCountDto(parsed.name(), parsed.getDisplayName(), postingCount);
    }

    private static RoleCategoryCode parseRoleSafe(String roleCode) {
        if (roleCode == null || roleCode.isBlank()) {
            return RoleCategoryCode.OTHER;
        }
        for (RoleCategoryCode code : RoleCategoryCode.values()) {
            if (code.name().equals(roleCode)) {
                return code;
            }
        }
        return RoleCategoryCode.OTHER;
    }

    private static List<String> parseSortedMonths(String rawMonths) {
        if (rawMonths == null || rawMonths.isBlank()) {
            return List.of();
        }
        return Arrays.stream(rawMonths.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .distinct()
                .sorted()
                .toList();
    }

    private static RepeatBasis determineRepeatBasis(int distinctMonthCount, int postingCount) {
        if (distinctMonthCount >= 2) {
            return RepeatBasis.MULTI_MONTH;
        }
        if (postingCount >= 2) {
            return RepeatBasis.MULTI_POSTING;
        }
        return RepeatBasis.NONE;
    }

    private static int repeatBasisPriority(RepeatBasis basis) {
        return switch (basis) {
            case MULTI_MONTH -> 2;
            case MULTI_POSTING -> 1;
            case NONE -> 0;
        };
    }

    private static BigDecimal pct(int numerator, int denominator) {
        return BigDecimal.valueOf((long) numerator * 100L)
                .divide(BigDecimal.valueOf(denominator), 2, RoundingMode.HALF_UP);
    }

    private record CompanySummaryRow(
            String companyName,
            int totalPostings,
            String firstSeenMonth,
            String lastSeenMonth
    ) {
    }

    private record CompanyRoleRow(String companyName, String roleCode, int postingCount) {
    }

    private record ScopeStats(int totalPostings, int distinctMonths) {
    }

    private record SkillAggregationRow(
            long skillId,
            String canonicalName,
            SkillItemType itemType,
            int totalCount,
            int requiredCount,
            int preferredCount,
            String allMonths,
            String requiredMonths,
            String preferredMonths
    ) {
    }
}
