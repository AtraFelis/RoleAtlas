package com.roleatlas.collector.service;

import com.roleatlas.collector.config.BatchProperties;
import com.roleatlas.common.BatchTriggerType;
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

@Service
public class BatchOrchestrator {

    private static final Logger log = LoggerFactory.getLogger(BatchOrchestrator.class);

    private final DataSource dataSource;
    private final BatchProperties batchProperties;
    private final BatchRunRepository batchRunRepository;
    private final AtsCollectorService atsCollectorService;
    private final Clock clock;

    public BatchOrchestrator(
            DataSource dataSource,
            BatchProperties batchProperties,
            BatchRunRepository batchRunRepository,
            AtsCollectorService atsCollectorService,
            Clock clock
    ) {
        this.dataSource = dataSource;
        this.batchProperties = batchProperties;
        this.batchRunRepository = batchRunRepository;
        this.atsCollectorService = atsCollectorService;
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
                BatchRun run = batchRunRepository.save(new BatchRun(triggerType, clock.instant()));
                try {
                    CollectionRunResult result = atsCollectorService.collectAllEnabledBoards();
                    run.markCompleted(result.koreaStored(), 0, clock.instant());
                    run = batchRunRepository.save(run);
                    log.info(
                            "Batch run {} completed: boards={}/{}, koreaStored={}, created={}, merged={}, updated={}, closed={}",
                            run.getId(),
                            result.totalBoardsProcessed(),
                            result.totalBoardsProcessed() + result.failedBoards(),
                            result.koreaStored(),
                            result.createdCount(),
                            result.mergedCount(),
                            result.updatedCount(),
                            result.closedCount()
                    );
                    return Optional.of(run);
                } catch (Exception ex) {
                    run.markFailed(0, sanitizeFailureReason(ex), clock.instant());
                    batchRunRepository.save(run);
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
