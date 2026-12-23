# MVP 공고 수집·정제·집계 파이프라인 설계

관련 명세: [공고 수집·정제 파이프라인](../specs/job-pipeline.md), [요구 기술·역량 수요 집계](../specs/demand-aggregation.md)  
관련 결정: [ADR 0001 공고 출처](../decisions/0001-job-posting-sources.md), [ADR 0002 기술 스택](../decisions/0002-free-tier-tech-stack.md), [ADR 0003 언어·프레임워크](../decisions/0003-language-and-framework.md)  
연계 설계: [MVP 조회 API·대시보드 설계](mvp-api-dashboard.md) · 보안 기준: [보안 가이드](../SECURITY.md)

이 문서는 **Java 21 LTS + Spring Boot 단일 백엔드** 안에서 해외 공개 ATS 3종(Greenhouse·Lever·Ashby)의 국내 IT 공고를 수집해 중복을 제거하고, `Spring AI` 멀티 LLM으로 구조화 추출·정규화·직무 분류를 거친 뒤 PostgreSQL에 최근 6개월 수요 집계를 갱신하는 쓰기 경로(Write Path)를 설계한다.

## 동작 흐름

### 대표 사례 종단 흐름 (입력 → 출력)

대표 사례: Greenhouse 화이트리스트에 등록된 국내 기업 A의 공고 *"서버 개발자"* 본문에 `"자격 요건: Java 17 및 Spring Boot 경험, Docker 운영 / 우대 사항: Docker 기반 CI/CD / 저희 팀은 Kubernetes를 운영합니다"`가 실려 있는 경우를 입력부터 집계 출력까지 따라간다.

1. **배치 기동 및 중복 실행 방지 (`BatchOrchestrator`, `@Scheduled` / CLI `batch-once`)**
   - 정해진 스케줄(매일 KST 03:00) 또는 운영자 수동 CLI 원샷 실행(`--spring.profiles.active=batch-once`, 외부 관리자 HTTP API 미노출) 시 `pg_try_advisory_lock`을 획득하고 `batch_runs`에 `RUNNING` 행을 생성한다. 이미 실행 중인 배치가 있으면 중복 실행을 건너뛴다.
2. **공개 ATS 3종 수집 (`AtsCollectorService`, Spring 내장 `RestClient`)**
   - 앱 기동 시 설정 파일(`ats-sources.yml`)의 초기 26개사 화이트리스트를 `ats_company_sources` 테이블에 멱등 동기화(`UPSERT`)한다.
   - `ats_company_sources`(enabled = `true`)를 순회하며 Greenhouse·Lever·Ashby 무인증 공개 JSON API를 호출한다.
   - **국내 텍스트 공고(IT 및 비개발 전체)** 를 수집하고(해외 공고·이미지 전용 공고·인재풀/상시 채용 관심 등록 공고 제외), **규칙 기반 1차 판별(LLM 호출 0회)** 로 초기 `job_domain`(`IT` / `NON_IT`)을 기록해 추출 우선순위 큐를 구성한다. 기존에 이미 저장된 인재풀 공고는 라이브 피드에 남아 있어도 출처를 비활성화하고 `markClosedAndExcluded`로 마감·집계 제외(요건 삭제)한다.
   - 이번 실행에서 성공적으로 조회된 보드의 기존 활성 공고 중 응답에 없는 항목은 `job_posting_sources.is_active = FALSE`로 갱신하고, 연결된 모든 소스가 비활성이면 `job_postings.status = 'CLOSED'`와 `closed_at`을 기록한다.
3. **중복 제거 및 변경 감지 (`DeduplicationService`)**
   - 먼저 기업명, 정규화한 직무명, 부서/차수(`department`), 모집 구간으로 **후보 매칭 키(`dedup_candidate_key`, 비유니크 인덱스)** 를 산출해 동일 후보군을 좁힌다.
   - 같은 후보군에 기존 공고가 있으면 **주요 업무 핑거프린트(`responsibilities_fingerprint`, 원문 미저장 토큰 해시 집합)** 의 **Jaccard 유사도 `>= 0.80`** 인 경우에만 기존 `job_postings.id` 1건에 통합하고 `job_posting_sources`에 새 출처 링크를 추가한다(원문 링크 모두 보존). 임계값 미만이거나 부서·차수가 다르면 별도 `job_postings` 행으로 보존한다.
   - 정제 텍스트의 SHA-256 `content_hash`가 처음 수집됐거나 이전 값과 달라졌으면 `extraction_status = 'PENDING'`으로 표시하고, 미확인 출처(`quote_storage_allowed = FALSE`)의 본문은 DB에 적재하지 않고 현재 배치 프로세스의 메모리 안에서만 다음 단계로 넘긴다.
