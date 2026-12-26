# 2차 확장 분석·탐색·하이브리드 게이팅 통합 기술 설계 (Phase 5)

관련 명세: [공고 필터링·URL 공유 및 대시보드 탐색](../specs/filtering-and-navigation.md), [연관·비교·연차 격차·개인 역량 갭 분석](../specs/comparative-and-personal-analysis.md), [기술 수요 추이·기업별 분석 및 하이브리드 기능 게이팅](../specs/trends-and-company-analysis.md)  
관련 결정: [ADR 0001 공고 출처](../decisions/0001-job-posting-sources.md), [ADR 0002 기술 스택](../decisions/0002-free-tier-tech-stack.md), [ADR 0003 언어·프레임워크](../decisions/0003-language-and-framework.md)  
연계 설계: [MVP 공고 수집·정제·집계 파이프라인 설계](mvp-data-pipeline.md), [MVP 조회 API·대시보드 및 배포 경계 설계](mvp-api-dashboard.md) · 화면 기준: [디자인 가이드](../DESIGN.md) · 보안 기준: [보안 가이드](../SECURITY.md)

이 문서는 2026-12-26 `/grill-me`로 확정된 2차 확장 8개 기획(`INT-009` 경력 필터·URL 공유, `INT-011` 수요 추이, `INT-012` 기술 연관, `INT-013` 직무 비교, `INT-014` 무로그인 개인 역량 분석, `INT-015` 기업별 분석, `INT-017` 연차별 격차 비교, `INT-018` 직무 탐색·키워드 검색·차트 연동)을 **기존 3-컨테이너(Nginx + Spring Boot + PostgreSQL), 무료 티어, 무로그인, 조회 시 외부 LLM 호출 0회, 원문 문장 미저장(`quote_storage_allowed=FALSE`)** 경계 안에서 구현하기 위한 통합 기술 설계다.

## 아키텍처 원칙과 변경 경계

- **보존할 MVP 경계**:
  - 기존 무필터 대시보드 경로(`GET /api/v1/roles`, `GET /api/v1/roles/{roleCode}/demand`, `GET /api/v1/roles/{roleCode}/items/{skillId}/evidence`)의 응답 계약과 하위 호환성을 유지한다.
  - 기존 Flyway 마이그레이션(`V1__init_schema.sql`, `V2__expand_skill_aliases.sql`)은 수정하지 않고 신규 `V3` 인덱스 마이그레이션만 추가한다([REVIEW.md](../../REVIEW.md) `R-02`). 근무 지역 필터는 `INT-019`로 분리 보류되었으므로 `job_postings` 컬럼 추가나 수집기(`collector/`) 변경이 필요 없다.
  - 허용 미확인 출처(공개 ATS 3종)의 원문 문장·본문은 DB에 저장하거나 API로 내려주지 않는다.
  - **신규 외부 라이브러리 도입 0건**: 백엔드는 기존 Spring Boot 4.2 + PostgreSQL JDBC/JPA, 프런트엔드는 기존 React 19 + TypeScript + Vite 8 + `@tanstack/react-query` + `react-router`에 경량 인라인 SVG 차트(덤벨·다중 추이·비교 막대)를 직접 구현해 번들 크기와 8개 CSS 테마 토큰 호환성을 유지한다.
- **스냅샷 vs 인덱스 최적화 조회 SQL**:
  - 무필터(`seniority=ALL`) 대시보드 조회는 기존 `role_summary_snapshots` / `role_item_demand_snapshots`를 그대로 읽어 초고속 응답한다.
  - 경력 필터(`seniority != ALL`), 연관 분석(`INT-012`), 직무 비교(`INT-013`), 연차 격차(`INT-017`), 개인 역량 갭(`INT-014`), 수요 추이(`INT-011`), 기업 분석(`INT-015`)은 조합 스냅샷 폭발을 피하기 위해 **인덱스 최적화된 읽기 전용 SQL**로 계산한다.
  - 6개월 기준 분석(`INT-009`, `INT-012`, `INT-013`, `INT-014`, `INT-017`)과 근거 조회는 모두 `role_summary_snapshots.computed_at`을 `windowEnd`, `windowEnd - 6개월(KST)`을 `windowStart`로 고정해 대시보드 수치와 근거 `totalCount`의 **1:1 정합성**을 보장한다. 장기 시계열(`INT-011`, 월별 12개월/분기별 24개월)과 기업별 분석(`INT-015`, 최근 12개월)은 동일한 `windowEnd` 기준에서 각 기간 버킷·12개월 경계를 명시 적용한다.

