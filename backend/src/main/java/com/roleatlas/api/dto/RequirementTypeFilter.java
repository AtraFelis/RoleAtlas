package com.roleatlas.api.dto;

import com.roleatlas.api.exception.InvalidRequestException;

import java.util.Locale;

public enum RequirementTypeFilter {
    ALL,
    REQUIRED,
    PREFERRED;

    public static RequirementTypeFilter fromParam(String raw) {
        if (raw == null || raw.isBlank()) {
            return ALL;
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        return switch (normalized) {
            case "ALL" -> ALL;
            case "REQUIRED" -> REQUIRED;
            case "PREFERRED" -> PREFERRED;
            default -> throw new InvalidRequestException(
                    "Invalid requirementType: " + raw + ". Allowed values: ALL, REQUIRED, PREFERRED."
            );
        };
    }
}
