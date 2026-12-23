package com.roleatlas;

import com.google.genai.errors.ApiException;
import com.roleatlas.collector.service.PiiMaskingService;
import com.roleatlas.common.AtsType;
import com.roleatlas.common.CompanyType;
import com.roleatlas.common.ExtractionStatus;
import com.roleatlas.common.JobDomain;
import com.roleatlas.common.RequirementType;
import com.roleatlas.common.SeniorityLevel;
import com.roleatlas.common.SkillItemType;
import com.roleatlas.extraction.service.ExtractionRunResult;
import com.roleatlas.extraction.service.LlmExtractionOrchestrator;
import com.roleatlas.extraction.service.LlmProviderException;
import com.roleatlas.posting.domain.AtsCompanySource;
import com.roleatlas.posting.domain.JobPosting;
import com.roleatlas.posting.domain.JobPostingSource;
import com.roleatlas.posting.domain.JobRequirement;
import com.roleatlas.posting.domain.Skill;
import com.roleatlas.posting.domain.SkillAlias;
import com.roleatlas.posting.repository.AtsCompanySourceRepository;
import com.roleatlas.posting.repository.JobPostingRepository;
import com.roleatlas.posting.repository.JobPostingSourceRepository;
import com.roleatlas.posting.repository.JobRequirementRepository;
import com.roleatlas.posting.repository.SkillAliasRepository;
import com.roleatlas.posting.repository.SkillRepository;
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

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Queue;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = {
        "roleatlas.ats.sync-on-startup=false",
        "roleatlas.llm.provider=none",
        "roleatlas.llm.request-delay-ms=0",
        "roleatlas.llm.rpm-max-retries=2",
        "roleatlas.llm.schema-max-retries=1"
})
@Import(LlmExtractionPipelineIntegrationTest.MockChatModelConfig.class)
class LlmExtractionPipelineIntegrationTest extends PostgresIntegrationTestBase {

    @TestConfiguration
    static class MockChatModelConfig {
        static final Queue<Object> RESPONSES = new ConcurrentLinkedQueue<>();
        static final AtomicInteger CALL_COUNT = new AtomicInteger();
        static final AtomicReference<String> LAST_PROMPT_CONTENTS = new AtomicReference<>("");

        @Bean
        ChatModel testChatModel() {
            return (Prompt prompt) -> {
                CALL_COUNT.incrementAndGet();
                LAST_PROMPT_CONTENTS.set(prompt.getContents());
                Object next = RESPONSES.poll();
                if (next instanceof RuntimeException ex) {
                    throw ex;
                }
                String content = next == null ? "{}" : next.toString();
                return new ChatResponse(List.of(new Generation(new AssistantMessage(content))));
            };
        }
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
    private SkillAliasRepository skillAliasRepository;

    @Autowired
    private LlmExtractionOrchestrator extractionOrchestrator;

    @BeforeEach
    @AfterEach
    void resetState() {
        MockChatModelConfig.RESPONSES.clear();
        MockChatModelConfig.CALL_COUNT.set(0);
        jobRequirementRepository.deleteAll();
        jobPostingSourceRepository.deleteAll();
        jobPostingRepository.deleteAll();
        atsCompanySourceRepository.deleteAll();
    }

