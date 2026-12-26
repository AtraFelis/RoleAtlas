# RoleAtlas 2차 확장(Phase 5) 구현 실행 계획

목표: 2026-12-26 `/grill-me`로 확정된 2차 확장 기능 명세 3종([필터링·탐색](../../specs/filtering-and-navigation.md), [연관·비교·연차 격차·개인 갭](../../specs/comparative-and-personal-analysis.md), [수요 추이·기업 분석·게이팅](../../specs/trends-and-company-analysis.md))과 통합 기술 설계([Phase 5 통합 설계](../../design-docs/phase5-analytics-expansion.md))를 **6개의 수직 PR(5A~5F)** 로 분할 구현한다.

제외 범위: 회원 로그인/인증, 공공기관(알리오) 출처·기업 규모·근무 지역 필터([INT-019](../../intents/draft/019-public-and-company-size-filters.md)), 신규 직무 감지([INT-016](../../intents/draft/016-emerging-roles.md)), 실시간 LLM 학습 가이드·요약 생성, 신규 외부 라이브러리 도입, 유료 인프라·API 과금.

완료 조건: 5A~5F 각 PR이 [REVIEW.md](../../../REVIEW.md)의 위험 점수·필수 CI 3종·Codex/Gemini 리뷰 게이트를 통과해 `main`에 병합되고, 로컬 Docker Compose 종단 기동에서 8개 확장 기능과 하이브리드 게이팅(`?preview=all` 포함)이 8개 고대비 테마로 정상 동작한다.

## 분할 원칙 (PR Review Lite 100KB 한도 · 위험도 경계)

- 고위험 경로(`db/migration/`)를 **5A 단일 PR**로 격리(수동 병합 1회)하고, **5B~5F**는 비핵심 조회 API(`com.roleatlas.api`) + 프런트엔드(`frontend/`) 중심의 `risk:medium` 수직 PR로 구성해 CI 3종 + `gemini-helium` + Codex 통과 시 연속 자동 병합이 가능하게 한다.
- *(선택 보완 메모 — 외부 공개 전 필수)* 3번 ATS 약관 점검에서 확인된 `AshbyAtsClient.java`의 `isListed: false` 필터링은 고위험 경로(`collector/`)이므로, 사용자 승인 시 5A 또는 별도 소형 고위험 PR로 함께 처리한다.

## 진행 순서

- [x] **Phase 5-0 · 기획 채택 정리·`/grill-me` 기능 명세 3종·통합 설계·실행 계획 확정**:
  - 채택 8건 `docs/intents/accepted/` 이동 및 `draft/` 정리(`016`·`019`만 유지, 동결 링크 `scripts/check-docs.mjs` `frozenLegacyLinks` 보존).
  - `/grill-me`로 기능 명세 3종(`filtering-and-navigation.md`, `comparative-and-personal-analysis.md`, `trends-and-company-analysis.md`), 통합 설계(`phase5-analytics-expansion.md`), 실행 계획 작성 완료.
- [ ] **Phase 5A · Flyway `V3` 분석 인덱스 마이그레이션 (`PR 5A`, `risk:high` 수동 병합)**:
  - `V3__add_phase5_analytics_indexes.sql` 작성(경력·기업·연관 조회 복합 인덱스 3종).
  - *(사용자 승인 시 동시 포함 가능: `AshbyAtsClient.java` `isListed: false` 필터링 + `AtsCollectorPipelineIntegrationTest` 회귀 테스트)*
  - 검증: `SchemaAndSourceSyncIntegrationTest`(`V1→V2→V3` + JPA `validate`), `./gradlew test --no-daemon`.
- [ ] **Phase 5B · 하이브리드 게이팅 API + `INT-009` 경력 필터/URL 공유 + `INT-018` 직무 탐색·키워드 상세 표 (`PR 5B`, `risk:medium`)**:
  - 백엔드: `GET /api/v1/features`(`FeatureAvailabilityService` + `roleatlas.features.*`), `GET /api/v1/roles/{roleCode}/demand` 및 `/evidence`에 `seniority` 파라미터 확장(무필터 스냅샷 경로 보존 + `excludedUnspecifiedCount`·`lowSampleWarning` + 1:1 근거 정합성), `GET /api/v1/skills/catalog`.
  - 프런트: `FeatureGate` + `?preview=all`, `UserProfileStore`(`LocalStorageUserProfileStore` + 메모리 폴백), URL 동기화·무효 파라미터 복구·`replaceState`·필터 링크 복사, 경력 4버튼 필터 바, 고정 10종 탭 유지 + 직군 검색 콤보박스·최근 본 직무 칩(최대 4개), 상단 Top 10 막대 → 하단 통합 키워드 상세 표(검색·카테고리·필수/우대 중심·다중 정렬·행 펼침 → `EvidenceDrawer`), 8개 테마 신규 토큰 확장.
  - 검증: `MockMvc`+Testcontainers 통합 테스트, `App.test.tsx` 계열 Vitest, `npm run typecheck && npm test && npm run build`, 하드코딩 색상 0건 검사.
