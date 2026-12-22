package com.roleatlas.extraction.service;

import com.anthropic.errors.AnthropicServiceException;
import com.google.genai.errors.ApiException;
import com.openai.errors.OpenAIServiceException;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpStatusCodeException;

import java.time.Duration;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Component
public class RateLimitClassifier {

    private static final Duration MAX_RETRY_AFTER = Duration.ofSeconds(60);

    private static final Pattern RPD_PATTERN = Pattern.compile(
            "(?i)perday|per_day|per\\s+day|generaterequestsperday|requestsperday|\\bdaily\\b|\\brpd\\b"
                    + "|insufficient_quota|quota\\s+exceeded\\s+for\\s+quota\\s+metric|credit\\s+balance|billing"
    );

    private static final Pattern HTTP_429_MESSAGE_PATTERN = Pattern.compile(
            "(?i)\\b429\\b|too\\s+many\\s+requests|resource_exhausted|rate[\\s_-]?limit"
    );

    private static final Pattern RETRY_DELAY_SECONDS_PATTERN = Pattern.compile(
            "(?i)\"?retryDelay\"?\\s*[:=]\\s*\"?(\\d+(?:\\.\\d+)?)s\"?"
    );

    public Classification classify(Throwable throwable) {
        if (throwable == null) {
            return Classification.none();
        }
        Set<Throwable> visited = Collections.newSetFromMap(new IdentityHashMap<>());
        return classifyRecursive(throwable, visited);
    }

    private Classification classifyRecursive(Throwable t, Set<Throwable> visited) {
        if (t == null || !visited.add(t)) {
            return Classification.none();
        }

        Classification direct = classifySingle(t);
        if (direct.kind() != Kind.NONE) {
            return direct;
        }

        Classification fromCause = classifyRecursive(t.getCause(), visited);
        if (fromCause.kind() != Kind.NONE) {
            return fromCause;
        }

        for (Throwable suppressed : t.getSuppressed()) {
            Classification fromSuppressed = classifyRecursive(suppressed, visited);
            if (fromSuppressed.kind() != Kind.NONE) {
                return fromSuppressed;
            }
        }
        return Classification.none();
    }

    private Classification classifySingle(Throwable t) {
        // 1) Google GenAI Java SDK
        if (t instanceof ApiException apiEx) {
            String combined = safeJoin(apiEx.status(), apiEx.message());
            if (apiEx.code() == 429 || containsIgnoreCase(combined, "RESOURCE_EXHAUSTED")) {
                return buildRateLimitResult(combined, extractRetryDelayFromMessage(combined));
            }
        }

        // 2) OpenAI Java SDK
        if (t instanceof OpenAIServiceException openAiEx) {
            if (openAiEx.statusCode() == 429 || t instanceof com.openai.errors.RateLimitException) {
                Optional<Duration> retryAfter = extractRetryAfterFromOpenAi(openAiEx);
                String combined = safeJoin(
                        openAiEx.code().orElse(""),
                        openAiEx.type().orElse(""),
                        openAiEx.getMessage()
                );
                return buildRateLimitResult(combined, retryAfter);
            }
        }

        // 3) Anthropic Java SDK
        if (t instanceof AnthropicServiceException anthropicEx) {
            if (anthropicEx.statusCode() == 429 || t instanceof com.anthropic.errors.RateLimitException) {
                Optional<Duration> retryAfter = extractRetryAfterFromAnthropic(anthropicEx);
                String combined = safeJoin(
                        anthropicEx.errorCode().orElse(""),
                        anthropicEx.apiMessage().orElse(""),
                        anthropicEx.getMessage()
                );
                return buildRateLimitResult(combined, retryAfter);
            }
        }

        // 4) Spring HTTP client / Spring AI RestClient exceptions (e.g. Ollama)
        if (t instanceof HttpStatusCodeException httpEx) {
            if (httpEx.getStatusCode().value() == 429) {
                Optional<Duration> retryAfter = Optional.empty();
                if (httpEx.getResponseHeaders() != null) {
                    retryAfter = parseRetryAfterHeader(httpEx.getResponseHeaders().getFirst("Retry-After"));
                }
                String combined = safeJoin(httpEx.getMessage(), httpEx.getResponseBodyAsString());
                return buildRateLimitResult(combined, retryAfter);
            }
        }

        // 5) Fallback message check for Spring AI NonTransientAiException / wrapped 429s
        String message = t.getMessage();
        if (message != null && HTTP_429_MESSAGE_PATTERN.matcher(message).find()) {
            return buildRateLimitResult(message, extractRetryDelayFromMessage(message));
        }

        return Classification.none();
    }

