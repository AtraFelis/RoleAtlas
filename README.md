# RoleAtlas

IT/개발 취준생과 구직자가 관심 직무의 채용 공고를 바탕으로 어떤 기술과 역량부터 준비할지 판단할 수 있도록 돕는 서비스다. 현재는 MVP 기능 명세, 핵심 기술 결정([ADR 0001](docs/decisions/0001-job-posting-sources.md)·[0002](docs/decisions/0002-free-tier-tech-stack.md)·[0003](docs/decisions/0003-language-and-framework.md))과 [통합 기술 설계](docs/design-docs/README.md)까지 완료된 단계다.

**[제품 방향](intent.md) · [개별 기획 목록](docs/intents/README.md) · [확정된 기능 확인](docs/specs/README.md) · [에이전트 작업 지침](AGENTS.md) · [문서와 설계 구조](ARCHITECTURE.md)**

## 새 대화에서 시작하기

프로젝트 루트에서 대화를 시작한다. 아래는 하나의 아이디어를 단계별로 다루는 **요청 예시**다. 실제 결정은 사용자가 내린다.

| 하고 싶은 일 | 요청 예시 |
| --- | --- |
| 기획 검토 | `$roleatlas-intent INT-005 대시보드에서 직무 선택이 필요한 이유를 검토해 줘.` |
| 선택한 범위만 명세화 | `$roleatlas-spec 직무 직접 선택만 확정했어. 이 부분만 명세로 작성해 줘.` |
| 기술 설계 | `$roleatlas-design 확정한 직무 선택 흐름과 예외 상황을 설계해 줘.` |
| 기술 결정 기록 | `$roleatlas-adr 직무 선택 상태를 유지하는 방법을 비교해 줘. 결정은 보류해.` |
| 작업 이어받기 | `$roleatlas-exec-plan 진행 중인 계획에서 남은 작업과 마지막 검증 결과를 확인해 줘.` |
| 검증 | `$roleatlas-verify 문서 링크와 명세 목차를 검사해 줘.` |
| 문서 일괄 정리 | `$roleatlas-doc-sync 최신 ADR 결정 기준으로 기획·명세·실행 계획 문서를 일관되게 정리해 줘.` |

스킬 이름을 생략하고 자연어로 요청해도 된다. [스킬 경로와 승인 기준](AGENTS.md)을 확인할 수 있다.

## 로컬에서 점검하기

Node.js 22 이상을 권장한다. 패키지 설치나 Git 초기화 없이 프로젝트 루트에서 실행한다.

```sh
node scripts/check-docs.mjs
node --test scripts/check-docs.test.mjs
```

첫 명령은 문서 구조를 검사하고 두 번째 명령은 검사기 자체를 테스트한다. [검사 범위와 오류 해결](docs/QUALITY.md)을 참고한다.

## 작업을 이어갈 때

- [진행 중인 실행 계획](docs/exec-plans/active/)에서 마지막 검증과 다음 작업을 확인한다.
- [결정 기록](docs/decisions/README.md)과 [기술 설계](docs/design-docs/README.md)에서 변경에 영향을 주는 근거를 확인한다.
- [화면 시안](docs/DESIGN.md)은 예시 데이터로 만든 HTML이다. 공고 출처·인프라·DB·언어·프레임워크 방향은 [결정 기록](docs/decisions/README.md)에, 데이터 파이프라인·API·대시보드 구조는 [기술 설계](docs/design-docs/README.md)에 정리되어 있다.
