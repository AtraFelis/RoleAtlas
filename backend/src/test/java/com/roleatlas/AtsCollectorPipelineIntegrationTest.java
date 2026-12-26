package com.roleatlas;

import com.roleatlas.aggregation.service.AggregationService;
import com.roleatlas.collector.service.AtsCollectorService;
import com.roleatlas.collector.service.BatchOrchestrator;
import com.roleatlas.collector.service.CollectionRunResult;
import com.roleatlas.collector.service.PiiMaskingService;
import com.roleatlas.common.AtsType;
import com.roleatlas.common.BatchRunStatus;
import com.roleatlas.common.BatchTriggerType;
import com.roleatlas.common.CompanyType;
import com.roleatlas.common.ExtractionStatus;
import com.roleatlas.common.JobDomain;
import com.roleatlas.common.PostingStatus;
import com.roleatlas.common.RequirementType;
import com.roleatlas.common.RoleCategoryCode;
import com.roleatlas.common.SeniorityLevel;
import com.roleatlas.common.SkillItemType;
import com.roleatlas.dedup.service.CollectedJobCandidate;
import com.roleatlas.dedup.service.DedupOutcome;
import com.roleatlas.dedup.service.DeduplicationService;
import com.roleatlas.dedup.service.ResponsibilitiesFingerprintService;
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
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import javax.sql.DataSource;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = "roleatlas.ats.sync-on-startup=false")
class AtsCollectorPipelineIntegrationTest extends PostgresIntegrationTestBase {

    private static final HttpServer MOCK_SERVER;
    private static final Map<String, MockResponse> ROUTES = new ConcurrentHashMap<>();

    static {
        try {
            MOCK_SERVER = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            MOCK_SERVER.createContext("/", exchange -> {
                String path = exchange.getRequestURI().getPath();
                MockResponse route = ROUTES.get(path);
                if (route == null) {
                    byte[] notFound = "{\"error\":\"not found\"}".getBytes(StandardCharsets.UTF_8);
                    exchange.getResponseHeaders().add("Content-Type", "application/json");
                    exchange.sendResponseHeaders(404, notFound.length);
                    try (OutputStream os = exchange.getResponseBody()) {
                        os.write(notFound);
                    }
                    return;
                }
                byte[] bytes = route.body().getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("Content-Type", "application/json; charset=utf-8");
                exchange.sendResponseHeaders(route.status(), bytes.length);
                try (OutputStream os = exchange.getResponseBody()) {
                    os.write(bytes);
                }
            });
            MOCK_SERVER.start();
        } catch (IOException e) {
            throw new IllegalStateException("Failed to start mock ATS HTTP server", e);
        }
    }

    @AfterAll
    static void stopMockServer() {
        MOCK_SERVER.stop(0);
    }

    @DynamicPropertySource
    static void registerMockAtsBaseUrls(DynamicPropertyRegistry registry) {
        String baseUrl = "http://127.0.0.1:" + MOCK_SERVER.getAddress().getPort();
        registry.add("roleatlas.collector.greenhouse-base-url", () -> baseUrl);
        registry.add("roleatlas.collector.lever-base-url", () -> baseUrl);
        registry.add("roleatlas.collector.ashby-base-url", () -> baseUrl);
    }

    @Autowired
    private AtsCompanySourceRepository atsCompanySourceRepository;

    @Autowired
    private JobPostingRepository jobPostingRepository;

    @Autowired
    private JobPostingSourceRepository jobPostingSourceRepository;

    @Autowired
    private JobRequirementRepository jobRequirementRepository;

    @Autowired
    private SkillRepository skillRepository;

    @Autowired
    private RoleItemDemandSnapshotRepository roleItemDemandSnapshotRepository;

    @Autowired
    private RoleSummarySnapshotRepository roleSummarySnapshotRepository;

    @Autowired
    private AggregationService aggregationService;

    @Autowired
    private BatchRunRepository batchRunRepository;

    @Autowired
    private AtsCollectorService atsCollectorService;

    @Autowired
    private DeduplicationService deduplicationService;

    @Autowired
    private ResponsibilitiesFingerprintService fingerprintService;

    @Autowired
    private BatchOrchestrator batchOrchestrator;

    @Autowired
    private DataSource dataSource;

    @BeforeEach
    @AfterEach
    void resetState() {
        ROUTES.clear();
        roleItemDemandSnapshotRepository.deleteAll();
        roleSummarySnapshotRepository.deleteAll();
        jobRequirementRepository.deleteAll();
        jobPostingSourceRepository.deleteAll();
        jobPostingRepository.deleteAll();
        batchRunRepository.deleteAll();
        atsCompanySourceRepository.deleteAll();
    }

