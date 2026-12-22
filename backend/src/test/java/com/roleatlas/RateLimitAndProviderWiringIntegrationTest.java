package com.roleatlas;

import com.google.genai.errors.ApiException;
import com.roleatlas.collector.service.BatchOrchestrator;
import com.roleatlas.common.AtsType;
import com.roleatlas.common.BatchRunStatus;
import com.roleatlas.common.BatchTriggerType;
import com.roleatlas.common.CompanyType;
import com.roleatlas.common.ExtractionStatus;
import com.roleatlas.common.JobDomain;
import com.roleatlas.posting.domain.AtsCompanySource;
import com.roleatlas.posting.domain.BatchRun;
import com.roleatlas.posting.domain.JobPosting;
import com.roleatlas.posting.repository.AtsCompanySourceRepository;
import com.roleatlas.posting.repository.BatchRunRepository;
import com.roleatlas.posting.repository.JobPostingRepository;
import com.roleatlas.posting.repository.JobPostingSourceRepository;
import com.roleatlas.posting.repository.JobRequirementRepository;
import com.roleatlas.posting.repository.RoleItemDemandSnapshotRepository;
import com.roleatlas.posting.repository.RoleSummarySnapshotRepository;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = {
        "roleatlas.ats.sync-on-startup=false",
        "roleatlas.llm.provider=none",
        "roleatlas.llm.request-delay-ms=0",
        "roleatlas.llm.rpm-max-retries=2",
        "roleatlas.llm.rpm-backoff-ms=0,0"
})
@Import(RateLimitAndProviderWiringIntegrationTest.PauseResumeMockChatConfig.class)
class RateLimitAndProviderWiringIntegrationTest extends PostgresIntegrationTestBase {

    private static final HttpServer MOCK_ATS_SERVER;

    static {
        try {
            MOCK_ATS_SERVER = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            MOCK_ATS_SERVER.createContext("/v1/boards/rl-gh/jobs", exchange -> {
                String payload = """
                        {
                          "jobs": [
                            {
                              "id": 1,
                              "title": "Sales Representative",
                              "absolute_url": "https://boards.greenhouse.io/rl-gh/jobs/1",
                              "location": {"name": "Seoul, South Korea"},
                              "departments": [{"name": "Sales"}],
                              "first_published": "2026-12-16T01:00:00Z",
                              "content": "<p>주요 업무: 국내 엔터프라이즈 B2B 영업 및 주요 고객사 계약 관리 업무를 담당합니다.</p>"
                            },
                            {
                              "id": 2,
                              "title": "Backend Engineer A",
                              "absolute_url": "https://boards.greenhouse.io/rl-gh/jobs/2",
                              "location": {"name": "Seoul, South Korea"},
                              "departments": [{"name": "Platform"}],
                              "first_published": "2026-12-15T01:00:00Z",
                              "content": "<p>자격 요건: Java 17 및 Spring Boot 기반 핵심 API 서버 개발 경험이 필요합니다.</p>"
                            },
                            {
                              "id": 3,
                              "title": "Backend Engineer B",
                              "absolute_url": "https://boards.greenhouse.io/rl-gh/jobs/3",
                              "location": {"name": "Seoul, South Korea"},
                              "departments": [{"name": "Core"}],
                              "first_published": "2026-12-14T01:00:00Z",
                              "content": "<p>자격 요건: Java 17 및 PostgreSQL 대용량 데이터베이스 운영 경험이 필요합니다.</p>"
                            },
                            {
                              "id": 4,
                              "title": "Backend Engineer C",
                              "absolute_url": "https://boards.greenhouse.io/rl-gh/jobs/4",
                              "location": {"name": "Seoul, South Korea"},
                              "departments": [{"name": "API"}],
                              "first_published": "2026-12-13T01:00:00Z",
                              "content": "<p>자격 요건: Kotlin 및 Spring Boot 기반 마이크로서비스 개발 경험이 필요합니다.</p>"
                            },
                            {
                              "id": 5,
                              "title": "Backend Engineer D",
                              "absolute_url": "https://boards.greenhouse.io/rl-gh/jobs/5",
                              "location": {"name": "Seoul, South Korea"},
                              "departments": [{"name": "Data"}],
                              "first_published": "2026-12-12T01:00:00Z",
                              "content": "<p>자격 요건: Python 및 FastAPI 기반 데이터 수집 파이프라인 개발 경험이 필요합니다.</p>"
                            }
                          ]
                        }
                        """;
                byte[] bytes = payload.getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("Content-Type", "application/json; charset=utf-8");
                exchange.sendResponseHeaders(200, bytes.length);
                try (OutputStream os = exchange.getResponseBody()) {
                    os.write(bytes);
                }
            });
            MOCK_ATS_SERVER.start();
        } catch (IOException e) {
            throw new IllegalStateException("Failed to start mock ATS server", e);
        }
    }