## 데이터베이스 인덱스 확장 (Flyway `V3`)

`backend/src/main/resources/db/migration/V3__add_phase5_analytics_indexes.sql`

- 기존 `job_postings` 스키마(`seniority_level`, `company_name`, `role_category_code`, `aggregation_base_at`)와 `job_requirements` 스키마를 그대로 활용하고, 읽기 분석 쿼리용 복합 인덱스 3종만 추가한다:
  1. `idx_job_postings_analytics_seniority ON job_postings (job_domain, extraction_status, role_category_code, seniority_level, aggregation_base_at)` — 경력 필터(`INT-009`)·직무 비교(`INT-013`)·연차 격차(`INT-017`)
  2. `idx_job_postings_analytics_company ON job_postings (job_domain, extraction_status, company_name, role_category_code, aggregation_base_at)` — 기업별 분석(`INT-015`)
  3. `idx_job_requirements_skill_posting ON job_requirements (skill_id, posting_id, requirement_type)` — 기술 연관 자기조인(`INT-012`)·타 직군 교차 검색(`INT-014`)·추이(`INT-011`)

## 동작 흐름 (대표 종단 사례)

### 사례 1: 하이브리드 게이팅 + 경력 필터·키워드 탐색·연관 근거 1:1 조회 (`INT-009`, `INT-018`, `INT-012`)
1. SPA 진입 시 `AppShell`이 `GET /api/v1/features`와 `GET /api/v1/roles`를 병렬 호출한다.
2. `FeatureAvailabilityService`가 DB에서 `trends`·`companies`·`experienceGap`·`roleComparison`·`personalGap`의 전역 기준 충족 여부를 계산해 `enabled`, `currentCount`, `requiredCount`, `reasonCode`를 반환한다.
3. 전역 미달 기능은 상단 내비게이션에서 자동 숨김 처리된다. 사용자가 URL로 직접 진입하면 `데이터 축적 중 (현재 N / 공개 기준 M)` 안내 카드를 표시하고, `?preview=all` 또는 `VITE_ENABLE_PREVIEW_FEATURES=true`이면 `미리보기` 배지와 함께 화면을 연다.
4. 사용자가 대시보드에서 `seniority=ENTRY_INTERN`을 선택하면 URL이 `/roles/BACKEND?seniority=ENTRY_INTERN`으로 동기화되고(`localStorage`에는 직무 상태—마지막 선택 직무·최근 본 직무 최대 4개—만 저장하며 필터 조건은 저장하지 않음), `GET /api/v1/roles/BACKEND/demand?requirementType=ALL&seniority=ENTRY_INTERN` 응답의 `excludedUnspecifiedCount`와 `lowSampleWarning`(`1~4`건)을 표본 스트립에 표시한다.
5. 사용자가 상단 `기술 스택 Top 10`에서 `Java` 막대를 클릭하면 하단 통합 키워드 상세 표의 `Java` 행으로 스크롤·펼침되고, `GET /api/v1/roles/BACKEND/associations/{javaSkillId}?seniority=ENTRY_INTERN&limit=5`를 지연 로드해 `함께 자주 요구되는 기술 Top 5`를 보여 준다.
6. 사용자가 연관 항목 `Spring Boot · 15건(75%)`을 클릭하면 `GET /api/v1/roles/BACKEND/items/{javaSkillId}/evidence?requirementType=ALL&seniority=ENTRY_INTERN&coSkillId={springBootId}`로 두 기술을 동시에 요구한 15건의 근거 드로어를 1:1로 연다.

