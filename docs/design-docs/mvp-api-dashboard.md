# MVP 조회 API·대시보드 및 배포 경계 설계

관련 명세: [요구 기술·역량 수요 집계](../specs/demand-aggregation.md), [직무별 대시보드와 통계 근거 조회](../specs/role-dashboard-evidence.md)  
관련 결정: [ADR 0001 공고 출처](../decisions/0001-job-posting-sources.md), [ADR 0002 기술 스택](../decisions/0002-free-tier-tech-stack.md), [ADR 0003 언어·프레임워크](../decisions/0003-language-and-framework.md)  
연계 설계: [MVP 공고 수집·정제·집계 파이프라인 설계](mvp-data-pipeline.md) · 화면 기준: [디자인 가이드](../DESIGN.md) · 보안 기준: [보안 가이드](../SECURITY.md)

이 문서는 사전 집계된 PostgreSQL 스냅샷과 구조화 근거를 **Java 21 + Spring Boot 조회 REST API**로 제공하고, **React + TypeScript + Vite (SPA)** 프런트엔드가 무로그인 대시보드·근거 패널로 표시하는 읽기 경로(Read Path)와 Docker Compose 실행 경계를 설계한다. 조회 시점에는 외부 ATS나 LLM을 호출하지 않는다.

## 동작 흐름

### 대표 사례 종단 흐름 (입력 → 출력)

대표 사례: 처음 접속한 취준생이 로그인 없이 대표 직무(`BACKEND`) 대시보드에서 필수 요건(`REQUIRED`)으로 전환하고, `Java`(12건 · 30%)를 클릭해 실제 공고 근거 12건을 확인한 뒤, `FRONTEND`로 직무를 바꾸고 브라우저를 재방문하는 흐름을 따라간다.

1. **초기 접속 및 직무 결정 (`AppShell` → `GET /api/v1/roles`)**
   - Nginx가 정적 빌드된 React SPA(`index.html` 및 해시 자산)를 서빙한다.
   - SPA가 브라우저 `localStorage`의 `roleatlas:selectedRoleCode`와 URL 경로(`/roles/:roleCode`)를 확인하고 `GET /api/v1/roles`를 호출한다.
   - 우선순위: ① URL `:roleCode`가 유효하면 해당 직무, ② `localStorage` 값이 응답 직무 목록에 존재하면 그 직무 복원, ③ 없거나 만료·무효이면 서버가 내려준 `defaultRoleCode`(집계 공고가 존재하는 대표 직무)를 선택한다.
2. **직무별 수요 순위·표본 구성 조회 (`DashboardView` → `GET /api/v1/roles/{roleCode}/demand`)**
   - 선택된 직무와 요구 구분 탭(`requirementType`: `ALL` / `REQUIRED` / `PREFERRED`)으로 수요 집계를 조회한다.
   - `DemandQueryService`는 `role_summary_snapshots`와 `role_item_demand_snapshots`만 읽어 응답한다(LLM 호출 0회).
   - 화면은 상단에 **전체 분석 공고 수, 원래 직무명 목록, 마지막 수집 완료 시점, 표본 출처 범위(예: "공개 ATS 테크 기업 표본"), 경력 구성(신입·주니어 비중)** 을 고정 노출하고, 본문에 **기술 스택 순위**와 **직무 역량 순위**를 분리해 표시한다.
3. **요구 구분 전환 (`ALL` ↔ `REQUIRED` ↔ `PREFERRED`)**
   - 사용자가 `필수` 탭을 누르면 `requirementType=REQUIRED`로 재조회(또는 클라이언트 캐시 사용)해 필수 기준 공고 수·비율 순위로 즉시 전환한다. 모든 탭에서 분모(`totalPostings`)는 동일하게 유지된다.
4. **통계 근거 공고 조회 (`EvidenceDrawer` → `GET /api/v1/roles/{roleCode}/items/{skillId}/evidence`)**
   - 사용자가 `Java`(필수 12건) 항목을 클릭하면 근거 패널(또는 모달/드로어)이 열리고 `GET /api/v1/roles/BACKEND/items/{skillId}/evidence?requirementType=REQUIRED&page=0&size=20`을 호출한다.
   - `EvidenceQueryService`는 최근 6개월 집계 대상 공고 중 해당 직무·항목·요구 구분과 일치하는 고유 공고를 조회한다. `totalCount`는 대시보드 수치(`12`)와 **1:1로 일치**하며, 중복 통합된 공고는 한 행으로만 나타난다.
   - 각 행은 **기업명, 원래 직무명, 요구 구분 배지, 공고 원문 표기(`Java 17`), 중복 출처별 원문 링크, 공고 상태(`OPEN` / `마감됨` / `원문 확인 불가`)** 를 표시한다. `quote_storage_allowed = FALSE` 출처(MVP 공개 ATS)에서는 원문 문장을 내려주지 않는다(`evidenceSnippets: []`).
