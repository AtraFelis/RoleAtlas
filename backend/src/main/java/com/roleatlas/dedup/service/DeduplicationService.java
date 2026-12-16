package com.roleatlas.dedup.service;

import com.roleatlas.common.TextHashUtils;
import com.roleatlas.dedup.config.DedupProperties;
import com.roleatlas.posting.domain.JobPosting;
import com.roleatlas.posting.domain.JobPostingSource;
import com.roleatlas.posting.repository.JobPostingRepository;
import com.roleatlas.posting.repository.JobPostingSourceRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

@Service
public class DeduplicationService {

    private static final Pattern NON_ALNUM_HANGUL = Pattern.compile("[^a-z0-9가-힣]+");
    private static final Pattern MULTI_WHITESPACE = Pattern.compile("\\s+");

    private final JobPostingRepository jobPostingRepository;
    private final JobPostingSourceRepository jobPostingSourceRepository;
    private final ResponsibilitiesFingerprintService fingerprintService;
    private final DedupProperties dedupProperties;

    public DeduplicationService(
            JobPostingRepository jobPostingRepository,
            JobPostingSourceRepository jobPostingSourceRepository,
            ResponsibilitiesFingerprintService fingerprintService,
            DedupProperties dedupProperties
    ) {
        this.jobPostingRepository = jobPostingRepository;
        this.jobPostingSourceRepository = jobPostingSourceRepository;
        this.fingerprintService = fingerprintService;
        this.dedupProperties = dedupProperties;
    }

    public String computeCandidateKey(String companyName, String originalTitle, String department) {
        String normCompany = normalizeCompany(companyName);
        String normTitle = normalizeText(originalTitle);
        String normDept = normalizeText(department);
        return TextHashUtils.sha256Hex(normCompany + "|" + normTitle + "|" + normDept);
    }

    @Transactional
    public DedupOutcome upsertCollectedJob(CollectedJobCandidate candidate, Instant now) {
        String candidateKey = computeCandidateKey(
                candidate.companyName(),
                candidate.originalTitle(),
                candidate.department()
        );

        Optional<JobPostingSource> existingSourceOpt = jobPostingSourceRepository
                .findByAtsTypeAndBoardTokenAndExternalJobId(
                        candidate.atsType(),
                        candidate.boardToken(),
                        candidate.externalJobId()
                );

        if (existingSourceOpt.isPresent()) {
            JobPostingSource existingSource = existingSourceOpt.get();
            existingSource.markSeen(candidate.sourceUrl(), now);
            JobPosting posting = existingSource.getPosting();
            boolean contentChanged = posting.refreshFromSameSource(
                    candidateKey,
                    candidate.responsibilitiesFingerprint(),
                    candidate.jobDomain(),
                    candidate.originalTitle(),
                    candidate.department(),
                    candidate.seniorityLevel(),
                    candidate.location(),
                    candidate.contentHash(),
                    candidate.publishedAt(),
                    now
            );
            jobPostingRepository.save(posting);
            jobPostingSourceRepository.save(existingSource);
            return new DedupOutcome(posting, DedupOutcome.Action.UPDATED_EXISTING_SOURCE, contentChanged);
        }

        Instant candidateBaseAt = candidate.publishedAt() != null ? candidate.publishedAt() : now;
        List<JobPosting> candidates = jobPostingRepository.findAllByDedupCandidateKey(candidateKey);

        JobPosting bestMatch = null;
        double bestSimilarity = -1.0;

        for (JobPosting existing : candidates) {
            if (!isWithinRecruitmentWindow(existing.getAggregationBaseAt(), candidateBaseAt)) {
                continue;
            }
            double similarity = fingerprintService.jaccardSimilarity(
                    existing.getResponsibilitiesFingerprint(),
                    candidate.responsibilitiesFingerprint()
            );
            if (similarity >= dedupProperties.jaccardThreshold() && similarity > bestSimilarity) {
                bestSimilarity = similarity;
                bestMatch = existing;
            }
        }

        if (bestMatch != null) {
            bestMatch.touchFromMergedSource(now);
            jobPostingRepository.save(bestMatch);
            JobPostingSource mergedSource = new JobPostingSource(
                    bestMatch,
                    candidate.atsType(),
                    candidate.boardToken(),
                    candidate.externalJobId(),
                    candidate.sourceUrl(),
                    now
            );
            jobPostingSourceRepository.save(mergedSource);
            return new DedupOutcome(bestMatch, DedupOutcome.Action.MERGED_DUPLICATE, false);
        }

        JobPosting created = new JobPosting(
                candidateKey,
                candidate.responsibilitiesFingerprint(),
                candidate.jobDomain(),
                candidate.companyName(),
                candidate.originalTitle(),
                candidate.department(),
                candidate.seniorityLevel(),
                candidate.companyType(),
                candidate.location(),
                candidate.contentHash(),
                candidate.publishedAt(),
                now
        );
        created = jobPostingRepository.save(created);
        JobPostingSource newSource = new JobPostingSource(
                created,
                candidate.atsType(),
                candidate.boardToken(),
                candidate.externalJobId(),
                candidate.sourceUrl(),
                now
        );
        jobPostingSourceRepository.save(newSource);
        return new DedupOutcome(created, DedupOutcome.Action.CREATED, true);
    }

    private boolean isWithinRecruitmentWindow(Instant existingBaseAt, Instant candidateBaseAt) {
        if (existingBaseAt == null || candidateBaseAt == null) {
            return true;
        }
        long daysDiff = Math.abs(Duration.between(existingBaseAt, candidateBaseAt).toDays());
        return daysDiff <= dedupProperties.windowDays();
    }

    private String normalizeCompany(String companyName) {
        if (companyName == null) {
            return "";
        }
        return NON_ALNUM_HANGUL.matcher(companyName.toLowerCase(Locale.ROOT)).replaceAll("");
    }

    private String normalizeText(String value) {
        if (value == null) {
            return "";
        }
        return MULTI_WHITESPACE.matcher(value.toLowerCase(Locale.ROOT).trim()).replaceAll(" ");
    }
}
