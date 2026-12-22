# REVIEW.md

이 저장소의 PR을 리뷰할 때 지킬 규칙이에요. PR Review Lite의 Codex 리뷰는 기본 브랜치의 이 파일을 읽고, 규칙을 쓴 지적에 `[R-01]`처럼 ID를 붙여요.
Review rules for this repository. PR Review Lite's Codex review reads this file from the default branch and tags findings with rule IDs such as `[R-01]`.

## 규칙 / Rules

- **R-01** · `scripts/`, `.githooks/`, `.github/` (단 `.github/pull_request_template.md` 제외) · 하네스·훅·CI·자동 머지 게이트 변경은 `risk:high`(수동 병합)로 유지하고, 회귀 테스트 통과 여부를 확인한다. · `node --test scripts/*.test.mjs` 및 `.github/pr-review-lite/review.py`
- **R-02** · `backend/` · `.github/workflows/harness.yml`에 `./gradlew test`가 추가되기 전까지 `backend/` 전체를 `risk:high`(수동 병합)로 유지해 미검증 자바 코드의 자동 머지를 막는다. · `.github/workflows/harness.yml:19-20`
- **R-03** · `backend/src/main/resources/db/migration/` · 기존 적용된 Flyway 마이그레이션 파일(`V1__init_schema.sql`)을 덮어쓰지 않고 새 버전 파일로 추가한다. · `cd backend && ./gradlew test --no-daemon`
- **R-04** · `backend/src/main/java/com/roleatlas/collector/` · 공개 공고 HTML과 첨부 텍스트는 데이터로만 취급하고, 저장 전 정제·개인 연락처 마스킹을 거친다. · `docs/SECURITY.md:5-6`, `backend/src/test/java/com/roleatlas/collector/service/PiiMaskingServiceTest.java`
- **R-05** · `backend/src/main/java/com/roleatlas/dedup/` · 중복 판정 경계(주요 업무 토큰 Jaccard `0.80`) 변경 시 `0.79`/`0.80` 경계 테스트와 집계 분모·근거 건수를 함께 확인한다. · `backend/src/test/java/com/roleatlas/dedup/service/ResponsibilitiesFingerprintServiceTest.java`
- **R-06** · `.env*` (단 `.env.example`·`.env.*.example`·`.env.template` 제외), `*.pem`, `*.key`, `auth`/`oauth`/`jwt`/`security`/`secret` 경로 · 실제 비밀값·인증 정보·개인 연락처를 커밋하거나 로그·테스트 출력에 남기지 않는다. · `docs/SECURITY.md:6,9`
- **R-07** · `intent.md`, `docs/decisions/` · 동결된 초기 기획과 확정 ADR은 역수정하지 않고, 핵심 기술 변경 시 새 ADR로 추가해 `Superseded`로 연결한다. · `AGENTS.md:7`
- **R-08** · `**/*.md`, `.agents/skills/*/SKILL.md` · 상대 링크·제목 앵커·스킬 frontmatter(`name`, `description`)와 `AGENTS.md` 연결이 깨지지 않아야 한다. · `node scripts/check-docs.mjs`

## 검사 / Checks

- **문서·스킬 검사 (CI 필수)**: `node scripts/check-docs.mjs` (`.github/workflows/harness.yml:19`)
- **하네스 스크립트 테스트 (CI 필수)**: `node --test scripts/*.test.mjs` (`.github/workflows/harness.yml:20`)
- **백엔드 빌드·테스트 (로컬, 추후 CI 편입 대상)**: `cd backend && ./gradlew test --no-daemon` (`backend/build.gradle:38-40`, Testcontainers PostgreSQL 필요)
- **로컬 PR 위험 점수 확인**: `python3 -I .github/pr-review-lite/review.py local . --base main --head HEAD --markdown`
- **CI 제외 항목**: `PR_REVIEW_OPENAI_API_KEY`는 미설정 상태이며, 외부 API 전송 없이 위험 점수·라벨·CI 통과 여부만으로 자동 머지 여부를 결정한다.

## 위험 경로 / Risky paths

