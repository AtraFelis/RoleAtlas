package com.roleatlas.api.dto;

import com.roleatlas.api.exception.InvalidRequestException;

import java.util.Locale;

public enum SeniorityFilter {
    ALL,
    ENTRY_INTERN,
    JUNIOR,
    EXPERIENCED;

    public static SeniorityFilter fromParam(String raw) {
        if (raw == null || raw.isBlank()) {
            return ALL;
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        return switch (normalized) {
            case "ALL" -> ALL;
            case "ENTRY_INTERN" -> ENTRY_INTERN;
            case "JUNIOR" -> JUNIOR;
            case "EXPERIENCED" -> EXPERIENCED;
            default -> throw new InvalidRequestException(
                    "Invalid seniority: " + raw + ". Allowed values: ALL, ENTRY_INTERN, JUNIOR, EXPERIENCED."
            );
        };
    }
}