    @Test
    void extractsVerifiedSkillsEnforcesQuoteNullAndAllowsQuoteWhenPermitted() {
        Instant now = Instant.parse("2026-12-16T03:00:00Z");
        atsCompanySourceRepository.saveAll(List.of(
                new AtsCompanySource(AtsType.GREENHOUSE, "unverified-gh", "Alpha Corp", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now),
                new AtsCompanySource(AtsType.LEVER, "allowed-lv", "Public Org", CompanyType.PUBLIC_INSTITUTION, true, true, now)
        ));

        JobPosting unverifiedPosting = createPosting(
                AtsType.GREENHOUSE, "unverified-gh", "gh-1", "Alpha Corp",
                "서버 개발자", JobDomain.IT, "key-1", now
        );
        JobPosting allowedPosting = createPosting(
                AtsType.LEVER, "allowed-lv", "lv-1", "Public Org",
                "서버 개발자", JobDomain.IT, "key-2", now.minusSeconds(60)
        );

        String body = "자격 요건: Java 17 및 Spring Boot 경험. 저희 팀은 Kubernetes를 운영합니다.";
        String llmJson = """
                {
                  "jobDomain": "IT",
                  "roleCategoryCode": "BACKEND",
                  "seniorityLevel": "JUNIOR",
                  "requirements": [
                    {
                      "itemType": "TECH_STACK",
                      "requirementType": "REQUIRED",
                      "skillName": "Java",
                      "originalSpelling": "Java 17",
                      "evidenceQuote": "Java 17 및 Spring Boot 경험",
                      "requirementContext": true
                    },
                    {
                      "itemType": "TECH_STACK",
                      "requirementType": "REQUIRED",
                      "skillName": "Spring Boot",
                      "originalSpelling": "Spring Boot",
                      "evidenceQuote": "Java 17 및 Spring Boot 경험",
                      "requirementContext": true
                    },
                    {
                      "itemType": "TECH_STACK",
                      "requirementType": "UNSPECIFIED",
                      "skillName": "Kubernetes",
                      "originalSpelling": "Kubernetes",
                      "evidenceQuote": "저희 팀은 Kubernetes를 운영합니다.",
                      "requirementContext": true
                    },
                    {
                      "itemType": "TECH_STACK",
                      "requirementType": "REQUIRED",
                      "skillName": "Kafka",
                      "originalSpelling": "Kafka",
                      "evidenceQuote": "Kafka 운영 경험",
                      "requirementContext": true
                    }
                  ]
                }
                """;
        MockChatModelConfig.RESPONSES.add(llmJson);
        MockChatModelConfig.RESPONSES.add(llmJson);

        ExtractionRunResult result = extractionOrchestrator.extractPendingPostings(Map.of(
                unverifiedPosting.getId(), body,
                allowedPosting.getId(), body
        ));

        assertThat(result.extractedCount()).isEqualTo(2);
        assertThat(result.schemaFailedCount()).isZero();
        assertThat(result.pausedByRateLimit()).isFalse();

        // Pipeline Case 3: quote_storage_allowed=FALSE -> evidence_snippet MUST be NULL, Kubernetes/Kafka excluded
        List<JobRequirement> unverifiedReqs = jobRequirementRepository.findAllByPostingId(unverifiedPosting.getId());
        assertThat(unverifiedReqs).hasSize(2);
        assertThat(unverifiedReqs)
                .allSatisfy(req -> assertThat(req.getEvidenceSnippet()).isNull());
        assertThat(unverifiedReqs)
                .extracting(JobRequirement::getOriginalSpelling)
                .containsExactlyInAnyOrder("Java 17", "Spring Boot");

        // When source explicitly permits quote storage, evidence_snippet is saved
        List<JobRequirement> allowedReqs = jobRequirementRepository.findAllByPostingId(allowedPosting.getId());
        assertThat(allowedReqs).hasSize(2);
        assertThat(allowedReqs)
                .allSatisfy(req -> assertThat(req.getEvidenceSnippet()).contains("Java 17"));

        // Pipeline Case 5: original title preserved, role mapped to BACKEND
        JobPosting reloaded = jobPostingRepository.findById(unverifiedPosting.getId()).orElseThrow();
        assertThat(reloaded.getOriginalTitle()).isEqualTo("서버 개발자");
        assertThat(reloaded.getRoleCategoryCode()).isEqualTo("BACKEND");
        assertThat(reloaded.getExtractionStatus()).isEqualTo(ExtractionStatus.EXTRACTED);
    }

