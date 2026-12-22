# 하네스 검증과 자동 머지 설계

2026-12-22 `pr-review-lite` 전환에 따라 기존의 `check-review.mjs` 기반 다단계 승인·1인 수동 JSON 대조를 걷어내고, **결정론적 CI + 위험 점수 기반 자동 머지** 구조로 단순화했다. 이전 기록은 [완료한 실행 계획](../exec-plans/completed/harness.md)과 [하네스 경량화 기록](../exec-plans/completed/harness-lightweight.md)에 보관한다.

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
| 작업 완료 | 변경 영역에 맞는 문서 검사·스크립트 테스트·제품 테스트를 실행하고 미실행 사유를 구분한다. |
| 커밋 전 (로컬 훅) | Git 인덱스에 담긴 파일로 `check-docs.mjs`를 실행한다. |
| 푸시 전 (로컬 훅) | [분류기](../../scripts/change-scope.mjs) 기준으로 문서 전용 변경은 문서 검사만, 실행 코드 변경이나 비교 기준 미확인 시 `scripts/*.test.mjs`를 함께 실행한다. |
| PR과 푸시 (CI) | [harness.yml](../../.github/workflows/harness.yml)이 읽기 권한으로 새 체크아웃에서 문서 검사와 하네스 테스트를 재실행한다. |
| PR 리뷰·머지 게이트 | [pr-review-lite.yml](../../.github/workflows/pr-review-lite.yml)이 신뢰 커밋(`github.workflow_sha`)의 [review.py](../../.github/pr-review-lite/review.py)로 위험 점수와 라벨을 붙이고, CI가 통과한 저·중 위험(`0–69점`) PR을 자동 머지한다. |

로컬 훅은 `node scripts/hooks.mjs install`로 설치하고 `node scripts/hooks.mjs remove`로 해제할 수 있다. 기존 훅이나 `core.hooksPath` 설정과 충돌하면 덮어쓰지 않는다. 훅 스크립트는 비대화형 WSL 셸과 Windows 환경 모두에서 `PATH`와 `NVM_DIR` 등 표준 경로에서 Node를 탐색한다.

## 제품 개발 단계별 검증

| 도입 시점 | 필수 확인 | 경고와 후속 검토 |
| --- | --- | --- |
| 언어와 패키지 관리 도구 확정 | 재현 가능한 설치, 포맷, 린트, 가능한 타입 검사와 의존성 점검 | 지원 버전 종료와 예외 만료일 |
| 첫 제품 기능 | 명세의 대표·예외 사례, 단위·통합 테스트, 통계 중복·분모·근거 건수 대조 | 변경 영역의 커버리지 감소와 테스트 누락 |
| API 또는 외부 데이터 도입 | 계약 호환성, 잘못된 입력, 권한과 민감 정보 노출, 실패 복구 테스트 | 추가 속성 기반 테스트와 성능 측정 후보 |
| 배포 준비 | 별도 환경에서 빌드와 핵심 동작 확인, 복구 절차 검증, 사용자 운영 승인 | 장애 관측 결과와 후속 점검 |

아직 실행할 수 없는 검사는 통과 건수에 넣지 않는다.
