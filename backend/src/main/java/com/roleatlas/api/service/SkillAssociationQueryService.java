package com.roleatlas.api.service;

import com.roleatlas.aggregation.config.AggregationProperties;
import com.roleatlas.api.config.FeatureGateProperties;
import com.roleatlas.api.dto.AssociatedSkillDto;
import com.roleatlas.api.dto.SeniorityFilter;
import com.roleatlas.api.dto.SkillAssociationsResponse;
import com.roleatlas.api.exception.InvalidRequestException;
import com.roleatlas.api.exception.ResourceNotFoundException;
import com.roleatlas.common.RoleCategoryCode;
import com.roleatlas.common.SkillItemType;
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
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional(readOnly = true)
public class SkillAssociationQueryService {

    public static final int DEFAULT_LIMIT = 5;
    public static final int MAX_LIMIT = 20;

    private final RoleSummarySnapshotRepository summaryRepository;
    private final SkillRepository skillRepository;
    private final JdbcClient jdbcClient;
    private final AggregationProperties aggregationProperties;
    private final FeatureGateProperties featureGateProperties;
    private final AnalyticsWindowSupport windowSupport;

    public SkillAssociationQueryService(
            RoleSummarySnapshotRepository summaryRepository,
            SkillRepository skillRepository,
            JdbcClient jdbcClient,
            AggregationProperties aggregationProperties,
            FeatureGateProperties featureGateProperties,
            AnalyticsWindowSupport windowSupport
    ) {
        this.summaryRepository = summaryRepository;
        this.skillRepository = skillRepository;
        this.jdbcClient = jdbcClient;
        this.aggregationProperties = aggregationProperties;
        this.featureGateProperties = featureGateProperties;
        this.windowSupport = windowSupport;
    }

    public SkillAssociationsResponse getSkillAssociations(
            String rawRoleCode,
            long skillId,
            SeniorityFilter seniority,
            int limit
    ) {
        if (limit < 1 || limit > MAX_LIMIT) {
            throw new InvalidRequestException("limit must be between 1 and " + MAX_LIMIT + ".");
        }
        RoleCategoryCode role = RoleDashboardQueryService.parseRoleCode(rawRoleCode);
        SeniorityFilter effectiveSeniority = seniority != null ? seniority : SeniorityFilter.ALL;
        Skill baseSkill = skillRepository.findById(skillId)
                .orElseThrow(() -> new ResourceNotFoundException("Unknown skillId: " + skillId));

        WindowBounds bounds = resolveRoleWindow(role);
        int minBasePostings = featureGateProperties.associationMinBasePostings();

        String seniorityClause = effectiveSeniority == SeniorityFilter.ALL
                ? ""
                : " AND p.seniority_level = :seniority";

        String roleCountSql = """
                SELECT COUNT(*)
                FROM job_postings p
                WHERE p.job_domain = 'IT'
                  AND p.extraction_status = 'EXTRACTED'
                  AND COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') = :roleCode
                  AND p.aggregation_base_at >= :windowStart
                  AND p.aggregation_base_at <= :windowEnd
                  %s
                """.formatted(seniorityClause);

        int roleTotalPostings = bindRoleWindow(jdbcClient.sql(roleCountSql), role, effectiveSeniority, bounds)
                .query(Integer.class)
                .single();

        String baseCountSql = """
                SELECT COUNT(DISTINCT p.id)
                FROM job_postings p
                JOIN job_requirements jr_base ON jr_base.posting_id = p.id
                WHERE p.job_domain = 'IT'
                  AND p.extraction_status = 'EXTRACTED'
                  AND COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') = :roleCode
                  AND p.aggregation_base_at >= :windowStart
                  AND p.aggregation_base_at <= :windowEnd
                  AND jr_base.skill_id = :skillId
                  %s
                """.formatted(seniorityClause);

        int basePostingCount = bindRoleWindow(jdbcClient.sql(baseCountSql), role, effectiveSeniority, bounds)
                .param("skillId", skillId)
                .query(Integer.class)
                .single();

        SkillAssociationsResponse.BaseSkillDto baseSkillDto = new SkillAssociationsResponse.BaseSkillDto(
                baseSkill.getId(),
                baseSkill.getCanonicalName(),
                baseSkill.getItemType()
        );

        boolean sufficientSample = basePostingCount >= minBasePostings;
        if (!sufficientSample) {
            return new SkillAssociationsResponse(
                    role.name(),
                    role.getDisplayName(),
                    effectiveSeniority,
                    roleTotalPostings,
                    baseSkillDto,
                    basePostingCount,
                    minBasePostings,
                    false,
                    List.of()
            );
        }

        List<AssociatedSkillDto> associatedItems = queryAssociatedSkills(
                role,
                effectiveSeniority,
                bounds,
                skillId,
                basePostingCount,
                limit
        );

        return new SkillAssociationsResponse(
                role.name(),
                role.getDisplayName(),
                effectiveSeniority,
                roleTotalPostings,
                baseSkillDto,
                basePostingCount,
                minBasePostings,
                true,
                associatedItems
        );
    }

