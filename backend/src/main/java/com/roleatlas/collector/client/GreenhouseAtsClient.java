package com.roleatlas.collector.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.roleatlas.collector.config.CollectorProperties;
import com.roleatlas.common.AtsType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Component
public class GreenhouseAtsClient implements AtsClient {

    private final RestClient restClient;
    private final CollectorProperties properties;

    public GreenhouseAtsClient(RestClient atsRestClient, CollectorProperties properties) {
        this.restClient = atsRestClient;
        this.properties = properties;
    }

    @Override
    public AtsType supportedType() {
        return AtsType.GREENHOUSE;
    }

    @Override
    public List<FetchedAtsJob> fetchJobs(String boardToken) {
        String baseUrl = stripTrailingSlash(properties.greenhouseBaseUrl());
        GreenhouseBoardResponse response = restClient.get()
                .uri(baseUrl + "/v1/boards/{token}/jobs?content=true", boardToken)
                .retrieve()
                .body(GreenhouseBoardResponse.class);

        if (response == null || response.jobs() == null) {
            throw new IllegalStateException("Malformed Greenhouse response for board " + boardToken + ": missing jobs array");
        }

        List<FetchedAtsJob> result = new java.util.ArrayList<>(response.jobs().size());
        for (GreenhouseJob job : response.jobs()) {
            if (job == null || job.id() == null) {
                throw new IllegalStateException("Malformed Greenhouse response for board " + boardToken + ": job entry missing id");
            }
            result.add(toFetchedJob(job));
        }
        return List.copyOf(result);
    }

    private FetchedAtsJob toFetchedJob(GreenhouseJob job) {
        Set<String> locations = new LinkedHashSet<>();
        if (job.location() != null && isNonBlank(job.location().name())) {
            locations.add(job.location().name().trim());
        }
        if (job.offices() != null) {
            for (GreenhouseOffice office : job.offices()) {
                if (office == null) {
                    continue;
                }
                if (isNonBlank(office.name())) {
                    locations.add(office.name().trim());
                }
                if (isNonBlank(office.location())) {
                    locations.add(office.location().trim());
                }
            }
        }

        String department = job.departments() == null ? "" : job.departments().stream()
                .filter(Objects::nonNull)
                .map(GreenhouseDepartment::name)
                .filter(GreenhouseAtsClient::isNonBlank)
                .map(String::trim)
                .distinct()
                .collect(Collectors.joining(" / "));

        Instant publishedAt = parseTimestamp(job.firstPublished());
        if (publishedAt == null) {
            publishedAt = parseTimestamp(job.updatedAt());
        }

        return new FetchedAtsJob(
                String.valueOf(job.id()),
                job.title(),
                List.copyOf(locations),
                department,
                job.absoluteUrl(),
                job.content(),
                true,
                publishedAt
        );
    }

    private Instant parseTimestamp(String value) {
        if (!isNonBlank(value)) {
            return null;
        }
        try {
            return OffsetDateTime.parse(value.trim()).toInstant();
        } catch (DateTimeParseException e) {
            try {
                return Instant.parse(value.trim());
            } catch (DateTimeParseException ignored) {
                return null;
            }
        }
    }

    private static boolean isNonBlank(String value) {
        return value != null && !value.isBlank();
    }

    private static String stripTrailingSlash(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record GreenhouseBoardResponse(List<GreenhouseJob> jobs) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record GreenhouseJob(
            Long id,
            String title,
            @JsonProperty("absolute_url") String absoluteUrl,
            GreenhouseLocation location,
            List<GreenhouseOffice> offices,
            List<GreenhouseDepartment> departments,
            String content,
            @JsonProperty("first_published") String firstPublished,
            @JsonProperty("updated_at") String updatedAt
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record GreenhouseLocation(String name) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record GreenhouseOffice(String name, String location) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record GreenhouseDepartment(String name) {
    }
}