    @Test
    void collectsKoreaItAndNonItAcrossThreeAtsFiltersOverseasAndImageOnlyAndMasksPii() {
        Instant now = Instant.now();
        atsCompanySourceRepository.saveAll(List.of(
                new AtsCompanySource(AtsType.GREENHOUSE, "alpha-gh", "Alpha Corp", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now),
                new AtsCompanySource(AtsType.LEVER, "beta-lv", "Beta Corp", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now),
                new AtsCompanySource(AtsType.ASHBY, "gamma-ab", "Gamma Corp", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now)
        ));

        ROUTES.put("/v1/boards/alpha-gh/jobs", MockResponse.ok("""
                {
                  "jobs": [
                    {
                      "id": 1001,
                      "title": "Backend Engineer (신입)",
                      "absolute_url": "https://boards.greenhouse.io/alpha-gh/jobs/1001",
                      "location": {"name": "Seoul, South Korea"},
                      "departments": [{"name": "Core Platform"}],
                      "first_published": "2026-12-10T01:00:00Z",
                      "content": "&lt;h2&gt;주요 업무&lt;/h2&gt;&lt;p&gt;Java 17 및 Spring Boot 기반 API 서버 개발과 PostgreSQL 운영&lt;/p&gt;&lt;p&gt;문의: recruit@alpha.kr / 010-1234-5678&lt;/p&gt;"
                    },
                    {
                      "id": 1002,
                      "title": "Account Executive, Enterprise Sales",
                      "absolute_url": "https://boards.greenhouse.io/alpha-gh/jobs/1002",
                      "location": {"name": "Seoul, South Korea"},
                      "departments": [{"name": "Sales"}],
                      "first_published": "2026-12-11T01:00:00Z",
                      "content": "<p>주요 업무: 국내 엔터프라이즈 B2B 고객사 발굴 및 계약 협상을 주도합니다.</p>"
                    },
                    {
                      "id": 1003,
                      "title": "Senior Backend Engineer",
                      "absolute_url": "https://boards.greenhouse.io/alpha-gh/jobs/1003",
                      "location": {"name": "San Francisco, CA"},
                      "departments": [{"name": "Platform"}],
                      "content": "<p>Build distributed systems in San Francisco with global teammates.</p>"
                    },
                    {
                      "id": 1004,
                      "title": "Frontend Engineer",
                      "absolute_url": "https://boards.greenhouse.io/alpha-gh/jobs/1004",
                      "location": {"name": "Seoul, South Korea"},
                      "departments": [{"name": "Web"}],
                      "content": "<div><img src='https://cdn.alpha.kr/poster.png' /></div>"
                    }
                  ]
                }
                """));

        ROUTES.put("/v0/postings/beta-lv", MockResponse.ok("""
                [
                  {
                    "id": "lv-2001",
                    "text": "Machine Learning Engineer",
                    "hostedUrl": "https://jobs.lever.co/beta-lv/lv-2001",
                    "categories": {
                      "location": "Pangyo, South Korea",
                      "department": "AI Research"
                    },
                    "descriptionPlain": "Build recommendation models with PyTorch and Python.",
                    "lists": [
                      {
                        "text": "Responsibilities",
                        "content": "<li>Train large-scale deep learning models</li><li>Optimize inference latency</li>"
                      }
                    ],
                    "createdAt": 1765324800000
                  }
                ]
                """));

        ROUTES.put("/posting-api/job-board/gamma-ab", MockResponse.ok("""
                {
                  "jobs": [
                    {
                      "id": "ab-3001",
                      "title": "DevOps Engineer",
                      "location": "Seoul, Korea",
                      "department": "Infrastructure",
                      "jobUrl": "https://jobs.ashbyhq.com/gamma-ab/ab-3001",
                      "descriptionPlain": "Responsibilities\\nManage Kubernetes clusters and Terraform automation for Korean services.",
                      "publishedAt": "2026-12-12T00:00:00Z"
                    }
                  ]
                }
                """));

        CollectionRunResult result = atsCollectorService.collectAllEnabledBoards();

        assertThat(result.totalBoardsProcessed()).isEqualTo(3);
        assertThat(result.failedBoards()).isZero();
        assertThat(result.koreaStored()).isEqualTo(4);
        assertThat(result.createdCount()).isEqualTo(4);

        List<JobPosting> saved = jobPostingRepository.findAll();
        assertThat(saved).hasSize(4);

        JobPosting ghIt = saved.stream()
                .filter(p -> p.getOriginalTitle().contains("Backend Engineer"))
                .findFirst().orElseThrow();
        assertThat(ghIt.getJobDomain()).isEqualTo(JobDomain.IT);
        assertThat(ghIt.getSeniorityLevel()).isEqualTo(SeniorityLevel.ENTRY_INTERN);
        assertThat(ghIt.getStatus()).isEqualTo(PostingStatus.OPEN);
        assertThat(ghIt.getExtractionStatus()).isEqualTo(ExtractionStatus.PENDING);
        assertThat(ghIt.getResponsibilitiesFingerprint()).doesNotContain("Spring");

        String inMemoryBody = result.inMemoryMaskedBodiesByPostingId().get(ghIt.getId());
        assertThat(inMemoryBody).contains("Java 17");
        assertThat(inMemoryBody).contains(PiiMaskingService.EMAIL_MASK);
        assertThat(inMemoryBody).contains(PiiMaskingService.PHONE_MASK);
        assertThat(inMemoryBody).doesNotContain("recruit@alpha.kr");
        assertThat(inMemoryBody).doesNotContain("010-1234-5678");

        JobPosting ghNonIt = saved.stream()
                .filter(p -> p.getOriginalTitle().contains("Account Executive"))
                .findFirst().orElseThrow();
        assertThat(ghNonIt.getJobDomain()).isEqualTo(JobDomain.NON_IT);

        // Verify all 3 boards updated last_fetched_at
        assertThat(atsCompanySourceRepository.findAll())
                .allSatisfy(s -> assertThat(s.getLastFetchedAt()).isNotNull());
    }

