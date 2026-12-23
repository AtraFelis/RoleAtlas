# RoleAtlas MVP 구현 실행 계획

목표: 확정된 기능 명세 3종([공고 파이프라인](../../specs/job-pipeline.md), [수요 집계](../../specs/demand-aggregation.md), [대시보드·근거 조회](../../specs/role-dashboard-evidence.md)), 핵심 ADR 3건([0001](../../decisions/0001-job-posting-sources.md), [0002](../../decisions/0002-free-tier-tech-stack.md), [0003](../../decisions/0003-language-and-framework.md))과 통합 기술 설계 2건([수집·정제·집계 파이프라인](../../design-docs/mvp-data-pipeline.md), [조회 API·대시보드 및 배포 경계](../../design-docs/mvp-api-dashboard.md))을 4개의 수직 PR 단계로 나누어 구현·검증한다.

제외 범위: `INT-009`(경력·민간/공공 필터 및 알리오 연동), `INT-011`~`INT-016`(추이·연관·비교·로그인/개인 역량 분석 등), Next.js SSR, `Spring Batch`, Python 분리 워커, 자동 유료 LLM 폴백 및 자동 Ollama 전환, 미확인 출처의 원문 문장·본문 DB 영구 저장.

완료 조건: 각 단계별 PR이 [REVIEW.md](../../../REVIEW.md)의 위험 점수·CI 기준과 Gradle/프런트 테스트를 통과해 `main`에 반영되고, Docker Compose 환경에서 공개 ATS 3종 수집 → 멀티 LLM 추출 → 6개월 수요 집계 → 무로그인 대시보드·근거 1:1 조회가 종단 동작한다.

## 사전 확인 (2026-12-16 KST 완료)

- **설계 기본값·인터뷰 세부 결정 및 백엔드 의존성 도입 승인 완료**: 대표 IT 직무 축 10종(`BACKEND`, `FRONTEND`, `FULLSTACK`, `MOBILE`, `DATA_AI_ML`, `DEVOPS_INFRA`, `SECURITY`, `QA_TEST`, `EMBEDDED_GAME`, `OTHER`), 6개월 집계 기준일(`COALESCE(published_at, first_seen_at)`), 배치 주기(매일 KST 03:00), 대표 직무 기본값(최다 공고 직무), **국내 전체(IT+비개발) 수집·추출 선축적 + IT 우선 추출 + MVP 노출 IT 제한**, **중복 판정 주요 업무 토큰 Jaccard `>= 0.80`**, **`ats-sources.yml` 기동 시 DB 동기화**, **수동 실행 CLI `batch-once` 프로파일**, **도메인+내부 계층 패키지 구조**, 백엔드 의존성(Java 21 · Spring Boot `4.2.0` · Spring AI `2.1.0` · Flyway · PostgreSQL JDBC · `Jsoup` · Testcontainers), Phase 1 단일 에이전트 구현 + 별도 세션 `claude-sonnet-5-5-medium` 독립 리뷰.
- **Context7 공식 문서 확인 완료**:
  - Spring Boot `4.2.0` Gradle 플러그인(`id 'org.springframework.boot' version '4.2.0'`), 모듈화 스타터(`spring-boot-starter-webmvc`, `spring-boot-starter-restclient`, `spring-boot-starter-flyway` + `flyway-database-postgresql`, `spring-boot-starter-data-jpa`, `spring-boot-starter-validation`, `spring-boot-starter-actuator`).
  - Spring AI `2.1.0` BOM(`org.springframework.ai:spring-ai-bom:2.1.0`) 및 4종 공급자 스타터(`spring-ai-starter-model-google-genai`, `spring-ai-starter-model-openai`, `spring-ai-starter-model-anthropic`, `spring-ai-starter-model-ollama`), `spring.ai.retry.max-attempts=1` · `spring.ai.retry.on-client-errors=false` · `spring.ai.openai.max-retries=0` · `spring.ai.anthropic.max-retries=0`(각 하위 SDK의 암묵적 `429` 재시도까지 차단).
- **로컬 WSL 환경 점검 완료**: WSL Linux OpenJDK `21.0.13.1 LTS` 및 Docker WSL2 연동이 활성화되어 백엔드 빌드·Testcontainers PostgreSQL 17 통합 테스트·라이브 ATS 1회 실측이 모두 정상 동작한다.

