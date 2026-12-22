package com.roleatlas;

import com.roleatlas.aggregation.service.AggregationService;
import com.roleatlas.common.AtsType;
import com.roleatlas.common.BatchTriggerType;
import com.roleatlas.common.CompanyType;
import com.roleatlas.common.JobDomain;
import com.roleatlas.common.RequirementType;
import com.roleatlas.common.RoleCategoryCode;
import com.roleatlas.common.SeniorityLevel;
import com.roleatlas.common.SkillItemType;
import com.roleatlas.posting.domain.AtsCompanySource;
import com.roleatlas.posting.domain.BatchRun;
import com.roleatlas.posting.domain.JobPosting;
import com.roleatlas.posting.domain.JobPostingSource;
import com.roleatlas.posting.domain.JobRequirement;
import com.roleatlas.posting.domain.Skill;
import com.roleatlas.posting.repository.AtsCompanySourceRepository;
import com.roleatlas.posting.repository.BatchRunRepository;
import com.roleatlas.posting.repository.JobPostingRepository;
import com.roleatlas.posting.repository.JobPostingSourceRepository;
import com.roleatlas.posting.repository.JobRequirementRepository;
import com.roleatlas.posting.repository.RoleItemDemandSnapshotRepository;
import com.roleatlas.posting.repository.RoleSummarySnapshotRepository;
import com.roleatlas.posting.repository.SkillRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.time.ZoneId;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "roleatlas.ats.sync-on-startup=false",
        "roleatlas.llm.provider=none"
})
@AutoConfigureMockMvc
class RoleDashboardApiIntegrationTest extends PostgresIntegrationTestBase {

    private static final Instant NOW = Instant.parse("2026-12-20T03:00:00Z");
    private static final Instant WITHIN_SIX_MONTHS = NOW.atZone(ZoneId.of("Asia/Seoul")).minusMonths(2).toInstant();
    private static final Instant OLDER_THAN_SIX_MONTHS = NOW.atZone(ZoneId.of("Asia/Seoul")).minusMonths(7).toInstant();

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcClient jdbcClient;

    @Autowired
    private AggregationService aggregationService;

    @Autowired
    private AtsCompanySourceRepository sourceCompanyRepository;

    @Autowired
    private BatchRunRepository batchRunRepository;

    @Autowired
    private JobPostingRepository jobPostingRepository;

    @Autowired
    private JobPostingSourceRepository jobPostingSourceRepository;

    @Autowired
    private JobRequirementRepository jobRequirementRepository;

    @Autowired
    private SkillRepository skillRepository;

    @Autowired
    private RoleSummarySnapshotRepository summaryRepository;

    @Autowired
    private RoleItemDemandSnapshotRepository demandRepository;

    @BeforeEach
    @AfterEach
    void cleanup() {
        demandRepository.deleteAll();
        summaryRepository.deleteAll();
        jobRequirementRepository.deleteAll();
        jobPostingSourceRepository.deleteAll();
        jobPostingRepository.deleteAll();
        batchRunRepository.deleteAll();
        sourceCompanyRepository.deleteAll();
    }

