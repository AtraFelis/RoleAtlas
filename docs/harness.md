# RoleAtlas 하네스 운영 기준

2026-12-22 단순화 기준이다. 1인 개발과 최신 에이전트 모델(`herdr` 오케스트레이터) 환경에 맞춰 **결정론적 CI + 공식 Gemini API 동기 리뷰 + 자동 머지** 단일 게이트로 운영한다.

## 3층 구조

1. **[AGENTS.md](../AGENTS.md) · `backend/AGENTS.md` · `frontend/AGENTS.md`**: 권위 우선순위, 동결 문서 보존, Context7 확인, 아키텍처·8개 테마·테스트 핵심 원칙.
2. **결정론적 자동 검사**: [check-docs.mjs](../scripts/check-docs.mjs)(문서 링크·앵커·스킬 연결), [test_review_score.py](../scripts/test_review_score.py), [harness.yml](../.github/workflows/harness.yml)(문서·하네스·Gradle Testcontainers·프런트엔드 Vitest/빌드 CI), 단순 셸 로컬 훅([.githooks/](../.githooks/)).
3. **[REVIEW.md](../REVIEW.md) + [pr-review-lite](../.github/workflows/pr-review-lite.yml)**: [harness.yml](../.github/workflows/harness.yml)(`RoleAtlas`) CI 완료 후 신뢰된 기본 브랜치(`main`)의 `workflow_run`으로 실행되어(공개 저장소 `pull_request_target` 기본 차단 준수·PR 워크플로 변조 방지), 동일 저장소 PR마다 위험 점수·라벨을 붙이고 비밀값을 제외한 diff를 공식 Google AI Studio Gemini API(`PR_REVIEW_GEMINI_API_KEY`)로 동기 리뷰해 자동 머지 여부를 판정한다.

## 위험도별 모델 라우팅과 자동 머지 경계

세부 규칙은 [review.py](../.github/pr-review-lite/review.py)와 [REVIEW.md](../REVIEW.md)에 있다. 허용 모델은 `{"gemini-helium", "gemini-4-neon"}` 두 가지로 제한한다.

| 등급 | 점수 | 대상 예시 | Gemini 동기 리뷰 | CI 통과 시 동작 |
| --- | --- | --- | --- | --- |
| `risk:low` (🟢) | 0–24 | 일반 문서, 정책 문서(`AGENTS.md`, `docs/harness.md`, 스킬, PR 양식), 테스트, 스타일 | 생략 | Actions 자동 머지 |
| `risk:medium` (🟠) | 25–69 | 일반 백엔드(`backend/` 비핵심)·프런트·설정 코드 (`docker-compose.yml`, `.gitignore`, `.env.example` 등) | `gemini-helium` | `blocking` 0건 & `overall != "red"` 시 Actions 자동 머지 |
| `risk:high` (🔴) | 70–100 | `scripts/`, `.githooks/`, `.github/`(PR 양식 제외), 보안·인증·비밀값(`.env*`·`.envrc`·키), `backend/src/main/resources/db/migration/`, `backend/src/main/java/com/roleatlas/{collector,dedup,extraction,llm}/` | `gemini-4-neon` | 라벨·리뷰·보류 표만 남김 (직접 병합) |

- **연속 실행 흐름 (`herdr`)**: `구현 → PR → (Actions CI + Gemini 동기 리뷰) → 자동 머지 → 다음 작업`으로 진행하며, `risk:high` 또는 `blocking` 지적 시에만 중단해 사용자 개입을 받는다.
- **안전선 (Fail-closed)**: API 키 미설정·호출 실패·타임아웃·파싱 오류·허용 외 `PR_REVIEW_MODEL` 지정 시 `awaiting_review=True`로 자동 머지를 보류한다. 또한 자동 머지 전 필수 CI 3종(`RoleAtlas verification`, `Backend verification`, `Frontend verification`) 통과와 `chatgpt-codex-connector[bot]` 리뷰 완료(PR head SHA 일치, 미해결 지적 0건, `--wait-codex 8`)를 모두 기다리며, 미완료·지적 존재·조회 실패 시 병합을 보류한다. 비밀값 파일 패치는 외부 API 요청에서 제외(`[REDACTED]`)하며, 포크 PR은 워크플로에서 실행하지 않는다. 자동 머지 가능 조건(`overall != "red"`, `awaiting_review=False`, `ci in {"passed", "pending"}`)의 비차단 코멘트는 인라인 스레드 대신 리뷰 본문 `<details>` 영역에 기록해 `required_review_thread_resolution: true` 규칙셋을 유지한다.
- `GITHUB_TOKEN` 자동 머지는 브랜치 보호가 승인 리뷰를 요구하면 차단되며, 머지 커밋은 기본 브랜치의 `push` 워크플로를 새로 트리거하지 않는다.

[하네스 설계](design-docs/harness.md) · [REVIEW.md](../REVIEW.md)
