package com.roleatlas.extraction.service;

import com.roleatlas.extraction.dto.ExtractedRequirementItem;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

@Component
public class GroundingVerifier {

    private static final Pattern WHITESPACE_AND_BULLETS = Pattern.compile("[\\s•·▪◦●\\-*_>`\"'“”‘’]+");
    // Strip punctuation except technical symbol characters (+, #, .) preserved inside tokens like C++, C#, Node.js.
    private static final Pattern NON_TECH_PUNCT = Pattern.compile("[,;:!?()\\[\\]{}]+");
    private static final Pattern EDGE_DOT = Pattern.compile("(?:^\\.+|\\.+$)");
    private static final Pattern SENTENCE_SPLIT = Pattern.compile("[\\r\\n]+|(?<=[.!?])\\s+");

    private static final Pattern TEAM_INTRO_PATTERN = Pattern.compile(
            "(?i)(?:저희|우리)\\s*(?:팀|회사|조직|파트|스쿼드)(?:은|는|이|에서).*(?:운영|사용|활용|구축|채택)(?:합니다|하고\\s*있습니다|중입니다|중이에요|해요)"
                    + "|\\b(?:our\\s+team|our\\s+company|we)\\s+(?:currently\\s+)?(?:use|uses|run|runs|operate|operates|leverage|leverages)\\b"
    );

    private static final Pattern REQUIREMENT_CONTEXT_CUE = Pattern.compile(
            "(?i)자격|요건|필수|우대|경험|능력|보유|가능|지식|이해|능숙|익숙|잘\\s*다루|역량"
                    + "|required|preferred|qualification|experience|proficient|proficiency|familiar|familiarity|bonus|plus|must\\s+have|nice\\s+to\\s+have|ability\\s+to|strong\\s+knowledge"
    );

    public List<ExtractedRequirementItem> verifyAll(List<ExtractedRequirementItem> items, String maskedBody) {
        if (items == null || items.isEmpty() || maskedBody == null || maskedBody.isBlank()) {
            return List.of();
        }
        String normalizedBody = normalizeForMatch(maskedBody);
        String[] rawSentences = SENTENCE_SPLIT.split(maskedBody);
        List<ExtractedRequirementItem> verified = new ArrayList<>();

        for (ExtractedRequirementItem item : items) {
            if (isGrounded(item, normalizedBody, rawSentences)) {
                verified.add(item);
            }
        }
        return verified;
    }

    public boolean isGrounded(ExtractedRequirementItem item, String normalizedBody) {
        return isGrounded(item, normalizedBody, new String[0]);
    }

    private boolean isGrounded(ExtractedRequirementItem item, String normalizedBody, String[] rawSentences) {
        if (item == null || normalizedBody == null || normalizedBody.isBlank()) {
            return false;
        }
        if (Boolean.FALSE.equals(item.requirementContext())) {
            return false;
        }
        if (isBlank(item.skillName()) || isBlank(item.originalSpelling()) || isBlank(item.evidenceQuote())) {
            return false;
        }

        String quoteRaw = item.evidenceQuote().trim();
        if (isTeamOrCompanyIntroOnly(quoteRaw)) {
            return false;
        }

        String normalizedQuote = normalizeForMatch(quoteRaw);
        if (normalizedQuote.isEmpty() || !normalizedBody.contains(normalizedQuote)) {
            return false;
        }

        // Check surrounding sentence(s) in raw body so a short quote like "Kubernetes"
        // cannot bypass the team-intro filter when the containing sentence is purely descriptive.
        if (rawSentences.length > 0 && allContainingSentencesAreTeamIntro(normalizedQuote, rawSentences)) {
            return false;
        }

        String normalizedOriginal = normalizeForMatch(item.originalSpelling());
        if (normalizedOriginal.isEmpty()) {
            return false;
        }

        // Ground the verbatim originalSpelling with boundary checks in both the body and the evidence quote.
        // Prevents substring false positives like "Java" matching "JavaScript" or "C" matching "C++".
        return containsTermWithBoundaries(normalizedBody, normalizedOriginal)
                && containsTermWithBoundaries(normalizedQuote, normalizedOriginal);
    }

    public boolean containsTermWithBoundaries(String normalizedHaystack, String normalizedNeedle) {
        if (normalizedHaystack == null || normalizedNeedle == null
                || normalizedHaystack.isEmpty() || normalizedNeedle.isEmpty()) {
            return false;
        }
        int fromIndex = 0;
        while (fromIndex <= normalizedHaystack.length() - normalizedNeedle.length()) {
            int idx = normalizedHaystack.indexOf(normalizedNeedle, fromIndex);
            if (idx < 0) {
                return false;
            }
            boolean leftOk = isLeftBoundary(normalizedHaystack, normalizedNeedle, idx);
            boolean rightOk = isRightBoundary(normalizedHaystack, normalizedNeedle, idx + normalizedNeedle.length());
            if (leftOk && rightOk) {
                return true;
            }
            fromIndex = idx + 1;
        }
        return false;
    }

    private boolean isLeftBoundary(String haystack, String needle, int startIdx) {
        if (startIdx == 0 || !isAsciiWordChar(needle.charAt(0))) {
            return true;
        }
        char prev = haystack.charAt(startIdx - 1);
        return !isAsciiWordChar(prev);
    }

    private boolean isRightBoundary(String haystack, String needle, int endIdx) {
        if (endIdx >= haystack.length() || !isAsciiWordChar(needle.charAt(needle.length() - 1))) {
            return true;
        }
        char next = haystack.charAt(endIdx);
        // Reject "java" in "javascript" and "c" in "c++"/"c#"; allow Korean particles like "java를", "java경험".
        return !isAsciiWordChar(next) && next != '+' && next != '#';
    }

    private boolean isAsciiWordChar(char c) {
        return (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_';
    }

    private boolean allContainingSentencesAreTeamIntro(String normalizedQuote, String[] rawSentences) {
        int matchedSentences = 0;
        int teamIntroSentences = 0;
        for (String sentence : rawSentences) {
            if (sentence == null || sentence.isBlank()) {
                continue;
            }
            String normSentence = normalizeForMatch(sentence);
            if (containsTermWithBoundaries(normSentence, normalizedQuote) || normSentence.contains(normalizedQuote)) {
                matchedSentences++;
                if (isTeamOrCompanyIntroOnly(sentence)) {
                    teamIntroSentences++;
                }
            }
        }
        return matchedSentences > 0 && matchedSentences == teamIntroSentences;
    }

    public boolean isTeamOrCompanyIntroOnly(String quote) {
        if (quote == null || quote.isBlank()) {
            return false;
        }
        return TEAM_INTRO_PATTERN.matcher(quote).find()
                && !REQUIREMENT_CONTEXT_CUE.matcher(quote).find();
    }

    String normalizeForMatch(String text) {
        if (text == null || text.isBlank()) {
            return "";
        }
        String lower = text.toLowerCase(Locale.ROOT);
        String collapsed = WHITESPACE_AND_BULLETS.matcher(lower).replaceAll(" ");
        String stripped = NON_TECH_PUNCT.matcher(collapsed).replaceAll(" ").replaceAll("\\s+", " ").trim();
        String[] tokens = stripped.split(" ");
        StringBuilder sb = new StringBuilder();
        for (String token : tokens) {
            String cleaned = EDGE_DOT.matcher(token).replaceAll("");
            if (!cleaned.isEmpty()) {
                if (!sb.isEmpty()) {
                    sb.append(' ');
                }
                sb.append(cleaned);
            }
        }
        return sb.toString();
    }

    private boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
