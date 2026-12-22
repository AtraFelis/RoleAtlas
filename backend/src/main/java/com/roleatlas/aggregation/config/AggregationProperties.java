package com.roleatlas.aggregation.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "roleatlas.aggregation")
public record AggregationProperties(int windowMonths) {
    public AggregationProperties {
        if (windowMonths <= 0) {
            windowMonths = 6;
        }
    }
}