4. **본문 정제 및 PII 마스킹 (`PiiMaskingService`)**
   - 메모리 안에서 HTML 태그(`Jsoup`)와 과도한 공백을 제거하고, 이메일·전화번호·개인 메신저 ID 등 개인정보를 정규식으로 마스킹한다([보안 가이드](../SECURITY.md)).
   - 공고 본문은 실행 명령이 아닌 분석 데이터로 취급한다.
5. **멀티 LLM 구조화 추출 및 근거 검증 (`LlmExtractionService`, `Spring AI 2.1`)**
   - `extraction_status = 'PENDING'` 공고를 **IT 공고 우선(`job_domain = 'IT'` 선행, 이후 `NON_IT`)** 순서로 처리해, 무료 LLM 일일 한도 도달 시에도 IT 표본 신선도가 최우선 보장되게 한다. 이번 실행에서 수집된 본문은 메모리에서 바로 사용하고, 이전 실행에서 `429` 등으로 남아 있던 `PENDING` 공고는 라이브 ATS JSON에서 다시 조회해 메모리 안에서 정제·마스킹한 뒤 추출한다.
   - 설정된 단일 활성 공급자(`roleatlas.llm.provider`: `google-genai` / `openai` / `anthropic` / `ollama`)의 `ChatClient`를 호출하고, `.entity(ExtractedJobDto.class, spec -> spec.useProviderStructuredOutput())`로 구조화 JSON을 받는다. 공고당 **단 1회 LLM 호출([ADR 0002](../decisions/0002-free-tier-tech-stack.md))** 안에 요구 기술·역량 추출, 대표 직무 분류, 그리고 1차 `job_domain`(`IT`/`NON_IT`) 보정을 함께 수행해 별도 선행 LLM 호출을 만들지 않는다.
   - 프롬프트는 시스템 지시와 공고 본문(`<job_posting_data>...</job_posting_data>`)을 분리해 본문 내 프롬프트 인젝션 지시를 무시하도록 강제한다.
   - 반환된 각 항목(`itemType`, `requirementType`, `originalSpelling`, `evidenceQuote`)에 대해 메모리 안의 정제 본문과 **원문 대조 검증(grounding check)** 을 수행한다. 공고 본문에 근거가 없거나 단순 팀·회사 기술 소개 문맥(`Kubernetes` 사례)이면 폐기한다.
   - **원문 문장 미저장 안전선([ADR 0001](../decisions/0001-job-posting-sources.md))**: 근거 검증이 끝나면 `quote_storage_allowed = FALSE`(MVP 공개 ATS 기본값)인 공고는 `evidence_snippet`을 `NULL`로 저장하고 메모리 본문을 즉시 폐기한다. 영구 테이블에는 구조화 결과·원문 표기·원문 링크·마감 상태만 남는다.