    @Test
    void deduplicatesAtExact080ThresholdKeepsSeparateAt079AndDifferentDepartment() {
        Instant now = Instant.parse("2026-12-16T03:00:00Z");

        Set<String> baseTokens = new HashSet<>();
        for (int i = 0; i < 80; i++) {
            baseTokens.add("common_resp_" + i);
        }
        for (int i = 0; i < 10; i++) {
            baseTokens.add("only_base_" + i);
        }

        // Candidate with exact Jaccard = 80 / 100 = 0.80
        Set<String> tokensAt080 = new HashSet<>();
        for (int i = 0; i < 80; i++) {
            tokensAt080.add("common_resp_" + i);
        }
        for (int i = 0; i < 10; i++) {
            tokensAt080.add("only_match_" + i);
        }

        // Candidate with exact Jaccard = 79 / 100 = 0.79 (shares 79 of 90 baseTokens + 10 unique -> union 100)
        Set<String> tokensAt079 = new HashSet<>();
        for (int i = 0; i < 79; i++) {
            tokensAt079.add("common_resp_" + i);
        }
        for (int i = 0; i < 10; i++) {
            tokensAt079.add("only_diff_" + i);
        }

        String fpBase = fingerprintService.buildFingerprintFromTokens(baseTokens);
        String fp080 = fingerprintService.buildFingerprintFromTokens(tokensAt080);
        String fp079 = fingerprintService.buildFingerprintFromTokens(tokensAt079);

        DedupOutcome first = deduplicationService.upsertCollectedJob(new CollectedJobCandidate(
                AtsType.GREENHOUSE, "acme-gh", "gh-1", "https://gh.example/1",
                "Acme Corp", CompanyType.PRIVATE_PUBLIC_ATS, "Backend Engineer", "Payments",
                "Seoul", JobDomain.IT, SeniorityLevel.JUNIOR, fpBase, "hash-1", now
        ), now);
        assertThat(first.action()).isEqualTo(DedupOutcome.Action.CREATED);

        // 1) Exact 0.80 on another ATS -> merged into 1 posting, both source URLs preserved
        DedupOutcome merged = deduplicationService.upsertCollectedJob(new CollectedJobCandidate(
                AtsType.LEVER, "acme-lv", "lv-1", "https://lever.example/1",
                "Acme Corp", CompanyType.PRIVATE_PUBLIC_ATS, "Backend Engineer", "Payments",
                "Seoul", JobDomain.IT, SeniorityLevel.JUNIOR, fp080, "hash-2", now.plusSeconds(3600)
        ), now.plusSeconds(3600));
        assertThat(merged.action()).isEqualTo(DedupOutcome.Action.MERGED_DUPLICATE);
        assertThat(merged.posting().getId()).isEqualTo(first.posting().getId());

        // 2) Exact 0.79 on another source -> NOT merged, separate posting row
        DedupOutcome separatedByJaccard = deduplicationService.upsertCollectedJob(new CollectedJobCandidate(
                AtsType.ASHBY, "acme-ab", "ab-1", "https://ashby.example/1",
                "Acme Corp", CompanyType.PRIVATE_PUBLIC_ATS, "Backend Engineer", "Payments",
                "Seoul", JobDomain.IT, SeniorityLevel.JUNIOR, fp079, "hash-3", now.plusSeconds(7200)
        ), now.plusSeconds(7200));
        assertThat(separatedByJaccard.action()).isEqualTo(DedupOutcome.Action.CREATED);
        assertThat(separatedByJaccard.posting().getId()).isNotEqualTo(first.posting().getId());

        // 3) Same responsibilities (1.0) but different department -> separate posting row
        DedupOutcome separatedByDept = deduplicationService.upsertCollectedJob(new CollectedJobCandidate(
                AtsType.GREENHOUSE, "acme-gh", "gh-2", "https://gh.example/2",
                "Acme Corp", CompanyType.PRIVATE_PUBLIC_ATS, "Backend Engineer", "Search",
                "Seoul", JobDomain.IT, SeniorityLevel.JUNIOR, fpBase, "hash-4", now.plusSeconds(7200)
        ), now.plusSeconds(7200));
        assertThat(separatedByDept.action()).isEqualTo(DedupOutcome.Action.CREATED);
        assertThat(separatedByDept.posting().getId()).isNotEqualTo(first.posting().getId());

        // Total postings = 3, merged posting has 2 preserved source URLs
        assertThat(jobPostingRepository.count()).isEqualTo(3L);
        List<JobPostingSource> mergedSources = jobPostingSourceRepository.findAllByPostingId(first.posting().getId());
        assertThat(mergedSources)
                .extracting(JobPostingSource::getSourceUrl)
                .containsExactlyInAnyOrder("https://gh.example/1", "https://lever.example/1");
    }

