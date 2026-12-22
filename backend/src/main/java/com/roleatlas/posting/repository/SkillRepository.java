package com.roleatlas.posting.repository;

import com.roleatlas.common.SkillItemType;
import com.roleatlas.posting.domain.Skill;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface SkillRepository extends JpaRepository<Skill, Long> {

    Optional<Skill> findByCanonicalNameIgnoreCaseAndItemType(String canonicalName, SkillItemType itemType);
}