### 사례 2: 무로그인 개인 역량 분석 + 지금 보완할 추천 역량 Top 3 (`INT-014`)
1. `/personal-gap` 진입 시 프런트엔드 `UserProfileStore`(`LocalStorageUserProfileStore`, 시크릿 모드 오류 시 메모리 폴백)에서 `targetRoleCode`, `ownedSkillIds[]`, `customSkillLabels[]`를 복원한다.
2. 사용자가 검색 콤보박스에 `k8s`를 입력하면 `GET /api/v1/skills/catalog`의 별칭 매핑으로 즉시 `Kubernetes`(`skillId`)를 찾아 체크한다. 사전에 없는 단어는 `통계 매칭 제외` 안내와 함께 `customSkillLabels[]`에 보관한다.
3. `POST /api/v1/personal-gap/analyze`(읽기 전용 계산, DB 쓰기 0건)에 `{ targetRoleCode, ownedSkillIds, seniority }`를 보내면 서버가 다음을 한 번에 계산해 반환한다:
   - `matchedTechStacks[]` / `missingTechStacks[]`, `matchedCompetencies[]` / `missingCompetencies[]` (미보유는 필수 비중 우선 → 전체 출현율 순)
   - `topRecommendations[]` (기술 스택·직무 역량 구분 없이 미보유 전체 중 필수 비중 우선 Top 3): 단계 라벨(`1단계 · 필수 핵심` / `2단계 · 실무 확장` / `3단계 · 심화·우대`), 실제 `appearancePct`, 정적 큐레이션 사전(`skill-learning-guides.yml`, 상위 40~50개 핵심 기술·역량) 또는 규칙 폴백 한 줄 액션 팁, `coOccurringSkills[]`(`INT-012` 상위 2~3개), 근거 드로어 연결용 `skillId`
   - `crossRoleMatches[]` (10개 IT 직무별 요구 비중 가중 매칭률 `%`, 일치 항목 수, 직무 전체 분석 공고 수)

## REST API 확장 계약 (`/api/v1`, 공개 읽기 전용)

모든 신규·확장 엔드포인트는 인증 없이 조회 가능하며 DB 상태를 변경하지 않는다. 잘못된 enum/파라미터는 `400 Bad Request`, 미존재 `roleCode`/`skillId`/`companyName`은 `404 Not Found` 표준 에러 JSON을 반환한다.

