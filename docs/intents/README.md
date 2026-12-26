# RoleAtlas 개별 기획

[제품 방향](../../intent.md)을 먼저 읽고 논의할 항목을 고른다. 아래 번호는 기존 기획의 번호를 세 자리로 표기한 식별자다. 순서와 동작 예시는 우선순위나 구현 약속을 뜻하지 않는다.

## 관리 방법

- 새 문서를 만들 때는 세 폴더에 걸쳐 사용하지 않은 번호를 고른다. 예를 들어 `019-topic.md`의 제목은 `INT-019 · 주제`로 쓴다.
- 폴더가 상태를 나타낸다. 검토 중인 제안은 `draft/`, 사용자가 채택한 기획은 `accepted/`, 명시적으로 기각한 기획은 `rejected/`에 둔다. 결정을 보류했다면 초안으로 유지한다.
- 결정이 나면 문서에 날짜, 결정 범위와 이유를 기록한다. 번호와 파일명을 유지해 이동하고 이 목차와 참조 링크를 함께 고친다. 단, 동결 문서(`intent.md`·확정 ADR)가 직접 링크하는 기존 초안 경로는 `scripts/check-docs.mjs`의 `frozenLegacyLinks`로 보존한다.
- 일부만 채택하면 해당 문서에 채택 범위를 명확히 적는다. 별도로 논의할 나머지 제안은 새 초안으로 분리하고 두 문서를 서로 연결한다.
- 채택한 뒤에도 사용자가 요청한 범위만 [기능 명세](../specs/README.md)로 작성한다. 루트에서 `node scripts/check-docs.mjs`로 연결을 확인한다.

## 논의 중

### 지원자가 자신에게 맞는 공고와 근거를 어떻게 찾을까?

- [INT-019 · 공공기관 출처·기업 규모·근무 지역 필터](draft/019-public-and-company-size-filters.md) *(INT-009 미채택 범위 분리)*

### 기업과 시장의 변화를 어떻게 살펴볼까?

- [INT-016 · 신규 직무 감지](draft/016-emerging-roles.md)

## 채택

[채택 기록 기준](accepted/README.md)

### MVP (1차)

- [INT-001 · 채용 공고 수집 및 갱신](accepted/001-job-collection.md)
- [INT-002 · AI 기반 공고 정보 추출](accepted/002-job-extraction.md)
- [INT-003 · 유사 직무 자동 분류](accepted/003-role-clustering.md)
- [INT-004 · 직무별 요구 빈도 및 비율 집계](accepted/004-demand-analysis.md)
- [INT-005 · 직무별 대시보드](accepted/005-dashboard.md)
- [INT-006 · 기술 스택 정규화](accepted/006-skill-normalization.md)
- [INT-007 · 필수·우대 요건 구분](accepted/007-requirement-types.md)
- [INT-008 · 중복 공고 제거](accepted/008-job-deduplication.md)
- [INT-010 · 통계 근거 조회](accepted/010-demand-evidence.md)

### 2차 확장 (Phase 5, 2026-12-26 채택)

- [INT-009 · 공고 필터링](accepted/009-job-filters.md) *(부분 채택: 경력 구분·URL 쿼리 공유)*
- [INT-011 · 기술 수요 추이](accepted/011-demand-trends.md)
- [INT-012 · 기술 스택 연관 분석](accepted/012-skill-associations.md)
- [INT-013 · 직무 간 비교](accepted/013-role-comparison.md)
- [INT-014 · 개인 역량 분석](accepted/014-personal-skill-gap.md) *(무로그인·정적/규칙 가이드)*
- [INT-015 · 기업별 역량 분석](accepted/015-company-analysis.md)
- [INT-017 · 연차별 역량 격차 비교](accepted/017-experience-gap-comparison.md)
- [INT-018 · 대시보드 직무 탐색 및 키워드 상세 검색](accepted/018-dashboard-navigation-and-search.md)

## 기각

아직 기각한 기획이 없다. [기각 기록 기준](rejected/README.md)
