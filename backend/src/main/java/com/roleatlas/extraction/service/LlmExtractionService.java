package com.roleatlas.extraction.service;

import com.anthropic.errors.AnthropicServiceException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.google.genai.errors.ApiException;
import com.openai.errors.OpenAIServiceException;
import com.roleatlas.collector.service.PiiMaskingService;
import com.roleatlas.common.JobDomain;
import com.roleatlas.common.RoleCategoryCode;
import com.roleatlas.common.SeniorityLevel;
import com.roleatlas.extraction.config.LlmClientConfig;
import com.roleatlas.extraction.config.LlmProperties;
import com.roleatlas.extraction.dto.ExtractedJobDto;
import com.roleatlas.extraction.dto.ExtractedRequirementItem;
import com.roleatlas.posting.domain.AtsCompanySource;
import com.roleatlas.posting.domain.JobPosting;
import com.roleatlas.posting.domain.JobPostingSource;
import com.roleatlas.posting.domain.JobRequirement;
import com.roleatlas.posting.repository.AtsCompanySourceRepository;
import com.roleatlas.posting.repository.JobPostingRepository;
import com.roleatlas.posting.repository.JobPostingSourceRepository;
import com.roleatlas.posting.repository.JobRequirementRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.retry.NonTransientAiException;
import org.springframework.ai.retry.TransientAiException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.RestClientException;
import tools.jackson.core.JacksonException;

import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

@Service
public class LlmExtractionService {

    private static final Logger log = LoggerFactory.getLogger(LlmExtractionService.class);

    private final LlmClientConfig.ObjectProviderHolder chatClientHolder;
    private final LlmProperties llmProperties;
    private final PiiMaskingService piiMaskingService;
    private final ExtractionPromptBuilder promptBuilder;
    private final GroundingVerifier groundingVerifier;
    private final RateLimitClassifier rateLimitClassifier;
    private final NormalizationService normalizationService;
    private final JobPostingRepository jobPostingRepository;
    private final JobPostingSourceRepository jobPostingSourceRepository;
    private final AtsCompanySourceRepository atsCompanySourceRepository;
    private final JobRequirementRepository jobRequirementRepository;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    public LlmExtractionService(
            LlmClientConfig.ObjectProviderHolder chatClientHolder,
            LlmProperties llmProperties,
            PiiMaskingService piiMaskingService,
            ExtractionPromptBuilder promptBuilder,
            GroundingVerifier groundingVerifier,
            RateLimitClassifier rateLimitClassifier,
            NormalizationService normalizationService,
            JobPostingRepository jobPostingRepository,
            JobPostingSourceRepository jobPostingSourceRepository,
            AtsCompanySourceRepository atsCompanySourceRepository,
            JobRequirementRepository jobRequirementRepository,
            TransactionTemplate transactionTemplate,
            Clock clock
    ) {
        this.chatClientHolder = chatClientHolder;
        this.llmProperties = llmProperties;
        this.piiMaskingService = piiMaskingService;
        this.promptBuilder = promptBuilder;
        this.groundingVerifier = groundingVerifier;
        this.rateLimitClassifier = rateLimitClassifier;
        this.normalizationService = normalizationService;
        this.jobPostingRepository = jobPostingRepository;
        this.jobPostingSourceRepository = jobPostingSourceRepository;
        this.atsCompanySourceRepository = atsCompanySourceRepository;
        this.jobRequirementRepository = jobRequirementRepository;
        this.transactionTemplate = transactionTemplate;
        this.clock = clock;
    }

