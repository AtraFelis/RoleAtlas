# RoleAtlas 작업 지침

## 권위 우선순위와 문서 수명주기

권위 우선순위는 `실행 코드·테스트 > docs/design-docs/ > 확정 ADR(docs/decisions/) > intent.md·기존 기획(동결) > docs/exec-plans/active/` 순서다.

- **단방향 흐름(`intent → spec/design → code`)**: [intent.md](intent.md)와 확정된 [ADR](docs/decisions/README.md)은 읽기 전용(Frozen/Immutable) 기록이다. 코드·설계 변경을 앞단계 기획 문서로 역동기화하지 않으며, 낡은 초기 기획 문구 때문에 구현을 멈추거나 되묻지 않는다.
- **범위와 판단**: 사용자가 문제와 범위를 정한다. 제안과 결정을 구분하고 MVP를 임의로 정하지 않는다. 제품 전반의 새 방향 변경이나 명세·설계의 실질 충돌이 있을 때만 차이와 영향을 알리고 미결 부분만 보류한다.
- **외부 문서 확인**: 외부 라이브러리나 프레임워크 API를 사용·수정할 때는 코드를 작성하기 전에 항상 Context7을 호출해 최신 공식 문서를 먼저 확인한다.
- **불변 경계**: 요청 범위 밖의 기존 동작을 보존하고 관련 없는 리팩터링을 피한다. 실행하지 않은 테스트나 확인하지 않은 파일·스펙을 추정해 보고하지 않는다.
- **마일스톤 동기화**: Phase/마일스톤 종료 시 별도 질문 없이 `$roleatlas-sync`를 1회 자동 실행해 살아있는 문서를 정리한다.

## 권한

| 직접 진행 | 사용자 승인이 필요한 일 |
| --- | --- |
| 기존 패턴을 따르는 구현, 파일 구성과 이름 선정 | 제품 요구사항 변경, 신규 라이브러리 도입 |
| 테스트 작성, 오류 수정, 기존 설계 안의 리팩터링 | 핵심 기술 스택 선정, 시스템 아키텍처 변경 |
| 문서·정책 문서·스킬 작성과 갱신, 로컬 검증 | 비용 발생, 외부 서비스 연동, 데이터 삭제, 운영 환경 배포 |

승인이 필요하면 선택지, 권장안과 영향을 설명한다. 이미 승인한 범위는 다시 묻지 않는다. [보안 가이드](docs/SECURITY.md)를 따른다.

## 작업 규모에 맞는 기록

| 작업 | 작성하거나 갱신할 기록 |
| --- | --- |
| 오탈자, 단순 버그, 단일 문서 보완 | 대상 파일만 수정 |
| 기존 기능·설계 개선 | [기술 설계](docs/design-docs/README.md) (필요 시 해당 [명세](docs/specs/README.md)) |
| 핵심 기술 선정 또는 변경 | 새 [ADR](docs/decisions/README.md) 추가(기존 ADR은 `Superseded` 연결) |
| Phase/마일스톤 진행 및 인수인계 | [활성 실행 계획](docs/exec-plans/active/mvp-implementation.md) |

## 프로젝트 스킬

| 요청 | 지침 |
| --- | --- |
| 신규 범위 명세, 기술 설계, 기술 결정(ADR) | [$roleatlas-plan](.agents/skills/roleatlas-plan/SKILL.md) |
| 변경 결과와 문서·코드·배치 검증 | [$roleatlas-verify](.agents/skills/roleatlas-verify/SKILL.md) |
| Phase/마일스톤 종료 시 살아있는 문서 동기화 | [$roleatlas-sync](.agents/skills/roleatlas-sync/SKILL.md) |

자동으로 불러오지 못한 경우 위 링크에서 해당 지침을 직접 읽는다. 화면 작업은 [디자인 가이드](docs/DESIGN.md)를 참고한다.

## 완료 기준과 PR 병합

검증·병합 규칙의 원본은 [REVIEW.md](REVIEW.md)와 [하네스 운영 기준](docs/harness.md)이다.

```bash
node scripts/check-docs.mjs
node --test scripts/*.test.mjs
python3 -B -I scripts/test_review_score.py
(cd backend && ./gradlew test --no-daemon)
(cd frontend && npm run typecheck && npm test && npm run build)
```

- 문서·스킬 변경 시 `node scripts/check-docs.mjs`를 실행하고, 하네스 스크립트·리뷰 게이트 변경 시 `node --test scripts/*.test.mjs`와 `python3 -B -I scripts/test_review_score.py`도 실행한다.
- 통계 변경 시 중복 처리, 분모와 근거 건수를 대조한다. 기존 테스트로 놓치는 위험은 재현 사례로 추가한다.
- 실제로 검증한 결과와 실행하지 못한 사항을 구분해 보고한다.
- **인라인 리뷰 스레드 처리**: PR에 달린 인라인 리뷰 지적은 확인 후 GitHub 스레드에 답변을 남기고 Resolve까지 처리해, 사용자가 확인·반영 여부를 바로 구분할 수 있게 한다.
- **승인 프롬프트 간결화 (외부 CLI 규칙)**: `gh`·`git push`/`pull`·`docker` 등 외부 승인이 필요한 명령에는 `| python3 -c "..."`, `$(...)` 명령 치환, 긴 `&&` 체인을 붙이지 않고 짧은 단일 명령(`gh ... --jq` 등)으로 실행한다. 응답 후처리·파싱이 필요하면 샌드박스 내부에서 별도 단계로 처리해 접두사 자동 승인이 유지되게 한다.
- **PR 자동 머지 게이트 (`pr-review-lite` + 공식 Gemini API + Codex 대기)**:
  - 모든 자동 머지는 필수 CI 3종(`RoleAtlas verification`, `Backend verification`, `Frontend verification`) 통과 및 **`chatgpt-codex-connector[bot]` 리뷰 완료(PR head SHA 일치, 미해결 지적 0건, `--wait-codex 8`)** 를 모두 만족할 때만 수행한다.
  - **저위험 (`risk:low`, 0–24점)**: Gemini 리뷰 생략 → 필수 CI + Codex 완료 시 Actions 자동 머지.
  - **중위험 (`risk:medium`, 25–69점)**: `gemini-helium`으로 `REVIEW.md` + 비밀값 제외 PR diff 동기 리뷰 → `blocking` 0건 & `overall != "red"` & 필수 CI + Codex 완료 시 Actions 자동 머지(API 키 누락·호출 실패·허용 외 모델·Codex 미완료/지적 시 보류).
  - **고위험 (`risk:high`, 70–100점)**: 하네스(`scripts/`, `.githooks/`, `.github/`[PR 양식 제외]), 보안·비밀값, DB 마이그레이션(`db/migration/`), 핵심 백엔드 도메인(`collector/`, `dedup/`, `extraction/`, `llm/`)은 `gemini-4-neon` 동기 리뷰 후 라벨·보류 표만 남기고 사용자가 직접 병합.
  - **연속 실행 흐름 (`herdr` 오케스트레이터)**: `구현 → PR → (Actions CI + Gemini 동기 리뷰) → 자동 머지 → 다음 작업`으로 이어가며, `risk:high` 또는 `blocking` 지적 시에만 중단하고 사용자 개입을 요청한다.
