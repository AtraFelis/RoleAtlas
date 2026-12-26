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

import static org.hamcrest.Matchers.empty;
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
class Phase5CAssociationsAndCompareIntegrationTest extends PostgresIntegrationTestBase {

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
    void skillAssociationsComputeConditionalRatioMatchEvidence1To1AndHideBelowMinBase() throws Exception {
        seedCompanySource(NOW.minusSeconds(60));
        Skill javaSkill = findSkill("Java", SkillItemType.TECH_STACK);
        Skill springSkill = findSkill("Spring", SkillItemType.TECH_STACK);
        Skill postgresSkill = findSkill("PostgreSQL", SkillItemType.TECH_STACK);
        Skill goSkill = findSkill("Go", SkillItemType.TECH_STACK);

        // 6 BACKEND postings total:
        // 4 require Java: 3 also require Spring (75.0%), 2 also require PostgreSQL (50.0%)
        // 2 require Go (below minBasePostings=3 -> sufficientSample=false, associatedItems=[])
        for (int i = 0; i < 4; i++) {
            JobPosting p = saveExtractedPosting(
                    "java-" + i,
                    "Co-" + i,
                    "Backend Java " + i,
                    RoleCategoryCode.BACKEND,
                    i < 2 ? SeniorityLevel.EXPERIENCED : SeniorityLevel.JUNIOR,
                    DEC_2026
            );
            saveRequirement(p, javaSkill, RequirementType.REQUIRED, "Java");
            if (i < 3) {
                saveRequirement(p, springSkill, RequirementType.REQUIRED, "Spring Boot");
                // Duplicate requirement on same posting must NOT inflate coOccurrenceCount
                saveRequirement(p, springSkill, RequirementType.PREFERRED, "Spring");
            }
            if (i < 2) {
                saveRequirement(p, postgresSkill, RequirementType.PREFERRED, "PostgreSQL");
            }
            saveSource(p, "java-" + i);
        }
        for (int i = 0; i < 2; i++) {
            JobPosting p = saveExtractedPosting(
                    "go-" + i,
                    "GoCo-" + i,
                    "Backend Go " + i,
                    RoleCategoryCode.BACKEND,
                    SeniorityLevel.EXPERIENCED,
                    DEC_2026
            );
            saveRequirement(p, goSkill, RequirementType.REQUIRED, "Go");
            saveRequirement(p, postgresSkill, RequirementType.REQUIRED, "PostgreSQL");
            saveSource(p, "go-" + i);
        }

        aggregationService.recomputeSnapshots(NOW);

        // Spec Case 1: roleTotalPostings=6 separated from basePostingCount=4; Spring=3 (75.0%), PostgreSQL=2 (50.0%)
        mockMvc.perform(get("/api/v1/roles/BACKEND/associations/{skillId}", javaSkill.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roleCode", is("BACKEND")))
                .andExpect(jsonPath("$.roleTotalPostings", is(6)))
                .andExpect(jsonPath("$.baseSkill.canonicalName", is("Java")))
                .andExpect(jsonPath("$.basePostingCount", is(4)))
                .andExpect(jsonPath("$.sufficientSample", is(true)))
                .andExpect(jsonPath("$.associatedItems", hasSize(2)))
                .andExpect(jsonPath("$.associatedItems[0].canonicalName", is("Spring")))
                .andExpect(jsonPath("$.associatedItems[0].coOccurrenceCount", is(3)))
                .andExpect(jsonPath("$.associatedItems[0].coOccurrencePct", is(75.0)))
                .andExpect(jsonPath("$.associatedItems[1].canonicalName", is("PostgreSQL")))
                .andExpect(jsonPath("$.associatedItems[1].coOccurrenceCount", is(2)))
                .andExpect(jsonPath("$.associatedItems[1].coOccurrencePct", is(50.0)));

        // Evidence 1:1 parity: Java + Spring = 3 postings
        mockMvc.perform(get("/api/v1/roles/BACKEND/items/{skillId}/evidence", javaSkill.getId())
                        .param("coSkillId", String.valueOf(springSkill.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount", is(3)));

        // basePostingCount < 3 (Go has 2 postings) -> sufficientSample=false, associatedItems=[]
        mockMvc.perform(get("/api/v1/roles/BACKEND/associations/{skillId}", goSkill.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roleTotalPostings", is(6)))
                .andExpect(jsonPath("$.basePostingCount", is(2)))
                .andExpect(jsonPath("$.sufficientSample", is(false)))
                .andExpect(jsonPath("$.associatedItems", empty()));

        // Seniority filter narrows basePostingCount to 2 -> sufficientSample=false
        mockMvc.perform(get("/api/v1/roles/BACKEND/associations/{skillId}", javaSkill.getId())
                        .param("seniority", "EXPERIENCED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roleTotalPostings", is(4)))
                .andExpect(jsonPath("$.basePostingCount", is(2)))
                .andExpect(jsonPath("$.sufficientSample", is(false)))
                .andExpect(jsonPath("$.associatedItems", empty()));

        // Validation: invalid limit -> 400, unknown skill -> 404
        mockMvc.perform(get("/api/v1/roles/BACKEND/associations/{skillId}", javaSkill.getId())
                        .param("limit", "25"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/v1/roles/BACKEND/associations/9999999"))
                .andExpect(status().isNotFound());
    }

    @Test
    void roleComparisonSplitsCommonAndDistinctAndFlagsSampleSkew() throws Exception {
        seedCompanySource(NOW.minusSeconds(60));
        Skill javaSkill = findSkill("Java", SkillItemType.TECH_STACK);
        Skill tsSkill = findSkill("TypeScript", SkillItemType.TECH_STACK);
        Skill reactSkill = findSkill("React", SkillItemType.TECH_STACK);
        Skill springSkill = findSkill("Spring", SkillItemType.TECH_STACK);

        // BACKEND: 15 postings (all have TypeScript + Spring)
        // FULLSTACK: 5 postings (all have TypeScript + React; ratio 15:5 = 3x -> sampleSkewWarning=true)
        // FRONTEND: 6 postings (all have TypeScript + React; ratio 6:5 < 3x and both >= 5 -> sampleSkewWarning=false)
        for (int i = 0; i < 15; i++) {
            JobPosting p = saveExtractedPosting(
                    "be-" + i, "BeCo-" + i, "Backend " + i, RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, DEC_2026
            );
            saveRequirement(p, tsSkill, RequirementType.REQUIRED, "TypeScript");
            saveRequirement(p, springSkill, RequirementType.REQUIRED, "Spring");
            if (i < 5) {
                saveRequirement(p, javaSkill, RequirementType.PREFERRED, "Java");
            }
            saveSource(p, "be-" + i);
        }
        for (int i = 0; i < 5; i++) {
            JobPosting p = saveExtractedPosting(
                    "fs-" + i, "FsCo-" + i, "Fullstack " + i, RoleCategoryCode.FULLSTACK, SeniorityLevel.EXPERIENCED, DEC_2026
            );
            saveRequirement(p, tsSkill, RequirementType.REQUIRED, "TypeScript");
            saveRequirement(p, reactSkill, RequirementType.REQUIRED, "React");
            saveSource(p, "fs-" + i);
        }
        for (int i = 0; i < 6; i++) {
            JobPosting p = saveExtractedPosting(
                    "fe-" + i, "FeCo-" + i, "Frontend " + i, RoleCategoryCode.FRONTEND, SeniorityLevel.EXPERIENCED, DEC_2026
            );
            saveRequirement(p, tsSkill, RequirementType.REQUIRED, "TypeScript");
            saveRequirement(p, reactSkill, RequirementType.REQUIRED, "React");
            saveSource(p, "fe-" + i);
        }

        aggregationService.recomputeSnapshots(NOW);

        // Spec Case 2: BACKEND (15) vs FULLSTACK (5) -> 3x skew -> sampleSkewWarning=true
        // Common: TypeScript (present in both). Distinct: Spring, Java (BACKEND only), React (FULLSTACK only)
        mockMvc.perform(get("/api/v1/compare/roles")
                        .param("roleCodes", "BACKEND,FULLSTACK")
                        .param("requirementType", "ALL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roles", hasSize(2)))
                .andExpect(jsonPath("$.roles[0].roleCode", is("BACKEND")))
                .andExpect(jsonPath("$.roles[0].totalPostings", is(15)))
                .andExpect(jsonPath("$.roles[1].roleCode", is("FULLSTACK")))
                .andExpect(jsonPath("$.roles[1].totalPostings", is(5)))
                .andExpect(jsonPath("$.sampleSkewWarning", is(true)))
                .andExpect(jsonPath("$.commonTechStacks", hasSize(1)))
                .andExpect(jsonPath("$.commonTechStacks[0].canonicalName", is("TypeScript")))
                .andExpect(jsonPath("$.commonTechStacks[0].presentRoleCount", is(2)))
                .andExpect(jsonPath("$.distinctTechStacks", hasSize(3)));

        // Balanced comparison: FRONTEND (6) vs FULLSTACK (5) -> sampleSkewWarning=false
        mockMvc.perform(get("/api/v1/compare/roles")
                        .param("roleCodes", "FRONTEND,FULLSTACK"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sampleSkewWarning", is(false)))
                .andExpect(jsonPath("$.commonTechStacks", hasSize(2)))
                .andExpect(jsonPath("$.distinctTechStacks", empty()));

        // Validation: 1 role, 4 roles, duplicate roles -> 400; unknown role -> 404
        mockMvc.perform(get("/api/v1/compare/roles").param("roleCodes", "BACKEND"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/v1/compare/roles").param("roleCodes", "BACKEND,FRONTEND,FULLSTACK,DEVOPS_INFRA"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/v1/compare/roles").param("roleCodes", "BACKEND,BACKEND"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/v1/compare/roles").param("roleCodes", "BACKEND,UNKNOWN_ROLE"))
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
