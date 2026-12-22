# 프로젝트 구조

단일 저장소 안에 `backend/`(Spring Boot · Flyway · 공개 ATS 수집 배치), `docker-compose.yml`, 문서(`docs/`), 하네스(`scripts/`, `.githooks/`, `.github/`, `.agents/skills/`)가 있다. 최신 구현 상태와 다음 단계는 [MVP 구현 실행 계획](docs/exec-plans/active/mvp-implementation.md)과 실제 코드를 기준으로 확인한다.

## 폴더 구조

```text
RoleAtlas/
├── AGENTS.md
├── README.md
├── ARCHITECTURE.md
├── intent.md                   # 초기 기획 기록 (Frozen)
├── backend/                    # Java 21 · Spring Boot · Flyway · 공개 ATS 수집 배치
├── docker-compose.yml
├── docs/
│   ├── intents/                # 개별 기획 (기존 기록 동결 보존)
│   ├── specs/                  # 기능 명세
│   ├── design-docs/            # 기술 설계 (Living SSOT)
│   ├── decisions/              # 기술 결정 기록 (ADR, 불변)
│   ├── exec-plans/
│   │   ├── active/             # 활성 실행 계획 (mvp-implementation.md)
│   │   └── completed/
│   ├── templates/
│   ├── harness.md
│   ├── DESIGN.md
│   ├── QUALITY.md
│   ├── SECURITY.md
│   └── GLOSSARY.md
├── .agents/
│   └── skills/                 # 프로젝트 스킬 3종 (plan · verify · sync)
├── scripts/
│   ├── change-scope.mjs        # 변경 등급 분류기
│   ├── check-docs.mjs          # 문서 링크·앵커·스킬 연결 검사기
│   ├── check-review.mjs        # 고위험 경로 한정 리뷰·승인 판정기
│   ├── hooks.mjs               # 로컬 Git 훅 설치/해제
│   └── run-hook.mjs            # pre-commit / pre-push 실행기
└── design/                     # 기존 디자인 시안
```

## 무엇을 어디서 확인할까?

| 질문 | 기준 문서 | 비고 |
| --- | --- | --- |
| 초기 문제 정의와 방향은? | [제품 방향](intent.md) | Frozen (읽기 전용 기록) |
| 최신 API·파이프라인·데이터 설계는? | [기술 설계](docs/design-docs/README.md) | Living SSOT |
| 이 기술을 왜 골랐나? | [기술 결정 기록](docs/decisions/README.md) | 불변 ADR (변경 시 새 ADR로 대체) |
| 지금 어디까지 진행했나? | [MVP 구현 실행 계획](docs/exec-plans/active/mvp-implementation.md) | 마일스톤 단위 갱신 |
| 세부 파라미터와 실제 동작은? | `backend/` 및 테스트 코드 | 최종 진실 원천 |
| 검증과 병합 기준은? | [품질 가이드](docs/QUALITY.md) | 고위험 경로 한정 리뷰 |

시스템 경계와 구성 요소 상세는 [ADR 0001](docs/decisions/0001-job-posting-sources.md)·[0002](docs/decisions/0002-free-tier-tech-stack.md)·[0003](docs/decisions/0003-language-and-framework.md)과 [기술 설계](docs/design-docs/README.md)를 단일 기준으로 참조한다.

## 하네스 구성

- [AGENTS.md](AGENTS.md)가 권위 우선순위, 단방향 문서 수명주기, 승인 기준을 정하고 [.agents/skills](.agents/skills/) 3개 스킬(`plan`·`verify`·`sync`)을 연결한다.
- [문서 검사기](scripts/check-docs.mjs)는 필수 파일, 빈 문서, 상대 링크·제목 앵커, 스킬 형식과 `AGENTS.md` 연결을 검사한다.
- [하네스 설계](docs/design-docs/harness.md)와 [검증 가이드](docs/QUALITY.md)는 3단계 변경 등급([분류기](scripts/change-scope.mjs))과 고위험 실행 코드 한정 독립 리뷰 기준을 정한다. [로컬 훅](.githooks/)은 인덱스와 푸시 끝 커밋을 분리 검사하고 [CI](.github/workflows/harness.yml)는 새 체크아웃에서 재검증한다.
- [리뷰 판정 도구](scripts/check-review.mjs)는 원격 필수 검사와 고위험 실행 코드·정책 문서의 검토·승인 기록을 대조한다.
- [디자인](docs/DESIGN.md), [보안](docs/SECURITY.md), [용어](docs/GLOSSARY.md)는 해당 문제가 생길 때 함께 읽는다.
