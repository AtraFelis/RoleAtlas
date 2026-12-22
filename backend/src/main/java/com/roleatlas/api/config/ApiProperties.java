package com.roleatlas.api.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "roleatlas.api")
public record ApiProperties(
        String sourceScopeLabel,
        int defaultPageSize,
        int maxPageSize
) {
    private static final String DEFAULT_SOURCE_SCOPE_LABEL = "공개 ATS 테크 기업 표본";

    public ApiProperties {
        if (sourceScopeLabel == null || sourceScopeLabel.isBlank()) {
            sourceScopeLabel = DEFAULT_SOURCE_SCOPE_LABEL;
        }
        if (defaultPageSize <= 0) {
            defaultPageSize = 20;
        }
        if (maxPageSize <= 0) {
            maxPageSize = 50;
        }
        if (defaultPageSize > maxPageSize) {
            defaultPageSize = maxPageSize;
        }
    }
}
