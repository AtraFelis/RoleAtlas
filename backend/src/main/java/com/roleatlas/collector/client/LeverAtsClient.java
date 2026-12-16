package com.roleatlas.collector.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.roleatlas.collector.config.CollectorProperties;
import com.roleatlas.collector.service.HtmlTextCleaner;
import com.roleatlas.common.AtsType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Component
public class LeverAtsClient implements AtsClient {

    private final RestClient restClient;
    private final CollectorProperties properties;
    private final HtmlTextCleaner htmlTextCleaner;

    public LeverAtsClient(
            RestClient atsRestClient,
            CollectorProperties properties,
            HtmlTextCleaner htmlTextCleaner
    ) {
        this.restClient = atsRestClient;
        this.properties = properties;
        this.htmlTextCleaner = htmlTextCleaner;
    }

    @Override
    public AtsType supportedType() {
        return AtsType.LEVER;
    }

    @Override
    public List<FetchedAtsJob> fetchJobs(String boardToken) {
        String baseUrl = stripTrailingSlash(properties.leverBaseUrl());
        LeverPosting[] postings = restClient.get()
                .uri(baseUrl + "/v0/postings/{token}?mode=json", boardToken)
                .retrieve()
                .body(LeverPosting[].class);

        if (postings == null) {
            throw new IllegalStateException("Malformed Lever response for board " + boardToken + ": null postings array");
        }
        if (postings.length == 0) {
            return List.of();
        }

        List<FetchedAtsJob> result = new ArrayList<>(postings.length);
        for (LeverPosting posting : postings) {
            if (posting == null || !isNonBlank(posting.id())) {
                throw new IllegalStateException("Malformed Lever response for board " + boardToken + ": posting entry missing id");
            }
            result.add(toFetchedJob(posting));
        }
        return List.copyOf(result);
    }

    private FetchedAtsJob toFetchedJob(LeverPosting posting) {
        Set<String> locations = new LinkedHashSet<>();
        String department = "";

        if (posting.categories() != null) {
            if (isNonBlank(posting.categories().location())) {
                locations.add(posting.categories().location().trim());
            }
            if (posting.categories().allLocations() != null) {
                for (String loc : posting.categories().allLocations()) {
                    if (isNonBlank(loc)) {
                        locations.add(loc.trim());
                    }
                }
            }
            List<String> deptParts = new ArrayList<>();
            if (isNonBlank(posting.categories().department())) {
                deptParts.add(posting.categories().department().trim());
            }
            if (isNonBlank(posting.categories().team())) {
                deptParts.add(posting.categories().team().trim());
            }
            department = deptParts.stream().distinct().collect(Collectors.joining(" / "));
        }

        List<String> bodyParts = new ArrayList<>();
        String desc = isNonBlank(posting.descriptionPlain())
                ? htmlTextCleaner.normalizePlainText(posting.descriptionPlain())
                : htmlTextCleaner.clean(posting.description(), true);
        if (isNonBlank(desc)) {
            bodyParts.add(desc);
        }

        if (posting.lists() != null) {
            for (LeverSectionList section : posting.lists()) {
                if (section == null) {
                    continue;
                }
                StringBuilder sectionText = new StringBuilder();
                if (isNonBlank(section.text())) {
                    sectionText.append(section.text().trim());
                }
                String content = htmlTextCleaner.clean(section.content(), true);
                if (isNonBlank(content)) {
                    if (!sectionText.isEmpty()) {
                        sectionText.append('\n');
                    }
                    sectionText.append(content);
                }
                if (!sectionText.isEmpty()) {
                    bodyParts.add(sectionText.toString());
                }
            }
        }

        String additional = isNonBlank(posting.additionalPlain())
                ? htmlTextCleaner.normalizePlainText(posting.additionalPlain())
                : htmlTextCleaner.clean(posting.additional(), true);
        if (isNonBlank(additional)) {
            bodyParts.add(additional);
        }

        Instant publishedAt = posting.createdAt() != null && posting.createdAt() > 0
                ? Instant.ofEpochMilli(posting.createdAt())
                : null;

        return new FetchedAtsJob(
                posting.id().trim(),
                posting.text(),
                List.copyOf(locations),
                department,
                posting.hostedUrl(),
                String.join("\n", bodyParts),
                false,
                publishedAt
        );
    }

    private static boolean isNonBlank(String value) {
        return value != null && !value.isBlank();
    }

    private static String stripTrailingSlash(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record LeverPosting(
            String id,
            String text,
            LeverCategories categories,
            String hostedUrl,
            String descriptionPlain,
            String description,
            List<LeverSectionList> lists,
            String additionalPlain,
            String additional,
            Long createdAt
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record LeverCategories(
            String location,
            List<String> allLocations,
            String department,
            String team
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record LeverSectionList(
            String text,
            String content
    ) {
    }
}
