import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  useEvidenceQuery,
  useRolesQuery,
  useSkillCatalogQuery,
} from '../api/queries';
import {
  useDemandTrendsQuery,
  type TrendBucketDto,
  type TrendGranularity,
  type TrendPointDto,
  type TrendSeriesDto,
} from '../api/trendsAndCompaniesApi';
import type { RequirementTypeFilter } from '../api/types';
import { AppShell } from '../components/AppShell';
import { EvidenceDrawer } from '../components/EvidenceDrawer';
import { FeatureGate } from '../components/FeatureGate';
import { Icon } from '../components/Icons';
import {
  REQUIREMENT_FILTER_OPTIONS,
  parseRequirementTypeFilterWithStatus,
} from '../utils/format';
import '../styles/phase5f.css';

const MAX_SELECTED_SKILLS = 5;

const GRANULARITY_OPTIONS: { value: TrendGranularity; label: string }[] = [
  { value: 'MONTH', label: '월별 (최근 12개월)' },
  { value: 'QUARTER', label: '분기별 (최근 8분기)' },
];

interface ActiveEvidenceTarget {
  skillId: number;
  canonicalName: string;
  bucketKey: string;
}

interface HoveredPointInfo {
  bucketKey: string;
  totalPostings: number;
  lowSample: boolean;
  canonicalName: string;
  postingCount: number;
  percentage: number;
  deltaPctPoints: number | null;
}

function parseGranularityWithStatus(raw: string | null): {
  value: TrendGranularity;
  wasInvalid: boolean;
} {
  if (raw === null || raw === '') {
    return { value: 'MONTH', wasInvalid: false };
  }
  const normalized = raw.trim().toUpperCase();
  if (normalized === 'MONTH' || normalized === 'QUARTER') {
    return { value: normalized, wasInvalid: false };
  }
  return { value: 'MONTH', wasInvalid: true };
}

function parseSkillIdsWithStatus(raw: string | null): {
  value: number[];
  wasInvalid: boolean;
} {
  if (raw === null || raw === '') {
    return { value: [], wasInvalid: false };
  }
  const parts = raw.split(',');
  const ids: number[] = [];
  const seen = new Set<number>();
  let wasInvalid = false;

  for (const part of parts) {
    const trimmed = part.trim();
    if (!/^\d+$/.test(trimmed)) {
      wasInvalid = true;
      continue;
    }
    const num = Number(trimmed);
    if (!Number.isSafeInteger(num) || num <= 0) {
      wasInvalid = true;
      continue;
    }
    if (seen.has(num)) {
      wasInvalid = true;
      continue;
    }
    if (ids.length >= MAX_SELECTED_SKILLS) {
      wasInvalid = true;
      continue;
    }
    seen.add(num);
    ids.push(num);
  }
  return { value: ids, wasInvalid };
}

function formatTrendPct(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '공고 없음';
  return `${value.toFixed(1)}%`;
}

function formatDeltaPctPoints(delta: number | null): string {
  if (delta === null || !Number.isFinite(delta)) return '—';
  const sign = delta > 0 ? '+' : '';
  return `${sign}${delta.toFixed(1)}%p`;
}

const CHART_WIDTH = 820;
const CHART_HEIGHT = 290;
const PLOT_LEFT = 54;
const PLOT_RIGHT = 24;
const PLOT_TOP = 20;
const PLOT_BOTTOM = 52;
const PLOT_WIDTH = CHART_WIDTH - PLOT_LEFT - PLOT_RIGHT;
const PLOT_HEIGHT = CHART_HEIGHT - PLOT_TOP - PLOT_BOTTOM;
const Y_TICKS = [0, 25, 50, 75, 100];

