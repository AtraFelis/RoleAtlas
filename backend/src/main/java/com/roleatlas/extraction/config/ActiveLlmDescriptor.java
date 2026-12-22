package com.roleatlas.extraction.config;

public record ActiveLlmDescriptor(
        String provider,
        String modelName,
        boolean enabled
) {
    public static ActiveLlmDescriptor disabled() {
        return new ActiveLlmDescriptor("none", null, false);
    }
}
