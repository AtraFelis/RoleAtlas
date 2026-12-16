package com.roleatlas.posting.repository;

import com.roleatlas.common.AtsType;
import com.roleatlas.posting.domain.JobPostingSource;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface JobPostingSourceRepository extends JpaRepository<JobPostingSource, Long> {

    Optional<JobPostingSource> findByAtsTypeAndBoardTokenAndExternalJobId(
            AtsType atsType,
            String boardToken,
            String externalJobId
    );

    List<JobPostingSource> findAllByAtsTypeAndBoardTokenAndActiveTrue(AtsType atsType, String boardToken);

    List<JobPostingSource> findAllByPostingId(Long postingId);

    long countByPostingIdAndActiveTrue(Long postingId);
}
