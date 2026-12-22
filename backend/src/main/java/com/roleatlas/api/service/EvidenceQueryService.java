package com.roleatlas.api.service;

import com.roleatlas.aggregation.config.AggregationProperties;
import com.roleatlas.api.config.ApiProperties;
import com.roleatlas.api.dto.EvidencePostingDto;
import com.roleatlas.api.dto.EvidenceResponse;
import com.roleatlas.api.dto.RequirementTypeFilter;
import com.roleatlas.api.dto.SourceLinkDto;
import com.roleatlas.api.exception.InvalidRequestException;
import com.roleatlas.api.exception.ResourceNotFoundException;
import com.roleatlas.common.AtsType;
import com.roleatlas.common.PostingStatus;
import com.roleatlas.common.RequirementType;
import com.roleatlas.common.RoleCategoryCode;
import com.roleatlas.posting.domain.RoleSummarySnapshot;
import com.roleatlas.posting.domain.Skill;
import com.roleatlas.posting.repository.RoleSummarySnapshotRepository;
import com.roleatlas.posting.repository.SkillRepository;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@Transactional(readOnly = true)
public class EvidenceQueryService {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    private final RoleSummarySnapshotRepository summaryRepository;
    private final SkillRepository skillRepository;
    private final JdbcClient jdbcClient;
    private final ApiProperties apiProperties;
    private final AggregationProperties aggregationProperties;

    public EvidenceQueryService(
            RoleSummarySnapshotRepository summaryRepository,
            SkillRepository skillRepository,
            JdbcClient jdbcClient,
            ApiProperties apiProperties,
            AggregationProperties aggregationProperties
    ) {
        this.summaryRepository = summaryRepository;
        this.skillRepository = skillRepository;
        this.jdbcClient = jdbcClient;
        this.apiProperties = apiProperties;
        this.aggregationProperties = aggregationProperties;
    }

