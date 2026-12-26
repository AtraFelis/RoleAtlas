package com.roleatlas.api.service;

import com.roleatlas.api.dto.PersonalGapResponse.TipSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.yaml.snakeyaml.LoaderOptions;
import org.yaml.snakeyaml.Yaml;
import org.yaml.snakeyaml.constructor.SafeConstructor;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Component
public class SkillLearningGuideCatalog {

    private static final Logger log = LoggerFactory.getLogger(SkillLearningGuideCatalog.class);
    private static final String RESOURCE_PATH = "skill-learning-guides.yml";

    private final Map<String, String> curatedByNormalizedName;

    public SkillLearningGuideCatalog() {
        this.curatedByNormalizedName = loadCuratedGuides();
    }

    public ResolvedTip resolveTip(
            String canonicalName,
            String roleName,
            BigDecimal appearancePct,
            List<String> coSkillNames
    ) {
        String normalized = normalizeKey(canonicalName);
        String curated = curatedByNormalizedName.get(normalized);
        if (curated != null && !curated.isBlank()) {
            return new ResolvedTip(curated, TipSource.CURATED);
        }

        String pctText = formatPct(appearancePct);
        List<String> safeCoSkills = coSkillNames == null
                ? List.of()
                : coSkillNames.stream()
                        .filter(name -> name != null && !name.isBlank())
                        .map(String::trim)
                        .toList();

        String fallbackTip;
        if (!safeCoSkills.isEmpty()) {
            fallbackTip = "%s은(는) %s 공고의 %s%%에서 요구되며 %s와 함께 자주 등장합니다. 근거 공고의 자격 요건을 확인해 실습 범위를 잡아 보세요."
                    .formatted(canonicalName, roleName, pctText, String.join(", ", safeCoSkills));
        } else {
            fallbackTip = "%s은(는) %s 공고의 %s%%에서 요구됩니다. 근거 공고의 자격 요건을 확인해 실습 범위를 잡아 보세요."
                    .formatted(canonicalName, roleName, pctText);
        }
        return new ResolvedTip(fallbackTip, TipSource.RULE_FALLBACK);
    }

    public int curatedCount() {
        return curatedByNormalizedName.size();
    }

    private Map<String, String> loadCuratedGuides() {
        ClassPathResource resource = new ClassPathResource(RESOURCE_PATH);
        if (!resource.exists()) {
            log.warn("Curated learning guide resource not found on classpath: {}", RESOURCE_PATH);
            return Map.of();
        }

        Yaml yaml = new Yaml(new SafeConstructor(new LoaderOptions()));
        try (InputStream inputStream = resource.getInputStream()) {
            Object loaded = yaml.load(inputStream);
            if (!(loaded instanceof Map<?, ?> root)) {
                return Map.of();
            }
            Object guidesObj = root.get("guides");
            if (!(guidesObj instanceof Map<?, ?> guidesMap)) {
                return Map.of();
            }

            Map<String, String> result = new LinkedHashMap<>();
            for (Map.Entry<?, ?> entry : guidesMap.entrySet()) {
                if (entry.getKey() == null || entry.getValue() == null) {
                    continue;
                }
                String key = normalizeKey(entry.getKey().toString());
                String tip = entry.getValue().toString().trim();
                if (!key.isEmpty() && !tip.isEmpty()) {
                    result.put(key, tip);
                }
            }
            return Collections.unmodifiableMap(result);
        } catch (IOException ex) {
            log.warn("Failed to read curated learning guide resource: {}", RESOURCE_PATH, ex);
            return Map.of();
        }
    }

    private static String normalizeKey(String raw) {
        if (raw == null) {
            return "";
        }
        return raw.trim().toLowerCase(Locale.ROOT);
    }

    private static String formatPct(BigDecimal value) {
        if (value == null) {
            return "0";
        }
        BigDecimal normalized = value.stripTrailingZeros();
        if (normalized.scale() < 0) {
            normalized = normalized.setScale(0);
        }
        return normalized.toPlainString();
    }

    public record ResolvedTip(String actionTip, TipSource tipSource) {
    }
}