6. **기술 정규화 및 직무 분류 (`NormalizationService`)**
   - `skills`·`skill_aliases` 사전(Flyway `V1` + `V2__expand_skill_aliases.sql` 확장 및 기존 요건·스냅샷 백필)으로 대소문자·약칭·버전·동일 학습 축(`Java 17` → `Java`, `Spring Boot` → `Spring`, `React.js`/`ReactJS` → `React`, `React Query` → `TanStack Query`, `Protocol Buffers` → `Protobuf`, `WebSockets` → `WebSocket`, `React Testing Library` → `Testing Library`)을 대표 이름으로 매핑하고 원문 표기(`original_spelling`)를 보존한다.
   - 복합 슬래시 표기(`Beam/Spark`, `Java/Kotlin` 등)는 모든 조각이 사전에 존재할 때 개별 기술로 분리하고(`CI/CD`·`TCP/IP` 등 단일 개념은 보존), 동적 별칭 재사용 전에도 비역량 `COMPETENCY`(문장형·학위·경력·어학·쉼표 나열) 필터와 슬래시 분리를 적용한다.
   - 별도 학습 축(`React` vs `Next.js`, `AWS` vs `EC2`/`S3`/`RDS`)은 합치지 않는다.
   - `job_requirements`에 `(posting_id, skill_id, requirement_type)` 유니크 키로 저장한다. 대표 사례의 `Docker`처럼 필수·우대에 모두 등장하면 `REQUIRED` 1행과 `PREFERRED` 1행을 각각 저장한다. 동일 공고·스킬에 `REQUIRED` 또는 `PREFERRED`가 있으면 중복 `UNSPECIFIED`는 제거한다.
   - 대표 IT 직무 축(`role_category_code`: 예: `BACKEND`, 미매칭 시 `OTHER`)과 경력 구분(`seniority_level`)을 `job_postings`에 기록하고 `extraction_status = 'EXTRACTED'`로 전이한다.
7. **최근 6개월 누적 수요 집계 (`AggregationService`)**
   - 이번 배치에서 변경이 있었거나 재집계가 필요하면 PostgreSQL 집계 SQL을 트랜잭션으로 실행해 `role_summary_snapshots`와 `role_item_demand_snapshots`를 갱신한다.
   - 최근 6개월 기준 기간(`aggregation_base_at >= windowStart` 및 `<= windowEnd`, `TIMESTAMPTZ` · `OffsetDateTime` 바인딩, `aggregation_base_at = COALESCE(published_at, first_seen_at)`)에 속하는 `job_domain = 'IT'` 및 `extraction_status = 'EXTRACTED'` 공고(마감 공고 포함)만 직무별로 묶어 분모(`total_postings`), 경력 구성 건수·비중, 항목별 전체(`COUNT(DISTINCT posting_id)` — `UNSPECIFIED` 포함)·필수·우대 건수 및 비율을 산출한다. `NON_IT` 공고는 6개월 선축적만 유지하고 MVP 스냅샷에는 넣지 않는다.
   - `batch_runs`를 `COMPLETED`(또는 `PAUSED_RATE_LIMIT`)로 마무리하고 `last_collected_at`을 갱신한다.

### 상태 소유자 요약

| 상태 | 소유 모듈 · 저장소 | 전이 시점 |
| --- | --- | --- |
| 배치 실행 상태 (`RUNNING` / `COMPLETED` / `PAUSED_RATE_LIMIT` / `FAILED`) | `BatchOrchestrator` · `batch_runs` | 배치 시작, `429` 일일 한도 중단, 정상·오류 종료 |
| 공고 모집 상태 (`OPEN` / `CLOSED` / `UNAVAILABLE`) | `AtsCollectorService` · `job_postings` | ATS 라이브 피드 재조회 및 원문 접근 실패 확인 시 |
| 추출 체크포인트 (`PENDING` / `EXTRACTED` / `FAILED_SCHEMA` / `FAILED_FATAL`) | `DeduplicationService` · `LlmExtractionService` · `job_postings` | 신규·본문 변경 시 `PENDING`, 검증·저장 완료 시 `EXTRACTED` (미확인 출처 본문은 DB 미저장·메모리 즉시 폐기) |
| 사전 집계 스냅샷 | `AggregationService` · `role_*_snapshots` | 배치 종료 시점(부분 추출 완료 후에도 최신 `EXTRACTED` 기준으로 갱신 가능) |

### PostgreSQL 스키마 설계 (Flyway `V1__init_schema.sql` · `V2__expand_skill_aliases.sql`)

Spring Data JPA는 `ddl-auto: validate`로 검증만 수행하고, 스키마 변경은 Flyway 마이그레이션이 단일 원본으로 소유한다.

