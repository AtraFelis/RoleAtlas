package com.roleatlas;

import com.roleatlas.aggregation.service.AggregationService;
import com.roleatlas.common.AtsType;
import com.roleatlas.common.CompanyType;
import com.roleatlas.common.JobDomain;
import com.roleatlas.common.RequirementType;
import com.roleatlas.common.RoleCategoryCode;
import com.roleatlas.common.SeniorityLevel;
import com.roleatlas.common.SkillItemType;
import com.roleatlas.posting.domain.AtsCompanySource;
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
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "roleatlas.ats.sync-on-startup=false",
        "roleatlas.llm.provider=none"
})
@AutoConfigureMockMvc
class Phase5FoundationApiIntegrationTest extends PostgresIntegrationTestBase {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final Instant NOW = LocalDate.of(2026, 12, 20).atTime(12, 0).atZone(KST).toInstant();
    private static final Instant DEC_2026 = LocalDate.of(2026, 12, 10).atTime(9, 0).atZone(KST).toInstant();
    private static final Instant NOV_2026 = LocalDate.of(2026, 11, 15).atTime(9, 0).atZone(KST).toInstant();
    private static final Instant MAR_2026 = LocalDate.of(2026, 3, 15).atTime(9, 0).atZone(KST).toInstant();

    @Autowired
    private MockMvc mockMvc;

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
    void featuresEndpointReflectsGlobalHybridGatingThresholds() throws Exception {
        // Cold DB: all features disabled
        mockMvc.perform(get("/api/v1/features"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.features.trends.enabled", is(false)))
                .andExpect(jsonPath("$.features.trends.reasonCode", is("INSUFFICIENT_MONTHS")))
                .andExpect(jsonPath("$.features.companies.enabled", is(false)))
                .andExpect(jsonPath("$.features.experienceGap.enabled", is(false)))
                .andExpect(jsonPath("$.features.roleComparison.enabled", is(false)))
                .andExpect(jsonPath("$.features.personalGap.enabled", is(false)));

        // Seed 2 months but only 19 postings (below trendsMinPostings=20), 1 company with 3+ postings,
        // and BACKEND with 3 ENTRY_INTERN+JUNIOR & 3 EXPERIENCED
        seedCompanySource(NOW.minusSeconds(60));
        for (int i = 0; i < 3; i++) {
            saveExtractedPosting("ei-" + i, "Acme", "New Grad Backend", RoleCategoryCode.BACKEND,
                    i == 0 ? SeniorityLevel.ENTRY_INTERN : SeniorityLevel.JUNIOR, DEC_2026);
        }
        for (int i = 0; i < 3; i++) {
            saveExtractedPosting("exp-" + i, "Beta", "Senior Backend", RoleCategoryCode.BACKEND,
                    SeniorityLevel.EXPERIENCED, NOV_2026);
        }
        for (int i = 0; i < 13; i++) {
            saveExtractedPosting("more-" + i, "Co-" + i, "Backend Engineer", RoleCategoryCode.BACKEND,
                    SeniorityLevel.UNSPECIFIED, DEC_2026);
        }
        aggregationService.recomputeSnapshots(NOW);

        mockMvc.perform(get("/api/v1/features"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.features.trends.enabled", is(false)))
                .andExpect(jsonPath("$.features.trends.reasonCode", is("INSUFFICIENT_POSTINGS")))
                .andExpect(jsonPath("$.features.trends.currentCount", is(19)))
                .andExpect(jsonPath("$.features.trends.requiredCount", is(20)))
                .andExpect(jsonPath("$.features.companies.enabled", is(true)))
                .andExpect(jsonPath("$.features.experienceGap.enabled", is(true)))
                .andExpect(jsonPath("$.features.roleComparison.enabled", is(true)))
                .andExpect(jsonPath("$.features.personalGap.enabled", is(true)));

        // Add 20th posting -> trends becomes READY
        saveExtractedPosting("more-19", "Co-19", "Backend Engineer", RoleCategoryCode.BACKEND,
                SeniorityLevel.UNSPECIFIED, NOV_2026);
        aggregationService.recomputeSnapshots(NOW);

        mockMvc.perform(get("/api/v1/features"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.features.trends.enabled", is(true)))
                .andExpect(jsonPath("$.features.trends.reasonCode", is("READY")))
                .andExpect(jsonPath("$.features.trends.currentCount", is(2)));
    }

    @Test
    void skillCatalogReturnsSeededSkillsWithNormalizedAliases() throws Exception {
        mockMvc.perform(get("/api/v1/skills/catalog"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.skills", hasSize(greaterThan(10))))
                .andExpect(jsonPath("$.skills[?(@.canonicalName == 'Kubernetes')].aliases[*]", hasItem("k8s")))
                .andExpect(jsonPath("$.skills[0].itemType", is("TECH_STACK")));
    }

    @Test
    void demandSeniorityFilterComputesFilteredRatioExcludedUnspecifiedLowSampleAndMatchesEvidence() throws Exception {
        seedCompanySource(NOW.minusSeconds(60));
        Skill javaSkill = findSkill("Java", SkillItemType.TECH_STACK);
        Skill springSkill = findSkill("Spring", SkillItemType.TECH_STACK);

        // 2 ENTRY_INTERN, 1 EXPERIENCED, 2 UNSPECIFIED -> total 5 postings
        JobPosting ei1 = saveExtractedPosting("ei-1", "Alpha", "신입 백엔드", RoleCategoryCode.BACKEND, SeniorityLevel.ENTRY_INTERN, DEC_2026);
        JobPosting ei2 = saveExtractedPosting("ei-2", "Beta", "인턴 백엔드", RoleCategoryCode.BACKEND, SeniorityLevel.ENTRY_INTERN, DEC_2026);
        JobPosting exp1 = saveExtractedPosting("exp-1", "Gamma", "시니어 백엔드", RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, DEC_2026);
        JobPosting u1 = saveExtractedPosting("u-1", "Delta", "백엔드 개발자", RoleCategoryCode.BACKEND, SeniorityLevel.UNSPECIFIED, DEC_2026);
        JobPosting u2 = saveExtractedPosting("u-2", "Epsilon", "서버 개발자", RoleCategoryCode.BACKEND, SeniorityLevel.UNSPECIFIED, DEC_2026);

        saveRequirement(ei1, javaSkill, RequirementType.REQUIRED, "Java 21");
        saveRequirement(ei1, springSkill, RequirementType.REQUIRED, "Spring Boot");
        saveRequirement(ei2, javaSkill, RequirementType.PREFERRED, "Java");
        saveRequirement(exp1, javaSkill, RequirementType.REQUIRED, "Java 17");
        saveRequirement(u1, javaSkill, RequirementType.REQUIRED, "Java");
        saveRequirement(u2, springSkill, RequirementType.REQUIRED, "Spring");
        saveSource(ei1, "ei-1");
        saveSource(ei2, "ei-2");
        saveSource(exp1, "exp-1");
        saveSource(u1, "u-1");
        saveSource(u2, "u-2");

        aggregationService.recomputeSnapshots(NOW);

        // ALL: total 5, excludedUnspecifiedCount = 0, lowSampleWarning = false (5 >= 5)
        mockMvc.perform(get("/api/v1/roles/BACKEND/demand"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.appliedSeniority", is("ALL")))
                .andExpect(jsonPath("$.totalPostings", is(5)))
                .andExpect(jsonPath("$.excludedUnspecifiedCount", is(0)))
                .andExpect(jsonPath("$.lowSampleWarning", is(false)));

        // ENTRY_INTERN: total 2, excludedUnspecifiedCount = 2, lowSampleWarning = true (< 5)
        // Java appears in 2/2 (100%), Spring in 1/2 (50%)
        mockMvc.perform(get("/api/v1/roles/BACKEND/demand")
                        .param("requirementType", "ALL")
                        .param("seniority", "ENTRY_INTERN"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.appliedSeniority", is("ENTRY_INTERN")))
                .andExpect(jsonPath("$.totalPostings", is(2)))
                .andExpect(jsonPath("$.excludedUnspecifiedCount", is(2)))
                .andExpect(jsonPath("$.lowSampleWarning", is(true)))
                .andExpect(jsonPath("$.originalTitles", containsInAnyOrder("신입 백엔드", "인턴 백엔드")))
                .andExpect(jsonPath("$.techStacks[0].canonicalName", is("Java")))
                .andExpect(jsonPath("$.techStacks[0].postingCount", is(2)))
                .andExpect(jsonPath("$.techStacks[0].percentage", is(100.0)))
                .andExpect(jsonPath("$.techStacks[1].canonicalName", is("Spring")))
                .andExpect(jsonPath("$.techStacks[1].postingCount", is(1)))
                .andExpect(jsonPath("$.techStacks[1].percentage", is(50.0)));

        // Evidence 1:1 parity with seniority=ENTRY_INTERN
        mockMvc.perform(get("/api/v1/roles/BACKEND/items/{skillId}/evidence", javaSkill.getId())
                        .param("requirementType", "ALL")
                        .param("seniority", "ENTRY_INTERN"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount", is(2)))
                .andExpect(jsonPath("$.items[*].companyName", containsInAnyOrder("Alpha", "Beta")));

        // JUNIOR: 0 postings -> empty lists, lowSampleWarning = false, excludedUnspecifiedCount = 2
        mockMvc.perform(get("/api/v1/roles/BACKEND/demand")
                        .param("seniority", "JUNIOR"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.appliedSeniority", is("JUNIOR")))
                .andExpect(jsonPath("$.totalPostings", is(0)))
                .andExpect(jsonPath("$.excludedUnspecifiedCount", is(2)))
                .andExpect(jsonPath("$.lowSampleWarning", is(false)))
                .andExpect(jsonPath("$.techStacks", empty()))
                .andExpect(jsonPath("$.competencies", empty()));

        // Invalid seniority values (including UNSPECIFIED) -> 400
        mockMvc.perform(get("/api/v1/roles/BACKEND/demand").param("seniority", "UNSPECIFIED"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_REQUEST")));
        mockMvc.perform(get("/api/v1/roles/BACKEND/demand").param("seniority", "INVALID"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_REQUEST")));
    }

    @Test
    void evidenceSupportsCoSkillCompany12MonthWindowAndPeriodBuckets() throws Exception {
        seedCompanySource(NOW.minusSeconds(60));
        Skill javaSkill = findSkill("Java", SkillItemType.TECH_STACK);
        Skill springSkill = findSkill("Spring", SkillItemType.TECH_STACK);

        JobPosting pDec = saveExtractedPosting("dec-1", "Acme Corp", "Backend Dec", RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, DEC_2026);
        JobPosting pNov = saveExtractedPosting("nov-1", "Acme Corp", "Backend Nov", RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, NOV_2026);
        JobPosting pMar = saveExtractedPosting("mar-1", "Acme Corp", "Frontend Mar", RoleCategoryCode.FRONTEND, SeniorityLevel.JUNIOR, MAR_2026);
        JobPosting pOther = saveExtractedPosting("oth-1", "Other Co", "Backend Other", RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, DEC_2026);

        saveRequirement(pDec, javaSkill, RequirementType.REQUIRED, "Java");
        saveRequirement(pDec, springSkill, RequirementType.REQUIRED, "Spring Boot");
        saveRequirement(pNov, javaSkill, RequirementType.REQUIRED, "Java");
        saveRequirement(pMar, javaSkill, RequirementType.PREFERRED, "Java");
        saveRequirement(pOther, javaSkill, RequirementType.REQUIRED, "Java");

        saveSource(pDec, "dec-1");
        saveSource(pNov, "nov-1");
        saveSource(pMar, "mar-1");
        saveSource(pOther, "oth-1");

        aggregationService.recomputeSnapshots(NOW);

        // coSkillId: only pDec requires BOTH Java and Spring
        mockMvc.perform(get("/api/v1/roles/BACKEND/items/{skillId}/evidence", javaSkill.getId())
                        .param("coSkillId", String.valueOf(springSkill.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount", is(1)))
                .andExpect(jsonPath("$.items[0].originalTitle", is("Backend Dec")));

        // companyName + roleCode=ALL uses 12-month window and includes MAR_2026 FRONTEND posting, ordered latest-first
        mockMvc.perform(get("/api/v1/roles/ALL/items/{skillId}/evidence", javaSkill.getId())
                        .param("companyName", "Acme Corp"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roleCode", is("ALL")))
                .andExpect(jsonPath("$.totalCount", is(3)))
                .andExpect(jsonPath("$.items[0].originalTitle", is("Backend Dec")))
                .andExpect(jsonPath("$.items[1].originalTitle", is("Backend Nov")))
                .andExpect(jsonPath("$.items[2].originalTitle", is("Frontend Mar")));

        // roleCode=ALL without companyName must still return 404
        mockMvc.perform(get("/api/v1/roles/ALL/items/{skillId}/evidence", javaSkill.getId()))
                .andExpect(status().isNotFound());

        // periodBucket: month (2026-11) and quarter (2026-Q4)
        mockMvc.perform(get("/api/v1/roles/BACKEND/items/{skillId}/evidence", javaSkill.getId())
                        .param("periodBucket", "2026-11"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount", is(1)))
                .andExpect(jsonPath("$.items[0].originalTitle", is("Backend Nov")));

        mockMvc.perform(get("/api/v1/roles/BACKEND/items/{skillId}/evidence", javaSkill.getId())
                        .param("periodBucket", "2026-Q4"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount", is(3)));

        // Invalid periodBucket -> 400, unknown coSkillId -> 404
        mockMvc.perform(get("/api/v1/roles/BACKEND/items/{skillId}/evidence", javaSkill.getId())
                        .param("periodBucket", "2026-13"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_REQUEST")));

        mockMvc.perform(get("/api/v1/roles/BACKEND/items/{skillId}/evidence", javaSkill.getId())
                        .param("coSkillId", "99999999"))
                .andExpect(status().isNotFound());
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
            RoleCategoryCode role,
            SeniorityLevel seniority,
            Instant aggBaseAt
    ) {
        JobPosting posting = new JobPosting(
                key, "fp-" + key, JobDomain.IT, companyName, title, "Team",
                seniority, CompanyType.PRIVATE_PUBLIC_ATS, "Seoul", "hash-" + key, aggBaseAt, aggBaseAt
        );
        posting.markExtracted(JobDomain.IT, role, seniority, aggBaseAt);
        return jobPostingRepository.save(posting);
    }

    private void saveRequirement(JobPosting posting, Skill skill, RequirementType reqType, String originalSpelling) {
        jobRequirementRepository.save(new JobRequirement(
                posting, skill, skill.getItemType(), reqType, originalSpelling, null
        ));
    }

    private void saveSource(JobPosting posting, String externalJobId) {
        jobPostingSourceRepository.save(new JobPostingSource(
                posting, AtsType.GREENHOUSE, "sample", externalJobId,
                "https://boards.greenhouse.io/sample/jobs/" + externalJobId, DEC_2026
        ));
    }
}
