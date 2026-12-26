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

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "roleatlas.ats.sync-on-startup=false",
        "roleatlas.llm.provider=none"
})
@AutoConfigureMockMvc
class Phase5DExperienceGapIntegrationTest extends PostgresIntegrationTestBase {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final Instant NOW = LocalDate.of(2026, 12, 20).atTime(12, 0).atZone(KST).toInstant();
    private static final Instant DEC_2026 = LocalDate.of(2026, 12, 10).atTime(9, 0).atZone(KST).toInstant();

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
    void specCase3ComputesCommonCoreExperiencedKeyUnspecifiedExcludedAndRuleSummary() throws Exception {
        seedCompanySource(NOW.minusSeconds(60));
        Skill javaSkill = findSkill("Java", SkillItemType.TECH_STACK);
        Skill k8sSkill = findSkill("Kubernetes", SkillItemType.TECH_STACK);

        // 8 ENTRY_INTERN + JUNIOR postings: Java 6/8 (75.00%), Kubernetes 1/8 (12.50%)
        for (int i = 0; i < 8; i++) {
            SeniorityLevel level = i < 3 ? SeniorityLevel.ENTRY_INTERN : SeniorityLevel.JUNIOR;
            JobPosting posting = saveExtractedPosting(
                    "ej-" + i, "EntryCo-" + i, "Junior Backend " + i,
                    RoleCategoryCode.BACKEND, level, DEC_2026
            );
            if (i < 6) {
                saveRequirement(posting, javaSkill, RequirementType.REQUIRED, "Java");
                // Duplicate requirement on same posting must not double-count
                saveRequirement(posting, javaSkill, RequirementType.PREFERRED, "Java 21");
            }
            if (i == 0) {
                saveRequirement(posting, k8sSkill, RequirementType.PREFERRED, "k8s");
            }
        }

        // 20 EXPERIENCED postings: Java 16/20 (80.00%), Kubernetes 12/20 (60.00%)
        for (int i = 0; i < 20; i++) {
            JobPosting posting = saveExtractedPosting(
                    "exp-" + i, "ExpCo-" + i, "Senior Backend " + i,
                    RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, DEC_2026
            );
            if (i < 16) {
                saveRequirement(posting, javaSkill, RequirementType.REQUIRED, "Java");
            }
            if (i < 12) {
                saveRequirement(posting, k8sSkill, RequirementType.REQUIRED, "Kubernetes");
            }
        }

        // 4 UNSPECIFIED postings (excluded from ratio denominators, reported transparently)
        for (int i = 0; i < 4; i++) {
            JobPosting posting = saveExtractedPosting(
                    "unspec-" + i, "UnspecCo-" + i, "Backend Engineer " + i,
                    RoleCategoryCode.BACKEND, SeniorityLevel.UNSPECIFIED, DEC_2026
            );
            saveRequirement(posting, k8sSkill, RequirementType.REQUIRED, "Kubernetes");
        }

        aggregationService.recomputeSnapshots(NOW);

        mockMvc.perform(get("/api/v1/roles/BACKEND/experience-gap")
                        .param("requirementType", "ALL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roleCode", is("BACKEND")))
                .andExpect(jsonPath("$.roleName", is("백엔드")))
                .andExpect(jsonPath("$.requirementType", is("ALL")))
                .andExpect(jsonPath("$.entryJuniorPostings", is(8)))
                .andExpect(jsonPath("$.experiencedPostings", is(20)))
                .andExpect(jsonPath("$.unspecifiedExcludedCount", is(4)))
                .andExpect(jsonPath("$.minPerGroup", is(3)))
                .andExpect(jsonPath("$.sufficientSample", is(true)))
                .andExpect(jsonPath("$.ruleSummary.entryCommonHighlights", contains("Java")))
                .andExpect(jsonPath("$.ruleSummary.experiencedKeyHighlights", contains("Kubernetes")))
                .andExpect(jsonPath("$.ruleSummary.summaryText", containsString("Java")))
                .andExpect(jsonPath("$.ruleSummary.summaryText", containsString("Kubernetes")))
                // Kubernetes (+47.50%p) has larger |gap| than Java (+5.00%p)
                .andExpect(jsonPath("$.items[0].canonicalName", is("Kubernetes")))
                .andExpect(jsonPath("$.items[0].entryJuniorCount", is(1)))
                .andExpect(jsonPath("$.items[0].entryJuniorPct", is(12.5)))
                .andExpect(jsonPath("$.items[0].experiencedCount", is(12)))
                .andExpect(jsonPath("$.items[0].experiencedPct", is(60.0)))
                .andExpect(jsonPath("$.items[0].gapPctPoints", is(47.5)))
                .andExpect(jsonPath("$.items[0].gapTag", is("EXPERIENCED_KEY")))
                .andExpect(jsonPath("$.items[1].canonicalName", is("Java")))
                .andExpect(jsonPath("$.items[1].entryJuniorCount", is(6)))
                .andExpect(jsonPath("$.items[1].entryJuniorPct", is(75.0)))
                .andExpect(jsonPath("$.items[1].experiencedCount", is(16)))
                .andExpect(jsonPath("$.items[1].experiencedPct", is(80.0)))
                .andExpect(jsonPath("$.items[1].gapPctPoints", is(5.0)))
                .andExpect(jsonPath("$.items[1].gapTag", is("COMMON_CORE")));
    }

