# REVIEW.md

이 저장소의 PR 리뷰 규칙과 검사 명령이다. 위험 점수 계산은 `.github/pr-review-lite/review.py`의 `score()`가 경로 기준으로 수행하며, `risk:medium`(`gemini-helium`)·`risk:high`(`gemini-4-neon`) PR에서는 공식 Google AI Studio Gemini API 동기 리뷰가 이 파일의 규칙을 참조해 `[R-01]` 형식으로 지적을 남긴다.

## 규칙 / Rules

- **R-01** · `scripts/`, `.githooks/`, `.github/` (단 `.github/pull_request_template.md` 제외) · 하네스·훅·CI·자동 머지 게이트 변경은 `risk:high`(수동 병합)로 유지하고, 회귀 테스트 통과 여부를 확인한다. · `node --test scripts/*.test.mjs`, `python3 -B -I scripts/test_review_score.py`
- **R-02** · `backend/src/main/resources/db/migration/` · 기존 적용된 Flyway 마이그레이션(`V1__init_schema.sql`)은 수정하지 않고 새 버전 파일(`V2__...sql`)로 추가한다. · `cd backend && ./gradlew test --no-daemon`
- **R-03** · `backend/src/main/java/com/roleatlas/collector/` · 공개 공고 HTML·첨부 텍스트는 신뢰할 수 없는 데이터로 취급하고, 저장 전 정제·개인 연락처(PII) 마스킹을 거친다. · `docs/SECURITY.md`, `PiiMaskingServiceTest`
- **R-04** · `backend/src/main/java/com/roleatlas/dedup/`, 집계 로직 · 중복 판정 경계(주요 업무 토큰 Jaccard `0.80`)와 통계 변경 시 `0.79`/`0.80` 경계값, 중복 제거 후 분모, 근거 공고 건수를 함께 대조한다. · `ResponsibilitiesFingerprintServiceTest`
- **R-05** · `backend/src/main/java/com/roleatlas/{extraction,llm}/` · LLM `429` 재시도는 자체 오케스트레이터에서만 제어(하위 SDK 재시도 차단, RPD는 즉시 중단·재개, 자동 유료·Ollama 전환 금지)하고, 출처 미확인 원문 문장·본문은 DB에 저장하지 않는다. · `docs/design-docs/mvp-data-pipeline.md`
- **R-06** · 아키텍처 경계 · 도메인 패키지(`collector`, `dedup`, `extraction`, `llm`, `aggregation`, `api`, `posting`, `common`) 책임을 섞지 않고, 기존 테스트로 놓치는 버그·회귀 위험은 재현 테스트로 추가한다. · `backend/AGENTS.md`
- **R-07** · `.env*`, `.envrc` (단 `.env.example`·`.env.*.example`·`.env.template`·`.envrc.example`·`.envrc.template` 제외), `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`, `*.keystore`, `auth`/`oauth`/`jwt`/`security`/`secret` 경로 · 실제 비밀값·인증 정보·개인 연락처를 커밋하거나 로그·테스트 출력에 남기지 않는다. 비밀값 파일의 diff 패치는 외부 Gemini API 요청에서 제외한다. · `docs/SECURITY.md`, `scripts/test_review_score.py`
- **R-08** · `intent.md`, `docs/decisions/`, `**/*.md`, `.agents/skills/*/SKILL.md` · 동결 문서(`intent.md`, 확정 ADR)는 역수정하지 않으며, 상대 링크·제목 앵커·스킬 frontmatter·`AGENTS.md` 연결을 유지한다. · `node scripts/check-docs.mjs`

## 검사 / Checks

- **문서·스킬 검사 (CI 필수)**: `node scripts/check-docs.mjs` (`.github/workflows/harness.yml`)
- **하네스·리뷰 게이트 테스트 (CI 필수)**: `node --test scripts/*.test.mjs`, `python3 -B -I scripts/test_review_score.py` (`.github/workflows/harness.yml`)
- **백엔드 빌드·테스트 (CI 필수)**: `cd backend && ./gradlew test --no-daemon` (`.github/workflows/harness.yml`, Testcontainers PostgreSQL)
- **프런트엔드 타입 검사·테스트·빌드 (CI 필수)**: `cd frontend && npm run typecheck && npm test && npm run build` (`.github/workflows/harness.yml`)
- **로컬 PR 위험 점수 확인**: `python3 -I .github/pr-review-lite/review.py local . --base main --head HEAD --markdown`
- **Gemini 동기 리뷰 + Codex 완료 게이트 (Actions)**: `PR_REVIEW_GEMINI_API_KEY` 시크릿 사용, 허용 모델 `{"gemini-helium", "gemini-4-neon"}`, 비밀값 패치 제외·동일 저장소 PR 한정·실패 시 fail-closed 보류. 자동 머지는 필수 CI 3종(`RoleAtlas verification`, `Backend verification`, `Frontend verification`) 통과 및 **`chatgpt-codex-connector[bot]` 리뷰 완료(`has_unresolved_findings: false`, `--wait-codex 8`)** 를 모두 만족할 때만 수행한다.

## 고위험 경로 및 모델 라우팅 / Risk routing

`review.py`의 `score()`는 `REVIEW.md`를 파싱하지 않고 아래 경로를 직접 판정한다.

| 등급 | 점수 | 경로 | Gemini 모델 | CI 통과 시 동작 |
| --- | --- | --- | --- | --- |
| `risk:low` (🟢) | 0–24 | 일반 문서, 정책 문서(`AGENTS.md`, `docs/harness.md`, 스킬, `.github/pull_request_template.md`), 테스트, CSS/SVG | 생략 | 자동 머지 |
| `risk:medium` (🟠) | 25–69 | 일반 백엔드(`backend/` 비핵심)·프런트·설정(`.gitignore`, `docker-compose.yml`, `.env.example` 등) | `gemini-helium` | `blocking` 0건 & `overall != "red"` 시 자동 머지 |
| `risk:high` (🔴) | 70–100 | `scripts/`, `.githooks/`, `.github/`(PR 양식 제외), 비밀값(`.env*`·`.envrc`·키), `auth`/`oauth`/`jwt`/`security`/`secret`, `backend/src/main/resources/db/migration/`, `backend/src/main/java/com/roleatlas/{collector,dedup,extraction,llm}/` | `gemini-4-neon` | 수동 병합 |
