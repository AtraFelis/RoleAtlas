package com.roleatlas.extraction.service;

import com.roleatlas.extraction.dto.ExtractedRequirementItem;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class GroundingVerifierTest {

    private final GroundingVerifier verifier = new GroundingVerifier();

    @Test
    void acceptsGroundedRequirementsAndRejectsHallucinationsAndTeamIntros() {
        String body = """
                자격 요건:
                - Java 17 및 Spring Boot 경험
                우대 사항:
                - Docker 기반 CI/CD 경험
                팀 소개:
                저희 팀은 Kubernetes를 운영합니다.
                Our team uses GraphQL internally.
                """;

        List<ExtractedRequirementItem> candidates = List.of(
                new ExtractedRequirementItem("TECH_STACK", "REQUIRED", "Java", "Java 17", "Java 17 및 Spring Boot 경험", true),
                new ExtractedRequirementItem("TECH_STACK", "PREFERRED", "Docker", "Docker", "Docker 기반 CI/CD 경험", true),
                // Hallucination: not in body at all
                new ExtractedRequirementItem("TECH_STACK", "REQUIRED", "Kafka", "Kafka", "Kafka 운영 경험", true),
                // Pure Korean team intro without requirement context
                new ExtractedRequirementItem("TECH_STACK", "UNSPECIFIED", "Kubernetes", "Kubernetes", "저희 팀은 Kubernetes를 운영합니다.", true),
                // Short quote trying to bypass team-intro detection
                new ExtractedRequirementItem("TECH_STACK", "UNSPECIFIED", "Kubernetes", "Kubernetes", "Kubernetes", true),
                // Pure English team intro without requirement context
                new ExtractedRequirementItem("TECH_STACK", "UNSPECIFIED", "GraphQL", "GraphQL", "Our team uses GraphQL internally.", true),
                // Explicitly flagged non-requirement context
                new ExtractedRequirementItem("TECH_STACK", "UNSPECIFIED", "Spring", "Spring Boot", "Java 17 및 Spring Boot 경험", false)
        );

        List<ExtractedRequirementItem> verified = verifier.verifyAll(candidates, body);

        assertThat(verified)
                .extracting(ExtractedRequirementItem::skillName)
                .containsExactly("Java", "Docker");
    }

    @Test
    void enforcesTermBoundariesAndPreservesTechSymbols() {
        String body = "자격 요건: JavaScript, C++, Node.js, Next.js, k8s 경험이 필요합니다.";
        List<ExtractedRequirementItem> candidates = List.of(
                // Substring false positives must be rejected
                new ExtractedRequirementItem("TECH_STACK", "REQUIRED", "Java", "Java", "JavaScript, C++, Node.js", true),
                new ExtractedRequirementItem("TECH_STACK", "REQUIRED", "C", "C", "JavaScript, C++, Node.js", true),
                // Legitimate exact/symbol/alias terms must pass
                new ExtractedRequirementItem("TECH_STACK", "REQUIRED", "JavaScript", "JavaScript", "JavaScript, C++", true),
                new ExtractedRequirementItem("TECH_STACK", "REQUIRED", "C++", "C++", "JavaScript, C++", true),
                new ExtractedRequirementItem("TECH_STACK", "REQUIRED", "Node.js", "Node.js", "Node.js, Next.js", true),
                new ExtractedRequirementItem("TECH_STACK", "REQUIRED", "Next.js", "Next.js", "Node.js, Next.js", true),
                new ExtractedRequirementItem("TECH_STACK", "REQUIRED", "Kubernetes", "k8s", "k8s 경험이 필요합니다", true)
        );

        List<ExtractedRequirementItem> verified = verifier.verifyAll(candidates, body);

        assertThat(verified)
                .extracting(ExtractedRequirementItem::originalSpelling)
                .containsExactly("JavaScript", "C++", "Node.js", "Next.js", "k8s");
    }

    @Test
    void keepsTeamSentenceWhenExplicitlyPairedWithRequirementCue() {
        String body = "자격 요건: 저희 팀이 운영하는 Kubernetes 클러스터 관리 경험이 필요합니다.";
        ExtractedRequirementItem item = new ExtractedRequirementItem(
                "TECH_STACK", "REQUIRED", "Kubernetes", "Kubernetes",
                "저희 팀이 운영하는 Kubernetes 클러스터 관리 경험이 필요합니다", true
        );

        assertThat(verifier.verifyAll(List.of(item), body)).hasSize(1);
    }
}
