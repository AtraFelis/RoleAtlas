package com.roleatlas;

import com.roleatlas.common.AtsType;
import com.roleatlas.common.CompanyType;
import com.roleatlas.common.ExtractionStatus;
import com.roleatlas.common.JobDomain;
import com.roleatlas.common.SeniorityLevel;
import com.roleatlas.extraction.service.ExtractionRunResult;
import com.roleatlas.extraction.service.LlmExtractionOrchestrator;
import com.roleatlas.posting.domain.AtsCompanySource;
import com.roleatlas.posting.domain.JobPosting;
import com.roleatlas.posting.domain.JobPostingSource;
import com.roleatlas.posting.repository.AtsCompanySourceRepository;
import com.roleatlas.posting.repository.JobPostingRepository;
import com.roleatlas.posting.repository.JobPostingSourceRepository;
import com.roleatlas.posting.repository.JobRequirementRepository;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = {
        "roleatlas.ats.sync-on-startup=false",
        "roleatlas.llm.provider=google-genai",
        "spring.ai.google.genai.api-key=test-fake-key-for-mock",
        "spring.ai.google.genai.chat.model=gemini-3.5-flash-lite",
        "roleatlas.llm.request-delay-ms=0",
        "roleatlas.llm.rpm-max-retries=2",
        "roleatlas.llm.rpm-backoff-ms=0,0"
})
class GoogleGenAiRetryDisabledIntegrationTest extends PostgresIntegrationTestBase {

    private static final HttpServer MOCK_GEMINI_SERVER;
    private static final AtomicInteger HTTP_REQUEST_COUNT = new AtomicInteger();
    private static final AtomicReference<String> ERROR_BODY = new AtomicReference<>("");

    static {
        try {
            MOCK_GEMINI_SERVER = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            MOCK_GEMINI_SERVER.createContext("/", exchange -> {
                HTTP_REQUEST_COUNT.incrementAndGet();
                byte[] bytes = ERROR_BODY.get().getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("Content-Type", "application/json; charset=utf-8");
                exchange.sendResponseHeaders(429, bytes.length);
                try (OutputStream os = exchange.getResponseBody()) {
                    os.write(bytes);
                }
            });
            MOCK_GEMINI_SERVER.start();
        } catch (IOException e) {
            throw new IllegalStateException("Failed to start mock Gemini HTTP server", e);
        }
    }

    @AfterAll
    static void stopMockServer() {
        MOCK_GEMINI_SERVER.stop(0);
    }

    @DynamicPropertySource
    static void overrideGeminiBaseUrl(DynamicPropertyRegistry registry) {
        String baseUrl = "http://127.0.0.1:" + MOCK_GEMINI_SERVER.getAddress().getPort();
        registry.add("roleatlas.llm.google-genai-base-url", () -> baseUrl);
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
    private LlmExtractionOrchestrator extractionOrchestrator;

    @BeforeEach
    @AfterEach
    void resetState() {
        HTTP_REQUEST_COUNT.set(0);
        jobRequirementRepository.deleteAll();
        jobPostingSourceRepository.deleteAll();
        jobPostingRepository.deleteAll();
        atsCompanySourceRepository.deleteAll();
    }

    @Test
    void rpd429TriggersExactlyOneHttpRequestWithSdkRetryDisabled() {
        ERROR_BODY.set("""
                {
                  "error": {
                    "code": 429,
                    "message": "Quota exceeded for quota metric 'GenerateRequestsPerDayPerProjectPerModel-FreeTier'",
                    "status": "RESOURCE_EXHAUSTED"
                  }
                }
                """);
        JobPosting posting = seedPendingPosting("rpd-1");

        ExtractionRunResult result = extractionOrchestrator.extractPendingPostings(
                Map.of(posting.getId(), "자격 요건: Java 17 및 Spring Boot 경험")
        );

        assertThat(result.pausedByRateLimit()).isTrue();
        assertThat(result.pausedReason()).contains("RPD_EXHAUSTED");
        // Proves Google GenAI SDK's default 5-attempt retry is completely disabled.
        assertThat(HTTP_REQUEST_COUNT.get()).isEqualTo(1);
        assertThat(jobPostingRepository.findById(posting.getId()).orElseThrow().getExtractionStatus())
                .isEqualTo(ExtractionStatus.PENDING);
    }

    @Test
    void persistentRpm429TriggersExactlyThreeHttpRequestsThenPauses() {
        ERROR_BODY.set("""
                {
                  "error": {
                    "code": 429,
                    "message": "Rate limit exceeded: requests per minute",
                    "status": "RESOURCE_EXHAUSTED"
                  }
                }
                """);
        JobPosting posting = seedPendingPosting("rpm-1");

        ExtractionRunResult result = extractionOrchestrator.extractPendingPostings(
                Map.of(posting.getId(), "자격 요건: Java 17 및 Spring Boot 경험")
        );

        assertThat(result.pausedByRateLimit()).isTrue();
        assertThat(result.pausedReason()).contains("RPM_429_EXHAUSTED");
        // 1 initial request + 2 orchestrator retries = 3 total HTTP calls (0 hidden SDK retries).
        assertThat(HTTP_REQUEST_COUNT.get()).isEqualTo(3);
        assertThat(jobPostingRepository.findById(posting.getId()).orElseThrow().getExtractionStatus())
                .isEqualTo(ExtractionStatus.PENDING);
    }

    private JobPosting seedPendingPosting(String id) {
        Instant now = Instant.parse("2026-12-16T03:00:00Z");
        atsCompanySourceRepository.save(new AtsCompanySource(
                AtsType.GREENHOUSE, "gm-gh", "Gemini Test Corp",
                CompanyType.PRIVATE_PUBLIC_ATS, false, true, now
        ));
        JobPosting posting = jobPostingRepository.save(new JobPosting(
                "key-" + id, "fp-" + id, JobDomain.IT, "Gemini Test Corp",
                "Backend Engineer", "Core", SeniorityLevel.UNSPECIFIED,
                CompanyType.PRIVATE_PUBLIC_ATS, "Seoul", "hash-" + id, now, now
        ));
        jobPostingSourceRepository.save(new JobPostingSource(
                posting, AtsType.GREENHOUSE, "gm-gh", id, "https://example.com/" + id, now
        ));
        return posting;
    }
}
