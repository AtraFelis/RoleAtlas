package com.roleatlas.posting.domain;

import com.roleatlas.common.BatchRunStatus;
import com.roleatlas.common.BatchTriggerType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "batch_runs")
public class BatchRun {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(name = "trigger_type", nullable = false, length = 32)
    private BatchTriggerType triggerType;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 32)
    private BatchRunStatus status;

    @Column(name = "llm_provider", length = 64)
    private String llmProvider;

    @Column(name = "llm_model", length = 128)
    private String llmModel;

    @Column(name = "fetched_count", nullable = false)
    private int fetchedCount;

    @Column(name = "extracted_count", nullable = false)
    private int extractedCount;

    @Column(name = "paused_reason", columnDefinition = "text")
    private String pausedReason;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(name = "finished_at")
    private Instant finishedAt;

    protected BatchRun() {
    }

    public BatchRun(BatchTriggerType triggerType, Instant startedAt) {
        this.triggerType = triggerType;
        this.status = BatchRunStatus.RUNNING;
        this.fetchedCount = 0;
        this.extractedCount = 0;
        this.startedAt = startedAt;
    }

    public void assignLlmInfo(String llmProvider, String llmModel) {
        this.llmProvider = llmProvider;
        this.llmModel = llmModel;
    }

    public void markCompleted(int fetchedCount, int extractedCount, Instant finishedAt) {
        this.fetchedCount = fetchedCount;
        this.extractedCount = extractedCount;
        this.status = BatchRunStatus.COMPLETED;
        this.finishedAt = finishedAt;
    }

    public void markPausedRateLimit(int fetchedCount, int extractedCount, String reason, Instant finishedAt) {
        this.fetchedCount = fetchedCount;
        this.extractedCount = extractedCount;
        this.pausedReason = reason;
        this.status = BatchRunStatus.PAUSED_RATE_LIMIT;
        this.finishedAt = finishedAt;
    }

    public void markFailed(int fetchedCount, String reason, Instant finishedAt) {
        markFailed(fetchedCount, 0, reason, finishedAt);
    }

    public void markFailed(int fetchedCount, int extractedCount, String reason, Instant finishedAt) {
        this.fetchedCount = fetchedCount;
        this.extractedCount = extractedCount;
        this.pausedReason = reason;
        this.status = BatchRunStatus.FAILED;
        this.finishedAt = finishedAt;
    }

    public Long getId() {
        return id;
    }

    public BatchTriggerType getTriggerType() {
        return triggerType;
    }

    public BatchRunStatus getStatus() {
        return status;
    }

    public String getLlmProvider() {
        return llmProvider;
    }

    public String getLlmModel() {
        return llmModel;
    }

    public int getFetchedCount() {
        return fetchedCount;
    }

    public int getExtractedCount() {
        return extractedCount;
    }

    public String getPausedReason() {
        return pausedReason;
    }

    public Instant getStartedAt() {
        return startedAt;
    }

    public Instant getFinishedAt() {
        return finishedAt;
    }
}
