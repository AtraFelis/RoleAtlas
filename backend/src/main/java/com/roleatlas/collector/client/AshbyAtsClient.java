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
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Component
public class AshbyAtsClient implements AtsClient {

    private final RestClient restClient;
    private final CollectorProperties properties;

    public AshbyAtsClient(RestClient atsRestClient, CollectorProperties properties) {
        this.restClient = atsRestClient;
        this.properties = properties;
    }

    @Override
    public AtsType supportedType() {
        return AtsType.ASHBY;
    }

    @Override
    public List<FetchedAtsJob> fetchJobs(String boardToken) {
        String baseUrl = stripTrailingSlash(properties.ashbyBaseUrl());
        AshbyBoardResponse response = restClient.get()
                .uri(baseUrl + "/posting-api/job-board/{token}", boardToken)
                .retrieve()
                .body(AshbyBoardResponse.class);

        if (response == null || response.jobs() == null) {
            throw new IllegalStateException("Malformed Ashby response for board " + boardToken + ": missing jobs array");
        }

        List<FetchedAtsJob> result = new ArrayList<>(response.jobs().size());
        for (AshbyJob job : response.jobs()) {
            if (job == null || !isNonBlank(job.id())) {
                throw new IllegalStateException("Malformed Ashby response for board " + boardToken + ": job entry missing id");
            }
            if (Boolean.FALSE.equals(job.isListed())) {
                continue;
            }
            result.add(toFetchedJob(job));
        }
        return List.copyOf(result);
    }

    private FetchedAtsJob toFetchedJob(AshbyJob job) {
        Set<String> locations = new LinkedHashSet<>();
        if (isNonBlank(job.location())) {
            locations.add(job.location().trim());
        }
        if (job.secondaryLocations() != null) {
            for (AshbySecondaryLocation sec : job.secondaryLocations()) {
                if (sec != null && isNonBlank(sec.location())) {
                    locations.add(sec.location().trim());
                }
            }
        }
        if (job.address() != null && job.address().postalAddress() != null) {
            AshbyPostalAddress postal = job.address().postalAddress();
            if (isNonBlank(postal.addressLocality())) {
                locations.add(postal.addressLocality().trim());
            }
            if (isNonBlank(postal.addressCountry())) {
                locations.add(postal.addressCountry().trim());
            }
        }

        List<String> deptParts = new ArrayList<>();
        if (isNonBlank(job.department())) {
            deptParts.add(job.department().trim());
        }
        if (isNonBlank(job.team())) {
            deptParts.add(job.team().trim());
        }
        String department = deptParts.stream().distinct().collect(Collectors.joining(" / "));

        boolean hasPlain = isNonBlank(job.descriptionPlain());
        String body = hasPlain ? job.descriptionPlain() : job.descriptionHtml();

        return new FetchedAtsJob(
                job.id().trim(),
                job.title(),
                List.copyOf(locations),
                department,
                job.jobUrl(),
                body,
                !hasPlain,
                parseTimestamp(job.publishedAt())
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
    record AshbyBoardResponse(List<AshbyJob> jobs) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record AshbyJob(
            String id,
            String title,
            String location,
            List<AshbySecondaryLocation> secondaryLocations,
            AshbyAddress address,
            String department,
            String team,
            String jobUrl,
            String descriptionPlain,
            String descriptionHtml,
            String publishedAt,
            @JsonProperty("isListed") Boolean isListed
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record AshbySecondaryLocation(String location) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record AshbyAddress(AshbyPostalAddress postalAddress) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record AshbyPostalAddress(String addressLocality, String addressCountry) {
    }
}