## 진행 순서

- [x] **Phase 0 · 로컬 개발 환경 준비**:
  - WSL Linux JDK 21(`21.0.13.1 LTS`, `~/.local/jdks/jdk-21` → `~/.local/bin/java`) 및 Windows Docker Desktop WSL2 Ubuntu 통합(`28.5.1`, Docker Compose `v2.40.2-desktop.1`) 확인 완료. *(현재 셸 로그인 이후 `docker` 그룹이 반영된 경우 `sg docker` 또는 WSL 재시작 후 일반 `docker` 사용)*
- [x] **Phase 1 · 백엔드 기반 + PostgreSQL(Flyway V1) + 공개 ATS 3종 수집 배치 (`PR A` — 2026-12-18 `main` 병합, `#22`)**:
  - `docker-compose.yml`(PostgreSQL + 백엔드 서비스 뼈대), `backend/` Gradle(Java 21 · Spring Boot `4.2.0`, 도메인+내부 계층 패키지) 스캐폴드, `.gitignore`에 Java/Gradle 산출물(`.gradle/`, `build/`) 반영.
  - Flyway `V1__init_schema.sql`(설계 9개 테이블 + `job_domain` 컬럼 + 초기 `skills`/`skill_aliases` 사전) + `ats-sources.yml`(초기 26개사) 기동 시 `ats_company_sources` 멱등 동기화.
  - Greenhouse · Lever · Ashby `RestClient` 커넥터, 국내 텍스트 전체 공고(IT+비개발) 수집·`job_domain` 1차 분류(해외·이미지 제외), 후보 키(`dedup_candidate_key`) + 주요 업무 토큰 **Jaccard `>= 0.80`** 중복 제거, 메모리 내 HTML 정제(`Jsoup`)·PII 마스킹, 마감(`CLOSED`) 상태 갱신, `@Scheduled` + `batch-once` CLI 원샷 실행.
  - 검증: `./gradlew test`(수집·중복 제거 `0.79`/`0.80` 경계값·PII 마스킹 단위 테스트 + WireMock/Testcontainers PostgreSQL 통합 테스트), `node scripts/check-docs.mjs`.
- [x] **Phase 2 · `Spring AI 2.1` 멀티 LLM 추출 + `429` 중단/재개 + 정규화·분류·6개월 집계 (`PR B` — 2026-12-22 `main` 병합, `#28`, `5ad0a04`)**:
  - `roleatlas.llm.provider` 단일 활성 `ChatClient` 구성(`google-genai` / `openai` / `anthropic` / `ollama`), 프롬프트 인젝션 방어 구분자 + `useProviderStructuredOutput()` 구조화 추출 + 원문 대조 검증(grounding check) + 미확인 출처 원문 문장·본문 DB 미저장 강제.
  - `429` 분기 제어(Spring AI 및 OpenAI·Anthropic 하위 SDK 재시도 0 고정 + 자체 오케스트레이터에서 RPM 백오프 최대 2회 / RPD 즉시 `PAUSED_RATE_LIMIT` 중단·익일 재개, 자동 유료 과금·자동 Ollama 전환 금지).
  - 기술 정규화(`skills`/`skill_aliases`) + 10종 대표 직무 분류 + 최근 6개월 누적 수요 집계 SQL(`role_summary_snapshots`, `role_item_demand_snapshots`).
  - 검증: Mock `ChatModel`·HTTP 목 서버 + Testcontainers PostgreSQL 통합 테스트(36/36 통과) + PR #28 CI·독립 리뷰 승인 후 병합. *(실측 공고 20~30건 LLM 품질·속도 평가는 추후 별도 진행)*
- [x] **Phase 3 · 무로그인 조회 REST API (`PR C` — 2026-12-23 `main` 병합, `#31`, `666f6f2`, `app/github-actions` 자동 머지)**:
  - `GET /api/v1/roles`, `GET /api/v1/roles/{roleCode}/demand`, `GET /api/v1/roles/{roleCode}/items/{skillId}/evidence`, `GET /api/v1/health`.
  - 집계 수치와 근거 `totalCount` 1:1 정합성(스냅샷 `computed_at` 기준 동일 6개월 경계 + `OffsetDateTime` `TIMESTAMPTZ` 바인딩), `ALL` 보기에서 필수+우대 동시 공고 1행 통합, 빈 직무(`percentage: null`) 및 `CLOSED`/`UNAVAILABLE` 응답 검증.
  - 검증: Spring MockMvc + Testcontainers PostgreSQL 통합 테스트(`RoleDashboardApiIntegrationTest`, 대시보드·근거 명세 사례 1~6 + 헬스·오류 응답 계약).
