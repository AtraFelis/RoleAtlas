---
name: roleatlas-doc-sync
description: RoleAtlas에서 기획·명세·ADR·실행 계획 등 제품 문서 전반의 용어, 범위, 제약과 최신 결정 사항을 일관되게 점검·정리할 때 쓴다.
---

# 문서 일괄 정합성 정리

[제품 방향](../../../intent.md), [작업 지침](../../../AGENTS.md), [결정 기록](../../../docs/decisions/README.md)과 [기능 명세](../../../docs/specs/README.md)에서 최신 사용자 결정을 먼저 확인한다.

- **기준 고정**: 최신 결정(확정 범위, 제외·보류 항목, 보관·약관 제약, 출처·표본 조건)을 기준선으로 잡는다. 구현이나 추측에 맞춰 사용자 결정을 임의로 바꾸지 않는다.
- **전수 대조**: 바뀐 핵심 키워드·범위·제약으로 `README.md`, `intent.md`, `ARCHITECTURE.md`, `docs/intents/`, `docs/specs/`, `docs/decisions/`, `docs/exec-plans/active/`를 검색해 낡은 문구, 상충하는 전제, 오래된 현황 요약을 찾는다.
- **이력 보존 수정**: [개별 기획](../../../docs/intents/README.md)의 채택·기각 문서(`docs/intents/accepted/`, `rejected/`)에서 기존 `## 결정 기록`은 지우지 않고 3줄 형식(`- 날짜: YYYY-MM-DD`, `- 범위:`, `- 이유:`)으로 후속 결정을 추가한다. 중복 설명은 링크로 연결하고 미결·제외·보류 항목을 구분한다.
- **로컬 검증**: 수정 후 프로젝트 루트에서 `node scripts/check-docs.mjs`를 실행해 링크·목차·결정 날짜 오류를 확인하고, [변경 범위 분류기](../../../scripts/change-scope.mjs) 기준 변경 등급(`docs-only` 또는 `policy-doc`)을 확인한다.
- **PR과 병합 전 확인**: [품질 가이드](../../../docs/QUALITY.md#검증과-병합)에 따라 PR을 열고 필수 CI 통과와 GitHub 스레드의 `chatgpt-codex-connector` 리뷰(완료 상태와 인라인 코멘트)를 확인한다. 타당한 지적은 수정·재검증하고 스레드를 해소한 뒤 등급별 병합 기준을 따른다.
