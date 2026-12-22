package com.roleatlas.extraction.service;

public class RateLimitPausedException extends RuntimeException {

    private final String reason;

    public RateLimitPausedException(String reason) {
        super(reason);
        this.reason = reason;
    }

    public RateLimitPausedException(String reason, Throwable cause) {
        super(reason, cause);
        this.reason = reason;
    }

    public String getReason() {
        return reason;
    }
}