    @Test
    void marksMissingJobsClosedOnHealthyBoardAndProtectsJobsOnFailingBoard() {
        Instant now = Instant.now();
        atsCompanySourceRepository.saveAll(List.of(
                new AtsCompanySource(AtsType.GREENHOUSE, "healthy-gh", "Healthy Inc", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now),
                new AtsCompanySource(AtsType.ASHBY, "flaky-ab", "Flaky Inc", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now)
        ));

        ROUTES.put("/v1/boards/healthy-gh/jobs", MockResponse.ok("""
                {
                  "jobs": [
                    {
                      "id": 501,
                      "title": "Backend Engineer",
                      "absolute_url": "https://boards.greenhouse.io/healthy-gh/jobs/501",
                      "location": {"name": "Seoul, South Korea"},
                      "departments": [{"name": "Core"}],
                      "content": "<p>주요 업무: Java Spring Boot 기반 결제 API 개발 및 운영 업무를 담당합니다.</p>"
                    },
                    {
                      "id": 502,
                      "title": "Frontend Engineer",
                      "absolute_url": "https://boards.greenhouse.io/healthy-gh/jobs/502",
                      "location": {"name": "Seoul, South Korea"},
                      "departments": [{"name": "Web"}],
                      "content": "<p>주요 업무: React TypeScript 기반 대시보드 프론트엔드 웹 개발을 담당합니다.</p>"
                    }
                  ]
                }
                """));
        ROUTES.put("/posting-api/job-board/flaky-ab", MockResponse.ok("""
                {
                  "jobs": [
                    {
                      "id": "flaky-1",
                      "title": "Data Engineer",
                      "location": "Seoul, Korea",
                      "department": "Data",
                      "jobUrl": "https://jobs.ashbyhq.com/flaky-ab/flaky-1",
                      "descriptionPlain": "주요 업무: Spark 및 Airflow 기반 데이터 파이프라인 구축과 운영을 담당합니다."
                    }
                  ]
                }
                """));

        atsCollectorService.collectAllEnabledBoards();
        assertThat(jobPostingRepository.count()).isEqualTo(3L);

        // Second run: job 502 removed from healthy-gh; job 501 content modified; flaky-ab returns HTTP 500
        ROUTES.put("/v1/boards/healthy-gh/jobs", MockResponse.ok("""
                {
                  "jobs": [
                    {
                      "id": 501,
                      "title": "Backend Engineer",
                      "absolute_url": "https://boards.greenhouse.io/healthy-gh/jobs/501",
                      "location": {"name": "Seoul, South Korea"},
                      "departments": [{"name": "Core"}],
                      "content": "<p>주요 업무: Java 21 Spring Boot 4 기반 고가용성 결제 API 및 분산 시스템을 개발합니다.</p>"
                    }
                  ]
                }
                """));
        ROUTES.put("/posting-api/job-board/flaky-ab", new MockResponse(500, "{\"error\":\"upstream outage\"}"));

        CollectionRunResult secondRun = atsCollectorService.collectAllEnabledBoards();

        assertThat(secondRun.totalBoardsProcessed()).isEqualTo(1);
        assertThat(secondRun.failedBoards()).isEqualTo(1);
        assertThat(secondRun.closedCount()).isEqualTo(1);
        assertThat(jobPostingRepository.count()).isEqualTo(3L);

        JobPosting closedJob = jobPostingRepository.findAll().stream()
                .filter(p -> p.getOriginalTitle().equals("Frontend Engineer"))
                .findFirst().orElseThrow();
        assertThat(closedJob.getStatus()).isEqualTo(PostingStatus.CLOSED);
        assertThat(closedJob.getClosedAt()).isNotNull();
        assertThat(closedJob.getExtractionStatus()).isEqualTo(ExtractionStatus.FAILED_FATAL);

        JobPosting modifiedJob = jobPostingRepository.findAll().stream()
                .filter(p -> p.getOriginalTitle().equals("Backend Engineer"))
                .findFirst().orElseThrow();
        assertThat(modifiedJob.getStatus()).isEqualTo(PostingStatus.OPEN);
        assertThat(modifiedJob.getExtractionStatus()).isEqualTo(ExtractionStatus.PENDING);

        // Failing board's job must remain OPEN (not falsely closed)
        JobPosting protectedJob = jobPostingRepository.findAll().stream()
                .filter(p -> p.getOriginalTitle().equals("Data Engineer"))
                .findFirst().orElseThrow();
        assertThat(protectedJob.getStatus()).isEqualTo(PostingStatus.OPEN);
        assertThat(protectedJob.getClosedAt()).isNull();
    }

