package com.roleatlas.posting.repository;

import com.roleatlas.posting.domain.JobRequirement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface JobRequirementRepository extends JpaRepository<JobRequirement, Long> {

    List<JobRequirement> findAllByPostingId(Long postingId);

    void deleteAllByPostingId(Long postingId);
}
