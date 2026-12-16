package com.roleatlas.posting.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

import java.io.Serializable;
import java.util.Objects;

@Embeddable
public class RoleItemDemandSnapshotId implements Serializable {

    @Column(name = "role_code", nullable = false, length = 32)
    private String roleCode;

    @Column(name = "skill_id", nullable = false)
    private Long skillId;

    protected RoleItemDemandSnapshotId() {
    }

    public RoleItemDemandSnapshotId(String roleCode, Long skillId) {
        this.roleCode = roleCode;
        this.skillId = skillId;
    }

    public String getRoleCode() {
        return roleCode;
    }

    public Long getSkillId() {
        return skillId;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof RoleItemDemandSnapshotId that)) return false;
        return Objects.equals(roleCode, that.roleCode) && Objects.equals(skillId, that.skillId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(roleCode, skillId);
    }
}