| 테이블 | 핵심 컬럼 | 주요 제약 · 역할 |
| --- | --- | --- |
| `ats_company_sources` | `id`, `ats_type`, `board_token`, `company_name`, `company_type`, `quote_storage_allowed`, `enabled`, `last_fetched_at` | `UNIQUE(ats_type, board_token)`. `quote_storage_allowed` 기본 `FALSE`. 추후 `INT-009` 민간/공공 구분 대비 |
| `batch_runs` | `id`, `trigger_type`, `status`, `llm_provider`, `llm_model`, `fetched_count`, `extracted_count`, `paused_reason`, `started_at`, `finished_at` | 실행 이력, 마지막 수집 완료 시점 조회, 429 중단 사유 기록 |
| `job_postings` | `id`, `dedup_candidate_key`, `responsibilities_fingerprint`, `job_domain`, `company_name`, `original_title`, `department`, `role_category_code`, `seniority_level`, `company_type`, `location`, `status`, `content_hash`, `extraction_status`, `extraction_attempts`, `first_seen_at`, `last_seen_at`, `published_at`, `closed_at`, `aggregation_base_at` | `PK(id)`, `INDEX(dedup_candidate_key)`, `INDEX(job_domain, extraction_status)`. 후보군 내 주요 업무 핑거프린트 Jaccard(`>= 0.80`) 비교로 동일 공고만 통합. `job_domain`(`IT`/`NON_IT`), 경력 구분(`ENTRY_INTERN` / `JUNIOR` / `EXPERIENCED` / `UNSPECIFIED`), 기업 유형 메타 보존 |
| `job_posting_sources` | `id`, `posting_id`(FK), `ats_type`, `board_token`, `external_job_id`, `source_url`, `is_active`, `last_seen_at` | `UNIQUE(ats_type, board_token, external_job_id)`. 중복 통합 공고의 출처별 원문 링크 모두 보존 |
| `skills` | `id`, `canonical_name`, `item_type` (`TECH_STACK` / `COMPETENCY`) | `UNIQUE(canonical_name, item_type)`. 기술 스택과 직무 역량 분리 |
| `skill_aliases` | `alias_normalized`(PK), `skill_id`(FK) | 대소문자·공백 정규화 키 → 대표 `skills.id` 매핑 |
| `job_requirements` | `id`, `posting_id`(FK), `skill_id`(FK), `item_type`, `requirement_type` (`REQUIRED` / `PREFERRED` / `UNSPECIFIED`), `original_spelling`, `evidence_snippet` | `UNIQUE(posting_id, skill_id, requirement_type)`. `quote_storage_allowed = FALSE` 출처는 `evidence_snippet IS NULL` 강제 |
| `role_summary_snapshots` | `role_code`(PK), `role_name`, `total_postings`, `entry_intern_count`, `junior_count`, `experienced_count`, `unspecified_count`, `original_titles_json`(JSONB), `last_collected_at`, `computed_at` | 대시보드 직무 헤더·표본 구성·원래 직무명 목록의 단일 읽기 원본 |
| `role_item_demand_snapshots` | `role_code`, `skill_id`, `item_type`, `total_count`, `total_pct`, `required_count`, `required_pct`, `preferred_count`, `preferred_pct`, `computed_at` | `PK(role_code, skill_id)`. 모든 보기의 분모는 동일 `role_summary_snapshots.total_postings`(`0`이면 비율 `NULL`) |

### `Spring AI` 멀티 LLM 및 `429` 중단·재개 제어

