package com.roleatlas.collector.service;

import com.roleatlas.collector.client.AtsClient;
import com.roleatlas.collector.client.FetchedAtsJob;
import com.roleatlas.collector.config.CollectorProperties;
import com.roleatlas.common.AtsType;
import com.roleatlas.common.ExtractionStatus;
import com.roleatlas.common.JobDomain;
import com.roleatlas.common.PostingStatus;
import com.roleatlas.common.SeniorityLevel;
import com.roleatlas.common.TextHashUtils;
import com.roleatlas.dedup.service.CollectedJobCandidate;
import com.roleatlas.dedup.service.DedupOutcome;
import com.roleatlas.dedup.service.DeduplicationService;
import com.roleatlas.dedup.service.ResponsibilitiesFingerprintService;
import com.roleatlas.posting.domain.AtsCompanySource;
import com.roleatlas.posting.domain.JobPosting;
import com.roleatlas.posting.domain.JobPostingSource;
import com.roleatlas.posting.repository.AtsCompanySourceRepository;
import com.roleatlas.posting.repository.JobPostingRepository;
import com.roleatlas.posting.repository.JobPostingSourceRepository;
import com.roleatlas.posting.repository.JobRequirementRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Instant;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class AtsCollectorService {

    private static final Logger log = LoggerFactory.getLogger(AtsCollectorService.class);

    private final AtsCompanySourceRepository sourceRepository;
    private final JobPostingRepository postingRepository;
    private final JobPostingSourceRepository postingSourceRepository;
    private final JobRequirementRepository jobRequirementRepository;
    private final Map<AtsType, AtsClient> clientsByType;
    private final HtmlTextCleaner htmlTextCleaner;
    private final PiiMaskingService piiMaskingService;
    private final JobMetadataClassifier metadataClassifier;
    private final ResponsibilitiesFingerprintService fingerprintService;
    private final DeduplicationService deduplicationService;
    private final CollectorProperties collectorProperties;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    public AtsCollectorService(
            AtsCompanySourceRepository sourceRepository,
            JobPostingRepository postingRepository,
            JobPostingSourceRepository postingSourceRepository,
            JobRequirementRepository jobRequirementRepository,
            List<AtsClient> clients,
            HtmlTextCleaner htmlTextCleaner,
            PiiMaskingService piiMaskingService,
            JobMetadataClassifier metadataClassifier,
            ResponsibilitiesFingerprintService fingerprintService,
            DeduplicationService deduplicationService,
            CollectorProperties collectorProperties,
            TransactionTemplate transactionTemplate,
            Clock clock
    ) {
        this.sourceRepository = sourceRepository;
        this.postingRepository = postingRepository;
        this.postingSourceRepository = postingSourceRepository;
        this.jobRequirementRepository = jobRequirementRepository;
        this.clientsByType = new EnumMap<>(AtsType.class);
        for (AtsClient client : clients) {
            this.clientsByType.put(client.supportedType(), client);
        }
        this.htmlTextCleaner = htmlTextCleaner;
        this.piiMaskingService = piiMaskingService;
        this.metadataClassifier = metadataClassifier;
        this.fingerprintService = fingerprintService;
        this.deduplicationService = deduplicationService;
        this.collectorProperties = collectorProperties;
        this.transactionTemplate = transactionTemplate;
        this.clock = clock;
    }

    public CollectionRunResult collectAllEnabledBoards() {
        List<AtsCompanySource> enabledSources = sourceRepository.findAllByEnabledTrueOrderByIdAsc();
        int totalBoardsProcessed = 0;
        int failedBoards = 0;
        int totalRawFetched = 0;
        int koreaStored = 0;
        int createdCount = 0;
        int mergedCount = 0;
        int updatedCount = 0;
        int closedCount = 0;
        Map<Long, String> inMemoryBodies = new HashMap<>();

        for (int i = 0; i < enabledSources.size(); i++) {
            AtsCompanySource source = enabledSources.get(i);
            AtsClient client = clientsByType.get(source.getAtsType());
            if (client == null) {
                log.warn("No AtsClient registered for type {}; skipping board {}",
                        source.getAtsType(), source.getBoardToken());
                failedBoards++;
                continue;
            }

            List<FetchedAtsJob> fetchedJobs;
            try {
                fetchedJobs = client.fetchJobs(source.getBoardToken());
            } catch (Exception ex) {
                // Board-level isolation: never close existing jobs when a board fetch fails.
                log.warn("Failed to fetch ATS board {}:{} ({}): {}",
                        source.getAtsType(), source.getBoardToken(), source.getCompanyName(), ex.getMessage());
                failedBoards++;
                continue;
            }

            totalBoardsProcessed++;
            totalRawFetched += fetchedJobs.size();
            Instant boardNow = clock.instant();
            Set<String> seenExternalIds = new HashSet<>();
            boolean boardHadJobErrors = false;

            for (FetchedAtsJob rawJob : fetchedJobs) {
                if (rawJob.externalJobId() == null || rawJob.externalJobId().isBlank()) {
                    continue;
                }
                String externalJobId = rawJob.externalJobId().trim();

                try {
                    if (metadataClassifier.isTalentPoolPosting(rawJob.title())) {
                        closedCount += deactivateStoredTalentPoolSource(source, externalJobId, boardNow);
                        continue;
                    }
                    // Track every live external job ID present in the feed before filtering
                    // so a still-live listing that fails body/location filters is not falsely closed.
                    seenExternalIds.add(externalJobId);
                    String cleanedBody = htmlTextCleaner.clean(rawJob.rawBody(), rawJob.htmlBody());
                    if (!metadataClassifier.hasUsableTextBody(cleanedBody)) {
                        continue;
                    }
                    if (!metadataClassifier.isKoreaPosting(rawJob, cleanedBody)) {
                        continue;
                    }
                    if (rawJob.sourceUrl().isBlank()) {
                        log.warn("Skipping job {}:{} with blank source URL on board {}",
                                source.getAtsType(), externalJobId, source.getBoardToken());
                        continue;
                    }

                    String maskedBody = piiMaskingService.mask(cleanedBody);
                    JobDomain domain = metadataClassifier.classifyJobDomain(rawJob.title(), rawJob.department());
                    SeniorityLevel seniority = metadataClassifier.classifySeniority(rawJob.title(), maskedBody);
                    String responsibilitiesFp = fingerprintService.buildFingerprint(maskedBody);
                    String contentHash = TextHashUtils.sha256Hex(rawJob.title() + "\n" + maskedBody);
                    String locationJoined = String.join(", ", rawJob.locations());
                    if (locationJoined.length() > 500) {
                        locationJoined = locationJoined.substring(0, 500);
                    }

                    CollectedJobCandidate candidate = new CollectedJobCandidate(
                            source.getAtsType(),
                            source.getBoardToken(),
                            externalJobId,
                            truncate(rawJob.sourceUrl(), 1000),
                            source.getCompanyName(),
                            source.getCompanyType(),
                            truncate(rawJob.title(), 500),
                            truncate(rawJob.department(), 300),
                            locationJoined.isBlank() ? null : locationJoined,
                            domain,
                            seniority,
                            responsibilitiesFp,
                            contentHash,
                            rawJob.publishedAt()
                    );

                    DedupOutcome outcome = deduplicationService.upsertCollectedJob(candidate, boardNow);
                    koreaStored++;

                    switch (outcome.action()) {
                        case CREATED -> createdCount++;
                        case MERGED_DUPLICATE -> mergedCount++;
                        case UPDATED_EXISTING_SOURCE -> updatedCount++;
                    }

                    // Keep masked body strictly in memory for downstream Phase 2 extraction; never persisted to DB.
                    // Include unchanged PENDING postings so next-day / rate-limit resume has the freshly fetched body.
                    if (outcome.needsExtraction()) {
                        inMemoryBodies.put(outcome.posting().getId(), maskedBody);
                    } else if (outcome.posting().getExtractionStatus() == ExtractionStatus.PENDING) {
                        inMemoryBodies.putIfAbsent(outcome.posting().getId(), maskedBody);
                    }
                } catch (Exception ex) {
                    boardHadJobErrors = true;
                    log.warn("Failed processing job {}:{} on board {}: {}",
                            source.getAtsType(), externalJobId, source.getBoardToken(), ex.getMessage());
                }
            }

            if (boardHadJobErrors) {
                log.warn("Skipping closure reconciliation for board {}:{} due to per-job processing errors.",
                        source.getAtsType(), source.getBoardToken());
            } else {
                int boardClosed = reconcileClosedJobsAndMarkFetched(source, seenExternalIds, boardNow);
                closedCount += boardClosed;
            }

            if (i < enabledSources.size() - 1 && collectorProperties.requestDelayMs() > 0) {
                sleepQuietly(collectorProperties.requestDelayMs());
            }
        }

        return new CollectionRunResult(
                totalBoardsProcessed,
                failedBoards,
                totalRawFetched,
                koreaStored,
                createdCount,
                mergedCount,
                updatedCount,
                closedCount,
                Map.copyOf(inMemoryBodies)
        );
    }

    private int deactivateStoredTalentPoolSource(
            AtsCompanySource source,
            String externalJobId,
            Instant now
    ) {
        Integer result = transactionTemplate.execute(status -> {
            JobPostingSource existingSource = postingSourceRepository
                    .findByAtsTypeAndBoardTokenAndExternalJobId(
                            source.getAtsType(),
                            source.getBoardToken(),
                            externalJobId
                    )
                    .orElse(null);
            if (existingSource == null) {
                return 0;
            }
            if (existingSource.isActive()) {
                existingSource.markInactive();
                postingSourceRepository.save(existingSource);
                postingSourceRepository.flush();
            }

            Long postingId = existingSource.getPosting().getId();
            if (postingSourceRepository.countByPostingIdAndActiveTrue(postingId) != 0) {
                return 0;
            }

            JobPosting posting = postingRepository.findById(postingId).orElse(null);
            if (posting == null) {
                return 0;
            }

            boolean wasOpen = posting.getStatus() == PostingStatus.OPEN;
            if (metadataClassifier.isTalentPoolPosting(posting.getOriginalTitle())) {
                posting.markClosedAndExcluded(now);
                jobRequirementRepository.deleteAllByPostingId(postingId);
            } else {
                posting.markClosed(now);
            }
            postingRepository.save(posting);
            return wasOpen ? 1 : 0;
        });
        return result != null ? result : 0;
    }

    private int reconcileClosedJobsAndMarkFetched(
            AtsCompanySource source,
            Set<String> seenExternalIds,
            Instant now
    ) {
        Integer result = transactionTemplate.execute(status -> {
            int closedInBoard = 0;
            List<JobPostingSource> activeSources = postingSourceRepository
                    .findAllByAtsTypeAndBoardTokenAndActiveTrue(source.getAtsType(), source.getBoardToken());

            Set<Long> affectedPostingIds = new HashSet<>();
            for (JobPostingSource existingSource : activeSources) {
                if (!seenExternalIds.contains(existingSource.getExternalJobId())) {
                    existingSource.markInactive();
                    postingSourceRepository.save(existingSource);
                    affectedPostingIds.add(existingSource.getPosting().getId());
                }
            }
            postingSourceRepository.flush();

            for (Long postingId : affectedPostingIds) {
                long remainingActive = postingSourceRepository.countByPostingIdAndActiveTrue(postingId);
                if (remainingActive == 0) {
                    JobPosting posting = postingRepository.findById(postingId).orElse(null);
                    if (posting != null) {
                        posting.markClosed(now);
                        postingRepository.save(posting);
                        closedInBoard++;
                    }
                }
            }

            AtsCompanySource managedSource = sourceRepository.findById(source.getId()).orElse(source);
            managedSource.markFetched(now);
            sourceRepository.save(managedSource);

            return closedInBoard;
        });
        return result != null ? result : 0;
    }

    private void sleepQuietly(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private static String truncate(String value, int maxLength) {
        if (value == null) {
            return "";
        }
        return value.length() <= maxLength ? value : value.substring(0, maxLength);
    }
}
