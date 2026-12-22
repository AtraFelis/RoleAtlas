# 검증 가이드 (보관 안내)

이 문서는 2026-12-22 `pr-review-lite` 단순화 이후 더 이상 필수 기준 문서가 아니다. 동결된 [ADR 0003](decisions/0003-language-and-framework.md)과 완료 기록의 상대 링크를 보존하기 위해 안내문만 남긴다.

## 검증과 병합

최신 규칙은 [REVIEW.md](../REVIEW.md)와 [하네스 운영 기준](harness.md)을 따른다.

- 문서·스킬 검사: `node scripts/check-docs.mjs`
- 하네스 스크립트 테스트: `node --test scripts/*.test.mjs`
- PR 위험 라벨·자동 머지 게이트: [pr-review-lite.yml](../.github/workflows/pr-review-lite.yml)