1. **단일 활성 공급자 구성**: `spring.ai.chat.client.enabled=false`로 자동 단일 클라이언트 충돌을 끄고, `roleatlas.llm.provider` (`google-genai` / `openai` / `anthropic` / `ollama`) 설정값으로 활성 `ChatModel` 1개만 선택해 `ChatClient`를 구성한다.
2. **Spring AI 및 하위 SDK 기본 재시도 차단**: `spring.ai.retry.max-attempts=1`, `spring.ai.retry.on-client-errors=false`, `spring.ai.retry.exclude-on-http-codes: [429]`, `spring.ai.openai.max-retries=0`, `spring.ai.openai.chat.max-retries=0`, `spring.ai.anthropic.max-retries=0`으로 설정하고, `GoogleGenAi`는 `Client` 빈을 `HttpRetryOptions.builder().attempts(1).build()`로 오버라이드해 하위 SDK의 `429` 암묵적 재시도까지 차단한다(기본 Gemini 모델: `gemini-3.5-flash-lite`). 오케스트레이터가 재시도와 실제 요청 횟수를 단일 소유한다.
3. **자체 `429` · 일시적 `5xx`/`503` 분기 정책 (월 0원 엄수 · 자동 전환 금지)**:
   - **요청 페이싱**: 무료 외부 API 호출 사이에 기본 간격(예: 4.5초, 약 13 RPM)을 둔다.
   - **일시적 분당 제한(`RPM 429`)**: `Retry-After` 헤더(없으면 5초 → 15초 지수 백오프)로 최대 2회까지만 재시도한다.
   - **일시적 서버 오류(`5xx`/`503`)**: SDK `attempts=1`을 유지한 상태에서 오케스트레이터가 `500`/`502`/`503`/`504`(및 Google GenAI `UNAVAILABLE`/`INTERNAL`/`DEADLINE_EXCEEDED`, Anthropic `529`, Spring AI `TransientAiException`)에 대해 최대 2회(`rpmMaxRetries`, 5초 → 15초) 백오프 재시도한다. `400`/`401`/`403`/`404` 등 클라이언트 오류와 `429 RPD`는 재시도하지 않으며, 재시도 소진 시 `PAUSED_RATE_LIMIT`가 아닌 일반 공급자 오류(`LlmProviderException`)로 기록하고 해당 공고는 `PENDING`을 유지한다.
   - **일일 무료 한도 소진(`RPD 429` / `RESOURCE_EXHAUSTED` 또는 백오프 후 연속 `429`)**: 자동 유료 과금 폴백과 **자동 Ollama 전환을 모두 수행하지 않는다.** 즉시 현재 배치의 추출 루프를 중단하고 `batch_runs.status = 'PAUSED_RATE_LIMIT'`로 기록한다. 이미 추출한 공고는 DB에 확정된 상태로 유지되고, 남은 공고는 `PENDING` 체크포인트에 남는다.
   - **재개 방식**: 기본은 다음 날 스케줄 실행 시 `PENDING` 공고부터 이어서 처리한다. 운영자가 즉시 이어서 처리하고 싶을 때만 수동으로 설정을 `ROLEATLAS_LLM_PROVIDER=ollama`(로컬 Qwen) 또는 보유 API 키로 전환해 수동 재실행한다.

## 예외와 복구

| 실패 · 예외 상황 | 시스템 동작과 저장 상태 | 복구 방법 |
| --- | --- | --- |
| 특정 기업 ATS 보드 404 · 5xx · 타임아웃 | 해당 보드만 오류 로그 기록 후 나머지 기업 계속 수집. 조회 실패한 보드의 기존 공고는 이번 실행에서 `CLOSED`로 오판하지 않고 기존 상태 유지 | 다음 배치에서 자동 재시도. 연속 N회 404 시 운영 로그 경고 후 화이트리스트 점검 |
| 무료 LLM `429` 일일 한도 도달 | 현재까지 `EXTRACTED` 공고만 집계 반영 가능, 미처리 공고는 `PENDING` 유지, `batch_runs`를 `PAUSED_RATE_LIMIT`로 종료 | 다음 날 스케줄에서 `PENDING` 자동 이어받기, 또는 운영자가 필요 시 수동으로 로컬 Ollama 연결 후 재실행 |
| 무료 LLM 일시적 `5xx`/`503` 서버 오류 | SDK 자동 재시도 없이 오케스트레이터가 최대 2회(5초 → 15초) 백오프 재시도해 일시 스파이크에서 자동 복구. 재시도 소진 시 `PAUSED_RATE_LIMIT`가 아닌 일반 공급자 오류로 기록하고 해당 공고는 `PENDING` 유지 | 다음 배치 실행에서 `PENDING` 공고 자동 재시도 |
| LLM JSON 스키마 위반 · 근거 없는 환각 | 원문 대조 실패 항목은 폐기. JSON 전체 파싱 실패 시 1회 재시도 후 `extraction_status = 'FAILED_SCHEMA'`, `extraction_attempts` 증가, 다음 공고 계속 처리 | 프롬프트·스키마 보정 후 `FAILED_SCHEMA` 대상만 재추출 |
| 동일 공고 수정 재게시 | `content_hash` 변경 감지 → `extraction_status = 'PENDING'` 전환, 추출 성공 시 기존 `job_requirements` 교체 후 집계 재계산 | 새 공고로 중복 카운트되지 않고 최신 요건으로 반영 |
| 공고 마감 또는 원문 삭제 | 라이브 피드 누락 시 `CLOSED`, 원문 링크 영구 삭제 확인 시 `UNAVAILABLE`. 기업명·원래 직무명·요구 구분·원문 표기는 유지 | 최근 6개월 집계와 근거 목록에서 마감·삭제 배지와 함께 정상 유지 |
| 배치 실행 중 서버 재시작 | PostgreSQL Advisory Lock 자동 해제. 이미 커밋된 공고는 `EXTRACTED`, 미완료 공고는 `PENDING` 유지 | 재기동 후 다음 실행에서 멱등하게 미완료 공고부터 재개 |
| `PENDING` 공고가 익일 재조회 전에 마감됨 | 다음 배치 재조회 시 라이브 피드에 없으면 원문을 다시 얻을 수 없어 `status = 'CLOSED'`, `extraction_status = 'FAILED_FATAL'`(추출 불가)로 마감 기록 | 미확인 출처 원문 미저장 원칙을 유지한 채 다음 수집 대상 계속 처리(약관 허용 확인 및 사용자 승인 시에만 단기 버퍼 도입 검토) |

