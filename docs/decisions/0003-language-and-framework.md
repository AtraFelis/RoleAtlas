# 0003. 백엔드·배치·프런트엔드 언어 및 프레임워크 선정

- **상태**: 채택 (2026-12-16 KST · **Java 21 LTS + Spring Boot 단일 백엔드(`@Scheduled`·DB 체크포인트 배치 + Spring AI 멀티 LLM + `RestClient` ATS 수집) + React·TypeScript·Vite SPA** 채택)
- **제안일**: 2026-12-16 KST · **결정일**: 2026-12-16 KST (공식 문서 확인: 2026-12-16 KST)
- **사용자 결정**: 2026-12-16 KST 확정. 상세 결정 내용과 근거는 [사용자 결정 (2026-12-16 KST 확정)](#사용자-결정-2026-12-16-kst-확정)에 기록한다.
- **관련 기획**: [제품 방향](../../intent.md), [INT-001 수집·갱신](../intents/accepted/001-job-collection.md), [INT-002 AI 추출](../intents/accepted/002-job-extraction.md), [INT-004 집계](../intents/accepted/004-demand-analysis.md), [INT-005 대시보드](../intents/accepted/005-dashboard.md), [INT-010 통계 근거 조회](../intents/accepted/010-demand-evidence.md)
- **선행 결정**: [0001 공고 출처](0001-job-posting-sources.md), [0002 기술 스택](0002-free-tier-tech-stack.md)
- **관련 설계**: [MVP 수집·정제·집계 파이프라인 설계](../design-docs/mvp-data-pipeline.md), [MVP 조회 API·대시보드 설계](../design-docs/mvp-api-dashboard.md)

표기 규칙: 이 문서의 버전·지원 정보는 2026-12-16 KST 기준 공식 문서 확인 결과이며, 실제 프로젝트 초기화와 코드 작성 전에는 [작업 지침](../../AGENTS.md)에 따라 Context7으로 최신 GA 버전과 API 시그니처를 다시 검증한다. 이 문서에서는 신규 라이브러리를 저장소에 도입하지 않는다.

## 배경과 제약

[ADR 0001](0001-job-posting-sources.md)에서 해외 공개 ATS 3종(Greenhouse·Lever·Ashby)의 무인증 JSON API에서 경력 구분 없는 국내 IT 전체 공고를 수집·6개월 누적하기로 확정했고, [ADR 0002](0002-free-tier-tech-stack.md)에서 **Docker Compose 기반 PostgreSQL 직접 호스팅 + 백엔드 API + 주기적 배치 + 교체형 멀티 LLM 어댑터(Gemini 무료 티어·OpenAI·Anthropic·로컬 Ollama/Qwen, 월 0원 엄수)** 를 채택했다.

이 아키텍처 위에서 실제 설계와 구현을 시작하려면 백엔드(조회 API·주기적 배치·멀티 LLM 연동)와 프런트엔드(무로그인 대시보드)의 언어·프레임워크 경계를 먼저 고정해야 한다. 선정의 핵심 제약과 우선순위는 다음과 같다.

1. **취업 포트폴리오 어필(비중 우선) + 1인 유지보수 효율 동시 충족**: 사용자의 목표 직군인 **Java/Spring 백엔드** 역량을 설득력 있게 보여 주되, 1인이 개발·운영하기 버거운 과설계(불필요한 서버·언어·무거운 배치 프레임워크)는 피한다.
2. **워크로드 현실성**: 초기 수집 약 215건(26개사 실측 기준), 일일 신규·수정 공고 약 20~100건 수준이며, 핵심 난이도는 대용량 정산이 아니라 **무료 LLM 한도(`HTTP 429`) 감지·중단·익일 재개 및 공급자 교체**다.
3. **단일 호스트 Docker 운영 제약**: 호스팅 벤더는 배포 전 미결(Oracle Cloud Always Free ARM 12 GB / 홈서버 / 1~4 GB VPS 등)이므로 프런트엔드용 추가 상주 서버나 메모리 낭비를 최소화한다.

이 문서는 언어·프레임워크 경계만 다룬다. 호스팅 서버 벤더 선정, 세부 PostgreSQL 스키마·집계 쿼리 도구, 프런트엔드 차트·스타일 라이브러리, 인증 라이브러리(추후 `INT-014`)는 후속 설계 또는 별도 ADR 범위다.

## 대안 비교

모든 축을 같은 기준(① Java/Spring 백엔드 포트폴리오 적합성, ② 1인 개발·유지보수 효율, ③ Docker 단일 호스트 메모리·운영 부담, ④ ADR `0002` 월 0원·멀티 LLM 제약 적합성, ⑤ 되돌리기 어려운 정도)으로 비교한다.

### 축 1. 백엔드·배치 언어 및 런타임 구성

| 후보 | 포트폴리오 적합성 | 1인 유지보수 · 운영 부담 | ADR `0001`·`0002` 적합성 | 되돌리기 어려운 정도 |
| --- | --- | --- | --- | --- |
| **1A. Java 21 LTS + Spring Boot 단일 백엔드 (API + 배치 통합)** | **최상**: API·수집·정제·LLM 추출·집계 파이프라인을 주력 Java/Spring으로 일관되게 설계 | **좋음**: 언어·빌드·DB 엔티티/마이그레이션 단일화, 컨테이너 수 최소화 | 공개 ATS 3종과 LLM 4종 모두 HTTP/JSON API라 Java/Spring으로 충분. Virtual Threads로 외부 API 대기 처리 유리 | 낮음 (향후 트래픽·배치 분리 시 같은 코드베이스에서 워커 프로세스만 분리 가능) |
| 1B. Java/Spring API + Python 배치/LLM 워커 분리 | 보통: 백엔드 주력 경험이 분산될 수 있음 | 낮음: 언어·의존성·DB 스키마 동기화·컨테이너가 2원화되어 1인 부담 증가 | LLM·텍스트 처리는 편리하나 현재 파이프라인에 Python 전용 ML·브라우저 크롤링 요구 없음 | 보통 (워커 재작성 필요) |
| 1C. TypeScript 풀스택 (Node.js/NestJS + React) | 목표 직군(Java/Spring)과 불일치 | 최상: 프런트·백엔드 언어 통일 | JSON 처리·LLM SDK 생태계 우수 | 높음 (백엔드 전면 재작성) |

### 축 2. 주기적 배치 실행 방식 (Java/Spring 내부)

| 후보 | 포트폴리오 설명력 | 1인 유지보수 · 복잡도 | RoleAtlas 규모(일 20~100건 · 429 중단/재개) 적합성 |
| --- | --- | --- | --- |
| **2A. Spring `@Scheduled` + PostgreSQL 상태·체크포인트 테이블** | **좋음**: "규모와 외부 API 레이트리밋 특성에 맞춰 과설계를 피하고 멱등 상태 테이블로 설계했다"는 실무적 근거 확보 | **가벼움**: 일반 Spring 서비스 코드로 직관적 구현, 프레임워크 메타 테이블 없음 | **최적**: `PENDING / EXTRACTED / RATE_LIMITED / FAILED` 단위 중단·익일 재개가 자연스러움 |
| 2B. `Spring Batch` 도입 | 키워드 어필은 가능하나 일 100건 규모에 과설계 지적 위험 | 무거움: `Job/Step/Reader/Processor/Writer` 규격과 전용 메타 테이블 6개+ 관리 필요 | 대용량 청크 정산용으로 현재 워크로드 대비 오버스펙 |

### 축 3. 멀티 LLM 어댑터 구현 방식

| 후보 | 포트폴리오 어필 | 개발·유지보수 효율 | 429 무료 한도 제어 및 향후 확장성 |
| --- | --- | --- | --- |
| 3A. Spring 내장 `RestClient` 기반 직접 `LlmClient` 어댑터 | 외부 라이브러리 의존 없는 포트·어댑터 직접 설계 어필 | 공급자별 요청/응답·에러 포맷을 직접 구현·유지해야 함 | HTTP 상태 코드(`429`, `Retry-After`)와 모델별 최신 옵션을 100% 직접 제어 |
| **3B. `Spring AI` (`ChatClient`/`ChatModel` + 공급자 스타터)** | **좋음**: Spring 공식 AI 통합 생태계 활용 경험 확보 | **우수**: 4개 공급자(`google-genai`, `openai`, `anthropic`, `ollama`) 추상화와 구조화 JSON 매핑 기본 제공 | 하위 SDK 기본 재시도와 공급자별 `429` 예외 형식을 명시적으로 매핑해 제어해야 함. 추후 `pgvector` 임베딩 확장 시 같은 생태계 연결 유리 |

*참고: 공개 ATS 3종(Greenhouse·Lever·Ashby) 수집 HTTP 호출은 LLM이 아닌 일반 REST JSON API이므로 Spring Boot 4.2(Spring Framework 7.1)에서 표준 동기 HTTP 클라이언트로 자리 잡은 내장 **`RestClient`** 를 사용한다(`RestTemplate`은 deprecated).*

### 축 4. 프런트엔드 프레임워크 및 서빙 구조

| 후보 | 1인 유지보수 · 운영 부담 | Docker 메모리 · 호스팅 유연성 | 대시보드 UX · SEO | 되돌리기 어려운 정도 |
| --- | --- | --- | --- | --- |
| **4A. React + TypeScript + Vite (SPA 정적 빌드)** | **가벼움**: 정적 파일 빌드 후 Nginx 등으로 서빙. 백엔드 완성도에 집중 가능 | **최상**: 프런트 전용 Node 서버 **RAM 0 MB**. 정적 자산 호스팅 분리도 쉬움 | 차트·테이블·근거 패널 UX 우수. 단, 초기 HTML이 빈 SPA라 SEO·OG 공유 카드는 약함 | 낮음 (React 컴포넌트 재사용해 추후 필요 시 Next.js 이전 가능) |
| 4B. Next.js (App Router, SSR) | 보통~높음: Node 서버 컨테이너 추가 + 서버/클라이언트 경계·캐싱 관리 필요 | Node SSR 컨테이너 상주 메모리 추가 (1 GB 무료 VM에서 부담) | 검색 유입(SEO)과 SNS 공유 미리보기(OG)에 강함 | 보통 |
| 4C. Spring 서버 템플릿 (Thymeleaf 등) | JS 빌드 없음 | 추가 서버 없음 | 대시보드 인터랙션·향후 동적 필터(`INT-009`) 및 API 분리 포트폴리오 어필 약함 | 높음 |

### 축 5. 저장소·빌드·DB 접근 기본선

| 항목 | 선정 기본선 | 근거 |
| --- | --- | --- |
| **저장소 구조** | 단일 저장소 (`backend/`, `frontend/`, `docker-compose.yml`) | 1인 개발에서 기획·명세·설계·백엔드·프런트·Docker 구성을 한 PR·CI 흐름으로 일관 관리 |
| **Java / Spring Boot / Spring AI** | **Java 21 LTS** + Spring Boot `4.2.x` + Spring AI `2.1.x` *(구현 전 Context7 재확인)* | Java 21은 Spring Boot 4.2·Spring AI 2.1이 완전 지원하는 주류 LTS(Virtual Threads·`record`·패턴 매칭)이며, Spring AI 2.1은 Google GenAI(`spring-ai-starter-model-google-genai`), OpenAI, Anthropic, Ollama 스타터를 모두 공식 제공 |
| **빌드 도구** | **Gradle** (백엔드), **Vite 8 (`react-ts`)** (프런트, Node.js `20.19+` / `22.12+`) | 국내 Spring Boot 실무 표준(Gradle)과 현 저장소 Node.js 22+ 권장 환경에 일치 |
| **DB 접근·마이그레이션** | **Spring Data JPA**(+ 집계 쿼리는 필요 시 네이티브 SQL 등 병행) + **Flyway** (`ddl-auto: validate`) | 도메인 CRUD 생산성과 복잡한 6개월 수요 집계 SQL 정확도를 함께 확보하고, Flyway로 PostgreSQL 스키마 이력을 버전 관리 |

## 결정과 결과

### 비교 요약 및 권장안 (제안)

- **백엔드·배치·프런트 큰 틀 권장안**: `Java 21 LTS + Spring Boot 단일 백엔드` + `@Scheduled`·DB 체크포인트 배치 + `React + TypeScript + Vite (SPA)`를 권장했다. 취업 포트폴리오 핵심(Java/Spring)에 집중하면서도 추가 Node 서버·Python 워커·`Spring Batch` 보일러플레이트를 배제해 1인 유지보수 효율을 지킬 수 있기 때문이다.
- **멀티 LLM 연동 권장안**: `429` 한도 제어 투명성만 보면 `RestClient` 직접 어댑터가 가장 가볍지만, 4개 공급자(Gemini·OpenAI·Anthropic·Ollama) 추상화·구조화 출력·향후 `pgvector` 연계 및 Spring 생태계 경험을 우선할 경우 **`Spring AI` 단독 도입**(`Spring Batch` 제외)을 대안으로 제시했다.

### 사용자 결정 (2026-12-16 KST 확정)

사용자는 포트폴리오 어필과 1인 유지보수 효율을 함께 달성하기 위해 **Java 21 LTS + Spring Boot 단일 백엔드(`@Scheduled`·DB 체크포인트 + `Spring AI` 멀티 LLM + `RestClient` ATS 수집) + React·TypeScript·Vite SPA** 조합을 채택했다.

| 항목 | 결정 내용 |
| --- | --- |
| **백엔드 런타임** | **Java 21 LTS + Spring Boot** (Gradle) 단일 백엔드 — 조회 API와 주기적 수집·추출·집계 배치를 하나로 통합 |
| **배치 실행 방식** | **Spring `@Scheduled` + PostgreSQL 상태·체크포인트 테이블** (`Spring Batch`는 현재 규모 대비 과설계로 제외) |
| **외부 ATS 수집** | Spring 내장 **`RestClient`** 로 해외 공개 ATS 3종(Greenhouse·Lever·Ashby) JSON API 수집 |
| **멀티 LLM 연동** | **`Spring AI`** (`ChatClient`/`ChatModel` + `google-genai`, `openai`, `anthropic`, `ollama` 스타터)로 설정 기반 공급자 교체 및 구조화 JSON 추출 구현 |
| **DB 접근·마이그레이션** | **Spring Data JPA**(+ 집계 쿼리는 필요 시 네이티브 SQL 등 병행) + **Flyway** (`ddl-auto: validate`) |
| **프런트엔드** | **React + TypeScript + Vite (SPA)** — 정적 빌드로 서빙해 추가 Node SSR 서버 없이 운영 |
| **저장소 구성** | 현재 단일 저장소 내 `backend/`, `frontend/`, `docker-compose.yml` 분리 |
| **제외 확정** | Next.js SSR 서버(초기 SEO 최적화 포함), `Spring Batch`, Python 분리 배치 워커, Spring 서버 템플릿(Thymeleaf 등) |
| **결정일 · 근거** | 2026-12-16 KST · Java/Spring 백엔드 포트폴리오 완성도와 `Spring AI` 멀티 LLM 경험을 챙기면서, 추가 서버·언어·과도한 배치 프레임워크를 덜어 1인 운영 효율을 유지하기 위함 |

### 구현 전 확인 사항 · 남은 위험 · 재검토 조건

1. **Spring Boot · Spring AI 버전 및 스타터 호환 재확인**: 코드 작성 착수 전 Context7으로 실제 도입할 Spring Boot(`4.2.x`)·Spring AI(`2.1.x`) 패치 버전, Gradle BOM 설정, 공급자별 스타터 아티팩트 ID와 설정 키를 반드시 재검증한다.
2. **Spring AI 경유 `429` 무료 한도 제어 (월 0원 엄수 · 자동 전환 금지)**: OpenAI·Anthropic 공식 SDK의 기본 재시도와 Google GenAI의 `RESOURCE_EXHAUSTED` / HTTP `429` 예외 형식이 다르므로, 기술 설계 단계에서 **(a) 일시적 분당 제한(RPM) 제한적 백오프**와 **(b) 일일 무료 한도 소진(RPD) 즉시 배치 중단·체크포인트 저장·익일 재개(로컬 Ollama·예비 공급자는 자동 전환하지 않고 필요 시 사용자가 수동 연결)** 를 명확히 분리 설계한다. 무한 재시도와 자동 유료 과금 폴백은 금지한다.
3. **단일 호스트 메모리 관리**: JVM(Spring Boot) + PostgreSQL + 정적 파일 서빙을 한 Docker 호스트에서 실행하므로, 추후 1 GB RAM 무료 VM을 고르게 되면 JVM 힙 상한(`-Xmx`)과 컨테이너 메모리 제한을 실측·조정해야 한다(Oracle Cloud ARM 12 GB나 홈서버·2~4 GB VPS에서는 여유).
4. **SEO·공유 미리보기 재검토 조건**: React + Vite SPA는 초기 SEO와 SNS 공유 미리보기(OG 카드)가 약하다. 외부 공개 후 검색 유입이나 직무별 링크 공유가 핵심 성장 경로로 확인되면 정적 프리렌더링, Nginx OG 메타 프록시, 또는 Next.js 전환을 별도 검토한다.
5. **배치 프레임워크 재검토 조건**: 일일 처리 공고가 수만 건 규모로 늘어나거나 복잡한 청크 트랜잭션·분산 파티셔닝이 필요해지면 그때 `Spring Batch` 도입 또는 워커 프로세스 분리를 재검토한다.
6. **품질 검증 체계 편입**: 실제 `backend/`·`frontend/` 코드 추가 시 [하네스 설계](../design-docs/harness.md#제품-개발-단계별-검증)와 [품질 기준](../QUALITY.md)에 따라 Gradle 빌드·테스트·정적 검사와 프런트엔드 타입 검사·린트·빌드를 로컬 훅과 CI에 단계적으로 추가한다.

## 참고 근거 (2026-12-16 KST 확인)

- Spring Boot 프로젝트 및 지원 버전: <https://spring.io/projects/spring-boot>
- Spring AI 프로젝트 및 레퍼런스 문서: <https://spring.io/projects/spring-ai>, <https://docs.spring.io/spring-ai/reference/>
- Spring Framework `RestClient` 공식 문서: <https://docs.spring.io/spring-framework/reference/integration/rest-clients.html>
- Vite 공식 가이드 (Vite 8 · Node.js 요구 사항 · `react-ts` 템플릿): <https://vite.dev/guide/>
