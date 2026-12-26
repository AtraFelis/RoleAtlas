package com.roleatlas.api.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "roleatlas.features")
public record FeatureGateProperties(
        int trendsMinMonths,
        int trendsMinPostings,
        int companiesMinPostings,
        int companiesWindowMonths,
        int experienceGapMinPerGroup,
        int lowSampleThreshold,
        int associationMinBasePostings
) {
    public FeatureGateProperties {
        if (trendsMinMonths <= 0) {
            trendsMinMonths = 2;
        }
        if (trendsMinPostings <= 0) {
            trendsMinPostings = 20;
        }
        if (companiesMinPostings <= 0) {
            companiesMinPostings = 3;
        }
        if (companiesWindowMonths <= 0) {
            companiesWindowMonths = 12;
        }
        if (experienceGapMinPerGroup <= 0) {
            experienceGapMinPerGroup = 3;
        }
        if (lowSampleThreshold <= 0) {
            lowSampleThreshold = 5;
        }
        if (associationMinBasePostings <= 0) {
            associationMinBasePostings = 3;
        }
    }
}
