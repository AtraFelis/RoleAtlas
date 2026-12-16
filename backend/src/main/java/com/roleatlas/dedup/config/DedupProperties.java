package com.roleatlas.dedup.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "roleatlas.dedup")
public record DedupProperties(
        double jaccardThreshold,
        int windowDays
) {
    public DedupProperties {
        if (jaccardThreshold <= 0.0 || jaccardThreshold > 1.0) {
            jaccardThreshold = 0.80;
        }
        if (windowDays <= 0) {
            windowDays = 30;
        }
    }
}