    @Test
    void mergedPostingStaysOpenUntilAllLinkedSourcesBecomeInactive() {
        Instant now = Instant.now();
        atsCompanySourceRepository.saveAll(List.of(
                new AtsCompanySource(AtsType.GREENHOUSE, "dual-gh", "Dual Corp", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now),
                new AtsCompanySource(AtsType.LEVER, "dual-lv", "Dual Corp", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now)
        ));

        String sharedBody = "주요 업무: 결제 API 서버 설계, PostgreSQL 성능 튜닝, Kafka 이벤트 처리, 모니터링 구축, 장애 대응을 담당합니다.";
        ROUTES.put("/v1/boards/dual-gh/jobs", MockResponse.ok("""
                {
                  "jobs": [
                    {
                      "id": 901,
                      "title": "Backend Engineer",
                      "absolute_url": "https://boards.greenhouse.io/dual-gh/jobs/901",
                      "location": {"name": "Seoul, South Korea"},
                      "departments": [{"name": "Payments"}],
                      "content": "<p>%s</p>"
                    }
                  ]
                }
                """.formatted(sharedBody)));
        ROUTES.put("/v0/postings/dual-lv", MockResponse.ok("""
                [
                  {
                    "id": "lv-901",
                    "text": "Backend Engineer",
                    "hostedUrl": "https://jobs.lever.co/dual-lv/lv-901",
                    "categories": {"location": "Seoul, South Korea", "department": "Payments"},
                    "descriptionPlain": "%s"
                  }
                ]
                """.formatted(sharedBody)));

        atsCollectorService.collectAllEnabledBoards();
        assertThat(jobPostingRepository.count()).isEqualTo(1L);
        JobPosting posting = jobPostingRepository.findAll().getFirst();
        assertThat(jobPostingSourceRepository.findAllByPostingId(posting.getId())).hasSize(2);

        // Remove from Greenhouse only -> Lever still active -> posting must remain OPEN
        ROUTES.put("/v1/boards/dual-gh/jobs", MockResponse.ok("{\"jobs\":[]}"));
        atsCollectorService.collectAllEnabledBoards();

        JobPosting afterGhRemoved = jobPostingRepository.findById(posting.getId()).orElseThrow();
        assertThat(afterGhRemoved.getStatus()).isEqualTo(PostingStatus.OPEN);
        assertThat(jobPostingSourceRepository.countByPostingIdAndActiveTrue(posting.getId())).isEqualTo(1L);

        // Remove from Lever as well -> no active sources left -> posting transitions to CLOSED
        ROUTES.put("/v0/postings/dual-lv", MockResponse.ok("[]"));
        atsCollectorService.collectAllEnabledBoards();

        JobPosting afterBothRemoved = jobPostingRepository.findById(posting.getId()).orElseThrow();
        assertThat(afterBothRemoved.getStatus()).isEqualTo(PostingStatus.CLOSED);
        assertThat(afterBothRemoved.getClosedAt()).isNotNull();
    }

    @Test
    void liveListingFailingBodyOrLocationFilterIsNotFalselyClosed() {
        Instant now = Instant.now();
        atsCompanySourceRepository.save(
                new AtsCompanySource(AtsType.GREENHOUSE, "filter-gh", "Filter Corp", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now)
        );

        ROUTES.put("/v1/boards/filter-gh/jobs", MockResponse.ok("""
                {
                  "jobs": [
                    {
                      "id": 777,
                      "title": "Backend Engineer",
                      "absolute_url": "https://boards.greenhouse.io/filter-gh/jobs/777",
                      "location": {"name": "Seoul, South Korea"},
                      "departments": [{"name": "Core"}],
                      "content": "<p>주요 업무: Java 21 및 Spring Boot 기반 핵심 API 서버 개발과 PostgreSQL 운영을 담당합니다.</p>"
                    }
                  ]
                }
                """));

        atsCollectorService.collectAllEnabledBoards();
        JobPosting created = jobPostingRepository.findAll().getFirst();
        assertThat(created.getStatus()).isEqualTo(PostingStatus.OPEN);

        // Next run still returns job 777, but body is temporarily empty/image-only -> must NOT mark CLOSED
        ROUTES.put("/v1/boards/filter-gh/jobs", MockResponse.ok("""
                {
                  "jobs": [
                    {
                      "id": 777,
                      "title": "Backend Engineer",
                      "absolute_url": "https://boards.greenhouse.io/filter-gh/jobs/777",
                      "location": {"name": "Seoul, South Korea"},
                      "departments": [{"name": "Core"}],
                      "content": "<div><img src='https://cdn.filter.kr/temp.png' /></div>"
                    }
                  ]
                }
                """));

        CollectionRunResult secondRun = atsCollectorService.collectAllEnabledBoards();
        assertThat(secondRun.closedCount()).isZero();

        JobPosting afterTempEmpty = jobPostingRepository.findById(created.getId()).orElseThrow();
        assertThat(afterTempEmpty.getStatus()).isEqualTo(PostingStatus.OPEN);
        assertThat(afterTempEmpty.getClosedAt()).isNull();
    }