    @AfterAll
    static void stopMockServer() {
        MOCK_ATS_SERVER.stop(0);
    }

    @DynamicPropertySource
    static void overrideAtsUrls(DynamicPropertyRegistry registry) {
        String baseUrl = "http://127.0.0.1:" + MOCK_ATS_SERVER.getAddress().getPort();
        registry.add("roleatlas.collector.greenhouse-base-url", () -> baseUrl);
        registry.add("roleatlas.collector.lever-base-url", () -> baseUrl);
        registry.add("roleatlas.collector.ashby-base-url", () -> baseUrl);
    }

    @TestConfiguration
    static class PauseResumeMockChatConfig {
        static final AtomicInteger CALLS = new AtomicInteger();
        static final List<String> SEEN_TITLES = new ArrayList<>();
        static volatile boolean FAIL_THIRD_CALL_WITH_RPD = true;

        @Bean
        @Primary
        Clock fixedTestClock() {
            return Clock.fixed(Instant.parse("2026-12-20T03:00:00Z"), ZoneId.of("Asia/Seoul"));
        }

        @Bean
        ChatModel pauseResumeChatModel() {
            return (Prompt prompt) -> {
                int callNo = CALLS.incrementAndGet();
                String text = prompt.getContents();
                for (String t : List.of("Sales Representative", "Backend Engineer A", "Backend Engineer B", "Backend Engineer C", "Backend Engineer D")) {
                    if (text.contains(t)) {
                        SEEN_TITLES.add(t);
                        break;
                    }
                }
                if (FAIL_THIRD_CALL_WITH_RPD && callNo == 3) {
                    throw new ApiException(
                            429,
                            "RESOURCE_EXHAUSTED",
                            "Quota exceeded for quota metric 'GenerateRequestsPerDayPerProjectPerModel-FreeTier'"
                    );
                }
                String json = text.contains("Sales Representative")
                        ? "{\"jobDomain\":\"NON_IT\",\"roleCategoryCode\":\"OTHER\",\"seniorityLevel\":\"UNSPECIFIED\",\"requirements\":[]}"
                        : "{\"jobDomain\":\"IT\",\"roleCategoryCode\":\"BACKEND\",\"seniorityLevel\":\"UNSPECIFIED\",\"requirements\":[]}";
                return new ChatResponse(List.of(new Generation(new AssistantMessage(json))));
            };
        }
    }

    @Autowired
    private BatchOrchestrator batchOrchestrator;

    @Autowired
    private AtsCompanySourceRepository atsCompanySourceRepository;

    @Autowired
    private JobPostingRepository jobPostingRepository;

    @Autowired
    private JobPostingSourceRepository jobPostingSourceRepository;

    @Autowired
    private JobRequirementRepository jobRequirementRepository;

    @Autowired
    private BatchRunRepository batchRunRepository;

    @Autowired
    private RoleSummarySnapshotRepository summaryRepository;

    @Autowired
    private RoleItemDemandSnapshotRepository demandRepository;

