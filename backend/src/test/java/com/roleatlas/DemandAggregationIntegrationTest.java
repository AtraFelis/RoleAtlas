package com.roleatlas;

import com.roleatlas.aggregation.service.AggregationService;
import com.roleatlas.common.CompanyType;
import com.roleatlas.common.JobDomain;
import com.roleatlas.common.RequirementType;
import com.roleatlas.common.RoleCategoryCode;
import com.roleatlas.common.SeniorityLevel;
import com.roleatlas.common.SkillItemType;
import com.roleatlas.posting.domain.JobPosting;
import com.roleatlas.posting.domain.JobRequirement;
import com.roleatlas.posting.domain.RoleItemDemandSnapshot;
import com.roleatlas.posting.domain.RoleSummarySnapshot;
import com.roleatlas.posting.domain.Skill;
import com.roleatlas.posting.repository.JobPostingRepository;
import com.roleatlas.posting.repository.JobRequirementRepository;
import com.roleatlas.posting.repository.RoleItemDemandSnapshotRepository;
import com.roleatlas.posting.repository.RoleSummarySnapshotRepository;
import com.roleatlas.posting.repository.SkillRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = {
        "roleatlas.ats.sync-on-startup=false",
        "roleatlas.llm.provider=none"
})
class DemandAggregationIntegrationTest extends PostgresIntegrationTestBase {

    @Autowired
    private JobPostingRepository jobPostingRepository;

    @Autowired
    private JobRequirementRepository jobRequirementRepository;

    @Autowired
    private SkillRepository skillRepository;

    @Autowired
    private RoleSummarySnapshotRepository summaryRepository;

    @Autowired
    private RoleItemDemandSnapshotRepository demandRepository;

    @Autowired
    private AggregationService aggregationService;

    @BeforeEach
    @AfterEach
    void cleanup() {
        demandRepository.deleteAll();
        summaryRepository.deleteAll();
        jobRequirementRepository.deleteAll();
        jobPostingRepository.deleteAll();
    }

