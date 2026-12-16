-- RoleAtlas MVP Schema V1
-- Single source of truth for PostgreSQL schema (JPA ddl-auto=validate).
-- Safety baseline (ADR 0001): raw job posting body text is intentionally NOT stored in DB.

CREATE TABLE ats_company_sources (
    id                    BIGSERIAL PRIMARY KEY,
    ats_type              VARCHAR(32)  NOT NULL,
    board_token           VARCHAR(128) NOT NULL,
    company_name          VARCHAR(200) NOT NULL,
    company_type          VARCHAR(64)  NOT NULL DEFAULT 'PRIVATE_PUBLIC_ATS',
    quote_storage_allowed BOOLEAN      NOT NULL DEFAULT FALSE,
    enabled               BOOLEAN      NOT NULL DEFAULT TRUE,
    last_fetched_at       TIMESTAMPTZ,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_ats_company_sources_type_token UNIQUE (ats_type, board_token),
    CONSTRAINT ck_ats_company_sources_type CHECK (ats_type IN ('GREENHOUSE', 'LEVER', 'ASHBY'))
);

CREATE TABLE batch_runs (
    id              BIGSERIAL PRIMARY KEY,
    trigger_type    VARCHAR(32)  NOT NULL,
    status          VARCHAR(32)  NOT NULL,
    llm_provider    VARCHAR(64),
    llm_model       VARCHAR(128),
    fetched_count   INTEGER      NOT NULL DEFAULT 0,
    extracted_count INTEGER      NOT NULL DEFAULT 0,
    paused_reason   TEXT,
    started_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    finished_at     TIMESTAMPTZ,
    CONSTRAINT ck_batch_runs_trigger CHECK (trigger_type IN ('SCHEDULED', 'MANUAL_CLI')),
    CONSTRAINT ck_batch_runs_status CHECK (status IN ('RUNNING', 'COMPLETED', 'PAUSED_RATE_LIMIT', 'FAILED'))
);

CREATE TABLE job_postings (
    id                           BIGSERIAL PRIMARY KEY,
    dedup_candidate_key          VARCHAR(64)  NOT NULL,
    responsibilities_fingerprint TEXT         NOT NULL,
    job_domain                   VARCHAR(16)  NOT NULL,
    company_name                 VARCHAR(200) NOT NULL,
    original_title               VARCHAR(500) NOT NULL,
    department                   VARCHAR(300) NOT NULL DEFAULT '',
    role_category_code           VARCHAR(32),
    seniority_level              VARCHAR(32)  NOT NULL DEFAULT 'UNSPECIFIED',
    company_type                 VARCHAR(64)  NOT NULL DEFAULT 'PRIVATE_PUBLIC_ATS',
    location                     VARCHAR(500),
    status                       VARCHAR(32)  NOT NULL DEFAULT 'OPEN',
    content_hash                 VARCHAR(64)  NOT NULL,
    extraction_status            VARCHAR(32)  NOT NULL DEFAULT 'PENDING',
    extraction_attempts          INTEGER      NOT NULL DEFAULT 0,
    first_seen_at                TIMESTAMPTZ  NOT NULL,
    last_seen_at                 TIMESTAMPTZ  NOT NULL,
    published_at                 TIMESTAMPTZ,
    closed_at                    TIMESTAMPTZ,
    aggregation_base_at          TIMESTAMPTZ  NOT NULL,
    created_at                   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at                   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_job_postings_domain CHECK (job_domain IN ('IT', 'NON_IT')),
    CONSTRAINT ck_job_postings_seniority CHECK (seniority_level IN ('ENTRY_INTERN', 'JUNIOR', 'EXPERIENCED', 'UNSPECIFIED')),
    CONSTRAINT ck_job_postings_status CHECK (status IN ('OPEN', 'CLOSED', 'UNAVAILABLE')),
    CONSTRAINT ck_job_postings_extraction_status CHECK (extraction_status IN ('PENDING', 'EXTRACTED', 'FAILED_SCHEMA', 'FAILED_FATAL'))
);

CREATE INDEX idx_job_postings_dedup_candidate_key
    ON job_postings (dedup_candidate_key);

