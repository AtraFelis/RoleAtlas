# RoleAtlas 하네스 운영 기준

2026-12-22 경량화 기준이다. 1인 개발과 최신 에이전트 모델 환경에 맞춰 다단계 승인·수동 JSON 대조(`check-review.mjs`)를 제거하고, **3층 단순 구조**로 운영한다.

## 3층 구조

1. **[AGENTS.md](../AGENTS.md)**: 권위 우선순위, 동결 문서 보존, Context7 확인, 권한 경계 등 짧은 작업 원칙.
2. **결정론적 자동 검사**: [check-docs.mjs](../scripts/check-docs.mjs)(문서 링크·앵커·스킬 연결)와 [harness.yml](../.github/workflows/harness.yml)(CI), 선택적 로컬 훅([.githooks/](../.githooks/)).
3. **[REVIEW.md](../REVIEW.md) + [pr-review-lite](../.github/workflows/pr-review-lite.yml)**: PR마다 위험 점수·라벨(`risk:low/medium/high`)을 달고, CI 통과 시 저·중 위험 PR을 자동 머지한다.

## 위험 점수와 자동 머지 경계

세부 규칙은 [review.py](../.github/pr-review-lite/review.py)와 [REVIEW.md](../REVIEW.md)에 있다.

| 등급 | 점수 | 대상 예시 | CI 통과 시 동작 |
| --- | --- | --- | --- |
| `risk:low` (🟢) | 0–24 | 일반 문서, 정책 문서(`AGENTS.md`, `docs/harness.md`, 스킬, PR 양식), 테스트, 스타일 | Actions 자동 머지 |
| `risk:medium` (🟠) | 25–69 | 일반 프런트·설정 코드 (`docker-compose.yml`, 비민감 설정 등) | Actions 자동 머지 |
| `risk:high` (🔴) | 70–100 | `scripts/`, `.githooks/`, `.github/`(PR 양식 제외), 보안·인증·비밀값(`.env*`·키), DB 마이그레이션, `collector`/`dedup`/`extraction`/`llm`, **Gradle CI 추가 전까지 `backend/` 전체** | 라벨·보류 표만 남김 (직접 병합) |

- `PR_REVIEW_OPENAI_API_KEY`는 등록하지 않아 PR 내용을 외부 API로 보내지 않는다.
- `GITHUB_TOKEN` 자동 머지는 브랜치 보호가 승인 리뷰를 요구하면 차단되며, 머지 커밋은 기본 브랜치의 `push` 워크플로를 새로 트리거하지 않는다.
- 추후 `harness.yml`에 `./gradlew test`를 추가하면 `backend/` 전체 차단을 해제하고 핵심 경로(`db/migration/`, `collector/`, `dedup/`, `extraction/`, `llm/`)만 고위험으로 남긴다.

[하네스 설계](design-docs/harness.md) · [REVIEW.md](../REVIEW.md)
