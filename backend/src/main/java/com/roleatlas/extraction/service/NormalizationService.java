package com.roleatlas.extraction.service;

import com.roleatlas.common.JobDomain;
import com.roleatlas.common.RequirementType;
import com.roleatlas.common.RoleCategoryCode;
import com.roleatlas.common.SeniorityLevel;
import com.roleatlas.common.SkillItemType;
import com.roleatlas.extraction.dto.ExtractedRequirementItem;
import com.roleatlas.posting.domain.Skill;
import com.roleatlas.posting.domain.SkillAlias;
import com.roleatlas.posting.repository.SkillAliasRepository;
import com.roleatlas.posting.repository.SkillRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

@Service
public class NormalizationService {

    private static final Logger log = LoggerFactory.getLogger(NormalizationService.class);
    private static final Pattern MULTI_WHITESPACE = Pattern.compile("\\s+");
    // Strip only space-separated version suffixes (e.g. "java 17" -> "java", "spring boot 3.2" -> "spring boot").
    // Never strip attached digits in service/spec names like "ec2", "s3", "es6", "next.js".
    private static final Pattern VERSION_SUFFIX_PATTERN = Pattern.compile("\\s+v?\\d+(?:\\.\\d+)*\\+?$");
    private static final int MAX_ORIGINAL_SPELLING_LENGTH = 200;
    private static final int MAX_CANONICAL_NAME_LENGTH = 120;
    private static final int MAX_ALIAS_LENGTH = 150;

    private final SkillRepository skillRepository;
    private final SkillAliasRepository skillAliasRepository;
    private final GroundingVerifier groundingVerifier;

    public NormalizationService(
            SkillRepository skillRepository,
            SkillAliasRepository skillAliasRepository,
            GroundingVerifier groundingVerifier
    ) {
        this.skillRepository = skillRepository;
        this.skillAliasRepository = skillAliasRepository;
        this.groundingVerifier = groundingVerifier;
    }

    @Transactional
    public List<NormalizedRequirement> normalizeRequirements(List<ExtractedRequirementItem> verifiedItems) {
        return normalizeRequirements(verifiedItems, "");
    }

    @Transactional
    public List<NormalizedRequirement> normalizeRequirements(
            List<ExtractedRequirementItem> verifiedItems,
            String maskedBody
    ) {
        if (verifiedItems == null || verifiedItems.isEmpty()) {
            return List.of();
        }

        String normalizedBody = groundingVerifier.normalizeForMatch(maskedBody);
        Map<RequirementKey, MergedAccumulator> grouped = new LinkedHashMap<>();
        for (ExtractedRequirementItem item : verifiedItems) {
            SkillItemType requestedType = parseSkillItemType(item.itemType());
            RequirementType reqType = parseRequirementType(item.requirementType());
            Optional<Skill> skillOpt = resolveOrCreateSkillSafely(
                    item.skillName(),
                    item.originalSpelling(),
                    item.evidenceQuote(),
                    normalizedBody,
                    requestedType
            );
            if (skillOpt.isEmpty()) {
                log.debug("Rejected mismatched skill extraction: skillName='{}', originalSpelling='{}'",
                        item.skillName(), item.originalSpelling());
                continue;
            }
            Skill skill = skillOpt.get();
            RequirementKey key = new RequirementKey(skill.getId(), reqType);
            MergedAccumulator acc = grouped.computeIfAbsent(key, ignored -> new MergedAccumulator(skill, reqType));
            acc.addOriginalSpelling(item.originalSpelling());
            acc.addEvidenceQuote(item.evidenceQuote());
        }

        List<NormalizedRequirement> results = new ArrayList<>(grouped.size());
        for (MergedAccumulator acc : grouped.values()) {
            results.add(acc.toResult());
        }
        return results;
    }