- [x] **Phase 4 · 프런트엔드 SPA (`frontend/`) + Nginx Docker 통합 (`PR D` 3분할 — `#36` `86ff95b`, `#37` `1a09dc4`, PR 3/3 진행)**:
  - Remix SaaS 프로토타입 기반 8개 고대비 테마(WCAG 2.2 AA, `ThemeSettingsDrawer`) 유지, Phase 3 읽기 전용 API(`roles`, `demand`, `evidence`, `health`)에 없는 프로토타입 요소(경력 필터, 비교 차트, 개인 체크리스트, CSV) 제거 및 `docs/DESIGN.md`·`frontend/AGENTS.md` 8개 테마 유지보수 규칙 문서화 완료.
  - React 19 + TypeScript + Vite 8 SPA 구현(무로그인 첫 방문 대표 직무, `localStorage` 직무 복원, 전체·필수·우대 전환, 표본 구성·갱신 시점 표기, 네이티브 `<dialog>` 근거 패널·마감/삭제 배지, 반응형·키보드 접근성).
  - Nginx 정적 서빙 + `/api/*` 프록시(`frontend/Dockerfile` `node:24-alpine` → `nginx:1.27-alpine`, `frontend/.dockerignore`, `frontend/nginx.conf` 보안 헤더 상속 반영) `docker-compose.yml` 통합 완료. *(백엔드/프런트 CI 검사 확장은 `risk:high` 별도 하네스 PR로 분리)*
  - 검증: `frontend` 타입 검사(`tsc --noEmit`)·Vitest `9/9`(명세 사례 1~6 + 오류/재시도 + 8개 테마)·Vite 8 프로덕션 빌드·`docker compose config -q`·Docker Compose 종단 기동(`postgres → backend → nginx`, `ROLEATLAS_LLM_PROVIDER=none`, 포트 `18080`, SPA 폴백·보안 헤더·`/api/v1/health`·`/roles`·`/demand`) 통과. *(실측 공고 20~30건 LLM 품질 평가·공개 ATS 3종 약관 확인 별도 필요)*

## 진행 기록

