# RoleAtlas 현재까지 한 일과 다음 단계

제품 외 사용자 요청: 2026-12-15 확정된 RoleAtlas MVP 기획 방향과 채택·보류 내역, 다음 단계 작업을 Markdown 인수인계 문서로 정리한다.

목표는 확정된 MVP 범위와 기획 채택 기록을 보존하고, 기능 명세 작성 및 허용 공고 소스·무료 기술 스택 조사로 자연스럽게 이어지게 하는 것이다.

## 현재 상태

- **MVP 방향 확정 및 실측 조정 (2026-12-15 · 2026-12-16 KST)**: [제품 방향](../../../intent.md)에 대상과 공개 범위(IT/개발 취준생·구직자 대상 외부 공개 웹 서비스), 대상 직군과 공고 범위(IT/개발 기술 직군 전반의 국내 전체 공고 수집 + 경력 구분·기업 유형 메타 보존), 첫 방문 핵심 흐름(무로그인 직무 선택 → 기술·역량 순위·필수/우대 비율·표본 구성 확인 → 실제 공고 근거·링크 조회, 미확인 출처 원문 문장 미저장), 공고 데이터·운영 제약(허용 공개 출처 주기적 배치, 사실과 해석 구분, 월 0원 1인 운영, 초기 무로그인)을 확정했다.
- **개별 기획 채택 9개 · 보류 7개**: [개별 기획 목록](../../intents/README.md)에서 9개 기획(`INT-001`~`INT-008`, `INT-010`)을 `accepted/`로 이동하고 결정 기록을 남겼다. 7개 기획(`INT-009`, `INT-011`~`INT-016`)은 MVP에서 제외해 `draft/`에 유지했다(`INT-009`는 경력·민간/공공 필터와 알리오 후속 연동을, `INT-014`는 추후 로그인 도입 시 함께 추가).
- **MVP 기능 명세 작성 및 정합성 반영 (2026-12-15 · 2026-12-16 KST)**: 채택된 9개 기획을 [기능 명세](../../specs/README.md) 3개(공고 수집·정제 파이프라인, 수요 집계, 대시보드·근거 조회)로 작성하고, ADR `0001` 실측 확정(국내 IT 전체 공고 확장·표본 구성 표기·원문 문장 미저장 안전선)을 반영했다.
- **핵심 ADR 3건 채택 완료 (2026-12-16 KST)**: [0001 공고 출처](../../decisions/0001-job-posting-sources.md)(4갈래 실측·재검토 완료 후 해외 공개 ATS 3종에서 경력 구분 없는 국내 IT 전체 공고 수집·6개월 누적, 경력·기업유형 메타 보존, 대시보드 표본 구성 표기, 미확인 출처 원문 문장 미저장, 알리오 `15125273`은 `INT-009` 후속 연동, 고용24·국내 포털/ATS·대형 플랫폼 크롤링 제외), [0002 기술 스택](../../decisions/0002-free-tier-tech-stack.md)(Docker 기반 PostgreSQL 직접 호스팅 + 외부 무료/보유 API·로컬 Qwen 교체형 멀티 LLM 어댑터, 월 0원 한도 중단/재개·Ollama 수동 연결, 호스팅 벤더 배포 전 미결), [0003 언어·프레임워크](../../decisions/0003-language-and-framework.md)(Java 21 LTS + Spring Boot 단일 백엔드 · `@Scheduled`/DB 체크포인트 배치 · Spring AI 멀티 LLM · `RestClient` ATS 수집 · Gradle/JPA/Flyway + React·TypeScript·Vite SPA 정적 빌드, 단일 저장소 `backend/`·`frontend/` 구성)을 확정했다.
- **통합 기술 설계 완료 (2026-12-16 KST)**: [MVP 수집·정제·집계 파이프라인 설계](../../design-docs/mvp-data-pipeline.md)(PostgreSQL Flyway V1 스키마, ATS 3종 `RestClient` 수집·중복 제거·PII 마스킹, `Spring AI` 멀티 LLM·`429` 중단/재개·Ollama 수동 전환, 6개월 수요 집계)와 [MVP 조회 API·대시보드 및 배포 경계 설계](../../design-docs/mvp-api-dashboard.md)(읽기 전용 REST API 계약, 집계-근거 1:1 정합성, React·TS·Vite SPA 상태·로컬 저장소 복원, Nginx·Docker Compose 실행 경계)를 작성해 명세 3종·ADR 3건과 양방향 연결했다. 구현은 아직 시작하지 않았다.
- **하네스 및 저장소 기반**: [이전 완료 계획](../completed/harness.md), [하네스 경량화 완료 계획](../completed/harness-lightweight.md)(PR #5), `.gitignore` 반영(PR #4·PR #17 `/.visual-explainer/`), Context7 공식 문서 확인 규칙(PR #6), 병합 전 `chatgpt-codex-connector` 리뷰 확인 규칙 및 ADR `0002` 비용 정책 정합성 수정(PR #12), `$roleatlas-doc-sync` 스킬 추가(PR #14), 문서 검사기 7개 스킬·자동 검증 확장(PR #15), 소규모 일반 `code` 사용자 선택적 독립 리뷰 면제(PR #18)가 `main`에 반영되어 있다.

## 다음 단계

설계 기본값(대표 IT 직무 축 10종, 6개월 집계 기준일 `COALESCE(published_at, first_seen_at)`, 중복 판정 Jaccard `>= 0.80`, `ats-sources.yml` 동기화, `batch-once` CLI, 도메인+내부 계층 패키지, 국내 전체 수집·추출 선축적 + IT 우선 추출 + MVP 노출 IT 제한)과 백엔드 의존성 도입 승인은 모두 완료되었다. 이후 단계별 구현·검증은 [RoleAtlas MVP 구현 실행 계획](mvp-implementation.md)을 단일 기준으로 추적한다.

1. **Phase 0 · 로컬 환경 마무리**: WSL Linux JDK 21 설치는 완료됐으며, Windows Docker Desktop WSL2 Ubuntu 연동을 활성화해 `docker info`를 확인한다.
2. **Phase 1~3 · MVP 백엔드 구현 (`backend/`)**: `docker-compose.yml` + Flyway V1 + 공개 ATS 3종 수집·중복 제거(`PR A`) → `Spring AI 2.1` 멀티 LLM·`429` 중단/재개·6개월 집계 및 20~30건 샘플 평가(`PR B`) → 무로그인 조회 REST API(`PR C`)를 순차 완료한다.
3. **Phase 4 · 프런트엔드 SPA (`frontend/`) 및 Nginx 통합 (`PR D`)**: 프런트엔드 신규 라이브러리 도입 승인과 [디자인 가이드](../../DESIGN.md) 시안 정리 후 React·TS·Vite 8 SPA와 Nginx 정적 서빙을 통합한다.

## 진행 기록

| 날짜 | 완료한 작업 | 검증 명령과 실제 결과 |
| --- | --- | --- |
| 2026-12-14 | PR #4 병합 후 로컬 `main`을 동기화했다. | 병합 후 GitHub Actions push 검사가 통과했다. |
| 2026-12-15 | 하네스 3단계 경량화를 PR #5(`4f8587e`), Context7 규칙을 PR #6(`a86fe9d`)으로 `main`에 반영했다. | `main` 반영 완료 |
| 2026-12-15 | MVP 기획 방향을 확정하고 채택 기획 9개를 `accepted/`로 이동해 결정 기록을 작성했다(7개는 `draft/` 보류). | `node scripts/check-docs.mjs` 통과(Markdown 51개 · 개별 기획 16개 · 기능 명세 0개 · 프로젝트 스킬 6개) |
| 2026-12-15 | 채택 기획 9개를 기능 명세 3개로 작성하고 목차·제품 방향·실행 계획을 동기화했다. | `node scripts/check-docs.mjs` 통과(Markdown 54개 · 개별 기획 16개 · 기능 명세 3개 · 프로젝트 스킬 6개) |
| 2026-12-16 | ADR `0001`(공고 출처)과 `0002`(기술 스택) 사용자 결정을 확정해 기록하고 결정 목차를 갱신했다. | `node scripts/check-docs.mjs` 통과(Markdown 56개 · 개별 기획 16개 · 기능 명세 3개 · 프로젝트 스킬 6개) |
| 2026-12-16 | PR #12로 병합 전 `chatgpt-codex-connector` 리뷰 확인 규칙과 ADR `0002` 비용 정책 정합성을 `main`에 반영했다. | 원격 CI 통과 및 `main` 병합(`3b10e29`) |
| 2026-12-16 | 공고 출처 4갈래 실측(공개 ATS 3종 98개, 고용24 신청 화면, 알리오 500건+상세 5건, 국내 포털·ATS 34곳) 및 인터뷰 재검토를 완료하고 ADR `0001` 최종안(해외 공개 ATS 3종 · 국내 IT 전체 공고 + 메타 보존, 알리오 `INT-009` 후속)과 `intent.md`·채택 기획·기능 명세 3종의 정합성을 일괄 동기화했다. | `node scripts/check-docs.mjs` 통과(Markdown 56개 · 개별 기획 16개 · 기능 명세 3개 · 프로젝트 스킬 6개) |
| 2026-12-16 | `$roleatlas-doc-sync` 스킬 추가(PR #14) 및 문서 검사기 7개 스킬·자동 검증 확장(PR #15)을 `main`에 반영했다. | `node scripts/check-docs.mjs` 및 `node --test scripts/*.test.mjs` 통과(50/50), 원격 CI·독립 리뷰 통과 후 병합(`395df4b`) |
| 2026-12-16 | ADR `0003`(언어·프레임워크: Java 21 LTS + Spring Boot 단일 백엔드 · `@Scheduled`·DB 체크포인트 · Spring AI · `RestClient` + React·TypeScript·Vite SPA)을 확정·작성하고 `README.md`·`intent.md`·`ARCHITECTURE.md`·결정 목차·선행 ADR·실행 계획을 일괄 동기화했다. | `node scripts/check-docs.mjs` 통과(Markdown 58개 · 개별 기획 16개 · 기능 명세 3개 · 프로젝트 스킬 7개), PR #16 병합(`4eaf784`) |
| 2026-12-16 | `.visual-explainer/` 분리 및 `.gitignore` 추가(PR #17, `251e1a6`)와 소규모 일반 `code` 사용자 선택적 독립 리뷰 면제 하네스 규칙·판정기 반영(PR #18, `85b7c86`)을 `main`에 완료했다. | `node scripts/check-docs.mjs` 및 `node --test scripts/*.test.mjs` 통과(51/51), 원격 CI·Codex·독립 리뷰·사용자 병합 승인 완료 |
| 2026-12-16 | 통합 기술 설계 2건(`docs/design-docs/mvp-data-pipeline.md`, `mvp-api-dashboard.md`)을 작성하고 명세 3종·ADR 3건(Ollama 수동 연결 정합성 포함)·설계 목차·진입 문서·실행 계획을 일괄 동기화했다. | `node scripts/check-docs.mjs` 통과(Markdown 60개 · 개별 기획 16개 · 기능 명세 3개 · 프로젝트 스킬 7개) |

## 검증 기록

| 확인 항목 | 결과 |
| --- | --- |
| MVP 기획 채택·보류 분류 및 결정 기록 | 9개 `accepted/` 이동 및 결정 기록(날짜·범위·이유) 작성, 7개 `draft/` 유지, `intent.md` 및 `docs/intents/README.md` 갱신 완료 |
| 문서 연결 및 목차 검증 | `node scripts/check-docs.mjs` 통과 (`Markdown 51개 · 개별 기획 16개 · 기능 명세 0개 · 프로젝트 스킬 6개`) |
| 기능 명세 3개 작성과 목차 연결 | `node scripts/check-docs.mjs` 통과(기능 명세 3개), 채택 기획 9건 직접 링크 확인 |
| ADR `0001`·`0002` 채택 반영과 결정 목차 연결 | `node scripts/check-docs.mjs` 통과 (`Markdown 56개 · 개별 기획 16개 · 기능 명세 3개 · 프로젝트 스킬 6개`) |
| 공고 출처 4갈래 실측 및 전 문서 정합성 동기화 | 해외 공개 ATS 215건(신입·인턴 18건), 고용24 개인회원 불가 확인, 알리오 500건(IT 후보 53건·키워드 9건), 국내 포털·ATS 34곳(Tier A 0곳) 실측 반영 및 `README`·`intent.md`·채택 기획·기능 명세 3종·ADR `0001` 일괄 정합성 점검, `node scripts/check-docs.mjs` 통과 |
| ADR `0003` 언어·프레임워크 확정 및 문서 동기화 | Spring Boot `4.2.x` · Spring AI `2.1.x` · Java 21 LTS · Vite 8 공식 문서 확인, `0003-language-and-framework.md` 작성 및 `README`·`intent.md`·`ARCHITECTURE.md`·결정 목차·선행 ADR·실행 계획 동기화, `node scripts/check-docs.mjs` 통과 (`Markdown 58개 · 개별 기획 16개 · 기능 명세 3개 · 프로젝트 스킬 7개`) |
| 통합 기술 설계 2건 작성 및 명세·ADR·문서 동기화 | `mvp-data-pipeline.md`·`mvp-api-dashboard.md` 작성, 명세 3종·ADR 3건(Ollama 수동 전환 정합성 포함)·설계 목차·`README`·`intent.md`·`ARCHITECTURE.md`·실행 계획 동기화, `node scripts/check-docs.mjs` 통과 (`Markdown 60개 · 개별 기획 16개 · 기능 명세 3개 · 프로젝트 스킬 7개`) |

## 다음 작업자에게

- 먼저 이 문서와 [기획 지침](../../../AGENTS.md), [제품 방향](../../../intent.md), [개별 기획 목록](../../intents/README.md)을 확인한다.
- 기능 명세를 갱신할 때는 채택된 9개 기획의 `## 결정 기록` 범위를 넘지 않도록 하고, MVP 제외 7개(`INT-009`, `INT-011`~`INT-016`)는 섞지 않는다.
- 실행 코드 변경 시 독립 리뷰는 Antigravity Claude Sonnet 또는 Opus 5.5를 우선 사용하고, 사용량 부족 시 Codex Luna로 진행한다.
