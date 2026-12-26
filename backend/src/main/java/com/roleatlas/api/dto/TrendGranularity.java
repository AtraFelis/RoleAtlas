package com.roleatlas.api.dto;

import com.roleatlas.api.exception.InvalidRequestException;

import java.util.Locale;

public enum TrendGranularity {
    MONTH,
    QUARTER;

    public static TrendGranularity fromParam(String raw) {
        if (raw == null || raw.isBlank()) {
            return MONTH;
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        return switch (normalized) {
            case "MONTH" -> MONTH;
            case "QUARTER" -> QUARTER;
            default -> throw new InvalidRequestException(
                    "Invalid granularity: " + raw + ". Allowed values: MONTH, QUARTER."
            );
        };
    }
}
