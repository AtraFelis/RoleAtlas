package com.roleatlas.posting.domain;

import com.roleatlas.common.AtsType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "job_posting_sources")
public class JobPostingSource {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "posting_id", nullable = false)
    private JobPosting posting;

    @Enumerated(EnumType.STRING)
    @Column(name = "ats_type", nullable = false, length = 32)
    private AtsType atsType;

    @Column(name = "board_token", nullable = false, length = 128)
    private String boardToken;

    @Column(name = "external_job_id", nullable = false, length = 255)
    private String externalJobId;

    @Column(name = "source_url", nullable = false, length = 1000)
    private String sourceUrl;

    @Column(name = "is_active", nullable = false)
    private boolean active;

    @Column(name = "last_seen_at", nullable = false)
    private Instant lastSeenAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected JobPostingSource() {
    }

    public JobPostingSource(
            JobPosting posting,
            AtsType atsType,
            String boardToken,
            String externalJobId,
            String sourceUrl,
            Instant now
    ) {
        this.posting = posting;
        this.atsType = atsType;
        this.boardToken = boardToken;
        this.externalJobId = externalJobId;
        this.sourceUrl = sourceUrl;
        this.active = true;
        this.lastSeenAt = now;
        this.createdAt = now;
    }

    public void markSeen(String sourceUrl, Instant now) {
        if (sourceUrl != null && !sourceUrl.isBlank()) {
            this.sourceUrl = sourceUrl;
        }
        this.active = true;
        this.lastSeenAt = now;
    }

    public void markInactive() {
        this.active = false;
    }

    public Long getId() {
        return id;
    }

    public JobPosting getPosting() {
        return posting;
    }

    public AtsType getAtsType() {
        return atsType;
    }

    public String getBoardToken() {
        return boardToken;
    }

    public String getExternalJobId() {
        return externalJobId;
    }

    public String getSourceUrl() {
        return sourceUrl;
    }

    public boolean isActive() {
        return active;
    }

    public Instant getLastSeenAt() {
        return lastSeenAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
