package com.roleatlas.api.dto;

public record FeatureStatusDto(
        boolean enabled,
        int currentCount,
        int requiredCount,
        String reasonCode
) {
    public static FeatureStatusDto ready(int currentCount, int requiredCount) {
        return new FeatureStatusDto(true, currentCount, requiredCount, "READY");
    }

    public static FeatureStatusDto unavailable(int currentCount, int requiredCount, String reasonCode) {
        return new FeatureStatusDto(false, currentCount, requiredCount, reasonCode);
    }
}
