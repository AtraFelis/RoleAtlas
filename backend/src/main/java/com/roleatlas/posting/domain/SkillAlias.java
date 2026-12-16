package com.roleatlas.posting.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "skill_aliases")
public class SkillAlias {

    @Id
    @Column(name = "alias_normalized", nullable = false, length = 150)
    private String aliasNormalized;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "skill_id", nullable = false)
    private Skill skill;

    protected SkillAlias() {
    }

    public SkillAlias(String aliasNormalized, Skill skill) {
        this.aliasNormalized = aliasNormalized;
        this.skill = skill;
    }

    public String getAliasNormalized() {
        return aliasNormalized;
    }

    public Skill getSkill() {
        return skill;
    }
}
