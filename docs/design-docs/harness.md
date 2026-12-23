# 하네스 검증과 자동 머지 설계

2026-12-22 전환에 따라 **결정론적 CI(문서·하네스·Gradle·프런트엔드 테스트) + 공식 Gemini API 동기 리뷰 + 위험 점수 기반 자동 머지** 단일 게이트 구조로 운영한다.

## 문서 검증

[문서 검사기](../../scripts/check-docs.mjs)는 다음 핵심 무결성만 대조한다.

| 대상 | 필수 조건 | 실패 시 조치 |
| --- | --- | --- |
| 진입 문서와 핵심 가이드 | 필수 파일이 존재하고 비어 있지 않다. | 누락·빈 파일을 확인하고 복구한다. |
| 상대 링크와 제목 앵커 | 루트·`docs/`·`.agents/skills/`·PR 양식의 인라인 상대 링크와 이미지, 제목 앵커가 유효하고 프로젝트 바깥으로 나가지 않는다. | 출력된 파일·줄의 링크나 앵커를 수정한다. |
| 프로젝트 스킬 | 필수 3개(`roleatlas-plan`, `roleatlas-verify`, `roleatlas-sync`) 및 추가 스킬의 `SKILL.md` frontmatter(`name`·`description`·본문)와 `AGENTS.md` 연결이 유효하다. | 스킬 이름·설명 또는 `AGENTS.md` 링크를 맞춘다. |

## 언제 무엇을 검사할까

| 시점 | 검사 대상과 동작 |
| --- | --- |
| 커밋 전 (로컬 훅) | [.githooks/pre-commit](../../.githooks/pre-commit)이 `node scripts/check-docs.mjs`를 실행한다. |
| 푸시 전 (로컬 훅) | [.githooks/pre-push](../../.githooks/pre-push)가 `node scripts/check-docs.mjs`와 `node --test scripts/*.test.mjs`를 실행한다. |
| PR과 푸시 (CI) | [harness.yml](../../.github/workflows/harness.yml)이 읽기 권한으로 문서·하네스·리뷰 점수 회귀 테스트(`RoleAtlas verification`), Java 21 + Gradle/Testcontainers 테스트(`Backend verification`), Node 24 프런트엔드 타입 검사·Vitest·빌드(`Frontend verification`)를 병렬 실행한다. |
| PR 리뷰·머지 게이트 | [pr-review-lite.yml](../../.github/workflows/pr-review-lite.yml)이 `RoleAtlas` CI 완료 후 신뢰된 기본 브랜치(`main`)의 `workflow_run`으로 실행되어 동일 저장소 PR에 [review.py](../../.github/pr-review-lite/review.py)로 위험 점수와 라벨을 붙이고, 비밀값 패치를 제외한 diff를 공식 Gemini API(`PR_REVIEW_GEMINI_API_KEY`)로 동기 리뷰(`risk:low` 생략, `risk:medium` → `gemini-helium`, `risk:high` → `gemini-4-neon`)한다. `risk:low`/`risk:medium`에서 필수 CI 3종(`RoleAtlas verification`, `Backend verification`, `Frontend verification`) 통과, `blocking`·`red` 없음, **`chatgpt-codex-connector[bot]` 리뷰 완료(PR head SHA 일치, 미해결 지적 0건, `--wait-codex 8`)** 를 모두 만족할 때만 자동 머지한다. 이때 `required_review_thread_resolution: true` 규칙셋을 유지하면서 자동 머지가 막히지 않도록, 자동 머지 가능 조건(`overall != "red"`, `awaiting_review=False`, `ci in {"passed", "pending"}`)의 비차단 코멘트는 인라인 스레드 대신 리뷰 본문 `<details>` 영역에 기록한다. |

`herdr` 오케스트레이터는 `구현 → PR → (Actions CI + Gemini 동기 리뷰) → 자동 머지 → 다음 작업` 흐름으로 연속 진행하며, `risk:high` 또는 `blocking` 지적·API 보류 시에만 중단하고 사용자 확인을 받는다.

## 제품 개발 단계별 검증

| 도입 시점 | 필수 확인 | 경고와 후속 검토 |
| --- | --- | --- |
| 언어와 패키지 관리 도구 확정 | 재현 가능한 설치, 포맷, 린트, 가능한 타입 검사와 의존성 점검 | 지원 버전 종료와 예외 만료일 |
| 첫 제품 기능 | 명세의 대표·예외 사례, 단위·통합 테스트, 통계 중복·분모·근거 건수 대조 | 변경 영역의 커버리지 감소와 테스트 누락 |
| API 또는 외부 데이터 도입 | 계약 호환성, 잘못된 입력, 권한과 민감 정보 노출, 실패 복구 테스트 | 추가 속성 기반 테스트와 성능 측정 후보 |
| 배포 준비 | 별도 환경에서 빌드와 핵심 동작 확인, 복구 절차 검증, 사용자 운영 승인 | 장애 관측 결과와 후속 점검 |

아직 실행할 수 없는 검사는 통과 건수에 넣지 않는다.
