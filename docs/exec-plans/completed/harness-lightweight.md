# 하네스 3단계 경량화

[하네스 검증과 독립 리뷰 설계](../../design-docs/harness.md)를 기준으로 변경 등급별 검증·승인 절차를 3단계로 경량화하고 로컬 `pre-push` 및 Node 경로 탐색을 개선했다. `README.md`의 기존 미커밋 1줄 수정은 보존했다.

제품 외 사용자 요청: 2026-12-15 인터뷰 및 구현 계획 승인을 통해 일반 문서·정책 문서·실행 코드 3단계 분류, 끝 커밋 기반 `pre-push` 테스트 선택 실행, WSL/Windows Node 자동 탐색, PR 양식 간소화를 적용했다.

## 진행 순서

- [x] `main`에서 `agy/harness-lightweight` 브랜치를 생성하고 `scripts/change-scope.mjs` 분류기·테스트를 추가한다.
- [x] `.githooks/pre-commit`, `.githooks/pre-push`, `scripts/run-hook.mjs`와 `scripts/hooks.test.mjs`를 개선한다.
- [x] `scripts/check-review.mjs`와 정책 문서·스킬·PR 양식을 3단계 기준으로 동기화한다.
- [x] 로컬 문서 검사, 전체 테스트 49건과 비대화형 Node 경로 훅 실행을 검증한다.
- [x] PR CI 통과, 별도 Codex 세션 독립 리뷰와 사용자 병합 승인을 완료하고 `main`에 병합한다.

## 진행 기록

| 날짜 | 완료한 작업 | 검증 명령과 실제 결과 |
| --- | --- | --- |
| 2026-12-15 | `agy/harness-lightweight` 분기, `change-scope`, 훅, `check-review`, 정책 문서·스킬·PR 양식 수정 완료 (`5a144d4`, PR #5) | `check-docs.mjs` 통과(50개), `node --test` 48건 통과, 비대화형 `PATH` `.githooks/pre-commit` 통과, GitHub Actions 통과 |
| 2026-12-15 | Codex 독립 리뷰 지적 반영(`b5c1c8a`): 새 참조 푸시 시 대상 원격(`$1`/`$2`)과 `refs/remotes/<원격>/*` 일치 여부만 신뢰하고 불일치 시 전체 테스트 폴백, `docs/QUALITY.md` 로컬 훅 설명 동기화 | `check-docs.mjs` 통과(50개), `node --test` 49건 통과, 라이브 `pre-push` 9.44초 통과, GitHub Actions 통과 |
| 2026-12-15 | 별도 Codex 세션 재검토 승인(`blockers: 0`, `approve`), 기준 `main` 판정기 대조 및 사용자 병합 승인 후 PR #5를 `main`(`4f8587e`)에 병합 | 기준 `main` `check-review.mjs 5 --solo` 통과, `gh pr merge 5 --merge` 완료 |

## 검증 기록

| 확인 항목 | 결과 |
| --- | --- |
| 로컬 문서 및 전체 테스트 (`b5c1c8a`) | `node scripts/check-docs.mjs` 통과(Markdown 50개), `node --test` 49건 통과 (4.44초) |
| 비대화형 WSL 셸 훅 및 라이브 푸시 | `PATH="/usr/local/bin:/usr/bin:/bin" .githooks/pre-commit` 통과, 라이브 `git push` 9.44초 통과 |
| 원격 CI (`b5c1c8a`) | GitHub Actions `RoleAtlas verification` (`push` 16초, `pull_request` 18초) 모두 성공 |
| 별도 세션 독립 리뷰 및 병합 | 별도 Codex 세션(GPT-6) 재검토 `blockers: 0` / `verdict: approve`, 기준 `main` 판정기 대조 통과 및 사용자 병합 승인 후 `4f8587e`로 병합 완료 |

## 다음 작업자에게

- 이후 실행 코드 변경의 독립 리뷰는 Antigravity Claude Sonnet 또는 Opus 5.5를 우선 사용하고, 사용량 부족 시 Codex Luna로 대체한다.
- PR #5 병합 및 후속 정리는 완료되었다. 후속 작업은 [진행 중인 계획](../active/README.md)에서 이어간다.
