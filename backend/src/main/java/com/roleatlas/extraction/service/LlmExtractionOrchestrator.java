package com.roleatlas.extraction.service;

import com.roleatlas.common.ExtractionStatus;
import com.roleatlas.common.PostingStatus;
import com.roleatlas.extraction.config.ActiveLlmDescriptor;
import com.roleatlas.extraction.config.LlmProperties;
import com.roleatlas.posting.domain.JobPosting;
import com.roleatlas.posting.repository.JobPostingRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

@Service
public class LlmExtractionOrchestrator {

    private static final Logger log = LoggerFactory.getLogger(LlmExtractionOrchestrator.class);

    private final ActiveLlmDescriptor activeLlmDescriptor;
    private final LlmProperties llmProperties;
    private final JobPostingRepository jobPostingRepository;
    private final LlmExtractionService llmExtractionService;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    public LlmExtractionOrchestrator(
            ActiveLlmDescriptor activeLlmDescriptor,
            LlmProperties llmProperties,
            JobPostingRepository jobPostingRepository,
            LlmExtractionService llmExtractionService,
            TransactionTemplate transactionTemplate,
            Clock clock
    ) {
        this.activeLlmDescriptor = activeLlmDescriptor;
        this.llmProperties = llmProperties;
        this.jobPostingRepository = jobPostingRepository;
        this.llmExtractionService = llmExtractionService;
        this.transactionTemplate = transactionTemplate;
        this.clock = clock;
    }

    public ExtractionRunResult extractPendingPostings(Map<Long, String> inMemoryMaskedBodiesByPostingId) {
        return extractPendingPostings(inMemoryMaskedBodiesByPostingId, new AtomicInteger());
    }

    public ExtractionRunResult extractPendingPostings(
            Map<Long, String> inMemoryMaskedBodiesByPostingId,
            AtomicInteger extractedCounter
    ) {
        if (!activeLlmDescriptor.enabled()) {
            log.info("LLM extraction skipped: no active LLM provider configured.");
            return ExtractionRunResult.skipped();
        }

        List<JobPosting> pendingPostings = jobPostingRepository.findPendingPrioritized(ExtractionStatus.PENDING);
        int attemptedCount = 0;
        int schemaFailedCount = 0;
        int missingBodySkippedCount = 0;
        boolean madeAnyLlmCall = false;

        for (JobPosting posting : pendingPostings) {
            String maskedBody = inMemoryMaskedBodiesByPostingId.get(posting.getId());
            if (maskedBody == null || maskedBody.isBlank()) {
                missingBodySkippedCount++;
                if (posting.getStatus() == PostingStatus.CLOSED) {
                    markFatalFailed(posting.getId());
                }
                continue;
            }

            if (madeAnyLlmCall && llmProperties.requestDelayMs() > 0) {
                sleepQuietly(llmProperties.requestDelayMs());
            }

            attemptedCount++;
            madeAnyLlmCall = true;
            try {
                LlmExtractionService.ExtractionOutcome outcome =
                        llmExtractionService.extractAndPersist(posting, maskedBody);
                if (outcome == LlmExtractionService.ExtractionOutcome.EXTRACTED) {
                    extractedCounter.incrementAndGet();
                } else {
                    schemaFailedCount++;
                }
            } catch (RateLimitPausedException pausedEx) {
                log.warn("Stopping extraction loop immediately due to rate limit (extracted={}, remaining stay PENDING): {}",
                        extractedCounter.get(), pausedEx.getReason());
                return new ExtractionRunResult(
                        attemptedCount,
                        extractedCounter.get(),
                        schemaFailedCount,
                        missingBodySkippedCount,
                        true,
                        sanitize(pausedEx.getReason())
                );
            }
        }

        return new ExtractionRunResult(
                attemptedCount,
                extractedCounter.get(),
                schemaFailedCount,
                missingBodySkippedCount,
                false,
                null
        );
    }

    private void markFatalFailed(Long postingId) {
        Instant now = clock.instant();
        transactionTemplate.executeWithoutResult(status ->
                jobPostingRepository.findById(postingId).ifPresent(p -> {
                    p.markFatalFailed(now);
                    jobPostingRepository.save(p);
                })
        );
    }

    private void sleepQuietly(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RateLimitPausedException("Interrupted during LLM request pacing", e);
        }
    }

    private String sanitize(String reason) {
        if (reason == null || reason.isBlank()) {
            return "RATE_LIMIT";
        }
        String collapsed = reason.replaceAll("\\s+", " ").trim();
        return collapsed.length() <= 500 ? collapsed : collapsed.substring(0, 500);
    }
}