    @Test
    void normalizesReactAliasesKeepsNextJsAndEc2SeparateAndCorrectsFirmwareDomain() {
        Instant now = Instant.parse("2026-12-16T03:00:00Z");
        atsCompanySourceRepository.save(
                new AtsCompanySource(AtsType.ASHBY, "norm-ab", "Norm Corp", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now)
        );

        JobPosting normPosting = createPosting(
                AtsType.ASHBY, "norm-ab", "ab-1", "Norm Corp",
                "Frontend Engineer", JobDomain.IT, "norm-key-1", now
        );
        // Simulate Phase 1 word-order edge case initially classified as NON_IT
        JobPosting firmwarePosting = createPosting(
                AtsType.ASHBY, "norm-ab", "ab-2", "Norm Corp",
                "Battery Management Engineer (Firmware)", JobDomain.NON_IT, "norm-key-2", now.minusSeconds(120)
        );

        String normBody = "자격 요건: React.js, ReactJS, Next.js, AWS, EC2 경험이 필요합니다.";
        String normJson = """
                {
                  "jobDomain": "IT",
                  "roleCategoryCode": "FRONTEND",
                  "seniorityLevel": "UNSPECIFIED",
                  "requirements": [
                    {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"React.js","originalSpelling":"React.js","evidenceQuote":"React.js, ReactJS, Next.js, AWS, EC2 경험","requirementContext":true},
                    {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"ReactJS","originalSpelling":"ReactJS","evidenceQuote":"React.js, ReactJS, Next.js, AWS, EC2 경험","requirementContext":true},
                    {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"Next.js","originalSpelling":"Next.js","evidenceQuote":"React.js, ReactJS, Next.js, AWS, EC2 경험","requirementContext":true},
                    {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"AWS","originalSpelling":"AWS","evidenceQuote":"React.js, ReactJS, Next.js, AWS, EC2 경험","requirementContext":true},
                    {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"EC2","originalSpelling":"EC2","evidenceQuote":"React.js, ReactJS, Next.js, AWS, EC2 경험","requirementContext":true}
                  ]
                }
                """;

        String firmwareBody = "자격 요건: Embedded C++ 및 RTOS 기반 BMS 펌웨어 개발 경험.";
        String firmwareJson = """
                {
                  "jobDomain": "IT",
                  "roleCategoryCode": "EMBEDDED_GAME",
                  "seniorityLevel": "EXPERIENCED",
                  "requirements": [
                    {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"C++","originalSpelling":"C++","evidenceQuote":"Embedded C++ 및 RTOS 기반 BMS 펌웨어 개발 경험","requirementContext":true}
                  ]
                }
                """;

        MockChatModelConfig.RESPONSES.add(normJson);
        MockChatModelConfig.RESPONSES.add(firmwareJson);

        ExtractionRunResult result = extractionOrchestrator.extractPendingPostings(Map.of(
                normPosting.getId(), normBody,
                firmwarePosting.getId(), firmwareBody
        ));
        assertThat(result.extractedCount()).isEqualTo(2);

        // Pipeline Case 4: React.js + ReactJS merged into 1 React row; Next.js, AWS, EC2 remain separate
        List<JobRequirement> reqs = jobRequirementRepository.findAllByPostingId(normPosting.getId());
        assertThat(reqs).hasSize(4);
        JobRequirement reactReq = reqs.stream()
                .filter(r -> r.getOriginalSpelling().contains("React"))
                .findFirst().orElseThrow();
        assertThat(reactReq.getOriginalSpelling()).contains("React.js", "ReactJS");
        assertThat(reactReq.getRequirementType()).isEqualTo(RequirementType.REQUIRED);
        assertThat(reactReq.getItemType()).isEqualTo(SkillItemType.TECH_STACK);

        // Phase 1 follow-up #4: LLM corrected Battery Management Engineer (Firmware) to IT / EMBEDDED_GAME
        JobPosting reloadedFirmware = jobPostingRepository.findById(firmwarePosting.getId()).orElseThrow();
        assertThat(reloadedFirmware.getJobDomain()).isEqualTo(JobDomain.IT);
        assertThat(reloadedFirmware.getRoleCategoryCode()).isEqualTo("EMBEDDED_GAME");
        assertThat(reloadedFirmware.getSeniorityLevel()).isEqualTo(SeniorityLevel.EXPERIENCED);
    }

    @Test
    void retriesSchemaFailureOnceThenMarksFailedSchemaAndContinuesToNextPosting() {
        Instant now = Instant.parse("2026-12-16T03:00:00Z");
        atsCompanySourceRepository.save(
                new AtsCompanySource(AtsType.GREENHOUSE, "schema-gh", "Schema Corp", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now)
        );

        JobPosting badPosting = createPosting(
                AtsType.GREENHOUSE, "schema-gh", "s-1", "Schema Corp",
                "Mystery Role", JobDomain.IT, "schema-key-1", now
        );
        JobPosting goodPosting = createPosting(
                AtsType.GREENHOUSE, "schema-gh", "s-2", "Schema Corp",
                "General Engineer", JobDomain.IT, "schema-key-2", now.minusSeconds(60)
        );

        MockChatModelConfig.RESPONSES.add("NOT VALID JSON");
        MockChatModelConfig.RESPONSES.add("STILL NOT VALID JSON");
        MockChatModelConfig.RESPONSES.add("""
                {
                  "jobDomain": "IT",
                  "roleCategoryCode": "UNKNOWN_ROLE_CODE",
                  "seniorityLevel": "UNSPECIFIED",
                  "requirements": []
                }
                """);

        ExtractionRunResult result = extractionOrchestrator.extractPendingPostings(Map.of(
                badPosting.getId(), "자격 요건: 테스트 본문",
                goodPosting.getId(), "자격 요건: 일반 엔지니어링 업무"
        ));

        assertThat(MockChatModelConfig.CALL_COUNT.get()).isEqualTo(3);
        assertThat(result.schemaFailedCount()).isEqualTo(1);
        assertThat(result.extractedCount()).isEqualTo(1);

        JobPosting reloadedBad = jobPostingRepository.findById(badPosting.getId()).orElseThrow();
        assertThat(reloadedBad.getExtractionStatus()).isEqualTo(ExtractionStatus.FAILED_SCHEMA);
        assertThat(reloadedBad.getExtractionAttempts()).isEqualTo(1);

        // Unknown role falls back to OTHER (Pipeline Case 5)
        JobPosting reloadedGood = jobPostingRepository.findById(goodPosting.getId()).orElseThrow();
        assertThat(reloadedGood.getExtractionStatus()).isEqualTo(ExtractionStatus.EXTRACTED);
        assertThat(reloadedGood.getRoleCategoryCode()).isEqualTo("OTHER");
    }