    @Test
    void rolesEndpointReturnsTenRolesWithDefaultRoleAndColdDbFallback() throws Exception {
        // Cold DB (before any batch run / snapshots)
        mockMvc.perform(get("/api/v1/roles"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.defaultRoleCode", is("BACKEND")))
                .andExpect(jsonPath("$.sourceScopeLabel", is("공개 ATS 테크 기업 표본")))
                .andExpect(jsonPath("$.windowMonths", is(6)))
                .andExpect(jsonPath("$.lastCollectedAt", nullValue()))
                .andExpect(jsonPath("$.roles", hasSize(10)))
                .andExpect(jsonPath("$.roles[9].roleCode", is("OTHER")));

        // Seed 2 FRONTEND postings and 1 BACKEND posting -> defaultRoleCode must switch to FRONTEND
        seedCompanySource(NOW.minusSeconds(120));
        saveExtractedPosting("be-1", "Acme", "Backend Engineer", JobDomain.IT, RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, WITHIN_SIX_MONTHS);
        saveExtractedPosting("fe-1", "Beta", "Frontend Engineer", JobDomain.IT, RoleCategoryCode.FRONTEND, SeniorityLevel.ENTRY_INTERN, WITHIN_SIX_MONTHS);
        saveExtractedPosting("fe-2", "Gamma", "Web Engineer", JobDomain.IT, RoleCategoryCode.FRONTEND, SeniorityLevel.JUNIOR, WITHIN_SIX_MONTHS);
        aggregationService.recomputeSnapshots(NOW);

        mockMvc.perform(get("/api/v1/roles"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.defaultRoleCode", is("FRONTEND")))
                .andExpect(jsonPath("$.roles", hasSize(10)))
                .andExpect(jsonPath("$.roles[0].roleCode", is("BACKEND")))
                .andExpect(jsonPath("$.roles[0].totalPostings", is(1)))
                .andExpect(jsonPath("$.roles[1].roleCode", is("FRONTEND")))
                .andExpect(jsonPath("$.roles[1].totalPostings", is(2)))
                .andExpect(jsonPath("$.roles[9].roleCode", is("OTHER")))
                .andExpect(jsonPath("$.lastCollectedAt", is(NOW.minusSeconds(120).toString())));
    }

    @Test
    void demandEndpointSwitchesRequirementTypeWithConstantDenominatorAndTieBreaking() throws Exception {
        seedCompanySource(NOW.minusSeconds(60));
        Skill javaSkill = findSkill("Java", SkillItemType.TECH_STACK);
        Skill kotlinSkill = findSkill("Kotlin", SkillItemType.TECH_STACK);
        Skill redisSkill = findSkill("Redis", SkillItemType.TECH_STACK);
        Skill awsSkill = findSkill("AWS", SkillItemType.TECH_STACK);
        Skill systemDesign = findSkill("시스템 설계", SkillItemType.COMPETENCY);
        Skill traffic = findSkill("대규모 트래픽 처리", SkillItemType.COMPETENCY);

        // 4 BACKEND postings: 1 ENTRY_INTERN, 1 JUNIOR, 2 EXPERIENCED -> entryJuniorSharePct = 50.00
        JobPosting p0 = saveExtractedPosting("be-0", "Alpha", "서버 개발자", JobDomain.IT, RoleCategoryCode.BACKEND, SeniorityLevel.ENTRY_INTERN, WITHIN_SIX_MONTHS);
        JobPosting p1 = saveExtractedPosting("be-1", "Beta", "Backend Engineer", JobDomain.IT, RoleCategoryCode.BACKEND, SeniorityLevel.JUNIOR, WITHIN_SIX_MONTHS);
        JobPosting p2 = saveExtractedPosting("be-2", "Gamma", "Backend Engineer", JobDomain.IT, RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, WITHIN_SIX_MONTHS);
        JobPosting p3 = saveExtractedPosting("be-3", "Delta", "Backend Engineer", JobDomain.IT, RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, WITHIN_SIX_MONTHS);

        // Tie-break test on ALL (postingCount=2 each):
        // - Java: total=2, required=2, preferred=0 -> beats Kotlin (total=2, required=1, preferred=1)
        // - AWS:  total=2, required=1, preferred=1 -> beats Kotlin alphabetically on canonicalName ASC
        // - Redis: total=1, required=0, preferred=1 -> omitted from REQUIRED
        saveRequirement(p0, javaSkill, RequirementType.REQUIRED, "Java 21", null);
        saveRequirement(p1, javaSkill, RequirementType.REQUIRED, "Java 17", null);
        saveRequirement(p0, kotlinSkill, RequirementType.REQUIRED, "Kotlin", null);
        saveRequirement(p1, kotlinSkill, RequirementType.PREFERRED, "Kotlin", null);
        saveRequirement(p0, awsSkill, RequirementType.REQUIRED, "AWS", null);
        saveRequirement(p2, awsSkill, RequirementType.PREFERRED, "Amazon Web Services", null);
        saveRequirement(p3, redisSkill, RequirementType.PREFERRED, "Redis", null);

        saveRequirement(p0, systemDesign, RequirementType.REQUIRED, "시스템 설계", null);
        saveRequirement(p1, traffic, RequirementType.PREFERRED, "대규모 트래픽", null);

        aggregationService.recomputeSnapshots(NOW);

        // ALL view
        mockMvc.perform(get("/api/v1/roles/BACKEND/demand"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roleCode", is("BACKEND")))
                .andExpect(jsonPath("$.requirementType", is("ALL")))
                .andExpect(jsonPath("$.totalPostings", is(4)))
                .andExpect(jsonPath("$.sourceScopeLabel", is("공개 ATS 테크 기업 표본")))
                .andExpect(jsonPath("$.originalTitles", contains("Backend Engineer", "서버 개발자")))
                .andExpect(jsonPath("$.sampleComposition.entryInternCount", is(1)))
                .andExpect(jsonPath("$.sampleComposition.juniorCount", is(1)))
                .andExpect(jsonPath("$.sampleComposition.experiencedCount", is(2)))
                .andExpect(jsonPath("$.sampleComposition.unspecifiedCount", is(0)))
                .andExpect(jsonPath("$.sampleComposition.entryJuniorSharePct", is(50.0)))
                .andExpect(jsonPath("$.techStacks", hasSize(4)))
                .andExpect(jsonPath("$.techStacks[0].canonicalName", is("Java")))
                .andExpect(jsonPath("$.techStacks[0].postingCount", is(2)))
                .andExpect(jsonPath("$.techStacks[0].percentage", is(50.0)))
                .andExpect(jsonPath("$.techStacks[1].canonicalName", is("AWS")))
                .andExpect(jsonPath("$.techStacks[2].canonicalName", is("Kotlin")))
                .andExpect(jsonPath("$.techStacks[3].canonicalName", is("Redis")))
                .andExpect(jsonPath("$.competencies", hasSize(2)));

        // REQUIRED view: denominator stays 4, Redis (0 required) omitted
        mockMvc.perform(get("/api/v1/roles/BACKEND/demand").param("requirementType", "REQUIRED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requirementType", is("REQUIRED")))
                .andExpect(jsonPath("$.totalPostings", is(4)))
                .andExpect(jsonPath("$.techStacks", hasSize(3)))
                .andExpect(jsonPath("$.techStacks[0].canonicalName", is("Java")))
                .andExpect(jsonPath("$.techStacks[0].postingCount", is(2)))
                .andExpect(jsonPath("$.techStacks[0].percentage", is(50.0)))
                .andExpect(jsonPath("$.techStacks[1].canonicalName", is("AWS")))
                .andExpect(jsonPath("$.techStacks[1].postingCount", is(1)))
                .andExpect(jsonPath("$.techStacks[2].canonicalName", is("Kotlin")))
                .andExpect(jsonPath("$.techStacks[2].postingCount", is(1)))
                .andExpect(jsonPath("$.competencies", hasSize(1)))
                .andExpect(jsonPath("$.competencies[0].canonicalName", is("시스템 설계")));

        // PREFERRED view: denominator stays 4, Java (0 preferred) omitted
        mockMvc.perform(get("/api/v1/roles/BACKEND/demand").param("requirementType", "PREFERRED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requirementType", is("PREFERRED")))
                .andExpect(jsonPath("$.totalPostings", is(4)))
                .andExpect(jsonPath("$.techStacks", hasSize(3)))
                .andExpect(jsonPath("$.techStacks[0].canonicalName", is("AWS")))
                .andExpect(jsonPath("$.techStacks[1].canonicalName", is("Kotlin")))
                .andExpect(jsonPath("$.techStacks[2].canonicalName", is("Redis")))
                .andExpect(jsonPath("$.competencies", hasSize(1)))
                .andExpect(jsonPath("$.competencies[0].canonicalName", is("대규모 트래픽 처리")));
    }

    @Test
    void evidenceEndpointMatchesDemandCountsOneToOneAndMergesAllAndSources() throws Exception {
        seedCompanySource(NOW.minusSeconds(30));
        Skill javaSkill = findSkill("Java", SkillItemType.TECH_STACK);
        Skill dockerSkill = findSkill("Docker", SkillItemType.TECH_STACK);

        // 12 REQUIRED Java postings (Case 4) + 1 PREFERRED + 1 UNSPECIFIED
        JobPosting first = null;
        for (int i = 0; i < 12; i++) {
            JobPosting p = saveExtractedPosting(
                    "java-req-" + i,
                    "Corp-" + i,
                    "Backend Engineer " + i,
                    JobDomain.IT,
                    RoleCategoryCode.BACKEND,
                    SeniorityLevel.EXPERIENCED,
                    WITHIN_SIX_MONTHS.plusSeconds(i * 60L)
            );
            saveSource(p, AtsType.GREENHOUSE, "corp", "gh-" + i, "https://boards.greenhouse.io/corp/jobs/" + i, true);
            if (i == 0) {
                // Duplicate merged source on same posting -> still 1 evidence row, 2 sourceLinks
                saveSource(p, AtsType.LEVER, "corp", "lv-0", "https://jobs.lever.co/corp/0", true);
                saveRequirement(p, javaSkill, RequirementType.REQUIRED, "Java 17", "Java 17 experience required.");
                // Docker in BOTH REQUIRED and PREFERRED on same posting -> 1 row in ALL mode
                saveRequirement(p, dockerSkill, RequirementType.REQUIRED, "Docker", null);
                saveRequirement(p, dockerSkill, RequirementType.PREFERRED, "Docker CI/CD", null);
                first = p;
            } else {
                // quote_storage_allowed=false baseline: evidence_snippet=NULL -> evidenceSnippets=[]
                saveRequirement(p, javaSkill, RequirementType.REQUIRED, "Java 17", null);
            }
        }

        JobPosting pref = saveExtractedPosting("java-pref", "PrefCorp", "Server Dev", JobDomain.IT, RoleCategoryCode.BACKEND, SeniorityLevel.JUNIOR, WITHIN_SIX_MONTHS);
        saveSource(pref, AtsType.ASHBY, "pref", "a-1", "https://jobs.ashbyhq.com/pref/a-1", true);
        saveRequirement(pref, javaSkill, RequirementType.PREFERRED, "Java", null);

        JobPosting unspec = saveExtractedPosting("java-unspec", "UnspecCorp", "Platform Dev", JobDomain.IT, RoleCategoryCode.BACKEND, SeniorityLevel.UNSPECIFIED, WITHIN_SIX_MONTHS);
        saveSource(unspec, AtsType.GREENHOUSE, "unspec", "u-1", "https://boards.greenhouse.io/unspec/jobs/u-1", true);
        saveRequirement(unspec, javaSkill, RequirementType.UNSPECIFIED, "Java 21", null);

        // Excluded postings: >6 months, future, NON_IT, PENDING
        JobPosting old = saveExtractedPosting("java-old", "OldCorp", "Old Backend", JobDomain.IT, RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, OLDER_THAN_SIX_MONTHS);
        saveRequirement(old, javaSkill, RequirementType.REQUIRED, "Java", null);
        JobPosting future = saveExtractedPosting("java-future", "FutureCorp", "Future Backend", JobDomain.IT, RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, NOW.plusSeconds(86400));
        saveRequirement(future, javaSkill, RequirementType.REQUIRED, "Java", null);
        JobPosting nonIt = saveExtractedPosting("java-nonit", "NonItCorp", "Recruiter", JobDomain.NON_IT, RoleCategoryCode.OTHER, SeniorityLevel.EXPERIENCED, WITHIN_SIX_MONTHS);
        saveRequirement(nonIt, javaSkill, RequirementType.REQUIRED, "Java", null);
        JobPosting pending = new JobPosting(
                "java-pending", "fp-pending", JobDomain.IT, "PendingCorp", "Backend", "Team",
                SeniorityLevel.EXPERIENCED, CompanyType.PRIVATE_PUBLIC_ATS, "Seoul", "hash-pending", WITHIN_SIX_MONTHS, WITHIN_SIX_MONTHS
        );
        pending = jobPostingRepository.save(pending);
        saveRequirement(pending, javaSkill, RequirementType.REQUIRED, "Java", null);

        aggregationService.recomputeSnapshots(NOW);

        // Demand count parity check for Java
        mockMvc.perform(get("/api/v1/roles/BACKEND/demand").param("requirementType", "REQUIRED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.techStacks[0].canonicalName", is("Java")))
                .andExpect(jsonPath("$.techStacks[0].postingCount", is(12)));

        // Evidence pagination (size=5) for Java REQUIRED -> totalCount=12, page 0 has 5 rows, page 2 has 2 rows
        mockMvc.perform(get("/api/v1/roles/BACKEND/items/{skillId}/evidence", javaSkill.getId())
                        .param("requirementType", "REQUIRED")
                        .param("page", "0")
                        .param("size", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roleCode", is("BACKEND")))
                .andExpect(jsonPath("$.skillId", is(javaSkill.getId().intValue())))
                .andExpect(jsonPath("$.canonicalName", is("Java")))
                .andExpect(jsonPath("$.requirementType", is("REQUIRED")))
                .andExpect(jsonPath("$.totalCount", is(12)))
                .andExpect(jsonPath("$.page", is(0)))
                .andExpect(jsonPath("$.size", is(5)))
                .andExpect(jsonPath("$.items", hasSize(5)))
                .andExpect(jsonPath("$.items[0].evidenceSnippets", empty()));

        // Last page (page=2, size=5) contains posting 0 (oldest aggregation_base_at) with 2 sourceLinks + allowed snippet
        mockMvc.perform(get("/api/v1/roles/BACKEND/items/{skillId}/evidence", javaSkill.getId())
                        .param("requirementType", "REQUIRED")
                        .param("page", "2")
                        .param("size", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount", is(12)))
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.items[1].postingId", is(first.getId().intValue())))
                .andExpect(jsonPath("$.items[1].sourceLinks", hasSize(2)))
                .andExpect(jsonPath("$.items[1].requirementTypes", contains("REQUIRED")))
                .andExpect(jsonPath("$.items[1].originalSpellings", contains("Java 17")))
                .andExpect(jsonPath("$.items[1].evidenceSnippets", contains("Java 17 experience required.")));

        // ALL mode for Java includes REQUIRED (12) + PREFERRED (1) + UNSPECIFIED (1) = 14
        mockMvc.perform(get("/api/v1/roles/BACKEND/items/{skillId}/evidence", javaSkill.getId())
                        .param("requirementType", "ALL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount", is(14)))
                .andExpect(jsonPath("$.items", hasSize(14)));

        // ALL mode for Docker merges REQUIRED + PREFERRED on the same posting into 1 row
        mockMvc.perform(get("/api/v1/roles/BACKEND/items/{skillId}/evidence", dockerSkill.getId())
                        .param("requirementType", "ALL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount", is(1)))
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].requirementTypes", contains("REQUIRED", "PREFERRED")))
                .andExpect(jsonPath("$.items[0].originalSpellings", contains("Docker", "Docker CI/CD")))
                .andExpect(jsonPath("$.items[0].evidenceSnippets", empty()));
    }

    @Test
    void evidenceEndpointPreservesClosedAndUnavailablePostings() throws Exception {
        seedCompanySource(NOW);
        Skill javaSkill = findSkill("Java", SkillItemType.TECH_STACK);

        JobPosting openPosting = saveExtractedPosting("s-open", "OpenCorp", "Java Dev 1", JobDomain.IT, RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, WITHIN_SIX_MONTHS.plusSeconds(120));
        JobPosting closedPosting = saveExtractedPosting("s-closed", "ClosedCorp", "Java Dev 2", JobDomain.IT, RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, WITHIN_SIX_MONTHS.plusSeconds(60));
        closedPosting.markClosed(NOW.minusSeconds(3600));
        closedPosting = jobPostingRepository.save(closedPosting);

        JobPosting unavailablePosting = saveExtractedPosting("s-unavail", "GoneCorp", "Java Dev 3", JobDomain.IT, RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, WITHIN_SIX_MONTHS);
        jdbcClient.sql("UPDATE job_postings SET status = 'UNAVAILABLE' WHERE id = :id")
                .param("id", unavailablePosting.getId())
                .update();

        saveSource(openPosting, AtsType.GREENHOUSE, "open", "1", "https://boards.greenhouse.io/open/jobs/1", true);
        saveSource(closedPosting, AtsType.GREENHOUSE, "closed", "2", "https://boards.greenhouse.io/closed/jobs/2", false);
        saveSource(unavailablePosting, AtsType.ASHBY, "gone", "3", "https://jobs.ashbyhq.com/gone/3", false);

        saveRequirement(openPosting, javaSkill, RequirementType.REQUIRED, "Java 17", null);
        saveRequirement(closedPosting, javaSkill, RequirementType.REQUIRED, "Java 21", null);
        saveRequirement(unavailablePosting, javaSkill, RequirementType.REQUIRED, "Java", "Allowed snippet");

        aggregationService.recomputeSnapshots(NOW);

        mockMvc.perform(get("/api/v1/roles/BACKEND/items/{skillId}/evidence", javaSkill.getId())
                        .param("requirementType", "REQUIRED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount", is(3)))
                .andExpect(jsonPath("$.items", hasSize(3)))
                .andExpect(jsonPath("$.items[0].status", is("OPEN")))
                .andExpect(jsonPath("$.items[1].status", is("CLOSED")))
                .andExpect(jsonPath("$.items[1].companyName", is("ClosedCorp")))
                .andExpect(jsonPath("$.items[1].originalSpellings", contains("Java 21")))
                .andExpect(jsonPath("$.items[2].status", is("UNAVAILABLE")))
                .andExpect(jsonPath("$.items[2].companyName", is("GoneCorp")))
                .andExpect(jsonPath("$.items[2].originalSpellings", contains("Java")))
                .andExpect(jsonPath("$.items[2].evidenceSnippets", contains("Allowed snippet")));
    }

    @Test
    void emptyRoleReturnsNullPercentagesAndEmptyEvidence() throws Exception {
        seedCompanySource(NOW);
        Skill javaSkill = findSkill("Java", SkillItemType.TECH_STACK);
        saveExtractedPosting("be-1", "Acme", "Backend Engineer", JobDomain.IT, RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, WITHIN_SIX_MONTHS);
        aggregationService.recomputeSnapshots(NOW);

        mockMvc.perform(get("/api/v1/roles/SECURITY/demand"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roleCode", is("SECURITY")))
                .andExpect(jsonPath("$.totalPostings", is(0)))
                .andExpect(jsonPath("$.originalTitles", empty()))
                .andExpect(jsonPath("$.sampleComposition.entryJuniorSharePct", nullValue()))
                .andExpect(jsonPath("$.techStacks", empty()))
                .andExpect(jsonPath("$.competencies", empty()));

        mockMvc.perform(get("/api/v1/roles/SECURITY/items/{skillId}/evidence", javaSkill.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roleCode", is("SECURITY")))
                .andExpect(jsonPath("$.totalCount", is(0)))
                .andExpect(jsonPath("$.items", empty()));
    }

    @Test
    void healthAndErrorResponsesFollowConsistentJsonContract() throws Exception {
        seedCompanySource(NOW.minusSeconds(10));
        BatchRun run = new BatchRun(BatchTriggerType.MANUAL_CLI, NOW.minusSeconds(300));
        run.markCompleted(10, 8, NOW.minusSeconds(20));
        batchRunRepository.save(run);

        Skill javaSkill = findSkill("Java", SkillItemType.TECH_STACK);

        mockMvc.perform(get("/api/v1/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("UP")))
                .andExpect(jsonPath("$.db", is("UP")))
                .andExpect(jsonPath("$.lastBatchStatus", is("COMPLETED")))
                .andExpect(jsonPath("$.lastCollectedAt", is(NOW.minusSeconds(10).toString())));

        // 404 unknown roleCode
        mockMvc.perform(get("/api/v1/roles/INVALID_ROLE/demand"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code", is("NOT_FOUND")))
                .andExpect(jsonPath("$.status", is(404)))
                .andExpect(jsonPath("$.message", not(containsString("Exception"))));

        // 404 unknown skillId
        mockMvc.perform(get("/api/v1/roles/BACKEND/items/99999999/evidence"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code", is("NOT_FOUND")))
                .andExpect(jsonPath("$.status", is(404)));

        // 400 non-numeric skillId
        mockMvc.perform(get("/api/v1/roles/BACKEND/items/not-a-number/evidence"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_PARAMETER")))
                .andExpect(jsonPath("$.status", is(400)));

        // 400 invalid requirementType (including UNSPECIFIED)
        mockMvc.perform(get("/api/v1/roles/BACKEND/demand").param("requirementType", "UNSPECIFIED"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_REQUEST")))
                .andExpect(jsonPath("$.status", is(400)));

        // 400 invalid page/size bounds
        mockMvc.perform(get("/api/v1/roles/BACKEND/items/{skillId}/evidence", javaSkill.getId()).param("page", "-1"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_REQUEST")));

        mockMvc.perform(get("/api/v1/roles/BACKEND/items/{skillId}/evidence", javaSkill.getId()).param("size", "0"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_REQUEST")));

        mockMvc.perform(get("/api/v1/roles/BACKEND/items/{skillId}/evidence", javaSkill.getId()).param("size", "51"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_REQUEST")));

        // 405 unsupported HTTP method on read-only route
        mockMvc.perform(post("/api/v1/roles"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.code", is("METHOD_NOT_ALLOWED")))
                .andExpect(jsonPath("$.status", is(405)));
    }

    private void seedCompanySource(Instant lastFetchedAt) {
        AtsCompanySource source = new AtsCompanySource(
                AtsType.GREENHOUSE, "sample", "Sample Corp", CompanyType.PRIVATE_PUBLIC_ATS, false, true, lastFetchedAt
        );
        source.markFetched(lastFetchedAt);
        sourceCompanyRepository.save(source);
    }

    private Skill findSkill(String canonicalName, SkillItemType itemType) {
        return skillRepository.findByCanonicalNameIgnoreCaseAndItemType(canonicalName, itemType).orElseThrow();
    }

    private JobPosting saveExtractedPosting(
            String key,
            String companyName,
            String title,
            JobDomain domain,
            RoleCategoryCode role,
            SeniorityLevel seniority,
            Instant aggBaseAt
    ) {
        JobPosting posting = new JobPosting(
                key, "fp-" + key, domain, companyName, title, "Team",
                seniority, CompanyType.PRIVATE_PUBLIC_ATS, "Seoul", "hash-" + key, aggBaseAt, aggBaseAt
        );
        posting.markExtracted(domain, role, seniority, aggBaseAt);
        return jobPostingRepository.save(posting);
    }

    private void saveRequirement(
            JobPosting posting,
            Skill skill,
            RequirementType reqType,
            String originalSpelling,
            String evidenceSnippet
    ) {
        jobRequirementRepository.save(new JobRequirement(
                posting, skill, skill.getItemType(), reqType, originalSpelling, evidenceSnippet
        ));
    }

    private void saveSource(
            JobPosting posting,
            AtsType atsType,
            String boardToken,
            String externalJobId,
            String sourceUrl,
            boolean active
    ) {
        JobPostingSource source = new JobPostingSource(
                posting, atsType, boardToken, externalJobId, sourceUrl, WITHIN_SIX_MONTHS
        );
        if (!active) {
            source.markInactive();
        }
        jobPostingSourceRepository.save(source);
    }
}
