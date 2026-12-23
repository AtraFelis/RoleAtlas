-- RoleAtlas Schema V2: Expand canonical skills and aliases based on live 32-posting LLM evaluation.
-- Preserves INT-006 separate learning axes (e.g. React vs Next.js, AWS vs EC2/S3/RDS).
-- Safely backfills existing V1 job_requirements, skill_aliases, and role_item_demand_snapshots.

INSERT INTO skills (canonical_name, item_type) VALUES
    ('TanStack Query', 'TECH_STACK'),
    ('Protobuf', 'TECH_STACK'),
    ('WebSocket', 'TECH_STACK'),
    ('Testing Library', 'TECH_STACK'),
    ('Apache Beam', 'TECH_STACK'),
    ('Tailwind CSS', 'TECH_STACK'),
    ('OAuth', 'TECH_STACK'),
    ('SSO', 'TECH_STACK'),
    ('CI/CD', 'TECH_STACK'),
    ('TCP/IP', 'TECH_STACK'),
    ('SQL', 'TECH_STACK'),
    ('C#', 'TECH_STACK'),
    ('Azure', 'TECH_STACK'),
    ('Prometheus', 'TECH_STACK'),
    ('Grafana', 'TECH_STACK'),
    ('Express', 'TECH_STACK'),
    ('Flink', 'TECH_STACK'),
    ('CUDA', 'TECH_STACK'),
    ('vLLM', 'TECH_STACK'),
    ('LangChain', 'TECH_STACK'),
    ('Playwright', 'TECH_STACK'),
    ('Jest', 'TECH_STACK'),
    ('Vitest', 'TECH_STACK'),
    ('Storybook', 'TECH_STACK'),
    ('Zustand', 'TECH_STACK'),
    ('BigQuery', 'TECH_STACK'),
    ('Bigtable', 'TECH_STACK'),
    ('JAX', 'TECH_STACK'),
    ('ONNX Runtime', 'TECH_STACK'),
    ('Mock Service Worker', 'TECH_STACK'),
    ('DevOps', 'COMPETENCY'),
    ('MLOps', 'COMPETENCY')
ON CONFLICT (canonical_name, item_type) DO NOTHING;

CREATE TEMP TABLE _v2_alias_map (
    alias_normalized VARCHAR(150) PRIMARY KEY,
    target_skill_id  BIGINT       NOT NULL,
    target_item_type VARCHAR(32)  NOT NULL
) ON COMMIT DROP;

