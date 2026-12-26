import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  type ExperienceGapItemDto,
  type ExperienceGapTag,
  useExperienceGapQuery,
} from '../api/experienceGapApi';
import { useEvidenceQuery, useRolesQuery } from '../api/queries';
import type { RequirementTypeFilter, SkillItemType } from '../api/types';
import { AppShell } from '../components/AppShell';
import { EvidenceDrawer } from '../components/EvidenceDrawer';
import { FeatureGate } from '../components/FeatureGate';
import { Icon } from '../components/Icons';
import '../styles/phase5d.css';
import {
  REQUIREMENT_FILTER_OPTIONS,
  formatPercentage,
  parseRequirementTypeFilterWithStatus,
} from '../utils/format';

type ViewMode = 'dumbbell' | 'matrix';
type CategoryFilter = 'ALL' | SkillItemType;

const GAP_TAG_META: Record<
  ExperienceGapTag,
  { label: string; className: string }
> = {
  EXPERIENCED_KEY: { label: '경력 핵심', className: 'is-experienced-key' },
  COMMON_CORE: { label: '공통 필수', className: 'is-common-core' },
  ENTRY_HIGHER: { label: '신입 비중 높음', className: 'is-entry-higher' },
  NEUTRAL: { label: '일반', className: 'is-neutral' },
};

const ITEM_TYPE_LABELS: Record<SkillItemType, string> = {
  TECH_STACK: '기술 스택',
  COMPETENCY: '직무 역량',
};

function parseViewModeWithStatus(raw: string | null): {
  value: ViewMode;
  wasInvalid: boolean;
} {
  if (raw === null || raw === '') {
    return { value: 'dumbbell', wasInvalid: false };
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'dumbbell' || normalized === 'matrix') {
    return { value: normalized, wasInvalid: false };
  }
  return { value: 'dumbbell', wasInvalid: true };
}

function formatGapDelta(value: number): string {
  const fixed = Math.abs(value).toFixed(1);
  if (value > 0) return `+${fixed}%p`;
  if (value < 0) return `-${fixed}%p`;
  return '0.0%p';
}

function clampPct(value: number): number {
  return Math.max(0, Math.min(100, value));
}