| 엔드포인트 | 질의 / 요청 파라미터 | 핵심 응답 필드 | 연결 명세 |
| --- | --- | --- | --- |
| `GET /api/v1/features` | 없음 | `computedAt`, `features`: `{ trends, companies, experienceGap, roleComparison, personalGap }` (각 `enabled`, `currentCount`, `requiredCount`, `reasonCode`) | [추이·기업·게이팅](../specs/trends-and-company-analysis.md) |
| `GET /api/v1/roles/{roleCode}/demand` *(확장)* | `requirementType`, `seniority`(`ALL`\|`ENTRY_INTERN`\|`JUNIOR`\|`EXPERIENCED`, 기본 `ALL`) | 기존 `RoleDemandResponse` + `appliedSeniority`, `excludedUnspecifiedCount`, `lowSampleWarning` | [필터링·탐색](../specs/filtering-and-navigation.md) |
| `GET /api/v1/roles/{roleCode}/items/{skillId}/evidence` *(확장)* | `requirementType`, `seniority`, `coSkillId`(선택, `INT-012`), `companyName`(선택, `INT-015`), `periodBucket`(선택, `YYYY-MM`\|`YYYY-Q1`..`Q4`, `INT-011`), `page`, `size` | 기존 `EvidenceResponse` 유지(`totalCount`는 모든 확장 화면 수치와 1:1 일치, `companyName` 지정 시 최근 12개월·최신순) | 전체 3종 명세 |
| `GET /api/v1/skills/catalog` | 없음 | `skills[]` (`skillId`, `canonicalName`, `itemType`, `aliases[]`) | [필터링·탐색](../specs/filtering-and-navigation.md), [연관·비교·개인 갭](../specs/comparative-and-personal-analysis.md) |
| `GET /api/v1/roles/{roleCode}/associations/{skillId}` | `seniority`, `limit`(기본 5, 최대 20) | `roleCode`, `roleTotalPostings`, `baseSkill`, `basePostingCount`, `sufficientSample`, `associatedItems[]` (`skillId`, `canonicalName`, `itemType`, `coOccurrenceCount`, `coOccurrencePct`) | [연관·비교·개인 갭](../specs/comparative-and-personal-analysis.md) |
| `GET /api/v1/compare/roles` | `roleCodes`(콤마 구분 2~3개), `requirementType`, `seniority` | `roles[]` (`roleCode`, `roleName`, `totalPostings`), `sampleSkewWarning`, `commonTechStacks[]`, `distinctTechStacks[]`, `commonCompetencies[]`, `distinctCompetencies[]` | [연관·비교·개인 갭](../specs/comparative-and-personal-analysis.md) |
| `GET /api/v1/roles/{roleCode}/experience-gap` | `requirementType`(기본 `ALL`) | `roleCode`, `entryJuniorPostings`, `experiencedPostings`, `unspecifiedExcludedCount`, `sufficientSample`, `ruleSummary` (`entryCommonHighlights[]`, `experiencedKeyHighlights[]`, `summaryText`), `items[]` (`entryJuniorPct`, `experiencedPct`, `gapPctPoints`, `gapTag`: `EXPERIENCED_KEY`\|`COMMON_CORE`\|`ENTRY_HIGHER`\|`NEUTRAL`) | [연관·비교·개인 갭](../specs/comparative-and-personal-analysis.md) |
| `POST /api/v1/personal-gap/analyze` | Body: `{ targetRoleCode, ownedSkillIds[], seniority? }` | `targetRole`, `totalPostings`, `excludedUnspecifiedCount`, `lowSampleWarning`, `matchedTechStacks[]`, `missingTechStacks[]`, `matchedCompetencies[]`, `missingCompetencies[]`, `topRecommendations[]`(Top 3), `crossRoleMatches[]` | [연관·비교·개인 갭](../specs/comparative-and-personal-analysis.md) |
| `GET /api/v1/roles/{roleCode}/trends` | `granularity`(`MONTH`\|`QUARTER`, 기본 `MONTH`), `requirementType`(기본 `ALL`), `skillIds`(최대 5개, 미지정 시 상위 3개) | `granularity`, `windowMonths`(12\|24), `validBucketCount`, `sufficientData`, `buckets[]` (`bucketKey`, `totalPostings`, `lowSample`), `series[]` (`skillId`, `canonicalName`, `points[]`: `postingCount`, `percentage`, `deltaPctPoints`) | [추이·기업·게이팅](../specs/trends-and-company-analysis.md) |
| `GET /api/v1/companies` | 없음 | `windowMonths`(12), `companies[]` (`companyName`, `totalPostings`, `roleCounts[]`, `firstSeenMonth`, `lastSeenMonth`) | [추이·기업·게이팅](../specs/trends-and-company-analysis.md) |
| `GET /api/v1/companies/analysis` | `companyName`(필수, 공백·특수문자 안전 처리), `roleCode`(선택, 미지정 시 기업 전체 IT), `requirementType`(기본 `ALL`) | `companyName`, `roleCode`, `windowMonths`(12), `totalPostings`, `distinctMonths`, `lowSampleWarning`, `availableRoles[]`, `techStacks[]`, `competencies[]` (`postingCount`, `percentage`, `requiredCount`, `preferredCount`, `repeatBasis`: `MULTI_MONTH`\|`MULTI_POSTING`\|`NONE`, `activeMonths[]`) | [추이·기업·게이팅](../specs/trends-and-company-analysis.md) |

*(참고: 기업 분석은 공백·`/`·`.` 등 특수문자가 포함된 기업명을 안전하게 전달하기 위해 경로 세그먼트 대신 쿼리 파라미터 `GET /api/v1/companies/analysis?companyName=...`를 사용한다.)*

### 백엔드 패키지 배치 (`REVIEW.md` `R-06` 경계 준수)

- 핵심 수집·추출 패키지(`collector/`, `dedup/`, `extraction/`, `llm/`)는 건드리지 않고, 모든 Phase 5 조회 로직을 `com.roleatlas.api` 내부로 격리한다:
  - `FeatureGateController` / `FeatureAvailabilityService` + `FeatureGateProperties`(`roleatlas.features.*` 임계치 외부 설정)
  - `RoleDashboardController` / `RoleDashboardQueryService` / `EvidenceQueryService` (기존 무필터 경로 보존 + 선택 필터 확장)
  - `AnalyticsExpansionController` + 도메인별 읽기 서비스(`SkillCatalogQueryService`, `SkillAssociationQueryService`, `RoleComparisonQueryService`, `ExperienceGapQueryService`, `PersonalGapAnalysisService` + `SkillLearningGuideCatalog`, `DemandTrendQueryService`, `CompanyAnalysisQueryService`)
