---
name: roleatlas-verify
description: RoleAtlas의 문서·코드·DB·배치 변경 후 결정론적 검증을 실행하고 실제 결과와 미검증 범위를 확인한다.
---

# 결과 검증

[작업 지침](../../../AGENTS.md)과 [REVIEW.md](../../../REVIEW.md)에서 변경 범위에 해당하는 검사만 고른다.

## 검증 명령 (변경 범위에 따라 선택)

- **문서·스킬 변경**: `node scripts/check-docs.mjs`
- **하네스 스크립트·훅·리뷰 게이트 변경**(`scripts/`, `.githooks/`, `.github/`): `node --test scripts/*.test.mjs`, `python3 -B -I scripts/test_review_score.py`
- **백엔드 변경**(`backend/`): Gradle 빌드·테스트(실패 시 실패 테스트명과 핵심 원인 라인만 요약한다).
- **프런트엔드 변경**(`frontend/`): `cd frontend && npm run typecheck && npm test && npm run build`

## PR 위험 등급 확인

- `risk:low` (0–24점): Gemini 리뷰 생략 → 필수 CI 통과 시 `pr-review-lite`가 자동 머지한다.
- `risk:medium` (25–69점): `gemini-helium` 동기 리뷰(`blocking` 0건 & `overall != "red"`) + 필수 CI 통과 시 `pr-review-lite`가 자동 머지한다.
- `risk:high` (70–100점): `scripts/`, `.githooks/`, `.github/`(PR 양식 제외), 보안·비밀값, `backend/src/main/resources/db/migration/`, `backend/src/main/java/com/roleatlas/{collector,dedup,extraction,llm}/` 변경은 `gemini-4-neon` 리뷰 후 직접 확인해 병합한다.

## 완료 보고

- 실행한 명령, 실제 종료 결과(`PASS`/`FAIL` + 핵심 수치), 실행하지 못한 검증과 이유만 간결히 구분해 보고한다.
