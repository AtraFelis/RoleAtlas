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
    private static final Pattern TRAILING_PUNCT = Pattern.compile("[.,;:!?()\\[\\]{}]+");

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
        List<ExtractedRequirementItem> verified = new ArrayList<>();

        for (ExtractedRequirementItem item : items) {
            if (isGrounded(item, normalizedBody)) {
                verified.add(item);
            }
        }
        return verified;
    }

    public boolean isGrounded(ExtractedRequirementItem item, String normalizedBody) {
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

        String normalizedOriginal = normalizeForMatch(item.originalSpelling());
        String normalizedSkill = normalizeForMatch(item.skillName());

        boolean originalPresent = !normalizedOriginal.isEmpty() && normalizedBody.contains(normalizedOriginal);
        boolean skillPresent = !normalizedSkill.isEmpty() && normalizedBody.contains(normalizedSkill);
        if (!originalPresent && !skillPresent) {
            return false;
        }

        // Ensure the cited term actually appears inside the cited evidence quote as well.
        boolean originalInQuote = !normalizedOriginal.isEmpty() && normalizedQuote.contains(normalizedOriginal);
        boolean skillInQuote = !normalizedSkill.isEmpty() && normalizedQuote.contains(normalizedSkill);
        return originalInQuote || skillInQuote;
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
        return TRAILING_PUNCT.matcher(collapsed).replaceAll(" ").replaceAll("\\s+", " ").trim();
    }

    private boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
