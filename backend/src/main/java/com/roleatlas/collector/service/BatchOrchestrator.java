package com.roleatlas.collector.service;

import com.roleatlas.aggregation.service.AggregationService;
import com.roleatlas.collector.config.BatchProperties;
import com.roleatlas.common.BatchTriggerType;
import com.roleatlas.extraction.config.ActiveLlmDescriptor;
import com.roleatlas.extraction.service.ExtractionRunResult;
import com.roleatlas.extraction.service.LlmExtractionOrchestrator;
import com.roleatlas.posting.domain.BatchRun;
import com.roleatlas.posting.repository.BatchRunRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

@Service
public class BatchOrchestrator {

    private static final Logger log = LoggerFactory.getLogger(BatchOrchestrator.class);

    private final DataSource dataSource;
    private final BatchProperties batchProperties;
    private final BatchRunRepository batchRunRepository;
    private final AtsCollectorService atsCollectorService;
    private final LlmExtractionOrchestrator llmExtractionOrchestrator;
    private final AggregationService aggregationService;
    private final ActiveLlmDescriptor activeLlmDescriptor;
    private final Clock clock;

    public BatchOrchestrator(
            DataSource dataSource,
            BatchProperties batchProperties,
            BatchRunRepository batchRunRepository,
            AtsCollectorService atsCollectorService,
            LlmExtractionOrchestrator llmExtractionOrchestrator,
            AggregationService aggregationService,
            ActiveLlmDescriptor activeLlmDescriptor,
            Clock clock
    ) {
        this.dataSource = dataSource;
        this.batchProperties = batchProperties;
        this.batchRunRepository = batchRunRepository;
        this.atsCollectorService = atsCollectorService;
        this.llmExtractionOrchestrator = llmExtractionOrchestrator;
        this.aggregationService = aggregationService;
        this.activeLlmDescriptor = activeLlmDescriptor;
        this.clock = clock;
    }

    @Scheduled(cron = "${roleatlas.batch.cron:0 0 3 * * *}", zone = "${roleatlas.batch.zone:Asia/Seoul}")
    public void runScheduledBatch() {
        runBatch(BatchTriggerType.SCHEDULED);
    }

    public Optional<BatchRun> runBatch(BatchTriggerType triggerType) {
        long lockKey = batchProperties.advisoryLockKey();
        try (Connection lockConnection = dataSource.getConnection()) {
            if (!tryAcquireAdvisoryLock(lockConnection, lockKey)) {
                log.info("Skipping batch run ({}): PostgreSQL advisory lock {} is already held.",
                        triggerType, lockKey);
                return Optional.empty();
            }

            try {
                BatchRun run = new BatchRun(triggerType, clock.instant());
                if (activeLlmDescriptor.enabled()) {
                    run.assignLlmInfo(activeLlmDescriptor.provider(), activeLlmDescriptor.modelName());
                }
                run = batchRunRepository.save(run);
                int fetchedCount = 0;
                AtomicInteger extractedCounter = new AtomicInteger(0);

                try {
                    CollectionRunResult collectionResult = atsCollectorService.collectAllEnabledBoards();
                    fetchedCount = collectionResult.koreaStored();

                    ExtractionRunResult extractionResult = llmExtractionOrchestrator
                            .extractPendingPostings(collectionResult.inMemoryMaskedBodiesByPostingId(), extractedCounter);
                    int extractedCount = extractionResult.extractedCount();

                    // Always recompute snapshots so partially extracted postings before a 429 pause are reflected safely.
                    aggregationService.recomputeSnapshots(clock.instant());

                    if (extractionResult.pausedByRateLimit()) {
                        run.markPausedRateLimit(
                                fetchedCount,
                                extractedCount,
                                extractionResult.pausedReason(),
                                clock.instant()
                        );
                        run = batchRunRepository.save(run);
                        log.warn(
                                "Batch run {} paused due to rate limit: fetched={}, extracted={}, schemaFailed={}, reason={}",
                                run.getId(),
                                fetchedCount,
                                extractedCount,
                                extractionResult.schemaFailedCount(),
                                extractionResult.pausedReason()
                        );
                    } else {
                        run.markCompleted(fetchedCount, extractedCount, clock.instant());
                        run = batchRunRepository.save(run);
                        log.info(
                                "Batch run {} completed: boards={}/{}, koreaStored={}, created={}, merged={}, updated={}, closed={}, extracted={}, schemaFailed={}",
                                run.getId(),
                                collectionResult.totalBoardsProcessed(),
                                collectionResult.totalBoardsProcessed() + collectionResult.failedBoards(),
                                fetchedCount,
                                collectionResult.createdCount(),
                                collectionResult.mergedCount(),
                                collectionResult.updatedCount(),
                                collectionResult.closedCount(),
                                extractedCount,
                                extractionResult.schemaFailedCount()
                        );
                    }
                    return Optional.of(run);
                } catch (Exception ex) {
                    int committedExtracted = extractedCounter.get();
                    if (committedExtracted > 0) {
                        try {
                            aggregationService.recomputeSnapshots(clock.instant());
                        } catch (Exception aggEx) {
                            ex.addSuppressed(aggEx);
                            log.error("Failed to recompute snapshots after batch error on run {}: {}",
                                    run.getId(), aggEx.getMessage(), aggEx);
                        }
                    }
                    run.markFailed(fetchedCount, committedExtracted, sanitizeFailureReason(ex), clock.instant());
                    try {
                        batchRunRepository.save(run);
                    } catch (Exception saveEx) {
                        ex.addSuppressed(saveEx);
                        log.error("Failed to persist FAILED status for batch run {}: {}",
                                run.getId(), saveEx.getMessage(), saveEx);
                    }
                    log.error("Batch run {} failed: {}", run.getId(), ex.getMessage(), ex);
                    throw ex;
                }
            } finally {
                releaseAdvisoryLock(lockConnection, lockKey);
            }
        } catch (SQLException ex) {
            throw new IllegalStateException("Failed to manage PostgreSQL advisory lock for batch run", ex);
        }
    }

    private boolean tryAcquireAdvisoryLock(Connection connection, long lockKey) throws SQLException {
        try (PreparedStatement ps = connection.prepareStatement("SELECT pg_try_advisory_lock(?)")) {
            ps.setLong(1, lockKey);
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next() && rs.getBoolean(1);
            }
        }
    }

    private void releaseAdvisoryLock(Connection connection, long lockKey) {
        try (PreparedStatement ps = connection.prepareStatement("SELECT pg_advisory_unlock(?)")) {
            ps.setLong(1, lockKey);
            ps.execute();
        } catch (SQLException ex) {
            log.warn("Failed to release PostgreSQL advisory lock {}; aborting pooled connection: {}",
                    lockKey, ex.getMessage());
            try {
                connection.abort(Runnable::run);
            } catch (SQLException abortEx) {
                log.warn("Failed to abort connection after advisory lock unlock error: {}", abortEx.getMessage());
            }
        }
    }

    private String sanitizeFailureReason(Exception ex) {
        String type = ex.getClass().getSimpleName();
        String message = ex.getMessage() == null ? "" : ex.getMessage().replaceAll("\\s+", " ").trim();
        String combined = message.isEmpty() ? type : type + ": " + message;
        return combined.length() <= 500 ? combined : combined.substring(0, 500);
    }
}
