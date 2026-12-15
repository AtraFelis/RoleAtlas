# 하네스 3단계 경량화

[하네스 검증과 독립 리뷰 설계](../../design-docs/harness.md)를 기준으로 변경 등급별 검증·승인 절차를 3단계로 경량화하고 로컬 `pre-push` 및 Node 경로 탐색을 개선한다. `README.md`의 기존 미커밋 1줄 수정은 보존하며, `codex/context7-guidance` 브랜치 변경은 포함하지 않는다.

제품 외 사용자 요청: 2026-12-15 인터뷰 및 구현 계획 승인을 통해 일반 문서·정책 문서·실행 코드 3단계 분류, 끝 커밋 기반 `pre-push` 테스트 선택 실행, WSL/Windows Node 자동 탐색, PR 양식 간소화를 적용한다.

## 진행 순서

- [x] `main`에서 `agy/harness-lightweight` 브랜치를 생성하고 `scripts/change-scope.mjs` 분류기·테스트를 추가한다.
- [x] `.githooks/pre-commit`, `.githooks/pre-push`, `scripts/run-hook.mjs`와 `scripts/hooks.test.mjs`를 개선한다.
- [x] `scripts/check-review.mjs`와 정책 문서·스킬·PR 양식을 3단계 기준으로 동기화한다.
- [x] 로컬 문서 검사, 전체 테스트 48건과 비대화형 Node 경로 훅 실행을 검증한다.
- [ ] PR CI 통과, 별도 Codex 세션 독립 리뷰와 사용자 병합 승인을 완료한다.

## 진행 기록

| 날짜 | 완료한 작업 | 검증 명령과 실제 결과 |
| --- | --- | --- |
| 2026-12-15 | `agy/harness-lightweight` 분기, `change-scope`, 훅, `check-review`, 정책 문서·스킬·PR 양식 수정 완료 (`5a144d4`, PR #5) | `check-docs.mjs` 통과(50개), `node --test` 48건 통과, 비대화형 `PATH` `.githooks/pre-commit` 통과, GitHub Actions 통과 |
| 2026-12-15 | Codex 독립 리뷰(`agent-89`, GPT-6) 지적 반영: 새 참조 푸시 시 `--not --remotes` 대신 대상 원격(`$1`/`$2`)과 `refs/remotes/<원격>/*` 일치 여부만 신뢰하고 불일치 시 전체 테스트로 폴백, `docs/QUALITY.md` 로컬 훅 설명 동기화 | 수정 후 로컬 전체 테스트·문서 검사 및 재푸시 CI 검증 예정 |

## 검증 기록

| 확인 항목 | 결과 |
| --- | --- |
| 로컬 문서 및 전체 테스트 | `check-docs.mjs` 통과(50개), `node --test scripts/*.test.mjs` 48건 통과 (2026-12-15) |
| 비대화형 WSL 셸 훅 동작 | `PATH="/usr/local/bin:/usr/bin:/bin" .githooks/pre-commit` 정상 실행 및 통과 |
| 원격 CI 및 별도 Codex 세션 독립 리뷰 | `5a144d4` PR #5 CI 통과; Codex 독립 리뷰 차단 1건(대상 원격 기준 분리) 수정 후 재검토 진행 예정 |

## 다음 작업자에게

- PR 생성 후 GitHub Actions `RoleAtlas verification` 통과와 별도 Codex 세션 독립 리뷰를 확인한 뒤 사용자 병합 승인을 받는다.
- 병합 후 [완료 계획](../completed/)으로 이동하거나 후속 정리한다.
