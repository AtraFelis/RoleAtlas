package com.roleatlas.collector.service;

import com.roleatlas.collector.client.FetchedAtsJob;
import com.roleatlas.common.JobDomain;
import com.roleatlas.common.SeniorityLevel;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class JobMetadataClassifierTest {

    private final JobMetadataClassifier classifier = new JobMetadataClassifier();

    @Test
    void detectsKoreaPostingsAndExcludesOverseasPostings() {
        FetchedAtsJob seoulJob = new FetchedAtsJob(
                "1", "Backend Engineer", List.of("Seoul, South Korea"), "Engineering",
                "https://example.com/1", "Build scalable backend APIs with Java and PostgreSQL.", false, null
        );
        FetchedAtsJob sfJobWithSeoulMention = new FetchedAtsJob(
                "2", "Backend Engineer", List.of("San Francisco, CA"), "Engineering",
                "https://example.com/2", "We have offices in SF, London, and Seoul. Build Java APIs.", false, null
        );
        FetchedAtsJob remoteKoreaJob = new FetchedAtsJob(
                "3", "Software Engineer", List.of("Remote"), "Engineering",
                "https://example.com/3", "This remote position is based in South Korea for APAC customers.", false, null
        );
        FetchedAtsJob tokyoKoreanTextJob = new FetchedAtsJob(
                "4", "백엔드 개발자 (Tokyo)", List.of("Tokyo, Japan"), "Engineering",
                "https://example.com/4", "주요 업무: 일본 도쿄 오피스에서 Java 및 Spring Boot 기반 백엔드 서비스를 개발하고 운영합니다.", false, null
        );
        FetchedAtsJob genericHangulJob = new FetchedAtsJob(
                "5", "백엔드 개발자", List.of("재택근무"), "Engineering",
                "https://example.com/5", "주요 업무: Java 및 Spring Boot 기반 결제 API 서버를 설계하고 운영합니다.", false, null
        );
        FetchedAtsJob multiLocationIncludingSeoul = new FetchedAtsJob(
                "6", "Backend Engineer", List.of("Tokyo, Japan", "Seoul, South Korea"), "Engineering",
                "https://example.com/6", "Build backend APIs for APAC regions.", false, null
        );
        FetchedAtsJob incheonWithoutCountry = new FetchedAtsJob(
                "7", "Backend Engineer", List.of("Incheon"), "Engineering",
                "https://example.com/7", "Build logistics backend services with Java and PostgreSQL.", false, null
        );
        FetchedAtsJob daejeonHangul = new FetchedAtsJob(
                "8", "AI Research Engineer", List.of("대전"), "R&D",
                "https://example.com/8", "Research and deploy deep learning models.", false, null
        );
        FetchedAtsJob northKoreaNegative = new FetchedAtsJob(
                "9", "Policy Analyst", List.of("North Korea"), "Policy",
                "https://example.com/9", "Analyze regional policy developments.", false, null
        );
        FetchedAtsJob northKoreaHyphenNegative = new FetchedAtsJob(
                "10", "Policy Analyst", List.of("North-Korea"), "Policy",
                "https://example.com/10", "Analyze regional policy developments.", false, null
        );

        assertThat(classifier.isKoreaPosting(seoulJob, seoulJob.rawBody())).isTrue();
        assertThat(classifier.isKoreaPosting(sfJobWithSeoulMention, sfJobWithSeoulMention.rawBody())).isFalse();
        assertThat(classifier.isKoreaPosting(remoteKoreaJob, remoteKoreaJob.rawBody())).isTrue();
        assertThat(classifier.isKoreaPosting(tokyoKoreanTextJob, tokyoKoreanTextJob.rawBody())).isFalse();
        assertThat(classifier.isKoreaPosting(genericHangulJob, genericHangulJob.rawBody())).isTrue();
        assertThat(classifier.isKoreaPosting(multiLocationIncludingSeoul, multiLocationIncludingSeoul.rawBody())).isTrue();
        assertThat(classifier.isKoreaPosting(incheonWithoutCountry, incheonWithoutCountry.rawBody())).isTrue();
        assertThat(classifier.isKoreaPosting(daejeonHangul, daejeonHangul.rawBody())).isTrue();
        assertThat(classifier.isKoreaPosting(northKoreaNegative, northKoreaNegative.rawBody())).isFalse();
        assertThat(classifier.isKoreaPosting(northKoreaHyphenNegative, northKoreaHyphenNegative.rawBody())).isFalse();
    }

    @Test
    void rejectsEmptyOrImageOnlyBody() {
        assertThat(classifier.hasUsableTextBody("")).isFalse();
        assertThat(classifier.hasUsableTextBody("https://cdn.example.com/image.png")).isFalse();
        assertThat(classifier.hasUsableTextBody("짧은 안내문")).isFalse();
        assertThat(classifier.hasUsableTextBody("자격 요건: Java 17, Spring Boot, PostgreSQL 기반 백엔드 서버 개발 경험 보유자")).isTrue();
    }

    @Test
    void classifiesItAndNonItDomainsWithoutLlm() {
        assertThat(classifier.classifyJobDomain("서버 개발자 (Backend)", "Platform")).isEqualTo(JobDomain.IT);
        assertThat(classifier.classifyJobDomain("Machine Learning Engineer Intern", "AI")).isEqualTo(JobDomain.IT);
        assertThat(classifier.classifyJobDomain("Security Engineer", "Infra")).isEqualTo(JobDomain.IT);
        assertThat(classifier.classifyJobDomain("PostgreSQL DBA", "Database")).isEqualTo(JobDomain.IT);
        assertThat(classifier.classifyJobDomain("Battery Management Firmware Engineer", "Embedded")).isEqualTo(JobDomain.IT);
        assertThat(classifier.classifyJobDomain("Mobile Engineer, Growth Marketing", "Mobile")).isEqualTo(JobDomain.IT);
        assertThat(classifier.classifyJobDomain("Product Owner (PO)", "Product")).isEqualTo(JobDomain.NON_IT);
        assertThat(classifier.classifyJobDomain("Account Executive, Enterprise Sales", "Sales")).isEqualTo(JobDomain.NON_IT);
        assertThat(classifier.classifyJobDomain("Technical Recruiter", "People")).isEqualTo(JobDomain.NON_IT);
        assertThat(classifier.classifyJobDomain("Mechanical Engineer", "Hardware")).isEqualTo(JobDomain.NON_IT);
        assertThat(classifier.classifyJobDomain("Product Designer", "Design")).isEqualTo(JobDomain.NON_IT);
    }

    @Test
    void classifiesSeniorityAndAvoidsMentoringJuniorFalsePositive() {
        assertThat(classifier.classifySeniority("Backend Engineer (인턴)", "Java 개발")).isEqualTo(SeniorityLevel.ENTRY_INTERN);
        assertThat(classifier.classifySeniority("주니어 프론트엔드 개발자", "React 개발")).isEqualTo(SeniorityLevel.JUNIOR);
        assertThat(classifier.classifySeniority(
                "Senior Backend Engineer",
                "You will be mentoring junior engineers and leading system architecture."
        )).isEqualTo(SeniorityLevel.EXPERIENCED);
        assertThat(classifier.classifySeniority(
                "Software Engineer",
                "Mentoring junior engineers on code review practices. Design reliable microservices."
        )).isEqualTo(SeniorityLevel.UNSPECIFIED);
    }

    @Test
    void detectsTalentPoolPostingsWithoutFlaggingRealEngineeringRoles() {
        assertThat(classifier.isTalentPoolPosting("채용관심등록 Expression of Interest: Software Engineer - Korea")).isTrue();
        assertThat(classifier.isTalentPoolPosting("General Application - Engineering")).isTrue();
        assertThat(classifier.isTalentPoolPosting("Talent Pool (Backend)")).isTrue();
        assertThat(classifier.isTalentPoolPosting("Join our Talent Network - Korea")).isTrue();
        assertThat(classifier.isTalentPoolPosting("상시 인재풀 등록")).isTrue();

        assertThat(classifier.isTalentPoolPosting("General Engineer")).isFalse();
        assertThat(classifier.isTalentPoolPosting("Senior Backend Engineer")).isFalse();
        assertThat(classifier.isTalentPoolPosting("Software Engineer Intern (3 months)")).isFalse();
        assertThat(classifier.isTalentPoolPosting("Backend Engineer (상시 인재 채용)")).isFalse();
        assertThat(classifier.isTalentPoolPosting("Talent Network Engineer")).isFalse();
        assertThat(classifier.isTalentPoolPosting("Software Engineer, General Application Platform")).isFalse();
    }
}