    @BeforeEach
    @AfterEach
    void resetState() {
        PauseResumeMockChatConfig.CALLS.set(0);
        PauseResumeMockChatConfig.SEEN_TITLES.clear();
        PauseResumeMockChatConfig.FAIL_THIRD_CALL_WITH_RPD = true;
        demandRepository.deleteAll();
        summaryRepository.deleteAll();
        jobRequirementRepository.deleteAll();
        jobPostingSourceRepository.deleteAll();
        jobPostingRepository.deleteAll();
        batchRunRepository.deleteAll();
        atsCompanySourceRepository.deleteAll();
    }

    @Test
    void pausesImmediatelyOnRpd429WithItPriorityAndResumesRemainingPendingOnNextRun() {
        atsCompanySourceRepository.save(new AtsCompanySource(
                AtsType.GREENHOUSE, "rl-gh", "RateLimit Corp",
                CompanyType.PRIVATE_PUBLIC_ATS, false, true, Instant.now()
        ));

        // Run 1: IT postings prioritized first; call #3 hits RPD 429 -> pause immediately with 0 retries
        Optional<BatchRun> firstRunOpt = batchOrchestrator.runBatch(BatchTriggerType.MANUAL_CLI);
        assertThat(firstRunOpt).isPresent();
        BatchRun firstRun = firstRunOpt.get();

        assertThat(firstRun.getStatus()).isEqualTo(BatchRunStatus.PAUSED_RATE_LIMIT);
        assertThat(firstRun.getExtractedCount()).isEqualTo(2);
        assertThat(firstRun.getPausedReason()).contains("RPD_EXHAUSTED");
        assertThat(PauseResumeMockChatConfig.CALLS.get()).isEqualTo(3);

        // Verify IT postings ran BEFORE the newer NON_IT Sales Representative posting
        assertThat(PauseResumeMockChatConfig.SEEN_TITLES)
                .containsExactly("Backend Engineer A", "Backend Engineer B", "Backend Engineer C");

        List<JobPosting> afterFirstRun = jobPostingRepository.findAll();
        long extractedAfterFirst = afterFirstRun.stream().filter(p -> p.getExtractionStatus() == ExtractionStatus.EXTRACTED).count();
        long pendingAfterFirst = afterFirstRun.stream().filter(p -> p.getExtractionStatus() == ExtractionStatus.PENDING).count();
        assertThat(extractedAfterFirst).isEqualTo(2L);
        assertThat(pendingAfterFirst).isEqualTo(3L);

        // Partial snapshots already reflect the 2 extracted IT BACKEND postings
        assertThat(summaryRepository.findById("BACKEND").orElseThrow().getTotalPostings()).isEqualTo(2);

        // Run 2 (next day): re-fetches unchanged PENDING bodies from ATS and resumes the remaining 3 postings
        PauseResumeMockChatConfig.FAIL_THIRD_CALL_WITH_RPD = false;
        Optional<BatchRun> secondRunOpt = batchOrchestrator.runBatch(BatchTriggerType.SCHEDULED);
        assertThat(secondRunOpt).isPresent();
        BatchRun secondRun = secondRunOpt.get();

        assertThat(secondRun.getStatus()).isEqualTo(BatchRunStatus.COMPLETED);
        assertThat(secondRun.getExtractedCount()).isEqualTo(3);
        assertThat(PauseResumeMockChatConfig.CALLS.get()).isEqualTo(6);

        assertThat(jobPostingRepository.findAll())
                .allSatisfy(p -> assertThat(p.getExtractionStatus()).isEqualTo(ExtractionStatus.EXTRACTED));

        // 4 IT BACKEND postings in snapshot; 1 NON_IT excluded
        assertThat(summaryRepository.findById("BACKEND").orElseThrow().getTotalPostings()).isEqualTo(4);
        assertThat(jobPostingRepository.findAll().stream().filter(p -> p.getJobDomain() == JobDomain.NON_IT).count()).isEqualTo(1L);
    }
}