INSERT INTO _v2_alias_map (alias_normalized, target_skill_id, target_item_type)
SELECT a.alias_normalized, s.id, s.item_type
FROM (VALUES
    ('tanstack query', 'TanStack Query', 'TECH_STACK'),
    ('react query', 'TanStack Query', 'TECH_STACK'),
    ('react-query', 'TanStack Query', 'TECH_STACK'),
    ('@tanstack/react-query', 'TanStack Query', 'TECH_STACK'),
    ('protobuf', 'Protobuf', 'TECH_STACK'),
    ('protocol buffers', 'Protobuf', 'TECH_STACK'),
    ('protocol buffer', 'Protobuf', 'TECH_STACK'),
    ('websocket', 'WebSocket', 'TECH_STACK'),
    ('websockets', 'WebSocket', 'TECH_STACK'),
    ('web socket', 'WebSocket', 'TECH_STACK'),
    ('web sockets', 'WebSocket', 'TECH_STACK'),
    ('testing library', 'Testing Library', 'TECH_STACK'),
    ('react testing library', 'Testing Library', 'TECH_STACK'),
    ('@testing-library/react', 'Testing Library', 'TECH_STACK'),
    ('beam', 'Apache Beam', 'TECH_STACK'),
    ('apache beam', 'Apache Beam', 'TECH_STACK'),
    ('tailwind', 'Tailwind CSS', 'TECH_STACK'),
    ('tailwind css', 'Tailwind CSS', 'TECH_STACK'),
    ('tailwindcss', 'Tailwind CSS', 'TECH_STACK'),
    ('oauth', 'OAuth', 'TECH_STACK'),
    ('oauth2', 'OAuth', 'TECH_STACK'),
    ('oauth 2', 'OAuth', 'TECH_STACK'),
    ('oauth 2.0', 'OAuth', 'TECH_STACK'),
    ('sso', 'SSO', 'TECH_STACK'),
    ('single sign-on', 'SSO', 'TECH_STACK'),
    ('ci/cd', 'CI/CD', 'TECH_STACK'),
    ('cicd', 'CI/CD', 'TECH_STACK'),
    ('ci / cd', 'CI/CD', 'TECH_STACK'),
    ('tcp/ip', 'TCP/IP', 'TECH_STACK'),
    ('sql', 'SQL', 'TECH_STACK'),
    ('c#', 'C#', 'TECH_STACK'),
    ('csharp', 'C#', 'TECH_STACK'),
    ('azure', 'Azure', 'TECH_STACK'),
    ('microsoft azure', 'Azure', 'TECH_STACK'),
    ('prometheus', 'Prometheus', 'TECH_STACK'),
    ('grafana', 'Grafana', 'TECH_STACK'),
    ('express', 'Express', 'TECH_STACK'),
    ('express.js', 'Express', 'TECH_STACK'),
    ('expressjs', 'Express', 'TECH_STACK'),
    ('flink', 'Flink', 'TECH_STACK'),
    ('apache flink', 'Flink', 'TECH_STACK'),
    ('cuda', 'CUDA', 'TECH_STACK'),
    ('vllm', 'vLLM', 'TECH_STACK'),
    ('langchain', 'LangChain', 'TECH_STACK'),
    ('playwright', 'Playwright', 'TECH_STACK'),
    ('jest', 'Jest', 'TECH_STACK'),
    ('vitest', 'Vitest', 'TECH_STACK'),
    ('storybook', 'Storybook', 'TECH_STACK'),
    ('zustand', 'Zustand', 'TECH_STACK'),
    ('bigquery', 'BigQuery', 'TECH_STACK'),
    ('google bigquery', 'BigQuery', 'TECH_STACK'),
    ('bigtable', 'Bigtable', 'TECH_STACK'),
    ('cloud bigtable', 'Bigtable', 'TECH_STACK'),
    ('jax', 'JAX', 'TECH_STACK'),
    ('onnx runtime', 'ONNX Runtime', 'TECH_STACK'),
    ('onnxruntime', 'ONNX Runtime', 'TECH_STACK'),
    ('mock service worker', 'Mock Service Worker', 'TECH_STACK'),
    ('msw', 'Mock Service Worker', 'TECH_STACK'),
    ('devops', 'DevOps', 'COMPETENCY'),
    ('mlops', 'MLOps', 'COMPETENCY'),
    ('ml ops', 'MLOps', 'COMPETENCY'),
    ('system design', '시스템 설계', 'COMPETENCY'),
    ('시스템 설계', '시스템 설계', 'COMPETENCY'),
    ('test automation', '테스트 자동화', 'COMPETENCY'),
    ('testing automation', '테스트 자동화', 'COMPETENCY'),
    ('테스트 자동화', '테스트 자동화', 'COMPETENCY'),
    ('performance optimization', '성능 최적화', 'COMPETENCY'),
    ('성능 최적화', '성능 최적화', 'COMPETENCY'),
    ('problem solving', '문제 해결', 'COMPETENCY'),
    ('문제 해결', '문제 해결', 'COMPETENCY'),
    ('high-traffic handling', '대규모 트래픽 처리', 'COMPETENCY'),
    ('대규모 트래픽 처리', '대규모 트래픽 처리', 'COMPETENCY'),
    ('협업 및 커뮤니케이션', '협업 및 커뮤니케이션', 'COMPETENCY')
) AS a(alias_normalized, canonical_name, item_type)
JOIN skills s
  ON s.canonical_name = a.canonical_name
 AND s.item_type = a.item_type;

