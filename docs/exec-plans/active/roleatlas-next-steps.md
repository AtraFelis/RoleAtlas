# RoleAtlas 현재까지 한 일과 다음 단계

제품 외 사용자 요청: 현재까지의 RoleAtlas 작업과 재개할 일을 Markdown 인수인계 문서로 정리한다.

목표는 완료된 하네스와 저장소 지침 변경의 근거를 보존하고, 다음 제품 기획 작업을 이어갈 수 있게 하는 것이다. 기존 16개 기획 초안은 검토 후보이며 우선순위나 구현 승인이 아니다.

## 현재 상태

- 제품은 아직 기획 단계다. [제품 방향](../../../intent.md)에 MVP 범위가 확정되지 않았다고 기록되어 있다.
- [개별 기획 목록](../../intents/README.md)에 초안 16개가 있고, 채택한 기획과 기능 명세는 아직 없다.
- 하네스 검증·독립 리뷰 도입 기록은 [이전 완료 계획](../completed/harness.md)에, 2026-12-15 3단계 경량화(일반 문서 / 정책 문서 / 실행 코드 분류, 끝 커밋 기반 `pre-push`, Node 자동 탐색, PR 양식 간소화) 완료 기록은 [하네스 경량화 완료 계획](../completed/harness-lightweight.md)과 [PR #5](https://github.com/AtraFelis/RoleAtlas/pull/5)에 남아 있다.
- [PR #4](https://github.com/AtraFelis/RoleAtlas/pull/4)에서 `.gitignore`를 `main`에 반영했다. Stitch 작업물, 로컬 인증·환경 파일, 의존성 및 테스트 산출물을 제외한다.
- 외부 라이브러리나 프레임워크 API를 사용·수정하기 전 Context7 공식 문서를 조회하라는 규칙을 [AGENTS.md](../../../AGENTS.md)에 추가해 `codex/context7-guidance` 브랜치를 최신 `main`과 동기화하고 `policy-doc` PR로 반영 대기 중이다.
- Context7 공식 도구가 이 세션에는 연결되지 않았다. 전역 `find-docs` 스킬은 있지만 현재 환경의 MCP 설정에서 Context7 등록은 확인되지 않았다. [Context7 설정 안내](https://context7.com/guides/codex-mcp-setup)는 `npx ctx7 setup --codex`가 Context7 서버와 사용 지침을 설치한다고 설명한다.
- 공유 작업 폴더의 `README.md`에는 사용자 미커밋 수정이 있다. 작업 중 보존했으며, 새 작업에서도 해당 파일을 덮어쓰거나 함께 커밋하지 않는다.

## 다음 단계

1. **Context7 지침을 기본 브랜치에 반영한다.** `codex/context7-guidance` PR에서 CI 통과와 사용자 검토 승인(정책 문서 1단계)을 거쳐 `main`에 병합한다.
2. **Context7 연결을 선택한다.** 필요 시 작업 환경에 공식 Context7 설정을 추가하고 새 세션에서 문서 조회가 가능한지 확인한다. 연결을 확인한 뒤 저장소의 AGENTS 규칙을 유지할지, 설치가 제공하는 규칙과 중복을 줄일지 결정한다.
3. **MVP 기획을 시작한다.** `$interview-me`와 `$roleatlas-intent`로 지원자의 구체적인 상황과 첫 방문에서 얻어야 할 답을 확인한다. 기존 초안 16개를 토대로 사용자가 첫 버전에 넣을 범위와 미룰 범위를 결정하도록 돕는다. 아이디어 목록을 그대로 MVP로 채택하지 않는다.
4. **결정된 부분만 문서화한다.** 사용자가 기획을 채택하면 결정 범위와 근거를 기획에 기록한다. 사용자가 명세 작성을 요청한 경우에만 채택한 기획을 직접 연결한 명세를 작성한다. 구현 요청이 오면 그 범위에 필요한 설계와 실행 계획을 이어서 만든다.

## 진행 기록

| 날짜 | 완료한 작업 | 검증 명령과 실제 결과 |
| --- | --- | --- |
| 2026-12-14 | PR #4 병합 후 로컬 `main`을 동기화했다. | 병합 후 GitHub Actions push 검사가 통과했다. |
| 2026-12-15 | Context7 사용 규칙을 AGENTS.md에 추가해 `9f97b6b`으로 커밋하고 `codex/context7-guidance`에 푸시했다. | Windows Node로 문서 검사 통과, 테스트 45개 통과. |
| 2026-12-15 | 하네스 3단계 경량화를 PR #5(`4f8587e`)로 `main`에 반영하고, `codex/context7-guidance`를 최신 `main`과 동기화해 PR을 준비했다. | 로컬 `check-docs.mjs` 통과(Markdown 50개) 및 PR CI 확인 예정 |

## 검증 기록

| 확인 항목 | 결과 |
| --- | --- |
| 기존 하네스 기록, 기획 상태와 Context7 브랜치 | 위 링크와 Git 상태를 대조했다. 16개 초안, 채택 기획 0개, 명세 0개다. |
| 하네스 경량화 병합 후 문서 검사 | `main` 동기화 및 완료 계획 이동 후 `node scripts/check-docs.mjs`로 확인한다. |

## 다음 작업자에게

- 먼저 이 문서와 [기획 지침](../../../AGENTS.md), [제품 방향](../../../intent.md), [개별 기획 목록](../../intents/README.md)을 확인한다.
- 제품 기획을 시작할 때는 사용자의 목표와 사례를 인터뷰하고, 미확정 항목은 초안으로 둔다.
- 실행 코드 변경 시 독립 리뷰는 Antigravity Claude Sonnet 또는 Opus 5.5를 우선 사용하고, 사용량 부족 시 Codex Luna로 진행한다.
- 공유 폴더의 미커밋 `README.md` 변경을 보존한다.
