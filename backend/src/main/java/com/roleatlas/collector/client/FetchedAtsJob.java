package com.roleatlas.collector.client;

import java.time.Instant;
import java.util.List;

public record FetchedAtsJob(
        String externalJobId,
        String title,
        List<String> locations,
        String department,
        String sourceUrl,
        String rawBody,
        boolean htmlBody,
        Instant publishedAt
) {
    public FetchedAtsJob {
        locations = locations == null ? List.of() : List.copyOf(locations);
        title = title == null ? "" : title.trim();
        department = department == null ? "" : department.trim();
        sourceUrl = sourceUrl == null ? "" : sourceUrl.trim();
        rawBody = rawBody == null ? "" : rawBody;
    }
}
