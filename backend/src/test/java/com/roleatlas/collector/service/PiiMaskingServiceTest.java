package com.roleatlas.collector.service;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class PiiMaskingServiceTest {

    private final PiiMaskingService maskingService = new PiiMaskingService();

    @Test
    void masksEmailsPhonesAndMessengerContacts() {
        String text = """
                문의: talent.team+kr@example-corp.co.kr
                유선 연락처: 010-1234-5678 / 02-555-9876 / (02) 555-9876 / (031) 123-4567 / 0212345678
                대표번호: 1588-1234 / 1544-5678
                국제번호: +82-10-9999-8888 / +82 (0)10-1234-5678 / +82 (0)2-555-9876 / +49-30-1234-567
                카카오톡 ID: hr_recruiter_01
                오픈채팅: https://open.kakao.com/o/s1234567
                텔레그램: https://t.me/roleatlas_hr
                자격 요건: Java 17, Spring Boot 4.2, 경력 0~3년, 가용성 99.9%, 코드번호 20261220, 기준 15880000
                """;

        String masked = maskingService.mask(text);

        assertThat(masked).doesNotContain("talent.team+kr@example-corp.co.kr");
        assertThat(masked).doesNotContain("010-1234-5678");
        assertThat(masked).doesNotContain("02-555-9876");
        assertThat(masked).doesNotContain("(02) 555-9876");
        assertThat(masked).doesNotContain("(031) 123-4567");
        assertThat(masked).doesNotContain("0212345678");
        assertThat(masked).doesNotContain("1588-1234");
        assertThat(masked).doesNotContain("1544-5678");
        assertThat(masked).doesNotContain("+82-10-9999-8888");
        assertThat(masked).doesNotContain("+82 (0)10-1234-5678");
        assertThat(masked).doesNotContain("+82 (0)2-555-9876");
        assertThat(masked).doesNotContain("+49-30-1234-567");
        assertThat(masked).doesNotContain("hr_recruiter_01");
        assertThat(masked).doesNotContain("open.kakao.com");
        assertThat(masked).doesNotContain("t.me/roleatlas_hr");

        assertThat(masked).contains(PiiMaskingService.EMAIL_MASK);
        assertThat(masked).contains(PiiMaskingService.PHONE_MASK);
        assertThat(masked).contains(PiiMaskingService.MESSENGER_MASK);

        // Non-PII technical content and plain 8-digit numbers remain intact
        assertThat(masked).contains("Java 17, Spring Boot 4.2, 경력 0~3년, 가용성 99.9%, 코드번호 20261220, 기준 15880000");
    }
}
