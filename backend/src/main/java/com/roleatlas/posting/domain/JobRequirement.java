package com.roleatlas.posting.domain;

import com.roleatlas.common.RequirementType;
import com.roleatlas.common.SkillItemType;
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

@Entity
@Table(name = "job_requirements")
public class JobRequirement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "posting_id", nullable = false)
    private JobPosting posting;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "skill_id", nullable = false)
    private Skill skill;

    @Enumerated(EnumType.STRING)
    @Column(name = "item_type", nullable = false, length = 32)
    private SkillItemType itemType;

    @Enumerated(EnumType.STRING)
    @Column(name = "requirement_type", nullable = false, length = 32)
    private RequirementType requirementType;

    @Column(name = "original_spelling", nullable = false, length = 200)
    private String originalSpelling;

    @Column(name = "evidence_snippet", columnDefinition = "text")
    private String evidenceSnippet;

    protected JobRequirement() {
    }

    public JobRequirement(
            JobPosting posting,
            Skill skill,
            SkillItemType itemType,
            RequirementType requirementType,
            String originalSpelling,
            String evidenceSnippet
    ) {
        this.posting = posting;
        this.skill = skill;
        this.itemType = itemType;
        this.requirementType = requirementType;
        this.originalSpelling = originalSpelling;
        this.evidenceSnippet = evidenceSnippet;
    }

    public Long getId() {
        return id;
    }

    public JobPosting getPosting() {
        return posting;
    }

    public Skill getSkill() {
        return skill;
    }

    public SkillItemType getItemType() {
        return itemType;
    }

    public RequirementType getRequirementType() {
        return requirementType;
    }

    public String getOriginalSpelling() {
        return originalSpelling;
    }

    public String getEvidenceSnippet() {
        return evidenceSnippet;
    }
}
