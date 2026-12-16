package com.roleatlas.posting.domain;

import com.roleatlas.common.SkillItemType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "skills")
public class Skill {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "canonical_name", nullable = false, length = 120)
    private String canonicalName;

    @Enumerated(EnumType.STRING)
    @Column(name = "item_type", nullable = false, length = 32)
    private SkillItemType itemType;

    protected Skill() {
    }

    public Skill(String canonicalName, SkillItemType itemType) {
        this.canonicalName = canonicalName;
        this.itemType = itemType;
    }

    public Long getId() {
        return id;
    }

    public String getCanonicalName() {
        return canonicalName;
    }

    public SkillItemType getItemType() {
        return itemType;
    }
}
