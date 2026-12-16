package com.roleatlas.posting.repository;

import com.roleatlas.posting.domain.JobPosting;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface JobPostingRepository extends JpaRepository<JobPosting, Long> {

    List<JobPosting> findAllByDedupCandidateKey(String dedupCandidateKey);
}
