---
name: roleatlas-plan
description: RoleAtlas의 신규/변경 범위 명세(spec), 기술 설계(design), 기술 결정 기록(ADR)이 필요할 때만 쓴다. 일반 코드 구현·버그 수정·단순 문구 수정에는 호출하지 않는다.
---

# RoleAtlas Plan

## 공통 원칙

- 실제 제품 결정은 사용자가 내린다. 승인되지 않은 선택은 제안·보류 상태로 둔다.
- [intent.md](../../../intent.md)는 초기 기획 기록(Frozen)이며, 확정된 [ADR](../../../docs/decisions/README.md)은 불변이다. 신규 기능·정책 변경은 `intent.md`를 역수정하지 않고 [기술 설계](../../../docs/design-docs/README.md) 또는 새 ADR(`Superseded` 표기)로 작성한다.
- [AGENTS.md](../../../AGENTS.md)의 권위 우선순위와 [권한](../../../AGENTS.md#권한)을 따르며, 충돌을 발견하면 임의로 덮어쓰지 않고 알린다.
- 요청받은 범위 밖 문서는 건드리지 않는다.

## 온디맨드 참조 (해당 요청의 파일 1개만 읽는다)

- 신규 범위 기획·명세 작성: [references/intent-spec.md](references/intent-spec.md)
- 기술 설계·흐름·예외 정의: [references/design.md](references/design.md)
- 기술 대안 비교·ADR 기록: [references/adr.md](references/adr.md)

## 완료 보고

- 작성·수정한 문서 경로, 확정 vs 보류 항목, 확인이 필요한 충돌 지점만 간결히 보고한다.
