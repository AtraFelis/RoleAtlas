package com.roleatlas.api.dto;

import java.time.Instant;
import java.util.Map;

public record FeaturesResponse(
        Instant computedAt,
        Map<String, FeatureStatusDto> features
) {
}