    @Test
    void returnsFallbackRuleSummaryWhenNoCommonCoreOrExperiencedKeyItemsExist() throws Exception {
        seedCompanySource(NOW.minusSeconds(60));
        Skill javaSkill = findSkill("Java", SkillItemType.TECH_STACK);

        // 5 entry/junior (Java 1/5 = 20%), 5 experienced (Java 1/5 = 20%) -> gap 0%p, both < 25% -> NEUTRAL
        for (int i = 0; i < 5; i++) {
            JobPosting ej = saveExtractedPosting(
                    "n-ej-" + i, "Co-" + i, "Junior Backend " + i,
                    RoleCategoryCode.BACKEND, SeniorityLevel.JUNIOR, DEC_2026
            );
            JobPosting exp = saveExtractedPosting(
                    "n-exp-" + i, "CoX-" + i, "Senior Backend " + i,
                    RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, DEC_2026
            );
            if (i == 0) {
                saveRequirement(ej, javaSkill, RequirementType.REQUIRED, "Java");
                saveRequirement(exp, javaSkill, RequirementType.REQUIRED, "Java");
            }
        }
        aggregationService.recomputeSnapshots(NOW);

        mockMvc.perform(get("/api/v1/roles/BACKEND/experience-gap"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sufficientSample", is(true)))
                .andExpect(jsonPath("$.ruleSummary.entryCommonHighlights", empty()))
                .andExpect(jsonPath("$.ruleSummary.experiencedKeyHighlights", empty()))
                .andExpect(jsonPath("$.ruleSummary.summaryText",
                        is("신입·주니어와 경력 간 ±15%p 이상 뚜렷한 격차가 확인된 항목이 없습니다")))
                .andExpect(jsonPath("$.items[0].gapTag", is("NEUTRAL")));
    }

    @Test
    void hidesItemsAndReturnsInsufficientSampleWhenEitherGroupBelowMinimum() throws Exception {
        seedCompanySource(NOW.minusSeconds(60));
        Skill javaSkill = findSkill("Java", SkillItemType.TECH_STACK);

        // Only 2 entry/junior (< 3) vs 5 experienced
        for (int i = 0; i < 2; i++) {
            JobPosting ej = saveExtractedPosting(
                    "low-ej-" + i, "Co-" + i, "Junior Backend " + i,
                    RoleCategoryCode.BACKEND, SeniorityLevel.ENTRY_INTERN, DEC_2026
            );
            saveRequirement(ej, javaSkill, RequirementType.REQUIRED, "Java");
        }
        for (int i = 0; i < 5; i++) {
            JobPosting exp = saveExtractedPosting(
                    "low-exp-" + i, "ExpCo-" + i, "Senior Backend " + i,
                    RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, DEC_2026
            );
            saveRequirement(exp, javaSkill, RequirementType.REQUIRED, "Java");
        }
        aggregationService.recomputeSnapshots(NOW);

        mockMvc.perform(get("/api/v1/roles/BACKEND/experience-gap"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.entryJuniorPostings", is(2)))
                .andExpect(jsonPath("$.experiencedPostings", is(5)))
                .andExpect(jsonPath("$.sufficientSample", is(false)))
                .andExpect(jsonPath("$.items", empty()))
                .andExpect(jsonPath("$.ruleSummary.entryCommonHighlights", empty()))
                .andExpect(jsonPath("$.ruleSummary.experiencedKeyHighlights", empty()))
                .andExpect(jsonPath("$.ruleSummary.summaryText", containsString("3건 이상")));
    }

    @Test
    void rejectsInvalidRequirementTypeAndUnknownRoleCode() throws Exception {
        mockMvc.perform(get("/api/v1/roles/BACKEND/experience-gap")
                        .param("requirementType", "INVALID"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_REQUEST")));

        mockMvc.perform(get("/api/v1/roles/UNKNOWN_ROLE/experience-gap"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code", is("NOT_FOUND")));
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
}
