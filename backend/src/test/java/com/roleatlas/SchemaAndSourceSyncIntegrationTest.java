package com.roleatlas;

import com.roleatlas.collector.service.AtsSourceSyncService;
import com.roleatlas.common.AtsType;
import com.roleatlas.posting.domain.AtsCompanySource;
import com.roleatlas.posting.domain.SkillAlias;
import com.roleatlas.posting.repository.AtsCompanySourceRepository;
import com.roleatlas.posting.repository.SkillAliasRepository;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
class SchemaAndSourceSyncIntegrationTest extends PostgresIntegrationTestBase {

    @Autowired
    private AtsCompanySourceRepository atsCompanySourceRepository;

    @Autowired
    private AtsSourceSyncService atsSourceSyncService;

    @Autowired
    private SkillAliasRepository skillAliasRepository;

    @Autowired
    private DataSource dataSource;

    @Test
    void startupSyncPopulates26VerifiedAtsSourcesIdempotently() {
        List<AtsCompanySource> sources = atsCompanySourceRepository.findAll();

        assertThat(sources).hasSize(26);
        assertThat(sources).allSatisfy(source -> {
            assertThat(source.isEnabled()).isTrue();
            assertThat(source.isQuoteStorageAllowed()).isFalse();
        });

        Map<AtsType, Long> countsByType = sources.stream()
                .collect(Collectors.groupingBy(AtsCompanySource::getAtsType, Collectors.counting()));
        assertThat(countsByType.get(AtsType.GREENHOUSE)).isEqualTo(14L);
        assertThat(countsByType.get(AtsType.LEVER)).isEqualTo(4L);
        assertThat(countsByType.get(AtsType.ASHBY)).isEqualTo(8L);

        // Idempotent re-sync must not create duplicates
        int synced = atsSourceSyncService.syncFromConfiguration();
        assertThat(synced).isEqualTo(26);
        assertThat(atsCompanySourceRepository.count()).isEqualTo(26L);
    }

    @Test
    @Transactional(readOnly = true)
    void flywaySeedLoadsCanonicalSkillsAndAliasesRespectingInt006() {
        SkillAlias reactJs = skillAliasRepository.findById("react.js").orElseThrow();
        SkillAlias reactjs = skillAliasRepository.findById("reactjs").orElseThrow();
        SkillAlias nextJs = skillAliasRepository.findById("next.js").orElseThrow();
        SkillAlias aws = skillAliasRepository.findById("aws").orElseThrow();
        SkillAlias ec2 = skillAliasRepository.findById("ec2").orElseThrow();
        SkillAlias springBoot = skillAliasRepository.findById("spring boot").orElseThrow();
        SkillAlias java17 = skillAliasRepository.findById("java 17").orElseThrow();

        assertThat(reactJs.getSkill().getId()).isEqualTo(reactjs.getSkill().getId());
        assertThat(nextJs.getSkill().getId()).isNotEqualTo(reactJs.getSkill().getId());
        assertThat(ec2.getSkill().getId()).isNotEqualTo(aws.getSkill().getId());
        assertThat(springBoot.getSkill().getCanonicalName()).isEqualTo("Spring");
        assertThat(java17.getSkill().getCanonicalName()).isEqualTo("Java");

        // V2 expanded aliases from live 32-posting evaluation
        SkillAlias reactQuery = skillAliasRepository.findById("react query").orElseThrow();
        SkillAlias tanstackQuery = skillAliasRepository.findById("tanstack query").orElseThrow();
        SkillAlias protobuf = skillAliasRepository.findById("protobuf").orElseThrow();
        SkillAlias protocolBuffers = skillAliasRepository.findById("protocol buffers").orElseThrow();
        SkillAlias websocket = skillAliasRepository.findById("websocket").orElseThrow();
        SkillAlias websockets = skillAliasRepository.findById("websockets").orElseThrow();
        SkillAlias reactTestingLibrary = skillAliasRepository.findById("react testing library").orElseThrow();
        SkillAlias testingLibrary = skillAliasRepository.findById("testing library").orElseThrow();
        SkillAlias oauth = skillAliasRepository.findById("oauth").orElseThrow();
        SkillAlias mlOps = skillAliasRepository.findById("ml ops").orElseThrow();
        SkillAlias mlops = skillAliasRepository.findById("mlops").orElseThrow();
        SkillAlias systemDesign = skillAliasRepository.findById("system design").orElseThrow();
        SkillAlias ciCd = skillAliasRepository.findById("ci/cd").orElseThrow();

        assertThat(reactQuery.getSkill().getId()).isEqualTo(tanstackQuery.getSkill().getId());
        assertThat(tanstackQuery.getSkill().getCanonicalName()).isEqualTo("TanStack Query");
        assertThat(protobuf.getSkill().getId()).isEqualTo(protocolBuffers.getSkill().getId());
        assertThat(protobuf.getSkill().getCanonicalName()).isEqualTo("Protobuf");
        assertThat(websocket.getSkill().getId()).isEqualTo(websockets.getSkill().getId());
        assertThat(websocket.getSkill().getCanonicalName()).isEqualTo("WebSocket");
        assertThat(reactTestingLibrary.getSkill().getId()).isEqualTo(testingLibrary.getSkill().getId());
        assertThat(testingLibrary.getSkill().getCanonicalName()).isEqualTo("Testing Library");
        assertThat(oauth.getSkill().getCanonicalName()).isEqualTo("OAuth");
        assertThat(oauth.getSkill().getItemType().name()).isEqualTo("TECH_STACK");
        assertThat(mlOps.getSkill().getId()).isEqualTo(mlops.getSkill().getId());
        assertThat(mlops.getSkill().getCanonicalName()).isEqualTo("MLOps");
        assertThat(mlops.getSkill().getItemType().name()).isEqualTo("COMPETENCY");
        assertThat(systemDesign.getSkill().getCanonicalName()).isEqualTo("시스템 설계");
        assertThat(ciCd.getSkill().getCanonicalName()).isEqualTo("CI/CD");
    }

