package com.roleatlas.aggregation.service;

import com.roleatlas.aggregation.config.AggregationProperties;
import com.roleatlas.common.RoleCategoryCode;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;

@Service
public class AggregationService {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    private final JdbcClient jdbcClient;
    private final AggregationProperties aggregationProperties;

    public AggregationService(JdbcClient jdbcClient, AggregationProperties aggregationProperties) {
        this.jdbcClient = jdbcClient;
        this.aggregationProperties = aggregationProperties;
    }

    @Transactional
    public void recomputeSnapshots(Instant now) {
        Instant windowStart = now.atZone(KST)
                .minusMonths(aggregationProperties.windowMonths())
                .toInstant();

        Instant lastCollectedAt = jdbcClient.sql("SELECT MAX(last_fetched_at) FROM ats_company_sources")
                .query(Timestamp.class)
                .optional()
                .map(Timestamp::toInstant)
                .orElse(null);

        OffsetDateTime windowStartParam = OffsetDateTime.ofInstant(windowStart, ZoneOffset.UTC);
        OffsetDateTime nowParam = OffsetDateTime.ofInstant(now, ZoneOffset.UTC);
        OffsetDateTime lastCollectedParam = lastCollectedAt != null
                ? OffsetDateTime.ofInstant(lastCollectedAt, ZoneOffset.UTC)
                : null;

        // 1) Upsert all 10 IT role summaries (including 0-posting roles).
        String roleValuesSql = buildRoleValuesSql();
        String upsertSummarySql = """
                WITH all_roles(role_code, role_name) AS (
                    VALUES %s
                ),
                eligible AS (
                    SELECT
                        COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') AS role_code,
                        p.seniority_level,
                        p.original_title
                    FROM job_postings p
                    WHERE p.job_domain = 'IT'
                      AND p.extraction_status = 'EXTRACTED'
                      AND p.aggregation_base_at >= :windowStart
                      AND p.aggregation_base_at <= :windowEnd
                ),
                counts AS (
                    SELECT
                        role_code,
                        COUNT(*)::int AS total_postings,
                        COUNT(*) FILTER (WHERE seniority_level = 'ENTRY_INTERN')::int AS entry_intern_count,
                        COUNT(*) FILTER (WHERE seniority_level = 'JUNIOR')::int AS junior_count,
                        COUNT(*) FILTER (WHERE seniority_level = 'EXPERIENCED')::int AS experienced_count,
                        COUNT(*) FILTER (WHERE seniority_level = 'UNSPECIFIED')::int AS unspecified_count
                    FROM eligible
                    GROUP BY role_code
                ),
                titles AS (
                    SELECT
                        role_code,
                        jsonb_agg(original_title ORDER BY cnt DESC, original_title ASC) AS original_titles_json
                    FROM (
                        SELECT role_code, original_title, COUNT(*) AS cnt
                        FROM eligible
                        GROUP BY role_code, original_title
                    ) t
                    GROUP BY role_code
                )
                INSERT INTO role_summary_snapshots (
                    role_code,
                    role_name,
                    total_postings,
                    entry_intern_count,
                    junior_count,
                    experienced_count,
                    unspecified_count,
                    original_titles_json,
                    last_collected_at,
                    computed_at
                )
                SELECT
                    r.role_code,
                    r.role_name,
                    COALESCE(c.total_postings, 0),
                    COALESCE(c.entry_intern_count, 0),
                    COALESCE(c.junior_count, 0),
                    COALESCE(c.experienced_count, 0),
                    COALESCE(c.unspecified_count, 0),
                    COALESCE(t.original_titles_json, '[]'::jsonb),
                    :lastCollectedAt,
                    :computedAt
                FROM all_roles r
                LEFT JOIN counts c ON c.role_code = r.role_code
                LEFT JOIN titles t ON t.role_code = r.role_code
                ON CONFLICT (role_code) DO UPDATE SET
                    role_name = EXCLUDED.role_name,
                    total_postings = EXCLUDED.total_postings,
                    entry_intern_count = EXCLUDED.entry_intern_count,
                    junior_count = EXCLUDED.junior_count,
                    experienced_count = EXCLUDED.experienced_count,
                    unspecified_count = EXCLUDED.unspecified_count,
                    original_titles_json = EXCLUDED.original_titles_json,
                    last_collected_at = EXCLUDED.last_collected_at,
                    computed_at = EXCLUDED.computed_at
                """.formatted(roleValuesSql);

        jdbcClient.sql(upsertSummarySql)
                .param("windowStart", windowStartParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", nowParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("lastCollectedAt", lastCollectedParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("computedAt", nowParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .update();

        // 2) Replace role_item_demand_snapshots atomically inside the same transaction.
        jdbcClient.sql("DELETE FROM role_item_demand_snapshots").update();

        String insertDemandSql = """
                WITH eligible AS (
                    SELECT
                        p.id AS posting_id,
                        COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') AS role_code
                    FROM job_postings p
                    WHERE p.job_domain = 'IT'
                      AND p.extraction_status = 'EXTRACTED'
                      AND p.aggregation_base_at >= :windowStart
                      AND p.aggregation_base_at <= :windowEnd
                ),
                item_counts AS (
                    SELECT
                        e.role_code,
                        jr.skill_id,
                        s.item_type,
                        COUNT(DISTINCT jr.posting_id)::int AS total_count,
                        COUNT(DISTINCT CASE WHEN jr.requirement_type = 'REQUIRED' THEN jr.posting_id END)::int AS required_count,
                        COUNT(DISTINCT CASE WHEN jr.requirement_type = 'PREFERRED' THEN jr.posting_id END)::int AS preferred_count
                    FROM eligible e
                    JOIN job_requirements jr ON jr.posting_id = e.posting_id
                    JOIN skills s ON s.id = jr.skill_id
                    GROUP BY e.role_code, jr.skill_id, s.item_type
                )
                INSERT INTO role_item_demand_snapshots (
                    role_code,
                    skill_id,
                    item_type,
                    total_count,
                    total_pct,
                    required_count,
                    required_pct,
                    preferred_count,
                    preferred_pct,
                    computed_at
                )
                SELECT
                    ic.role_code,
                    ic.skill_id,
                    ic.item_type,
                    ic.total_count,
                    CASE
                        WHEN rs.total_postings = 0 THEN NULL
                        ELSE ROUND((ic.total_count::numeric * 100.0) / rs.total_postings, 2)
                    END,
                    ic.required_count,
                    CASE
                        WHEN rs.total_postings = 0 THEN NULL
                        ELSE ROUND((ic.required_count::numeric * 100.0) / rs.total_postings, 2)
                    END,
                    ic.preferred_count,
                    CASE
                        WHEN rs.total_postings = 0 THEN NULL
                        ELSE ROUND((ic.preferred_count::numeric * 100.0) / rs.total_postings, 2)
                    END,
                    :computedAt
                FROM item_counts ic
                JOIN role_summary_snapshots rs ON rs.role_code = ic.role_code
                """;

        jdbcClient.sql(insertDemandSql)
                .param("windowStart", windowStartParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("windowEnd", nowParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .param("computedAt", nowParam, Types.TIMESTAMP_WITH_TIMEZONE)
                .update();
    }

    private String buildRoleValuesSql() {
        StringBuilder sb = new StringBuilder();
        RoleCategoryCode[] values = RoleCategoryCode.values();
        for (int i = 0; i < values.length; i++) {
            if (i > 0) {
                sb.append(",\n                    ");
            }
            String code = values[i].name();
            String name = values[i].getDisplayName().replace("'", "''");
            sb.append("('").append(code).append("', '").append(name).append("')");
        }
        return sb.toString();
    }
}