- `PersonalGapAnalysisService`의 `지금 보완할 추천 역량 Top 3` 단계 라벨 규칙:
  - `requiredPct >= preferredPct && requiredPct >= 25.0` → `1단계 · 필수 핵심`
  - `requiredPct >= preferredPct` (또는 전체 출현율 `>= 20.0`) → `2단계 · 실무 확장`
  - 그 외(`preferredPct > requiredPct` 우대 중심) → `3단계 · 심화·우대`
- 정적 큐레이션 사전: `backend/src/main/resources/skill-learning-guides.yml`(상위 40~50개 핵심 기술·역량의 한 줄 액션 팁). 사전에 없는 항목은 `"{canonicalName}은(는) {roleName} 공고의 {appearancePct}%에서 요구되며 {coSkills}와 함께 자주 등장합니다. 근거 공고의 자격 요건을 확인해 실습 범위를 잡아 보세요."` 규칙 템플릿으로 폴백한다.

## 프런트엔드 구조·상태 소유자·8개 테마 규칙

### 라우팅 및 내비게이션

- `/` 또는 `/roles/:roleCode` — 직무별 대시보드 + 경력 필터(`INT-009`) + 직군 콤보박스·최근 본 직무·키워드 상세 표·행 펼침(`INT-018`, `INT-012`)
- `/compare` — 직무 간 비교(`INT-013`)
- `/experience-gap` — 연차별 역량 격차 비교(`INT-017`, 전역 게이트)
- `/personal-gap` — 무로그인 개인 역량 분석(`INT-014`)
- `/trends` — 기술 수요 추이(`INT-011`, 전역 게이트)
- `/companies` — 기업별 역량 분석(`INT-015`, 전역 게이트)

### 상태 소유자

| 상태 | 소유 위치 | 동작 규칙 |
| --- | --- | --- |
| 기능 활성화 여부 (`GET /api/v1/features`) | React Query (`staleTime: 5분`) | 전역 미달 시 내비게이션 자동 숨김; 직접 URL 진입 시 축적 중 카드; `?preview=all` / 개발 플래그 시 `미리보기` 배지와 함께 노출 |
| 조회 조건 (직무·`type`·`seniority`·`item`·비교 직무·기간 등) | URL 경로·쿼리 (`useSearchParams`) | 우선순위 `URL > localStorage(직무만) > 서버 기본값`; 무효 파라미터는 기본값 복구 + 짧은 안내 + `replaceState`; 직무 전환 시 `type`·`seniority` 유지, `item`·표 검색어·펼침 초기화 |
| 마지막 선택 직무, 최근 본 직무(최대 4개), 개인 보유 기술·목표 직무 | `UserProfileStore` 인터페이스 (`LocalStorageUserProfileStore`) | UI 컴포넌트에서 `localStorage` 직접 호출 금지; 시크릿 모드·저장 실패 시 메모리 폴백; 추후 로그인 도입 시 `ApiUserProfileStore`로 교체 가능 |
| 키워드 상세 표 검색어·카테고리/성향 필터·정렬·펼친 행 | 페이지 로컬 React state | 직무 전환 시 검색어·펼친 행 초기화(기존 Phase 4 회귀 방지) |

### 8개 고대비 테마 토큰 확장 ([디자인 가이드](../DESIGN.md) 준수)

- `frontend/src/styles/tokens.css`의 `:root`와 **8개 `[data-theme="..."]` 블록 전체**에 아래 시맨틱 토큰을 동시 추가하고, `app.css` 및 인라인 SVG 차트 컴포넌트에는 하드코딩 색상을 0건으로 유지한다:
  - `--chart-entry`, `--chart-experienced`, `--chart-connector` (덤벨 차트)
  - `--chart-series-1` ~ `--chart-series-5` (수요 추이·직무 비교 다중 시리즈, 8개 테마 모두 WCAG 2.2 AA 대비 검증)
  - `--badge-repeat-bg`, `--badge-repeat-fg`, `--badge-warning-bg`, `--badge-warning-fg`, `--badge-preview-bg`, `--badge-preview-fg`
- 색상 단독 의존 금지: 모든 상태(`필수 핵심`/`경력 핵심`/`시기 반복`/`다건 반복`/`소표본`/`미리보기`)에 텍스트 배지를 항상 병기하고, 차트에는 표 보기 또는 접근성 요약 텍스트를 함께 제공한다.

## 예외와 복구

