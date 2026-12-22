# 기술 설계

신규 기능이나 여러 모듈에 걸친 변경을 설계할 때 [설계 양식](../templates/design.md)을 이 폴더에 복사한다. 관련 [기능 명세](../specs/README.md)에서 시작하고 같은 기능의 설계가 있으면 갱신한다.

- 입력부터 사용자에게 보이는 결과까지 하나의 사례를 따라간다. 상태를 누가 소유하고 어떤 시점에 바뀌는지 적는다.
- 빈 입력, 실패, 재시도에서 생길 결과와 검증 방법을 기록한다.
- 제품에 영향을 주는 선택이 미정이면 대안과 영향을 표시한다. 핵심 기술 선택과 시스템 구조 변경은 [결정 기록](../decisions/README.md)으로 연결한다.
- 설계와 명세 양쪽에서 서로 찾을 수 있도록 링크한다. 상세한 작업 순서는 [실행 계획](../exec-plans/README.md)에 둔다.

## 설계 목록

| 설계 문서 | 연결 명세 · 대상 | 핵심 범위 |
| --- | --- | --- |
| [MVP 공고 수집·정제·집계 파이프라인](mvp-data-pipeline.md) | [공고 파이프라인](../specs/job-pipeline.md), [수요 집계](../specs/demand-aggregation.md) | PostgreSQL(Flyway) 스키마, 공개 ATS 3종 `RestClient` 수집·중복 제거·PII 마스킹, `Spring AI` 멀티 LLM·`429` 중단/재개(Ollama 수동 전환), 6개월 집계 |
| [MVP 조회 API·대시보드 및 배포 경계](mvp-api-dashboard.md) | [수요 집계](../specs/demand-aggregation.md), [대시보드·근거 조회](../specs/role-dashboard-evidence.md) | Spring MVC 읽기 전용 REST API 계약, 집계-근거 1:1 정합성, React·TS·Vite SPA 상태·로컬 저장소 복원, Nginx·Docker Compose 실행 경계 |
| [하네스 검증과 독립 리뷰 설계](harness.md) | 제품 외 하네스 | 문서·훅·CI·판정기 3단계 변경 등급 및 고위험 실행 코드 한정 독립 리뷰 규칙 |
