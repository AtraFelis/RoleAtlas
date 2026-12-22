package com.roleatlas;

import com.roleatlas.common.AtsType;
import com.roleatlas.common.CompanyType;
import com.roleatlas.common.ExtractionStatus;
import com.roleatlas.common.JobDomain;
import com.roleatlas.common.RequirementType;
import com.roleatlas.common.SeniorityLevel;
import com.roleatlas.common.SkillItemType;
import com.roleatlas.extraction.service.ExtractionRunResult;
import com.roleatlas.extraction.service.LlmExtractionOrchestrator;
import com.roleatlas.posting.domain.AtsCompanySource;
import com.roleatlas.posting.domain.JobPosting;
import com.roleatlas.posting.domain.JobPostingSource;
import com.roleatlas.posting.domain.JobRequirement;
import com.roleatlas.posting.repository.AtsCompanySourceRepository;
import com.roleatlas.posting.repository.JobPostingRepository;
import com.roleatlas.posting.repository.JobPostingSourceRepository;
import com.roleatlas.posting.repository.JobRequirementRepository;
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

import static org.assertj.core.api.Assertions.assertThat;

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

        @Bean
        ChatModel testChatModel() {
            return (Prompt prompt) -> {
                CALL_COUNT.incrementAndGet();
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
