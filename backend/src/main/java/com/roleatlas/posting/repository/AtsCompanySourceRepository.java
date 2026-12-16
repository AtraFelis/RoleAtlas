package com.roleatlas.posting.repository;

import com.roleatlas.common.AtsType;
import com.roleatlas.posting.domain.AtsCompanySource;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AtsCompanySourceRepository extends JpaRepository<AtsCompanySource, Long> {

    Optional<AtsCompanySource> findByAtsTypeAndBoardToken(AtsType atsType, String boardToken);

    List<AtsCompanySource> findAllByEnabledTrueOrderByIdAsc();
}
