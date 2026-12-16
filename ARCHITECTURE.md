# 프로젝트 구조

현재 저장소는 기획·명세·핵심 기술 결정([ADR 0001](docs/decisions/0001-job-posting-sources.md)~[0003](docs/decisions/0003-language-and-framework.md))과 [통합 기술 설계](docs/design-docs/README.md)를 완료하고 MVP 구현으로 넘어가는 단계다. 애플리케이션 코드는 아직 추가하지 않았고, 최종 호스팅 벤더는 배포 전 미결이다.

## 폴더 구조

```text
RoleAtlas/
├── AGENTS.md
├── README.md
├── ARCHITECTURE.md
├── intent.md                   # 제품 방향과 기존 기획
├── docs/
│   ├── intents/
│   │   ├── accepted/
│   │   ├── draft/
│   │   └── rejected/
│   ├── specs/
│   ├── design-docs/
│   ├── decisions/
│   ├── exec-plans/
│   │   ├── active/
│   │   └── completed/
│   ├── templates/
│   ├── harness.md
│   ├── DESIGN.md
│   ├── QUALITY.md
│   ├── SECURITY.md
│   └── GLOSSARY.md
├── .agents/
│   └── skills/                 # 프로젝트 전용 스킬
├── scripts/
│   ├── check-docs.mjs
│   └── check-docs.test.mjs
└── design/                     # 기존 디자인 시안
```

## 무엇을 어디서 확인할까?

| 질문 | 기준 문서 | 연결 기준 |
| --- | --- | --- |
| 누구의 어떤 문제를 풀까? | [제품 방향](intent.md) | 대상과 기대하는 변화 |
| 어떤 제안이 채택됐나? | [개별 기획](docs/intents/README.md) | 고유 번호, 상태와 결정 근거 |
| 어디까지 만들기로 했나? | [기능 명세](docs/specs/README.md) | 기획 항목, 확정한 동작과 제외 범위 |
| 기능은 어떻게 동작할까? | [기술 설계](docs/design-docs/README.md) | 관련 명세와 예외 흐름 |
| 이 기술을 왜 골랐나? | [기술 결정 기록](docs/decisions/README.md) | 대안, 근거, 결정 상태 |
| 어디까지 진행했나? | [실행 계획](docs/exec-plans/README.md) | 설계, 진행 기록, 남은 작업 |
| 결과를 어떻게 확인할까? | [품질 가이드](docs/QUALITY.md) | 명세의 확인 기준과 실제 검증 결과 |

기술 결정이 설계에 영향을 주면 설계에서 해당 ADR로 연결한다. 핵심 기술이나 시스템 경계가 승인된 뒤 이 문서에 구성 요소, 책임, 의존 방향과 결정 링크를 추가한다.

## 확정된 시스템 경계 (ADR 0001~0003)

구현 시 단일 저장소 안에 `backend/`, `frontend/`, `docker-compose.yml`을 추가하며, 확정된 구성 요소와 의존 방향은 다음과 같다.

| 구성 요소 | 책임 | 근거 결정 |
| --- | --- | --- |
| 공고 수집 커넥터 (`RestClient`) | 해외 공개 ATS 3종(Greenhouse·Lever·Ashby)에서 국내 IT 전체 공고 수집·정제·6개월 누적 | [ADR 0001](docs/decisions/0001-job-posting-sources.md), [ADR 0003](docs/decisions/0003-language-and-framework.md) |
| 단일 백엔드 (Java 21 LTS + Spring Boot) | 조회 REST API + `@Scheduled`·DB 체크포인트 배치 + **Spring AI** 멀티 LLM 어댑터(`429` 중단·재개) | [ADR 0002](docs/decisions/0002-free-tier-tech-stack.md), [ADR 0003](docs/decisions/0003-language-and-framework.md) |
| 저장소 (Docker PostgreSQL + Flyway) | 공고·메타데이터·정규화 기술·직무 집계·체크포인트 저장(미확인 출처 원문 문장 미저장) | [ADR 0001](docs/decisions/0001-job-posting-sources.md), [ADR 0002](docs/decisions/0002-free-tier-tech-stack.md), [ADR 0003](docs/decisions/0003-language-and-framework.md) |
| 프런트엔드 (React + TypeScript + Vite SPA) | 무로그인 직무 대시보드·표본 구성·근거 조회(정적 빌드 서빙, 추가 Node SSR 서버 없음) | [ADR 0003](docs/decisions/0003-language-and-framework.md) |

의존 방향: `프런트엔드(SPA)` → `Spring Boot 조회 API` → `PostgreSQL` ← `Spring Boot 배치(@Scheduled · RestClient · Spring AI)` → `공개 ATS 3종 / 멀티 LLM 공급자`.

## 변경 예시

지원자가 직무를 직접 선택하는 동작만 확정했다고 가정한다. 명세에는 사용자가 직무를 바꿨을 때 기대하는 결과를 적는다. 첫 방문 추천과 재방문 복원은 결정될 때까지 기획에 남는다. 이 예시는 기능 채택을 의미하지 않는다.

## 하네스 구성

- [AGENTS.md](AGENTS.md)가 작업 범위와 승인 기준을 정하고 [.agents/skills](.agents/skills/)에서 필요한 절차를 연결한다.
- [문서 검사기](scripts/check-docs.mjs)는 로컬 파일을 읽어 문서 간 연결을 확인한다. 제품 범위와 기술 결정은 사람이 판단한다.
- [하네스 설계](docs/design-docs/harness.md)와 [검증 가이드](docs/QUALITY.md)는 3단계 변경 등급([분류기](scripts/change-scope.mjs))에 따른 검증과 병합 기준을 정한다. [로컬 훅](.githooks/)은 인덱스와 푸시 끝 커밋을 분리 검사하고 [CI](.github/workflows/harness.yml)는 새 체크아웃에서 재검증한다.
- [리뷰 판정 도구](scripts/check-review.mjs)는 원격 검사와 등급별 검토·승인 기록을 읽는다. 1인 개발에서는 실행 코드 변경의 별도 세션 리뷰와 정책·코드 변경의 사용자 승인을 원본에서 대조한다.
- [디자인](docs/DESIGN.md), [보안](docs/SECURITY.md), [용어](docs/GLOSSARY.md)는 해당 문제가 생길 때 함께 읽는다.
