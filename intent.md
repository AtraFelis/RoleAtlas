# RoleAtlas 제품 방향

> **Status: Frozen (초기 기획 기록)**
> 이 문서는 RoleAtlas MVP의 초기 문제 정의와 방향성을 보존하는 읽기 전용 기록이다.
> 확정된 기술 결정은 [기술 결정 기록](docs/decisions/README.md), 최신 설계·계약은 [기술 설계](docs/design-docs/README.md), 세부 구현 수치와 설정은 실제 코드(`backend/`·`frontend/`)를 단일 진실 원천(SSOT)으로 삼으며 코드·설계 변경을 이 문서로 역동기화하지 않는다.

**현재 단계는 MVP 기능 명세, 핵심 ADR 3건(출처·인프라·언어/프레임워크) 및 통합 기술 설계 완료(MVP 구현 전)이다.** [개별 아이디어와 논의 상태](docs/intents/README.md)에서 채택·보류 항목을 관리하며, 채택 기획 9건은 [기능 명세](docs/specs/README.md)와 [기술 설계](docs/design-docs/README.md)로 연결했다.

## 해결하고 싶은 문제

기업마다 같은 업무를 다른 직무명으로 공고한다. IT/개발 취준생과 구직자는 여러 공고를 직접 읽고 기술 이름과 요구 수준을 비교해야 어떤 준비가 여러 기업에 공통으로 통하는지 알 수 있다.

## 기대하는 변화

지원자가 관심 직무에서 기업이 자주 요구하는 기술과 역량을 파악하고, 무엇부터 준비할지 스스로 정할 수 있으면 좋겠다. 필요하면 실제 공고에서 요구 수준과 맥락까지 확인할 수 있어야 한다.

## 확정된 MVP 방향 (2026-12-15 · 2026-12-16 실측 반영)

- **대상과 공개 범위**: 본인을 포함한 IT/개발 취준생 및 구직자를 대상으로 하는 외부 공개 웹 서비스로 만든다.
- **대상 직군과 공고 범위**: 공개 ATS는 과거 공고 소급이 불가능하므로 국내 텍스트 공고는 **경력·직군(IT 및 비개발) 구분 없이 전체 수집·LLM 추출해 6개월 누적**하고, `job_domain`(`IT`/`NON_IT`)·경력 구분·출처/기업 유형 메타데이터를 함께 보존한다. 무료 LLM 일일 한도 내에서는 **IT/개발 공고를 우선 추출**하며, **MVP 집계·대시보드 노출 대상은 IT/개발 기술 직군으로 제한**하고 비개발 직군 노출은 추후 확장한다.
- **첫 방문 핵심 흐름**: 로그인 없이 관심 IT 직무를 선택하면 자주 요구되는 기술·역량 순위(필수·우대 구분 및 비율)와 표본 구성(출처 범위·총 건수·신입/주니어 비중)을 보고, 특정 기술을 클릭해 실제 기업 공고 근거(기업명·원래 직무명·요구 구분·원문 표기·원문 링크, 인용 허용 출처는 근거 문구 포함)를 확인한다.
- **공고 데이터·운영 제약**: 공식 무인증 공개 API 출처(MVP: 해외 공개 ATS 3종, 제3자 재사용 약관은 외부 공개 연동 전 최종 확인)에서 주기적 배치로 자동 수집·갱신하며, 사실(공고 근거·원문 링크)과 해석(AI 추출·분류·집계)을 구분한다. 인용·보관 허용이 확인되지 않은 출처에서는 원문 문장을 저장하지 않는다. 호스팅·DB·LLM API는 월 0원 수준 안에서 1인이 운영할 수 있게 설계하고 초기 MVP에는 회원가입·로그인을 두지 않는다.

### MVP 채택 기획 (9개)

- [INT-001 · 채용 공고 수집 및 갱신](docs/intents/accepted/001-job-collection.md)
- [INT-002 · AI 기반 공고 정보 추출](docs/intents/accepted/002-job-extraction.md)
- [INT-003 · 유사 직무 자동 분류](docs/intents/accepted/003-role-clustering.md)
- [INT-004 · 직무별 요구 빈도 및 비율 집계](docs/intents/accepted/004-demand-analysis.md)
- [INT-005 · 직무별 대시보드](docs/intents/accepted/005-dashboard.md)
- [INT-006 · 기술 스택 정규화](docs/intents/accepted/006-skill-normalization.md)
- [INT-007 · 필수·우대 요건 구분](docs/intents/accepted/007-requirement-types.md)
- [INT-008 · 중복 공고 제거](docs/intents/accepted/008-job-deduplication.md)
- [INT-010 · 통계 근거 조회](docs/intents/accepted/010-demand-evidence.md)

### MVP 제외 · 추후 확장 (7개)

- [INT-009 · 공고 필터링](docs/intents/draft/009-job-filters.md)
- [INT-011 · 기술 수요 추이](docs/intents/draft/011-demand-trends.md)
- [INT-012 · 기술 스택 연관 분석](docs/intents/draft/012-skill-associations.md)
- [INT-013 · 직무 간 비교](docs/intents/draft/013-role-comparison.md)
- [INT-014 · 개인 역량 분석](docs/intents/draft/014-personal-skill-gap.md) — 보유 기술 체크 기반 갭 분석, 추후 로그인 도입 시 함께 추가한다.
- [INT-015 · 기업별 역량 분석](docs/intents/draft/015-company-analysis.md)
- [INT-016 · 신규 직무 감지](docs/intents/draft/016-emerging-roles.md)

## 성공을 판단할 기준

지원자가 다음 질문에 스스로 답할 수 있는지 살펴본다.

- 내가 관심 있는 직무에서 여러 기업이 공통으로 요구하는 기술과 역량은 무엇인가?
- 어떤 공고의 어떤 내용을 근거로 준비 순서를 정했는가?

## 제품 전반에서 고려할 제약

공식 API 등 이용이 허용된 공고를 바탕으로 분석하고, 공고에서 확인한 사실(원문 근거)과 해석(AI 추출·분류·집계)을 구분한다. 수집 범위와 표본에 따라 통계의 의미가 달라질 수 있다. 초기 MVP는 회원가입·로그인 없이 동작하며 1인이 무료 수준 안에서 운영할 수 있어야 한다.

## 다음 단계

채택한 기획 9건의 세부 동작과 확인 기준은 [기능 명세](docs/specs/README.md)에, 공고 출처·무료 인프라·언어/프레임워크 방향은 [기술 결정 기록](docs/decisions/README.md)에, PostgreSQL 스키마·배치·API·대시보드 구조는 [기술 설계](docs/design-docs/README.md)에 정리되어 있다. 다음 단계는 설계 미결 항목을 확인하고 [실행 계획](docs/exec-plans/README.md)에 따라 MVP 구현에 착수하는 것이다.

## 추후 하네스 최적화 메모 (미착수)

- **로컬 Git 훅 스냅샷 경량화 ([scripts/run-hook.mjs](scripts/run-hook.mjs))**: 현재 `pre-commit`·`pre-push` 훅의 `snapshot()`은 매 커밋·푸시마다 저장소 전체 추적 파일(`backend/`·`frontend/` 포함)을 `git cat-file`로 하나씩 임시 폴더에 복사한다. 구현 파일이 늘어 훅 속도가 느려지면 검사 대상 경로(`docs/`, `.agents/`, `scripts/`, 루트 `.md`)만 추출하거나 `git archive` 일괄 복사로 단순화한다.
