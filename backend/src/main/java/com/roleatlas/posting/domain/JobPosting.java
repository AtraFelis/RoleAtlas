package com.roleatlas.posting.domain;

import com.roleatlas.common.CompanyType;
import com.roleatlas.common.ExtractionStatus;
import com.roleatlas.common.JobDomain;
import com.roleatlas.common.PostingStatus;
import com.roleatlas.common.RoleCategoryCode;
import com.roleatlas.common.SeniorityLevel;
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
@Table(name = "job_postings")
public class JobPosting {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "dedup_candidate_key", nullable = false, length = 64)
    private String dedupCandidateKey;

    @Column(name = "responsibilities_fingerprint", nullable = false, columnDefinition = "text")
    private String responsibilitiesFingerprint;

    @Enumerated(EnumType.STRING)
    @Column(name = "job_domain", nullable = false, length = 16)
    private JobDomain jobDomain;

    @Column(name = "company_name", nullable = false, length = 200)
    private String companyName;

    @Column(name = "original_title", nullable = false, length = 500)
    private String originalTitle;

    @Column(name = "department", nullable = false, length = 300)
    private String department;

    @Column(name = "role_category_code", length = 32)
    private String roleCategoryCode;

    @Enumerated(EnumType.STRING)
    @Column(name = "seniority_level", nullable = false, length = 32)
    private SeniorityLevel seniorityLevel;

    @Enumerated(EnumType.STRING)
    @Column(name = "company_type", nullable = false, length = 64)
    private CompanyType companyType;

    @Column(name = "location", length = 500)
    private String location;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 32)
    private PostingStatus status;

    @Column(name = "content_hash", nullable = false, length = 64)
    private String contentHash;

    @Enumerated(EnumType.STRING)
    @Column(name = "extraction_status", nullable = false, length = 32)
    private ExtractionStatus extractionStatus;

    @Column(name = "extraction_attempts", nullable = false)
    private int extractionAttempts;

    @Column(name = "first_seen_at", nullable = false)
    private Instant firstSeenAt;

    @Column(name = "last_seen_at", nullable = false)
    private Instant lastSeenAt;

    @Column(name = "published_at")
    private Instant publishedAt;

    @Column(name = "closed_at")
    private Instant closedAt;

    @Column(name = "aggregation_base_at", nullable = false)
    private Instant aggregationBaseAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected JobPosting() {
    }

    public JobPosting(
            String dedupCandidateKey,
            String responsibilitiesFingerprint,
            JobDomain jobDomain,
            String companyName,
            String originalTitle,
            String department,
            SeniorityLevel seniorityLevel,
            CompanyType companyType,
            String location,
            String contentHash,
            Instant publishedAt,
            Instant now
    ) {
        this.dedupCandidateKey = dedupCandidateKey;
        this.responsibilitiesFingerprint = responsibilitiesFingerprint;
        this.jobDomain = jobDomain;
        this.companyName = companyName;
        this.originalTitle = originalTitle;
        this.department = department == null ? "" : department;
        this.seniorityLevel = seniorityLevel;
        this.companyType = companyType;
        this.location = location;
        this.status = PostingStatus.OPEN;
        this.contentHash = contentHash;
        this.extractionStatus = ExtractionStatus.PENDING;
        this.extractionAttempts = 0;
        this.firstSeenAt = now;
        this.lastSeenAt = now;
        this.publishedAt = publishedAt;
        this.aggregationBaseAt = publishedAt != null ? publishedAt : now;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public boolean refreshFromSameSource(
            String dedupCandidateKey,
            String responsibilitiesFingerprint,
            JobDomain jobDomain,
            String originalTitle,
            String department,
            SeniorityLevel seniorityLevel,
            String location,
            String newContentHash,
            Instant publishedAt,
            Instant now
    ) {
        boolean contentChanged = !this.contentHash.equals(newContentHash);
        this.dedupCandidateKey = dedupCandidateKey;
        this.responsibilitiesFingerprint = responsibilitiesFingerprint;
        this.originalTitle = originalTitle;
        this.department = department == null ? "" : department;
        this.location = location;
        if (this.publishedAt == null && publishedAt != null) {
            this.publishedAt = publishedAt;
            this.aggregationBaseAt = publishedAt;
        }
        if (this.status == PostingStatus.CLOSED) {
            this.status = PostingStatus.OPEN;
            this.closedAt = null;
            if (this.extractionStatus == ExtractionStatus.FAILED_FATAL) {
                this.extractionStatus = ExtractionStatus.PENDING;
            }
        }
        this.lastSeenAt = now;
        this.updatedAt = now;

        if (contentChanged) {
            this.contentHash = newContentHash;
            this.jobDomain = jobDomain;
            this.seniorityLevel = seniorityLevel;
            this.extractionStatus = ExtractionStatus.PENDING;
        } else if (this.extractionStatus == ExtractionStatus.PENDING) {
            this.jobDomain = jobDomain;
            this.seniorityLevel = seniorityLevel;
        }
        return contentChanged;
    }

    public void touchFromMergedSource(Instant now) {
        if (this.status == PostingStatus.CLOSED) {
            this.status = PostingStatus.OPEN;
            this.closedAt = null;
            if (this.extractionStatus == ExtractionStatus.FAILED_FATAL) {
                this.extractionStatus = ExtractionStatus.PENDING;
            }
        }
        this.lastSeenAt = now;
        this.updatedAt = now;
    }

    public void markClosed(Instant now) {
        this.status = PostingStatus.CLOSED;
        if (this.closedAt == null) {
            this.closedAt = now;
        }
        if (this.extractionStatus == ExtractionStatus.PENDING) {
            this.extractionStatus = ExtractionStatus.FAILED_FATAL;
        }
        this.updatedAt = now;
    }

    public void markClosedAndExcluded(Instant now) {
        this.status = PostingStatus.CLOSED;
        if (this.closedAt == null) {
            this.closedAt = now;
        }
        this.extractionStatus = ExtractionStatus.FAILED_FATAL;
        this.updatedAt = now;
    }

    public void markExtracted(
            JobDomain refinedDomain,
            RoleCategoryCode roleCategoryCode,
            SeniorityLevel refinedSeniority,
            Instant now
    ) {
        if (refinedDomain != null) {
            this.jobDomain = refinedDomain;
        }
        if (this.jobDomain == JobDomain.IT && roleCategoryCode != null) {
            this.roleCategoryCode = roleCategoryCode.name();
        } else {
            this.roleCategoryCode = RoleCategoryCode.OTHER.name();
        }
        if (refinedSeniority != null
                && refinedSeniority != SeniorityLevel.UNSPECIFIED
                && this.seniorityLevel == SeniorityLevel.UNSPECIFIED) {
            this.seniorityLevel = refinedSeniority;
        }
        this.extractionStatus = ExtractionStatus.EXTRACTED;
        this.extractionAttempts++;
        this.updatedAt = now;
    }

    public void markSchemaFailed(Instant now) {
        this.extractionStatus = ExtractionStatus.FAILED_SCHEMA;
        this.extractionAttempts++;
        this.updatedAt = now;
    }

    public void markFatalFailed(Instant now) {
        this.extractionStatus = ExtractionStatus.FAILED_FATAL;
        this.extractionAttempts++;
        this.updatedAt = now;
    }

    public Long getId() {
        return id;
    }

    public String getDedupCandidateKey() {
        return dedupCandidateKey;
    }

    public String getResponsibilitiesFingerprint() {
        return responsibilitiesFingerprint;
    }

    public JobDomain getJobDomain() {
        return jobDomain;
    }

    public String getCompanyName() {
        return companyName;
    }

    public String getOriginalTitle() {
        return originalTitle;
    }

    public String getDepartment() {
        return department;
    }

    public String getRoleCategoryCode() {
        return roleCategoryCode;
    }

    public SeniorityLevel getSeniorityLevel() {
        return seniorityLevel;
    }

    public CompanyType getCompanyType() {
        return companyType;
    }

    public String getLocation() {
        return location;
    }

    public PostingStatus getStatus() {
        return status;
    }

    public String getContentHash() {
        return contentHash;
    }

    public ExtractionStatus getExtractionStatus() {
        return extractionStatus;
    }

    public int getExtractionAttempts() {
        return extractionAttempts;
    }

    public Instant getFirstSeenAt() {
        return firstSeenAt;
    }

    public Instant getLastSeenAt() {
        return lastSeenAt;
    }

    public Instant getPublishedAt() {
        return publishedAt;
    }

    public Instant getClosedAt() {
        return closedAt;
    }

    public Instant getAggregationBaseAt() {
        return aggregationBaseAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
