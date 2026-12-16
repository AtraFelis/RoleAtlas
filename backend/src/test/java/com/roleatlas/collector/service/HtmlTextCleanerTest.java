package com.roleatlas.collector.service;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class HtmlTextCleanerTest {

    private final HtmlTextCleaner cleaner = new HtmlTextCleaner();

    @Test
    void cleansHtmlTagsAndPreservesLineBreaks() {
        String html = """
                <div>
                  <h2>주요 업무</h2>
                  <ul>
                    <li>Java 17 및 Spring Boot API 개발</li>
                    <li>PostgreSQL 스키마 설계<br/>및 쿼리 튜닝</li>
                  </ul>
                  <script>alert('ignored');</script>
                  <style>.hidden { display: none; }</style>
                </div>
                """;

        String cleaned = cleaner.clean(html, true);

        assertThat(cleaned).contains("주요 업무");
        assertThat(cleaned).contains("- Java 17 및 Spring Boot API 개발");
        assertThat(cleaned).contains("PostgreSQL 스키마 설계\n및 쿼리 튜닝");
        assertThat(cleaned).doesNotContain("alert");
        assertThat(cleaned).doesNotContain("display: none");
        assertThat(cleaned).doesNotContain("<li>");
    }

    @Test
    void decodesDoubleEncodedGreenhouseHtmlEntities() {
        String encoded = "&lt;p&gt;자격 요건&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Java &amp;amp; Spring Boot&lt;/li&gt;&lt;/ul&gt;";

        String cleaned = cleaner.clean(encoded, true);

        assertThat(cleaned).contains("자격 요건");
        assertThat(cleaned).contains("Java & Spring Boot");
        assertThat(cleaned).doesNotContain("&lt;");
        assertThat(cleaned).doesNotContain("<p>");
    }

    @Test
    void returnsEmptyTextForImageOnlyHtml() {
        String imageOnly = "<div class=\"poster\"><img src=\"https://cdn.example.com/jd.png\" alt=\"\" /></div>";

        String cleaned = cleaner.clean(imageOnly, true);

        assertThat(cleaned).isBlank();
    }
}