    @Test
    void unchangedPendingPostingKeepsBodyInMemoryAndMalformedFeedDoesNotCloseJobs() {
        Instant now = Instant.now();
        atsCompanySourceRepository.save(
                new AtsCompanySource(AtsType.GREENHOUSE, "resume-gh", "Resume Corp", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now)
        );

        String validPayload = """
                {
                  "jobs": [
                    {
                      "id": 888,
                      "title": "Backend Engineer",
                      "absolute_url": "https://boards.greenhouse.io/resume-gh/jobs/888",
                      "location": {"name": "Seoul, South Korea"},
                      "departments": [{"name": "Core"}],
                      "content": "<p>주요 업무: Java 21 및 Spring Boot 기반 주문 API 서버 개발과 PostgreSQL 운영을 담당합니다.</p>"
                    }
                  ]
                }
                """;
        ROUTES.put("/v1/boards/resume-gh/jobs", MockResponse.ok(validPayload));

        CollectionRunResult firstRun = atsCollectorService.collectAllEnabledBoards();
        JobPosting posting = jobPostingRepository.findAll().getFirst();
        assertThat(posting.getExtractionStatus()).isEqualTo(ExtractionStatus.PENDING);
        assertThat(firstRun.inMemoryMaskedBodiesByPostingId()).containsKey(posting.getId());

        // Second run with identical content while still PENDING -> body must STILL be included for Phase 2 resume
        CollectionRunResult secondRun = atsCollectorService.collectAllEnabledBoards();
        assertThat(secondRun.updatedCount()).isEqualTo(1);
        assertThat(secondRun.inMemoryMaskedBodiesByPostingId())
                .containsKey(posting.getId())
                .extractingByKey(posting.getId())
                .asString()
                .contains("Java 21");

        // Third run returns HTTP 200 with malformed payload missing "jobs" -> treated as board failure, job stays OPEN
        ROUTES.put("/v1/boards/resume-gh/jobs", MockResponse.ok("{}"));
        CollectionRunResult thirdRun = atsCollectorService.collectAllEnabledBoards();
        assertThat(thirdRun.failedBoards()).isEqualTo(1);
        assertThat(thirdRun.closedCount()).isZero();

        JobPosting afterMalformed = jobPostingRepository.findById(posting.getId()).orElseThrow();
        assertThat(afterMalformed.getStatus()).isEqualTo(PostingStatus.OPEN);
        assertThat(afterMalformed.getClosedAt()).isNull();

        // Fourth run returns HTTP 200 with a job entry missing "id" -> also treated as board failure, job stays OPEN
        ROUTES.put("/v1/boards/resume-gh/jobs", MockResponse.ok("""
                {
                  "jobs": [
                    {
                      "title": "Backend Engineer without ID",
                      "location": {"name": "Seoul"}
                    }
                  ]
                }
                """));
        CollectionRunResult fourthRun = atsCollectorService.collectAllEnabledBoards();
        assertThat(fourthRun.failedBoards()).isEqualTo(1);
        assertThat(fourthRun.closedCount()).isZero();

        JobPosting afterMissingId = jobPostingRepository.findById(posting.getId()).orElseThrow();
        assertThat(afterMissingId.getStatus()).isEqualTo(PostingStatus.OPEN);
        assertThat(afterMissingId.getClosedAt()).isNull();
    }

    @Test
    void batchOrchestratorRecordsBatchRunAndRespectsPostgresAdvisoryLock() throws Exception {
        Instant now = Instant.now();
        atsCompanySourceRepository.save(
                new AtsCompanySource(AtsType.ASHBY, "lock-ab", "Lock Test Co", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now)
        );
        ROUTES.put("/posting-api/job-board/lock-ab", MockResponse.ok("""
                {
                  "jobs": [
                    {
                      "id": "lock-1",
                      "title": "Security Engineer",
                      "location": "Seoul, South Korea",
                      "department": "Security",
                      "jobUrl": "https://jobs.ashbyhq.com/lock-ab/lock-1",
                      "descriptionPlain": "주요 업무: 클라우드 보안 아키텍처 설계 및 취약점 점검 자동화를 수행합니다."
                    }
                  ]
                }
                """));

        // Hold advisory lock from another connection -> orchestrator must skip cleanly
        try (Connection holder = dataSource.getConnection()) {
            try (PreparedStatement ps = holder.prepareStatement("SELECT pg_advisory_lock(84202601)")) {
                ps.execute();
            }
            Optional<BatchRun> skipped = batchOrchestrator.runBatch(BatchTriggerType.MANUAL_CLI);
            assertThat(skipped).isEmpty();
            assertThat(batchRunRepository.count()).isZero();

            try (PreparedStatement ps = holder.prepareStatement("SELECT pg_advisory_unlock(84202601)")) {
                ps.execute();
            }
        }

        // Once lock is released, run succeeds and records COMPLETED batch_runs row
        Optional<BatchRun> completed = batchOrchestrator.runBatch(BatchTriggerType.MANUAL_CLI);
        assertThat(completed).isPresent();
        assertThat(completed.get().getStatus()).isEqualTo(BatchRunStatus.COMPLETED);
        assertThat(completed.get().getTriggerType()).isEqualTo(BatchTriggerType.MANUAL_CLI);
        assertThat(completed.get().getFetchedCount()).isEqualTo(1);
        assertThat(completed.get().getFinishedAt()).isNotNull();
    }

