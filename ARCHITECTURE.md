# 프로젝트 구조

단일 저장소 안에 `backend/`(Spring Boot 4.2 · Flyway `V1`~`V3` · 공개 ATS 3종 수집 · Spring AI 2.1 멀티 LLM 추출 · 6개월 IT 집계 · 무로그인 조회 및 Phase 5 분석 REST API), `frontend/`(React 19 · TypeScript · Vite 8 · 8개 테마 · 하이브리드 기능 게이팅 · Nginx 프록시), `docker-compose.yml`, 문서(`docs/`), 하네스(`scripts/`, `.githooks/`, `.github/`, `.agents/skills/`)가 있다. 최신 구현 상태와 다음 단계는 [MVP 구현 실행 계획](docs/exec-plans/active/mvp-implementation.md), [2차 확장(Phase 5) 실행 계획](docs/exec-plans/active/phase5-expansion.md), 그리고 실제 코드를 기준으로 확인한다.

## 폴더 구조

```text
RoleAtlas/
├── AGENTS.md
├── REVIEW.md                   # PR Review Lite 규칙 · 검사 명령 · 위험 경로
├── README.md
├── ARCHITECTURE.md
├── intent.md                   # 초기 기획 기록 (Frozen)
├── backend/                    # Java 21 · Spring Boot 4.2 · Flyway · ATS 수집 · LLM 추출 · 집계 · 조회 API
│   └── AGENTS.md               # 백엔드 모듈 지침·아키텍처·품질 규칙
├── frontend/                   # React 19 · TypeScript · Vite 8 · 8개 테마 SPA · Nginx 프록시
│   ├── AGENTS.md               # 프런트엔드 모듈 지침·8개 테마 토큰 유지보수 규칙
│   ├── Dockerfile              # Node 24 빌드 → Nginx 1.27 서빙
│   └── nginx.conf              # SPA 폴백 · /api/ 프록시 · 보안 헤더
├── docker-compose.yml
├── docs/
│   ├── intents/                # 개별 기획 (기존 기록 동결 보존)
│   ├── specs/                  # 기능 명세
│   ├── design-docs/            # 기술 설계 (Living SSOT)
│   ├── decisions/              # 기술 결정 기록 (ADR, 불변)
│   ├── exec-plans/
│   │   ├── active/             # 활성 실행 계획 (mvp-implementation.md, phase5-expansion.md)
│   │   └── completed/
│   ├── templates/              # ADR · 실행 계획 양식
│   ├── harness.md
│   ├── DESIGN.md
│   ├── SECURITY.md
│   └── GLOSSARY.md
├── .agents/
│   └── skills/                 # 프로젝트 스킬 3종 (plan · verify · sync)
├── scripts/
│   ├── check-docs.mjs          # 문서 링크·앵커·스킬 연결 검사기
│   ├── check-docs.test.mjs     # 문서 검사기 테스트
│   └── test_review_score.py    # 리뷰 게이트·위험 점수 회귀 테스트
├── .githooks/                  # 단순 로컬 pre-commit / pre-push 셸 훅
├── .github/
│   ├── pr-review-lite/review.py # 위험 점수·Gemini 동기 리뷰·자동 머지 게이트
│   └── workflows/
│       ├── harness.yml         # 문서·하네스·Gradle·프런트엔드 CI
│       └── pr-review-lite.yml  # workflow_run 기반 Gemini 리뷰·자동 머지 워크플로
└── design/                     # 비교용 HTML 시안 및 Remix SaaS 프로토타입
```

## 무엇을 어디서 확인할까?

| 질문 | 기준 문서 | 비고 |
| --- | --- | --- |
| 초기 문제 정의와 방향은? | [제품 방향](intent.md) | Frozen (읽기 전용 기록) |
| 최신 API·파이프라인·데이터 설계는? | [기술 설계](docs/design-docs/README.md) | Living SSOT |
| 이 기술을 왜 골랐나? | [기술 결정 기록](docs/decisions/README.md) | 불변 ADR (변경 시 새 ADR로 대체) |
| 지금 어디까지 진행했나? | [MVP 구현 실행 계획](docs/exec-plans/active/mvp-implementation.md) | 마일스톤 단위 갱신 |
| 세부 파라미터와 실제 동작은? | `backend/`·`frontend/` 및 테스트 코드 | 최종 진실 원천 |
| 검증과 PR 자동 머지 기준은? | [REVIEW.md](REVIEW.md) · [하네스 운영 기준](docs/harness.md) | `pr-review-lite` 위험 점수 기반 |

시스템 경계와 구성 요소 상세는 [ADR 0001](docs/decisions/0001-job-posting-sources.md)·[0002](docs/decisions/0002-free-tier-tech-stack.md)·[0003](docs/decisions/0003-language-and-framework.md)과 [기술 설계](docs/design-docs/README.md)를 단일 기준으로 참조한다.

## 하네스 구성

- [AGENTS.md](AGENTS.md)가 권위 우선순위, 단방향 문서 수명주기, 승인 기준을 정하고 [.agents/skills](.agents/skills/) 3개 스킬(`plan`·`verify`·`sync`)을 연결한다.
- [문서 검사기](scripts/check-docs.mjs)는 필수 파일, 빈 문서, 상대 링크·제목 앵커, 스킬 형식과 `AGENTS.md` 연결을 검사한다.
- [하네스 설계](docs/design-docs/harness.md)와 [REVIEW.md](REVIEW.md)는 결정론적 CI([harness.yml](.github/workflows/harness.yml))와 위험 점수 기반 자동 머지([pr-review-lite.yml](.github/workflows/pr-review-lite.yml)) 구조를 정한다. [로컬 훅](.githooks/)은 단순 셸 스크립트로 문서·검사기 테스트를 실행한다.
- [디자인](docs/DESIGN.md), [보안](docs/SECURITY.md), [용어](docs/GLOSSARY.md)는 해당 문제가 생길 때 함께 읽는다.