    @Test
    void v2MigrationBackfillsExistingV1RequirementsSnapshotsAndCleansOrphanSkills() throws Exception {
        String schema = "v2_backfill_test";
        try (Connection conn = dataSource.getConnection(); Statement stmt = conn.createStatement()) {
            stmt.execute("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
        }
        try {
            Flyway v1Flyway = Flyway.configure()
                    .dataSource(dataSource)
                    .schemas(schema)
                    .defaultSchema(schema)
                    .locations("classpath:db/migration")
                    .target("1")
                    .load();
            v1Flyway.migrate();

            try (Connection conn = dataSource.getConnection(); Statement stmt = conn.createStatement()) {
                try {
                    stmt.execute("SET search_path TO " + schema);
                    // Seed dynamic V1 skills that collide with V2 canonical mappings
                    stmt.execute("""
                            INSERT INTO skills (canonical_name, item_type) VALUES
                                ('React Query', 'TECH_STACK'),
                                ('TanStack Query', 'TECH_STACK'),
                                ('OAuth', 'COMPETENCY'),
                                ('Beam/Spark', 'TECH_STACK'),
                                ('Java 17/Kotlin', 'TECH_STACK');
                            """);
                    stmt.execute("""
                            INSERT INTO skill_aliases (alias_normalized, skill_id)
                            SELECT 'react query', id FROM skills WHERE canonical_name = 'React Query' AND item_type = 'TECH_STACK'
                            UNION ALL
                            SELECT 'tanstack query', id FROM skills WHERE canonical_name = 'TanStack Query' AND item_type = 'TECH_STACK'
                            UNION ALL
                            SELECT 'oauth', id FROM skills WHERE canonical_name = 'OAuth' AND item_type = 'COMPETENCY'
                            UNION ALL
                            SELECT 'beam/spark', id FROM skills WHERE canonical_name = 'Beam/Spark' AND item_type = 'TECH_STACK'
                            UNION ALL
                            SELECT 'java 17/kotlin', id FROM skills WHERE canonical_name = 'Java 17/Kotlin' AND item_type = 'TECH_STACK';
                            """);
                stmt.execute("""
                        INSERT INTO job_postings (
                            dedup_candidate_key, responsibilities_fingerprint, job_domain, company_name, original_title,
                            department, role_category_code, seniority_level, company_type, location, status, content_hash,
                            extraction_status, extraction_attempts, first_seen_at, last_seen_at, published_at,
                            aggregation_base_at
                        ) VALUES
                            ('k1', 'fp1', 'IT', 'Alpha', 'Frontend Engineer', 'Eng', 'FRONTEND', 'EXPERIENCED',
                             'PRIVATE_PUBLIC_ATS', 'Seoul', 'OPEN', 'h1', 'EXTRACTED', 1,
                             '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z',
                             '2026-12-01T00:00:00Z'),
                            ('k2', 'fp2', 'IT', 'Beta', 'Senior Frontend Engineer', 'Eng', 'FRONTEND', 'EXPERIENCED',
                             'PRIVATE_PUBLIC_ATS', 'Seoul', 'OPEN', 'h2', 'EXTRACTED', 1,
                             '2026-12-02T00:00:00Z', '2026-12-02T00:00:00Z', '2026-12-02T00:00:00Z',
                             '2026-12-02T00:00:00Z');
                        """);
                // Posting 1 has BOTH React Query and TanStack Query (REQUIRED) + OAuth (COMPETENCY -> TECH_STACK)
                // Posting 2 has React Query only (REQUIRED)
                    stmt.execute("""
                            INSERT INTO job_requirements (posting_id, skill_id, item_type, requirement_type, original_spelling, evidence_snippet)
                            SELECT p.id, s.id, s.item_type, 'REQUIRED', 'React Query', NULL
                            FROM job_postings p, skills s
                            WHERE p.dedup_candidate_key = 'k1' AND s.canonical_name = 'React Query' AND s.item_type = 'TECH_STACK'
                            UNION ALL
                            SELECT p.id, s.id, s.item_type, 'REQUIRED', 'TanStack Query', NULL
                            FROM job_postings p, skills s
                            WHERE p.dedup_candidate_key = 'k1' AND s.canonical_name = 'TanStack Query' AND s.item_type = 'TECH_STACK'
                            UNION ALL
                            SELECT p.id, s.id, s.item_type, 'REQUIRED', 'OAuth', NULL
                            FROM job_postings p, skills s
                            WHERE p.dedup_candidate_key = 'k1' AND s.canonical_name = 'OAuth' AND s.item_type = 'COMPETENCY'
                            UNION ALL
                            SELECT p.id, s.id, s.item_type, 'REQUIRED', 'React Query', NULL
                            FROM job_postings p, skills s
                            WHERE p.dedup_candidate_key = 'k2' AND s.canonical_name = 'React Query' AND s.item_type = 'TECH_STACK'
                            UNION ALL
                            SELECT p.id, s.id, s.item_type, 'PREFERRED', 'Beam/Spark', NULL
                            FROM job_postings p, skills s
                            WHERE p.dedup_candidate_key = 'k2' AND s.canonical_name = 'Beam/Spark' AND s.item_type = 'TECH_STACK'
                            UNION ALL
                            SELECT p.id, s.id, s.item_type, 'PREFERRED', 'Java 17/Kotlin', NULL
                            FROM job_postings p, skills s
                            WHERE p.dedup_candidate_key = 'k2' AND s.canonical_name = 'Java 17/Kotlin' AND s.item_type = 'TECH_STACK';
                            """);
                    // Intentionally seed stale denominator (1 instead of 2) to verify V2 recomputes denominator & numerator from the same set.
                    stmt.execute("""
                            INSERT INTO role_summary_snapshots (
                                role_code, role_name, total_postings, entry_intern_count, junior_count,
                                experienced_count, unspecified_count, original_titles_json, last_collected_at, computed_at
                            ) VALUES (
                                'FRONTEND', '프론트엔드', 1, 0, 0, 1, 0, '["Frontend Engineer"]'::jsonb,
                                '2026-12-10T00:00:00Z', '2026-12-10T00:00:00Z'
                            );
                            """);
                stmt.execute("""
                        INSERT INTO role_item_demand_snapshots (
                            role_code, skill_id, item_type, total_count, total_pct,
                            required_count, required_pct, preferred_count, preferred_pct, computed_at
                        )
                        SELECT 'FRONTEND', s.id, s.item_type,
                               CASE WHEN s.canonical_name = 'React Query' THEN 2 ELSE 1 END,
                               CASE WHEN s.canonical_name = 'React Query' THEN 100.00 ELSE 50.00 END,
                               CASE WHEN s.canonical_name = 'React Query' THEN 2 ELSE 1 END,
                               CASE WHEN s.canonical_name = 'React Query' THEN 100.00 ELSE 50.00 END,
                               0, 0.00, '2026-12-10T00:00:00Z'
                        FROM skills s
                        WHERE (s.canonical_name = 'React Query' AND s.item_type = 'TECH_STACK')
                           OR (s.canonical_name = 'TanStack Query' AND s.item_type = 'TECH_STACK')
                           OR (s.canonical_name = 'OAuth' AND s.item_type = 'COMPETENCY');
                        """);
                } finally {
                    stmt.execute("SET search_path TO public");
                }
            }

            Flyway v2Flyway = Flyway.configure()
                    .dataSource(dataSource)
                    .schemas(schema)
                    .defaultSchema(schema)
                    .locations("classpath:db/migration")
                    .target("2")
                    .load();
            v2Flyway.migrate();

            try (Connection conn = dataSource.getConnection(); Statement stmt = conn.createStatement()) {
                try {
                    stmt.execute("SET search_path TO " + schema);

                    // 1) Old orphan skills removed (including decomposed Beam/Spark and Java 17/Kotlin compounds)
                    try (ResultSet rs = stmt.executeQuery("""
                            SELECT COUNT(*) FROM skills
                            WHERE (canonical_name = 'React Query' AND item_type = 'TECH_STACK')
                               OR (canonical_name = 'OAuth' AND item_type = 'COMPETENCY')
                               OR (canonical_name = 'Beam/Spark' AND item_type = 'TECH_STACK')
                               OR (canonical_name = 'Java 17/Kotlin' AND item_type = 'TECH_STACK')
                            """)) {
                        rs.next();
                        assertThat(rs.getInt(1)).isZero();
                    }

                    // 2) Duplicate requirement on posting k1 merged preserving both spellings
                    try (ResultSet rs = stmt.executeQuery("""
                            SELECT jr.original_spelling, s.canonical_name, s.item_type
                            FROM job_requirements jr
                            JOIN job_postings p ON p.id = jr.posting_id
                            JOIN skills s ON s.id = jr.skill_id
                            WHERE p.dedup_candidate_key = 'k1' AND s.canonical_name = 'TanStack Query'
                            """)) {
                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getString("original_spelling")).contains("TanStack Query", "React Query");
                        assertThat(rs.getString("item_type")).isEqualTo("TECH_STACK");
                        assertThat(rs.next()).isFalse();
                    }

                    // 3) Posting k2 React Query remapped to TanStack Query; Beam/Spark and Java 17/Kotlin decomposed cleanly
                    try (ResultSet rs = stmt.executeQuery("""
                            SELECT s.canonical_name FROM job_requirements jr
                            JOIN job_postings p ON p.id = jr.posting_id
                            JOIN skills s ON s.id = jr.skill_id
                            WHERE p.dedup_candidate_key = 'k2'
                            ORDER BY s.canonical_name
                            """)) {
                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getString(1)).isEqualTo("Apache Beam");
                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getString(1)).isEqualTo("Java");
                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getString(1)).isEqualTo("Kotlin");
                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getString(1)).isEqualTo("Spark");
                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getString(1)).isEqualTo("TanStack Query");
                        assertThat(rs.next()).isFalse();
                    }

                    // 4) OAuth remapped to TECH_STACK
                    try (ResultSet rs = stmt.executeQuery("""
                            SELECT s.item_type, jr.item_type FROM job_requirements jr
                            JOIN skills s ON s.id = jr.skill_id
                            WHERE s.canonical_name = 'OAuth'
                            """)) {
                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getString(1)).isEqualTo("TECH_STACK");
                        assertThat(rs.getString(2)).isEqualTo("TECH_STACK");
                        assertThat(rs.next()).isFalse();
                    }

                    // 5) Summary denominator refreshed to match current eligible postings (2, not stale 1)
                    try (ResultSet rs = stmt.executeQuery("""
                            SELECT total_postings FROM role_summary_snapshots WHERE role_code = 'FRONTEND'
                            """)) {
                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getInt(1)).isEqualTo(2);
                        assertThat(rs.next()).isFalse();
                    }

                    // 6) Demand snapshots merged cleanly without duplicate rows or >100% ratios
                    try (ResultSet rs = stmt.executeQuery("""
                            SELECT s.canonical_name, ds.item_type, ds.total_count, ds.total_pct
                            FROM role_item_demand_snapshots ds
                            JOIN skills s ON s.id = ds.skill_id
                            WHERE ds.role_code = 'FRONTEND'
                            ORDER BY s.canonical_name
                            """)) {
                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getString("canonical_name")).isEqualTo("Apache Beam");
                        assertThat(rs.getInt("total_count")).isEqualTo(1);
                        assertThat(rs.getBigDecimal("total_pct")).isEqualByComparingTo("50.00");

                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getString("canonical_name")).isEqualTo("Java");
                        assertThat(rs.getInt("total_count")).isEqualTo(1);
                        assertThat(rs.getBigDecimal("total_pct")).isEqualByComparingTo("50.00");

                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getString("canonical_name")).isEqualTo("Kotlin");
                        assertThat(rs.getInt("total_count")).isEqualTo(1);
                        assertThat(rs.getBigDecimal("total_pct")).isEqualByComparingTo("50.00");

                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getString("canonical_name")).isEqualTo("OAuth");
                        assertThat(rs.getString("item_type")).isEqualTo("TECH_STACK");
                        assertThat(rs.getInt("total_count")).isEqualTo(1);
                        assertThat(rs.getBigDecimal("total_pct")).isEqualByComparingTo("50.00");

                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getString("canonical_name")).isEqualTo("Spark");
                        assertThat(rs.getInt("total_count")).isEqualTo(1);
                        assertThat(rs.getBigDecimal("total_pct")).isEqualByComparingTo("50.00");

                        assertThat(rs.next()).isTrue();
                        assertThat(rs.getString("canonical_name")).isEqualTo("TanStack Query");
                        assertThat(rs.getString("item_type")).isEqualTo("TECH_STACK");
                        assertThat(rs.getInt("total_count")).isEqualTo(2);
                        assertThat(rs.getBigDecimal("total_pct")).isEqualByComparingTo("100.00");

                        assertThat(rs.next()).isFalse();
                    }
                } finally {
                    stmt.execute("SET search_path TO public");
                }
            }
        } finally {
            try (Connection conn = dataSource.getConnection(); Statement stmt = conn.createStatement()) {
                stmt.execute("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
            }
        }
    }

    @Test
    void flywayV1ToV3MigrationsApplySequentiallyAndCreatePhase5AnalyticsIndexes() throws Exception {
        try (Connection conn = dataSource.getConnection(); Statement stmt = conn.createStatement()) {
            List<String> appliedVersions = new ArrayList<>();
            try (ResultSet rs = stmt.executeQuery("""
                    SELECT version, success
                    FROM flyway_schema_history
                    WHERE version IS NOT NULL
                    ORDER BY installed_rank
                    """)) {
                while (rs.next()) {
                    assertThat(rs.getBoolean("success")).isTrue();
                    appliedVersions.add(rs.getString("version"));
                }
            }
            assertThat(appliedVersions).containsExactly("1", "2", "3");

            Map<String, String> indexTables = new HashMap<>();
            Map<String, String> indexDefs = new HashMap<>();
            try (ResultSet rs = stmt.executeQuery("""
                    SELECT indexname, tablename, indexdef
                    FROM pg_indexes
                    WHERE schemaname = current_schema()
                      AND indexname IN (
                          'idx_job_postings_analytics_seniority',
                          'idx_job_postings_analytics_company',
                          'idx_job_requirements_skill_posting'
                      )
                    """)) {
                while (rs.next()) {
                    String name = rs.getString("indexname");
                    indexTables.put(name, rs.getString("tablename"));
                    indexDefs.put(name, rs.getString("indexdef"));
                }
            }

            assertThat(indexTables)
                    .containsEntry("idx_job_postings_analytics_seniority", "job_postings")
                    .containsEntry("idx_job_postings_analytics_company", "job_postings")
                    .containsEntry("idx_job_requirements_skill_posting", "job_requirements");

            assertThat(indexDefs.get("idx_job_postings_analytics_seniority"))
                    .contains("(job_domain, extraction_status, role_category_code, seniority_level, aggregation_base_at)");
            assertThat(indexDefs.get("idx_job_postings_analytics_company"))
                    .contains("(job_domain, extraction_status, company_name, role_category_code, aggregation_base_at)");
            assertThat(indexDefs.get("idx_job_requirements_skill_posting"))
                    .contains("(skill_id, posting_id, requirement_type)");
        }
    }
}