    @Test
    void providerOutageLeavesPostingPendingAndMasksTitleAndDepartmentPii() {
        Instant now = Instant.parse("2026-12-16T03:00:00Z");
        atsCompanySourceRepository.save(
                new AtsCompanySource(AtsType.GREENHOUSE, "prov-gh", "Provider Corp", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now)
        );

        JobPosting posting = new JobPosting(
                "prov-key-1", "fp-prov-1", JobDomain.IT, "Provider Corp",
                "Backend Engineer (문의: hr@provider.kr)", "Platform 010-1234-5678",
                SeniorityLevel.UNSPECIFIED, CompanyType.PRIVATE_PUBLIC_ATS, "Seoul",
                "hash-prov-1", now, now
        );
        posting = jobPostingRepository.save(posting);
        jobPostingSourceRepository.save(new JobPostingSource(
                posting, AtsType.GREENHOUSE, "prov-gh", "prov-1", "https://example.com/prov-1", now
        ));

        ApiException unavailable = new ApiException(503, "UNAVAILABLE", "Service temporarily unavailable");
        MockChatModelConfig.RESPONSES.add(unavailable);
        MockChatModelConfig.RESPONSES.add(unavailable);
        MockChatModelConfig.RESPONSES.add(unavailable);
        final Long postingId = posting.getId();

        assertThatThrownBy(() -> extractionOrchestrator.extractPendingPostings(
                Map.of(postingId, "자격 요건: Java 17 및 Spring Boot 경험")
        )).isInstanceOf(LlmProviderException.class);

        // Must NOT transition to FAILED_SCHEMA on provider/transport errors.
        JobPosting reloaded = jobPostingRepository.findById(postingId).orElseThrow();
        assertThat(reloaded.getExtractionStatus()).isEqualTo(ExtractionStatus.PENDING);
        assertThat(reloaded.getExtractionAttempts()).isZero();
        // 1 initial request + 2 controlled backoff retries for transient 503.
        assertThat(MockChatModelConfig.CALL_COUNT.get()).isEqualTo(3);

        // Title and department PII must be masked before leaving the application boundary.
        String sentPrompt = MockChatModelConfig.LAST_PROMPT_CONTENTS.get();
        assertThat(sentPrompt).doesNotContain("hr@provider.kr");
        assertThat(sentPrompt).doesNotContain("010-1234-5678");
        assertThat(sentPrompt).contains(PiiMaskingService.EMAIL_MASK);
        assertThat(sentPrompt).contains(PiiMaskingService.PHONE_MASK);
    }

    @Test
    void rejectsMismatchedCanonicalSkillNameAndAcceptsGroundedAlias() {
        Instant now = Instant.parse("2026-12-16T03:00:00Z");
        atsCompanySourceRepository.save(
                new AtsCompanySource(AtsType.GREENHOUSE, "mm-gh", "Mismatch Corp", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now)
        );
        JobPosting posting = createPosting(
                AtsType.GREENHOUSE, "mm-gh", "mm-1", "Mismatch Corp",
                "Backend Engineer", JobDomain.IT, "mm-key-1", now
        );

        String body = "자격 요건: Java 경험 및 k8s 운영 경험이 필요합니다.";
        MockChatModelConfig.RESPONSES.add("""
                {
                  "jobDomain": "IT",
                  "roleCategoryCode": "BACKEND",
                  "seniorityLevel": "UNSPECIFIED",
                  "requirements": [
                    {
                      "itemType": "TECH_STACK",
                      "requirementType": "REQUIRED",
                      "skillName": "Kubernetes",
                      "originalSpelling": "Java",
                      "evidenceQuote": "Java 경험",
                      "requirementContext": true
                    },
                    {
                      "itemType": "TECH_STACK",
                      "requirementType": "REQUIRED",
                      "skillName": "Kubernetes",
                      "originalSpelling": "k8s",
                      "evidenceQuote": "k8s 운영 경험",
                      "requirementContext": true
                    }
                  ]
                }
                """);

        ExtractionRunResult result = extractionOrchestrator.extractPendingPostings(Map.of(posting.getId(), body));
        assertThat(result.extractedCount()).isEqualTo(1);

        List<JobRequirement> reqs = jobRequirementRepository.findAllByPostingId(posting.getId());
        assertThat(reqs).hasSize(1);
        assertThat(reqs.getFirst().getOriginalSpelling()).isEqualTo("k8s");
    }