5. **직무 변경 및 재방문 복원**
   - 사용자가 직무 선택 목록에서 `FRONTEND`를 고르면 `localStorage.setItem('roleatlas:selectedRoleCode', 'FRONTEND')`와 URL(`/roles/FRONTEND`)을 함께 갱신한다. 재방문 시 `FRONTEND`가 자동 복원되고, 저장소를 비우면 `defaultRoleCode`로 돌아간다.

### REST API 계약 (`/api/v1`, 공개 읽기 전용)

모든 응답은 JSON(UTF-8)이며, 사용자 개인정보·내부 스택 트레이스·비밀값을 노출하지 않는다.

| 엔드포인트 | 질의 파라미터 | 핵심 응답 필드 | 비고 |
| --- | --- | --- | --- |
| `GET /api/v1/roles` | 없음 | `defaultRoleCode`, `sourceScopeLabel`, `windowMonths`(6), `lastCollectedAt`, `roles[]` (`roleCode`, `roleName`, `totalPostings`) | `OTHER`(기타/미분류) 포함 여부와 표시 순서는 목록에서 명확히 구분 |
| `GET /api/v1/roles/{roleCode}/demand` | `requirementType` (`ALL` \| `REQUIRED` \| `PREFERRED`, 기본 `ALL`) | `roleCode`, `roleName`, `requirementType`, `totalPostings`, `originalTitles[]`, `lastCollectedAt`, `sourceScopeLabel`, `sampleComposition` (`entryInternCount`, `juniorCount`, `experiencedCount`, `unspecifiedCount`, `entryJuniorSharePct`), `techStacks[]`, `competencies[]` | 각 항목: `skillId`, `canonicalName`, `postingCount`, `percentage`(`totalPostings = 0`이면 `null`), `requiredCount`, `preferredCount` |
| `GET /api/v1/roles/{roleCode}/items/{skillId}/evidence` | `requirementType` (`ALL` \| `REQUIRED` \| `PREFERRED`), `page`(기본 0), `size`(기본 20, 최대 50) | `roleCode`, `skillId`, `canonicalName`, `requirementType`, `totalCount`, `page`, `size`, `items[]` | 각 행: `postingId`, `companyName`, `originalTitle`, `requirementTypes[]`, `originalSpellings[]`, `sourceLinks[]` (`atsType`, `url`, `active`), `status`(`OPEN` \| `CLOSED` \| `UNAVAILABLE`), `evidenceSnippets[]`(허용 출처 한정) |
| `GET /api/v1/health` | 없음 | `status`(`UP` \| `DOWN`), `db`(`UP` \| `DOWN`), `lastBatchStatus`, `lastCollectedAt` | `UP`은 `200`, `DOWN`은 `503` 반환(민감정보 미노출) |

#### 집계-근거 1:1 정합성 규칙