-- Collect any existing V1 skill IDs whose alias or normalized canonical name maps to a V2 canonical target.
CREATE TEMP TABLE _v2_skill_remap (
    old_skill_id     BIGINT      PRIMARY KEY,
    target_skill_id  BIGINT      NOT NULL,
    target_item_type VARCHAR(32) NOT NULL
) ON COMMIT DROP;

INSERT INTO _v2_skill_remap (old_skill_id, target_skill_id, target_item_type)
SELECT DISTINCT ON (candidates.old_skill_id)
    candidates.old_skill_id,
    candidates.target_skill_id,
    candidates.target_item_type
FROM (
    SELECT
        sa.skill_id AS old_skill_id,
        m.target_skill_id,
        m.target_item_type,
        0 AS priority
    FROM skill_aliases sa
    JOIN _v2_alias_map m ON m.alias_normalized = sa.alias_normalized
    WHERE sa.skill_id <> m.target_skill_id
    UNION ALL
    SELECT
        s.id AS old_skill_id,
        m.target_skill_id,
        m.target_item_type,
        1 AS priority
    FROM skills s
    JOIN _v2_alias_map m
      ON m.alias_normalized = lower(regexp_replace(trim(s.canonical_name), '\s+', ' ', 'g'))
    WHERE s.id <> m.target_skill_id
) candidates
WHERE NOT EXISTS (
    SELECT 1 FROM _v2_alias_map tm WHERE tm.target_skill_id = candidates.old_skill_id
)
ORDER BY candidates.old_skill_id, candidates.priority, candidates.target_skill_id;

-- Backfill step 1: merge old rows into already-existing target (posting_id, skill_id, requirement_type) rows.
WITH merged_into_existing AS (
    SELECT
        t.id AS target_id,
        r.target_item_type,
        LEFT(
            (
                SELECT string_agg(tok, ', ' ORDER BY first_ord)
                FROM (
                    SELECT btrim(tok) AS tok, MIN(ord) AS first_ord
                    FROM (
                        SELECT t.original_spelling AS val, 0 AS src_ord
                        UNION ALL
                        SELECT jr.original_spelling AS val, jr.id AS src_ord
                        FROM job_requirements jr
                        JOIN _v2_skill_remap r2 ON r2.old_skill_id = jr.skill_id
                        WHERE jr.posting_id = t.posting_id
                          AND r2.target_skill_id = t.skill_id
                          AND jr.requirement_type = t.requirement_type
                    ) vals,
                    LATERAL unnest(string_to_array(vals.val, ',')) WITH ORDINALITY AS u(tok, ord_in_val)
                    CROSS JOIN LATERAL (SELECT vals.src_ord * 10000 + u.ord_in_val AS ord) o
                    WHERE btrim(tok) <> ''
                    GROUP BY btrim(tok)
                ) dedup
            ),
            200
        ) AS merged_spelling,
        COALESCE(
            t.evidence_snippet,
            (
                SELECT jr.evidence_snippet
                FROM job_requirements jr
                JOIN _v2_skill_remap r2 ON r2.old_skill_id = jr.skill_id
                WHERE jr.posting_id = t.posting_id
                  AND r2.target_skill_id = t.skill_id
                  AND jr.requirement_type = t.requirement_type
                  AND jr.evidence_snippet IS NOT NULL
                ORDER BY jr.id
                LIMIT 1
            )
        ) AS merged_snippet
    FROM job_requirements t
    JOIN (
        SELECT DISTINCT jr.posting_id, r.target_skill_id, jr.requirement_type, r.target_item_type
        FROM job_requirements jr
        JOIN _v2_skill_remap r ON r.old_skill_id = jr.skill_id
    ) r
      ON t.posting_id = r.posting_id
     AND t.skill_id = r.target_skill_id
     AND t.requirement_type = r.requirement_type
)
UPDATE job_requirements target
SET item_type = m.target_item_type,
    original_spelling = COALESCE(NULLIF(m.merged_spelling, ''), target.original_spelling),
    evidence_snippet = m.merged_snippet