- .agents/skills/roleatlas-adr/SKILL.md · 🔴 100 · #3, #26
- .agents/skills/roleatlas-design/SKILL.md · 🔴 100 · #3, #1, #26
- .agents/skills/roleatlas-exec-plan/SKILL.md · 🔴 100 · #3, #1, #26
- .agents/skills/roleatlas-intent/SKILL.md · 🔴 100 · #3, #1, #26
- .agents/skills/roleatlas-spec/SKILL.md · 🔴 100 · #3, #1, #26
- .agents/skills/roleatlas-verify/SKILL.md · 🔴 100 · #3, #1, #5, #26
- .gitattributes · 🔴 100 · #3, #1
- .githooks/pre-commit · 🔴 100 · #3, #1, #5
- .githooks/pre-push · 🔴 100 · #3, #1, #5
- .github/pull\_request\_template.md · 🔴 100 · #3, #1, #5, #26, #18
- .github/workflows/harness.yml · 🔴 100 · #3, #1
- AGENTS.md · 🔴 100 · #3, #1, #5, #26, #18
- ARCHITECTURE.md · 🔴 100 · #3, #1, #5, #26, #19
- design/roleatlas-dashboard-preview.png · 🔴 100 · #3
- design/roleatlas-dashboard.html · 🔴 100 · #3
- design/roleatlas-stitch-dashboard.html · 🔴 100 · #3
- design/roleatlas-stitch-preview.png · 🔴 100 · #3
- docs/DESIGN.md · 🔴 100 · #3
- docs/GLOSSARY.md · 🔴 100 · #3
- docs/QUALITY.md · 🔴 100 · #3, #1, #5, #26, #15, #18
- docs/SECURITY.md · 🔴 100 · #3
- docs/decisions/README.md · 🔴 100 · #3, #26
- docs/design-docs/README.md · 🔴 100 · #3, #26, #19
- docs/design-docs/harness.md · 🔴 100 · #3, #1, #5, #26, #18
- docs/exec-plans/README.md · 🔴 100 · #3
- docs/exec-plans/active/README.md · 🔴 100 · #3, #5, #26
- docs/exec-plans/completed/README.md · 🔴 100 · #3
- docs/exec-plans/completed/harness.md · 🔴 100 · #3
- docs/exec-plans/completed/project-harness.md · 🔴 100 · #3
- docs/harness.md · 🔴 100 · #3, #1, #5, #26, #18
- docs/intents/README.md · 🔴 100 · #3
- docs/intents/accepted/README.md · 🔴 100 · #3
- docs/intents/draft/001-job-collection.md · 🔴 100 · #3
- docs/intents/draft/002-job-extraction.md · 🔴 100 · #3
- docs/intents/draft/003-role-clustering.md · 🔴 100 · #3
- docs/intents/draft/004-demand-analysis.md · 🔴 100 · #3
- docs/intents/draft/005-dashboard.md · 🔴 100 · #3
- docs/intents/draft/006-skill-normalization.md · 🔴 100 · #3
- docs/intents/draft/007-requirement-types.md · 🔴 100 · #3
- docs/intents/draft/008-job-deduplication.md · 🔴 100 · #3
- docs/intents/draft/009-job-filters.md · 🔴 100 · #3
- docs/intents/draft/010-demand-evidence.md · 🔴 100 · #3
- docs/intents/draft/011-demand-trends.md · 🔴 100 · #3
- docs/intents/draft/012-skill-associations.md · 🔴 100 · #3
- docs/intents/draft/013-role-comparison.md · 🔴 100 · #3
- docs/intents/draft/014-personal-skill-gap.md · 🔴 100 · #3
- docs/intents/draft/015-company-analysis.md · 🔴 100 · #3
- docs/intents/draft/016-emerging-roles.md · 🔴 100 · #3
- docs/intents/rejected/README.md · 🔴 100 · #3
- docs/specs/README.md · 🔴 100 · #3
- docs/templates/adr.md · 🔴 100 · #3
- docs/templates/design.md · 🔴 100 · #3, #1
- docs/templates/exec-plan.md · 🔴 100 · #3, #1
- docs/templates/intent.md · 🔴 100 · #3, #1
- docs/templates/spec.md · 🔴 100 · #3, #1
- intent.md · 🔴 100 · #3, #26, #19
- scripts/check-docs.mjs · 🔴 100 · #3, #1, #26, #15
- scripts/check-docs.test.mjs · 🔴 100 · #3, #1, #26, #15
- scripts/check-review.mjs · 🔴 100 · #3, #1, #5, #26, #18
- scripts/check-review.test.mjs · 🔴 100 · #3, #1, #5, #26, #18
- scripts/hooks.mjs · 🔴 100 · #3, #1
- scripts/hooks.test.mjs · 🔴 100 · #3, #1, #5
- scripts/run-hook.mjs · 🔴 100 · #3, #1, #5
- .gitignore · 🔴 100 · #22, #26, #4, #17
- backend/Dockerfile · 🔴 100 · #22
- backend/build.gradle · 🔴 100 · #22, #28
- backend/gradle/wrapper/gradle-wrapper.jar · 🔴 100 · #22
- backend/gradle/wrapper/gradle-wrapper.properties · 🔴 100 · #22
- backend/gradlew · 🔴 100 · #22
- backend/gradlew.bat · 🔴 100 · #22
- backend/settings.gradle · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/RoleAtlasApplication.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/collector/client/AshbyAtsClient.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/collector/client/AtsClient.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/collector/client/FetchedAtsJob.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/collector/client/GreenhouseAtsClient.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/collector/client/LeverAtsClient.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/collector/config/AtsSourcesProperties.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/collector/config/BatchProperties.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/collector/config/CollectorProperties.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/collector/config/RestClientConfig.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/collector/config/SchedulingConfig.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/collector/service/AtsCollectorService.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/collector/service/AtsSourceSyncService.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/collector/service/BatchOnceRunner.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/collector/service/BatchOrchestrator.java · 🔴 100 · #22, #28
- backend/src/main/java/com/roleatlas/collector/service/CollectionRunResult.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/collector/service/HtmlTextCleaner.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/collector/service/JobMetadataClassifier.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/collector/service/PiiMaskingService.java · 🔴 100 · #22, #28
- backend/src/main/java/com/roleatlas/common/AtsType.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/common/BatchRunStatus.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/common/BatchTriggerType.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/common/CompanyType.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/common/ExtractionStatus.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/common/JobDomain.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/common/PostingStatus.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/common/RequirementType.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/common/RoleCategoryCode.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/common/SeniorityLevel.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/common/SkillItemType.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/common/TextHashUtils.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/common/TimeConfig.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/dedup/config/DedupProperties.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/dedup/service/CollectedJobCandidate.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/dedup/service/DedupOutcome.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/dedup/service/DeduplicationService.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/dedup/service/ResponsibilitiesFingerprintService.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/posting/domain/AtsCompanySource.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/posting/domain/BatchRun.java · 🔴 100 · #22, #28
- backend/src/main/java/com/roleatlas/posting/domain/JobPosting.java · 🔴 100 · #22, #28
- backend/src/main/java/com/roleatlas/posting/domain/JobPostingSource.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/posting/domain/JobRequirement.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/posting/domain/RoleItemDemandSnapshot.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/posting/domain/RoleItemDemandSnapshotId.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/posting/domain/RoleSummarySnapshot.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/posting/domain/Skill.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/posting/domain/SkillAlias.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/posting/repository/AtsCompanySourceRepository.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/posting/repository/BatchRunRepository.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/posting/repository/JobPostingRepository.java · 🔴 100 · #22, #28
- backend/src/main/java/com/roleatlas/posting/repository/JobPostingSourceRepository.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/posting/repository/SkillAliasRepository.java · 🔴 100 · #22
- backend/src/main/java/com/roleatlas/posting/repository/SkillRepository.java · 🔴 100 · #22, #28
- backend/src/main/resources/application-batch-once.yml · 🔴 100 · #22
- backend/src/main/resources/application.yml · 🔴 100 · #22, #28
- backend/src/main/resources/ats-sources.yml · 🔴 100 · #22
- backend/src/main/resources/db/migration/V1\_\_init\_schema.sql · 🔴 100 · #22
- backend/src/test/java/com/roleatlas/AtsCollectorPipelineIntegrationTest.java · 🔴 100 · #22
- backend/src/test/java/com/roleatlas/BatchOnceProfileIntegrationTest.java · 🔴 100 · #22
- backend/src/test/java/com/roleatlas/PostgresIntegrationTestBase.java · 🔴 100 · #22
- backend/src/test/java/com/roleatlas/SchemaAndSourceSyncIntegrationTest.java · 🔴 100 · #22
- backend/src/test/java/com/roleatlas/collector/service/HtmlTextCleanerTest.java · 🔴 100 · #22
- backend/src/test/java/com/roleatlas/collector/service/JobMetadataClassifierTest.java · 🔴 100 · #22
- backend/src/test/java/com/roleatlas/collector/service/PiiMaskingServiceTest.java · 🔴 100 · #22, #28
- backend/src/test/java/com/roleatlas/dedup/service/ResponsibilitiesFingerprintServiceTest.java · 🔴 100 · #22
- backend/src/test/resources/application-test.yml · 🔴 100 · #22, #28
- docker-compose.yml · 🔴 100 · #22, #28
- docs/exec-plans/active/mvp-implementation.md · 🔴 100 · #22, #26, #28
- docs/exec-plans/active/harness.md · 🔴 94 · #1
- docs/exec-plans/active/harness-lightweight.md · 🔴 94 · #5
- scripts/change-scope.mjs · 🔴 94 · #5
- scripts/change-scope.test.mjs · 🔴 94 · #5
- .agents/skills/roleatlas-doc-sync/SKILL.md · 🔴 94 · #26
- .agents/skills/roleatlas-plan/SKILL.md · 🔴 94 · #26
- .agents/skills/roleatlas-plan/references/adr.md · 🔴 94 · #26
- .agents/skills/roleatlas-plan/references/design.md · 🔴 94 · #26
- .agents/skills/roleatlas-plan/references/intent-spec.md · 🔴 94 · #26
- .agents/skills/roleatlas-sync/SKILL.md · 🔴 94 · #26
- README.md · 🔴 94 · #26, #19
- docs/exec-plans/active/roleatlas-next-steps.md · 🔴 94 · #26, #19
- backend/src/main/java/com/roleatlas/aggregation/config/AggregationProperties.java · 🔴 94 · #28
- backend/src/main/java/com/roleatlas/aggregation/service/AggregationService.java · 🔴 94 · #28
- backend/src/main/java/com/roleatlas/extraction/config/ActiveLlmDescriptor.java · 🔴 94 · #28
- backend/src/main/java/com/roleatlas/extraction/config/LlmClientConfig.java · 🔴 94 · #28
- backend/src/main/java/com/roleatlas/extraction/config/LlmProperties.java · 🔴 94 · #28
- backend/src/main/java/com/roleatlas/extraction/dto/ExtractedJobDto.java · 🔴 94 · #28
- backend/src/main/java/com/roleatlas/extraction/dto/ExtractedRequirementItem.java · 🔴 94 · #28
- backend/src/main/java/com/roleatlas/extraction/service/ExtractionPromptBuilder.java · 🔴 94 · #28
- backend/src/main/java/com/roleatlas/extraction/service/ExtractionRunResult.java · 🔴 94 · #28
- backend/src/main/java/com/roleatlas/extraction/service/GroundingVerifier.java · 🔴 94 · #28
- backend/src/main/java/com/roleatlas/extraction/service/LlmExtractionOrchestrator.java · 🔴 94 · #28
- backend/src/main/java/com/roleatlas/extraction/service/LlmExtractionService.java · 🔴 94 · #28
- backend/src/main/java/com/roleatlas/extraction/service/LlmProviderException.java · 🔴 94 · #28
- backend/src/main/java/com/roleatlas/extraction/service/NormalizationService.java · 🔴 94 · #28
- backend/src/main/java/com/roleatlas/extraction/service/RateLimitClassifier.java · 🔴 94 · #28
- backend/src/main/java/com/roleatlas/extraction/service/RateLimitPausedException.java · 🔴 94 · #28
- backend/src/main/java/com/roleatlas/posting/repository/JobRequirementRepository.java · 🔴 94 · #28
- backend/src/main/java/com/roleatlas/posting/repository/RoleItemDemandSnapshotRepository.java · 🔴 94 · #28
- backend/src/main/java/com/roleatlas/posting/repository/RoleSummarySnapshotRepository.java · 🔴 94 · #28
- backend/src/test/java/com/roleatlas/DemandAggregationIntegrationTest.java · 🔴 94 · #28
- backend/src/test/java/com/roleatlas/GoogleGenAiRetryDisabledIntegrationTest.java · 🔴 94 · #28
- backend/src/test/java/com/roleatlas/LlmExtractionPipelineIntegrationTest.java · 🔴 94 · #28
- backend/src/test/java/com/roleatlas/RateLimitAndProviderWiringIntegrationTest.java · 🔴 94 · #28
- backend/src/test/java/com/roleatlas/extraction/service/ExtractionPromptBuilderTest.java · 🔴 94 · #28
- backend/src/test/java/com/roleatlas/extraction/service/GroundingVerifierTest.java · 🔴 94 · #28
- backend/src/test/java/com/roleatlas/extraction/service/RateLimitClassifierTest.java · 🔴 94 · #28
- design/roleatlas-remix-saas-admin-and-workspace/.aistudio/artifacts/brain/47dcb9ef-1cbf-457f-8e9a-69e1f6328679/.system\_generated/logs/media/step\_243\_media\_0.png · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/.aistudio/artifacts/brain/47dcb9ef-1cbf-457f-8e9a-69e1f6328679/implementation\_plan.md · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/.aistudio/artifacts/brain/47dcb9ef-1cbf-457f-8e9a-69e1f6328679/implementation\_plan.md.metadata.json · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/README.md · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/bun.lock · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/index.html · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/metadata.json · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/package.json · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/public/assets/aistudio/image\_f7f807d3.png · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/App.tsx · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/components/ExperienceCompareSection.tsx · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/components/FeedbackOverlays.tsx · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/components/Footer.tsx · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/components/Header.tsx · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/components/HeroFilterBar.tsx · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/components/Icons.tsx · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/components/KeywordTableSection.tsx · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/components/KpiStrip.tsx · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/components/RecommendationPanel.tsx · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/components/StackFrequencySection.tsx · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/components/ThemeSettingsDrawer.tsx · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/data/mockData.ts · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/data/themes.ts · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/main.tsx · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/styles/app.css · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/styles/tokens.css · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/types/roleAtlas.ts · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/utils/roleHelpers.ts · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/src/vite-env.d.ts · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/tsconfig.json · 🔴 78 · #27
- design/roleatlas-remix-saas-admin-and-workspace/vite.config.ts · 🔴 78 · #27
- docs/decisions/0001-job-posting-sources.md · 🟠 30 · #19
- docs/decisions/0002-free-tier-tech-stack.md · 🟠 30 · #19
- docs/decisions/0003-language-and-framework.md · 🟠 30 · #19
- docs/design-docs/mvp-api-dashboard.md · 🟠 30 · #19
- docs/design-docs/mvp-data-pipeline.md · 🟠 30 · #19
- docs/specs/demand-aggregation.md · 🟠 30 · #19
- docs/specs/job-pipeline.md · 🟠 30 · #19
- docs/specs/role-dashboard-evidence.md · 🟠 30 · #19

