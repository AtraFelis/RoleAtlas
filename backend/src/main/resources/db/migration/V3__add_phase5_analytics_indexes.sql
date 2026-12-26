-- RoleAtlas Schema V3: Phase 5 analytics composite indexes.
-- Supports seniority/company/period dynamic queries and skill-to-posting reverse lookups.
-- Region filtering is deferred (INT-019), so no region_group column is added.

CREATE INDEX idx_job_postings_analytics_seniority
    ON job_postings (job_domain, extraction_status, role_category_code, seniority_level, aggregation_base_at);

CREATE INDEX idx_job_postings_analytics_company
    ON job_postings (job_domain, extraction_status, company_name, role_category_code, aggregation_base_at);

CREATE INDEX idx_job_requirements_skill_posting
    ON job_requirements (skill_id, posting_id, requirement_type);