    @Transactional
    public Optional<Skill> resolveOrCreateSkillSafely(
            String rawSkillName,
            String rawOriginalSpelling,
            String evidenceQuote,
            String normalizedBody,
            SkillItemType requestedType
    ) {
        String originalDisplay = cleanDisplay(rawOriginalSpelling, rawSkillName);
        String skillDisplay = cleanDisplay(rawSkillName, rawOriginalSpelling);

        String normalizedOriginalKey = normalizeAliasKey(originalDisplay);
        String normalizedSkillKey = normalizeAliasKey(skillDisplay);

        // 1) Prioritize originalSpelling (already grounded in body/quote) to prevent hallucinated skillName poisoning.
        Optional<Skill> originalMatch = findByAliasWithVersionFallback(normalizedOriginalKey);
        Optional<Skill> skillMatch = normalizedSkillKey.equals(normalizedOriginalKey)
                ? originalMatch
                : findByAliasWithVersionFallback(normalizedSkillKey);

        // Reject explicit contradiction between two known canonical skills (e.g. original="Java", skillName="Kubernetes").
        if (originalMatch.isPresent() && skillMatch.isPresent()
                && !originalMatch.get().getId().equals(skillMatch.get().getId())) {
            return Optional.empty();
        }

        if (originalMatch.isPresent()) {
            return originalMatch;
        }

        // If originalSpelling is unknown in dictionary but skillName resolves to a known skill:
        // only trust skillName when skillName itself is grounded in quote/body (prevent poisoning).
        if (skillMatch.isPresent()) {
            String normQuote = groundingVerifier.normalizeForMatch(evidenceQuote);
            String normSkill = groundingVerifier.normalizeForMatch(skillDisplay);
            boolean skillGrounded = !normSkill.isEmpty()
                    && groundingVerifier.containsTermWithBoundaries(normQuote, normSkill)
                    && (normalizedBody.isEmpty() || groundingVerifier.containsTermWithBoundaries(normalizedBody, normSkill));
            return skillGrounded ? skillMatch : Optional.empty();
        }

        // 2) Neither matched an existing alias: create/find canonical skill anchored on originalSpelling.
        String canonicalCandidate = stripVersionSuffix(originalDisplay);
        if (canonicalCandidate.isBlank()) {
            canonicalCandidate = originalDisplay;
        }
        canonicalCandidate = truncate(canonicalCandidate, MAX_CANONICAL_NAME_LENGTH);

        final String finalCanonical = canonicalCandidate;
        Optional<Skill> existingSkill = skillRepository
                .findByCanonicalNameIgnoreCaseAndItemType(finalCanonical, requestedType);
        Skill skill = existingSkill.orElseGet(() ->
                skillRepository.save(new Skill(finalCanonical, requestedType))
        );

        registerAliasIfAbsent(normalizedOriginalKey, skill);
        String strippedOriginalKey = stripVersionSuffix(normalizedOriginalKey);
        if (!strippedOriginalKey.equals(normalizedOriginalKey)) {
            registerAliasIfAbsent(strippedOriginalKey, skill);
        }
        return Optional.of(skill);
    }

