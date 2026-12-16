package com.roleatlas.dedup.service;

import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

class ResponsibilitiesFingerprintServiceTest {

    private final ResponsibilitiesFingerprintService service = new ResponsibilitiesFingerprintService();

    @Test
    void extractsOnlyResponsibilitiesSectionAndStoresHashedTokensWithoutRawText() {
        String body = """
                회사 소개
                RoleAtlas는 채용 데이터를 분석합니다.
                주요 업무
                - 대용량 결제 API 서버 설계 및 안정적 운영
                - Kafka 기반 이벤트 파이프라인 구축과 장애 대응
                자격 요건
                - Java 17 및 Spring Boot 실무 경험 3년 이상
                """;

        String section = service.extractResponsibilitiesText(body);
        assertThat(section).contains("대용량 결제 API 서버 설계");
        assertThat(section).doesNotContain("Java 17");
        assertThat(section).doesNotContain("회사 소개");

        String fingerprint = service.buildFingerprint(body);
        assertThat(fingerprint).isNotBlank();
        assertThat(fingerprint).doesNotContain("결제");
        assertThat(fingerprint).doesNotContain("kafka");
        assertThat(fingerprint).doesNotContain("api");
    }

    @Test
    void enforcesExactJaccardBoundaryAt079And080() {
        // Exact 0.79 boundary: 79 shared tokens, 11 only in A, 10 only in B -> |A ∩ B| = 79, |A ∪ B| = 100
        Set<String> setA79 = new HashSet<>();
        Set<String> setB79 = new HashSet<>();
        for (int i = 0; i < 79; i++) {
            String token = "shared_token_" + i;
            setA79.add(token);
            setB79.add(token);
        }
        for (int i = 0; i < 11; i++) {
            setA79.add("only_a_" + i);
        }
        for (int i = 0; i < 10; i++) {
            setB79.add("only_b_" + i);
        }

        String fpA79 = service.buildFingerprintFromTokens(setA79);
        String fpB79 = service.buildFingerprintFromTokens(setB79);
        double sim79 = service.jaccardSimilarity(fpA79, fpB79);
        assertThat(sim79).isCloseTo(0.79, within(1e-9));
        assertThat(sim79).isLessThan(0.80);

        // Exact 0.80 boundary: 80 shared tokens, 10 only in A, 10 only in B -> |A ∩ B| = 80, |A ∪ B| = 100
        Set<String> setA80 = new HashSet<>();
        Set<String> setB80 = new HashSet<>();
        for (int i = 0; i < 80; i++) {
            String token = "shared_token_" + i;
            setA80.add(token);
            setB80.add(token);
        }
        for (int i = 0; i < 10; i++) {
            setA80.add("only_a_" + i);
            setB80.add("only_b_" + i);
        }

        String fpA80 = service.buildFingerprintFromTokens(setA80);
        String fpB80 = service.buildFingerprintFromTokens(setB80);
        double sim80 = service.jaccardSimilarity(fpA80, fpB80);
        assertThat(sim80).isCloseTo(0.80, within(1e-9));
        assertThat(sim80).isGreaterThanOrEqualTo(0.80);
    }
}
