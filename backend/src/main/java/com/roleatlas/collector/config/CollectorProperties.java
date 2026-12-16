package com.roleatlas.collector.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "roleatlas.collector")
public record CollectorProperties(
        int connectTimeoutMs,
        int readTimeoutMs,
        long requestDelayMs,
        String userAgent,
        String greenhouseBaseUrl,
        String leverBaseUrl,
        String ashbyBaseUrl
) {
    public CollectorProperties {
        if (connectTimeoutMs <= 0) {
            connectTimeoutMs = 5000;
        }
        if (readTimeoutMs <= 0) {
            readTimeoutMs = 15000;
        }
        if (requestDelayMs < 0) {
            requestDelayMs = 0;
        }
        if (userAgent == null || userAgent.isBlank()) {
            userAgent = "RoleAtlas-Collector/1.0";
        }
        if (greenhouseBaseUrl == null || greenhouseBaseUrl.isBlank()) {
            greenhouseBaseUrl = "https://boards-api.greenhouse.io";
        }
        if (leverBaseUrl == null || leverBaseUrl.isBlank()) {
            leverBaseUrl = "https://api.lever.co";
        }
        if (ashbyBaseUrl == null || ashbyBaseUrl.isBlank()) {
            ashbyBaseUrl = "https://api.ashbyhq.com";
        }
    }
}