    @Test
    void mergesLiveEvalAliasesAndReclassifiesOauthSsoToTechStack() {
        Instant now = Instant.parse("2026-12-16T03:00:00Z");
        atsCompanySourceRepository.save(
                new AtsCompanySource(AtsType.GREENHOUSE, "alias-gh", "Alias Corp", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now)
        );
        JobPosting posting = createPosting(
                AtsType.GREENHOUSE, "alias-gh", "al-1", "Alias Corp",
                "Senior Full-Stack Engineer", JobDomain.IT, "alias-key-1", now
        );

        String body = "자격 요건: React Query, TanStack Query, Protobuf, Protocol Buffers, WebSocket, WebSockets, React Testing Library, Testing Library, OAuth, SSO 경험.";
        MockChatModelConfig.RESPONSES.add("""
                {
                  "jobDomain": "IT",
                  "roleCategoryCode": "FULLSTACK",
                  "seniorityLevel": "EXPERIENCED",
                  "requirements": [
                    {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"React Query","originalSpelling":"React Query","evidenceQuote":"React Query, TanStack Query","requirementContext":true},
                    {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"TanStack Query","originalSpelling":"TanStack Query","evidenceQuote":"React Query, TanStack Query","requirementContext":true},
                    {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"Protobuf","originalSpelling":"Protobuf","evidenceQuote":"Protobuf, Protocol Buffers","requirementContext":true},
                    {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"Protocol Buffers","originalSpelling":"Protocol Buffers","evidenceQuote":"Protobuf, Protocol Buffers","requirementContext":true},
                    {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"WebSocket","originalSpelling":"WebSocket","evidenceQuote":"WebSocket, WebSockets","requirementContext":true},
                    {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"WebSockets","originalSpelling":"WebSockets","evidenceQuote":"WebSocket, WebSockets","requirementContext":true},
                    {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"React Testing Library","originalSpelling":"React Testing Library","evidenceQuote":"React Testing Library, Testing Library","requirementContext":true},
                    {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"Testing Library","originalSpelling":"Testing Library","evidenceQuote":"React Testing Library, Testing Library","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"OAuth","originalSpelling":"OAuth","evidenceQuote":"OAuth, SSO 경험","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"SSO","originalSpelling":"SSO","evidenceQuote":"OAuth, SSO 경험","requirementContext":true}
                  ]
                }
                """);

        ExtractionRunResult result = extractionOrchestrator.extractPendingPostings(Map.of(posting.getId(), body));
        assertThat(result.extractedCount()).isEqualTo(1);

        List<JobRequirement> reqs = jobRequirementRepository.findAllByPostingId(posting.getId());
        assertThat(reqs).hasSize(6);
        assertThat(reqs).extracting(this::canonicalNameOf)
                .containsExactlyInAnyOrder("TanStack Query", "Protobuf", "WebSocket", "Testing Library", "OAuth", "SSO");
        assertThat(reqs).allSatisfy(r -> assertThat(r.getItemType()).isEqualTo(SkillItemType.TECH_STACK));
    }

