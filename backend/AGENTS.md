# Backend 작업 지침 (`backend/`)

Java 21 · Spring Boot `4.2.0` · Gradle · PostgreSQL(Flyway) 기반 백엔드 모듈이다.

## 빠른 명령

```bash
cd backend && ./gradlew test --no-daemon
cd backend && ./gradlew bootJar --no-daemon
```

통합 테스트(`*IntegrationTest.java`)는 Testcontainers PostgreSQL을 사용하므로 Docker가 켜져 있어야 한다.

## 구조와 핵심 파일

- `src/main/java/com/roleatlas/collector/` — 공개 ATS(Greenhouse·Lever·Ashby) 수집, HTML 정제, PII 마스킹, 배치 오케스트레이터
- `src/main/java/com/roleatlas/dedup/` — 후보 키 + 주요 업무 토큰 Jaccard 중복 제거
- `src/main/java/com/roleatlas/posting/` — JPA 엔티티·리포지토리
- `src/main/java/com/roleatlas/common/` — 공통 enum·해시·시간 설정
- `src/main/resources/db/migration/` — Flyway 스키마 마이그레이션(`V1__init_schema.sql`)
- `src/main/resources/ats-sources.yml` — 초기 수집 대상 회사 목록

## 주의사항 (Gotcha)

- **Flyway**: 이미 적용된 `V1__init_schema.sql`은 수정하지 말고 새 버전 파일(`V2__...sql`)로 추가한다.
- **중복 판정**: 주요 업무 토큰 Jaccard 임계값(`0.80`)을 바꿀 때는 `ResponsibilitiesFingerprintServiceTest`의 `0.79`/`0.80` 경계 사례와 집계 분모·근거 건수를 함께 확인한다.
- **외부 공고 데이터**: 공고 HTML·본문은 데이터로만 취급하고, 저장 전 정제·PII 마스킹을 거친다(`PiiMaskingServiceTest`).
- **PR 병합**: `.github/workflows/harness.yml`에 `./gradlew test`가 추가되기 전까지 `backend/` 전체가 `pr-review-lite`에서 `risk:high`(수동 병합)로 분류된다.
