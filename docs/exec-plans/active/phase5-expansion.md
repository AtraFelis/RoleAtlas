# RoleAtlas 2차 확장(Phase 5) 구현 실행 계획

목표: 2026-12-26 `/grill-me`로 확정된 2차 확장 기능 명세 3종([필터링·탐색](../../specs/filtering-and-navigation.md), [연관·비교·연차 격차·개인 갭](../../specs/comparative-and-personal-analysis.md), [수요 추이·기업 분석·게이팅](../../specs/trends-and-company-analysis.md))과 통합 기술 설계([Phase 5 통합 설계](../../design-docs/phase5-analytics-expansion.md))를 수직 PR(5A~5F)로 분할 구현한다.

제외 범위: 회원 로그인/인증, 공공기관(알리오) 출처·기업 규모·근무 지역 필터([INT-019](../../intents/draft/019-public-and-company-size-filters.md)), 신규 직무 감지([INT-016](../../intents/draft/016-emerging-roles.md)), 실시간 LLM 학습 가이드·요약 생성, 신규 외부 라이브러리 도입, 유료 인프라·API 과금.

완료 조건: 5A~5F 모든 코드 PR이 [REVIEW.md](../../../REVIEW.md)의 위험 점수·필수 CI 3종·Gemini 리뷰 게이트를 통과해 `main`에 병합되고, 전체 백엔드·프런트엔드·문서·하네스 검증이 통과한다. *(로컬 Docker Compose 종단 기동 확인 및 26개사 풀 배치 실측은 별도 운영 검증 항목으로 구분 기록)*

## 분할 원칙 (PR Review Lite 100KB 한도 · 위험도 경계)