FROM merged_into_existing m
WHERE target.id = m.target_id;

DELETE FROM job_requirements jr
USING _v2_skill_remap r
WHERE jr.skill_id = r.old_skill_id
  AND EXISTS (
      SELECT 1
      FROM job_requirements t
      WHERE t.posting_id = jr.posting_id
        AND t.skill_id = r.target_skill_id
        AND t.requirement_type = jr.requirement_type
  );

-- Backfill step 2: collapse remaining old rows converging onto the same (posting_id, target_skill_id, requirement_type).
CREATE TEMP TABLE _v2_req_collapse (
    keep_id          BIGINT       PRIMARY KEY,
    posting_id       BIGINT       NOT NULL,
    target_skill_id  BIGINT       NOT NULL,
    requirement_type VARCHAR(32)  NOT NULL,
    target_item_type VARCHAR(32)  NOT NULL,
    merged_spelling  VARCHAR(200) NOT NULL,
    merged_snippet   TEXT
) ON COMMIT DROP;

INSERT INTO _v2_req_collapse (
    keep_id, posting_id, target_skill_id, requirement_type, target_item_type, merged_spelling, merged_snippet
)
SELECT
    g.keep_id,
    g.posting_id,
    g.target_skill_id,
    g.requirement_type,
    g.target_item_type,
    LEFT(
        (
            SELECT string_agg(tok, ', ' ORDER BY first_ord)
            FROM (
                SELECT btrim(tok) AS tok, MIN(jr2.id * 10000 + u.ord_in_val) AS first_ord
                FROM job_requirements jr2
                JOIN _v2_skill_remap r2 ON r2.old_skill_id = jr2.skill_id
                CROSS JOIN LATERAL unnest(string_to_array(jr2.original_spelling, ',')) WITH ORDINALITY AS u(tok, ord_in_val)
                WHERE jr2.posting_id = g.posting_id
                  AND r2.target_skill_id = g.target_skill_id
                  AND jr2.requirement_type = g.requirement_type
                  AND btrim(tok) <> ''
                GROUP BY btrim(tok)
            ) dedup
        ),
        200
    ) AS merged_spelling,
    (
        SELECT jr2.evidence_snippet
        FROM job_requirements jr2
        JOIN _v2_skill_remap r2 ON r2.old_skill_id = jr2.skill_id
        WHERE jr2.posting_id = g.posting_id
          AND r2.target_skill_id = g.target_skill_id
          AND jr2.requirement_type = g.requirement_type
          AND jr2.evidence_snippet IS NOT NULL
        ORDER BY jr2.id
        LIMIT 1
    ) AS merged_snippet
FROM (
    SELECT
        MIN(jr.id) AS keep_id,
        jr.posting_id,
        r.target_skill_id,
        jr.requirement_type,
        r.target_item_type
    FROM job_requirements jr
    JOIN _v2_skill_remap r ON r.old_skill_id = jr.skill_id
    GROUP BY jr.posting_id, r.target_skill_id, jr.requirement_type, r.target_item_type
) g;

DELETE FROM job_requirements jr
USING _v2_skill_remap r, _v2_req_collapse c
WHERE jr.skill_id = r.old_skill_id
  AND jr.posting_id = c.posting_id
  AND r.target_skill_id = c.target_skill_id
  AND jr.requirement_type = c.requirement_type
  AND jr.id <> c.keep_id;

UPDATE job_requirements jr
SET skill_id = c.target_skill_id,
    item_type = c.target_item_type,
    original_spelling = c.merged_spelling,
    evidence_snippet = c.merged_snippet
FROM _v2_req_collapse c
WHERE jr.id = c.keep_id;

-- Remap existing aliases that pointed to old skills, then upsert the V2 canonical alias map.
UPDATE skill_aliases sa
SET skill_id = r.target_skill_id
FROM _v2_skill_remap r
WHERE sa.skill_id = r.old_skill_id;