    public ExtractionOutcome extractAndPersist(JobPosting posting, String maskedBody) {
        ChatClient chatClient = chatClientHolder.chatClient();
        if (chatClient == null) {
            throw new IllegalStateException("No active ChatClient configured for LLM extraction.");
        }

        String systemPrompt = promptBuilder.systemPrompt();
        // Mask title and department as well so no PII leaves the boundary via metadata fields.
        String maskedTitle = piiMaskingService.mask(posting.getOriginalTitle());
        String maskedDepartment = piiMaskingService.mask(posting.getDepartment());
        String userPrompt = promptBuilder.userPrompt(maskedTitle, maskedDepartment, maskedBody);

        ExtractedJobDto dto = invokeWithControlledRetries(chatClient, posting.getId(), systemPrompt, userPrompt);
        if (dto == null) {
            markSchemaFailed(posting.getId());
            return ExtractionOutcome.SCHEMA_FAILED;
        }

        List<ExtractedRequirementItem> verifiedItems = groundingVerifier.verifyAll(dto.requirements(), maskedBody);
        boolean quoteStorageAllowed = isQuoteStorageAllowed(posting.getId());

        Instant now = clock.instant();
        transactionTemplate.executeWithoutResult(status -> {
            JobPosting managed = jobPostingRepository.findById(posting.getId())
                    .orElseThrow(() -> new IllegalStateException("Posting disappeared during extraction: " + posting.getId()));

            List<NormalizationService.NormalizedRequirement> normalized =
                    normalizationService.normalizeRequirements(verifiedItems, maskedBody);

            // Replace existing requirements atomically on extraction / re-extraction.
            jobRequirementRepository.deleteAllByPostingId(managed.getId());
            jobRequirementRepository.flush();

            for (NormalizationService.NormalizedRequirement req : normalized) {
                // ADR 0001 safety baseline: NEVER store evidence_snippet when quote_storage_allowed is FALSE.
                String snippet = quoteStorageAllowed ? truncateSnippet(req.evidenceQuote()) : null;
                jobRequirementRepository.save(new JobRequirement(
                        managed,
                        req.skill(),
                        req.itemType(),
                        req.requirementType(),
                        req.originalSpelling(),
                        snippet
                ));
            }

            JobDomain refinedDomain = normalizationService.parseJobDomain(dto.jobDomain(), managed.getJobDomain());
            RoleCategoryCode roleCategory = normalizationService.parseRoleCategoryCode(dto.roleCategoryCode(), refinedDomain);
            SeniorityLevel refinedSeniority = normalizationService.parseSeniorityLevel(dto.seniorityLevel());

            managed.markExtracted(refinedDomain, roleCategory, refinedSeniority, now);
            jobPostingRepository.save(managed);
        });

        return ExtractionOutcome.EXTRACTED;
    }

    private ExtractedJobDto invokeWithControlledRetries(
            ChatClient chatClient,
            Long postingId,
            String systemPrompt,
            String userPrompt
    ) {
        int rpmRetries = 0;
        int transientRetries = 0;
        int schemaRetries = 0;

        while (true) {
            try {
                // Do NOT call .validateSchema() — it triggers hidden internal LLM retries.
                ExtractedJobDto dto = chatClient.prompt()
                        .system(systemPrompt)
                        .user(userPrompt)
                        .call()
                        .entity(ExtractedJobDto.class, spec -> spec.useProviderStructuredOutput());
                if (dto == null) {
                    throw new EmptyStructuredOutputException(
                            "LLM returned null structured output for posting " + postingId
                    );
                }
                return dto;
            } catch (RuntimeException ex) {
                RateLimitClassifier.Classification rateLimit = rateLimitClassifier.classify(ex);
                if (rateLimit.kind() == RateLimitClassifier.Kind.RPD_EXHAUSTED) {
                    log.warn("RPD 429 detected on posting {} — pausing batch immediately without retry: {}",
                            postingId, rateLimit.reason());
                    throw new RateLimitPausedException("RPD_EXHAUSTED: " + rateLimit.reason(), ex);
                }
                if (rateLimit.kind() == RateLimitClassifier.Kind.RPM_RETRYABLE) {
                    if (rpmRetries >= llmProperties.rpmMaxRetries()) {
                        log.warn("RPM 429 persisted after {} retries on posting {} — pausing batch: {}",
                                rpmRetries, postingId, rateLimit.reason());
                        throw new RateLimitPausedException("RPM_429_EXHAUSTED: " + rateLimit.reason(), ex);
                    }
                    long waitMs = rateLimit.retryAfter()
                            .map(d -> d.toMillis())
                            .orElse(llmProperties.backoffMillisForAttempt(rpmRetries));
                    log.info("RPM 429 on posting {} (retry {}/{}), backing off {} ms",
                            postingId, rpmRetries + 1, llmProperties.rpmMaxRetries(), waitMs);
                    sleepQuietly(waitMs);
                    rpmRetries++;
                    continue;
                }

                if (isTransientServerFailure(ex)) {
                    if (transientRetries < llmProperties.rpmMaxRetries()) {
                        long waitMs = llmProperties.backoffMillisForAttempt(transientRetries);
                        log.warn("Transient provider 5xx/503 on posting {} (retry {}/{}), backing off {} ms: {}",
                                postingId, transientRetries + 1, llmProperties.rpmMaxRetries(), waitMs, ex.getMessage());
                        sleepQuietly(waitMs);
                        transientRetries++;
                        continue;
                    }
                    log.error("Transient provider 5xx/503 persisted after {} retries on posting {} — keeping posting PENDING: {}",
                            transientRetries, postingId, ex.getMessage());
                    throw new LlmProviderException(
                            "Provider error on posting " + postingId + ": " + ex.getMessage(),
                            ex
                    );
                }

                if (isSchemaOrParsingFailure(ex)) {
                    if (schemaRetries < llmProperties.schemaMaxRetries()) {
                        log.warn("Schema/parsing failure on posting {} (retry {}/{}): {}",
                                postingId, schemaRetries + 1, llmProperties.schemaMaxRetries(), ex.getMessage());
                        // Pace schema retries like any separate LLM request to stay within RPM limits.
                        sleepQuietly(llmProperties.requestDelayMs());
                        schemaRetries++;
                        continue;
                    }
                    log.warn("Marking posting {} as FAILED_SCHEMA after {} retries: {}",
                            postingId, schemaRetries, ex.getMessage());
                    return null;
                }

                // Non-429 provider/auth/5xx/network failure: leave posting PENDING for future recovery.
                log.error("Provider/transport failure on posting {} — keeping posting PENDING: {}",
                        postingId, ex.getMessage());
                throw new LlmProviderException(
                        "Provider error on posting " + postingId + ": " + ex.getMessage(),
                        ex
                );
            }
        }
    }