    @Test
    void computesSixMonthItDemandSnapshotsRespectingAllAggregationSpecCases() {
        Instant now = Instant.parse("2026-12-20T03:00:00Z");
        Instant withinSixMonths = now.atZone(ZoneId.of("Asia/Seoul")).minusMonths(2).toInstant();
        Instant olderThanSixMonths = now.atZone(ZoneId.of("Asia/Seoul")).minusMonths(7).toInstant();

        Skill javaSkill = skillRepository.findByCanonicalNameIgnoreCaseAndItemType("Java", SkillItemType.TECH_STACK).orElseThrow();
        Skill dockerSkill = skillRepository.findByCanonicalNameIgnoreCaseAndItemType("Docker", SkillItemType.TECH_STACK).orElseThrow();
        Skill k8sSkill = skillRepository.findByCanonicalNameIgnoreCaseAndItemType("Kubernetes", SkillItemType.TECH_STACK).orElseThrow();

        // Aggregation Case 1 & 2: 40 eligible IT BACKEND postings (including closed within 6 months)
        for (int i = 0; i < 40; i++) {
            SeniorityLevel seniority = i < 10 ? SeniorityLevel.ENTRY_INTERN : SeniorityLevel.EXPERIENCED;
            JobPosting p = saveExtractedPosting(
                    "backend-" + i,
                    i == 0 ? "서버 개발자" : "Backend Engineer",
                    JobDomain.IT,
                    RoleCategoryCode.BACKEND,
                    seniority,
                    withinSixMonths
            );
            // Case 5: posting 39 is closed within 6 months -> must be INCLUDED
            if (i == 39) {
                p.markClosed(now.minusSeconds(3600));
                jobPostingRepository.save(p);
            }

            // Case 1: Java REQUIRED=12 (0..11), PREFERRED=4 (12..15), UNSPECIFIED=2 (16..17)
            if (i < 12) {
                jobRequirementRepository.save(new JobRequirement(p, javaSkill, SkillItemType.TECH_STACK, RequirementType.REQUIRED, "Java 17", null));
            } else if (i < 16) {
                jobRequirementRepository.save(new JobRequirement(p, javaSkill, SkillItemType.TECH_STACK, RequirementType.PREFERRED, "Java", null));
            } else if (i < 18) {
                jobRequirementRepository.save(new JobRequirement(p, javaSkill, SkillItemType.TECH_STACK, RequirementType.UNSPECIFIED, "Java", null));
            }

            // Case 2: Docker appears in BOTH REQUIRED and PREFERRED on posting 0 -> total=1, req=1, pref=1
            if (i == 0) {
                jobRequirementRepository.save(new JobRequirement(p, dockerSkill, SkillItemType.TECH_STACK, RequirementType.REQUIRED, "Docker", null));
                jobRequirementRepository.save(new JobRequirement(p, dockerSkill, SkillItemType.TECH_STACK, RequirementType.PREFERRED, "Docker CI/CD", null));
            }
        }

        // Case 5: Closed posting older than 6 months -> must be EXCLUDED from denominator and counts
        JobPosting oldPosting = saveExtractedPosting(
                "old-backend", "Legacy Backend", JobDomain.IT, RoleCategoryCode.BACKEND,
                SeniorityLevel.EXPERIENCED, olderThanSixMonths
        );
        oldPosting.markClosed(olderThanSixMonths.plusSeconds(86400));
        jobPostingRepository.save(oldPosting);
        jobRequirementRepository.save(new JobRequirement(oldPosting, k8sSkill, SkillItemType.TECH_STACK, RequirementType.REQUIRED, "Kubernetes", null));

        // Future-dated posting (publishedAt > now) -> must be EXCLUDED from denominator and counts
        Instant futurePublished = now.plusSeconds(86400);
        JobPosting futurePosting = saveExtractedPosting(
                "future-backend", "Future Backend", JobDomain.IT, RoleCategoryCode.BACKEND,
                SeniorityLevel.EXPERIENCED, futurePublished
        );
        jobRequirementRepository.save(new JobRequirement(futurePosting, k8sSkill, SkillItemType.TECH_STACK, RequirementType.REQUIRED, "Kubernetes", null));

        // NON_IT extracted posting -> must be EXCLUDED from MVP snapshots
        JobPosting nonIt = saveExtractedPosting(
                "non-it-1", "Account Executive", JobDomain.NON_IT, RoleCategoryCode.OTHER,
                SeniorityLevel.UNSPECIFIED, withinSixMonths
        );
        jobRequirementRepository.save(new JobRequirement(nonIt, k8sSkill, SkillItemType.TECH_STACK, RequirementType.REQUIRED, "Kubernetes", null));

        aggregationService.recomputeSnapshots(now);

        // All 10 roles exist in role_summary_snapshots
        assertThat(summaryRepository.count()).isEqualTo(10L);

        RoleSummarySnapshot backendSummary = summaryRepository.findById("BACKEND").orElseThrow();
        assertThat(backendSummary.getTotalPostings()).isEqualTo(40);
        assertThat(backendSummary.getEntryInternCount()).isEqualTo(10);
        assertThat(backendSummary.getExperiencedCount()).isEqualTo(30);
        assertThat(backendSummary.getOriginalTitlesJson()).containsExactly("Backend Engineer", "서버 개발자");

        // Case 4: 0-posting role SECURITY
        RoleSummarySnapshot securitySummary = summaryRepository.findById("SECURITY").orElseThrow();
        assertThat(securitySummary.getTotalPostings()).isZero();
        assertThat(securitySummary.getOriginalTitlesJson()).isEmpty();
        assertThat(demandRepository.findAllByIdRoleCode("SECURITY")).isEmpty();

        List<RoleItemDemandSnapshot> backendDemands = demandRepository.findAllByIdRoleCode("BACKEND");

        // Case 1: Java total=18 (45.00%), required=12 (30.00%), preferred=4 (10.00%)
        RoleItemDemandSnapshot javaDemand = backendDemands.stream()
                .filter(d -> d.getId().getSkillId().equals(javaSkill.getId()))
                .findFirst().orElseThrow();
        assertThat(javaDemand.getTotalCount()).isEqualTo(18);
        assertThat(javaDemand.getTotalPct()).isEqualByComparingTo(new BigDecimal("45.00"));
        assertThat(javaDemand.getRequiredCount()).isEqualTo(12);
        assertThat(javaDemand.getRequiredPct()).isEqualByComparingTo(new BigDecimal("30.00"));
        assertThat(javaDemand.getPreferredCount()).isEqualTo(4);
        assertThat(javaDemand.getPreferredPct()).isEqualByComparingTo(new BigDecimal("10.00"));

        // Case 2: Docker total=1 (2.50%), required=1 (2.50%), preferred=1 (2.50%)
        RoleItemDemandSnapshot dockerDemand = backendDemands.stream()
                .filter(d -> d.getId().getSkillId().equals(dockerSkill.getId()))
                .findFirst().orElseThrow();
        assertThat(dockerDemand.getTotalCount()).isEqualTo(1);
        assertThat(dockerDemand.getRequiredCount()).isEqualTo(1);
        assertThat(dockerDemand.getPreferredCount()).isEqualTo(1);
        assertThat(dockerDemand.getTotalPct()).isEqualByComparingTo(new BigDecimal("2.50"));

        // Case 3 & 5: Kubernetes only appeared in excluded >6m / NON_IT postings -> 0 rows
        assertThat(backendDemands)
                .noneMatch(d -> d.getId().getSkillId().equals(k8sSkill.getId()));
    }

    private JobPosting saveExtractedPosting(
            String key,
            String title,
            JobDomain domain,
            RoleCategoryCode role,
            SeniorityLevel seniority,
            Instant aggBaseAt
    ) {
        JobPosting posting = new JobPosting(
                key, "fp-" + key, domain, "Sample Corp", title, "Team",
                seniority, CompanyType.PRIVATE_PUBLIC_ATS, "Seoul", "hash-" + key, aggBaseAt, aggBaseAt
        );
        posting.markExtracted(domain, role, seniority, aggBaseAt);
        return jobPostingRepository.save(posting);
    }
}
