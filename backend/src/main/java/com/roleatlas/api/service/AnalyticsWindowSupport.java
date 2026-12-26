package com.roleatlas.api.service;

import com.roleatlas.api.exception.InvalidRequestException;
import com.roleatlas.posting.domain.RoleSummarySnapshot;
import com.roleatlas.posting.repository.RoleSummarySnapshotRepository;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.Objects;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Component
public class AnalyticsWindowSupport {

    public static final ZoneId KST = ZoneId.of("Asia/Seoul");

    private static final Pattern MONTH_BUCKET_PATTERN = Pattern.compile("^(\\d{4})-(0[1-9]|1[0-2])$");
    private static final Pattern QUARTER_BUCKET_PATTERN = Pattern.compile("^(\\d{4})-Q([1-4])$");

    private final RoleSummarySnapshotRepository summaryRepository;
    private final Clock clock;

    public AnalyticsWindowSupport(RoleSummarySnapshotRepository summaryRepository, Clock clock) {
        this.summaryRepository = summaryRepository;
        this.clock = clock;
    }

    public Instant resolveWindowEnd() {
        return summaryRepository.findAll().stream()
                .map(RoleSummarySnapshot::getComputedAt)
                .filter(Objects::nonNull)
                .max(Instant::compareTo)
                .orElseGet(clock::instant);
    }

    public Instant windowStart(Instant windowEnd, int windowMonths) {
        return windowEnd.atZone(KST)
                .minusMonths(windowMonths)
                .toInstant();
    }

    public PeriodBucketRange parsePeriodBucket(String rawBucket) {
        if (rawBucket == null || rawBucket.isBlank()) {
            throw new InvalidRequestException("periodBucket must not be blank.");
        }
        String trimmed = rawBucket.trim();

        Matcher monthMatcher = MONTH_BUCKET_PATTERN.matcher(trimmed);
        if (monthMatcher.matches()) {
            int year = Integer.parseInt(monthMatcher.group(1));
            int month = Integer.parseInt(monthMatcher.group(2));
            YearMonth ym = YearMonth.of(year, month);
            Instant start = ym.atDay(1).atStartOfDay(KST).toInstant();
            Instant endExclusive = ym.plusMonths(1).atDay(1).atStartOfDay(KST).toInstant();
            return new PeriodBucketRange(trimmed, start, endExclusive);
        }

        Matcher quarterMatcher = QUARTER_BUCKET_PATTERN.matcher(trimmed);
        if (quarterMatcher.matches()) {
            int year = Integer.parseInt(quarterMatcher.group(1));
            int quarter = Integer.parseInt(quarterMatcher.group(2));
            int startMonth = (quarter - 1) * 3 + 1;
            LocalDate startDate = LocalDate.of(year, startMonth, 1);
            Instant start = startDate.atStartOfDay(KST).toInstant();
            Instant endExclusive = startDate.plusMonths(3).atStartOfDay(KST).toInstant();
            return new PeriodBucketRange(trimmed, start, endExclusive);
        }

        throw new InvalidRequestException(
                "Invalid periodBucket: " + rawBucket + ". Expected YYYY-MM or YYYY-Q1..Q4."
        );
    }

    public record PeriodBucketRange(String bucketKey, Instant startInclusive, Instant endExclusive) {
    }
}