    @Test
    void splitsCompoundSlashSkillsPreservesSingleConceptsAndRejectsContradictions() {
        Instant now = Instant.parse("2026-12-16T03:00:00Z");
        atsCompanySourceRepository.save(
                new AtsCompanySource(AtsType.GREENHOUSE, "slash-gh", "Slash Corp", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now)
        );
        JobPosting posting = createPosting(
                AtsType.GREENHOUSE, "slash-gh", "sl-1", "Slash Corp",
                "Backend Engineer", JobDomain.IT, "slash-key-1", now
        );

        String body = "자격 요건: Beam/Spark, CI/CD, Java/Kotlin 경험이 필요합니다.";
        MockChatModelConfig.RESPONSES.add("""
                {
                  "jobDomain": "IT",
                  "roleCategoryCode": "BACKEND",
                  "seniorityLevel": "EXPERIENCED",
                  "requirements": [
                    {"itemType":"TECH_STACK","requirementType":"PREFERRED","skillName":"Beam/Spark","originalSpelling":"Beam/Spark","evidenceQuote":"Beam/Spark, CI/CD","requirementContext":true},
                    {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"CI/CD","originalSpelling":"CI/CD","evidenceQuote":"Beam/Spark, CI/CD","requirementContext":true},
                    {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"Kubernetes","originalSpelling":"Java/Kotlin","evidenceQuote":"CI/CD, Java/Kotlin 경험","requirementContext":true}
                  ]
                }
                """);

        ExtractionRunResult result = extractionOrchestrator.extractPendingPostings(Map.of(posting.getId(), body));
        assertThat(result.extractedCount()).isEqualTo(1);

        List<JobRequirement> reqs = jobRequirementRepository.findAllByPostingId(posting.getId());
        assertThat(reqs).extracting(this::canonicalNameOf)
                .containsExactlyInAnyOrder("Apache Beam", "Spark", "CI/CD");
    }

    @Test
    void filtersVerboseAndDegreeCompetenciesWhileKeepingConciseCompetencies() {
        Instant now = Instant.parse("2026-12-16T03:00:00Z");
        atsCompanySourceRepository.save(
                new AtsCompanySource(AtsType.GREENHOUSE, "comp-gh", "Comp Corp", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now)
        );
        JobPosting posting = createPosting(
                AtsType.GREENHOUSE, "comp-gh", "cp-1", "Comp Corp",
                "ML Research Scientist", JobDomain.IT, "comp-key-1", now
        );

        String body = "자격 요건: 머신러닝 기반 제품이나 서비스를 개발하고 개선한 경력, 머신러닝 및 관련 분야의 박사 학위, 추천 시스템, 강화학습, LLM 및 AI Agent, software development experience across backend, frontend, or full-stack systems, Korean and English, B.S. degree in Computer Science, M.S. degree, Ph.D. degree, Bachelor of Science in Computer Science, PhD in Computer Science, 3+ years of relevant experience, 5 years experience, 3년 이상 관련 경력, 5+ years, 3–5 years, 3년 이상, 3~5년, professional experience, software development experience, 실무 경험, English proficiency, business-level English, 비즈니스 영어, system design, contrastive learning.";
        MockChatModelConfig.RESPONSES.add("""
                {
                  "jobDomain": "IT",
                  "roleCategoryCode": "DATA_AI_ML",
                  "seniorityLevel": "EXPERIENCED",
                  "requirements": [
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"머신러닝 기반 제품이나 서비스를 개발하고 개선한 경력","originalSpelling":"머신러닝 기반 제품이나 서비스를 개발하고 개선한 경력","evidenceQuote":"머신러닝 기반 제품이나 서비스를 개발하고 개선한 경력","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"머신러닝 및 관련 분야의 박사 학위","originalSpelling":"머신러닝 및 관련 분야의 박사 학위","evidenceQuote":"머신러닝 및 관련 분야의 박사 학위","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"PREFERRED","skillName":"추천 시스템, 강화학습, LLM 및 AI Agent","originalSpelling":"추천 시스템, 강화학습, LLM 및 AI Agent","evidenceQuote":"추천 시스템, 강화학습, LLM 및 AI Agent","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"software development experience across backend, frontend, or full-stack systems","originalSpelling":"software development experience across backend, frontend, or full-stack systems","evidenceQuote":"software development experience across backend, frontend, or full-stack systems","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"Korean and English","originalSpelling":"Korean and English","evidenceQuote":"Korean and English","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"B.S. degree in Computer Science","originalSpelling":"B.S. degree in Computer Science","evidenceQuote":"B.S. degree in Computer Science","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"M.S. degree","originalSpelling":"M.S. degree","evidenceQuote":"M.S. degree","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"Ph.D. degree","originalSpelling":"Ph.D. degree","evidenceQuote":"Ph.D. degree","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"Bachelor of Science in Computer Science","originalSpelling":"Bachelor of Science in Computer Science","evidenceQuote":"Bachelor of Science in Computer Science","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"PhD in Computer Science","originalSpelling":"PhD in Computer Science","evidenceQuote":"PhD in Computer Science","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"3+ years of relevant experience","originalSpelling":"3+ years of relevant experience","evidenceQuote":"3+ years of relevant experience","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"5 years experience","originalSpelling":"5 years experience","evidenceQuote":"5 years experience","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"3년 이상 관련 경력","originalSpelling":"3년 이상 관련 경력","evidenceQuote":"3년 이상 관련 경력","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"5+ years","originalSpelling":"5+ years","evidenceQuote":"5+ years","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"3–5 years","originalSpelling":"3–5 years","evidenceQuote":"3–5 years","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"3년 이상","originalSpelling":"3년 이상","evidenceQuote":"3년 이상","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"3~5년","originalSpelling":"3~5년","evidenceQuote":"3~5년","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"professional experience","originalSpelling":"professional experience","evidenceQuote":"professional experience","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"software development experience","originalSpelling":"software development experience","evidenceQuote":"software development experience","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"실무 경험","originalSpelling":"실무 경험","evidenceQuote":"실무 경험","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"English proficiency","originalSpelling":"English proficiency","evidenceQuote":"English proficiency","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"business-level English","originalSpelling":"business-level English","evidenceQuote":"business-level English","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"비즈니스 영어","originalSpelling":"비즈니스 영어","evidenceQuote":"비즈니스 영어","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"system design","originalSpelling":"system design","evidenceQuote":"system design, contrastive learning","requirementContext":true},
                    {"itemType":"COMPETENCY","requirementType":"PREFERRED","skillName":"contrastive learning","originalSpelling":"contrastive learning","evidenceQuote":"system design, contrastive learning","requirementContext":true}
                  ]
                }
                """);

        ExtractionRunResult result = extractionOrchestrator.extractPendingPostings(Map.of(posting.getId(), body));
        assertThat(result.extractedCount()).isEqualTo(1);

        List<JobRequirement> reqs = jobRequirementRepository.findAllByPostingId(posting.getId());
        assertThat(reqs).extracting(this::canonicalNameOf)
                .containsExactlyInAnyOrder("시스템 설계", "contrastive learning");
    }