- [ ] **Phase 5C · `INT-012` 기술 스택 연관 분석 + `INT-013` 직무 간 비교 (`PR 5C`, `risk:medium`)**:
  - 백엔드: `GET /api/v1/roles/{roleCode}/associations/{skillId}`, `/evidence`에 `coSkillId` 파라미터 확장(동시 요구 공고 1:1 일치), `GET /api/v1/compare/roles`(2~3개 직무 공통/특화 + `type`/`seniority` 일괄 적용 + 표본 편차 주의).
  - 프런트: `INT-018` 행 펼침에 `함께 자주 요구되는 기술 Top 5` 인라인 연동(클릭 시 동시 요구 근거 드로어 + `표에서 보기`), `/compare` 직무 간 비교 화면(공통/특화 분리·표본 수 헤더·SVG 비교 막대·URL 동기화).
  - 검증: `MockMvc`+Testcontainers 통합 테스트(분모 분리·`basePostingCount < 3`·`coSkillId` 1:1·2~3직무 비교) + Vitest + 빌드.
- [ ] **Phase 5D · `INT-017` 연차별 역량 격차 비교 (`PR 5D`, `risk:medium`)**:
  - 백엔드: `GET /api/v1/roles/{roleCode}/experience-gap`(`ENTRY_INTERN+JUNIOR` vs `EXPERIENCED`, `UNSPECIFIED` 제외 건수, `%p`·태그 `±15%p`/`공통 필수 25%+`, 통계 기반 규칙 요약 + 0건 폴백, 전역·국소 3건 임계치).
  - 프런트: `/experience-gap` 인라인 SVG 덤벨 차트 ↔ 역량 매트릭스 표 전환, 규칙 요약 카드(수치 영역과 시각 분리), 표본 부족 안내, URL 동기화.
  - 검증: `MockMvc`+Testcontainers 통합 테스트 + Vitest + 8개 테마 검증 + 빌드.
- [ ] **Phase 5E · `INT-014` 무로그인 개인 역량 분석 (`PR 5E`, `risk:medium`)**:
  - 백엔드: `POST /api/v1/personal-gap/analyze`(보유/미보유 기술·역량 분리, `seniority` 필터, `skill-learning-guides.yml` 상위 40~50개 정적 큐레이션 + `INT-012` 규칙 폴백 조합 **지금 보완할 추천 역량 Top 3** 5요소 — LLM 호출 0회, 10개 직무 요구 비중 가중 교차 매칭).
  - 프런트: `/personal-gap` 별칭 자동 정규화 검색 콤보박스 + 목표 직무 상위 항목 원클릭 체크 + 미등록 일반 태그 안내·보관(`UserProfileStore`), 추천 역량 Top 3 카드(`근거 공고 보기 →` 드로어), 보유/미보유 갭 목록, 타 직군 교차 적합도 표.
  - 검증: `MockMvc`+Testcontainers 통합 테스트 + Vitest(`localStorage` 복원·시크릿 폴백·별칭 정규화·실시간 Top 3 갱신) + 빌드.
- [ ] **Phase 5F · `INT-011` 기술 수요 추이 + `INT-015` 기업별 역량 분석 + 종단 검증 (`PR 5F`, `risk:medium`)**:
  - 백엔드: `GET /api/v1/roles/{roleCode}/trends`(월별 12개월/분기별 24개월, `0건=null` vs `0%` vs `1~4건 소표본`, `periodBucket` 근거 1:1), `GET /api/v1/companies`, `GET /api/v1/companies/analysis`(최근 12개월, `MULTI_MONTH`/`MULTI_POSTING` 반복 판정, `companyName` 최신순 근거 1:1).
  - 프런트: `/trends` 인라인 SVG 다중 추이 차트(결측 구간 끊김·소표본 점선/배지)·기간별 표·근거 드로어, `/companies` 기업·직무 선택·`시기 반복`/`다건 반복` 배지·소표본 주의·최신순 근거 드로어, 하이브리드 게이팅(`enabled=false` 숨김 + 직접 URL 축적 중 카드 + `?preview=all`) 종단 검증.
  - 마무리: Phase 5 완료 시 `$roleatlas-sync` 자동 실행으로 살아있는 문서 일괄 동기화.

## 진행 기록

| 날짜 | 완료한 작업 | 검증 명령과 실제 결과 |
| --- | --- | --- |
| 2026-12-26 | `/interview-me` 의도 확정, `docs/intents/` 채택 8건 정리(`draft/`는 `016`·`019`만 유지, 동결 링크 `frozenLegacyLinks` 등록), `/grill-me` 기능 명세 3종·통합 설계(`phase5-analytics-expansion.md`)·실행 계획(`phase5-expansion.md`) 작성 | `node scripts/check-docs.mjs` PASS(Markdown 62개 · 프로젝트 스킬 3개), `node --test scripts/*.test.mjs` PASS(10/10), `python3 -B -I scripts/test_review_score.py` PASS(11/11) |
