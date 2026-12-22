package com.roleatlas.extraction.service;

import com.google.genai.errors.ApiException;
import org.junit.jupiter.api.Test;
import org.springframework.ai.retry.NonTransientAiException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.HttpClientErrorException;

import java.nio.charset.StandardCharsets;
import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;

class RateLimitClassifierTest {

    private final RateLimitClassifier classifier = new RateLimitClassifier();

    @Test
    void distinguishesGoogleGenAiRpdVsRpm() {
        ApiException rpdEx = new ApiException(
                429,
                "RESOURCE_EXHAUSTED",
                "Quota exceeded for quota metric 'GenerateRequestsPerDayPerProjectPerModel-FreeTier'"
        );
        RateLimitClassifier.Classification rpd = classifier.classify(new RuntimeException("wrapper", rpdEx));
        assertThat(rpd.kind()).isEqualTo(RateLimitClassifier.Kind.RPD_EXHAUSTED);

        ApiException rpmEx = new ApiException(
                429,
                "RESOURCE_EXHAUSTED",
                "Rate limit exceeded: requests per minute. {\"retryDelay\": \"7s\"}"
        );
        RateLimitClassifier.Classification rpm = classifier.classify(rpmEx);
        assertThat(rpm.kind()).isEqualTo(RateLimitClassifier.Kind.RPM_RETRYABLE);
        assertThat(rpm.retryAfter()).contains(Duration.ofSeconds(7));

        // Regression: Google RPM metric also uses "Quota exceeded for quota metric ..." wording.
        ApiException googleRpmQuotaEx = new ApiException(
                429,
                "RESOURCE_EXHAUSTED",
                "Quota exceeded for quota metric 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier'"
        );
        assertThat(classifier.classify(googleRpmQuotaEx).kind())
                .isEqualTo(RateLimitClassifier.Kind.RPM_RETRYABLE);
    }

    @Test
    void parsesRetryAfterHeaderOnSpringHttp429AndDetectsInsufficientQuota() {
        HttpHeaders headers = new HttpHeaders();
        headers.add("Retry-After", "12");
        HttpClientErrorException http429 = HttpClientErrorException.create(
                HttpStatus.TOO_MANY_REQUESTS,
                "Too Many Requests",
                headers,
                "{\"error\":{\"code\":\"rate_limit_exceeded\"}}".getBytes(StandardCharsets.UTF_8),
                StandardCharsets.UTF_8
        );
        RateLimitClassifier.Classification rpm = classifier.classify(http429);
        assertThat(rpm.kind()).isEqualTo(RateLimitClassifier.Kind.RPM_RETRYABLE);
        assertThat(rpm.retryAfter()).contains(Duration.ofSeconds(12));

        NonTransientAiException quotaEx = new NonTransientAiException(
                "HTTP 429 - {\"error\":{\"code\":\"insufficient_quota\",\"message\":\"daily limit reached\"}}"
        );
        assertThat(classifier.classify(quotaEx).kind()).isEqualTo(RateLimitClassifier.Kind.RPD_EXHAUSTED);
    }

    @Test
    void returnsNoneForNonRateLimitErrors() {
        assertThat(classifier.classify(new IllegalArgumentException("JSON parse failed")).kind())
                .isEqualTo(RateLimitClassifier.Kind.NONE);
    }
}