    @Test
    void dropsRedundantUnspecifiedWhenExplicitTypeExistsButKeepsRequiredPreferredAndStandaloneUnspecified() {
        Instant now = Instant.parse("2026-12-16T03:00:00Z");
        atsCompanySourceRepository.save(
                new AtsCompanySource(AtsType.GREENHOUSE, "dup-gh", "Dup Corp", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now)
        );
        JobPosting posting = createPosting(
                AtsType.GREENHOUSE, "dup-gh", "dp-1", "Dup Corp",
                "Platform Engineer", JobDomain.IT, "dup-key-1", now
        );

        String body = "자격 요건: Terraform, Docker, Kubernetes. 우대 사항: Docker. 기타: Terraform.";
        MockChatModelConfig.RESPONSES.add("""
                {
                  "jobDomain": "IT",
                  "roleCategoryCode": "DEVOPS_INFRA",
                  "seniorityLevel": "EXPERIENCED",
                  "requirements": [
                    {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"Terraform","originalSpelling":"Terraform","evidenceQuote":"자격 요건: Terraform, Docker, Kubernetes","requirementContext":true},
                    {"itemType":"TECH_STACK","requirementType":"UNSPECIFIED","skillName":"Terraform","originalSpelling":"Terraform","evidenceQuote":"기타: Terraform","requirementContext":true},
                    {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"Docker","originalSpelling":"Docker","evidenceQuote":"자격 요건: Terraform, Docker, Kubernetes","requirementContext":true},
                    {"itemType":"TECH_STACK","requirementType":"PREFERRED","skillName":"Docker","originalSpelling":"Docker","evidenceQuote":"우대 사항: Docker","requirementContext":true},
                    {"itemType":"TECH_STACK","requirementType":"UNSPECIFIED","skillName":"Kubernetes","originalSpelling":"Kubernetes","evidenceQuote":"자격 요건: Terraform, Docker, Kubernetes","requirementContext":true}
                  ]
                }
                """);

        ExtractionRunResult result = extractionOrchestrator.extractPendingPostings(Map.of(posting.getId(), body));
        assertThat(result.extractedCount()).isEqualTo(1);

        List<JobRequirement> reqs = jobRequirementRepository.findAllByPostingId(posting.getId());
        assertThat(reqs).hasSize(4);
        assertThat(reqs).extracting(r -> canonicalNameOf(r) + ":" + r.getRequirementType())
                .containsExactlyInAnyOrder(
                        "Terraform:REQUIRED",
                        "Docker:REQUIRED",
                        "Docker:PREFERRED",
                        "Kubernetes:UNSPECIFIED"
                );
    }

