package com.roleatlas.posting.repository;

import com.roleatlas.posting.domain.Skill;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SkillRepository extends JpaRepository<Skill, Long> {
}