## 기술 선택과 미결 사항

- **확정된 선행 결정**: 공고 출처·원문 미저장 안전선([ADR 0001](../decisions/0001-job-posting-sources.md)), Docker PostgreSQL·멀티 LLM·월 0원 엄수([ADR 0002](../decisions/0002-free-tier-tech-stack.md)), Java 21·Spring Boot·`@Scheduled`·`RestClient`·`Spring AI`·Flyway([ADR 0003](../decisions/0003-language-and-framework.md)).
- **확정된 설계 기준 (2026-12-16 인터뷰 확정)**:
  1. **미추출 공고 재개 방식 (기본선: DB 본문 미저장·익일 재조회)**: [ADR 0001](../decisions/0001-job-posting-sources.md)의 원문 문장 미저장 안전선에 따라 기본 설계는 `PENDING` 공고의 본문을 DB에 저장하지 않고 익일/수동 재실행 시 라이브 ATS API에서 다시 조회해 메모리에서 추출한다.
  2. **수집·추출 범위와 우선순위**: 공개 ATS 3종에서 국내 전체(IT+비개발) 텍스트 공고를 수집·추출해 6개월 선축적하되, `job_domain`(`IT`/`NON_IT`)으로 구분해 무료 한도 내 **IT 우선 추출** 및 **MVP 집계·대시보드 노출 IT 제한**을 적용한다.
  3. **대표 IT 직무 축 (10종) · 집계 기준일 · 스케줄 · 수동 실행**: `BACKEND`, `FRONTEND`, `FULLSTACK`, `MOBILE`, `DATA_AI_ML`, `DEVOPS_INFRA`, `SECURITY`, `QA_TEST`, `EMBEDDED_GAME`, `OTHER` / `COALESCE(published_at, first_seen_at)` / 매일 KST 03:00 / 수동 실행은 Spring Profile `batch-once` CLI 원샷(외부 관리자 HTTP API 미노출).
  4. **화이트리스트·중복 임계값·패키지 구조**: `ats-sources.yml` 기동 시 DB 멱등 동기화 / 동일 후보군 내 주요 업무 토큰 **Jaccard 유사도 `>= 0.80`** / 도메인 중심 + 내부 필요 계층 하위 폴더(`posting`, `collector`, `dedup`, `extraction`, `aggregation`, `api`, `common`).
  5. **백엔드 의존성 승인 완료**: Spring Boot `4.2.0`, Spring AI `2.1.0`, Flyway, PostgreSQL JDBC, `Jsoup`, Testcontainers 도입 승인 완료.
  6. **실측 LLM 추출 평가 완료 (`gemini-3.5-flash-lite`, 2026-12-23)**: 6개사·3종 ATS 32건(`IT` 26 · `NON_IT` 6) 대상으로 실측 실행해 `32/32 EXTRACTED`, `503` 일시 스파이크 11회 자동 복구, 평균 약 4.6초/건(페이싱·백오프 제외), `schemaFailed=0`, `429=0`, `evidence_snippet IS NOT NULL` 0건을 확인했다.
  7. **실측 기반 추출 품질·별칭 1차 보완 완료 (`#45`, `cff55b2`, 2026-12-24)**: `V2__expand_skill_aliases.sql`(별칭 확장 및 기존 V1 요건·복합 슬래시·스냅샷 분모/분자 백필), `NormalizationService` 슬래시 분리·비역량 필터·중복 `UNSPECIFIED` 제거·동적 별칭 가드, `ExtractionPromptBuilder` 지침 보강, 인재풀 공고 필터 및 기존 저장 인재풀 공고 마감·집계 제외를 반영했다.
