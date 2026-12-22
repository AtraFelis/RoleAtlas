package com.roleatlas.posting.repository;

import com.roleatlas.posting.domain.RoleItemDemandSnapshot;
import com.roleatlas.posting.domain.RoleItemDemandSnapshotId;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RoleItemDemandSnapshotRepository
        extends JpaRepository<RoleItemDemandSnapshot, RoleItemDemandSnapshotId> {

    List<RoleItemDemandSnapshot> findAllByIdRoleCode(String roleCode);
}
