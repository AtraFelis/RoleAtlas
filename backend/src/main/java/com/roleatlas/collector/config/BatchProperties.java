package com.roleatlas.collector.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "roleatlas.batch")
public record BatchProperties(
        boolean schedulingEnabled,
        boolean runOnce,
        String cron,
        String zone,
        long advisoryLockKey
) {
    public BatchProperties {
        if (cron == null || cron.isBlank()) {
            cron = "0 0 3 * * *";
        }
        if (zone == null || zone.isBlank()) {
            zone = "Asia/Seoul";
        }
        if (advisoryLockKey == 0L) {
            advisoryLockKey = 84202601L;
        }
    }
}