- **남은 미결 사항**: 공개 ATS 3종 제3자 재사용 약관 최종 확인(외부 공개 전 필수 게이트), 직무 역량 세부 분류 체계.

## 검증

구현 단계에서 아래 명세 사례를 단위·통합 테스트(Testcontainers PostgreSQL + WireMock/Mock `ChatModel`)로 재현·검증한다.

| 검증 대상 (명세 사례) | 재현 입력 | 관찰할 결과 |
| --- | --- | --- |
| 수집·필터 ([파이프라인 사례 1](../specs/job-pipeline.md#확인-기준)) | 공개 ATS 국내 IT 공고 1건 + 해외 공고 1건 + 본문 없는 이미지 공고 1건 | 국내 IT 공고만 저장(경력 구분·출처 유형·마감 상태·`last_collected_at` 포함), 해외·이미지 공고 0건 |
| 중복 제거 ([파이프라인 사례 2](../specs/job-pipeline.md#확인-기준)) | 동일 기업·직무·업무·기간 공고 2개 출처 + 같은 기업·직무·기간이나 주요 업무가 다른 공고 1건 + 타 부서 공고 1건 | 동일 공고는 `job_postings` 1건·`job_posting_sources` 2건, 주요 업무 상이·타 부서 공고는 각각 별도 행으로 보존(총 3건) |
| 추출·원문 미저장 ([파이프라인 사례 3](../specs/job-pipeline.md#확인-기준)) | `quote_storage_allowed = FALSE` 공고에 `Java 17`, `Spring Boot` 명시, `Kubernetes` 미포함 | `Java`/`Spring` 추출·원문 표기 보존, `Kubernetes` 미생성, `evidence_snippet IS NULL`, DB에 원문 본문 미저장 |
| 정규화 ([파이프라인 사례 4](../specs/job-pipeline.md#확인-기준)) | 한 공고에 `React.js`, `ReactJS`, `Next.js`, `AWS`, `EC2` 동시 등장 | `React` 1회 통합(원문 표기 보존), `Next.js` 별도, `AWS`·`EC2` 별도 유지 |
| 직무 분류 ([파이프라인 사례 5](../specs/job-pipeline.md#확인-기준)) | 직무명 *"서버 개발자"* (API·DB 업무) + IT 외/모호 공고 1건 | 각각 `BACKEND`(원래 직무명 유지), `OTHER` 매핑 |
| 필수·우대·미구분 집계 ([집계 사례 1~3](../specs/demand-aggregation.md#확인-기준)) | 대상 40건 중 `Java` 필수 12·우대 4·미구분 2, `Docker` 필수+우대 동시 1건, 팀 소개 `Kubernetes` 1건 | `Java` 전체 18건(45%)·필수 12건(30%)·우대 4건(10%), `Docker` 필수 1·우대 1·전체 1, `Kubernetes` 0건 |
| 0건·6개월 경계 ([집계 사례 4~5](../specs/demand-aggregation.md#확인-기준)) | 대상 0건 직무 + 6개월 초과 마감 공고 + 6개월 이내 마감 공고 | 0건 직무 비율 `NULL`, 6개월 초과 공고 제외, 6개월 이내 마감 공고 포함 |
| `429` 중단·재개 및 수동 전환 | 5건 중 3번째 호출에서 RPD `429` 발생 모킹 | 1~2건 `EXTRACTED`, 3~5건 `PENDING`, `batch_runs = PAUSED_RATE_LIMIT`, Ollama 자동 호출 0회, 다음 실행에서 3~5건 이어서 완료 |
