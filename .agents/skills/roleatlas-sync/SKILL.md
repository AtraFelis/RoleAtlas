---
name: roleatlas-sync
description: Phase/마일스톤 완료 또는 큰 PR 직전에 활성 실행 계획과 살아있는 문서 간 정합성을 일괄 정리할 때만 쓴다.
---

# 마일스톤 문서 동기화

## 실행 시점·범위 원칙

- **매 문서 수정마다 호출하지 않는다.** Phase 종료나 큰 마일스톤 단위로만 1회 실행한다.
- **역동기화 금지**: 동결된 [intent.md](../../../intent.md)와 확정된 [ADR](../../../docs/decisions/README.md)은 읽기 전용 역사 기록이므로 동기화 대상에서 제외한다.
- 세션 중단용 임시 메모는 로컬 `handoff.md`로 분리한다. 이 스킬은 활성 실행 계획([mvp-implementation.md](../../../docs/exec-plans/active/mvp-implementation.md)), [기술 설계](../../../docs/design-docs/README.md), [README.md](../../../README.md)·[ARCHITECTURE.md](../../../ARCHITECTURE.md)(링크·구조 수준)만 정렬한다.

## 실행 절차

1. `git log`, 확정 ADR, 실제 코드·테스트를 기준으로 불일치 항목을 목록화한다.
2. [AGENTS.md](../../../AGENTS.md)의 권위 우선순위(`코드·테스트 > docs/design-docs/ > 확정 ADR > intent.md[동결] > exec-plan`)에 따라 살아있는 문서만 최소 범위로 수정한다.
3. 완료 후 `node scripts/check-docs.mjs`를 실행해 깨진 링크·앵커가 없는지 확인한다.
4. 제품 방향 변경 등 의미 판단이 필요한 충돌은 임의로 수정하지 말고 사용자에게 보고한다.