- 고위험 경로(`db/migration/`, `collector/`)를 **5A 단일 PR(#50)** 로 격리(수동 병합 1회)하고, **5B~5F**는 비핵심 조회 API(`com.roleatlas.api`) + 프런트엔드(`frontend/`) 중심의 `risk:medium` PR로 분할해 `PR Review Lite` 100KB 한도 내에서 전량 `gemini-helium` 동기 리뷰를 통과시켰다.

## 진행 순서

- [x] **Phase 5-0 · 기획 채택 정리·`/grill-me` 기능 명세 3종·통합 설계·실행 계획 확정 (PR #49)**:
  - 채택 8건 `docs/intents/accepted/` 이동 및 `draft/` 정리(`016`·`019`만 유지, 동결 링크 `scripts/check-docs.mjs` `frozenLegacyLinks` 보존).
  - `/grill-me` 기능 명세 3종, 통합 설계(`phase5-analytics-expansion.md`), 실행 계획 확정 및 Codex P2 반영 후 병합.
- [x] **Phase 5A · Flyway `V3` 분석 인덱스 마이그레이션 + Ashby `isListed: false` 필터링 (PR #50, `risk:high`)**:
  - `V3__add_phase5_analytics_indexes.sql`(경력·기업·연관 조회 복합 인덱스 3종) 추가 및 `AshbyAtsClient` 비공개 공고 제외 + 통합 테스트 검증 완료.
- [x] **Phase 5B · 하이브리드 게이팅 + `INT-009` 경력 필터/URL 공유 + `INT-018` 직무 탐색·키워드 상세 표 (PR #51, #52, #53)**:
  - 백엔드(PR #51): `GET /api/v1/features`, `GET /api/v1/skills/catalog`, `demand`/`evidence` `seniority`·`coSkillId`·`companyName`·`periodBucket` 확장.
  - 프런트엔드(PR #52, #53): 8개 테마 신규 시맨틱 토큰, `UserProfileStore`(`localStorage` + `QuotaExceeded` 메모리 폴백), `AppShell`·`FeatureGate`(`?preview=all`), `RoleSearchCombobox`, 최근 본 직무 칩, `KeywordDetailTable`, URL 동기화·복구·링크 복사 완료.
- [x] **Phase 5C · `INT-012` 기술 스택 연관 분석 + `INT-013` 직무 간 비교 (PR #55, #54)**:
  - 백엔드(PR #55): `GET /api/v1/roles/{roleCode}/associations/{skillId}`, `GET /api/v1/compare/roles`, `Phase5CAssociationsAndCompareIntegrationTest`.
  - 프런트엔드(PR #54): `SkillAssociationsPanel`(행 펼침 인라인 Top 5·동시 요구 `EvidenceDrawer`·`표에서 보기`), `RoleComparePage`(`/compare`, 공통/특화 분리·표본 편차 주의·SVG 비교 막대·URL 복구), `Phase5Compare.test.tsx`.
- [x] **Phase 5D · `INT-017` 연차별 역량 격차 비교 (PR #56)**:
  - `GET /api/v1/roles/{roleCode}/experience-gap`(`ENTRY_INTERN+JUNIOR` vs `EXPERIENCED`, `UNSPECIFIED` 제외, `±15%p`/`공통 필수`, 결정론적 규칙 요약·`ENTRY_HIGHER` 분기), `ExperienceGapPage`(`/experience-gap`, 인라인 SVG 덤벨 차트 ↔ 매트릭스 표), `Phase5DExperienceGapIntegrationTest`, `Phase5ExperienceGap.test.tsx`.
- [x] **Phase 5E · `INT-014` 무로그인 개인 역량 분석 (PR #57, #58, #59)**:
  - 백엔드(PR #58): `skill-learning-guides.yml`(50개 큐레이션 사전, `V1`/`V2` `canonical_name` 100% 일치), `SkillLearningGuideCatalog`(SnakeYAML `SafeConstructor` + 규칙 폴백), `POST /api/v1/personal-gap/analyze`(읽기 전용, Top 3 추천·단일 윈도우 쿼리 연관 기술·10개 직무 가중 교차 매칭), `Phase5EPersonalGapIntegrationTest`.
  - 프런트엔드(PR #57, #59): `personalGapApi.ts`, `phase5e.css`, `PersonalGapPage`(`/personal-gap`, `UserProfileStore` 영속화·별칭 자동 정규화·사용자 태그·실시간 추천 역량 Top 3·교차 매칭 표), `Phase5PersonalGap.test.tsx`.
- [x] **Phase 5F · `INT-011` 기술 수요 추이 + `INT-015` 기업별 역량 분석 + 리뷰 보완 (PR #60, #61, #62)**:
  - 백엔드(PR #60): `GET /api/v1/roles/{roleCode}/trends`(KST 월별 12개월/분기별 8분기, `0건=null` vs `0.00%` vs `1~4건 소표본`), `GET /api/v1/companies`, `GET /api/v1/companies/analysis`(최근 12개월, `MULTI_MONTH`/`MULTI_POSTING` 반복 판정), `Phase5FTrendsAndCompanyIntegrationTest`.
  - 프런트엔드(PR #61, #62): `TrendsPage`(`/trends`, 결측 끊김·소표본 점선 인라인 SVG 차트·`periodBucket` 근거), `CompaniesPage`(`/companies`, `시기 반복`/`다건 반복` 배지·소표본 주의·최신순 근거), `Phase5TrendsAndCompanies.test.tsx`, 이전 리뷰 비차단 제안 일괄 반영.
- [x] **마무리 · `$roleatlas-sync` 살아있는 문서 동기화 및 전체 검증**:
  - 활성 실행 계획, `README.md`, `ARCHITECTURE.md`, `docs/DESIGN.md`, `backend/AGENTS.md`, `frontend/AGENTS.md` 정합성 정렬 및 전체 검증 실행.

## 진행 기록

| 날짜 | 완료한 작업 | 검증 명령과 실제 결과 |
| --- | --- | --- |
| 2026-12-26 | Phase 5-0 (PR #49): 채택 8건 정리, 기능 명세 3종·통합 설계·실행 계획 확정 | `check-docs` PASS(62 docs), `scripts/*.test.mjs` PASS(10/10), `test_review_score.py` PASS(11/11) |
| 2026-12-26 | Phase 5A (PR #50): Flyway `V3` 분석 인덱스 3종 + `AshbyAtsClient` `isListed: false` 필터링 | `./gradlew clean test bootJar` PASS(57/57), CI 3종 + `gemini-4-neon` 통과 |
| 2026-12-26 | Phase 5B (PR #51, #52, #53): 하이브리드 게이팅 API·프런트 셸·8개 테마 토큰·`UserProfileStore`·경력 필터·URL 공유·직무 탐색·키워드 상세 표 | `./gradlew test` PASS(61/61), `frontend` typecheck/test(17/17)/build PASS, CI 3종 + `gemini-helium` 통과 |
| 2026-12-26 | Phase 5C (PR #55, #54): `INT-012` 기술 연관 + `INT-013` 직무 간 비교 백엔드·프런트엔드 | `./gradlew test` PASS(63/63), `frontend` typecheck/test(19/19)/build PASS, CI 3종 + `gemini-helium` 통과 |
| 2026-12-26 | Phase 5D (PR #56): `INT-017` 연차별 역량 격차 비교 백엔드·프런트엔드(덤벨 SVG ↔ 매트릭스 표) | `./gradlew test` PASS(65/65), `frontend` typecheck/test(23/23)/build PASS, CI 3종 + `gemini-helium` 통과 |
| 2026-12-26 | Phase 5E (PR #57, #58, #59): `INT-014` 무로그인 개인 역량 분석·추천 역량 Top 3·학습 가이드 50종·교차 매칭 | `./gradlew test` PASS(68/68), `frontend` typecheck/test(27/27)/build PASS, CI 3종 + `gemini-helium` 통과 |
| 2026-12-26 | Phase 5F (PR #60, #61, #62): `INT-011` 수요 추이 + `INT-015` 기업별 분석 + 리뷰 비차단 제안 반영 | `./gradlew test` PASS(20 suites, 71/71), `frontend` typecheck/test(8 suites, 30/30)/build PASS, CI 3종 + `gemini-helium` 전면 GREEN |

## 후속 운영·실측 작업 (별도 진행)

- 로컬 26개사 전체 IT 공고 풀 배치 1회 실측 및 Docker Compose(`postgres` + `backend` + `frontend`) 라이브 스모크 확인
- Oracle Cloud ARM 인스턴스 확보 시 비공개 수집 서버(`postgres` + `backend`) 일일 배치 선축적 배포
- 외부 공개 전 공개 ATS 3종(Greenhouse·Lever·Ashby) 제3자 재사용 약관 최종 확인