    boolean isTransientServerFailure(Throwable throwable) {
        if (throwable == null) {
            return false;
        }
        Set<Throwable> visited = Collections.newSetFromMap(new IdentityHashMap<>());
        Throwable current = throwable;
        while (current != null && visited.add(current)) {
            if (current instanceof ApiException apiEx) {
                int code = apiEx.code();
                if (code == 500 || code == 502 || code == 503 || code == 504) {
                    return true;
                }
                String status = apiEx.status();
                if (status != null) {
                    String upper = status.toUpperCase(Locale.ROOT);
                    if (upper.equals("UNAVAILABLE") || upper.equals("INTERNAL") || upper.equals("DEADLINE_EXCEEDED")) {
                        return true;
                    }
                }
                return false;
            }
            if (current instanceof OpenAIServiceException openAiEx) {
                int code = openAiEx.statusCode();
                return code == 500 || code == 502 || code == 503 || code == 504;
            }
            if (current instanceof AnthropicServiceException anthropicEx) {
                int code = anthropicEx.statusCode();
                return code == 500 || code == 502 || code == 503 || code == 504 || code == 529;
            }
            if (current instanceof HttpStatusCodeException httpEx) {
                int code = httpEx.getStatusCode().value();
                return code == 500 || code == 502 || code == 503 || code == 504;
            }
            if (current instanceof TransientAiException) {
                return true;
            }
            current = current.getCause();
        }
        return false;
    }

    boolean isSchemaOrParsingFailure(Throwable throwable) {
        if (throwable == null) {
            return false;
        }
        Set<Throwable> visited = Collections.newSetFromMap(new IdentityHashMap<>());
        boolean sawSchemaException = false;
        Throwable current = throwable;
        while (current != null && visited.add(current)) {
            if (current instanceof ApiException
                    || current instanceof OpenAIServiceException
                    || current instanceof AnthropicServiceException
                    || current instanceof RestClientException
                    || current instanceof NonTransientAiException
                    || current instanceof TransientAiException
                    || current instanceof IOException) {
                return false;
            }
            if (current instanceof EmptyStructuredOutputException
                    || current instanceof JacksonException
                    || current instanceof JsonProcessingException) {
                sawSchemaException = true;
            }
            current = current.getCause();
        }
        return sawSchemaException;
    }

    private void markSchemaFailed(Long postingId) {
        Instant now = clock.instant();
        transactionTemplate.executeWithoutResult(status ->
                jobPostingRepository.findById(postingId).ifPresent(p -> {
                    p.markSchemaFailed(now);
                    jobPostingRepository.save(p);
                })
        );
    }

    boolean isQuoteStorageAllowed(Long postingId) {
        List<JobPostingSource> sources = jobPostingSourceRepository.findAllByPostingId(postingId);
        if (sources.isEmpty()) {
            return false;
        }
        for (JobPostingSource source : sources) {
            Optional<AtsCompanySource> companySource = atsCompanySourceRepository
                    .findByAtsTypeAndBoardToken(source.getAtsType(), source.getBoardToken());
            if (companySource.isEmpty() || !companySource.get().isQuoteStorageAllowed()) {
                return false;
            }
        }
        return true;
    }

    private String truncateSnippet(String quote) {
        if (quote == null || quote.isBlank()) {
            return null;
        }
        String trimmed = quote.trim();
        int max = llmProperties.maxEvidenceSnippetLength();
        return trimmed.length() <= max ? trimmed : trimmed.substring(0, max);
    }

    private void sleepQuietly(long millis) {
        if (millis <= 0) {
            return;
        }
        try {
            Thread.sleep(millis);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RateLimitPausedException("Interrupted during LLM backoff/pacing", e);
        }
    }

    public enum ExtractionOutcome {
        EXTRACTED,
        SCHEMA_FAILED
    }

    private static final class EmptyStructuredOutputException extends RuntimeException {
        private EmptyStructuredOutputException(String message) {
            super(message);
        }
    }
}
