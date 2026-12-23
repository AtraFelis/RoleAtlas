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
import java.util.HashSet;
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
    private static final Pattern DEGREE_REQUIREMENT_PATTERN = Pattern.compile(
            "(?i)(?:박사|석사|학사)\\s*(?:학위|이상|전공|수료|졸업)|^(?:박사|석사|학사)$"
                    + "|\\b(?:bachelor(?:'s)?|master(?:'s)?|doctorate|doctoral|ph\\.?d\\.?|bs/ms|b\\.s\\.|m\\.s\\.)(?!\\w)(?:\\s+(?:degree|of\\b|in\\b)|$)"
                    + "|\\b(?:bachelor(?:'s)?|master(?:'s)?|ph\\.?d\\.?|bs/ms|b\\.s\\.|m\\.s\\.)(?!\\w).*\\bdegree\\b"
                    + "|\\b(?:bs|ms|ba|ma|mba)\\s+(?:degree|in\\b)"
    );
    private static final Pattern GENERIC_EXPERIENCE_PATTERN = Pattern.compile(
            "(?i)(?:개발하고\\s*개선한|관련\\s*분야의?)\\s*경력$"
                    + "|(?:^|\\s)\\d+\\s*(?:년\\s*이상|[~\\-–]\\s*\\d+\\s*년)\\s*(?:이상의\\s*)?(?:관련\\s*|실무\\s*|개발\\s*)?경력"
                    + "|\\b\\d+\\+?\\s*(?:(?:to|-|–)\\s*\\d+\\+?\\s*)?years?\\b.*\\bexperience\\b"
                    + "|\\bexperience\\s+of\\s+\\d+\\+?\\s*years?\\b"
                    + "|^(?:at\\s+least\\s+|minimum\\s+(?:of\\s+)?|min\\.?\\s+|over\\s+)?\\d+\\+?\\s*(?:(?:to|-|–|~)\\s*\\d+\\+?\\s*)?(?:years?|yrs?)\\+?$"
                    + "|^\\d+\\+?\\s*(?:[~\\-–]\\s*\\d+\\s*)?년(?:\\s*이상|\\+)?$"
                    + "|^(?:(?:relevant|professional|industry|work|practical|hands-?on|prior|proven|strong|solid|extensive|commercial|production|real-?world|related|similar|general|overall)\\s+)*(?:(?:software|application|web|backend|back-?end|frontend|front-?end|full-?stack|mobile|engineering|development|programming|coding|technical|industry|work|professional|it|sw)\\s+)*experience$"
                    + "|^(?:(?:관련|실무|개발|업무|현업|유관|소프트웨어\\s*개발|엔지니어링)\\s*)+(?:경력|경험)$"
    );
    private static final Pattern LANGUAGE_REQUIREMENT_PATTERN = Pattern.compile(
            "(?i)^(?:korean\\s+and\\s+english|english\\s+and\\s+korean|bilingual|한국어\\s*및\\s*영어)$"
                    + "|^(?:(?:fluent|native|proficient|business(?:-level)?|working|conversational|professional(?:\\s+working)?|strong|excellent|good|written\\s+and\\s+spoken|verbal\\s+and\\s+written)\\s+)+(?:in\\s+)?(?:english|korean|japanese|chinese|mandarin)(?:\\s+(?:proficiency|fluency|skills?|communication|ability|language))?$"
                    + "|^(?:english|korean|japanese|chinese|mandarin)\\s+(?:proficiency|fluency|skills?|communication(?:\\s+skills?)?|ability|language(?:\\s+skills?)?)$"
                    + "|^(?:비즈니스\\s*|원어민\\s*수준의?\\s*|능통한\\s*)?(?:영어|한국어|일본어|중국어)(?:\\s*(?:능통|능력|회화|커뮤니케이션|구사\\s*능력|가능자?))?$"
    );
    private static final int MAX_ORIGINAL_SPELLING_LENGTH = 200;
    private static final int MAX_CANONICAL_NAME_LENGTH = 120;
    private static final int MAX_ALIAS_LENGTH = 150;
    private static final int MAX_NEW_COMPETENCY_LENGTH = 50;
    private static final int MAX_NEW_COMPETENCY_WORDS = 6;
    private static final int MIN_COMPOUND_SLASH_PARTS = 2;
    private static final int MAX_COMPOUND_SLASH_PARTS = 4;
    private static final Set<String> ATOMIC_SLASH_SKILLS = Set.of(
            "ci/cd",
            "ci / cd",
            "tcp/ip",
            "pl/sql",
            "ui/ux",
            "i/o"
    );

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
            List<ResolvedSkill> resolvedSkills = resolveOrCreateSkillsSafely(
                    item.skillName(),
                    item.originalSpelling(),
                    item.evidenceQuote(),
                    normalizedBody,
                    requestedType
            );
            if (resolvedSkills.isEmpty()) {
                log.debug("Rejected mismatched or invalid skill extraction: skillName='{}', originalSpelling='{}'",
                        item.skillName(), item.originalSpelling());
                continue;
            }
            for (ResolvedSkill resolved : resolvedSkills) {
                Skill skill = resolved.skill();
                RequirementKey key = new RequirementKey(skill.getId(), reqType);
                MergedAccumulator acc = grouped.computeIfAbsent(key, ignored -> new MergedAccumulator(skill, reqType));
                acc.addOriginalSpelling(resolved.originalSpelling());
                acc.addEvidenceQuote(item.evidenceQuote());
            }
        }

        // Drop redundant UNSPECIFIED rows when the same skill already has REQUIRED or PREFERRED in this posting.
        Set<Long> explicitSkillIds = new HashSet<>();
        for (RequirementKey key : grouped.keySet()) {
            if (key.requirementType() == RequirementType.REQUIRED
                    || key.requirementType() == RequirementType.PREFERRED) {
                explicitSkillIds.add(key.skillId());
            }
        }

        List<NormalizedRequirement> results = new ArrayList<>(grouped.size());
        for (MergedAccumulator acc : grouped.values()) {
            if (acc.requirementType == RequirementType.UNSPECIFIED
                    && explicitSkillIds.contains(acc.skill.getId())) {
                continue;
            }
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
        List<ResolvedSkill> resolved = resolveOrCreateSkillsSafely(
                rawSkillName, rawOriginalSpelling, evidenceQuote, normalizedBody, requestedType
        );
        return resolved.size() == 1 ? Optional.of(resolved.getFirst().skill()) : Optional.empty();
    }

    private List<ResolvedSkill> resolveOrCreateSkillsSafely(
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

        // 1a) Decompose compound slash-separated TECH_STACK tokens (e.g. "Beam/Spark", "Java/Kotlin")
        // BEFORE reusing a dynamically registered compound alias, while preserving atomic concepts (e.g. "CI/CD").
        if (requestedType == SkillItemType.TECH_STACK
                && originalDisplay.contains("/")
                && !ATOMIC_SLASH_SKILLS.contains(normalizedOriginalKey)) {
            boolean sameSkill = originalMatch.isPresent() && skillMatch.isPresent()
                    && originalMatch.get().getId().equals(skillMatch.get().getId());
            Optional<Skill> slashSkillCheck = sameSkill ? Optional.empty() : skillMatch;
            SlashSplitResult splitResult = trySplitCompoundSlash(originalDisplay, slashSkillCheck);
            if (splitResult.status() == SlashSplitStatus.MATCHED) {
                return splitResult.skills();
            }
            if (splitResult.status() == SlashSplitStatus.CONTRADICTORY) {
                return List.of();
            }
        }

        // Reject explicit contradiction between two known canonical skills (e.g. original="Java", skillName="Kubernetes").
        if (originalMatch.isPresent() && skillMatch.isPresent()
                && !originalMatch.get().getId().equals(skillMatch.get().getId())) {
            return List.of();
        }

        if (originalMatch.isPresent()) {
            Skill matched = originalMatch.get();
            if (isRejectedCompetencySkill(matched)) {
                return List.of();
            }
            return List.of(new ResolvedSkill(matched, originalDisplay));
        }

        // If originalSpelling is unknown in dictionary but skillName resolves to a known skill:
        // only trust skillName when skillName itself is grounded in quote/body (prevent poisoning).
        if (skillMatch.isPresent()) {
            Skill matched = skillMatch.get();
            if (isRejectedCompetencySkill(matched)) {
                return List.of();
            }
            String normQuote = groundingVerifier.normalizeForMatch(evidenceQuote);
            String normSkill = groundingVerifier.normalizeForMatch(skillDisplay);
            boolean skillGrounded = !normSkill.isEmpty()
                    && groundingVerifier.containsTermWithBoundaries(normQuote, normSkill)
                    && (normalizedBody.isEmpty() || groundingVerifier.containsTermWithBoundaries(normalizedBody, normSkill));
            return skillGrounded ? List.of(new ResolvedSkill(matched, originalDisplay)) : List.of();
        }

        // 2) Neither matched an existing alias: create/find canonical skill anchored on originalSpelling.
        String canonicalCandidate = stripVersionSuffix(originalDisplay);
        if (canonicalCandidate.isBlank()) {
            canonicalCandidate = originalDisplay;
        }
        canonicalCandidate = truncate(canonicalCandidate, MAX_CANONICAL_NAME_LENGTH);

        // Guard against sentence-like, degree, generic experience, comma-list, or language competencies.
        if (requestedType == SkillItemType.COMPETENCY && !isAcceptableCompetencyLabel(canonicalCandidate)) {
            return List.of();
        }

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
        return List.of(new ResolvedSkill(skill, originalDisplay));
    }

    private SlashSplitResult trySplitCompoundSlash(String originalDisplay, Optional<Skill> skillMatch) {
        String[] parts = originalDisplay.split("/", -1);
        if (parts.length < MIN_COMPOUND_SLASH_PARTS || parts.length > MAX_COMPOUND_SLASH_PARTS) {
            return SlashSplitResult.notApplicable();
        }
        List<ResolvedSkill> resolvedParts = new ArrayList<>(parts.length);
        Set<Long> resolvedIds = new HashSet<>();
        for (String part : parts) {
            String trimmed = part.trim();
            if (trimmed.isEmpty()) {
                return SlashSplitResult.notApplicable();
            }
            Optional<Skill> partSkill = findByAliasWithVersionFallback(normalizeAliasKey(trimmed));
            if (partSkill.isEmpty()) {
                return SlashSplitResult.notApplicable();
            }
            resolvedParts.add(new ResolvedSkill(partSkill.get(), trimmed));
            resolvedIds.add(partSkill.get().getId());
        }
        // Anti-poisoning: reject when skillName maps to a known canonical skill absent from the split parts.
        if (skillMatch.isPresent() && !resolvedIds.contains(skillMatch.get().getId())) {
            return SlashSplitResult.contradictory();
        }
        return SlashSplitResult.matched(resolvedParts);
    }

    private boolean isRejectedCompetencySkill(Skill skill) {
        return skill.getItemType() == SkillItemType.COMPETENCY
                && !isAcceptableCompetencyLabel(skill.getCanonicalName());
    }

    boolean isAcceptableCompetencyLabel(String candidate) {
        if (candidate == null || candidate.isBlank()) {
            return false;
        }
        String trimmed = candidate.trim();
        if (trimmed.length() > MAX_NEW_COMPETENCY_LENGTH) {
            return false;
        }
        if (trimmed.contains(",")) {
            return false;
        }
        String[] words = MULTI_WHITESPACE.split(trimmed);
        if (words.length > MAX_NEW_COMPETENCY_WORDS) {
            return false;
        }
        return !DEGREE_REQUIREMENT_PATTERN.matcher(trimmed).find()
                && !GENERIC_EXPERIENCE_PATTERN.matcher(trimmed).find()
                && !LANGUAGE_REQUIREMENT_PATTERN.matcher(trimmed).find();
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

    private enum SlashSplitStatus {
        MATCHED,
        CONTRADICTORY,
        NOT_APPLICABLE
    }

    private record SlashSplitResult(SlashSplitStatus status, List<ResolvedSkill> skills) {
        private static SlashSplitResult matched(List<ResolvedSkill> skills) {
            return new SlashSplitResult(SlashSplitStatus.MATCHED, skills);
        }

        private static SlashSplitResult contradictory() {
            return new SlashSplitResult(SlashSplitStatus.CONTRADICTORY, List.of());
        }

        private static SlashSplitResult notApplicable() {
            return new SlashSplitResult(SlashSplitStatus.NOT_APPLICABLE, List.of());
        }
    }

    private record ResolvedSkill(Skill skill, String originalSpelling) {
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
