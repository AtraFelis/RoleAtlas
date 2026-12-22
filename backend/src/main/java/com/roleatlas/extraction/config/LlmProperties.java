package com.roleatlas.extraction.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;
import java.util.Locale;
import java.util.Set;

@ConfigurationProperties(prefix = "roleatlas.llm")
public record LlmProperties(
        String provider,
        long requestDelayMs,
        long timeoutMs,
        int rpmMaxRetries,
        List<Long> rpmBackoffMs,
        int schemaMaxRetries,
        int maxEvidenceSnippetLength,
        String googleGenaiBaseUrl
) {
    private static final Set<String> SUPPORTED_PROVIDERS = Set.of(
            "google-genai", "openai", "anthropic", "ollama", "none"
    );

    public LlmProperties {
        if (provider == null || provider.isBlank()) {
            provider = "none";
        } else {
            if (!provider.equals(provider.trim())) {
                throw new IllegalArgumentException(
                        "roleatlas.llm.provider must not contain leading or trailing whitespace: '" + provider + "'"
                );
            }
            provider = provider.toLowerCase(Locale.ROOT);
        }
        if (!SUPPORTED_PROVIDERS.contains(provider)) {
            throw new IllegalArgumentException(
                    "Unsupported roleatlas.llm.provider: " + provider
                            + ". Allowed values: " + SUPPORTED_PROVIDERS
            );
        }
        if (requestDelayMs < 0) {
            throw new IllegalArgumentException("roleatlas.llm.request-delay-ms must be >= 0");
        }
        if (timeoutMs <= 0) {
            timeoutMs = 60_000L;
        }
        if (rpmMaxRetries < 0) {
            rpmMaxRetries = 2;
        }
        rpmBackoffMs = (rpmBackoffMs == null || rpmBackoffMs.isEmpty())
                ? List.of(5_000L, 15_000L)
                : List.copyOf(rpmBackoffMs);
        if (schemaMaxRetries < 0) {
            schemaMaxRetries = 1;
        }
        if (maxEvidenceSnippetLength <= 0) {
            maxEvidenceSnippetLength = 200;
        }
        googleGenaiBaseUrl = googleGenaiBaseUrl == null ? "" : googleGenaiBaseUrl.trim();
    }

    public boolean isEnabled() {
        return !"none".equals(provider);
    }

    public long backoffMillisForAttempt(int retryIndex) {
        if (retryIndex < 0) {
            return rpmBackoffMs.getFirst();
        }
        int idx = Math.min(retryIndex, rpmBackoffMs.size() - 1);
        return Math.max(0L, rpmBackoffMs.get(idx));
    }
}