    @Test
    void rejectsPreexistingBadCompetencyAliasesAndDecomposesPreexistingSlashAliases() {
        Instant now = Instant.parse("2026-12-16T03:00:00Z");
        atsCompanySourceRepository.save(
                new AtsCompanySource(AtsType.GREENHOUSE, "dyn-gh", "Dynamic Corp", CompanyType.PRIVATE_PUBLIC_ATS, false, true, now)
        );
        JobPosting posting = createPosting(
                AtsType.GREENHOUSE, "dyn-gh", "dy-1", "Dynamic Corp",
                "Backend Engineer", JobDomain.IT, "dyn-key-1", now
        );

        Skill badExp = skillRepository.save(new Skill("3+ years of relevant experience", SkillItemType.COMPETENCY));
        Skill badYears = skillRepository.save(new Skill("5+ years", SkillItemType.COMPETENCY));
        Skill badJavaKotlin = skillRepository.save(new Skill("Java/Kotlin", SkillItemType.TECH_STACK));
        Skill badBeamSpark = skillRepository.save(new Skill("Beam/Spark", SkillItemType.TECH_STACK));
        skillAliasRepository.saveAll(List.of(
                new SkillAlias("3+ years of relevant experience", badExp),
                new SkillAlias("5+ years", badYears),
                new SkillAlias("java/kotlin", badJavaKotlin),
                new SkillAlias("beam/spark", badBeamSpark)
        ));

        try {
            String body = "자격 요건: 3+ years of relevant experience, 5+ years, Java/Kotlin 1.9, Beam/Spark, CI/CD, system design.";
            MockChatModelConfig.RESPONSES.add("""
                    {
                      "jobDomain": "IT",
                      "roleCategoryCode": "BACKEND",
                      "seniorityLevel": "EXPERIENCED",
                      "requirements": [
                        {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"3+ years of relevant experience","originalSpelling":"3+ years of relevant experience","evidenceQuote":"3+ years of relevant experience","requirementContext":true},
                        {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"5+ years","originalSpelling":"5+ years","evidenceQuote":"5+ years","requirementContext":true},
                        {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"Java/Kotlin","originalSpelling":"Java/Kotlin 1.9","evidenceQuote":"Java/Kotlin 1.9, Beam/Spark","requirementContext":true},
                        {"itemType":"TECH_STACK","requirementType":"PREFERRED","skillName":"Beam/Spark","originalSpelling":"Beam/Spark","evidenceQuote":"Java/Kotlin 1.9, Beam/Spark","requirementContext":true},
                        {"itemType":"TECH_STACK","requirementType":"REQUIRED","skillName":"CI/CD","originalSpelling":"CI/CD","evidenceQuote":"CI/CD, system design","requirementContext":true},
                        {"itemType":"COMPETENCY","requirementType":"REQUIRED","skillName":"system design","originalSpelling":"system design","evidenceQuote":"CI/CD, system design","requirementContext":true}
                      ]
                    }
                    """);

            ExtractionRunResult result = extractionOrchestrator.extractPendingPostings(Map.of(posting.getId(), body));
            assertThat(result.extractedCount()).isEqualTo(1);

            List<JobRequirement> reqs = jobRequirementRepository.findAllByPostingId(posting.getId());
            assertThat(reqs).extracting(this::canonicalNameOf)
                    .containsExactlyInAnyOrder("Java", "Kotlin", "Apache Beam", "Spark", "CI/CD", "시스템 설계");
        } finally {
            jobRequirementRepository.deleteAll();
            skillAliasRepository.deleteAllById(List.of(
                    "3+ years of relevant experience",
                    "5+ years",
                    "java/kotlin",
                    "beam/spark"
            ));
            skillRepository.deleteAllById(List.of(
                    badExp.getId(),
                    badYears.getId(),
                    badJavaKotlin.getId(),
                    badBeamSpark.getId()
            ));
        }
    }

    private String canonicalNameOf(JobRequirement requirement) {
        return skillRepository.findById(requirement.getSkill().getId())
                .orElseThrow()
                .getCanonicalName();
    }

    private JobPosting createPosting(
            AtsType atsType,
            String boardToken,
            String externalId,
            String companyName,
            String title,
            JobDomain domain,
            String key,
            Instant now
    ) {
        JobPosting posting = new JobPosting(
                key, "fp-" + externalId, domain, companyName, title, "Engineering",
                SeniorityLevel.UNSPECIFIED, CompanyType.PRIVATE_PUBLIC_ATS, "Seoul",
                "hash-" + externalId, now, now
        );
        posting = jobPostingRepository.save(posting);
        jobPostingSourceRepository.save(new JobPostingSource(
                posting, atsType, boardToken, externalId, "https://example.com/" + externalId, now
        ));
        return posting;
    }
}