INSERT INTO skill_aliases (alias_normalized, skill_id)
SELECT alias_normalized, target_skill_id
FROM _v2_alias_map
ON CONFLICT (alias_normalized) DO UPDATE SET skill_id = EXCLUDED.skill_id;

-- Backfill existing dynamically registered compound slash-separated TECH_STACK skills (e.g. 'Java/Kotlin', 'Beam/Spark').
-- Preserves atomic concepts ('CI/CD', 'TCP/IP', 'PL/SQL', 'UI/UX', 'I/O') and curated V2 canonical targets.
CREATE TEMP TABLE _v2_compound_split (
    old_skill_id     BIGINT       NOT NULL,
    part_ord         INT          NOT NULL,
    part_spelling    VARCHAR(120) NOT NULL,
    target_skill_id  BIGINT       NOT NULL,
    target_item_type VARCHAR(32)  NOT NULL,
    PRIMARY KEY (old_skill_id, part_ord)
) ON COMMIT DROP;

WITH candidate_skills AS (
    SELECT
        s.id AS old_skill_id,
        string_to_array(s.canonical_name, '/') AS raw_parts
    FROM skills s
    WHERE s.item_type = 'TECH_STACK'
      AND s.canonical_name LIKE '%/%'
      AND lower(regexp_replace(trim(s.canonical_name), '\s+', ' ', 'g')) NOT IN (
          'ci/cd', 'ci / cd', 'tcp/ip', 'pl/sql', 'ui/ux', 'i/o'
      )
      AND NOT EXISTS (
          SELECT 1 FROM _v2_alias_map tm WHERE tm.target_skill_id = s.id
      )
),
split_parts AS (
    SELECT
        cs.old_skill_id,
        u.ord::int AS part_ord,
        btrim(u.tok) AS part_spelling,
        lower(regexp_replace(btrim(u.tok), '\s+', ' ', 'g')) AS part_key,
        regexp_replace(lower(regexp_replace(btrim(u.tok), '\s+', ' ', 'g')), '\s+v?\d+(?:\.\d+)*\+?$', '') AS part_stripped_key,
        array_length(cs.raw_parts, 1) AS total_parts
    FROM candidate_skills cs
    CROSS JOIN LATERAL unnest(cs.raw_parts) WITH ORDINALITY AS u(tok, ord)
    WHERE array_length(cs.raw_parts, 1) BETWEEN 2 AND 4
),
matched_parts AS (
    SELECT
        sp.old_skill_id,
        sp.part_ord,
        sp.part_spelling,
        sp.total_parts,
        chosen.skill_id AS target_skill_id,
        ts.item_type AS target_item_type
    FROM split_parts sp
    LEFT JOIN LATERAL (
        SELECT sa.skill_id
        FROM skill_aliases sa
        WHERE sa.alias_normalized IN (sp.part_key, sp.part_stripped_key)
        ORDER BY CASE WHEN sa.alias_normalized = sp.part_key THEN 0 ELSE 1 END
        LIMIT 1
    ) chosen ON TRUE
    LEFT JOIN skills ts ON ts.id = chosen.skill_id
    WHERE sp.part_spelling <> ''
)
INSERT INTO _v2_compound_split (old_skill_id, part_ord, part_spelling, target_skill_id, target_item_type)
SELECT mp.old_skill_id, mp.part_ord, LEFT(mp.part_spelling, 120), mp.target_skill_id, mp.target_item_type
FROM matched_parts mp
WHERE mp.target_skill_id IS NOT NULL
  AND mp.target_skill_id <> mp.old_skill_id
  AND mp.old_skill_id IN (
      SELECT old_skill_id
      FROM matched_parts
      GROUP BY old_skill_id, total_parts
      HAVING COUNT(*) = total_parts
         AND COUNT(target_skill_id) = total_parts
         AND BOOL_AND(target_skill_id <> old_skill_id)
  );