CREATE INDEX idx_job_postings_domain_extraction
    ON job_postings (job_domain, extraction_status);

CREATE INDEX idx_job_postings_agg_base
    ON job_postings (job_domain, extraction_status, aggregation_base_at);

CREATE INDEX idx_job_postings_role_status
    ON job_postings (role_category_code, status);

CREATE TABLE job_posting_sources (
    id              BIGSERIAL PRIMARY KEY,
    posting_id      BIGINT        NOT NULL REFERENCES job_postings (id) ON DELETE CASCADE,
    ats_type        VARCHAR(32)   NOT NULL,
    board_token     VARCHAR(128)  NOT NULL,
    external_job_id VARCHAR(255)  NOT NULL,
    source_url      VARCHAR(1000) NOT NULL,
    is_active       BOOLEAN       NOT NULL DEFAULT TRUE,
    last_seen_at    TIMESTAMPTZ   NOT NULL,
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_job_posting_sources_external UNIQUE (ats_type, board_token, external_job_id),
    CONSTRAINT ck_job_posting_sources_type CHECK (ats_type IN ('GREENHOUSE', 'LEVER', 'ASHBY'))
);

CREATE INDEX idx_job_posting_sources_posting_id
    ON job_posting_sources (posting_id);

CREATE INDEX idx_job_posting_sources_board_active
    ON job_posting_sources (ats_type, board_token, is_active);

CREATE TABLE skills (
    id             BIGSERIAL PRIMARY KEY,
    canonical_name VARCHAR(120) NOT NULL,
    item_type      VARCHAR(32)  NOT NULL,
    CONSTRAINT uq_skills_canonical_type UNIQUE (canonical_name, item_type),
    CONSTRAINT ck_skills_item_type CHECK (item_type IN ('TECH_STACK', 'COMPETENCY'))
);

CREATE TABLE skill_aliases (
    alias_normalized VARCHAR(150) PRIMARY KEY,
    skill_id         BIGINT       NOT NULL REFERENCES skills (id) ON DELETE CASCADE
);

CREATE INDEX idx_skill_aliases_skill_id
    ON skill_aliases (skill_id);

CREATE TABLE job_requirements (
    id                BIGSERIAL PRIMARY KEY,
    posting_id        BIGINT       NOT NULL REFERENCES job_postings (id) ON DELETE CASCADE,
    skill_id          BIGINT       NOT NULL REFERENCES skills (id),
    item_type         VARCHAR(32)  NOT NULL,
    requirement_type  VARCHAR(32)  NOT NULL,
    original_spelling VARCHAR(200) NOT NULL,
    evidence_snippet  TEXT,
    CONSTRAINT uq_job_requirements_posting_skill_req UNIQUE (posting_id, skill_id, requirement_type),
    CONSTRAINT ck_job_requirements_item_type CHECK (item_type IN ('TECH_STACK', 'COMPETENCY')),
    CONSTRAINT ck_job_requirements_req_type CHECK (requirement_type IN ('REQUIRED', 'PREFERRED', 'UNSPECIFIED'))
);

CREATE INDEX idx_job_requirements_posting_id
    ON job_requirements (posting_id);

CREATE INDEX idx_job_requirements_skill_req
    ON job_requirements (skill_id, requirement_type);