    private Classification buildRateLimitResult(String message, Optional<Duration> retryAfter) {
        String sanitized = sanitizeReason(message);
        if (message != null && RPD_PATTERN.matcher(message).find()) {
            return Classification.rpdExhausted(sanitized);
        }
        return Classification.rpmRetryable(retryAfter, sanitized);
    }

    private Optional<Duration> extractRetryAfterFromOpenAi(OpenAIServiceException ex) {
        try {
            List<String> values = ex.headers().values("Retry-After");
            if (values != null && !values.isEmpty()) {
                return parseRetryAfterHeader(values.getFirst());
            }
        } catch (RuntimeException ignored) {
            // Fall through to message inspection.
        }
        return extractRetryDelayFromMessage(ex.getMessage());
    }

    private Optional<Duration> extractRetryAfterFromAnthropic(AnthropicServiceException ex) {
        try {
            List<String> values = ex.headers().values("Retry-After");
            if (values != null && !values.isEmpty()) {
                return parseRetryAfterHeader(values.getFirst());
            }
        } catch (RuntimeException ignored) {
            // Fall through to message inspection.
        }
        return extractRetryDelayFromMessage(ex.getMessage());
    }

    private Optional<Duration> extractRetryDelayFromMessage(String message) {
        if (message == null || message.isBlank()) {
            return Optional.empty();
        }
        Matcher matcher = RETRY_DELAY_SECONDS_PATTERN.matcher(message);
        if (matcher.find()) {
            try {
                double seconds = Double.parseDouble(matcher.group(1));
                return Optional.of(clampDuration(Duration.ofMillis((long) Math.ceil(seconds * 1000.0))));
            } catch (NumberFormatException ignored) {
                return Optional.empty();
            }
        }
        return Optional.empty();
    }

    Optional<Duration> parseRetryAfterHeader(String rawHeader) {
        if (rawHeader == null || rawHeader.isBlank()) {
            return Optional.empty();
        }
        String trimmed = rawHeader.trim();
        try {
            long seconds = Long.parseLong(trimmed);
            if (seconds < 0) {
                return Optional.empty();
            }
            return Optional.of(clampDuration(Duration.ofSeconds(seconds)));
        } catch (NumberFormatException ignored) {
            return Optional.empty();
        }
    }

    private Duration clampDuration(Duration duration) {
        if (duration.isNegative()) {
            return Duration.ZERO;
        }
        return duration.compareTo(MAX_RETRY_AFTER) > 0 ? MAX_RETRY_AFTER : duration;
    }

    private String sanitizeReason(String raw) {
        if (raw == null || raw.isBlank()) {
            return "HTTP 429 rate limit exceeded";
        }
        String collapsed = raw.replaceAll("\\s+", " ").trim();
        return collapsed.length() <= 450 ? collapsed : collapsed.substring(0, 450);
    }

    private boolean containsIgnoreCase(String value, String needle) {
        return value != null && value.toUpperCase(Locale.ROOT).contains(needle.toUpperCase(Locale.ROOT));
    }

    private String safeJoin(String... parts) {
        StringBuilder sb = new StringBuilder();
        for (String part : parts) {
            if (part != null && !part.isBlank()) {
                if (!sb.isEmpty()) {
                    sb.append(" | ");
                }
                sb.append(part);
            }
        }
        return sb.toString();
    }

    public enum Kind {
        NONE,
        RPM_RETRYABLE,
        RPD_EXHAUSTED
    }

    public record Classification(Kind kind, Optional<Duration> retryAfter, String reason) {
        public static Classification none() {
            return new Classification(Kind.NONE, Optional.empty(), null);
        }

        public static Classification rpmRetryable(Optional<Duration> retryAfter, String reason) {
            return new Classification(Kind.RPM_RETRYABLE, retryAfter, reason);
        }

        public static Classification rpdExhausted(String reason) {
            return new Classification(Kind.RPD_EXHAUSTED, Optional.empty(), reason);
        }
    }
}