- `ALL` 보기의 근거 조회는 `job_requirements`에서 해당 `(role_code, skill_id)`를 가진 고유 `posting_id`를 기준으로 페이징한다. 한 공고에 같은 항목이 `REQUIRED`와 `PREFERRED`로 모두 존재하면 근거 목록에는 1건으로 표시하고 `requirementTypes: ["REQUIRED", "PREFERRED"]` 및 두 구분의 `originalSpellings`를 함께 반환한다([집계 명세 사례 2](../specs/demand-aggregation.md#확인-기준)).
- `REQUIRED` 또는 `PREFERRED` 보기의 근거 조회는 정확히 해당 `requirement_type` 행을 가진 고유 `posting_id`만 반환하며 `UNSPECIFIED` 공고는 제외한다.
- 대시보드 집계 스냅샷과 근거 쿼리는 동일한 **최근 6개월 기준 경계(`role_summary_snapshots.computed_at`을 `windowEnd`로, `computed_at - 6개월(KST)`를 `windowStart`로 고정하고 `TIMESTAMPTZ` · `OffsetDateTime` 바인딩으로 `aggregation_base_at >= windowStart` 및 `<= windowEnd`, `extraction_status = 'EXTRACTED'` 적용)** 를 사용해 수치와 근거 건수가 어긋나지 않게 한다.

### 프런트엔드 상태 소유자 및 화면 원칙

| 상태 | 소유 위치 | 동작 규칙 |
| --- | --- | --- |
| 직무 목록 · 수요 순위 · 근거 목록 | 서버 응답 캐시 (`frontend` 데이터 계층) | 일 배치 특성상 짧은 재조회 억제(예: `staleTime` 5분), 탭 전환 시 캐시 재사용 |
| 마지막 선택 직무 | `localStorage` (`roleatlas:selectedRoleCode`) | 직무 변경 시 저장, 재방문 시 복원. 목록에 없는 값이면 대표 직무로 폴백 |
| 현재 보기 상태 (직무·탭·선택 항목) | URL 경로·쿼리 (`/roles/:roleCode?type=ALL&item=:skillId`) | 새로고침·뒤로가기·링크 공유 시 같은 화면 상태 복원 |
| 접근성 · 상태 표기 | UI 컴포넌트 | 색상 단독 의존 금지 — `필수`/`우대`/`마감됨`/`원문 확인 불가`를 텍스트 배지로 병기, 키보드 탐색·초점 표시·모바일(390px) 반응형 보장([디자인 가이드](../DESIGN.md)) |

### Docker Compose 및 Nginx 실행 경계

단일 호스트(벤더 중립)에서 3개 컨테이너로 구성하며 프런트 전용 Node 서버를 띄우지 않는다([ADR 0002](../decisions/0002-free-tier-tech-stack.md), [ADR 0003](../decisions/0003-language-and-framework.md)).

| 컨테이너 | 역할 | 네트워크 · 자원 경계 |
| --- | --- | --- |
| `nginx` | Vite 8 정적 빌드(`dist/`) 서빙, SPA 폴백(`try_files $uri /index.html`), `/api/*` → `backend:8080` 리버스 프록시 | 외부 HTTP/HTTPS 진입점(80/443). 정적 해시 자산 장기 캐시, `index.html` 무캐시 |
| `backend` | Java 21 LTS + Spring Boot 4.2 단일 JAR(조회 API + `@Scheduled` 배치 + `RestClient` + `Spring AI 2.1`) | 내부 네트워크 8080만 노출. `SPRING_THREADS_VIRTUAL_ENABLED=true`, 호스트 RAM에 맞춰 JVM `-Xmx` 설정 |
| `postgres` | PostgreSQL + 영속 볼륨(Flyway가 `backend` 기동 시 스키마 검증·적용) | 내부 네트워크 전용(외부 포트 미노출). 주기적 `pg_dump` 백업 |

*로컬 Ollama(Qwen)는 기본 Docker Compose 상주 서비스로 강제하지 않고, 필요 시 운영자가 별도 호스트·프로필로 연결해 `ROLEATLAS_LLM_PROVIDER=ollama`로 수동 전환한다.*

## 예외와 복구

| 실패 · 예외 상황 | 사용자가 보게 될 상태 | 복구 방법 |
| --- | --- | --- |
| 대상 공고가 0건인 직무 (`totalPostings = 0`) | 비율(`%`)을 계산·표시하지 않고 빈 상태 안내 문구와 다른 직무 이동 목록 노출([대시보드 사례 6](../specs/role-dashboard-evidence.md#확인-기준)) | 수집 배치로 해당 직무 공고가 1건 이상 누적되면 자동 표시 |
| 특정 보기(`REQUIRED` 등)만 0건 (`totalPostings > 0`) | 전체 분석 공고 수는 유지하고 해당 탭에 `요구 공고 0건` 안내 표시(표본 없음과 0건 구분) | `전체` 탭으로 전환해 확인 |
| `localStorage` 손상·비활성(시크릿 모드) 또는 삭제된 직무 코드 | 오류 없이 서버 `defaultRoleCode` 대표 직무로 정상 렌더링 | 사용자가 새 직무를 선택하면 다시 저장 시도(저장 실패 시 메모리 상태로만 동작) |
| 공고 마감(`CLOSED`) 또는 원문 삭제(`UNAVAILABLE`) | 근거 목록 건수는 그대로 유지되며 `마감됨` 또는 `원문 확인 불가` 상태 배지와 함께 기업명·원래 직무명·요구 구분·원문 표기 표시([대시보드 사례 5](../specs/role-dashboard-evidence.md#확인-기준)) | `UNAVAILABLE`은 깨진 외부 이동 혼선을 막도록 상태 안내 병기 |
| 잘못된 `roleCode` / `skillId` / `requirementType` 요청 또는 미지원 HTTP 메서드 | API는 `400 Bad Request`, `404 Not Found` 또는 `405 Method Not Allowed`(`Allow` 헤더 포함, 표준 에러 JSON) 반환. SPA는 대표 직무 복귀 버튼과 안내 표시 | 유효한 직무 선택으로 즉시 복귀 |
| 백엔드 일시 장애 또는 네트워크 오류 | 대시보드·근거 영역에 오류 안내와 `다시 시도` 버튼 표시(이전 정상 로드 데이터가 있으면 유지) | 재시도 클릭 또는 백엔드 헬스 복구 후 자동 회복 |
| 배치 중 `429` 중단으로 일부 공고 미추출 | 대시보드는 마지막 정상 집계 스냅샷과 `lastCollectedAt`을 그대로 안정 서빙(읽기 경로 무영향) | 다음 배치 재개 완료 시 최신 집계로 교체 |

## 기술 선택과 미결 사항

- **확정된 선행 결정**: 무로그인 공개 웹·표본 구성 투명 표기·원문 문장 미저장([ADR 0001](../decisions/0001-job-posting-sources.md)), Docker PostgreSQL·월 0원 운영([ADR 0002](../decisions/0002-free-tier-tech-stack.md)), Java 21·Spring Boot·React/TypeScript/Vite SPA 정적 서빙([ADR 0003](../decisions/0003-language-and-framework.md)).
- **확정·구현된 기본값 (Phase 3·4 반영)**:
  1. **대표 직무 선정 기준 (`defaultRoleCode`)**: 비-`OTHER` 직무 중 집계 공고가 가장 많은 직무(모두 0건이고 `OTHER > 0`이면 `OTHER`, 전체 0건이면 `BACKEND`).
  2. **순위 동률 정렬 및 페이지 크기**: `postingCount DESC, requiredCount DESC, canonicalName ASC`(+ `skillId` 안정 정렬) 및 근거 목록 페이지당 20건(최대 50건).
  3. **프런트엔드 도입 라이브러리 및 테마**: `@tanstack/react-query` v5, `react-router` v7, `vitest` + `@testing-library/react` + `@testing-library/jest-dom` + `@testing-library/user-event` + `jsdom` 사용자 승인 완료. 화면은 Remix SaaS 프로토타입의 **8개 고대비 테마(WCAG 2.2 AA)** 를 유지하되 API 없는 프로토타입 요소(경력 필터, 비교 차트, 개인 체크리스트, CSV)는 제거했다([디자인 가이드](../DESIGN.md), `frontend/AGENTS.md`).
  4. **프런트엔드 CI 검사**: `.github/workflows/harness.yml`의 `Frontend verification` 잡에서 `npm run typecheck && npm test && npm run build`를 실행한다.
- **남은 미결 사항**:
  1. **인용 허용 출처 추가 시 근거 문구 길이 제한**: 추후 `INT-009`에서 알리오 등 허용 출처가 들어올 때 최대 길이(예: 200자)를 확정한다.

## 검증

구현 단계에서 API 통합 테스트(Spring MockMvc + Testcontainers PostgreSQL)와 프런트엔드 단위·E2E 검증으로 아래 명세 사례를 확인한다.

| 검증 대상 (명세 사례) | 재현 시나리오 | 관찰할 결과 |
| --- | --- | --- |
| 첫 방문 무로그인 ([대시보드 사례 1](../specs/role-dashboard-evidence.md#확인-기준)) | `localStorage`가 비어 있는 브라우저로 `/` 접속 | 로그인 화면 없이 대표 직무 순위·표본 구성과 다른 직무 선택 목록 즉시 표시 |
| 재방문 직무 복원 ([대시보드 사례 2](../specs/role-dashboard-evidence.md#확인-기준)) | 직무 변경 후 새로고침 / 저장소 삭제 후 재접속 / 존재하지 않는 코드 저장 | 변경 직무 복원, 삭제·무효 코드 시 대표 직무로 안전 폴백 |
| 전체·필수·우대 전환 ([대시보드 사례 3](../specs/role-dashboard-evidence.md#확인-기준)) | `ALL` → `REQUIRED` → `PREFERRED` 전환 | 동일 분모(`totalPostings`) 기준으로 공고 수·비율·순위가 즉시 바뀌고 표본 구성·갱신 시점이 유지됨 |
| 근거 1:1 일치 ([대시보드 사례 4](../specs/role-dashboard-evidence.md#확인-기준)) | `Java` 필수(12건) 항목 클릭 | `totalCount = 12`, 중복 통합 공고 1회씩 12건 노출, 기업명·원래 직무명·`필수`·원문 표기·원문 링크 표시, 미확인 출처는 원문 문장 미노출 |
| 마감·원문 삭제 유지 ([대시보드 사례 5](../specs/role-dashboard-evidence.md#확인-기준)) | 근거 3건 중 1건이 `UNAVAILABLE`, 1건이 `CLOSED` | 3건 모두 목록 유지, 각 상태 배지(`원문 확인 불가` / `마감됨`)와 구조화 근거 유지 |
| 빈 직무 처리 ([대시보드 사례 6](../specs/role-dashboard-evidence.md#확인-기준)) | `totalPostings = 0` 직무 선택 | 비율 미표시(`percentage: null`), 빈 상태 안내 표시 |
| 반응형·접근성 ([디자인 가이드](../DESIGN.md)) | 데스크톱(1280px)과 모바일(390px)에서 키보드 탭 이동·근거 패널 열기/닫기 | 가로 넘침 없음, 포커스 링 표시, 색상 없이도 텍스트 배지로 상태 구분 가능 |
