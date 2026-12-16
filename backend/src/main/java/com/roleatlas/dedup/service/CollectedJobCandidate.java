package com.roleatlas.dedup.service;

import com.roleatlas.common.AtsType;
import com.roleatlas.common.CompanyType;
import com.roleatlas.common.JobDomain;
import com.roleatlas.common.SeniorityLevel;

import java.time.Instant;

public record CollectedJobCandidate(
        AtsType atsType,
        String boardToken,
        String externalJobId,
        String sourceUrl,
        String companyName,
        CompanyType companyType,
        String originalTitle,
        String department,
        String location,
        JobDomain jobDomain,
        SeniorityLevel seniorityLevel,
        String responsibilitiesFingerprint,
        String contentHash,
        Instant publishedAt
) {
}