    public EvidenceResponse getEvidence(
            String rawRoleCode,
            long skillId,
            RequirementTypeFilter requirementType,
            int page,
            int size
    ) {
        RoleCategoryCode role = RoleDashboardQueryService.parseRoleCode(rawRoleCode);

        if (page < 0) {
            throw new InvalidRequestException("page must be greater than or equal to 0.");
        }
        if (size < 1 || size > apiProperties.maxPageSize()) {
            throw new InvalidRequestException(
                    "size must be between 1 and " + apiProperties.maxPageSize() + "."
            );
        }

        Skill skill = skillRepository.findById(skillId)
                .orElseThrow(() -> new ResourceNotFoundException("Unknown skillId: " + skillId));

        RoleSummarySnapshot summary = summaryRepository.findById(role.name()).orElse(null);
        if (summary == null || summary.getTotalPostings() == 0) {
            return new EvidenceResponse(
                    role.name(),
                    skill.getId(),
                    skill.getCanonicalName(),
                    requirementType,
                    0L,
                    page,
                    size,
                    List.of()
            );
        }

        // Anchor the evidence window to the exact snapshot computedAt for 1:1 parity with demand counts.
        Instant windowEnd = summary.getComputedAt();
        Instant windowStart = windowEnd.atZone(KST)
                .minusMonths(aggregationProperties.windowMonths())
                .toInstant();
        OffsetDateTime windowStartParam = OffsetDateTime.ofInstant(windowStart, ZoneOffset.UTC);
        OffsetDateTime windowEndParam = OffsetDateTime.ofInstant(windowEnd, ZoneOffset.UTC);
        String reqTypeParam = requirementType == RequirementTypeFilter.ALL ? null : requirementType.name();

        String reqFilterSql = reqTypeParam != null ? "AND jr.requirement_type = :reqType" : "";

        String countSql = """
                SELECT COUNT(DISTINCT p.id)
                FROM job_postings p
                JOIN job_requirements jr ON jr.posting_id = p.id
                WHERE p.job_domain = 'IT'
                  AND p.extraction_status = 'EXTRACTED'
                  AND COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') = :roleCode
                  AND p.aggregation_base_at >= :windowStart
                  AND p.aggregation_base_at <= :windowEnd
                  AND jr.skill_id = :skillId
                  %s
                """.formatted(reqFilterSql);

        JdbcClient.StatementSpec countSpec = jdbcClient.sql(countSql)
                .param("roleCode", role.name())
                .param("windowStart", windowStartParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", windowEndParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("skillId", skillId);
        if (reqTypeParam != null) {
            countSpec = countSpec.param("reqType", reqTypeParam);
        }

        long totalCount = countSpec.query(Long.class).single();
        if (totalCount == 0L) {
            return new EvidenceResponse(
                    role.name(),
                    skill.getId(),
                    skill.getCanonicalName(),
                    requirementType,
                    0L,
                    page,
                    size,
                    List.of()
            );
        }

        long offset = (long) page * size;
        String postingsSql = """
                SELECT p.id, p.company_name, p.original_title, p.status, p.aggregation_base_at
                FROM job_postings p
                WHERE p.id IN (
                    SELECT DISTINCT p2.id
                    FROM job_postings p2
                    JOIN job_requirements jr ON jr.posting_id = p2.id
                    WHERE p2.job_domain = 'IT'
                      AND p2.extraction_status = 'EXTRACTED'
                      AND COALESCE(NULLIF(p2.role_category_code, ''), 'OTHER') = :roleCode
                      AND p2.aggregation_base_at >= :windowStart
                      AND p2.aggregation_base_at <= :windowEnd
                      AND jr.skill_id = :skillId
                      %s
                )
                ORDER BY p.aggregation_base_at DESC, p.id DESC
                LIMIT :limit OFFSET :offset
                """.formatted(reqFilterSql);

        JdbcClient.StatementSpec postingsSpec = jdbcClient.sql(postingsSql)
                .param("roleCode", role.name())
                .param("windowStart", windowStartParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", windowEndParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("skillId", skillId)
                .param("limit", size)
                .param("offset", offset);
        if (reqTypeParam != null) {
            postingsSpec = postingsSpec.param("reqType", reqTypeParam);
        }

        List<PostingRow> postings = postingsSpec.query((rs, rowNum) -> new PostingRow(
                rs.getLong("id"),
                rs.getString("company_name"),
                rs.getString("original_title"),
                PostingStatus.valueOf(rs.getString("status"))
        )).list();

        if (postings.isEmpty()) {
            return new EvidenceResponse(
                    role.name(),
                    skill.getId(),
                    skill.getCanonicalName(),
                    requirementType,
                    totalCount,
                    page,
                    size,
                    List.of()
            );
        }

        List<Long> postingIds = postings.stream().map(PostingRow::id).toList();
        Map<Long, RequirementAccumulator> reqsByPosting = loadRequirements(postingIds, skillId, reqTypeParam);
        Map<Long, List<SourceLinkDto>> sourcesByPosting = loadSourceLinks(postingIds);

        List<EvidencePostingDto> items = new ArrayList<>(postings.size());
        for (PostingRow row : postings) {
            RequirementAccumulator acc = reqsByPosting.getOrDefault(row.id(), RequirementAccumulator.EMPTY);
            List<SourceLinkDto> sources = sourcesByPosting.getOrDefault(row.id(), List.of());
            items.add(new EvidencePostingDto(
                    row.id(),
                    row.companyName(),
                    row.originalTitle(),
                    new ArrayList<>(acc.requirementTypes()),
                    new ArrayList<>(acc.originalSpellings()),
                    sources,
                    row.status(),
                    new ArrayList<>(acc.evidenceSnippets())
            ));
        }

        return new EvidenceResponse(
                role.name(),
                skill.getId(),
                skill.getCanonicalName(),
                requirementType,
                totalCount,
                page,
                size,
                items
        );
    }

    private Map<Long, RequirementAccumulator> loadRequirements(
            List<Long> postingIds,
            long skillId,
            String reqTypeParam
    ) {
        String reqFilterSql = reqTypeParam != null ? "AND requirement_type = :reqType" : "";
        String sql = """
                SELECT posting_id, requirement_type, original_spelling, evidence_snippet
                FROM job_requirements
                WHERE posting_id IN (:postingIds)
                  AND skill_id = :skillId
                  %s
                ORDER BY
                    CASE requirement_type
                        WHEN 'REQUIRED' THEN 1
                        WHEN 'PREFERRED' THEN 2
                        ELSE 3
                    END,
                    id ASC
                """.formatted(reqFilterSql);

        JdbcClient.StatementSpec spec = jdbcClient.sql(sql)
                .param("postingIds", postingIds)
                .param("skillId", skillId);
        if (reqTypeParam != null) {
            spec = spec.param("reqType", reqTypeParam);
        }

        Map<Long, RequirementAccumulator> map = new HashMap<>();
        spec.query((rs, rowNum) -> new RequirementRow(
                rs.getLong("posting_id"),
                RequirementType.valueOf(rs.getString("requirement_type")),
                rs.getString("original_spelling"),
                rs.getString("evidence_snippet")
        )).list().forEach(row -> {
            RequirementAccumulator acc = map.computeIfAbsent(row.postingId(), k -> RequirementAccumulator.create());
            acc.requirementTypes().add(row.requirementType());
            if (row.originalSpelling() != null && !row.originalSpelling().isBlank()) {
                acc.originalSpellings().add(row.originalSpelling());
            }
            if (row.evidenceSnippet() != null && !row.evidenceSnippet().isBlank()) {
                acc.evidenceSnippets().add(row.evidenceSnippet());
            }
        });
        return map;
    }

    private Map<Long, List<SourceLinkDto>> loadSourceLinks(List<Long> postingIds) {
        String sql = """
                SELECT posting_id, ats_type, source_url, is_active
                FROM job_posting_sources
                WHERE posting_id IN (:postingIds)
                ORDER BY is_active DESC, last_seen_at DESC, id ASC
                """;

        Map<Long, List<SourceLinkDto>> map = new HashMap<>();
        jdbcClient.sql(sql)
                .param("postingIds", postingIds)
                .query((rs, rowNum) -> new SourceRow(
                        rs.getLong("posting_id"),
                        AtsType.valueOf(rs.getString("ats_type")),
                        rs.getString("source_url"),
                        rs.getBoolean("is_active")
                ))
                .list()
                .forEach(row -> map.computeIfAbsent(row.postingId(), k -> new ArrayList<>())
                        .add(new SourceLinkDto(row.atsType(), row.sourceUrl(), row.active())));
        return map;
    }

    private record PostingRow(long id, String companyName, String originalTitle, PostingStatus status) {
    }

    private record RequirementRow(
            long postingId,
            RequirementType requirementType,
            String originalSpelling,
            String evidenceSnippet
    ) {
    }

    private record SourceRow(long postingId, AtsType atsType, String sourceUrl, boolean active) {
    }

    private record RequirementAccumulator(
            Set<RequirementType> requirementTypes,
            Set<String> originalSpellings,
            Set<String> evidenceSnippets
    ) {
        private static final RequirementAccumulator EMPTY = new RequirementAccumulator(Set.of(), Set.of(), Set.of());

        private static RequirementAccumulator create() {
            return new RequirementAccumulator(new LinkedHashSet<>(), new LinkedHashSet<>(), new LinkedHashSet<>());
        }
    }
}
