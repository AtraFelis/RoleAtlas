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

-- Refresh role_item_demand_snapshots for impacted skills using the same KST 6-month window as AggregationService.
DELETE FROM role_item_demand_snapshots ds
WHERE ds.skill_id IN (
    SELECT old_skill_id FROM _v2_skill_remap
    UNION
    SELECT target_skill_id FROM _v2_skill_remap
);

WITH impacted_targets AS (
    SELECT DISTINCT target_skill_id FROM _v2_skill_remap
),
item_counts AS (
    SELECT
        rs.role_code,
        jr.skill_id,
        s.item_type,
        COUNT(DISTINCT jr.posting_id)::int AS total_count,
        COUNT(DISTINCT CASE WHEN jr.requirement_type = 'REQUIRED' THEN jr.posting_id END)::int AS required_count,
        COUNT(DISTINCT CASE WHEN jr.requirement_type = 'PREFERRED' THEN jr.posting_id END)::int AS preferred_count,
        rs.total_postings,
        rs.computed_at
    FROM role_summary_snapshots rs
    JOIN job_postings p
      ON COALESCE(NULLIF(p.role_category_code, ''), 'OTHER') = rs.role_code
     AND p.job_domain = 'IT'
     AND p.extraction_status = 'EXTRACTED'
     AND p.aggregation_base_at >= ((rs.computed_at AT TIME ZONE 'Asia/Seoul') - INTERVAL '6 months') AT TIME ZONE 'Asia/Seoul'
     AND p.aggregation_base_at <= rs.computed_at
    JOIN job_requirements jr ON jr.posting_id = p.id
    JOIN impacted_targets it ON it.target_skill_id = jr.skill_id
    JOIN skills s ON s.id = jr.skill_id
    GROUP BY rs.role_code, jr.skill_id, s.item_type, rs.total_postings, rs.computed_at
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

-- Clean up orphaned old skill rows no longer referenced anywhere.
DELETE FROM skills s
USING _v2_skill_remap r
WHERE s.id = r.old_skill_id
  AND NOT EXISTS (SELECT 1 FROM job_requirements jr WHERE jr.skill_id = s.id)
  AND NOT EXISTS (SELECT 1 FROM role_item_demand_snapshots ds WHERE ds.skill_id = s.id)
  AND NOT EXISTS (SELECT 1 FROM skill_aliases sa WHERE sa.skill_id = s.id);