CREATE TABLE role_summary_snapshots (
    role_code            VARCHAR(32)  PRIMARY KEY,
    role_name            VARCHAR(100) NOT NULL,
    total_postings       INTEGER      NOT NULL DEFAULT 0,
    entry_intern_count   INTEGER      NOT NULL DEFAULT 0,
    junior_count         INTEGER      NOT NULL DEFAULT 0,
    experienced_count    INTEGER      NOT NULL DEFAULT 0,
    unspecified_count    INTEGER      NOT NULL DEFAULT 0,
    original_titles_json JSONB        NOT NULL DEFAULT '[]'::jsonb,
    last_collected_at    TIMESTAMPTZ,
    computed_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE role_item_demand_snapshots (
    role_code       VARCHAR(32)   NOT NULL REFERENCES role_summary_snapshots (role_code) ON DELETE CASCADE,
    skill_id        BIGINT        NOT NULL REFERENCES skills (id),
    item_type       VARCHAR(32)   NOT NULL,
    total_count     INTEGER       NOT NULL DEFAULT 0,
    total_pct       NUMERIC(5, 2),
    required_count  INTEGER       NOT NULL DEFAULT 0,
    required_pct    NUMERIC(5, 2),
    preferred_count INTEGER       NOT NULL DEFAULT 0,
    preferred_pct   NUMERIC(5, 2),
    computed_at     TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    PRIMARY KEY (role_code, skill_id),
    CONSTRAINT ck_role_item_demand_item_type CHECK (item_type IN ('TECH_STACK', 'COMPETENCY'))
);

CREATE INDEX idx_role_item_demand_role_type
    ON role_item_demand_snapshots (role_code, item_type);

-- Initial canonical skills & aliases seed (INT-006 normalization rules)
-- Same learning axis (Java 17 -> Java, Spring Boot -> Spring, React.js/ReactJS -> React) are merged.
-- Separate learning axes (React vs Next.js, AWS vs EC2/S3/RDS) remain distinct.
INSERT INTO skills (canonical_name, item_type) VALUES
    ('Java', 'TECH_STACK'),
    ('Spring', 'TECH_STACK'),
    ('Kotlin', 'TECH_STACK'),
    ('Python', 'TECH_STACK'),
    ('Go', 'TECH_STACK'),
    ('TypeScript', 'TECH_STACK'),
    ('JavaScript', 'TECH_STACK'),
    ('C++', 'TECH_STACK'),
    ('Rust', 'TECH_STACK'),
    ('Swift', 'TECH_STACK'),
    ('React', 'TECH_STACK'),
    ('Next.js', 'TECH_STACK'),
    ('Vue', 'TECH_STACK'),
    ('Node.js', 'TECH_STACK'),
    ('FastAPI', 'TECH_STACK'),
    ('Django', 'TECH_STACK'),
    ('Flutter', 'TECH_STACK'),
    ('React Native', 'TECH_STACK'),
    ('PostgreSQL', 'TECH_STACK'),
    ('MySQL', 'TECH_STACK'),
    ('Redis', 'TECH_STACK'),
    ('Elasticsearch', 'TECH_STACK'),
    ('Kafka', 'TECH_STACK'),
    ('Docker', 'TECH_STACK'),
    ('Kubernetes', 'TECH_STACK'),
    ('AWS', 'TECH_STACK'),
    ('EC2', 'TECH_STACK'),
    ('S3', 'TECH_STACK'),
    ('RDS', 'TECH_STACK'),
    ('GCP', 'TECH_STACK'),
    ('Terraform', 'TECH_STACK'),
    ('Linux', 'TECH_STACK'),
    ('GitHub Actions', 'TECH_STACK'),
    ('gRPC', 'TECH_STACK'),
    ('GraphQL', 'TECH_STACK'),
    ('PyTorch', 'TECH_STACK'),
    ('TensorFlow', 'TECH_STACK'),
    ('Spark', 'TECH_STACK'),
    ('대규모 트래픽 처리', 'COMPETENCY'),
    ('시스템 설계', 'COMPETENCY'),
    ('문제 해결', 'COMPETENCY'),
    ('협업 및 커뮤니케이션', 'COMPETENCY'),
    ('테스트 자동화', 'COMPETENCY'),
    ('성능 최적화', 'COMPETENCY');

INSERT INTO skill_aliases (alias_normalized, skill_id)
SELECT a.alias_normalized, s.id
FROM (VALUES
    ('java', 'Java', 'TECH_STACK'),
    ('java 8', 'Java', 'TECH_STACK'),
    ('java 11', 'Java', 'TECH_STACK'),
    ('java 17', 'Java', 'TECH_STACK'),
    ('java 21', 'Java', 'TECH_STACK'),
    ('jdk', 'Java', 'TECH_STACK'),
    ('spring', 'Spring', 'TECH_STACK'),
    ('spring boot', 'Spring', 'TECH_STACK'),
    ('springboot', 'Spring', 'TECH_STACK'),
    ('spring framework', 'Spring', 'TECH_STACK'),
    ('spring mvc', 'Spring', 'TECH_STACK'),
    ('kotlin', 'Kotlin', 'TECH_STACK'),
    ('python', 'Python', 'TECH_STACK'),
    ('python3', 'Python', 'TECH_STACK'),
    ('python 3', 'Python', 'TECH_STACK'),
    ('go', 'Go', 'TECH_STACK'),
    ('golang', 'Go', 'TECH_STACK'),
    ('typescript', 'TypeScript', 'TECH_STACK'),
    ('ts', 'TypeScript', 'TECH_STACK'),
    ('javascript', 'JavaScript', 'TECH_STACK'),
    ('js', 'JavaScript', 'TECH_STACK'),
    ('es6', 'JavaScript', 'TECH_STACK'),
    ('c++', 'C++', 'TECH_STACK'),
    ('cpp', 'C++', 'TECH_STACK'),
    ('rust', 'Rust', 'TECH_STACK'),
    ('swift', 'Swift', 'TECH_STACK'),
    ('react', 'React', 'TECH_STACK'),
    ('react.js', 'React', 'TECH_STACK'),
    ('reactjs', 'React', 'TECH_STACK'),
    ('next.js', 'Next.js', 'TECH_STACK'),
    ('nextjs', 'Next.js', 'TECH_STACK'),
    ('vue', 'Vue', 'TECH_STACK'),
    ('vue.js', 'Vue', 'TECH_STACK'),
    ('vuejs', 'Vue', 'TECH_STACK'),
    ('node.js', 'Node.js', 'TECH_STACK'),
    ('nodejs', 'Node.js', 'TECH_STACK'),
    ('node', 'Node.js', 'TECH_STACK'),
    ('fastapi', 'FastAPI', 'TECH_STACK'),
    ('django', 'Django', 'TECH_STACK'),
    ('flutter', 'Flutter', 'TECH_STACK'),
    ('react native', 'React Native', 'TECH_STACK'),
    ('postgresql', 'PostgreSQL', 'TECH_STACK'),
    ('postgres', 'PostgreSQL', 'TECH_STACK'),
    ('mysql', 'MySQL', 'TECH_STACK'),
    ('redis', 'Redis', 'TECH_STACK'),
    ('elasticsearch', 'Elasticsearch', 'TECH_STACK'),
    ('kafka', 'Kafka', 'TECH_STACK'),
    ('apache kafka', 'Kafka', 'TECH_STACK'),
    ('docker', 'Docker', 'TECH_STACK'),
    ('kubernetes', 'Kubernetes', 'TECH_STACK'),
    ('k8s', 'Kubernetes', 'TECH_STACK'),
    ('aws', 'AWS', 'TECH_STACK'),
    ('amazon web services', 'AWS', 'TECH_STACK'),
    ('ec2', 'EC2', 'TECH_STACK'),
    ('aws ec2', 'EC2', 'TECH_STACK'),
    ('s3', 'S3', 'TECH_STACK'),
    ('aws s3', 'S3', 'TECH_STACK'),
    ('rds', 'RDS', 'TECH_STACK'),
    ('aws rds', 'RDS', 'TECH_STACK'),
    ('gcp', 'GCP', 'TECH_STACK'),
    ('google cloud platform', 'GCP', 'TECH_STACK'),
    ('terraform', 'Terraform', 'TECH_STACK'),
    ('linux', 'Linux', 'TECH_STACK'),
    ('github actions', 'GitHub Actions', 'TECH_STACK'),
    ('grpc', 'gRPC', 'TECH_STACK'),
    ('graphql', 'GraphQL', 'TECH_STACK'),
    ('pytorch', 'PyTorch', 'TECH_STACK'),
    ('tensorflow', 'TensorFlow', 'TECH_STACK'),
    ('spark', 'Spark', 'TECH_STACK'),
    ('apache spark', 'Spark', 'TECH_STACK')
) AS a(alias_normalized, canonical_name, item_type)
JOIN skills s
  ON s.canonical_name = a.canonical_name
 AND s.item_type = a.item_type;