| 날짜 | 완료한 작업 | 검증 명령과 실제 결과 |
| --- | --- | --- |
| 2026-12-16 | 설계 기본값·백엔드 의존성 사용자 승인 확인, Context7으로 Spring Boot `4.2.0`·Spring AI `2.1.0` 공식 문서 조회, WSL 로컬 도구 점검 및 MVP 4단계 구현 실행 계획 작성 | `npx ctx7@latest` 공식 문서 확인 완료, WSL 내 Linux `java`·`docker` 미설치 확인(Windows 호스트에만 `jdk-21`·Docker Desktop 존재), `node scripts/check-docs.mjs` 통과(Markdown 61개 · 개별 기획 16개 · 기능 명세 3개 · 프로젝트 스킬 7개) |
| 2026-12-16 | Phase 0 환경 점검 완료(WSL JDK `21.0.13.1 LTS`, Docker Desktop WSL2 `28.5.1`) 및 Phase 1(`feat/phase1-backend-collector`, PR #22) 구현·Codex P2 4건 및 독립 리뷰 W1·W2·W3·W6 반영 완료: `backend/` Gradle(Spring Boot `4.2.0`) 스캐폴드, `docker-compose.yml`·`backend/Dockerfile`, `.gitignore` Java/Gradle 반영, Flyway `V1__init_schema.sql`(9개 테이블 + 초기 `skills`/`skill_aliases`), `ats-sources.yml`(26개사) 기동 시 멱등 동기화, Greenhouse·Lever·Ashby `RestClient` 커넥터(비정상 피드 예외 처리), `Jsoup` 정제·PII 마스킹·국내/텍스트/도메인/경력 분류(명시적 해외 지역 우선 제외), `dedup_candidate_key` + 주요 업무 토큰 Jaccard `>= 0.80` 중복 제거, 마감 갱신(피드 존재 ID 선추적·개별 공고 예외 격리·미변경 `PENDING` 재적재), PostgreSQL Advisory Lock(`unlock` 실패 시 물리 연결 중단) 기반 `@Scheduled`/`batch-once` 오케스트레이터, 단위·Testcontainers 통합 테스트 작성 | `./gradlew clean test bootJar --no-daemon` 통과(20/20 tests, failures=0, skipped=0 — Testcontainers PostgreSQL 17 + 로컬 HTTP 목 서버 포함), `docker compose config -q` 통과, `node scripts/check-docs.mjs` 통과, `node --test scripts/*.test.mjs` 통과(51/51) |
| 2026-12-22 | 원격 `main`(`65cae22`, `#26` 하네스 3대 경량화) fast-forward 최신화 및 Phase 2(`feat/phase2-llm-extraction-aggregation`) 구현·로컬 검증 완료: `Spring AI 2.1.0` BOM·4종 공급자 스타터(`google-genai`/`openai`/`anthropic`/`ollama`), 단일 활성 `ChatClient` + 비채팅 자동 구성 비활성화, `Google GenAI Client` `HttpRetryOptions(attempts=1)` 오버라이드로 하위 SDK 429 자동 재시도 0회 강제, 프롬프트 인젝션 방어 구분자·`useProviderStructuredOutput()`·`GroundingVerifier`·`quote_storage_allowed=FALSE` 시 `evidence_snippet=NULL`, `RateLimitClassifier`(RPM 백오프 최대 2회 / RPD 즉시 `PAUSED_RATE_LIMIT`, 자동 유료·Ollama 전환 금지), `NormalizationService`(`skills`/`skill_aliases` 정규화·`job_domain` 보정·10종 직무 분류), `AggregationService`(최근 6개월 IT `EXTRACTED` 스냅샷 원자적 갱신), `BatchOrchestrator` 연결 및 실패 저장 `addSuppressed` 처리, `PiiMaskingService` 전화번호 포맷 보완, 단위·Testcontainers 통합 테스트 작성 | `./gradlew clean test bootJar --no-daemon` 통과(33/33 tests, failures=0, errors=0, skipped=0, 컴파일 경고 0건 — `GoogleGenAiRetryDisabledIntegrationTest` HTTP 요청 횟수 RPD=1/RPM=3 검증 포함) |
| 2026-12-22 | PR #28 `chatgpt-codex-connector`(P1·P2) 및 `coderabbitai`(Major·Minor) 리뷰 12건 일괄 반영: 공급자 장애와 JSON 스키마 파싱 실패 분리(`LlmProviderException`, 공급자 오류 시 `PENDING` 유지), 스키마 재시도 `requestDelayMs` 페이싱 적용, 추출 도중 실패 시 완료 건수(`AtomicInteger`) 및 부분 집계 보존, 직무명·부서 PII 마스킹 후 LLM 전송, 국제번호 끝 3자리(`\d{3,4}`) 마스킹 복원, `RateLimitClassifier` 일반 `quota` 문구 RPD 오분류 제거, `GroundingVerifier` 원문 문장 단위 팀 소개 검사·기술 경계 매칭(`C++`/`Node.js` 유지, `Java`⊂`JavaScript` 차단)·`originalSpelling` 근거 필수화, `NormalizationService` `originalSpelling` 우선 정규화 및 `skillName` 불일치 차단, `AggregationService` `<= :windowEnd` 상한 추가, `application.yml` OpenAI/Anthropic `timeout` 연결 및 `LlmProperties` 앞뒤 공백 거부, `RateLimitAndProviderWiringIntegrationTest` `@Primary Clock.fixed` 고정 | `./gradlew clean test bootJar --no-daemon` 통과(36/36 tests, failures=0, errors=0, skipped=0, 컴파일 경고 0건) |
| 2026-12-23 | 26개사 라이브 ATS 수집 1회 실측(`batch-once`, `ROLEATLAS_LLM_PROVIDER=none`, 임시 PostgreSQL 17 컨테이너) 및 Phase 3(`feat/phase3-read-api`) 무로그인 조회 REST API 구현: `GET /api/v1/roles`, `/roles/{roleCode}/demand`, `/roles/{roleCode}/items/{skillId}/evidence`, `/health`, 공통 JSON 예외 처리(`ApiExceptionHandler`), `AggregationService` `TIMESTAMPTZ` `OffsetDateTime` 바인딩 교정 | 라이브 ATS: `26/26` 보드 성공(Greenhouse `14/14`, Lever `4/4`, Ashby `8/8`), `WARN/ERROR 0건`, 국내 공고 `661건` 적재(IT `213` · NON_IT `448`, `sources=661`, `merged=0`, 소요 약 30초) |
| 2026-12-23 | 하네스 리뷰 게이트 안정화 및 PR #31 병합: PR #32(`0307b52`, `pull_request_target` 차단 대응 → 신뢰된 기본 브랜치 `workflow_run` 전환), PR #31(`666f6f2`, Codex P2 `405` 수정 후 `gemini-helium` 통과 및 `app/github-actions` 자동 머지), PR #33(`3247a84`, 자동 머지 가능 PR의 비차단 지적을 리뷰 본문으로 이동해 `required_review_thread_resolution: true` 유지) | PR #31·#32·#33 CI 전체 통과, `node scripts/check-docs.mjs`·`node --test scripts/*.test.mjs`(`10/10`)·`python3 -B -I scripts/test_review_score.py`(`10/10`) 통과 |
| 2026-12-23 | Phase 4(`PR D` 3분할: `#36` `86ff95b`, `#37` `1a09dc4`, PR 3/3) 구현·종단 검증: 기존 #35가 `PR Review Lite` 입력 한도(100 KB)를 초과해 3개 PR로 분할하고, Codex P2(`nginx.conf` `/index.html`·`/assets/` 보안 헤더 상속), `frontend/.dockerignore`(컨텍스트 `110.83MB → 1.96kB`), `node:24-alpine` 빌더(npm 10 `edgesOut` 오류 해결) 및 Gemini 사소한 제안 2건(`RoleHeroBar` 직무 전환 시 펼침 초기화, `handleCloseThemeDrawer` `useCallback`) 반영 | `npm run typecheck`·`npm test`(`9/9`)·`npm run build`(`vite v8.4.5`, 156ms)·`app.css` 하드코딩 색상 0건·`docker compose config -q`·`roleatlas-p4-smoke` Docker Compose 종단 기동(`postgres`/`backend`/`nginx` healthy, `/`, `/assets/*` 보안 헤더 3종, `/roles/BACKEND` SPA 폴백, `/api/v1/health` `UP`, `/roles` 10종, `/demand` `200`, 이후 `down -v` 정리) 통과 |

## 검증 기록

| 확인 항목 | 결과 |
| --- | --- |
| Context7 공식 문서 확인 (Spring Boot `4.2.0` · Spring AI `2.1.0`) | `spring-boot-starter-webmvc`, `spring-boot-starter-restclient`, `spring-boot-starter-flyway`, `spring-ai-bom:2.1.0`, 4종 모델 스타터 및 `spring.ai.retry`·`spring.ai.openai.max-retries`·`spring.ai.anthropic.max-retries`, Testcontainers `2.0.5`(`testcontainers-postgresql`), Jackson 3, `Jsoup` 확인 완료 |
| 실행 계획 문서 연결 및 목차 검증 | `node scripts/check-docs.mjs` 통과 (`Markdown 61개 · 개별 기획 16개 · 기능 명세 3개 · 프로젝트 스킬 7개`) |
| Phase 1 백엔드 빌드·단위·Testcontainers 통합 테스트 | `./gradlew clean test bootJar --no-daemon` 통과 (`20/20` — `HtmlTextCleanerTest` 3, `PiiMaskingServiceTest` 1, `JobMetadataClassifierTest` 4, `ResponsibilitiesFingerprintServiceTest` 2 [`0.79`/`0.80` 경계], `SchemaAndSourceSyncIntegrationTest` 2 [Flyway V1 + JPA `validate` + 26개사 멱등 동기화], `AtsCollectorPipelineIntegrationTest` 7 [ATS 3종 수집·필터·PII·중복 `0.79`/`0.80`·마감·필터 제외/비정상 피드 오마감 방지·미변경 `PENDING` 재적재·장애 격리·Advisory Lock], `BatchOnceProfileIntegrationTest` 1) |
| Docker Compose 설정 및 하네스 회귀 검증 | `docker compose config -q` 통과, `node --test scripts/*.test.mjs` 통과 (`51/51`) |
| Phase 2 백엔드 빌드·단위·Testcontainers 통합 테스트 | `./gradlew clean test bootJar --no-daemon` 통과 (`36/36`, 컴파일 경고 0건 — 단위 `17`: `HtmlTextCleanerTest` 3, `PiiMaskingServiceTest` 1, `JobMetadataClassifierTest` 4, `ResponsibilitiesFingerprintServiceTest` 2, `ExtractionPromptBuilderTest` 1, `GroundingVerifierTest` 3, `RateLimitClassifierTest` 3 / 통합 `19`: `SchemaAndSourceSyncIntegrationTest` 2, `AtsCollectorPipelineIntegrationTest` 7, `BatchOnceProfileIntegrationTest` 1, `LlmExtractionPipelineIntegrationTest` 5, `DemandAggregationIntegrationTest` 1, `RateLimitAndProviderWiringIntegrationTest` 1, `GoogleGenAiRetryDisabledIntegrationTest` 2) |
| 26개사 라이브 ATS 1회 실측 (`ROLEATLAS_LLM_PROVIDER=none`) | `roleatlas-backend-0.0.1-SNAPSHOT.jar --spring.profiles.active=batch-once` (임시 PostgreSQL 17) 통과: `26/26` 보드 성공(Greenhouse `14/14`, Lever `4/4`, Ashby `8/8`), `WARN/ERROR 0건`, 국내 공고 `661건` 적재(IT `213` · NON_IT `448`, `sources=661`, `merged=0`) |
| Phase 3 백엔드 빌드·단위·MockMvc Testcontainers 통합 테스트 | `./gradlew test bootJar --no-daemon` 통과 (`42/42`, `fail=0`, `err=0`, `skip=0`, 컴파일 경고 0건 — 신규 `RoleDashboardApiIntegrationTest` 6건 포함) |
| Phase 4 프런트엔드 타입 검사·단위 테스트·빌드·Docker Compose E2E | `npm run typecheck` 통과(오류 0건), `npm test` 통과(`9/9` — `App.test.tsx` 8건 + `ThemeSettingsDrawer.test.tsx` 1건), `npm run build` 통과(`vite v8.4.5`, 156ms), `app.css` 하드코딩 색상 0건, `docker compose config -q` 통과, `roleatlas-p4-smoke` 종단 기동(`ROLEATLAS_LLM_PROVIDER=none`, 포트 `18080`: 3개 컨테이너 Healthy, `/`·`/assets/*` 보안 헤더 3종 확인, `/roles/BACKEND` SPA 폴백, `/api/v1/health` `UP`, `/roles` 10종, `/demand` `200`, 종료 후 `down -v` 정리 완료) |

## 다음 작업자에게

- Phase 1(`#22`, `e2e326b`), Phase 2(`#28`, `5ad0a04`), 26개사 라이브 ATS 1회 실측(`26/26` 보드 성공, 국내 `661건`, `WARN/ERROR 0건`), Phase 3(`#31`, `666f6f2`, `app/github-actions` 자동 머지), 하네스 리뷰 게이트 안정화(`#32` `0307b52`, `#33` `3247a84`), Phase 4(`#36` `86ff95b`, `#37` `1a09dc4`, PR 3/3) 구현과 Docker Compose 종단 기동(`nginx → backend → postgres`, `ROLEATLAS_LLM_PROVIDER=none`) 검증이 완료되었다.
- 아직 미검증/후속 항목:
  1. 실측 공고 20~30건 대상 실제 LLM(`gemini-3.5-flash-lite`) 추출 품질·속도 평가.
  2. 외부 공개 배포 전 공개 ATS 3종 제3자 재사용 약관 최종 확인 및 호스팅 서버 벤더 선정.
  3. (선택) `.github/workflows/harness.yml`에 `frontend` 타입 검사·테스트·빌드 잡 추가(`risk:high` 별도 하네스 PR).