    @Test
    void excludesTalentPoolPostingsDuringCollection() {
        Instant now = Instant.now();
        atsCompanySourceRepository.save(
                new AtsCompanySource(AtsType.GREENHOUSE, "pool-gh", "Pool Test Co", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now)
        );
        ROUTES.put("/v1/boards/pool-gh/jobs", MockResponse.ok("""
                {
                  "jobs": [
                    {
                      "id": 9001,
                      "title": "채용관심등록 Expression of Interest: Software Engineer - Korea",
                      "location": {"name": "Seoul, South Korea"},
                      "departments": [{"name": "Engineering"}],
                      "absolute_url": "https://boards.greenhouse.io/pool-gh/jobs/9001",
                      "content": "<p>주요 업무: 상시 채용 관심 등록 포지션으로 향후 적합한 포지션 오픈 시 연락드립니다. Java, AWS, GCP 경험자 환영합니다.</p>"
                    },
                    {
                      "id": 9002,
                      "title": "Backend Engineer",
                      "location": {"name": "Seoul, South Korea"},
                      "departments": [{"name": "Engineering"}],
                      "absolute_url": "https://boards.greenhouse.io/pool-gh/jobs/9002",
                      "content": "<p>주요 업무: Java 및 Spring Boot 기반 결제 API 서버를 설계하고 운영합니다. 자격 요건: PostgreSQL 경험.</p>"
                    }
                  ]
                }
                """));

        CollectionRunResult result = atsCollectorService.collectAllEnabledBoards();
        assertThat(result.koreaStored()).isEqualTo(1);

        List<JobPosting> stored = jobPostingRepository.findAll();
        assertThat(stored).hasSize(1);
        assertThat(stored.getFirst().getOriginalTitle()).isEqualTo("Backend Engineer");
    }

    @Test
    void closesAndExcludesPreExistingTalentPoolPostingStillInLiveFeed() {
        Instant storedAt = Instant.now().minusSeconds(3600);
        atsCompanySourceRepository.save(
                new AtsCompanySource(AtsType.GREENHOUSE, "legacy-pool-gh", "Legacy Pool Co", CompanyType.PRIVATE_PUBLIC_ATS, false, true, storedAt)
        );

        String talentPoolTitle = "채용관심등록 Expression of Interest: Software Engineer - Korea";
        JobPosting poolPosting = new JobPosting(
                "legacy-pool-key",
                "legacy-pool-fp",
                JobDomain.IT,
                "Legacy Pool Co",
                talentPoolTitle,
                "Engineering",
                SeniorityLevel.EXPERIENCED,
                CompanyType.PRIVATE_PUBLIC_ATS,
                "Seoul, South Korea",
                "legacy-pool-hash",
                storedAt,
                storedAt
        );
        poolPosting.markExtracted(JobDomain.IT, RoleCategoryCode.BACKEND, SeniorityLevel.EXPERIENCED, storedAt);
        poolPosting = jobPostingRepository.save(poolPosting);

        jobPostingSourceRepository.save(new JobPostingSource(
                poolPosting,
                AtsType.GREENHOUSE,
                "legacy-pool-gh",
                "9101",
                "https://boards.greenhouse.io/legacy-pool-gh/jobs/9101",
                storedAt
        ));

        Skill javaSkill = skillRepository.findByCanonicalNameIgnoreCaseAndItemType("Java", SkillItemType.TECH_STACK).orElseThrow();
        jobRequirementRepository.save(new JobRequirement(
                poolPosting,
                javaSkill,
                SkillItemType.TECH_STACK,
                RequirementType.REQUIRED,
                "Java",
                null
        ));

        ROUTES.put("/v1/boards/legacy-pool-gh/jobs", MockResponse.ok("""
                {
                  "jobs": [
                    {
                      "id": 9101,
                      "title": "채용관심등록 Expression of Interest: Software Engineer - Korea",
                      "location": {"name": "Seoul, South Korea"},
                      "departments": [{"name": "Engineering"}],
                      "absolute_url": "https://boards.greenhouse.io/legacy-pool-gh/jobs/9101",
                      "content": "<p>주요 업무: 상시 채용 관심 등록 포지션으로 향후 적합한 포지션 오픈 시 연락드립니다. Java 경험자 환영합니다.</p>"
                    }
                  ]
                }
                """));

        CollectionRunResult result = atsCollectorService.collectAllEnabledBoards();
        assertThat(result.koreaStored()).isZero();
        assertThat(result.closedCount()).isEqualTo(1);

        JobPostingSource reloadedSource = jobPostingSourceRepository
                .findByAtsTypeAndBoardTokenAndExternalJobId(AtsType.GREENHOUSE, "legacy-pool-gh", "9101")
                .orElseThrow();
        assertThat(reloadedSource.isActive()).isFalse();

        JobPosting reloadedPosting = jobPostingRepository.findById(poolPosting.getId()).orElseThrow();
        assertThat(reloadedPosting.getStatus()).isEqualTo(PostingStatus.CLOSED);
        assertThat(reloadedPosting.getClosedAt()).isNotNull();
        assertThat(reloadedPosting.getExtractionStatus()).isEqualTo(ExtractionStatus.FAILED_FATAL);
        assertThat(jobRequirementRepository.findAllByPostingId(poolPosting.getId())).isEmpty();

        aggregationService.recomputeSnapshots(Instant.now().plusSeconds(60));
        assertThat(roleSummarySnapshotRepository.findById("BACKEND").orElseThrow().getTotalPostings()).isZero();
        assertThat(roleItemDemandSnapshotRepository.findAllByIdRoleCode("BACKEND")).isEmpty();
    }