| 실패 · 예외 상황 | 사용자가 보게 될 상태 | 복구 방법 |
| --- | --- | --- |
| 전역 기준 미달 기능 URL 직접 진입(`/trends`, `/companies`, `/experience-gap`) | 404·빈 차트 대신 `데이터 축적 중 (현재 N / 공개 기준 M)` 안내 카드 + 대시보드 복귀 버튼 | 일일 배치 누적 시 무배포 자동 활성화; 개발·검증은 `?preview=all` 사용 |
| 무효 URL 쿼리(`?seniority=FOO`, `?roles=NOPE`) | 오류 화면 없이 기본값 복구 + 짧은 복구 안내 + `replaceState` URL 정규화 | 유효한 조건 선택으로 즉시 정상 조회 |
| 필터·직무 조합 결과 `0`건 또는 연차 한쪽 표본 `< 3`건 | 비율/`%p` 숨김 + 빈 상태 또는 표본 부족 안내 + `필터 초기화` 버튼 | 필터 초기화 또는 다른 직무 선택 |
| `localStorage` 손상·비활성(시크릿 모드) | `LocalStorageUserProfileStore`가 메모리 저장소로 무중단 폴백 | 세션 내 정상 동작, 저장소 복구 시 자동 재저장 |
| `POST /api/v1/personal-gap/analyze`에 만료/미존재 `skillId` 포함 | 존재하지 않는 `targetRoleCode`만 `404`, 유효하지 않은 `skillId`는 안전 무시해 부분 손상 방지 | 카탈로그 재동기화 시 자동 정리 |
| 추이 차트 기간 버킷 공고 `0`건 / `1~4`건 | `0`건은 `percentage: null`(선 끊김, `0%`와 구분), `1~4`건은 `lowSample: true`(점선·주의 배지) | 다음 유효 기간부터 선 재개 |
| `INT-012` 기준 기술 공고 `< 3`건 | 비율 숨김 + `기준 공고 N건(권장 3건 이상)` 소표본 안내 | 다른 기술 선택 또는 전체 경력 보기 전환 |

## 테스트 경계(Seam) 및 검증 전략

신규 저수준 테스트 심을 늘리지 않고 기존 저장소에서 검증된 **최고 수준 외부 경계 2곳**만 사용해 구현 세부가 아닌 외부 관찰 동작(HTTP 계약·DOM 상호작용)을 검증한다.

1. **백엔드 최고 경계 심 (기존 유지)**: `MockMvc` + Testcontainers `PostgreSQL 17` (`RoleDashboardApiIntegrationTest` / `PostgresIntegrationTestBase` 패턴)
   - 시간 경계(6개월·12개월·24개월 버킷)는 기존 `RateLimitAndProviderWiringIntegrationTest` 선례대로 `@Primary Clock.fixed` 빈으로 고정한다.
   - 검증 범위: Flyway `V1→V2→V3` 적용, `GET /api/v1/features` 임계치 경계(`2개월`/`20건`/`3건`), `demand`+`evidence` `seniority`/`coSkillId`/`companyName`/`periodBucket` 1:1 정합성, `UNSPECIFIED` 제외 건수, `INT-013` 공통/특화·표본 편차 경고, `INT-017` `%p`·태그·규칙 요약 폴백, `INT-014` Top 3·정적/규칙 팁·가중 교차 매칭, `INT-011` `0건(null)` vs `0%` vs `소표본`, `INT-015` `MULTI_MONTH`/`MULTI_POSTING` 반복 판정.
2. **프런트엔드 최고 경계 심 (기존 유지)**: `AppRoutes` + `MemoryRouter` + `QueryClientProvider` + `globalThis.fetch` 스텁 (`App.test.tsx` 패턴)
   - 검증 범위: URL 우선순위(`URL > localStorage > default`), 무효 쿼리 복구·`replaceState`, 직무 전환 시 `type`·`seniority` 유지 및 `item`·표 초기화, 직군 콤보박스 키보드 탐색·최근 본 직무 칩, 상단 막대 클릭 → 표 행 펼침 → 동시 출현 근거 드로어, `UserProfileStore` 복원 및 시크릿 폴백, 하이브리드 게이팅 메뉴 숨김·직접 진입 카드·`?preview=all` 미리보기, 8개 테마 토큰 일치·하드코딩 색상 0건.
