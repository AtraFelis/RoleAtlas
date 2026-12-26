# Backend 작업 지침 (`backend/`)

Java 21 · Spring Boot `4.2.0` · Gradle · PostgreSQL(Flyway) 기반 백엔드 모듈이다.

## 빠른 명령

```bash
(cd backend && ./gradlew test --no-daemon)
(cd backend && ./gradlew bootJar --no-daemon)
```

통합 테스트(`*IntegrationTest.java`)는 Testcontainers PostgreSQL을 사용하므로 Docker가 켜져 있어야 한다.

## 아키텍처 경계와 핵심 경로

- `src/main/java/com/roleatlas/collector/` (**고위험**) — 공개 ATS(Greenhouse·Lever·Ashby) 수집, HTML 정제, PII 마스킹, 배치 오케스트레이터
- `src/main/java/com/roleatlas/dedup/` (**고위험**) — 후보 키 + 주요 업무 토큰 Jaccard 중복 제거
- `src/main/java/com/roleatlas/extraction/`, `llm/` (**고위험**) — `Spring AI 2.1` 멀티 LLM 구조화 추출, `429` 제어, 정규화 (`llm/`은 향후 분리 시 예약)
- `src/main/java/com/roleatlas/aggregation/` — 최근 6개월 IT 수요 스냅샷 집계
- `src/main/java/com/roleatlas/api/` — 무로그인 조회 REST API (읽기 전용, 공통 JSON 예외 처리, 하이브리드 기능 게이팅 및 Phase 5 분석 조회 API 포함)
- `src/main/java/com/roleatlas/posting/` — JPA 엔티티·리포지토리
- `src/main/java/com/roleatlas/common/` — 공통 enum·해시·시간 설정
- `src/main/resources/db/migration/` (**고위험**) — Flyway 스키마 마이그레이션(`V1__init_schema.sql`, `V2__expand_skill_aliases.sql`, `V3__add_phase5_analytics_indexes.sql`)
- `src/main/resources/ats-sources.yml` — 초기 수집 대상 회사 목록
- `src/main/resources/skill-learning-guides.yml` — 개인 역량 분석(`INT-014`) 정적 큐레이션 학습 팁 사전(50개 핵심 기술·역량)

## 핵심 품질·안전 규칙

- **Flyway**: 이미 적용된 `V1`~`V3` 마이그레이션은 수정하지 말고 새 버전 파일(`V4__...sql`)로 추가한다.
- **수집·PII**: 외부 공고 HTML·첨부 텍스트는 데이터로만 취급하고 저장 전 정제·PII 마스킹을 거친다(`PiiMaskingServiceTest`).
- **중복·통계**: Jaccard 임계값(`0.80`)이나 집계 SQL을 바꿀 때는 `0.79`/`0.80` 경계 테스트(`ResponsibilitiesFingerprintServiceTest`), 중복 제거 후 분모, 근거 공고 건수를 함께 확인한다. 표본 0건과 미집계 상태를 구분한다.
- **LLM 추출**: 하위 SDK 암묵적 `429` 재시도를 끄고 자체 오케스트레이터에서 RPM/RPD를 분기한다(RPD는 즉시 중단·재개, 자동 유료·Ollama 전환 금지). 출처 미확인 원문 문장·본문은 DB에 저장하지 않는다.
- **테스트 원칙**: 버그 수정이나 회귀 위험이 있는 변경은 실패를 재현하는 단위·통합 테스트를 함께 추가한다.
- **PR 병합**: CI(`.github/workflows/harness.yml`)에서 `./gradlew test`가 실행된다. 핵심 경로(`db/migration/`, `collector/`, `dedup/`, `extraction/`, `llm/`)는 `risk:high`(`gemini-4-neon` 리뷰 후 수동 병합), 일반 `backend/` 변경(`risk:medium`)은 `gemini-helium` 동기 리뷰(`blocking` 0건 & `overall != "red"`)와 CI 통과 시 자동 머지된다.
