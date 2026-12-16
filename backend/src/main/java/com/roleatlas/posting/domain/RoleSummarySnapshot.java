package com.roleatlas.posting.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.List;

@Entity
@Table(name = "role_summary_snapshots")
public class RoleSummarySnapshot {

    @Id
    @Column(name = "role_code", nullable = false, length = 32)
    private String roleCode;

    @Column(name = "role_name", nullable = false, length = 100)
    private String roleName;

    @Column(name = "total_postings", nullable = false)
    private int totalPostings;

    @Column(name = "entry_intern_count", nullable = false)
    private int entryInternCount;

    @Column(name = "junior_count", nullable = false)
    private int juniorCount;

    @Column(name = "experienced_count", nullable = false)
    private int experiencedCount;

    @Column(name = "unspecified_count", nullable = false)
    private int unspecifiedCount;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "original_titles_json", nullable = false, columnDefinition = "jsonb")
    private List<String> originalTitlesJson;

    @Column(name = "last_collected_at")
    private Instant lastCollectedAt;

    @Column(name = "computed_at", nullable = false)
    private Instant computedAt;

    protected RoleSummarySnapshot() {
    }

    public String getRoleCode() {
        return roleCode;
    }

    public String getRoleName() {
        return roleName;
    }

    public int getTotalPostings() {
        return totalPostings;
    }

    public int getEntryInternCount() {
        return entryInternCount;
    }

    public int getJuniorCount() {
        return juniorCount;
    }

    public int getExperiencedCount() {
        return experiencedCount;
    }

    public int getUnspecifiedCount() {
        return unspecifiedCount;
    }

    public List<String> getOriginalTitlesJson() {
        return originalTitlesJson;
    }

    public Instant getLastCollectedAt() {
        return lastCollectedAt;
    }

    public Instant getComputedAt() {
        return computedAt;
    }
}
