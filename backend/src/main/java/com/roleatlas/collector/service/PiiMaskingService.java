package com.roleatlas.collector.service;

import org.springframework.stereotype.Service;

import java.util.regex.Pattern;

@Service
public class PiiMaskingService {

    public static final String EMAIL_MASK = "[EMAIL_REDACTED]";
    public static final String PHONE_MASK = "[PHONE_REDACTED]";
    public static final String MESSENGER_MASK = "[MESSENGER_REDACTED]";

    private static final Pattern EMAIL_PATTERN = Pattern.compile(
            "[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}"
    );

    private static final Pattern INTL_PHONE_PATTERN = Pattern.compile(
            "(?<!\\w)\\+\\d{1,3}[-\\s.]?(?:\\(0\\)\\s*|0)?(?:\\(\\d{1,4}\\)|\\d{1,4})[-\\s.]?\\d{3,4}[-\\s.]?\\d{3,4}(?!\\d)"
    );

    private static final Pattern PAREN_AREA_KR_PHONE_PATTERN = Pattern.compile(
            "(?<!\\d)\\(0(?:2|[3-6]\\d)\\)[-\\s.]?\\d{3,4}[-\\s.]?\\d{4}(?!\\d)"
    );

    private static final Pattern KR_PHONE_PATTERN = Pattern.compile(
            "(?<!\\d)(?:01[016789][-\\s.]?\\d{3,4}[-\\s.]?\\d{4}|0(?:2|[3-6]\\d)[-\\s.]?\\d{3,4}[-\\s.]?\\d{4})(?!\\d)"
    );

    private static final Pattern KR_REPRESENTATIVE_PHONE_PATTERN = Pattern.compile(
            "(?<!\\d)(?:1544|1566|1577|1588|1599|1600|1644|1661|1666|1670|1688|1800|1811|1833|1855|1877|1899)[-\\s.]\\d{4}(?!\\d)"
    );

    private static final Pattern MESSENGER_LINK_PATTERN = Pattern.compile(
            "(?i)https?://(?:open\\.kakao\\.com/\\S+|pf\\.kakao\\.com/\\S+|t\\.me/[a-z0-9_]+|line\\.me/\\S+)"
    );

    private static final Pattern MESSENGER_ID_PATTERN = Pattern.compile(
            "(?i)(?:카카오톡|카톡|텔레그램|라인|kakaotalk|telegram|line)\\s*(?:id|아이디|계정|채널)?\\s*[:：]\\s*@?[a-z0-9._-]{3,}"
    );

    public String mask(String text) {
        if (text == null || text.isBlank()) {
            return "";
        }
        String result = EMAIL_PATTERN.matcher(text).replaceAll(EMAIL_MASK);
        result = MESSENGER_LINK_PATTERN.matcher(result).replaceAll(MESSENGER_MASK);
        result = MESSENGER_ID_PATTERN.matcher(result).replaceAll(MESSENGER_MASK);
        result = INTL_PHONE_PATTERN.matcher(result).replaceAll(PHONE_MASK);
        result = PAREN_AREA_KR_PHONE_PATTERN.matcher(result).replaceAll(PHONE_MASK);
        result = KR_PHONE_PATTERN.matcher(result).replaceAll(PHONE_MASK);
        result = KR_REPRESENTATIVE_PHONE_PATTERN.matcher(result).replaceAll(PHONE_MASK);
        return result;
    }
}