## 있었던 일 / History

| PR | 상태 / State | 위험 / Risk | 바뀐 곳 / Files | 의도 / Intent | 물을 것 / Question |
| --- | --- | --- | --- | --- | --- |
| #3 RoleAtlas 하네스와 기존 기획·시안을 main에 반영 | closed | 🔴 100 | .agents/skills/roleatlas-adr/SKILL.md, .agents/skills/roleatlas-design/SKILL.md, .agents/skills/roleatlas-exec-plan/SKILL.md, .agents/skills/roleatlas-intent/SKILL.md, .agents/skills/roleatlas-spec/SKILL.md, .agents/skills/roleatlas-verify/SKILL.md, .gitattributes, .githooks/pre-commit, .githooks/pre-push, .github/pull\_request\_template.md, .github/workflows/harness.yml, AGENTS.md, ARCHITECTURE.md, design/roleatlas-dashboard-preview.png, design/roleatlas-dashboard.html, design/roleatlas-stitch-dashboard.html, design/roleatlas-stitch-preview.png, docs/DESIGN.md, docs/GLOSSARY.md, docs/QUALITY.md, docs/SECURITY.md, docs/decisions/README.md, docs/design-docs/README.md, docs/design-docs/harness.md, docs/exec-plans/README.md, docs/exec-plans/active/README.md, docs/exec-plans/completed/README.md, docs/exec-plans/completed/harness.md, docs/exec-plans/completed/project-harness.md, docs/harness.md, docs/intents/README.md, docs/intents/accepted/README.md, docs/intents/draft/001-job-collection.md, docs/intents/draft/002-job-extraction.md, docs/intents/draft/003-role-clustering.md, docs/intents/draft/004-demand-analysis.md, docs/intents/draft/005-dashboard.md, docs/intents/draft/006-skill-normalization.md, docs/intents/draft/007-requirement-types.md, docs/intents/draft/008-job-deduplication.md, docs/intents/draft/009-job-filters.md, docs/intents/draft/010-demand-evidence.md, docs/intents/draft/011-demand-trends.md, docs/intents/draft/012-skill-associations.md, docs/intents/draft/013-role-comparison.md, docs/intents/draft/014-personal-skill-gap.md, docs/intents/draft/015-company-analysis.md, docs/intents/draft/016-emerging-roles.md, docs/intents/rejected/README.md, docs/specs/README.md, docs/templates/adr.md, docs/templates/design.md, docs/templates/exec-plan.md, docs/templates/intent.md, docs/templates/spec.md, intent.md, scripts/check-docs.mjs, scripts/check-docs.test.mjs, scripts/check-review.mjs, scripts/check-review.test.mjs, scripts/hooks.mjs, scripts/hooks.test.mjs, scripts/run-hook.mjs | \#\# 변경과 근거 | 영향받는 경로의 실패·재시도 사례를 어떤 검사로 확인했나요? |
| #22 feat(backend): Phase 1 백엔드 스캐폴드·Flyway V1·공개 ATS 3종 수집 배치 구현 | closed | 🔴 100 | .gitignore, backend/Dockerfile, backend/build.gradle, backend/gradle/wrapper/gradle-wrapper.jar, backend/gradle/wrapper/gradle-wrapper.properties, backend/gradlew, backend/gradlew.bat, backend/settings.gradle, backend/src/main/java/com/roleatlas/RoleAtlasApplication.java, backend/src/main/java/com/roleatlas/collector/client/AshbyAtsClient.java, backend/src/main/java/com/roleatlas/collector/client/AtsClient.java, backend/src/main/java/com/roleatlas/collector/client/FetchedAtsJob.java, backend/src/main/java/com/roleatlas/collector/client/GreenhouseAtsClient.java, backend/src/main/java/com/roleatlas/collector/client/LeverAtsClient.java, backend/src/main/java/com/roleatlas/collector/config/AtsSourcesProperties.java, backend/src/main/java/com/roleatlas/collector/config/BatchProperties.java, backend/src/main/java/com/roleatlas/collector/config/CollectorProperties.java, backend/src/main/java/com/roleatlas/collector/config/RestClientConfig.java, backend/src/main/java/com/roleatlas/collector/config/SchedulingConfig.java, backend/src/main/java/com/roleatlas/collector/service/AtsCollectorService.java, backend/src/main/java/com/roleatlas/collector/service/AtsSourceSyncService.java, backend/src/main/java/com/roleatlas/collector/service/BatchOnceRunner.java, backend/src/main/java/com/roleatlas/collector/service/BatchOrchestrator.java, backend/src/main/java/com/roleatlas/collector/service/CollectionRunResult.java, backend/src/main/java/com/roleatlas/collector/service/HtmlTextCleaner.java, backend/src/main/java/com/roleatlas/collector/service/JobMetadataClassifier.java, backend/src/main/java/com/roleatlas/collector/service/PiiMaskingService.java, backend/src/main/java/com/roleatlas/common/AtsType.java, backend/src/main/java/com/roleatlas/common/BatchRunStatus.java, backend/src/main/java/com/roleatlas/common/BatchTriggerType.java, backend/src/main/java/com/roleatlas/common/CompanyType.java, backend/src/main/java/com/roleatlas/common/ExtractionStatus.java, backend/src/main/java/com/roleatlas/common/JobDomain.java, backend/src/main/java/com/roleatlas/common/PostingStatus.java, backend/src/main/java/com/roleatlas/common/RequirementType.java, backend/src/main/java/com/roleatlas/common/RoleCategoryCode.java, backend/src/main/java/com/roleatlas/common/SeniorityLevel.java, backend/src/main/java/com/roleatlas/common/SkillItemType.java, backend/src/main/java/com/roleatlas/common/TextHashUtils.java, backend/src/main/java/com/roleatlas/common/TimeConfig.java, backend/src/main/java/com/roleatlas/dedup/config/DedupProperties.java, backend/src/main/java/com/roleatlas/dedup/service/CollectedJobCandidate.java, backend/src/main/java/com/roleatlas/dedup/service/DedupOutcome.java, backend/src/main/java/com/roleatlas/dedup/service/DeduplicationService.java, backend/src/main/java/com/roleatlas/dedup/service/ResponsibilitiesFingerprintService.java, backend/src/main/java/com/roleatlas/posting/domain/AtsCompanySource.java, backend/src/main/java/com/roleatlas/posting/domain/BatchRun.java, backend/src/main/java/com/roleatlas/posting/domain/JobPosting.java, backend/src/main/java/com/roleatlas/posting/domain/JobPostingSource.java, backend/src/main/java/com/roleatlas/posting/domain/JobRequirement.java, backend/src/main/java/com/roleatlas/posting/domain/RoleItemDemandSnapshot.java, backend/src/main/java/com/roleatlas/posting/domain/RoleItemDemandSnapshotId.java, backend/src/main/java/com/roleatlas/posting/domain/RoleSummarySnapshot.java, backend/src/main/java/com/roleatlas/posting/domain/Skill.java, backend/src/main/java/com/roleatlas/posting/domain/SkillAlias.java, backend/src/main/java/com/roleatlas/posting/repository/AtsCompanySourceRepository.java, backend/src/main/java/com/roleatlas/posting/repository/BatchRunRepository.java, backend/src/main/java/com/roleatlas/posting/repository/JobPostingRepository.java, backend/src/main/java/com/roleatlas/posting/repository/JobPostingSourceRepository.java, backend/src/main/java/com/roleatlas/posting/repository/SkillAliasRepository.java, backend/src/main/java/com/roleatlas/posting/repository/SkillRepository.java, backend/src/main/resources/application-batch-once.yml, backend/src/main/resources/application.yml, backend/src/main/resources/ats-sources.yml, backend/src/main/resources/db/migration/V1\_\_init\_schema.sql, backend/src/test/java/com/roleatlas/AtsCollectorPipelineIntegrationTest.java, backend/src/test/java/com/roleatlas/BatchOnceProfileIntegrationTest.java, backend/src/test/java/com/roleatlas/PostgresIntegrationTestBase.java, backend/src/test/java/com/roleatlas/SchemaAndSourceSyncIntegrationTest.java, backend/src/test/java/com/roleatlas/collector/service/HtmlTextCleanerTest.java, backend/src/test/java/com/roleatlas/collector/service/JobMetadataClassifierTest.java, backend/src/test/java/com/roleatlas/collector/service/PiiMaskingServiceTest.java, backend/src/test/java/com/roleatlas/dedup/service/ResponsibilitiesFingerprintServiceTest.java, backend/src/test/resources/application-test.yml, docker-compose.yml, docs/exec-plans/active/mvp-implementation.md | \#\# 변경 유형 | 영향받는 경로의 실패·재시도 사례를 어떤 검사로 확인했나요? |
| #1 하네스 문서 검증과 Git 훅, CI 및 독립 리뷰 기준 강화 | closed | 🔴 94 | .agents/skills/roleatlas-design/SKILL.md, .agents/skills/roleatlas-exec-plan/SKILL.md, .agents/skills/roleatlas-intent/SKILL.md, .agents/skills/roleatlas-spec/SKILL.md, .agents/skills/roleatlas-verify/SKILL.md, .gitattributes, .githooks/pre-commit, .githooks/pre-push, .github/pull\_request\_template.md, .github/workflows/harness.yml, AGENTS.md, ARCHITECTURE.md, docs/QUALITY.md, docs/design-docs/harness.md, docs/exec-plans/active/harness.md, docs/harness.md, docs/templates/design.md, docs/templates/exec-plan.md, docs/templates/intent.md, docs/templates/spec.md, scripts/check-docs.mjs, scripts/check-docs.test.mjs, scripts/check-review.mjs, scripts/check-review.test.mjs, scripts/hooks.mjs, scripts/hooks.test.mjs, scripts/run-hook.mjs | \#\# 변경과 근거 | 영향받는 경로의 실패·재시도 사례를 어떤 검사로 확인했나요? |
| #5 하네스 3단계 경량화 및 로컬 훅 최적화 | closed | 🔴 94 | .agents/skills/roleatlas-verify/SKILL.md, .githooks/pre-commit, .githooks/pre-push, .github/pull\_request\_template.md, AGENTS.md, ARCHITECTURE.md, docs/QUALITY.md, docs/design-docs/harness.md, docs/exec-plans/active/README.md, docs/exec-plans/active/harness-lightweight.md, docs/harness.md, scripts/change-scope.mjs, scripts/change-scope.test.mjs, scripts/check-review.mjs, scripts/check-review.test.mjs, scripts/hooks.test.mjs, scripts/run-hook.mjs | \#\# 변경 유형 | 영향받는 경로의 실패·재시도 사례를 어떤 검사로 확인했나요? |
| #26 refactor(harness): 하네스 3대 경량화(고위험 리뷰 한정·문서 동결·스킬 3종) 및 .gitignore 보강 | closed | 🔴 94 | .agents/skills/roleatlas-adr/SKILL.md, .agents/skills/roleatlas-design/SKILL.md, .agents/skills/roleatlas-doc-sync/SKILL.md, .agents/skills/roleatlas-exec-plan/SKILL.md, .agents/skills/roleatlas-intent/SKILL.md, .agents/skills/roleatlas-plan/SKILL.md, .agents/skills/roleatlas-plan/references/adr.md, .agents/skills/roleatlas-plan/references/design.md, .agents/skills/roleatlas-plan/references/intent-spec.md, .agents/skills/roleatlas-spec/SKILL.md, .agents/skills/roleatlas-sync/SKILL.md, .agents/skills/roleatlas-verify/SKILL.md, .github/pull\_request\_template.md, .gitignore, AGENTS.md, ARCHITECTURE.md, README.md, docs/QUALITY.md, docs/decisions/README.md, docs/design-docs/README.md, docs/design-docs/harness.md, docs/exec-plans/active/README.md, docs/exec-plans/active/mvp-implementation.md, docs/exec-plans/active/roleatlas-next-steps.md, docs/harness.md, intent.md, scripts/check-docs.mjs, scripts/check-docs.test.mjs, scripts/check-review.mjs, scripts/check-review.test.mjs | \#\# 변경 유형 | 영향받는 경로의 실패·재시도 사례를 어떤 검사로 확인했나요? |
| #28 feat(backend): Phase 2 Spring AI 2.1 멀티 LLM 추출·429 중단/재개·정규화·6개월 IT 집계 구현 | open | 🔴 94 | backend/build.gradle, backend/src/main/java/com/roleatlas/aggregation/config/AggregationProperties.java, backend/src/main/java/com/roleatlas/aggregation/service/AggregationService.java, backend/src/main/java/com/roleatlas/collector/service/BatchOrchestrator.java, backend/src/main/java/com/roleatlas/collector/service/PiiMaskingService.java, backend/src/main/java/com/roleatlas/extraction/config/ActiveLlmDescriptor.java, backend/src/main/java/com/roleatlas/extraction/config/LlmClientConfig.java, backend/src/main/java/com/roleatlas/extraction/config/LlmProperties.java, backend/src/main/java/com/roleatlas/extraction/dto/ExtractedJobDto.java, backend/src/main/java/com/roleatlas/extraction/dto/ExtractedRequirementItem.java, backend/src/main/java/com/roleatlas/extraction/service/ExtractionPromptBuilder.java, backend/src/main/java/com/roleatlas/extraction/service/ExtractionRunResult.java, backend/src/main/java/com/roleatlas/extraction/service/GroundingVerifier.java, backend/src/main/java/com/roleatlas/extraction/service/LlmExtractionOrchestrator.java, backend/src/main/java/com/roleatlas/extraction/service/LlmExtractionService.java, backend/src/main/java/com/roleatlas/extraction/service/LlmProviderException.java, backend/src/main/java/com/roleatlas/extraction/service/NormalizationService.java, backend/src/main/java/com/roleatlas/extraction/service/RateLimitClassifier.java, backend/src/main/java/com/roleatlas/extraction/service/RateLimitPausedException.java, backend/src/main/java/com/roleatlas/posting/domain/BatchRun.java, backend/src/main/java/com/roleatlas/posting/domain/JobPosting.java, backend/src/main/java/com/roleatlas/posting/repository/JobPostingRepository.java, backend/src/main/java/com/roleatlas/posting/repository/JobRequirementRepository.java, backend/src/main/java/com/roleatlas/posting/repository/RoleItemDemandSnapshotRepository.java, backend/src/main/java/com/roleatlas/posting/repository/RoleSummarySnapshotRepository.java, backend/src/main/java/com/roleatlas/posting/repository/SkillRepository.java, backend/src/main/resources/application.yml, backend/src/test/java/com/roleatlas/DemandAggregationIntegrationTest.java, backend/src/test/java/com/roleatlas/GoogleGenAiRetryDisabledIntegrationTest.java, backend/src/test/java/com/roleatlas/LlmExtractionPipelineIntegrationTest.java, backend/src/test/java/com/roleatlas/RateLimitAndProviderWiringIntegrationTest.java, backend/src/test/java/com/roleatlas/collector/service/PiiMaskingServiceTest.java, backend/src/test/java/com/roleatlas/extraction/service/ExtractionPromptBuilderTest.java, backend/src/test/java/com/roleatlas/extraction/service/GroundingVerifierTest.java, backend/src/test/java/com/roleatlas/extraction/service/RateLimitClassifierTest.java, backend/src/test/resources/application-test.yml, docker-compose.yml, docs/exec-plans/active/mvp-implementation.md | \#\# 변경 유형 | 영향받는 경로의 실패·재시도 사례를 어떤 검사로 확인했나요? |
| #27 chore(design): Remix SaaS 관리자·워크스페이스 시안 프로토타입 추가 | closed | 🔴 78 | design/roleatlas-remix-saas-admin-and-workspace/.aistudio/artifacts/brain/47dcb9ef-1cbf-457f-8e9a-69e1f6328679/.system\_generated/logs/media/step\_243\_media\_0.png, design/roleatlas-remix-saas-admin-and-workspace/.aistudio/artifacts/brain/47dcb9ef-1cbf-457f-8e9a-69e1f6328679/implementation\_plan.md, design/roleatlas-remix-saas-admin-and-workspace/.aistudio/artifacts/brain/47dcb9ef-1cbf-457f-8e9a-69e1f6328679/implementation\_plan.md.metadata.json, design/roleatlas-remix-saas-admin-and-workspace/README.md, design/roleatlas-remix-saas-admin-and-workspace/bun.lock, design/roleatlas-remix-saas-admin-and-workspace/index.html, design/roleatlas-remix-saas-admin-and-workspace/metadata.json, design/roleatlas-remix-saas-admin-and-workspace/package.json, design/roleatlas-remix-saas-admin-and-workspace/public/assets/aistudio/image\_f7f807d3.png, design/roleatlas-remix-saas-admin-and-workspace/src/App.tsx, design/roleatlas-remix-saas-admin-and-workspace/src/components/ExperienceCompareSection.tsx, design/roleatlas-remix-saas-admin-and-workspace/src/components/FeedbackOverlays.tsx, design/roleatlas-remix-saas-admin-and-workspace/src/components/Footer.tsx, design/roleatlas-remix-saas-admin-and-workspace/src/components/Header.tsx, design/roleatlas-remix-saas-admin-and-workspace/src/components/HeroFilterBar.tsx, design/roleatlas-remix-saas-admin-and-workspace/src/components/Icons.tsx, design/roleatlas-remix-saas-admin-and-workspace/src/components/KeywordTableSection.tsx, design/roleatlas-remix-saas-admin-and-workspace/src/components/KpiStrip.tsx, design/roleatlas-remix-saas-admin-and-workspace/src/components/RecommendationPanel.tsx, design/roleatlas-remix-saas-admin-and-workspace/src/components/StackFrequencySection.tsx, design/roleatlas-remix-saas-admin-and-workspace/src/components/ThemeSettingsDrawer.tsx, design/roleatlas-remix-saas-admin-and-workspace/src/data/mockData.ts, design/roleatlas-remix-saas-admin-and-workspace/src/data/themes.ts, design/roleatlas-remix-saas-admin-and-workspace/src/main.tsx, design/roleatlas-remix-saas-admin-and-workspace/src/styles/app.css, design/roleatlas-remix-saas-admin-and-workspace/src/styles/tokens.css, design/roleatlas-remix-saas-admin-and-workspace/src/types/roleAtlas.ts, design/roleatlas-remix-saas-admin-and-workspace/src/utils/roleHelpers.ts, design/roleatlas-remix-saas-admin-and-workspace/src/vite-env.d.ts, design/roleatlas-remix-saas-admin-and-workspace/tsconfig.json, design/roleatlas-remix-saas-admin-and-workspace/vite.config.ts | \#\# 변경 유형 | 영향받는 경로의 실패·재시도 사례를 어떤 검사로 확인했나요? |
| #15 fix(harness): check-docs.mjs에 roleatlas-doc-sync 및 추가 프로젝트 스킬 검증 확장 | closed | 🔴 72 | docs/QUALITY.md, scripts/check-docs.mjs, scripts/check-docs.test.mjs | \#\# 변경 유형 | 영향받는 경로의 실패·재시도 사례를 어떤 검사로 확인했나요? |
| #18 feat(harness): 소규모 일반 실행 코드의 사용자 선택적 독립 리뷰 면제 추가 | closed | 🔴 72 | .github/pull\_request\_template.md, AGENTS.md, docs/QUALITY.md, docs/design-docs/harness.md, docs/harness.md, scripts/check-review.mjs, scripts/check-review.test.mjs | \#\# 변경 유형 | 영향받는 경로의 실패·재시도 사례를 어떤 검사로 확인했나요? |
| #4 로컬 작업 파일과 테스트 결과를 .gitignore에 추가 | closed | 🟠 32 | .gitignore | \#\# 변경과 근거 | 기존 호출 경로에서 예상 동작을 확인할 검사가 있나요? |
| #17 chore: .visual-explainer 폴더를 .gitignore에 추가 | closed | 🟠 32 | .gitignore | \#\# 변경 유형 | 기존 호출 경로에서 예상 동작을 확인할 검사가 있나요? |
| #19 docs: MVP 통합 기술 설계(파이프라인·조회 API·대시보드) 작성 및 문서 동기화 | closed | 🟠 30 | ARCHITECTURE.md, README.md, docs/decisions/0001-job-posting-sources.md, docs/decisions/0002-free-tier-tech-stack.md, docs/decisions/0003-language-and-framework.md, docs/design-docs/README.md, docs/design-docs/mvp-api-dashboard.md, docs/design-docs/mvp-data-pipeline.md, docs/exec-plans/active/roleatlas-next-steps.md, docs/specs/demand-aggregation.md, docs/specs/job-pipeline.md, docs/specs/role-dashboard-evidence.md, intent.md | \#\# 변경 유형 | 기존 호출 경로에서 예상 동작을 확인할 검사가 있나요? |
| #10 docs: 1인 무료 수준 기술 스택 ADR 제안 (0002) | closed | 🟢 20 | docs/decisions/0002-free-tier-tech-stack.md | \#\# 변경 요약 | 변경된 화면이나 문서의 예시를 확인했나요? |
| #7 docs: MVP 기획 방향 확정 및 채택 기획 9건 반영 | closed | 🟢 18 | docs/exec-plans/active/roleatlas-next-steps.md, docs/intents/README.md, docs/intents/accepted/001-job-collection.md, docs/intents/accepted/002-job-extraction.md, docs/intents/accepted/003-role-clustering.md, docs/intents/accepted/004-demand-analysis.md, docs/intents/accepted/005-dashboard.md, docs/intents/accepted/006-skill-normalization.md, docs/intents/accepted/007-requirement-types.md, docs/intents/accepted/008-job-deduplication.md, docs/intents/accepted/010-demand-evidence.md, intent.md | \#\# 변경 유형 | 변경된 화면이나 문서의 예시를 확인했나요? |
| #13 docs: ADR 0001 실측·재검토 최종 확정 및 기획·명세·실행 계획 일괄 정합성 정리 | closed | 🟢 18 | README.md, docs/decisions/0001-job-posting-sources.md, docs/decisions/README.md, docs/exec-plans/active/roleatlas-next-steps.md, docs/intents/accepted/001-job-collection.md, docs/intents/accepted/002-job-extraction.md, docs/intents/accepted/003-role-clustering.md, docs/intents/accepted/005-dashboard.md, docs/intents/accepted/010-demand-evidence.md, docs/intents/draft/009-job-filters.md, docs/specs/demand-aggregation.md, docs/specs/job-pipeline.md, docs/specs/role-dashboard-evidence.md, intent.md | \#\# 변경 유형 | 변경된 화면이나 문서의 예시를 확인했나요? |
| #2 하네스 도입 결과를 기록하고 실행 계획을 완료 폴더로 이동 | closed | 🟢 8 | docs/design-docs/harness.md, docs/exec-plans/completed/README.md, docs/exec-plans/completed/harness.md | \#\# 변경과 근거 | 변경된 화면이나 문서의 예시를 확인했나요? |
| #6 Context7 문서 조회 지침 및 하네스 경량화 완료 계획 반영 | closed | 🟢 8 | AGENTS.md, docs/exec-plans/active/README.md, docs/exec-plans/active/harness-lightweight.md, docs/exec-plans/active/roleatlas-next-steps.md, docs/exec-plans/completed/README.md, docs/exec-plans/completed/harness-lightweight.md | \#\# 변경 유형 | 변경된 화면이나 문서의 예시를 확인했나요? |
| #8 docs: MVP 기능 명세 3개 작성 | closed | 🟢 8 | docs/exec-plans/active/roleatlas-next-steps.md, docs/specs/README.md, docs/specs/demand-aggregation.md, docs/specs/job-pipeline.md, docs/specs/role-dashboard-evidence.md, intent.md | \#\# 변경 유형 | 변경된 화면이나 문서의 예시를 확인했나요? |
| #9 docs: 국내 IT 신입·인턴 공고 출처 선정 ADR 제안 (0001) | closed | 🟢 8 | docs/decisions/0001-job-posting-sources.md | \#\# 변경 유형 | 변경된 화면이나 문서의 예시를 확인했나요? |
| #11 docs: ADR 0001·0002 사용자 결정 반영 및 결정 목차·실행 계획 동기화 | closed | 🟢 8 | docs/decisions/0001-job-posting-sources.md, docs/decisions/0002-free-tier-tech-stack.md, docs/decisions/README.md, docs/exec-plans/active/roleatlas-next-steps.md | \#\# 변경 요약 | 변경된 화면이나 문서의 예시를 확인했나요? |
| #12 docs: PR 병합 전 Codex 리뷰 확인 규칙 반영 및 ADR 0002 비용 정책 정합성 수정 | closed | 🟢 8 | AGENTS.md, docs/QUALITY.md, docs/decisions/0002-free-tier-tech-stack.md, docs/harness.md | \#\# 변경 유형 | 변경된 화면이나 문서의 예시를 확인했나요? |
| #14 docs: 문서 일괄 정합성 정리 프로젝트 스킬(roleatlas-doc-sync) 추가 | closed | 🟢 8 | .agents/skills/roleatlas-doc-sync/SKILL.md, AGENTS.md, ARCHITECTURE.md, README.md | \#\# 변경 유형 | 변경된 화면이나 문서의 예시를 확인했나요? |
| #16 docs: ADR 0003 언어·프레임워크 확정 및 관련 문서 동기화 | closed | 🟢 8 | ARCHITECTURE.md, README.md, docs/decisions/0001-job-posting-sources.md, docs/decisions/0002-free-tier-tech-stack.md, docs/decisions/0003-language-and-framework.md, docs/decisions/README.md, docs/exec-plans/active/roleatlas-next-steps.md, intent.md | \#\# 변경 유형 | 변경된 화면이나 문서의 예시를 확인했나요? |
| #20 docs: RoleAtlas MVP 4단계 구현 실행 계획 작성 | closed | 🟢 8 | docs/design-docs/mvp-data-pipeline.md, docs/exec-plans/active/README.md, docs/exec-plans/active/mvp-implementation.md | \#\# 변경 유형 | 변경된 화면이나 문서의 예시를 확인했나요? |
| #21 docs: /grill-me 확정 사항 반영(비개발 선축적·Jaccard 0.80·ats-sources.yml·batch-once·패키지 구조) | closed | 🟢 8 | docs/design-docs/mvp-data-pipeline.md, docs/exec-plans/active/mvp-implementation.md, docs/exec-plans/active/roleatlas-next-steps.md, docs/intents/accepted/001-job-collection.md, docs/specs/demand-aggregation.md, docs/specs/job-pipeline.md, intent.md | \#\# 변경 유형 | 변경된 화면이나 문서의 예시를 확인했나요? |

## 근거 / Source

PR 25건 / 25 PRs · `AtraFelis/RoleAtlas` 열린 PR 전체와 최근 30일 안에 업데이트된 닫힌 PR / all open PRs and closed PRs updated in the last 30 days