    public Map<Long, List<AssociatedSkillDto>> findTopAssociationsForSkills(
            RoleCategoryCode role,
            SeniorityFilter seniority,
            List<Long> baseSkillIds,
            int limitPerSkill
    ) {
        Map<Long, List<AssociatedSkillDto>> result = new LinkedHashMap<>();
        if (baseSkillIds == null || baseSkillIds.isEmpty() || limitPerSkill <= 0) {
            return result;
        }
        SeniorityFilter effectiveSeniority = seniority != null ? seniority : SeniorityFilter.ALL;
        WindowBounds bounds = resolveRoleWindow(role);
        int minBasePostings = featureGateProperties.associationMinBasePostings();

        String seniorityClause = effectiveSeniority == SeniorityFilter.ALL
                ? ""
                : " AND p.seniority_level = :seniority";

        String baseCountSql = """
                SELECT jr_base.skill_id, COUNT(DISTINCT p.id) AS base_count
                FROM job_postings p
                JOIN job_requirements jr_base ON jr_base.posting_id = p.id
                WHERE p.job_domain = 'IT'
                  AND p.extraction_status = 'EXTRACTED'
                  AND COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') = :roleCode
                  AND p.aggregation_base_at >= :windowStart
                  AND p.aggregation_base_at <= :windowEnd
                  AND jr_base.skill_id IN (:skillIds)
                  %s
                GROUP BY jr_base.skill_id
                """.formatted(seniorityClause);

        Map<Long, Integer> baseCounts = new LinkedHashMap<>();
        bindRoleWindow(jdbcClient.sql(baseCountSql), role, effectiveSeniority, bounds)
                .param("skillIds", baseSkillIds)
                .query((rs, rowNum) -> Map.entry(rs.getLong("skill_id"), rs.getInt("base_count")))
                .list()
                .forEach(entry -> baseCounts.put(entry.getKey(), entry.getValue()));

        for (Long skillId : baseSkillIds) {
            int baseCount = baseCounts.getOrDefault(skillId, 0);
            if (baseCount < minBasePostings) {
                result.put(skillId, List.of());
            } else {
                result.put(
                        skillId,
                        queryAssociatedSkills(role, effectiveSeniority, bounds, skillId, baseCount, limitPerSkill)
                );
            }
        }
        return result;
    }

    private List<AssociatedSkillDto> queryAssociatedSkills(
            RoleCategoryCode role,
            SeniorityFilter seniority,
            WindowBounds bounds,
            long baseSkillId,
            int basePostingCount,
            int limit
    ) {
        String seniorityClause = seniority == SeniorityFilter.ALL
                ? ""
                : " AND p.seniority_level = :seniority";

        String assocSql = """
                SELECT
                    jr_co.skill_id,
                    s.canonical_name,
                    s.item_type,
                    COUNT(DISTINCT p.id) AS co_count
                FROM job_postings p
                JOIN job_requirements jr_co ON jr_co.posting_id = p.id
                JOIN skills s ON s.id = jr_co.skill_id
                WHERE p.job_domain = 'IT'
                  AND p.extraction_status = 'EXTRACTED'
                  AND COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') = :roleCode
                  AND p.aggregation_base_at >= :windowStart
                  AND p.aggregation_base_at <= :windowEnd
                  AND jr_co.skill_id <> :skillId
                  AND EXISTS (
                      SELECT 1
                      FROM job_requirements jr_base
                      WHERE jr_base.posting_id = p.id
                        AND jr_base.skill_id = :skillId
                  )
                  %s
                GROUP BY jr_co.skill_id, s.canonical_name, s.item_type
                ORDER BY co_count DESC, LOWER(s.canonical_name) ASC, jr_co.skill_id ASC
                LIMIT :limit
                """.formatted(seniorityClause);

        List<AssociatedSkillDto> items = new ArrayList<>();
        bindRoleWindow(jdbcClient.sql(assocSql), role, seniority, bounds)
                .param("skillId", baseSkillId)
                .param("limit", limit)
                .query((rs, rowNum) -> {
                    int coCount = rs.getInt("co_count");
                    BigDecimal coPct = BigDecimal.valueOf((long) coCount * 100L)
                            .divide(BigDecimal.valueOf(basePostingCount), 2, RoundingMode.HALF_UP);
                    return new AssociatedSkillDto(
                            rs.getLong("skill_id"),
                            rs.getString("canonical_name"),
                            SkillItemType.valueOf(rs.getString("item_type")),
                            coCount,
                            coPct
                    );
                })
                .list()
                .forEach(items::add);
        return items;
    }

    private WindowBounds resolveRoleWindow(RoleCategoryCode role) {
        RoleSummarySnapshot summary = summaryRepository.findById(role.name()).orElse(null);
        Instant windowEnd = summary != null && summary.getComputedAt() != null
                ? summary.getComputedAt()
                : windowSupport.resolveWindowEnd();
        Instant windowStart = windowSupport.windowStart(windowEnd, aggregationProperties.windowMonths());
        return new WindowBounds(
                OffsetDateTime.ofInstant(windowStart, ZoneOffset.UTC),
                OffsetDateTime.ofInstant(windowEnd, ZoneOffset.UTC)
        );
    }

    private JdbcClient.StatementSpec bindRoleWindow(
            JdbcClient.StatementSpec spec,
            RoleCategoryCode role,
            SeniorityFilter seniority,
            WindowBounds bounds
    ) {
        spec = spec
                .param("roleCode", role.name())
                .param("windowStart", bounds.windowStart(), Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", bounds.windowEnd(), Types.TIMESTAMP_WITH_TIMEZONE);
        if (seniority != SeniorityFilter.ALL) {
            spec = spec.param("seniority", seniority.name());
        }
        return spec;
    }

    private record WindowBounds(OffsetDateTime windowStart, OffsetDateTime windowEnd) {
    }
}