export const TrendsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  const [skillSearch, setSkillSearch] = useState('');
  const [hoveredPoint, setHoveredPoint] = useState<HoveredPointInfo | null>(
    null,
  );
  const [activeEvidence, setActiveEvidence] =
    useState<ActiveEvidenceTarget | null>(null);
  const [evidencePage, setEvidencePage] = useState(0);

  const rolesQuery = useRolesQuery();
  const rolesData = rolesQuery.data;
  const catalogQuery = useSkillCatalogQuery();

  const rawRole = searchParams.get('role');
  const parsedGranularity = parseGranularityWithStatus(
    searchParams.get('granularity'),
  );
  const parsedType = parseRequirementTypeFilterWithStatus(
    searchParams.get('type'),
  );
  const rawSkillsParam = searchParams.get('skills');
  const parsedSkills = useMemo(
    () => parseSkillIdsWithStatus(rawSkillsParam),
    [rawSkillsParam],
  );

  const validRoleCodes = useMemo(
    () => new Set(rolesData?.roles.map((r) => r.roleCode) ?? []),
    [rolesData],
  );

  const normalizedRoleParam = rawRole ? rawRole.trim().toUpperCase() : null;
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

  const granularity = parsedGranularity.value;
  const requirementType: RequirementTypeFilter = parsedType.value;
  const explicitSkillIds = parsedSkills.value;

  const hasInvalidQuery =
    isRoleInvalid ||
    parsedGranularity.wasInvalid ||
    parsedType.wasInvalid ||
    parsedSkills.wasInvalid;

  useEffect(() => {
    if (!hasInvalidQuery) return;
    const recoveredFields: string[] = [];
    const nextParams = new URLSearchParams(searchParams);
    if (isRoleInvalid) {
      nextParams.delete('role');
      recoveredFields.push('직무');
    }
    if (parsedGranularity.wasInvalid) {
      nextParams.delete('granularity');
      recoveredFields.push('집계 주기');
    }
    if (parsedType.wasInvalid) {
      nextParams.delete('type');
      recoveredFields.push('요구 구분');
    }
    if (parsedSkills.wasInvalid) {
      if (parsedSkills.value.length > 0) {
        nextParams.set('skills', parsedSkills.value.join(','));
      } else {
        nextParams.delete('skills');
      }
      recoveredFields.push('선택 기술');
    }
    setRecoveryNotice(
      `유효하지 않은 URL 조건(${recoveredFields.join(', ')})을 기본값으로 복구했습니다.`,
    );
    setSearchParams(nextParams, { replace: true });
  }, [
    hasInvalidQuery,
    isRoleInvalid,
    parsedGranularity.wasInvalid,
    parsedSkills.value,
    parsedSkills.wasInvalid,
    parsedType.wasInvalid,
    searchParams,
    setSearchParams,
  ]);

  const trendsQuery = useDemandTrendsQuery(
    resolvedRoleCode,
    granularity,
    requirementType,
    explicitSkillIds,
  );
  const trendsData = trendsQuery.data;

  const evidenceQuery = useEvidenceQuery({
    roleCode: resolvedRoleCode,
    skillId: activeEvidence?.skillId ?? null,
    requirementType,
    periodBucket: activeEvidence?.bucketKey ?? null,
    page: evidencePage,
    size: 20,
  });

  useEffect(() => {
    setEvidencePage(0);
  }, [
    resolvedRoleCode,
    activeEvidence?.skillId,
    activeEvidence?.bucketKey,
    requirementType,
  ]);

  useEffect(() => {
    document.title = trendsData
      ? `${trendsData.roleName} 기술 수요 추이 | RoleAtlas`
      : '기술 수요 추이 | RoleAtlas';
  }, [trendsData]);

  const activeSeriesIds = useMemo(() => {
    if (explicitSkillIds.length > 0) {
      return explicitSkillIds;
    }
    return trendsData?.series.map((s) => s.skillId) ?? [];
  }, [explicitSkillIds, trendsData]);

  const activeSeriesIdSet = useMemo(
    () => new Set(activeSeriesIds),
    [activeSeriesIds],
  );

  const skillNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const item of catalogQuery.data?.skills ?? []) {
      map.set(item.skillId, item.canonicalName);
    }
    for (const s of trendsData?.series ?? []) {
      map.set(s.skillId, s.canonicalName);
    }
    return map;
  }, [catalogQuery.data, trendsData]);

  const filteredCatalogOptions = useMemo(() => {
    const all = catalogQuery.data?.skills ?? [];
    const q = skillSearch.trim().toLowerCase();
    const matched = q
      ? all.filter(
          (skill) =>
            skill.canonicalName.toLowerCase().includes(q) ||
            skill.aliases.some((alias) => alias.toLowerCase().includes(q)),
        )
      : all;
    return matched.slice(0, 16);
  }, [catalogQuery.data, skillSearch]);

  const updateParams = useCallback(
    (mutator: (next: URLSearchParams) => void) => {
      setRecoveryNotice(null);
      const next = new URLSearchParams(searchParams);
      mutator(next);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const handleRoleChange = useCallback(
    (nextRole: string) => {
      setActiveEvidence(null);
      setHoveredPoint(null);
      updateParams((next) => {
        next.set('role', nextRole);
        next.delete('skills');
      });
    },
    [updateParams],
  );

  const handleGranularityChange = useCallback(
    (nextGranularity: TrendGranularity) => {
      setActiveEvidence(null);
      setHoveredPoint(null);
      updateParams((next) => {
        if (nextGranularity === 'MONTH') {
          next.delete('granularity');
        } else {
          next.set('granularity', nextGranularity);
        }
      });
    },
    [updateParams],
  );

  const handleRequirementTypeChange = useCallback(
    (nextType: RequirementTypeFilter) => {
      setActiveEvidence(null);
      updateParams((next) => {
        if (nextType === 'ALL') {
          next.delete('type');
        } else {
          next.set('type', nextType);
        }
      });
    },
    [updateParams],
  );

  const handleToggleSkill = useCallback(
    (skillId: number) => {
      setActiveEvidence(null);
      const current = [...activeSeriesIds];
      const existsIdx = current.indexOf(skillId);
      let nextIds: number[];
      if (existsIdx >= 0) {
        nextIds = current.filter((id) => id !== skillId);
      } else {
        if (current.length >= MAX_SELECTED_SKILLS) {
          return;
        }
        nextIds = [...current, skillId];
      }
      updateParams((next) => {
        if (nextIds.length === 0) {
          next.delete('skills');
        } else {
          next.set('skills', nextIds.join(','));
        }
      });
    },
    [activeSeriesIds, updateParams],
  );

  const handleOpenEvidence = useCallback(
    (series: TrendSeriesDto, point: TrendPointDto) => {
      if (point.postingCount <= 0) return;
      setEvidencePage(0);
      setActiveEvidence({
        skillId: series.skillId,
        canonicalName: series.canonicalName,
        bucketKey: point.bucketKey,
      });
    },
    [],
  );

  const xCoord = useCallback((index: number, total: number) => {
    if (total <= 1) return PLOT_LEFT + PLOT_WIDTH / 2;
    return PLOT_LEFT + (index / (total - 1)) * PLOT_WIDTH;
  }, []);

  const yCoord = useCallback((pct: number) => {
    const clamped = Math.max(0, Math.min(100, pct));
    return PLOT_TOP + ((100 - clamped) / 100) * PLOT_HEIGHT;
  }, []);

  return (
    <AppShell>
      <FeatureGate
        featureKey="trends"
        title="기술 수요 추이"
        description="월별·분기별 공고 기준일에 따라 주요 기술 요구 비율과 변화폭(%p)을 추적합니다."
      >
        <div className="p5f-page">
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

          <section className="p5f-card" aria-labelledby="trends-page-title">
            <div className="p5f-header-row">
              <div>
                <p className="hero-kicker mono">DEMAND TRENDS · INT-011</p>
                <h1 id="trends-page-title" className="p5f-title">
                  기술 수요 추이
                </h1>
                <p className="p5f-subtitle">
                  공고 집계 기준일(KST)별 요구 비율과 직전 유효 기간 대비
                  변화량(%p)을 비교합니다. 공고가 없는 기간(0건)은 선을 끊어
                  0.0%와 구분 표시합니다.
                </p>
              </div>
              {trendsData && (
                <div className="hero-meta-row">
                  <span className="meta-pill mono">
                    조회 범위: 최근{' '}
                    {trendsData.granularity === 'MONTH' ? '12개월' : '8분기'}
                  </span>
                  <span className="meta-pill tabular">
                    유효 구간 {trendsData.validBucketCount}개
                  </span>
                </div>
              )}
            </div>

            <div className="p5f-controls-grid">
              <div className="p5f-control-group">
                <label htmlFor="trends-role-select" className="p5f-control-label">
                  직무
                </label>
                <select
                  id="trends-role-select"
                  className="p5f-select"
                  value={resolvedRoleCode ?? ''}
                  onChange={(e) => handleRoleChange(e.target.value)}
                  disabled={!rolesData}
                >
                  {(rolesData?.roles ?? []).map((role) => (
                    <option key={role.roleCode} value={role.roleCode}>
                      {role.roleName} ({role.totalPostings}건)
                    </option>
                  ))}
                </select>
              </div>

              <div className="p5f-control-group">
                <span className="p5f-control-label">집계 주기</span>
                <div
                  className="req-segment is-compact"
                  role="group"
                  aria-label="집계 주기 선택"
                >
                  {GRANULARITY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`req-segment__btn${
                        granularity === opt.value ? ' is-active' : ''
                      }`}
                      aria-pressed={granularity === opt.value}
                      onClick={() => handleGranularityChange(opt.value)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p5f-control-group">
                <span className="p5f-control-label">요구 구분</span>
                <div
                  className="req-segment is-compact"
                  role="group"
                  aria-label="요구 구분 필터"
                >
                  {REQUIREMENT_FILTER_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`req-segment__btn${
                        requirementType === opt.value ? ' is-active' : ''
                      }`}
                      aria-pressed={requirementType === opt.value}
                      onClick={() => handleRequirementTypeChange(opt.value)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="p5f-skill-picker">
              <div className="p5f-skill-picker__top">
                <span className="p5f-control-label">
                  비교 기술 선택 ({activeSeriesIds.length} / {MAX_SELECTED_SKILLS}
                  )
                </span>
                <span className="p5f-picker-hint">
                  {activeSeriesIds.length >= MAX_SELECTED_SKILLS
                    ? '최대 5개 기술까지 동시에 비교할 수 있습니다.'
                    : '미선택 시 해당 직무 상위 3개 기술이 자동 선택됩니다.'}
                </span>
              </div>

              <div className="p5f-skill-chips" aria-label="선택된 비교 기술">
                {activeSeriesIds.map((skillId, idx) => {
                  const name = skillNameById.get(skillId) ?? `#${skillId}`;
                  return (
                    <span key={skillId} className="p5f-skill-chip">
                      <span
                        className={`p5f-series-dot series-${idx % 5}`}
                        aria-hidden="true"
                      />
                      <span>{name}</span>
                      <button
                        type="button"
                        className="p5f-chip-remove"
                        aria-label={`${name} 비교에서 제거`}
                        onClick={() => handleToggleSkill(skillId)}
                      >
                        <Icon name="x" size={11} />
                      </button>
                    </span>
                  );
                })}
              </div>

              <div className="p5f-skill-search-row">
                <input
                  type="search"
                  className="p5f-search-input"
                  value={skillSearch}
                  onChange={(e) => setSkillSearch(e.target.value)}
                  placeholder="기술·역량 검색 후 추가 (예: Go, k8s, Java)"
                  aria-label="비교할 기술 검색"
                />
              </div>

              {filteredCatalogOptions.length > 0 && (
                <div className="p5f-picker-options" role="group" aria-label="기술 목록">
                  {filteredCatalogOptions.map((skill) => {
                    const isSelected = activeSeriesIdSet.has(skill.skillId);
                    const disabled =
                      !isSelected && activeSeriesIds.length >= MAX_SELECTED_SKILLS;
                    return (
                      <button
                        key={skill.skillId}
                        type="button"
                        className={`p5f-picker-option${
                          isSelected ? ' is-selected' : ''
                        }`}
                        aria-pressed={isSelected}
                        disabled={disabled}
                        onClick={() => handleToggleSkill(skill.skillId)}
                      >
                        {skill.canonicalName}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {trendsQuery.isLoading && !trendsData ? (
            <div className="state-panel">
              <h2 className="state-panel__title">
                수요 추이 데이터를 불러오는 중입니다
              </h2>
              <p className="state-panel__desc">잠시만 기다려 주세요.</p>
            </div>
          ) : trendsQuery.error && !trendsData ? (
            <div className="state-panel is-error" role="alert">
              <Icon name="alert" size={22} />
              <h2 className="state-panel__title">
                수요 추이 데이터를 불러오지 못했습니다
              </h2>
              <p className="state-panel__desc">{trendsQuery.error.message}</p>
              <button
                type="button"
                className="action-btn"
                onClick={() => trendsQuery.refetch()}
              >
                <Icon name="refresh" size={14} />
                <span>다시 시도</span>
              </button>
            </div>
          ) : trendsData ? (
            <>
              {!trendsData.sufficientData && (
                <div className="p5f-warning-callout" role="status">
                  <span className="status-badge is-warning">표본 주의</span>
                  <span>
                    선택한 직무의 유효 공고 구간이 {trendsData.validBucketCount}
                    개입니다. 추이 비교에는 최소 2개 이상의 유효 구간이
                    권장됩니다.
                  </span>
                </div>
              )}

              {trendsData.validBucketCount === 0 ||
              trendsData.series.length === 0 ? (
                <div className="state-panel">
                  <h2 className="state-panel__title">
                    표시할 시계열 데이터가 없습니다
                  </h2>
                  <p className="state-panel__desc">
                    선택한 직무·기간 조건에 추출 완료된 IT 공고가 아직 없습니다.
                  </p>
                </div>
              ) : (
                <>
                  <section
                    className="p5f-card"
                    aria-labelledby="trends-chart-heading"
                  >
                    <div className="p5f-chart-legend">
                      <div>
                        <h2
                          id="trends-chart-heading"
                          className="p5f-section-heading"
                        >
                          {trendsData.roleName} 요구 비율 추이 (%)
                        </h2>
                      </div>
                      <div className="p5f-legend-notes">
                        <span>
                          <span className="p5f-legend-line" aria-hidden="true" />
                          충분 표본 (5건 이상)
                        </span>
                        <span>
                          <span
                            className="p5f-legend-line is-dashed"
                            aria-hidden="true"
                          />
                          점선 · 소표본 (1~4건)
                        </span>
                        <span>선 끊김 · 공고 없음(0건)</span>
                      </div>
                    </div>

                    <div className="p5f-legend-items">
                      {trendsData.series.map((s, idx) => (
                        <span key={s.skillId} className="p5f-legend-item">
                          <span
                            className={`p5f-series-dot series-${idx % 5}`}
                            aria-hidden="true"
                          />
                          <span>{s.canonicalName}</span>
                        </span>
                      ))}
                    </div>

                    <div className="p5f-chart-wrap">
                      <svg
                        className="p5f-trend-svg"
                        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
                        role="img"
                        aria-label={`${trendsData.roleName} 기술 수요 추이 선 차트`}
                      >
                        {Y_TICKS.map((tick) => {
                          const y = yCoord(tick);
                          return (
                            <g key={tick}>
                              <line
                                className="p5f-grid-line"
                                x1={PLOT_LEFT}
                                y1={y}
                                x2={CHART_WIDTH - PLOT_RIGHT}
                                y2={y}
                              />
                              <text
                                className="p5f-axis-label"
                                x={PLOT_LEFT - 10}
                                y={y + 4}
                                textAnchor="end"
                              >
                                {tick}%
                              </text>
                            </g>
                          );
                        })}

                        {trendsData.buckets.map((bucket, idx) => {
                          const x = xCoord(idx, trendsData.buckets.length);
                          return (
                            <g key={bucket.bucketKey}>
                              <text
                                className={`p5f-axis-label${
                                  bucket.lowSample ? ' is-low-sample' : ''
                                }`}
                                x={x}
                                y={CHART_HEIGHT - 26}
                                textAnchor="middle"
                              >
                                {bucket.bucketKey}
                              </text>
                              <text
                                className="p5f-axis-label"
                                x={x}
                                y={CHART_HEIGHT - 10}
                                textAnchor="middle"
                              >
                                {bucket.totalPostings}건
                                {bucket.lowSample ? '*' : ''}
                              </text>
                            </g>
                          );
                        })}

                        {trendsData.series.map((s, seriesIdx) => {
                          const seriesClass = `series-${seriesIdx % 5}`;
                          const buckets = trendsData.buckets;
                          const pointsByBucket = new Map(
                            s.points.map((pt) => [pt.bucketKey, pt]),
                          );
                          return (
                            <g
                              key={s.skillId}
                              data-series-skill={s.canonicalName}
                            >
                              {buckets.slice(0, -1).map((bucket, i) => {
                                const nextBucket = buckets[i + 1];
                                const pt = pointsByBucket.get(bucket.bucketKey);
                                const nextPt = pointsByBucket.get(
                                  nextBucket.bucketKey,
                                );
                                if (
                                  !pt ||
                                  !nextPt ||
                                  pt.percentage === null ||
                                  nextPt.percentage === null
                                ) {
                                  return null;
                                }
                                const x1 = xCoord(i, buckets.length);
                                const y1 = yCoord(pt.percentage);
                                const x2 = xCoord(i + 1, buckets.length);
                                const y2 = yCoord(nextPt.percentage);
                                const isDashed =
                                  bucket.lowSample || nextBucket.lowSample;
                                return (
                                  <path
                                    key={`${s.skillId}-seg-${bucket.bucketKey}`}
                                    className={`p5f-series-path ${seriesClass}`}
                                    d={`M ${x1} ${y1} L ${x2} ${y2}`}
                                    strokeDasharray={
                                      isDashed ? '6 4' : undefined
                                    }
                                    data-dashed={isDashed ? 'true' : 'false'}
                                  />
                                );
                              })}

                              {buckets.map((bucket: TrendBucketDto, i) => {
                                const pt = pointsByBucket.get(bucket.bucketKey);
                                if (!pt || pt.percentage === null) return null;
                                const cx = xCoord(i, buckets.length);
                                const cy = yCoord(pt.percentage);
                                const info: HoveredPointInfo = {
                                  bucketKey: pt.bucketKey,
                                  totalPostings: bucket.totalPostings,
                                  lowSample: bucket.lowSample,
                                  canonicalName: s.canonicalName,
                                  postingCount: pt.postingCount,
                                  percentage: pt.percentage,
                                  deltaPctPoints: pt.deltaPctPoints,
                                };
                                const canOpen = pt.postingCount > 0;
                                return (
                                  <g
                                    key={`${s.skillId}-pt-${pt.bucketKey}`}
                                    className={
                                      canOpen ? 'p5f-point-btn' : undefined
                                    }
                                    role={canOpen ? 'button' : undefined}
                                    tabIndex={canOpen ? 0 : undefined}
                                    aria-label={`${pt.bucketKey} ${s.canonicalName} ${formatTrendPct(pt.percentage)} (${pt.postingCount}/${bucket.totalPostings}건)${bucket.lowSample ? ' 소표본' : ''}`}
                                    onMouseEnter={() => setHoveredPoint(info)}
                                    onFocus={() => setHoveredPoint(info)}
                                    onClick={() => handleOpenEvidence(s, pt)}
                                    onKeyDown={(e) => {
                                      if (
                                        canOpen &&
                                        (e.key === 'Enter' || e.key === ' ')
                                      ) {
                                        e.preventDefault();
                                        handleOpenEvidence(s, pt);
                                      }
                                    }}
                                  >
                                    <circle
                                      cx={cx}
                                      cy={cy}
                                      r={5.5}
                                      className={`p5f-point-circle ${seriesClass}${
                                        bucket.lowSample ? ' is-low-sample' : ''
                                      }`}
                                      data-low-sample={
                                        bucket.lowSample ? 'true' : 'false'
                                      }
                                    />
                                  </g>
                                );
                              })}
                            </g>
                          );
                        })}
                      </svg>
                    </div>

                    <div className="p5f-tooltip-bar" aria-live="polite">
                      {hoveredPoint ? (
                        <>
                          <strong className="mono">
                            {hoveredPoint.bucketKey}
                          </strong>
                          <span>{hoveredPoint.canonicalName}</span>
                          <span className="tabular">
                            비율 {formatTrendPct(hoveredPoint.percentage)} (
                            {hoveredPoint.postingCount} /{' '}
                            {hoveredPoint.totalPostings}건)
                          </span>
                          <span className="mono">
                            전기간 대비{' '}
                            {formatDeltaPctPoints(hoveredPoint.deltaPctPoints)}
                          </span>
                          {hoveredPoint.lowSample && (
                            <span className="status-badge is-warning">
                              소표본
                            </span>
                          )}
                        </>
                      ) : (
                        <span>
                          차트 포인트나 아래 기간별 표 셀을 클릭하면 해당 기간
                          버킷의 근거 공고를 1:1로 확인할 수 있습니다.
                        </span>
                      )}
                    </div>
                  </section>

                  <section
                    className="p5f-card"
                    aria-labelledby="trends-table-heading"
                  >
                    <h2
                      id="trends-table-heading"
                      className="p5f-section-heading"
                    >
                      기간별 상세 수치 (분모 · 분자 · 비율 · 전기간 대비 %p)
                    </h2>
                    <div className="p5f-table-wrap">
                      <table className="p5f-table">
                        <thead>
                          <tr>
                            <th scope="col">기간</th>
                            <th scope="col" className="is-num">
                              전체 공고(분모)
                            </th>
                            {trendsData.series.map((s, idx) => (
                              <th key={s.skillId} scope="col" className="is-num">
                                <span className="p5f-legend-item">
                                  <span
                                    className={`p5f-series-dot series-${idx % 5}`}
                                    aria-hidden="true"
                                  />
                                  <span>{s.canonicalName}</span>
                                </span>
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {trendsData.buckets.map((bucket) => (
                            <tr key={bucket.bucketKey}>
                              <td>
                                <span className="p5f-bucket-cell mono">
                                  <span>{bucket.bucketKey}</span>
                                  {bucket.lowSample && (
                                    <span className="status-badge is-warning">
                                      소표본
                                    </span>
                                  )}
                                </span>
                              </td>
                              <td className="is-num tabular">
                                {bucket.totalPostings}건
                              </td>
                              {trendsData.series.map((s) => {
                                const pt = s.points.find(
                                  (point) => point.bucketKey === bucket.bucketKey,
                                );
                                if (!pt || pt.percentage === null) {
                                  return (
                                    <td
                                      key={`${s.skillId}-${bucket.bucketKey}`}
                                      className="is-num"
                                    >
                                      <span className="p5f-cell-empty">
                                        공고 없음
                                      </span>
                                    </td>
                                  );
                                }
                                const pctText = formatTrendPct(pt.percentage);
                                const deltaText = formatDeltaPctPoints(
                                  pt.deltaPctPoints,
                                );
                                if (pt.postingCount > 0) {
                                  return (
                                    <td
                                      key={`${s.skillId}-${bucket.bucketKey}`}
                                      className="is-num"
                                    >
                                      <button
                                        type="button"
                                        className="p5f-cell-btn"
                                        aria-label={`${bucket.bucketKey} ${s.canonicalName} ${pt.postingCount}건 근거 보기`}
                                        onClick={() =>
                                          handleOpenEvidence(s, pt)
                                        }
                                      >
                                        <span className="p5f-cell-pct tabular">
                                          {pctText}
                                        </span>
                                        <span className="p5f-cell-meta tabular">
                                          {pt.postingCount}/
                                          {bucket.totalPostings}건 · {deltaText}
                                        </span>
                                      </button>
                                    </td>
                                  );
                                }
                                return (
                                  <td
                                    key={`${s.skillId}-${bucket.bucketKey}`}
                                    className="is-num"
                                  >
                                    <span className="p5f-cell-static">
                                      <span className="p5f-cell-pct tabular">
                                        {pctText}
                                      </span>
                                      <span className="p5f-cell-meta tabular">
                                        0/{bucket.totalPostings}건 · {deltaText}
                                      </span>
                                    </span>
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              )}
            </>
          ) : null}
        </div>

        <EvidenceDrawer
          isOpen={activeEvidence !== null && Boolean(resolvedRoleCode)}
          requirementType={requirementType}
          selectedItemName={
            activeEvidence
              ? `${activeEvidence.canonicalName} (${activeEvidence.bucketKey})`
              : null
          }
          data={evidenceQuery.data}
          isLoading={evidenceQuery.isLoading}
          isFetching={evidenceQuery.isFetching}
          error={evidenceQuery.error}
          page={evidencePage}
          onPageChange={setEvidencePage}
          onRetry={() => evidenceQuery.refetch()}
          onClose={() => setActiveEvidence(null)}
        />
      </FeatureGate>
    </AppShell>
  );
};