    @Test
    void excludesAshbyUnlistedPostingsWhileKeepingListedAndUnspecified() {
        Instant now = Instant.now();
        atsCompanySourceRepository.save(
                new AtsCompanySource(AtsType.ASHBY, "listed-ab", "Listed Test Co", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now)
        );

        ROUTES.put("/posting-api/job-board/listed-ab", MockResponse.ok("""
                {
                  "jobs": [
                    {
                      "id": "ab-unlisted",
                      "title": "Private Link Backend Engineer",
                      "location": "Seoul, South Korea",
                      "department": "Engineering",
                      "jobUrl": "https://jobs.ashbyhq.com/listed-ab/ab-unlisted",
                      "descriptionPlain": "주요 업무: 비공개 링크 전용 백엔드 API 서버 개발 및 운영을 담당합니다.",
                      "publishedAt": "2026-12-12T00:00:00Z",
                      "isListed": false
                    },
                    {
                      "id": "ab-listed",
                      "title": "Public Backend Engineer",
                      "location": "Seoul, South Korea",
                      "department": "Engineering",
                      "jobUrl": "https://jobs.ashbyhq.com/listed-ab/ab-listed",
                      "descriptionPlain": "주요 업무: Java 및 Spring Boot 기반 공개 채용 백엔드 서버 개발을 담당합니다.",
                      "publishedAt": "2026-12-12T00:00:00Z",
                      "isListed": true
                    },
                    {
                      "id": "ab-unspecified",
                      "title": "Platform Engineer",
                      "location": "Seoul, South Korea",
                      "department": "Infrastructure",
                      "jobUrl": "https://jobs.ashbyhq.com/listed-ab/ab-unspecified",
                      "descriptionPlain": "주요 업무: Kubernetes 및 Terraform 기반 클라우드 인프라 자동화를 담당합니다.",
                      "publishedAt": "2026-12-12T00:00:00Z"
                    }
                  ]
                }
                """));

        CollectionRunResult firstRun = atsCollectorService.collectAllEnabledBoards();

        assertThat(firstRun.totalBoardsProcessed()).isEqualTo(1);
        assertThat(firstRun.failedBoards()).isZero();
        assertThat(firstRun.totalRawFetched()).isEqualTo(2);
        assertThat(firstRun.koreaStored()).isEqualTo(2);
        assertThat(firstRun.createdCount()).isEqualTo(2);

        List<JobPosting> stored = jobPostingRepository.findAll();
        assertThat(stored)
                .extracting(JobPosting::getOriginalTitle)
                .containsExactlyInAnyOrder("Public Backend Engineer", "Platform Engineer");

        // Second run: isListed=null remains collected, while transitioning to isListed=false closes the previously listed job.
        ROUTES.put("/posting-api/job-board/listed-ab", MockResponse.ok("""
                {
                  "jobs": [
                    {
                      "id": "ab-listed",
                      "title": "Public Backend Engineer",
                      "location": "Seoul, South Korea",
                      "department": "Engineering",
                      "jobUrl": "https://jobs.ashbyhq.com/listed-ab/ab-listed",
                      "descriptionPlain": "주요 업무: Java 및 Spring Boot 기반 공개 채용 백엔드 서버 개발을 담당합니다.",
                      "publishedAt": "2026-12-12T00:00:00Z",
                      "isListed": false
                    },
                    {
                      "id": "ab-unspecified",
                      "title": "Platform Engineer",
                      "location": "Seoul, South Korea",
                      "department": "Infrastructure",
                      "jobUrl": "https://jobs.ashbyhq.com/listed-ab/ab-unspecified",
                      "descriptionPlain": "주요 업무: Kubernetes 및 Terraform 기반 클라우드 인프라 자동화를 담당합니다.",
                      "publishedAt": "2026-12-12T00:00:00Z",
                      "isListed": null
                    }
                  ]
                }
                """));

        CollectionRunResult secondRun = atsCollectorService.collectAllEnabledBoards();

        assertThat(secondRun.failedBoards()).isZero();
        assertThat(secondRun.totalRawFetched()).isEqualTo(1);
        assertThat(secondRun.koreaStored()).isEqualTo(1);
        assertThat(secondRun.closedCount()).isEqualTo(1);

        JobPosting unlistedNow = jobPostingRepository.findAll().stream()
                .filter(p -> p.getOriginalTitle().equals("Public Backend Engineer"))
                .findFirst().orElseThrow();
        assertThat(unlistedNow.getStatus()).isEqualTo(PostingStatus.CLOSED);

        JobPosting nullListed = jobPostingRepository.findAll().stream()
                .filter(p -> p.getOriginalTitle().equals("Platform Engineer"))
                .findFirst().orElseThrow();
        assertThat(nullListed.getStatus()).isEqualTo(PostingStatus.OPEN);
    }

    private record MockResponse(int status, String body) {
        static MockResponse ok(String body) {
            return new MockResponse(200, body);
        }
    }
}
