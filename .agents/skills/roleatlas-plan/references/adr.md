# 기술 결정 기록 (ADR)

[기존 ADR 목록](../../../../docs/decisions/README.md)과 [구조 안내](../../../../ARCHITECTURE.md)에서 관련 제약을 확인한다.

- 비교만 요청받았으면 같은 사용 사례와 평가 기준으로 대안별 이점, 위험, 비용을 정리한다. 확인되지 않은 정보는 가정으로 표시한다.
- 기록을 요청받았으면 [ADR 양식](../../../../docs/templates/adr.md)을 사용한다. [권한](../../../../AGENTS.md#권한)에 따라 승인되지 않은 선택은 제안으로 둔다.
- 기존 확정 ADR은 불변으로 유지한다. 결정이 바뀌면 이전 문서를 수정하지 않고 새 ADR에 `Supersedes`로 이전 ADR을 연결하며, 변경 가능한 [ADR 목록](../../../../docs/decisions/README.md)에 대체 관계(`Superseded by`)를 기록한다.
- 문서 변경 후 루트에서 `node scripts/check-docs.mjs`를 실행하고 기록한 결정과 실제 변경을 구분해 보고한다.
