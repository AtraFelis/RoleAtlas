package com.roleatlas.posting.repository;

import com.roleatlas.common.ExtractionStatus;
import com.roleatlas.posting.domain.JobPosting;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface JobPostingRepository extends JpaRepository<JobPosting, Long> {

    List<JobPosting> findAllByDedupCandidateKey(String dedupCandidateKey);

    @Query("""
            SELECT p
            FROM JobPosting p
            WHERE p.extractionStatus = :status
            ORDER BY CASE WHEN p.jobDomain = com.roleatlas.common.JobDomain.IT THEN 0 ELSE 1 END ASC,
                     p.aggregationBaseAt DESC,
                     p.id ASC
            """)
    List<JobPosting> findPendingPrioritized(@Param("status") ExtractionStatus status);
}
