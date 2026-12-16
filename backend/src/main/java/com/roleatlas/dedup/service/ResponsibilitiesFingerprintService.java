package com.roleatlas.dedup.service;

import com.roleatlas.common.TextHashUtils;
import org.springframework.stereotype.Service;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class ResponsibilitiesFingerprintService {

    private static final int TOKEN_HASH_HEX_LENGTH = 16;
    private static final int MIN_SECTION_TOKENS = 5;

    private static final Pattern RESPONSIBILITIES_HEADING = Pattern.compile(
            "(?i)^\\s*(?:[\\[\\(#\\-*•·]+\\s*)?(?:주요\\s*업무|담당\\s*업무|업무\\s*내용|할\\s*일|이런\\s*일을|이런\\s*문제를|"
                    + "(?:core\\s+|key\\s+)?responsibilities|what\\s+you(?:'ll|\\s+will)\\s+(?:do|be\\s+doing)|"
                    + "the\\s+impact\\s+you|about\\s+the\\s+role|research\\s+focus|in\\s+this\\s+role)"
                    + ".*$"
    );

    private static final Pattern NEXT_SECTION_HEADING = Pattern.compile(
            "(?i)^\\s*(?:[\\[\\(#\\-*•·]+\\s*)?(?:자격\\s*요건|필수\\s*요건|필수\\s*사항|지원\\s*자격|지원\\s*요건|"
                    + "우대\\s*사항|우대\\s*조건|플러스\\s*요건|이런\\s*분과|이런\\s*분을|이런\\s*분이면|더\\s*좋아요|"
                    + "전형\\s*절차|합류\\s*여정|혜택|복리\\s*후생|근무\\s*환경|참고\\s*사항|안내\\s*사항|"
                    + "(?:minimum\\s+|basic\\s+|preferred\\s+)?qualifications|requirements|what\\s+we(?:'re|\\s+are)\\s+looking\\s+for|"
                    + "what\\s+we\\s+require|who\\s+you\\s+are|what\\s+you(?:'ll|\\s+will)\\s+bring|"
                    + "nice\\s+to\\s+have|bonus|benefits|compensation|why\\s+join|about\\s+us|equal\\s+opportunity)"
                    + ".*$"
    );

    private static final Pattern TOKEN_PATTERN = Pattern.compile("[a-z0-9가-힣+#._-]{2,}");

    private static final Set<String> STOPWORDS = Set.of(
            "the", "and", "for", "with", "are", "you", "our", "will", "that", "this",
            "from", "have", "your", "into", "across", "within", "work", "working", "team",
            "있는", "하는", "위한", "대한", "통해", "기반", "있습니다", "합니다", "합니다.", "해요"
    );

    public String extractResponsibilitiesText(String cleanedText) {
        if (cleanedText == null || cleanedText.isBlank()) {
            return "";
        }
        String[] lines = cleanedText.split("\\R");
        StringBuilder section = new StringBuilder();
        boolean inSection = false;

        for (String line : lines) {
            String trimmed = line.trim();
            if (trimmed.isEmpty()) {
                continue;
            }
            if (!inSection && isHeadingLength(trimmed) && RESPONSIBILITIES_HEADING.matcher(trimmed).matches()) {
                inSection = true;
                continue;
            }
            if (inSection) {
                if (isHeadingLength(trimmed) && NEXT_SECTION_HEADING.matcher(trimmed).matches()) {
                    break;
                }
                section.append(trimmed).append('\n');
            }
        }

        String extracted = section.toString().trim();
        if (tokenize(extracted).size() >= MIN_SECTION_TOKENS) {
            return extracted;
        }
        return cleanedText;
    }

    public Set<String> tokenize(String text) {
        if (text == null || text.isBlank()) {
            return Collections.emptySet();
        }
        String lower = text.toLowerCase(Locale.ROOT);
        Matcher matcher = TOKEN_PATTERN.matcher(lower);
        Set<String> tokens = new HashSet<>();
        while (matcher.find()) {
            String token = trimEdgePunctuation(matcher.group());
            if (token.length() >= 2 && !STOPWORDS.contains(token)) {
                tokens.add(token);
            }
        }
        return tokens;
    }

    public String buildFingerprint(String cleanedText) {
        String sourceText = extractResponsibilitiesText(cleanedText);
        Set<String> tokens = tokenize(sourceText);
        return buildFingerprintFromTokens(tokens);
    }

    public String buildFingerprintFromTokens(Set<String> tokens) {
        if (tokens == null || tokens.isEmpty()) {
            return "";
        }
        TreeSet<String> hashed = new TreeSet<>();
        for (String token : tokens) {
            if (token != null && !token.isBlank()) {
                hashed.add(TextHashUtils.shortSha256Hex(token.toLowerCase(Locale.ROOT), TOKEN_HASH_HEX_LENGTH));
            }
        }
        return String.join(",", hashed);
    }

    public double jaccardSimilarity(String fingerprintA, String fingerprintB) {
        Set<String> setA = parseFingerprint(fingerprintA);
        Set<String> setB = parseFingerprint(fingerprintB);
        return jaccardSimilarity(setA, setB);
    }

    public double jaccardSimilarity(Set<String> setA, Set<String> setB) {
        if (setA == null || setB == null || setA.isEmpty() || setB.isEmpty()) {
            return 0.0;
        }
        int intersection = 0;
        Set<String> smaller = setA.size() <= setB.size() ? setA : setB;
        Set<String> larger = setA.size() <= setB.size() ? setB : setA;
        for (String token : smaller) {
            if (larger.contains(token)) {
                intersection++;
            }
        }
        int union = setA.size() + setB.size() - intersection;
        if (union == 0) {
            return 0.0;
        }
        return (double) intersection / (double) union;
    }

    private Set<String> parseFingerprint(String fingerprint) {
        if (fingerprint == null || fingerprint.isBlank()) {
            return Collections.emptySet();
        }
        return Arrays.stream(fingerprint.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .collect(Collectors.toSet());
    }

    private boolean isHeadingLength(String line) {
        return line.length() <= 80;
    }

    private String trimEdgePunctuation(String token) {
        int start = 0;
        int end = token.length();
        while (start < end && isEdgePunct(token.charAt(start))) {
            start++;
        }
        while (end > start && isEdgePunct(token.charAt(end - 1))) {
            end--;
        }
        return token.substring(start, end);
    }

    private boolean isEdgePunct(char c) {
        return c == '.' || c == '-' || c == '_';
    }
}
