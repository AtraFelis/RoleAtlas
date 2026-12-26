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
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "roleatlas.ats.sync-on-startup=false",
        "roleatlas.llm.provider=none"
})
@AutoConfigureMockMvc
class Phase5EPersonalGapIntegrationTest extends PostgresIntegrationTestBase {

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
    void personalGapComputesMatchedMissingTop3StageLabelsTipsCoSkillsAndCrossRoleMatches() throws Exception {
        seedCompanySource(NOW.minusSeconds(60));

        Skill javaSkill = findSkill("Java", SkillItemType.TECH_STACK);
        Skill springSkill = findSkill("Spring", SkillItemType.TECH_STACK);
        Skill trafficSkill = findSkill("대규모 트래픽 처리", SkillItemType.COMPETENCY);
        Skill bigQuerySkill = findSkill("BigQuery", SkillItemType.TECH_STACK); // uncurated -> RULE_FALLBACK
        Skill zustandSkill = findSkill("Zustand", SkillItemType.TECH_STACK);   // preferred-only -> Stage 3
        Skill reactSkill = findSkill("React", SkillItemType.TECH_STACK);

        // 10 BACKEND postings:
        // - Java: 8 REQUIRED (80%) [owned]
        // - Spring: 6 REQUIRED (60%) -> Stage 1 (CURATED), co-occurs with Java & 대규모 트래픽 처리
        // - 대규모 트래픽 처리: 4 REQUIRED (40%) -> Stage 1 (CURATED), competency mixed into Top 3
        // - BigQuery: 2 REQUIRED (20%) + 1 PREFERRED (10%) -> total 30% -> Stage 2 (RULE_FALLBACK, 3 base postings -> has co-skills)
        // - Zustand: 1 PREFERRED (10%) -> Stage 3 (RULE_FALLBACK, < 3 base postings -> empty co-skills)
        for (int i = 1; i <= 10; i++) {
            SeniorityLevel seniority = i <= 4 ? SeniorityLevel.EXPERIENCED
                    : i <= 7 ? SeniorityLevel.JUNIOR
                    : SeniorityLevel.UNSPECIFIED;
            JobPosting posting = saveExtractedPosting(
                    "be-" + i,
                    "Corp-" + i,
                    "Backend Engineer " + i,
                    RoleCategoryCode.BACKEND,
                    seniority,
                    DEC_2026
            );
            saveSource(posting, "be-" + i);

            if (i <= 8) {
                saveRequirement(posting, javaSkill, RequirementType.REQUIRED, "Java 21");
            }
            if (i <= 6) {
                saveRequirement(posting, springSkill, RequirementType.REQUIRED, "Spring Boot");
            }
            if (i <= 4) {
                saveRequirement(posting, trafficSkill, RequirementType.REQUIRED, "대규모 트래픽 처리");
            }
            if (i <= 2) {
                saveRequirement(posting, bigQuerySkill, RequirementType.REQUIRED, "BigQuery");
            } else if (i == 3) {
                saveRequirement(posting, bigQuerySkill, RequirementType.PREFERRED, "BigQuery");
            }
            if (i == 10) {
                saveRequirement(posting, zustandSkill, RequirementType.PREFERRED, "Zustand");
            }
        }

        // 2 FRONTEND postings requiring Java (1) and React (2) for cross-role match verification
        JobPosting fe1 = saveExtractedPosting("fe-1", "FrontCo", "Frontend Engineer 1", RoleCategoryCode.FRONTEND, SeniorityLevel.JUNIOR, DEC_2026);
        JobPosting fe2 = saveExtractedPosting("fe-2", "FrontCo", "Frontend Engineer 2", RoleCategoryCode.FRONTEND, SeniorityLevel.EXPERIENCED, DEC_2026);
        saveSource(fe1, "fe-1");
        saveSource(fe2, "fe-2");
        saveRequirement(fe1, reactSkill, RequirementType.REQUIRED, "React");
        saveRequirement(fe1, javaSkill, RequirementType.PREFERRED, "Java");
        saveRequirement(fe2, reactSkill, RequirementType.REQUIRED, "React");

        aggregationService.recomputeSnapshots(NOW);

        // Request 1: user owns Java (+ unknown skillId 999999 which must be safely ignored)
        String body1 = """
                {
                  "targetRoleCode": "BACKEND",
                  "ownedSkillIds": [%d, 999999]
                }
                """.formatted(javaSkill.getId());

        mockMvc.perform(post("/api/v1/personal-gap/analyze")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetRoleCode", is("BACKEND")))
                .andExpect(jsonPath("$.targetRoleName", is("백엔드")))
                .andExpect(jsonPath("$.appliedSeniority", is("ALL")))
                .andExpect(jsonPath("$.totalPostings", is(10)))
                .andExpect(jsonPath("$.excludedUnspecifiedCount", is(0)))
                .andExpect(jsonPath("$.lowSampleWarning", is(false)))
                .andExpect(jsonPath("$.matchedTechStacks", hasSize(1)))
                .andExpect(jsonPath("$.matchedTechStacks[0].canonicalName", is("Java")))
                .andExpect(jsonPath("$.missingTechStacks", hasSize(3)))
                .andExpect(jsonPath("$.missingTechStacks[0].canonicalName", is("Spring")))
                .andExpect(jsonPath("$.missingTechStacks[1].canonicalName", is("BigQuery")))
                .andExpect(jsonPath("$.missingTechStacks[2].canonicalName", is("Zustand")))
                .andExpect(jsonPath("$.missingCompetencies", hasSize(1)))
                .andExpect(jsonPath("$.missingCompetencies[0].canonicalName", is("대규모 트래픽 처리")))
                // Top 3 combines tech stack + competency sorted by requiredPct DESC
                .andExpect(jsonPath("$.topRecommendations", hasSize(3)))
                .andExpect(jsonPath("$.topRecommendations[0].rank", is(1)))
                .andExpect(jsonPath("$.topRecommendations[0].canonicalName", is("Spring")))
                .andExpect(jsonPath("$.topRecommendations[0].stageLabel", is("1단계 · 필수 핵심")))
                .andExpect(jsonPath("$.topRecommendations[0].tipSource", is("CURATED")))
                .andExpect(jsonPath("$.topRecommendations[0].coOccurringSkills[*].canonicalName", hasItem("Java")))
                .andExpect(jsonPath("$.topRecommendations[1].rank", is(2)))
                .andExpect(jsonPath("$.topRecommendations[1].canonicalName", is("대규모 트래픽 처리")))
                .andExpect(jsonPath("$.topRecommendations[1].itemType", is("COMPETENCY")))
                .andExpect(jsonPath("$.topRecommendations[1].stageLabel", is("1단계 · 필수 핵심")))
                .andExpect(jsonPath("$.topRecommendations[1].tipSource", is("CURATED")))
                .andExpect(jsonPath("$.topRecommendations[2].rank", is(3)))
                .andExpect(jsonPath("$.topRecommendations[2].canonicalName", is("BigQuery")))
                .andExpect(jsonPath("$.topRecommendations[2].stageLabel", is("2단계 · 실무 확장")))
                .andExpect(jsonPath("$.topRecommendations[2].tipSource", is("RULE_FALLBACK")))
                .andExpect(jsonPath("$.topRecommendations[2].actionTip", containsString("BigQuery은(는) 백엔드 공고의 30%에서 요구되며")))
                .andExpect(jsonPath("$.topRecommendations[2].coOccurringSkills[*].canonicalName", hasItem("Java")))
                // Cross-role matches cover all 10 IT roles
                .andExpect(jsonPath("$.crossRoleMatches", hasSize(10)))
                // BACKEND has Java (80 / (80+60+40+30+10=220) = 36.4%) vs FRONTEND (50 / 150 = 33.3%)
                .andExpect(jsonPath("$.crossRoleMatches[0].roleCode", is("BACKEND")))
                .andExpect(jsonPath("$.crossRoleMatches[0].totalPostings", is(10)))
                .andExpect(jsonPath("$.crossRoleMatches[0].matchedCount", is(1)))
                .andExpect(jsonPath("$.crossRoleMatches[0].totalRequiredItems", is(5)))
                .andExpect(jsonPath("$.crossRoleMatches[0].weightedMatchPct", is(36.4)))
                .andExpect(jsonPath("$.crossRoleMatches[1].roleCode", is("FRONTEND")))
                .andExpect(jsonPath("$.crossRoleMatches[1].totalPostings", is(2)))
                .andExpect(jsonPath("$.crossRoleMatches[1].weightedMatchPct", is(33.3)))
                .andExpect(jsonPath("$.crossRoleMatches[9].weightedMatchPct", nullValue()));

        // Request 2 (Spec Case 5): Adding Spring to ownedSkillIds immediately excludes Spring from Top 3
        // and promotes Zustand (Stage 3, RULE_FALLBACK, < 3 base postings -> empty co-skills)
        String body2 = """
                {
                  "targetRoleCode": "BACKEND",
                  "ownedSkillIds": [%d, %d]
                }
                """.formatted(javaSkill.getId(), springSkill.getId());

        mockMvc.perform(post("/api/v1/personal-gap/analyze")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body2))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.topRecommendations", hasSize(3)))
                .andExpect(jsonPath("$.topRecommendations[*].canonicalName", not(hasItem("Spring"))))
                .andExpect(jsonPath("$.topRecommendations[0].canonicalName", is("대규모 트래픽 처리")))
                .andExpect(jsonPath("$.topRecommendations[1].canonicalName", is("BigQuery")))
                .andExpect(jsonPath("$.topRecommendations[2].canonicalName", is("Zustand")))
                .andExpect(jsonPath("$.topRecommendations[2].stageLabel", is("3단계 · 심화·우대")))
                .andExpect(jsonPath("$.topRecommendations[2].tipSource", is("RULE_FALLBACK")))
                .andExpect(jsonPath("$.topRecommendations[2].coOccurringSkills", hasSize(0)));

        // Request 3: Seniority filter updates totalPostings (4 EXPERIENCED), excludedUnspecifiedCount (3), lowSampleWarning (true)
        String body3 = """
                {
                  "targetRoleCode": "BACKEND",
                  "ownedSkillIds": [%d],
                  "seniority": "EXPERIENCED"
                }
                """.formatted(javaSkill.getId());

        mockMvc.perform(post("/api/v1/personal-gap/analyze")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body3))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.appliedSeniority", is("EXPERIENCED")))
                .andExpect(jsonPath("$.totalPostings", is(4)))
                .andExpect(jsonPath("$.excludedUnspecifiedCount", is(3)))
                .andExpect(jsonPath("$.lowSampleWarning", is(true)));
    }

    @Test
    void personalGapValidatesTargetRoleAndSeniorityParameters() throws Exception {
        // Blank targetRoleCode -> 400
        mockMvc.perform(post("/api/v1/personal-gap/analyze")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"targetRoleCode": "   ", "ownedSkillIds": []}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_REQUEST")));

        // Unknown targetRoleCode -> 404
        mockMvc.perform(post("/api/v1/personal-gap/analyze")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"targetRoleCode": "NO_SUCH_ROLE", "ownedSkillIds": []}
                                """))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code", is("NOT_FOUND")));

        // Invalid seniority -> 400
        mockMvc.perform(post("/api/v1/personal-gap/analyze")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"targetRoleCode": "BACKEND", "ownedSkillIds": [], "seniority": "UNSPECIFIED"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_REQUEST")));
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