INSERT INTO job_requirements (
    posting_id, skill_id, item_type, requirement_type, original_spelling, evidence_snippet
)
SELECT
    jr.posting_id,
    cs.target_skill_id,
    cs.target_item_type,
    jr.requirement_type,
    LEFT(
        (
            SELECT string_agg(tok, ', ' ORDER BY first_ord)
            FROM (
                SELECT btrim(u.tok) AS tok, MIN(cs2.part_ord) AS first_ord
                FROM job_requirements jr2
                JOIN _v2_compound_split cs2 ON cs2.old_skill_id = jr2.skill_id
                CROSS JOIN LATERAL unnest(string_to_array(cs2.part_spelling, ',')) AS u(tok)
                WHERE jr2.posting_id = jr.posting_id
                  AND cs2.target_skill_id = cs.target_skill_id
                  AND jr2.requirement_type = jr.requirement_type
                  AND btrim(u.tok) <> ''
                GROUP BY btrim(u.tok)
            ) dedup
        ),
        200
    ) AS merged_spelling,
    (
        SELECT jr2.evidence_snippet
        FROM job_requirements jr2
        JOIN _v2_compound_split cs2 ON cs2.old_skill_id = jr2.skill_id
        WHERE jr2.posting_id = jr.posting_id
          AND cs2.target_skill_id = cs.target_skill_id
          AND jr2.requirement_type = jr.requirement_type
          AND jr2.evidence_snippet IS NOT NULL
        ORDER BY jr2.id
        LIMIT 1
    ) AS merged_snippet
FROM job_requirements jr
JOIN _v2_compound_split cs ON cs.old_skill_id = jr.skill_id
GROUP BY jr.posting_id, cs.target_skill_id, cs.target_item_type, jr.requirement_type
ON CONFLICT (posting_id, skill_id, requirement_type) DO UPDATE SET
    item_type = EXCLUDED.item_type,
    original_spelling = LEFT(
        (
            SELECT string_agg(tok, ', ' ORDER BY first_ord)
            FROM (
                SELECT btrim(tok) AS tok, MIN(ord) AS first_ord
                FROM (
                    SELECT job_requirements.original_spelling AS val, 0 AS src_ord
                    UNION ALL
                    SELECT EXCLUDED.original_spelling AS val, 1 AS src_ord
                ) vals,
                LATERAL unnest(string_to_array(vals.val, ',')) WITH ORDINALITY AS u(tok, ord_in_val)
                CROSS JOIN LATERAL (SELECT vals.src_ord * 10000 + u.ord_in_val AS ord) o
                WHERE btrim(tok) <> ''
                GROUP BY btrim(tok)
            ) dedup
        ),
        200
    ),
    evidence_snippet = COALESCE(job_requirements.evidence_snippet, EXCLUDED.evidence_snippet);

DELETE FROM job_requirements jr
WHERE jr.skill_id IN (SELECT DISTINCT old_skill_id FROM _v2_compound_split);

DELETE FROM skill_aliases sa
WHERE sa.skill_id IN (SELECT DISTINCT old_skill_id FROM _v2_compound_split);

-- Refresh both role_summary_snapshots and role_item_demand_snapshots from the SAME eligible posting set
-- whenever V2 remapped or decomposed existing skills, preventing numerator/denominator drift.
CREATE TEMP TABLE _v2_impacted_skills (
    skill_id BIGINT PRIMARY KEY
) ON COMMIT DROP;

