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

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "roleatlas.ats.sync-on-startup=false",
        "roleatlas.llm.provider=none"
})
@AutoConfigureMockMvc
class Phase5FTrendsAndCompanyIntegrationTest extends PostgresIntegrationTestBase {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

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
    void trendsDistinguishesZeroPostingsNullFromZeroPercentAndLowSampleAndMatchesEvidence() throws Exception {
        Instant now = LocalDate.of(2026, 4, 25).atTime(12, 0).atZone(KST).toInstant();
        Instant jan = LocalDate.of(2026, 1, 15).atTime(10, 0).atZone(KST).toInstant();
        Instant mar = LocalDate.of(2026, 3, 15).atTime(10, 0).atZone(KST).toInstant();
        Instant apr = LocalDate.of(2026, 4, 15).atTime(10, 0).atZone(KST).toInstant();

        seedCompanySource(now.minusSeconds(60));
        Skill goSkill = findSkill("Go", SkillItemType.TECH_STACK);
        Skill javaSkill = findSkill("Java", SkillItemType.TECH_STACK);

        // Spec Case 2:
        // Jan: 10 postings (Go 2 -> 20.0%)
        for (int i = 0; i < 10; i++) {
            JobPosting posting = saveExtractedPosting(
                    "jan-" + i, "TrendCo", "Backend Jan " + i,
                    RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, jan.plusSeconds(i * 60L)
            );
            saveSource(posting, "jan-" + i, jan);
            if (i < 2) {
                saveRequirement(posting, goSkill, RequirementType.REQUIRED, "Go");
            }
            saveRequirement(posting, javaSkill, RequirementType.REQUIRED, "Java");
        }
        // Feb: 0 postings -> percentage=null, deltaPctPoints=null

        // Mar: 3 postings (Go 1 -> 33.33%, lowSample=true, delta=+13.33)
        for (int i = 0; i < 3; i++) {
            JobPosting posting = saveExtractedPosting(
                    "mar-" + i, "TrendCo", "Backend Mar " + i,
                    RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, mar.plusSeconds(i * 60L)
            );
            saveSource(posting, "mar-" + i, mar);
            if (i == 0) {
                saveRequirement(posting, goSkill, RequirementType.REQUIRED, "Golang");
            }
        }

        // Apr: 10 postings (Go 0 -> 0.00%, lowSample=false, delta=-33.33)
        for (int i = 0; i < 10; i++) {
            JobPosting posting = saveExtractedPosting(
                    "apr-" + i, "TrendCo", "Backend Apr " + i,
                    RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, apr.plusSeconds(i * 60L)
            );
            saveSource(posting, "apr-" + i, apr);
            saveRequirement(posting, javaSkill, RequirementType.REQUIRED, "Java");
        }

        aggregationService.recomputeSnapshots(now);

        // Monthly granularity for Go (indices 8=2026-01, 9=2026-02, 10=2026-03, 11=2026-04)
        mockMvc.perform(get("/api/v1/roles/BACKEND/trends")
                        .param("granularity", "MONTH")
                        .param("requirementType", "ALL")
                        .param("skillIds", String.valueOf(goSkill.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roleCode", is("BACKEND")))
                .andExpect(jsonPath("$.granularity", is("MONTH")))
                .andExpect(jsonPath("$.windowMonths", is(12)))
                .andExpect(jsonPath("$.validBucketCount", is(3)))
                .andExpect(jsonPath("$.sufficientData", is(true)))
                .andExpect(jsonPath("$.buckets", hasSize(12)))
                .andExpect(jsonPath("$.buckets[8].bucketKey", is("2026-01")))
                .andExpect(jsonPath("$.buckets[8].totalPostings", is(10)))
                .andExpect(jsonPath("$.buckets[8].lowSample", is(false)))
                .andExpect(jsonPath("$.buckets[9].bucketKey", is("2026-02")))
                .andExpect(jsonPath("$.buckets[9].totalPostings", is(0)))
                .andExpect(jsonPath("$.buckets[9].lowSample", is(false)))
                .andExpect(jsonPath("$.buckets[10].bucketKey", is("2026-03")))
                .andExpect(jsonPath("$.buckets[10].totalPostings", is(3)))
                .andExpect(jsonPath("$.buckets[10].lowSample", is(true)))
                .andExpect(jsonPath("$.buckets[11].bucketKey", is("2026-04")))
                .andExpect(jsonPath("$.buckets[11].totalPostings", is(10)))
                .andExpect(jsonPath("$.buckets[11].lowSample", is(false)))
                .andExpect(jsonPath("$.series", hasSize(1)))
                .andExpect(jsonPath("$.series[0].canonicalName", is("Go")))
                .andExpect(jsonPath("$.series[0].points[8].postingCount", is(2)))
                .andExpect(jsonPath("$.series[0].points[8].percentage", is(20.0)))
                .andExpect(jsonPath("$.series[0].points[8].deltaPctPoints", nullValue()))
                .andExpect(jsonPath("$.series[0].points[9].postingCount", is(0)))
                .andExpect(jsonPath("$.series[0].points[9].percentage", nullValue()))
                .andExpect(jsonPath("$.series[0].points[9].deltaPctPoints", nullValue()))
                .andExpect(jsonPath("$.series[0].points[10].postingCount", is(1)))
                .andExpect(jsonPath("$.series[0].points[10].percentage", is(33.33)))
                .andExpect(jsonPath("$.series[0].points[10].deltaPctPoints", is(13.33)))
                .andExpect(jsonPath("$.series[0].points[11].postingCount", is(0)))
                .andExpect(jsonPath("$.series[0].points[11].percentage", is(0.0)))
                .andExpect(jsonPath("$.series[0].points[11].deltaPctPoints", is(-33.33)));

        // Quarter granularity: 8 buckets, 2026-Q1 has 13 postings (Go 3 -> 23.08%), 2026-Q2 has 10 postings (Go 0 -> 0.00%, delta -23.08)
        mockMvc.perform(get("/api/v1/roles/BACKEND/trends")
                        .param("granularity", "QUARTER")
                        .param("skillIds", String.valueOf(goSkill.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.granularity", is("QUARTER")))
                .andExpect(jsonPath("$.windowMonths", is(24)))
                .andExpect(jsonPath("$.buckets", hasSize(8)))
                .andExpect(jsonPath("$.buckets[6].bucketKey", is("2026-Q1")))
                .andExpect(jsonPath("$.buckets[6].totalPostings", is(13)))
                .andExpect(jsonPath("$.buckets[7].bucketKey", is("2026-Q2")))
                .andExpect(jsonPath("$.buckets[7].totalPostings", is(10)))
                .andExpect(jsonPath("$.series[0].points[6].postingCount", is(3)))
                .andExpect(jsonPath("$.series[0].points[6].percentage", is(23.08)))
                .andExpect(jsonPath("$.series[0].points[7].postingCount", is(0)))
                .andExpect(jsonPath("$.series[0].points[7].percentage", is(0.0)))
                .andExpect(jsonPath("$.series[0].points[7].deltaPctPoints", is(-23.08)));

        // Auto top-skill selection when skillIds is omitted
        mockMvc.perform(get("/api/v1/roles/BACKEND/trends"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.series", hasSize(2)))
                .andExpect(jsonPath("$.series[0].canonicalName", is("Java")))
                .andExpect(jsonPath("$.series[1].canonicalName", is("Go")));

        // Spec Case 3: Evidence 1:1 parity for 2026-01 Go (2 postings)
        mockMvc.perform(get("/api/v1/roles/BACKEND/items/{skillId}/evidence", goSkill.getId())
                        .param("requirementType", "ALL")
                        .param("periodBucket", "2026-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount", is(2)))
                .andExpect(jsonPath("$.items", hasSize(2)));

        // Validation errors
        mockMvc.perform(get("/api/v1/roles/BACKEND/trends").param("granularity", "WEEK"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_REQUEST")));

        mockMvc.perform(get("/api/v1/roles/BACKEND/trends").param("skillIds", "1,2,3,4,5,6"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_REQUEST")));

        mockMvc.perform(get("/api/v1/roles/BACKEND/trends").param("skillIds", "abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_REQUEST")));

        mockMvc.perform(get("/api/v1/roles/BACKEND/trends").param("skillIds", "99999999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code", is("NOT_FOUND")));
    }

    @Test
    void companyAnalysisClassifiesRepeatBasisLowSampleHidesOldCompaniesAndMatchesEvidence() throws Exception {
        Instant now = LocalDate.of(2026, 12, 20).atTime(12, 0).atZone(KST).toInstant();
        Instant oct2026 = LocalDate.of(2026, 10, 12).atTime(10, 0).atZone(KST).toInstant();
        Instant dec2026Early = LocalDate.of(2026, 12, 5).atTime(10, 0).atZone(KST).toInstant();
        Instant dec2026Late = LocalDate.of(2026, 12, 18).atTime(10, 0).atZone(KST).toInstant();
        Instant nov2025 = LocalDate.of(2025, 11, 10).atTime(10, 0).atZone(KST).toInstant();

        seedCompanySource(now.minusSeconds(60));
        Skill javaSkill = findSkill("Java", SkillItemType.TECH_STACK);
        Skill redisSkill = findSkill("Redis", SkillItemType.TECH_STACK);
        Skill graphqlSkill = findSkill("GraphQL", SkillItemType.TECH_STACK);

        // Company A (3 BACKEND postings):
        // - Java in Oct & Dec -> MULTI_MONTH
        // - Redis in 2 Dec postings -> MULTI_POSTING
        // - GraphQL in 1 Dec posting -> NONE
        JobPosting aOct = saveExtractedPosting("a-oct", "Company A", "Backend Oct", RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, oct2026);
        JobPosting aDec1 = saveExtractedPosting("a-dec-1", "Company A", "Backend Dec 1", RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, dec2026Early);
        JobPosting aDec2 = saveExtractedPosting("a-dec-2", "Company A", "Backend Dec 2", RoleCategoryCode.BACKEND, SeniorityLevel.JUNIOR, dec2026Late);

        saveRequirement(aOct, javaSkill, RequirementType.REQUIRED, "Java 17");
        saveRequirement(aDec1, javaSkill, RequirementType.REQUIRED, "Java 21");
        saveRequirement(aDec1, redisSkill, RequirementType.REQUIRED, "Redis");
        saveRequirement(aDec1, graphqlSkill, RequirementType.PREFERRED, "GraphQL");
        saveRequirement(aDec2, redisSkill, RequirementType.REQUIRED, "Redis Cache");

        saveSource(aOct, "a-oct", oct2026);
        saveSource(aDec1, "a-dec-1", dec2026Early);
        saveSource(aDec2, "a-dec-2", dec2026Late);

        // Company B (2 postings -> lowSampleWarning=true)
        JobPosting b1 = saveExtractedPosting("b-1", "Company B", "Backend B1", RoleCategoryCode.BACKEND, SeniorityLevel.JUNIOR, dec2026Early);
        JobPosting b2 = saveExtractedPosting("b-2", "Company B", "Frontend B2", RoleCategoryCode.FRONTEND, SeniorityLevel.JUNIOR, dec2026Late);
        saveRequirement(b1, javaSkill, RequirementType.REQUIRED, "Java");
        saveRequirement(b2, graphqlSkill, RequirementType.PREFERRED, "GraphQL");
        saveSource(b1, "b-1", dec2026Early);
        saveSource(b2, "b-2", dec2026Late);

        // Company C (only >12m old posting -> hidden from /api/v1/companies and 404 on /analysis)
        JobPosting cOld = saveExtractedPosting("c-old", "Company C", "Old Backend", RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, nov2025);
        saveRequirement(cOld, javaSkill, RequirementType.REQUIRED, "Java");
        saveSource(cOld, "c-old", nov2025);

        aggregationService.recomputeSnapshots(now);

        // Company list: sorted desc, Company C hidden
        mockMvc.perform(get("/api/v1/companies"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.windowMonths", is(12)))
                .andExpect(jsonPath("$.companies", hasSize(2)))
                .andExpect(jsonPath("$.companies[0].companyName", is("Company A")))
                .andExpect(jsonPath("$.companies[0].totalPostings", is(3)))
                .andExpect(jsonPath("$.companies[0].firstSeenMonth", is("2026-10")))
                .andExpect(jsonPath("$.companies[0].lastSeenMonth", is("2026-12")))
                .andExpect(jsonPath("$.companies[1].companyName", is("Company B")))
                .andExpect(jsonPath("$.companies[1].totalPostings", is(2)));

        // Spec Case 4: Company A repeat basis classification
        mockMvc.perform(get("/api/v1/companies/analysis")
                        .param("companyName", "Company A")
                        .param("roleCode", "BACKEND"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.companyName", is("Company A")))
                .andExpect(jsonPath("$.roleCode", is("BACKEND")))
                .andExpect(jsonPath("$.totalPostings", is(3)))
                .andExpect(jsonPath("$.distinctMonths", is(2)))
                .andExpect(jsonPath("$.lowSampleWarning", is(false)))
                .andExpect(jsonPath("$.techStacks", hasSize(3)))
                .andExpect(jsonPath("$.techStacks[0].canonicalName", is("Java")))
                .andExpect(jsonPath("$.techStacks[0].postingCount", is(2)))
                .andExpect(jsonPath("$.techStacks[0].percentage", is(66.67)))
                .andExpect(jsonPath("$.techStacks[0].repeatBasis", is("MULTI_MONTH")))
                .andExpect(jsonPath("$.techStacks[0].activeMonths", contains("2026-10", "2026-12")))
                .andExpect(jsonPath("$.techStacks[1].canonicalName", is("Redis")))
                .andExpect(jsonPath("$.techStacks[1].postingCount", is(2)))
                .andExpect(jsonPath("$.techStacks[1].repeatBasis", is("MULTI_POSTING")))
                .andExpect(jsonPath("$.techStacks[1].activeMonths", contains("2026-12")))
                .andExpect(jsonPath("$.techStacks[2].canonicalName", is("GraphQL")))
                .andExpect(jsonPath("$.techStacks[2].postingCount", is(1)))
                .andExpect(jsonPath("$.techStacks[2].repeatBasis", is("NONE")))
                .andExpect(jsonPath("$.techStacks[2].activeMonths", contains("2026-12")));

        // Spec Case 5: Company B lowSampleWarning=true with default roleCode=ALL
        mockMvc.perform(get("/api/v1/companies/analysis")
                        .param("companyName", "Company B"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.roleCode", is("ALL")))
                .andExpect(jsonPath("$.roleName", is("전체 IT 직무")))
                .andExpect(jsonPath("$.totalPostings", is(2)))
                .andExpect(jsonPath("$.lowSampleWarning", is(true)))
                .andExpect(jsonPath("$.availableRoles", hasSize(2)));

        // Evidence 1:1 parity for Company A Java ordered latest-first (Dec before Oct)
        mockMvc.perform(get("/api/v1/roles/BACKEND/items/{skillId}/evidence", javaSkill.getId())
                        .param("companyName", "Company A"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount", is(2)))
                .andExpect(jsonPath("$.items[0].originalTitle", is("Backend Dec 1")))
                .andExpect(jsonPath("$.items[1].originalTitle", is("Backend Oct")));

        // Validation & 404 cases
        mockMvc.perform(get("/api/v1/companies/analysis").param("companyName", "  "))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_REQUEST")));

        mockMvc.perform(get("/api/v1/companies/analysis").param("companyName", "Company C"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code", is("NOT_FOUND")));

        mockMvc.perform(get("/api/v1/companies/analysis").param("companyName", "NoSuchCompany"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code", is("NOT_FOUND")));

        mockMvc.perform(get("/api/v1/companies/analysis")
                        .param("companyName", "Company A")
                        .param("requirementType", "BAD"))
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

    private void saveSource(JobPosting posting, String externalJobId, Instant seenAt) {
        jobPostingSourceRepository.save(new JobPostingSource(
                posting, AtsType.GREENHOUSE, "sample", externalJobId,
                "https://boards.greenhouse.io/sample/jobs/" + externalJobId, seenAt
        ));
    }
}
