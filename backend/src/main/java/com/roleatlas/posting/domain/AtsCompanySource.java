package com.roleatlas.posting.domain;

import com.roleatlas.common.AtsType;
import com.roleatlas.common.CompanyType;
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
@Table(name = "ats_company_sources")
public class AtsCompanySource {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(name = "ats_type", nullable = false, length = 32)
    private AtsType atsType;

    @Column(name = "board_token", nullable = false, length = 128)
    private String boardToken;

    @Column(name = "company_name", nullable = false, length = 200)
    private String companyName;

    @Enumerated(EnumType.STRING)
    @Column(name = "company_type", nullable = false, length = 64)
    private CompanyType companyType;

    @Column(name = "quote_storage_allowed", nullable = false)
    private boolean quoteStorageAllowed;

    @Column(name = "enabled", nullable = false)
    private boolean enabled;

    @Column(name = "last_fetched_at")
    private Instant lastFetchedAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected AtsCompanySource() {
    }

    public AtsCompanySource(
            AtsType atsType,
            String boardToken,
            String companyName,
            CompanyType companyType,
            boolean quoteStorageAllowed,
            boolean enabled,
            Instant now
    ) {
        this.atsType = atsType;
        this.boardToken = boardToken;
        this.companyName = companyName;
        this.companyType = companyType;
        this.quoteStorageAllowed = quoteStorageAllowed;
        this.enabled = enabled;
        this.createdAt = now;
        this.updatedAt = now;
    }

    public void syncFromConfig(
            String companyName,
            CompanyType companyType,
            boolean quoteStorageAllowed,
            boolean enabled,
            Instant now
    ) {
        this.companyName = companyName;
        this.companyType = companyType;
        this.quoteStorageAllowed = quoteStorageAllowed;
        this.enabled = enabled;
        this.updatedAt = now;
    }

    public void markFetched(Instant fetchedAt) {
        this.lastFetchedAt = fetchedAt;
        this.updatedAt = fetchedAt;
    }

    public Long getId() {
        return id;
    }

    public AtsType getAtsType() {
        return atsType;
    }

    public String getBoardToken() {
        return boardToken;
    }

    public String getCompanyName() {
        return companyName;
    }

    public CompanyType getCompanyType() {
        return companyType;
    }

    public boolean isQuoteStorageAllowed() {
        return quoteStorageAllowed;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public Instant getLastFetchedAt() {
        return lastFetchedAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
