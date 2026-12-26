# RoleAtlas

IT/개발 취준생과 구직자가 관심 직무의 채용 공고를 바탕으로 어떤 기술과 역량부터 준비할지 판단할 수 있도록 돕는 서비스다.

**[제품 방향(동결)](intent.md) · [기술 설계](docs/design-docs/README.md) · [기술 결정(ADR)](docs/decisions/README.md) · [MVP 실행 계획](docs/exec-plans/active/mvp-implementation.md) · [Phase 5 실행 계획](docs/exec-plans/active/phase5-expansion.md) · [에이전트 지침](AGENTS.md) · [구조 안내](ARCHITECTURE.md)**

## 새 대화에서 시작하기

프로젝트 루트에서 대화를 시작한다. 실제 결정은 사용자가 내린다.

| 하고 싶은 일 | 요청 예시 |
| --- | --- |
| 명세·설계·ADR 작성 | `$roleatlas-plan 조회 API 예외 흐름과 응답 계약을 설계해 줘.` |
| 변경 결과 검증 | `$roleatlas-verify 문서 링크와 변경 범위에 맞는 테스트를 실행해 줘.` |
| 마일스톤 문서 동기화 | `$roleatlas-sync Phase 종료 기준으로 활성 실행 계획과 살아있는 문서를 정리해 줘.` |

스킬 이름을 생략하고 자연어로 요청해도 된다. 일반 코드 구현·버그 수정·단순 문구 수정에는 별도 스킬을 호출하지 않아도 된다.

## 로컬에서 점검하기

Node.js 22 이상을 권장한다. 패키지 설치 없이 프로젝트 루트에서 실행한다.

```sh
node scripts/check-docs.mjs
node --test scripts/*.test.mjs
python3 -B -I scripts/test_review_score.py
(cd backend && ./gradlew test --no-daemon)
(cd frontend && npm run typecheck && npm test && npm run build)
```

앞 세 명령은 문서·링크·스킬 연결과 하네스·리뷰 게이트 회귀 테스트를, `backend/` 명령은 단위·Testcontainers 통합 테스트를, `frontend/` 명령은 타입 검사·Vitest·Vite 빌드를 실행한다. [PR 리뷰 규칙과 자동 머지 기준](REVIEW.md)과 [하네스 운영 기준](docs/harness.md)을 참고한다.

## 작업을 이어갈 때

- [MVP 구현 실행 계획](docs/exec-plans/active/mvp-implementation.md)과 [2차 확장(Phase 5) 실행 계획](docs/exec-plans/active/phase5-expansion.md)에서 완료 내역과 후속 운영 작업을 확인한다.
- [기술 설계](docs/design-docs/README.md)와 [결정 기록](docs/decisions/README.md)에서 변경에 영향을 주는 계약과 근거를 확인한다.
- [디자인 가이드](docs/DESIGN.md)와 `frontend/AGENTS.md`에 Phase 4에서 채택한 Remix SaaS 8개 테마 시스템과 토큰 유지보수 규칙이 정리되어 있다.
