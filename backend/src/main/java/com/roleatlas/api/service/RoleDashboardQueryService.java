package com.roleatlas.api.service;

import com.roleatlas.aggregation.config.AggregationProperties;
import com.roleatlas.api.config.ApiProperties;
import com.roleatlas.api.dto.DemandItemDto;
import com.roleatlas.api.dto.RequirementTypeFilter;
import com.roleatlas.api.dto.RoleDemandResponse;
import com.roleatlas.api.dto.RoleSummaryItemDto;
import com.roleatlas.api.dto.RolesResponse;
import com.roleatlas.api.dto.SampleCompositionDto;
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
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class RoleDashboardQueryService {

    private static final Comparator<DemandItemDto> DEMAND_ITEM_ORDER =
            Comparator.comparingInt(DemandItemDto::postingCount).reversed()
                    .thenComparing(Comparator.comparingInt(DemandItemDto::requiredCount).reversed())
                    .thenComparing(DemandItemDto::canonicalName, String.CASE_INSENSITIVE_ORDER)
                    .thenComparingLong(DemandItemDto::skillId);

    private final RoleSummarySnapshotRepository summaryRepository;
    private final JdbcClient jdbcClient;
    private final ApiProperties apiProperties;
    private final AggregationProperties aggregationProperties;

    public RoleDashboardQueryService(
            RoleSummarySnapshotRepository summaryRepository,
            JdbcClient jdbcClient,
            ApiProperties apiProperties,
            AggregationProperties aggregationProperties
    ) {
        this.summaryRepository = summaryRepository;
        this.jdbcClient = jdbcClient;
        this.apiProperties = apiProperties;
        this.aggregationProperties = aggregationProperties;
    }

    public RolesResponse getRoles() {
        Map<String, RoleSummarySnapshot> byCode = summaryRepository.findAll().stream()
                .collect(Collectors.toMap(RoleSummarySnapshot::getRoleCode, Function.identity()));

        List<RoleSummaryItemDto> roles = new ArrayList<>();
        String bestPrimaryCode = null;
        int bestPrimaryCount = 0;
        int otherCount = 0;

        for (RoleCategoryCode role : RoleCategoryCode.values()) {
            RoleSummarySnapshot snapshot = byCode.get(role.name());
            int totalPostings = snapshot != null ? snapshot.getTotalPostings() : 0;
            roles.add(new RoleSummaryItemDto(role.name(), role.getDisplayName(), totalPostings));
            if (role == RoleCategoryCode.OTHER) {
                otherCount = totalPostings;
            } else if (totalPostings > bestPrimaryCount) {
                bestPrimaryCount = totalPostings;
                bestPrimaryCode = role.name();
            }
        }

        String defaultRoleCode;
        if (bestPrimaryCode != null) {
            defaultRoleCode = bestPrimaryCode;
        } else if (otherCount > 0) {
            defaultRoleCode = RoleCategoryCode.OTHER.name();
        } else {
            defaultRoleCode = RoleCategoryCode.BACKEND.name();
        }

        Instant lastCollectedAt = byCode.values().stream()
                .map(RoleSummarySnapshot::getLastCollectedAt)
                .filter(Objects::nonNull)
                .max(Instant::compareTo)
                .orElseGet(this::findLatestCollectedAtFallback);

        return new RolesResponse(
                defaultRoleCode,
                apiProperties.sourceScopeLabel(),
                aggregationProperties.windowMonths(),
                lastCollectedAt,
                roles
        );
    }

    public RoleDemandResponse getRoleDemand(String rawRoleCode, RequirementTypeFilter requirementType) {
        RoleCategoryCode role = parseRoleCode(rawRoleCode);
        RoleSummarySnapshot summary = summaryRepository.findById(role.name()).orElse(null);

        if (summary == null || summary.getTotalPostings() == 0) {
            Instant lastCollectedAt = summary != null && summary.getLastCollectedAt() != null
                    ? summary.getLastCollectedAt()
                    : findLatestCollectedAtFallback();
            int entryIntern = summary != null ? summary.getEntryInternCount() : 0;
            int junior = summary != null ? summary.getJuniorCount() : 0;
            int experienced = summary != null ? summary.getExperiencedCount() : 0;
            int unspecified = summary != null ? summary.getUnspecifiedCount() : 0;
            return new RoleDemandResponse(
                    role.name(),
                    role.getDisplayName(),
                    requirementType,
                    0,
                    List.of(),
                    lastCollectedAt,
                    apiProperties.sourceScopeLabel(),
                    new SampleCompositionDto(entryIntern, junior, experienced, unspecified, null),
                    List.of(),
                    List.of()
            );
        }

        int totalPostings = summary.getTotalPostings();
        BigDecimal entryJuniorSharePct = BigDecimal.valueOf((long) (summary.getEntryInternCount() + summary.getJuniorCount()) * 100L)
                .divide(BigDecimal.valueOf(totalPostings), 2, RoundingMode.HALF_UP);

        SampleCompositionDto composition = new SampleCompositionDto(
                summary.getEntryInternCount(),
                summary.getJuniorCount(),
                summary.getExperiencedCount(),
                summary.getUnspecifiedCount(),
                entryJuniorSharePct
        );

        String demandSql = """
                SELECT
                    d.skill_id,
                    s.canonical_name,
                    d.item_type,
                    d.total_count,
                    d.total_pct,
                    d.required_count,
                    d.required_pct,
                    d.preferred_count,
                    d.preferred_pct
                FROM role_item_demand_snapshots d
                JOIN skills s ON s.id = d.skill_id
                WHERE d.role_code = :roleCode
                """;

        List<DemandRow> rows = jdbcClient.sql(demandSql)
                .param("roleCode", role.name())
                .query((rs, rowNum) -> new DemandRow(
                        rs.getLong("skill_id"),
                        rs.getString("canonical_name"),
                        SkillItemType.valueOf(rs.getString("item_type")),
                        rs.getInt("total_count"),
                        rs.getBigDecimal("total_pct"),
                        rs.getInt("required_count"),
                        rs.getBigDecimal("required_pct"),
                        rs.getInt("preferred_count"),
                        rs.getBigDecimal("preferred_pct")
                ))
                .list();

        List<DemandItemDto> techStacks = new ArrayList<>();
        List<DemandItemDto> competencies = new ArrayList<>();

        for (DemandRow row : rows) {
            int postingCount = switch (requirementType) {
                case ALL -> row.totalCount();
                case REQUIRED -> row.requiredCount();
                case PREFERRED -> row.preferredCount();
            };
            if (postingCount <= 0) {
                continue;
            }
            BigDecimal percentage = switch (requirementType) {
                case ALL -> row.totalPct();
                case REQUIRED -> row.requiredPct();
                case PREFERRED -> row.preferredPct();
            };
            DemandItemDto item = new DemandItemDto(
                    row.skillId(),
                    row.canonicalName(),
                    postingCount,
                    percentage,
                    row.requiredCount(),
                    row.preferredCount()
            );
            if (row.itemType() == SkillItemType.TECH_STACK) {
                techStacks.add(item);
            } else {
                competencies.add(item);
            }
        }

        techStacks.sort(DEMAND_ITEM_ORDER);
        competencies.sort(DEMAND_ITEM_ORDER);

        List<String> originalTitles = summary.getOriginalTitlesJson() != null
                ? summary.getOriginalTitlesJson()
                : List.of();

        return new RoleDemandResponse(
                role.name(),
                role.getDisplayName(),
                requirementType,
                totalPostings,
                originalTitles,
                summary.getLastCollectedAt(),
                apiProperties.sourceScopeLabel(),
                composition,
                techStacks,
                competencies
        );
    }

    static RoleCategoryCode parseRoleCode(String rawRoleCode) {
        if (rawRoleCode == null || rawRoleCode.isBlank()) {
            throw new ResourceNotFoundException("Unknown role code: " + rawRoleCode);
        }
        String trimmed = rawRoleCode.trim();
        for (RoleCategoryCode value : RoleCategoryCode.values()) {
            if (value.name().equals(trimmed)) {
                return value;
            }
        }
        throw new ResourceNotFoundException("Unknown role code: " + rawRoleCode);
    }

    Instant findLatestCollectedAtFallback() {
        return jdbcClient.sql("SELECT MAX(last_fetched_at) FROM ats_company_sources")
                .query(Timestamp.class)
                .optional()
                .map(Timestamp::toInstant)
                .orElse(null);
    }

    private record DemandRow(
            long skillId,
            String canonicalName,
            SkillItemType itemType,
            int totalCount,
            BigDecimal totalPct,
            int requiredCount,
            BigDecimal requiredPct,
            int preferredCount,
            BigDecimal preferredPct
    ) {
    }
}
