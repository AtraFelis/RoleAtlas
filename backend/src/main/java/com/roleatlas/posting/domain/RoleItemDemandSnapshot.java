package com.roleatlas.posting.domain;

import com.roleatlas.common.SkillItemType;
import jakarta.persistence.Column;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.MapsId;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "role_item_demand_snapshots")
public class RoleItemDemandSnapshot {

    @EmbeddedId
    private RoleItemDemandSnapshotId id;

    @MapsId("roleCode")
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "role_code", nullable = false)
    private RoleSummarySnapshot roleSummary;

    @MapsId("skillId")
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "skill_id", nullable = false)
    private Skill skill;

    @Enumerated(EnumType.STRING)
    @Column(name = "item_type", nullable = false, length = 32)
    private SkillItemType itemType;

    @Column(name = "total_count", nullable = false)
    private int totalCount;

    @Column(name = "total_pct", precision = 5, scale = 2)
    private BigDecimal totalPct;

    @Column(name = "required_count", nullable = false)
    private int requiredCount;

    @Column(name = "required_pct", precision = 5, scale = 2)
    private BigDecimal requiredPct;

    @Column(name = "preferred_count", nullable = false)
    private int preferredCount;

    @Column(name = "preferred_pct", precision = 5, scale = 2)
    private BigDecimal preferredPct;

    @Column(name = "computed_at", nullable = false)
    private Instant computedAt;

    protected RoleItemDemandSnapshot() {
    }

    public RoleItemDemandSnapshotId getId() {
        return id;
    }

    public RoleSummarySnapshot getRoleSummary() {
        return roleSummary;
    }

    public Skill getSkill() {
        return skill;
    }

    public SkillItemType getItemType() {
        return itemType;
    }

    public int getTotalCount() {
        return totalCount;
    }

    public BigDecimal getTotalPct() {
        return totalPct;
    }

    public int getRequiredCount() {
        return requiredCount;
    }

    public BigDecimal getRequiredPct() {
        return requiredPct;
    }

    public int getPreferredCount() {
        return preferredCount;
    }

    public BigDecimal getPreferredPct() {
        return preferredPct;
    }

    public Instant getComputedAt() {
        return computedAt;
    }
}