export const ExperienceGapPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  const [selectedEvidenceItem, setSelectedEvidenceItem] =
    useState<ExperienceGapItemDto | null>(null);
  const [evidencePage, setEvidencePage] = useState(0);

  const rolesQuery = useRolesQuery();
  const rolesData = rolesQuery.data;

  const rawRoleParam = searchParams.get('role');
  const parsedType = parseRequirementTypeFilterWithStatus(
    searchParams.get('type'),
  );
  const parsedView = parseViewModeWithStatus(searchParams.get('view'));

  const requirementType: RequirementTypeFilter = parsedType.value;
  const viewMode: ViewMode = parsedView.value;

  const validRoleCodes = useMemo(
    () => new Set(rolesData?.roles.map((role) => role.roleCode) ?? []),
    [rolesData],
  );

  const normalizedRoleParam = rawRoleParam
    ? rawRoleParam.trim().toUpperCase()
    : null;

  const isRoleInvalid = Boolean(
    rolesData && normalizedRoleParam && !validRoleCodes.has(normalizedRoleParam),
  );

  const resolvedRoleCode = useMemo(() => {
    if (!rolesData) return null;
    if (normalizedRoleParam && validRoleCodes.has(normalizedRoleParam)) {
      return normalizedRoleParam;
    }
    return rolesData.defaultRoleCode;
  }, [normalizedRoleParam, rolesData, validRoleCodes]);

  useEffect(() => {
    const hasInvalid =
      parsedType.wasInvalid || parsedView.wasInvalid || isRoleInvalid;
    if (!hasInvalid) return;

    const recoveredFields: string[] = [];
    const nextParams = new URLSearchParams(searchParams);
    if (isRoleInvalid) {
      nextParams.delete('role');
      recoveredFields.push('직무');
    }
    if (parsedType.wasInvalid) {
      nextParams.delete('type');
      recoveredFields.push('요구 구분');
    }
    if (parsedView.wasInvalid) {
      nextParams.delete('view');
      recoveredFields.push('보기 모드');
    }

    setRecoveryNotice(
      `유효하지 않은 URL 조건(${recoveredFields.join(', ')})을 기본값으로 복구했습니다.`,
    );
    setSearchParams(nextParams, { replace: true });
  }, [
    isRoleInvalid,
    parsedType.wasInvalid,
    parsedView.wasInvalid,
    searchParams,
    setSearchParams,
  ]);

  const gapQuery = useExperienceGapQuery(resolvedRoleCode, requirementType);
  const gapData = gapQuery.data;

  const evidenceQuery = useEvidenceQuery({
    roleCode: resolvedRoleCode,
    skillId: selectedEvidenceItem?.skillId ?? null,
    requirementType,
    page: evidencePage,
    size: 20,
  });

  useEffect(() => {
    setEvidencePage(0);
  }, [resolvedRoleCode, selectedEvidenceItem?.skillId, requirementType]);

  useEffect(() => {
    if (gapData) {
      document.title = `${gapData.roleName} 연차별 역량 격차 비교 | RoleAtlas`;
    } else {
      document.title = '연차별 역량 격차 비교 | RoleAtlas';
    }
  }, [gapData]);

  const filteredItems = useMemo(() => {
    if (!gapData) return [];
    if (categoryFilter === 'ALL') return gapData.items;
    return gapData.items.filter((item) => item.itemType === categoryFilter);
  }, [categoryFilter, gapData]);

  const handleRoleChange = useCallback(
    (nextRoleCode: string) => {
      setRecoveryNotice(null);
      setSelectedEvidenceItem(null);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set('role', nextRoleCode);
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const handleRequirementTypeChange = useCallback(
    (nextType: RequirementTypeFilter) => {
      setRecoveryNotice(null);
      const nextParams = new URLSearchParams(searchParams);
      if (nextType === 'ALL') {
        nextParams.delete('type');
      } else {
        nextParams.set('type', nextType);
      }
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const handleViewModeChange = useCallback(
    (nextView: ViewMode) => {
      setRecoveryNotice(null);
      const nextParams = new URLSearchParams(searchParams);
      if (nextView === 'dumbbell') {
        nextParams.delete('view');
      } else {
        nextParams.set('view', nextView);
      }
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const handleOpenEvidence = useCallback((item: ExperienceGapItemDto) => {
    setEvidencePage(0);
    setSelectedEvidenceItem(item);
  }, []);

  const handleCloseEvidence = useCallback(() => {
    setSelectedEvidenceItem(null);
  }, []);

  return (
    <AppShell>
      <FeatureGate
        featureKey="experienceGap"
        title="연차별 역량 격차 비교"
        description="동일 직무 내 신입·주니어(0~2년)와 경력(3년+) 간 요구 비율 격차를 비교합니다."
      >
        <div className="exp-gap-page">
          {recoveryNotice && (
            <div className="recovery-banner" role="status">
              <span>{recoveryNotice}</span>
              <button
                type="button"
                className="recovery-banner__dismiss"
                onClick={() => setRecoveryNotice(null)}
                aria-label="복구 안내 닫기"
              >
                닫기
              </button>
            </div>
          )}

          <section className="hero-card" aria-labelledby="exp-gap-heading">
            <div className="hero-title-row">
              <div className="hero-title-group">
                <p className="hero-kicker mono">
                  EXPERIENCE GAP · INT-017 · 최근 6개월 기준
                </p>
                <h1 id="exp-gap-heading" className="hero-heading">
                  연차별 역량 격차 비교
                  {gapData && (
                    <span className="hero-heading__count">
                      {gapData.roleName}
                    </span>
                  )}
                </h1>
                <p className="hero-desc">
                  동일 직무 내 신입·주니어(0~2년)와 경력(3년+) 공고의 기술·역량
                  요구 비율 차이(%p)를 비교합니다.
                </p>
              </div>
            </div>

            <div className="exp-gap-controls">
              <div className="exp-gap-control-group">
                <label htmlFor="exp-gap-role-select" className="exp-gap-control-label">
                  분석 직무
                </label>
                <select
                  id="exp-gap-role-select"
                  className="exp-gap-select"
                  value={resolvedRoleCode ?? ''}
                  onChange={(event) => handleRoleChange(event.target.value)}
                  disabled={!rolesData}
                >
                  {(rolesData?.roles ?? []).map((role) => (
                    <option key={role.roleCode} value={role.roleCode}>
                      {role.roleName} ({role.totalPostings}건)
                    </option>
                  ))}
                </select>
              </div>

              <div className="exp-gap-control-group">
                <span className="exp-gap-control-label">요구 구분</span>
                <div
                  className="req-segment"
                  role="group"
                  aria-label="요구 구분 필터"
                >
                  {REQUIREMENT_FILTER_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={`req-segment__btn ${
                        requirementType === option.value ? 'is-active' : ''
                      }`}
                      aria-pressed={requirementType === option.value}
                      onClick={() => handleRequirementTypeChange(option.value)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="exp-gap-control-group">
                <span className="exp-gap-control-label">보기 모드</span>
                <div
                  className="req-segment"
                  role="group"
                  aria-label="시각화 보기 모드"
                >
                  <button
                    type="button"
                    className={`req-segment__btn ${
                      viewMode === 'dumbbell' ? 'is-active' : ''
                    }`}
                    aria-pressed={viewMode === 'dumbbell'}
                    onClick={() => handleViewModeChange('dumbbell')}
                  >
                    덤벨 차트
                  </button>
                  <button
                    type="button"
                    className={`req-segment__btn ${
                      viewMode === 'matrix' ? 'is-active' : ''
                    }`}
                    aria-pressed={viewMode === 'matrix'}
                    onClick={() => handleViewModeChange('matrix')}
                  >
                    역량 매트릭스 표
                  </button>
                </div>
              </div>
            </div>

            {gapData && (
              <div className="exp-gap-sample-strip" aria-label="연차 표본 구성">
                <p className="exp-gap-sample-strip__summary tabular">
                  신입·주니어 {gapData.entryJuniorPostings}건 · 경력{' '}
                  {gapData.experiencedPostings}건 · 경력 미명시{' '}
                  {gapData.unspecifiedExcludedCount}건(비교 제외)
                </p>
                <div className="exp-gap-sample-strip__legend">
                  <span className="exp-gap-legend-item">
                    <span
                      className="exp-gap-legend-dot is-entry"
                      aria-hidden="true"
                    />
                    신입·주니어 (0~2년)
                  </span>
                  <span className="exp-gap-legend-item">
                    <span
                      className="exp-gap-legend-dot is-experienced"
                      aria-hidden="true"
                    />
                    경력 (3년+)
                  </span>
                </div>
              </div>
            )}
          </section>

          {gapQuery.isLoading ? (
            <section className="state-panel">
              <h2 className="state-panel__title">
                연차별 역량 격차 데이터를 불러오는 중입니다
              </h2>
              <p className="state-panel__desc">잠시만 기다려 주세요.</p>
            </section>
          ) : gapQuery.error ? (
            <section className="state-panel is-error" role="alert">
              <Icon name="alert" size={20} />
              <h2 className="state-panel__title">
                연차별 역량 격차 데이터를 불러오지 못했습니다
              </h2>
              <p className="state-panel__desc">{gapQuery.error.message}</p>
              <button
                type="button"
                className="action-btn"
                onClick={() => gapQuery.refetch()}
              >
                <Icon name="refresh" size={14} />
                <span>다시 시도</span>
              </button>
            </section>
          ) : gapData ? (
            <>
              <section
                className="exp-gap-summary-card"
                aria-labelledby="exp-gap-rule-summary-heading"
              >
                <div className="exp-gap-summary-card__header">
                  <span className="exp-gap-summary-card__badge">
                    규칙 기반 요약
                  </span>
                  <h2
                    id="exp-gap-rule-summary-heading"
                    className="exp-gap-summary-card__title"
                  >
                    통계 기반 규칙 요약
                  </h2>
                </div>
                <p className="exp-gap-summary-card__text">
                  {gapData.ruleSummary.summaryText}
                </p>
                <p className="exp-gap-summary-card__note">
                  실제 집계된 공통 필수(양측 25% 이상, |격차| &lt; 15%p) 및 경력
                  핵심(+15%p 이상) 항목을 바탕으로 자동 생성된 결정론적
                  요약입니다.
                </p>
              </section>

              {!gapData.sufficientSample ? (
                <section
                  className="state-panel"
                  aria-labelledby="exp-gap-insufficient-heading"
                >
                  <span className="status-badge is-warning">표본 부족</span>
                  <h2
                    id="exp-gap-insufficient-heading"
                    className="state-panel__title"
                  >
                    신입·주니어 또는 경력 표본이 {gapData.minPerGroup}건 미만입니다
                  </h2>
                  <p className="state-panel__desc">
                    신뢰할 수 있는 연차 비교를 위해 신입·주니어({gapData.entryJuniorPostings}
                    건)와 경력({gapData.experiencedPostings}건) 각각 최소{' '}
                    {gapData.minPerGroup}건 이상의 공고가 필요합니다. 표본이
                    충분한 다른 직무를 선택해 확인해 주세요.
                  </p>
                </section>
              ) : (
                <section
                  className="exp-gap-surface"
                  aria-labelledby="exp-gap-chart-heading"
                >
                  <div className="exp-gap-surface__toolbar">
                    <h2
                      id="exp-gap-chart-heading"
                      className="exp-gap-surface__heading"
                    >
                      {viewMode === 'dumbbell'
                        ? '연차별 요구 비율 덤벨 차트'
                        : '연차별 역량 매트릭스 표'}
                      <span className="hero-heading__count">
                        {filteredItems.length}개 항목
                      </span>
                    </h2>

                    <div className="exp-gap-toolbar-actions">
                      <div
                        className="req-segment"
                        role="group"
                        aria-label="항목 유형 필터"
                      >
                        {(
                          [
                            { value: 'ALL', label: '전체' },
                            { value: 'TECH_STACK', label: '기술 스택' },
                            { value: 'COMPETENCY', label: '직무 역량' },
                          ] as const
                        ).map((cat) => (
                          <button
                            key={cat.value}
                            type="button"
                            className={`req-segment__btn ${
                              categoryFilter === cat.value ? 'is-active' : ''
                            }`}
                            aria-pressed={categoryFilter === cat.value}
                            onClick={() => setCategoryFilter(cat.value)}
                          >
                            {cat.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {filteredItems.length === 0 ? (
                    <div className="state-panel is-inline">
                      <p className="state-panel__title">
                        선택한 조건에 해당하는 비교 항목이 없습니다
                      </p>
                      <p className="state-panel__desc">
                        다른 항목 유형이나 요구 구분을 선택해 보세요.
                      </p>
                    </div>
                  ) : viewMode === 'dumbbell' ? (
                    <ol
                      className="exp-gap-dumbbell-list"
                      aria-label="연차별 역량 격차 덤벨 차트"
                    >
                      {filteredItems.map((item) => {
                        const tagMeta = GAP_TAG_META[item.gapTag];
                        const entryX = 12 + clampPct(item.entryJuniorPct) * 2.16;
                        const expX = 12 + clampPct(item.experiencedPct) * 2.16;
                        const entryPctText =
                          formatPercentage(item.entryJuniorPct) ?? '0%';
                        const expPctText =
                          formatPercentage(item.experiencedPct) ?? '0%';
                        const deltaText = formatGapDelta(item.gapPctPoints);

                        return (
                          <li key={item.skillId}>
                            <button
                              type="button"
                              className="exp-gap-dumbbell-row"
                              onClick={() => handleOpenEvidence(item)}
                              aria-label={`${item.canonicalName} 근거 공고 보기 (신입·주니어 ${entryPctText}, 경력 ${expPctText}, 격차 ${deltaText}, ${tagMeta.label})`}
                            >
                              <div className="exp-gap-dumbbell-row__info">
                                <span className="exp-gap-dumbbell-row__name">
                                  {item.canonicalName}
                                </span>
                                <span className="exp-gap-dumbbell-row__sub tabular">
                                  {ITEM_TYPE_LABELS[item.itemType]} · 신입{' '}
                                  {entryPctText} ({item.entryJuniorCount}건) /
                                  경력 {expPctText} ({item.experiencedCount}건)
                                </span>
                              </div>

                              <div className="exp-gap-dumbbell-row__chart">
                                <svg
                                  className="exp-gap-dumbbell-svg"
                                  viewBox="0 0 240 28"
                                  role="img"
                                  aria-label={`${item.canonicalName} 신입·주니어 ${entryPctText}, 경력 ${expPctText}`}
                                >
                                  <title>
                                    {`${item.canonicalName}: 신입·주니어 ${entryPctText}, 경력 ${expPctText} (${deltaText})`}
                                  </title>
                                  <line
                                    x1="12"
                                    y1="14"
                                    x2="228"
                                    y2="14"
                                    className="exp-gap-dumbbell-track"
                                  />
                                  <line
                                    x1={entryX}
                                    y1="14"
                                    x2={expX}
                                    y2="14"
                                    className="exp-gap-dumbbell-connector"
                                  />
                                  <circle
                                    cx={entryX}
                                    cy="14"
                                    r="6"
                                    className="exp-gap-dumbbell-dot-entry"
                                  />
                                  <circle
                                    cx={expX}
                                    cy="14"
                                    r="6"
                                    className="exp-gap-dumbbell-dot-experienced"
                                  />
                                </svg>
                                <div
                                  className="exp-gap-dumbbell-axis mono"
                                  aria-hidden="true"
                                >
                                  <span>0%</span>
                                  <span>50%</span>
                                  <span>100%</span>
                                </div>
                              </div>

                              <div className="exp-gap-dumbbell-row__metrics">
                                <span className="exp-gap-delta mono">
                                  {deltaText}
                                </span>
                                <span
                                  className={`exp-gap-tag ${tagMeta.className}`}
                                >
                                  {tagMeta.label}
                                </span>
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ol>
                  ) : (
                    <div className="exp-gap-table-wrap">
                      <table className="exp-gap-table">
                        <thead>
                          <tr>
                            <th scope="col">항목명</th>
                            <th scope="col">유형</th>
                            <th scope="col" className="is-num">
                              신입·주니어
                            </th>
                            <th scope="col" className="is-num">
                              경력
                            </th>
                            <th scope="col" className="is-num">
                              격차 (%p)
                            </th>
                            <th scope="col">분류</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredItems.map((item) => {
                            const tagMeta = GAP_TAG_META[item.gapTag];
                            const entryPctText =
                              formatPercentage(item.entryJuniorPct) ?? '0%';
                            const expPctText =
                              formatPercentage(item.experiencedPct) ?? '0%';
                            return (
                              <tr key={item.skillId}>
                                <td>
                                  <button
                                    type="button"
                                    className="exp-gap-item-link"
                                    onClick={() => handleOpenEvidence(item)}
                                  >
                                    {item.canonicalName}
                                  </button>
                                </td>
                                <td>{ITEM_TYPE_LABELS[item.itemType]}</td>
                                <td className="is-num tabular">
                                  {entryPctText} ({item.entryJuniorCount}건)
                                </td>
                                <td className="is-num tabular">
                                  {expPctText} ({item.experiencedCount}건)
                                </td>
                                <td className="is-num mono">
                                  {formatGapDelta(item.gapPctPoints)}
                                </td>
                                <td>
                                  <span
                                    className={`exp-gap-tag ${tagMeta.className}`}
                                  >
                                    {tagMeta.label}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}
            </>
          ) : null}
        </div>
      </FeatureGate>

      <EvidenceDrawer
        isOpen={selectedEvidenceItem !== null}
        requirementType={requirementType}
        selectedItemName={selectedEvidenceItem?.canonicalName ?? null}
        data={evidenceQuery.data}
        isLoading={evidenceQuery.isLoading}
        isFetching={evidenceQuery.isFetching}
        error={evidenceQuery.error}
        page={evidencePage}
        onPageChange={setEvidencePage}
        onRetry={() => evidenceQuery.refetch()}
        onClose={handleCloseEvidence}
      />
    </AppShell>
  );
};