INSERT INTO _v2_impacted_skills (skill_id)
SELECT old_skill_id FROM _v2_skill_remap
UNION
SELECT target_skill_id FROM _v2_skill_remap
UNION
SELECT old_skill_id FROM _v2_compound_split
UNION
SELECT target_skill_id FROM _v2_compound_split;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM _v2_impacted_skills)
       AND EXISTS (SELECT 1 FROM role_summary_snapshots) THEN

        WITH eligible AS (
            SELECT
                rs.role_code,
                rs.computed_at,
                p.id AS posting_id,
                p.seniority_level,
                p.original_title
            FROM role_summary_snapshots rs
            JOIN job_postings p
              ON COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') = rs.role_code
             AND p.job_domain = 'IT'
             AND p.extraction_status = 'EXTRACTED'
             AND p.aggregation_base_at >= ((rs.computed_at AT TIME ZONE 'Asia/Seoul') - INTERVAL '6 months') AT TIME ZONE 'Asia/Seoul'
             AND p.aggregation_base_at <= rs.computed_at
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
        UPDATE role_summary_snapshots rs
        SET total_postings = COALESCE(c.total_postings, 0),
            entry_intern_count = COALESCE(c.entry_intern_count, 0),
            junior_count = COALESCE(c.junior_count, 0),
            experienced_count = COALESCE(c.experienced_count, 0),
            unspecified_count = COALESCE(c.unspecified_count, 0),
            original_titles_json = COALESCE(t.original_titles_json, '[]'::jsonb)
        FROM (SELECT role_code FROM role_summary_snapshots) roles
        LEFT JOIN counts c ON c.role_code = roles.role_code
        LEFT JOIN titles t ON t.role_code = roles.role_code
        WHERE rs.role_code = roles.role_code;

        DELETE FROM role_item_demand_snapshots;

        WITH eligible AS (
            SELECT
                rs.role_code,
                rs.total_postings,
                rs.computed_at,
                p.id AS posting_id
            FROM role_summary_snapshots rs
            JOIN job_postings p
              ON COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') = rs.role_code
             AND p.job_domain = 'IT'
             AND p.extraction_status = 'EXTRACTED'
             AND p.aggregation_base_at >= ((rs.computed_at AT TIME ZONE 'Asia/Seoul') - INTERVAL '6 months') AT TIME ZONE 'Asia/Seoul'
             AND p.aggregation_base_at <= rs.computed_at
        ),
        item_counts AS (
            SELECT
                e.role_code,
                jr.skill_id,
                s.item_type,
                COUNT(DISTINCT jr.posting_id)::int AS total_count,
                COUNT(DISTINCT CASE WHEN jr.requirement_type = 'REQUIRED' THEN jr.posting_id END)::int AS required_count,
                COUNT(DISTINCT CASE WHEN jr.requirement_type = 'PREFERRED' THEN jr.posting_id END)::int AS preferred_count,
                e.total_postings,
                e.computed_at
            FROM eligible e
            JOIN job_requirements jr ON jr.posting_id = e.posting_id
            JOIN skills s ON s.id = jr.skill_id
            GROUP BY e.role_code, jr.skill_id, s.item_type, e.total_postings, e.computed_at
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
                WHEN ic.total_postings = 0 THEN NULL
                ELSE ROUND((ic.total_count::numeric * 100.0) / ic.total_postings, 2)
            END,
            ic.required_count,
            CASE
                WHEN ic.total_postings = 0 THEN NULL
                ELSE ROUND((ic.required_count::numeric * 100.0) / ic.total_postings, 2)
            END,
            ic.preferred_count,
            CASE
                WHEN ic.total_postings = 0 THEN NULL
                ELSE ROUND((ic.preferred_count::numeric * 100.0) / ic.total_postings, 2)
            END,
            ic.computed_at
        FROM item_counts ic;
    END IF;
END $$;

-- Clean up orphaned old skill rows no longer referenced anywhere.
DELETE FROM skills s
WHERE s.id IN (
    SELECT old_skill_id FROM _v2_skill_remap
    UNION
    SELECT old_skill_id FROM _v2_compound_split
)
  AND NOT EXISTS (SELECT 1 FROM job_requirements jr WHERE jr.skill_id = s.id)
  AND NOT EXISTS (SELECT 1 FROM role_item_demand_snapshots ds WHERE ds.skill_id = s.id)
  AND NOT EXISTS (SELECT 1 FROM skill_aliases sa WHERE sa.skill_id = s.id);