    public JobDomain parseJobDomain(String raw, JobDomain fallback) {
        if (raw == null || raw.isBlank()) {
            return fallback;
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        if ("IT".equals(normalized)) {
            return JobDomain.IT;
        }
        if ("NON_IT".equals(normalized) || "NON-IT".equals(normalized)) {
            return JobDomain.NON_IT;
        }
        return fallback;
    }

    public RoleCategoryCode parseRoleCategoryCode(String raw, JobDomain resolvedDomain) {
        if (resolvedDomain != JobDomain.IT || raw == null || raw.isBlank()) {
            return RoleCategoryCode.OTHER;
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        try {
            return RoleCategoryCode.valueOf(normalized);
        } catch (IllegalArgumentException ex) {
            return RoleCategoryCode.OTHER;
        }
    }

    public SeniorityLevel parseSeniorityLevel(String raw) {
        if (raw == null || raw.isBlank()) {
            return SeniorityLevel.UNSPECIFIED;
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        try {
            return SeniorityLevel.valueOf(normalized);
        } catch (IllegalArgumentException ex) {
            return SeniorityLevel.UNSPECIFIED;
        }
    }

    private Optional<Skill> findByAliasWithVersionFallback(String normalizedKey) {
        if (normalizedKey.isEmpty()) {
            return Optional.empty();
        }
        Optional<SkillAlias> direct = skillAliasRepository.findById(truncate(normalizedKey, MAX_ALIAS_LENGTH));
        if (direct.isPresent()) {
            return Optional.of(direct.get().getSkill());
        }
        String stripped = stripVersionSuffix(normalizedKey);
        if (!stripped.isEmpty() && !stripped.equals(normalizedKey)) {
            Optional<SkillAlias> strippedAlias = skillAliasRepository.findById(truncate(stripped, MAX_ALIAS_LENGTH));
            if (strippedAlias.isPresent()) {
                return Optional.of(strippedAlias.get().getSkill());
            }
        }
        return Optional.empty();
    }

    private void registerAliasIfAbsent(String normalizedKey, Skill skill) {
        if (normalizedKey.isEmpty()) {
            return;
        }
        String truncatedKey = truncate(normalizedKey, MAX_ALIAS_LENGTH);
        if (!skillAliasRepository.existsById(truncatedKey)) {
            skillAliasRepository.save(new SkillAlias(truncatedKey, skill));
        }
    }

    public String normalizeAliasKey(String value) {
        if (value == null || value.isBlank()) {
            return "";
        }
        return MULTI_WHITESPACE.matcher(value.trim().toLowerCase(Locale.ROOT)).replaceAll(" ");
    }

    private String stripVersionSuffix(String value) {
        if (value == null || value.isBlank()) {
            return "";
        }
        return VERSION_SUFFIX_PATTERN.matcher(value.trim()).replaceAll("").trim();
    }

    private SkillItemType parseSkillItemType(String raw) {
        if (raw == null || raw.isBlank()) {
            return SkillItemType.TECH_STACK;
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        if ("COMPETENCY".equals(normalized)) {
            return SkillItemType.COMPETENCY;
        }
        return SkillItemType.TECH_STACK;
    }

    private RequirementType parseRequirementType(String raw) {
        if (raw == null || raw.isBlank()) {
            return RequirementType.UNSPECIFIED;
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        return switch (normalized) {
            case "REQUIRED" -> RequirementType.REQUIRED;
            case "PREFERRED" -> RequirementType.PREFERRED;
            default -> RequirementType.UNSPECIFIED;
        };
    }

    private String cleanDisplay(String primary, String fallback) {
        String candidate = (primary != null && !primary.isBlank()) ? primary : fallback;
        if (candidate == null) {
            return "";
        }
        return MULTI_WHITESPACE.matcher(candidate.trim()).replaceAll(" ");
    }

    private static String truncate(String value, int maxLength) {
        if (value == null) {
            return "";
        }
        return value.length() <= maxLength ? value : value.substring(0, maxLength);
    }

    private record RequirementKey(Long skillId, RequirementType requirementType) {
    }

    private static final class MergedAccumulator {
        private final Skill skill;
        private final RequirementType requirementType;
        private final Set<String> originalSpellings = new LinkedHashSet<>();
        private String firstEvidenceQuote;

        private MergedAccumulator(Skill skill, RequirementType requirementType) {
            this.skill = skill;
            this.requirementType = requirementType;
        }

        private void addOriginalSpelling(String spelling) {
            if (spelling != null && !spelling.isBlank()) {
                originalSpellings.add(spelling.trim());
            }
        }

        private void addEvidenceQuote(String quote) {
            if (firstEvidenceQuote == null && quote != null && !quote.isBlank()) {
                firstEvidenceQuote = quote.trim();
            }
        }

        private NormalizedRequirement toResult() {
            String joinedSpellings = String.join(", ", originalSpellings);
            return new NormalizedRequirement(
                    skill,
                    skill.getItemType(),
                    requirementType,
                    truncate(joinedSpellings, MAX_ORIGINAL_SPELLING_LENGTH),
                    firstEvidenceQuote
            );
        }
    }

    public record NormalizedRequirement(
            Skill skill,
            SkillItemType itemType,
            RequirementType requirementType,
            String originalSpelling,
            String evidenceQuote
    ) {
    }
}
