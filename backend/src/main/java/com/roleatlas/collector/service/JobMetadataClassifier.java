package com.roleatlas.collector.service;

import com.roleatlas.collector.client.FetchedAtsJob;
import com.roleatlas.common.JobDomain;
import com.roleatlas.common.SeniorityLevel;
import org.springframework.stereotype.Service;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class JobMetadataClassifier {

    private static final int MIN_USABLE_TEXT_CHARS = 30;
    private static final int MIN_HANGUL_CHARS_FOR_KOREA = 15;

    private static final Pattern KR_LOC_PATTERN = Pattern.compile(
            "(?i)(?:(?<!north[\\s-]{1,3})\\bkorea\\b|\\b(?:seoul|south korea|republic of korea|pangyo|seongnam|bundang|gangnam|yeoksam|"
                    + "seocho|songpa|jamsil|yeouido|guro|gasan|magok|yongsan|mapo|jongno|euljiro|"
                    + "busan|incheon|songdo|daegu|daejeon|gwangju|ulsan|sejong|jeju|"
                    + "gyeonggi(?:-do)?|suwon|yongin|goyang|ilsan|anyang|hwaseong|bucheon|ansan|pyeongtaek|hanam|gwacheon|"
                    + "gangwon(?:-do)?|chuncheon|wonju|chungcheong|cheongju|cheonan|asan|"
                    + "jeolla|jeonju|yeosu|gyeongsang|changwon|pohang|gumi|gimhae)\\b)"
                    + "|서울|판교|성남|분당|강남|역삼|서초|송파|잠실|여의도|구로|가산|마곡|용산|마포|종로|"
                    + "부산|인천|송도|대구|대전|광주|울산|세종|제주|"
                    + "경기|수원|용인|고양|일산|안양|화성|부천|안산|평택|하남|과천|"
                    + "강원|춘천|원주|충청|충북|충남|청주|천안|아산|"
                    + "전라|전북|전남|전주|여수|경상|경북|경남|창원|포항|구미|김해|한국|대한민국"
    );

    private static final Pattern GENERIC_LOCATION_PATTERN = Pattern.compile(
            "(?i)^(?:remote|apac|asia|asia[- ]pacific|global|anywhere|flexible|hybrid|재택|재택근무|원격|원격근무|전국|본사)$"
    );

    private static final Pattern NON_IT_PHYSICAL_ENGINEERING = Pattern.compile(
            "(?i)\\b(?:mechanical|mechatronics|thermal|structural|civil|chemical|shipbuilding|battery|"
                    + "manufacturing engineer|industrial engineer|process engineer)\\b"
                    + "|기계|기구|열유체|화학|조선|건축|토목|공정"
    );

    private static final Pattern NON_DEV_TITLE_PATTERN = Pattern.compile(
            "(?i)\\b(?:recruiter|recruiting|talent|people|hr|human resources|sales|account executive|"
                    + "account manager|business development|bdr|sdr|marketing|brand|pr|communications|finance|"
                    + "accounting|tax|legal|counsel|attorney|lawyer|compliance|payroll|office manager|"
                    + "executive assistant|receptionist|logistics|warehouse|supply chain|procurement|policy|"
                    + "public affairs|government|partner manager|customer success|solutions consultant|"
                    + "product manager|product owner|project manager|program manager|designer|ux|ui|content|"
                    + "copywriter|writer|curator|translator|editor|operations|transcription|subtitling|"
                    + "annotator|annotation|linguist|strategist|cs|pm|po)\\b"
                    + "|채용|인사|피플|영업|세일즈|마케팅|홍보|재무|회계|세무|법무|변호사|총무|물류|구매|운영|"
                    + "고객지원|디자인|디자이너|기획|콘텐츠|에디터|번역|비서"
    );

    private static final Pattern EXPLICIT_TECH_ROLE_OVERRIDE = Pattern.compile(
            "(?i)\\b(?:software|backend|back-end|front-?end|full-?stack|mobile|ios|android|ui|web|"
                    + "firmware|embedded|ai|ml|machine\\s+learning|data|security|cloud|infra|devops|sre|platform)\\s+"
                    + "(?:engineer|developer|architect)\\b"
    );

    private static final Pattern STRONG_TECH_TITLE_PATTERN = Pattern.compile(
            "(?i)\\b(?:engineer|developer|programmer|architect|sre|devops|devsecops|mlops|aiops|sysadmin|dba|"
                    + "qa|sdet|scientist|researcher|firmware|embedded|frontend|front-end|backend|back-end|"
                    + "fullstack|full-stack|ios|android|flutter|react native|cybersecurity|infosec|pentest|"
                    + "member of technical staff|swe|fde)\\b"
                    + "|개발자|엔지니어|아키텍트|프로그래머|연구원|보안|인프라|데브옵스|데이터\\s*분석|데이터\\s*사이언|머신러닝|딥러닝"
    );

    private static final Pattern FELLOWSHIP_TITLE_PATTERN = Pattern.compile(
            "(?i)전문연구요원|AI\\s*FELLOWSHIP"
    );

    private static final Pattern TECH_CONTEXT_PATTERN = Pattern.compile(
            "(?i)\\b(?:engineering|r&d|research|ai|ml|tech|data|security)\\b|개발|기술|엔지니어링|연구"
    );

    private static final Pattern STRICT_ENTRY_PATTERN = Pattern.compile(
            "(?i)\\b(?:new grad|new graduate|intern|internship|university grad|university graduate|"
                    + "entry[- ]?level|campus)\\b|신입|인턴|채용\\s*연계형"
    );

    private static final Pattern JUNIOR_PATTERN = Pattern.compile(
            "(?i)\\b(?:junior|jr\\.?)\\b|주니어|0\\s*[~\\-–]\\s*[123]\\s*년|1\\s*[~\\-–]\\s*[23]\\s*년|경력\\s*무관|연차\\s*무관|초급"
    );

    private static final Pattern MENTOR_JUNIOR_FALSE_POSITIVE = Pattern.compile(
            "(?i)\\b(?:mentor(?:ing)?|coach(?:ing)?|guid(?:e|ing)|manag(?:e|ing)|lead(?:ing)?|train(?:ing)?|"
                    + "hir(?:e|ing)|support(?:ing)?)\\s+(?:more\\s+)?(?:junior|jr\\.?)\\b"
    );

    private static final Pattern EXPERIENCED_TITLE_PATTERN = Pattern.compile(
            "(?i)\\b(?:senior|sr\\.?|staff|principal|lead|manager|director|head|vp|chief|architect|executive|postdoctoral)\\b"
                    + "|시니어|리드|팀장|실장|매니저|디렉터|책임|수석|\\(\\s*(?:[3-9]|1\\d)\\s*[~\\-–]\\s*\\d+\\s*년|"
                    + "\\(\\s*(?:[2-9]|1\\d)\\s*년\\s*이상|\\b(?:[3-9]|1\\d)\\+\\s*years?\\b"
    );

    private static final Pattern EXPERIENCED_BODY_PATTERN = Pattern.compile(
            "(?i)\\b(?:[3-9]|1\\d)\\+?\\s*years?\\s+(?:of\\s+)?(?:professional\\s+|relevant\\s+|industry\\s+)?experience\\b"
                    + "|(?:[3-9]|1\\d)\\s*년\\s*이상(?:의)?\\s*(?:실무|개발|관련|경력)"
    );

    private static final Pattern URL_PATTERN = Pattern.compile("(?i)https?://\\S+");

    private static final Pattern TALENT_POOL_TITLE_PATTERN = Pattern.compile(
            "(?i)인재\\s*풀|인재\\s*등록|채용\\s*관심\\s*등록|입사\\s*관심\\s*등록"
                    + "|\\bexpression\\s+of\\s+interest\\b"
                    + "|\\btalent\\s+pool\\b"
                    + "|\\bdon['’]?t\\s+see\\s+(?:a|the|your)\\s+(?:role|job|position)\\b"
                    + "|\\bfuture\\s+(?:opportunities|openings)\\b"
                    + "|^(?:join\\s+(?:our|the)\\s+)?talent\\s+(?:community|network)(?:\\s*[-–:|(].*)?$"
                    + "|^general\\s+(?:application|interest|consideration|submission)(?:\\s*[-–:|(].*)?$"
    );

    public boolean isTalentPoolPosting(String title) {
        if (title == null || title.isBlank()) {
            return false;
        }
        return TALENT_POOL_TITLE_PATTERN.matcher(title).find();
    }

    public boolean hasUsableTextBody(String cleanedBody) {
        if (cleanedBody == null || cleanedBody.isBlank()) {
            return false;
        }
        String withoutUrls = URL_PATTERN.matcher(cleanedBody).replaceAll("");
        int nonWhitespaceCount = 0;
        for (int i = 0; i < withoutUrls.length(); i++) {
            if (!Character.isWhitespace(withoutUrls.charAt(i))) {
                nonWhitespaceCount++;
                if (nonWhitespaceCount >= MIN_USABLE_TEXT_CHARS) {
                    return true;
                }
            }
        }
        return false;
    }

    public boolean isKoreaPosting(FetchedAtsJob job, String cleanedBody) {
        String locStr = String.join(" | ", job.locations());
        if (KR_LOC_PATTERN.matcher(locStr).find()) {
            return true;
        }
        // Only fall back to title/body Korea cues when location is missing or generic
        // so explicit overseas locations (e.g. Tokyo, San Francisco) written in Korean are rejected.
        boolean isGenericLoc = locStr.isBlank() || GENERIC_LOCATION_PATTERN.matcher(locStr.trim()).matches();
        if (!isGenericLoc) {
            return false;
        }
        if (KR_LOC_PATTERN.matcher(job.title()).find()) {
            return true;
        }
        if (countHangulChars(cleanedBody) >= MIN_HANGUL_CHARS_FOR_KOREA) {
            return true;
        }
        return cleanedBody != null && KR_LOC_PATTERN.matcher(cleanedBody).find();
    }

    public JobDomain classifyJobDomain(String title, String department) {
        String safeTitle = title == null ? "" : title;
        String safeDept = department == null ? "" : department.toLowerCase(Locale.ROOT);

        boolean hasExplicitTechOverride = EXPLICIT_TECH_ROLE_OVERRIDE.matcher(safeTitle).find();
        if (NON_IT_PHYSICAL_ENGINEERING.matcher(safeTitle).find() && !hasExplicitTechOverride) {
            return JobDomain.NON_IT;
        }
        if (NON_DEV_TITLE_PATTERN.matcher(safeTitle).find() && !hasExplicitTechOverride) {
            return JobDomain.NON_IT;
        }
        if (STRONG_TECH_TITLE_PATTERN.matcher(safeTitle).find()) {
            return JobDomain.IT;
        }
        if (FELLOWSHIP_TITLE_PATTERN.matcher(safeTitle).find()
                && TECH_CONTEXT_PATTERN.matcher(safeTitle + " " + safeDept).find()) {
            return JobDomain.IT;
        }
        return JobDomain.NON_IT;
    }

    public SeniorityLevel classifySeniority(String title, String cleanedBody) {
        String safeTitle = title == null ? "" : title;
        String sanitizedBody = cleanedBody == null
                ? ""
                : MENTOR_JUNIOR_FALSE_POSITIVE.matcher(cleanedBody).replaceAll(" ");

        boolean titleStrictEntry = STRICT_ENTRY_PATTERN.matcher(safeTitle).find();
        boolean titleJunior = JUNIOR_PATTERN.matcher(safeTitle).find();
        boolean titleExperienced = EXPERIENCED_TITLE_PATTERN.matcher(safeTitle).find();

        if (titleStrictEntry) {
            return SeniorityLevel.ENTRY_INTERN;
        }
        if (titleJunior && !titleExperienced) {
            return SeniorityLevel.JUNIOR;
        }
        if (titleExperienced) {
            return SeniorityLevel.EXPERIENCED;
        }

        if (STRICT_ENTRY_PATTERN.matcher(sanitizedBody).find()) {
            return SeniorityLevel.ENTRY_INTERN;
        }
        if (JUNIOR_PATTERN.matcher(sanitizedBody).find()) {
            return SeniorityLevel.JUNIOR;
        }
        if (EXPERIENCED_BODY_PATTERN.matcher(sanitizedBody).find()) {
            return SeniorityLevel.EXPERIENCED;
        }
        return SeniorityLevel.UNSPECIFIED;
    }

    private int countHangulChars(String text) {
        if (text == null || text.isEmpty()) {
            return 0;
        }
        int count = 0;
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c >= '\uAC00' && c <= '\uD7A3') {
                count++;
                if (count >= MIN_HANGUL_CHARS_FOR_KOREA) {
                    return count;
                }
            }
        }
        return count;
    }
}
