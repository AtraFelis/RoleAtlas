import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  useEvidenceQuery,
  useRoleComparisonQuery,
  useRolesQuery,
} from '../api/queries';
import type {
  ComparedRoleHeaderDto,
  ComparedSkillItemDto,
  RequirementTypeFilter,
  RoleSummaryItemDto,
  SeniorityFilter,
} from '../api/types';
import { AppShell } from '../components/AppShell';
import { EvidenceDrawer } from '../components/EvidenceDrawer';
import { FeatureGate } from '../components/FeatureGate';
import { Icon } from '../components/Icons';
import {
  REQUIREMENT_FILTER_LABELS,
  SENIORITY_FILTER_LABELS,
  formatPercentage,
  parseRequirementTypeFilterWithStatus,
  parseSeniorityFilterWithStatus,
} from '../utils/format';

const REQUIREMENT_OPTIONS: RequirementTypeFilter[] = [
  'ALL',
  'REQUIRED',
  'PREFERRED',
];
const SENIORITY_OPTIONS: SeniorityFilter[] = [
  'ALL',
  'ENTRY_INTERN',
  'JUNIOR',
  'EXPERIENCED',
];

const SERIES_COLOR_VARS = [
  'var(--chart-series-1)',
  'var(--chart-series-2)',
  'var(--chart-series-3)',
];

function defaultTwoRoleCodes(roles: RoleSummaryItemDto[]): string[] {
  const nonZero = roles.filter((r) => r.totalPostings > 0);
  if (nonZero.length >= 2) {
    return [nonZero[0].roleCode, nonZero[1].roleCode];
  }
  return roles.slice(0, 2).map((r) => r.roleCode);
}

export const RoleComparePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const rolesQuery = useRolesQuery();
  const roles = rolesQuery.data?.roles ?? [];

  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  const [selectionHint, setSelectionHint] = useState<string | null>(null);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const [evidenceTarget, setEvidenceTarget] = useState<{
    roleCode: string;
    roleName: string;
    skillId: number;
    canonicalName: string;
  } | null>(null);
  const [evidencePage, setEvidencePage] = useState(0);

  useEffect(() => {
    document.title = '직무 간 비교 | RoleAtlas';
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const parsedType = parseRequirementTypeFilterWithStatus(
    searchParams.get('type'),
  );
  const parsedSeniority = parseSeniorityFilterWithStatus(
    searchParams.get('seniority'),
  );
  const requirementType = parsedType.value;
  const seniority = parsedSeniority.value;

  const validRoleCodes = useMemo(
    () => new Set(roles.map((r) => r.roleCode)),
    [roles],
  );

  const parsedRoles = useMemo(() => {
    if (roles.length < 2) {
      return { codes: [] as string[], wasInvalid: false };
    }
    const raw = searchParams.get('roles');
    const defaults = defaultTwoRoleCodes(roles);
    if (!raw || !raw.trim()) {
      return { codes: defaults, wasInvalid: false };
    }
    const tokens = raw
      .split(',')
      .map((t) => t.trim().toUpperCase())
      .filter(Boolean);
    const uniqueValid: string[] = [];
    let invalidFound = false;
    for (const token of tokens) {
      if (!validRoleCodes.has(token) || uniqueValid.includes(token)) {
        invalidFound = true;
        continue;
      }
      if (uniqueValid.length >= 3) {
        invalidFound = true;
        continue;
      }
      uniqueValid.push(token);
    }
    if (uniqueValid.length < 2) {
      return { codes: defaults, wasInvalid: true };
    }
    return { codes: uniqueValid, wasInvalid: invalidFound };
  }, [roles, searchParams, validRoleCodes]);

  const hasInvalidQuery =
    parsedType.wasInvalid ||
    parsedSeniority.wasInvalid ||
    parsedRoles.wasInvalid;

  useEffect(() => {
    if (!hasInvalidQuery || roles.length < 2) return;
    const fields: string[] = [];
    const next = new URLSearchParams(searchParams);
    if (parsedRoles.wasInvalid) {
      next.set('roles', parsedRoles.codes.join(','));
      fields.push('비교 직무');
    }
    if (parsedType.wasInvalid) {
      next.delete('type');
      fields.push('요구 구분');
    }
    if (parsedSeniority.wasInvalid) {
      next.delete('seniority');
      fields.push('경력 구분');
    }
    setRecoveryNotice(
      `유효하지 않은 URL 조건(${fields.join(', ')})을 기본값으로 복구했습니다.`,
    );
    setSearchParams(next, { replace: true });
  }, [
    hasInvalidQuery,
    parsedRoles.codes,
    parsedRoles.wasInvalid,
    parsedSeniority.wasInvalid,
    parsedType.wasInvalid,
    roles.length,
    searchParams,
    setSearchParams,
  ]);

  const selectedRoleCodes = parsedRoles.codes;

  const comparisonQuery = useRoleComparisonQuery(
    selectedRoleCodes,
    requirementType,
    seniority,
  );

  const evidenceQuery = useEvidenceQuery({
    roleCode: evidenceTarget?.roleCode ?? null,
    skillId: evidenceTarget?.skillId ?? null,
    requirementType,
    seniority,
    page: evidencePage,
    size: 20,
  });

  const updateParams = useCallback(
    (updater: (next: URLSearchParams) => void) => {
      setRecoveryNotice(null);
      const next = new URLSearchParams(searchParams);
      updater(next);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const handleToggleRole = (roleCode: string) => {
    setSelectionHint(null);
    const exists = selectedRoleCodes.includes(roleCode);
    if (exists) {
      if (selectedRoleCodes.length <= 2) {
        setSelectionHint('최소 2개 이상의 직무를 선택해야 비교할 수 있습니다.');
        return;
      }
      const nextCodes = selectedRoleCodes.filter((c) => c !== roleCode);
      updateParams((next) => next.set('roles', nextCodes.join(',')));
      return;
    }
    if (selectedRoleCodes.length >= 3) {
      setSelectionHint('최대 3개 직무까지 동시에 비교할 수 있습니다.');
      return;
    }
    const nextCodes = [...selectedRoleCodes, roleCode];
    updateParams((next) => next.set('roles', nextCodes.join(',')));
  };

  const handleReset = () => {
    setSelectionHint(null);
    const defaults = defaultTwoRoleCodes(roles);
    updateParams((next) => {
      if (defaults.length >= 2) {
        next.set('roles', defaults.join(','));
      } else {
        next.delete('roles');
      }
      next.delete('type');
      next.delete('seniority');
    });
  };

  const handleCopyLink = async () => {
    const params = new URLSearchParams();
    if (selectedRoleCodes.length >= 2) {
      params.set('roles', selectedRoleCodes.join(','));
    }
    if (requirementType !== 'ALL') params.set('type', requirementType);
    if (seniority !== 'ALL') params.set('seniority', seniority);
    const query = params.toString();
    const path = `/compare${query ? `?${query}` : ''}`;
    const fullUrl =
      typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}${path}`
        : path;

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(fullUrl);
        setCopyMessage('비교 링크를 복사했습니다');
      } else {
        setCopyMessage(`공유 URL: ${path}`);
      }
    } catch {
      setCopyMessage(`공유 URL: ${path}`);
    }
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopyMessage(null);
    }, 3000);
  };

  const handleOpenEvidence = (
    role: ComparedRoleHeaderDto,
    item: ComparedSkillItemDto,
  ) => {
    setEvidencePage(0);
    setEvidenceTarget({
      roleCode: role.roleCode,
      roleName: role.roleName,
      skillId: item.skillId,
      canonicalName: item.canonicalName,
    });
  };

  const data = comparisonQuery.data;

  return (
    <AppShell>
      <FeatureGate
        featureKey="roleComparison"
        title="직무 간 비교"
        description="2~3개 IT 직무의 공통·특화 기술 스택과 직무 역량을 나란히 비교합니다."
      >
        {recoveryNotice && (
          <div className="recovery-banner" role="status">
            <span>{recoveryNotice}</span>
            <button
              type="button"
              className="recovery-banner__dismiss"
              onClick={() => setRecoveryNotice(null)}
            >
              닫기
            </button>
          </div>
        )}

        <section className="hero-card" aria-labelledby="compare-heading">
          <div className="hero-title-row">
            <div className="hero-title-group">
              <p className="hero-kicker mono">ROLE COMPARISON · INT-013</p>
              <h1 id="compare-heading" className="hero-heading">
                직무 간 비교
              </h1>
              <p className="hero-desc">
                IT 직무 10종 중 2~3개를 선택해 공통으로 요구되는 핵심 역량과 각
                직무에 특화된 기술·역량을 같은 조건으로 나란히 비교합니다.
              </p>
            </div>

            <div className="hero-controls">
              <div
                className="req-segment"
                role="group"
                aria-label="비교 요구 구분 필터"
              >
                {REQUIREMENT_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className={`req-segment__btn${
                      requirementType === opt ? ' is-active' : ''
                    }`}
                    aria-pressed={requirementType === opt}
                    onClick={() =>
                      updateParams((next) => {
                        if (opt === 'ALL') next.delete('type');
                        else next.set('type', opt);
                      })
                    }
                  >
                    {REQUIREMENT_FILTER_LABELS[opt]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="filter-bar">
            <div
              className="filter-bar__group"
              role="group"
              aria-label="비교 경력 구분 필터"
            >
              <span className="filter-bar__label">경력 구분</span>
              <div className="req-segment is-compact">
                {SENIORITY_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className={`req-segment__btn${
                      seniority === opt ? ' is-active' : ''
                    }`}
                    aria-pressed={seniority === opt}
                    onClick={() =>
                      updateParams((next) => {
                        if (opt === 'ALL') next.delete('seniority');
                        else next.set('seniority', opt);
                      })
                    }
                  >
                    {SENIORITY_FILTER_LABELS[opt]}
                  </button>
                ))}
              </div>
            </div>

            <div className="filter-bar__actions">
              <button
                type="button"
                className="filter-action-btn"
                onClick={handleCopyLink}
              >
                <Icon name="link" size={14} />
                <span>비교 링크 복사</span>
              </button>
              <button
                type="button"
                className="filter-action-btn"
                onClick={handleReset}
              >
                초기화
              </button>
              {copyMessage && (
                <span className="copy-status-text" role="status">
                  {copyMessage}
                </span>
              )}
            </div>
          </div>

          <div className="compare-role-picker">
            <div className="compare-role-picker__header">
              <span className="filter-bar__label">
                비교할 직무 선택 ({selectedRoleCodes.length} / 최대 3개)
              </span>
              {selectionHint && (
                <span className="compare-role-picker__hint" role="status">
                  {selectionHint}
                </span>
              )}
            </div>
            <div
              className="role-nav__list"
              role="group"
              aria-label="비교 직무 다중 선택"
            >
              {roles.map((role) => {
                const selectedIdx = selectedRoleCodes.indexOf(role.roleCode);
                const isSelected = selectedIdx >= 0;
                return (
                  <button
                    key={role.roleCode}
                    type="button"
                    className={`role-tab${isSelected ? ' is-active' : ''}`}
                    aria-pressed={isSelected}
                    onClick={() => handleToggleRole(role.roleCode)}
                  >
                    {isSelected && (
                      <span
                        className="series-dot"
                        style={{
                          backgroundColor: SERIES_COLOR_VARS[selectedIdx],
                        }}
                        aria-hidden="true"
                      />
                    )}
                    <span>{role.roleName}</span>
                    <span className="role-tab__count tabular">
                      {role.totalPostings}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {rolesQuery.isLoading || comparisonQuery.isLoading ? (
          <div className="state-panel">
            <p className="state-panel__title">비교 통계를 집계하는 중입니다</p>
            <p className="state-panel__desc">잠시만 기다려 주세요.</p>
          </div>
        ) : comparisonQuery.error ? (
          <div className="state-panel is-error" role="alert">
            <Icon name="alert" size={20} />
            <p className="state-panel__title">직무 비교 데이터를 불러오지 못했습니다</p>
            <p className="state-panel__desc">{comparisonQuery.error.message}</p>
            <button
              type="button"
              className="action-btn"
              onClick={() => comparisonQuery.refetch()}
            >
              <Icon name="refresh" size={14} />
              <span>다시 시도</span>
            </button>
          </div>
        ) : data ? (
          <>
            <section
              className="compare-summary-strip"
              aria-label="비교 직무 표본 요약"
            >
              <div className="compare-role-cards">
                {data.roles.map((role, idx) => (
                  <article key={role.roleCode} className="compare-role-card">
                    <div className="compare-role-card__top">
                      <span
                        className="series-dot"
                        style={{ backgroundColor: SERIES_COLOR_VARS[idx] }}
                        aria-hidden="true"
                      />
                      <h2 className="compare-role-card__name">
                        {role.roleName}
                      </h2>
                      <span className="mono compare-role-card__code">
                        {role.roleCode}
                      </span>
                    </div>
                    <p className="compare-role-card__count tabular">
                      전체 분석 공고 <strong>{role.totalPostings}건</strong>
                    </p>
                    <div className="compare-role-card__badges">
                      {role.excludedUnspecifiedCount > 0 && (
                        <span className="meta-pill">
                          경력 미명시 {role.excludedUnspecifiedCount}건 제외
                        </span>
                      )}
                      {role.lowSampleWarning && (
                        <span className="status-badge is-warning">
                          소표본 주의 ({role.totalPostings}건)
                        </span>
                      )}
                    </div>
                  </article>
                ))}
              </div>

              {data.sampleSkewWarning && (
                <div className="compare-skew-banner" role="status">
                  <span className="status-badge is-warning">표본 편차 주의</span>
                  <span>
                    비교 직무 간 표본 수 차이가 3배 이상이거나 5건 미만인 직무가
                    포함되어 있습니다. 비율과 함께 각 직무의 공고 수를 함께
                    확인해 주세요.
                  </span>
                </div>
              )}
            </section>

            <ComparisonSection
              indexLabel="01 · TECH STACKS"
              title="기술 스택 비교"
              roles={data.roles}
              commonItems={data.commonTechStacks}
              distinctItems={data.distinctTechStacks}
              onOpenEvidence={handleOpenEvidence}
            />

            <ComparisonSection
              indexLabel="02 · COMPETENCIES"
              title="직무 역량 비교"
              roles={data.roles}
              commonItems={data.commonCompetencies}
              distinctItems={data.distinctCompetencies}
              onOpenEvidence={handleOpenEvidence}
            />
          </>
        ) : null}

        <EvidenceDrawer
          isOpen={evidenceTarget !== null}
          requirementType={requirementType}
          selectedItemName={evidenceTarget?.canonicalName ?? null}
          contextSubtitle={
            evidenceTarget
              ? `${evidenceTarget.roleName}${
                  seniority !== 'ALL'
                    ? ` · ${SENIORITY_FILTER_LABELS[seniority]}`
                    : ''
                }`
              : null
          }
          data={evidenceQuery.data}
          isLoading={evidenceQuery.isLoading}
          isFetching={evidenceQuery.isFetching}
          error={evidenceQuery.error}
          page={evidencePage}
          onPageChange={setEvidencePage}
          onRetry={() => evidenceQuery.refetch()}
          onClose={() => setEvidenceTarget(null)}
        />
      </FeatureGate>
    </AppShell>
  );
};

interface ComparisonSectionProps {
  indexLabel: string;
  title: string;
  roles: ComparedRoleHeaderDto[];
  commonItems: ComparedSkillItemDto[];
  distinctItems: ComparedSkillItemDto[];
  onOpenEvidence: (
    role: ComparedRoleHeaderDto,
    item: ComparedSkillItemDto,
  ) => void;
}

const ComparisonSection: React.FC<ComparisonSectionProps> = ({
  indexLabel,
  title,
  roles,
  commonItems,
  distinctItems,
  onOpenEvidence,
}) => {
  return (
    <section className="surface-paper compare-section">
      <div className="section-header">
        <div className="section-header__copy">
          <p className="section-index mono">{indexLabel}</p>
          <h2 className="section-title">{title}</h2>
          <p className="section-subtitle">
            선택한 모든 직무에서 1건 이상 등장한 공통 항목과 일부 직무에서만
            등장한 특화 항목으로 나누어 표시합니다.
          </p>
        </div>
        <span className="section-badge mono">
          공통 {commonItems.length} · 특화 {distinctItems.length}
        </span>
      </div>

      <div className="compare-subsection">
        <h3 className="compare-subsection__title">
          공통 항목
          <span className="category-pill">{commonItems.length}개</span>
        </h3>
        <ComparisonTable
          roles={roles}
          items={commonItems}
          emptyText="선택한 모든 직무에 공통으로 등장한 항목이 없습니다."
          onOpenEvidence={onOpenEvidence}
        />
      </div>

      <div className="compare-subsection">
        <h3 className="compare-subsection__title">
          특화 항목
          <span className="category-pill">{distinctItems.length}개</span>
        </h3>
        <ComparisonTable
          roles={roles}
          items={distinctItems}
          emptyText="특정 직무에만 등장한 특화 항목이 없습니다."
          onOpenEvidence={onOpenEvidence}
        />
      </div>
    </section>
  );
};

interface ComparisonTableProps {
  roles: ComparedRoleHeaderDto[];
  items: ComparedSkillItemDto[];
  emptyText: string;
  onOpenEvidence: (
    role: ComparedRoleHeaderDto,
    item: ComparedSkillItemDto,
  ) => void;
}

const ComparisonTable: React.FC<ComparisonTableProps> = ({
  roles,
  items,
  emptyText,
  onOpenEvidence,
}) => {
  if (items.length === 0) {
    return <p className="assoc-panel__note">{emptyText}</p>;
  }

  return (
    <div className="keyword-table-wrap">
      <table className="keyword-table compare-table">
        <thead>
          <tr>
            <th scope="col">항목</th>
            {roles.map((role, idx) => (
              <th key={role.roleCode} scope="col" className="is-num">
                <span
                  className="series-dot"
                  style={{ backgroundColor: SERIES_COLOR_VARS[idx] }}
                  aria-hidden="true"
                />{' '}
                {role.roleName} ({role.totalPostings}건)
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.skillId}>
              <th scope="row" className="compare-table__name">
                {item.canonicalName}
              </th>
              {item.roleMetrics.map((metric, idx) => {
                const role = roles[idx];
                const pctValue = metric.percentage ?? 0;
                const pctText =
                  metric.percentage === null
                    ? '—'
                    : (formatPercentage(metric.percentage) ?? '0%');
                const barWidth = Math.max(0, Math.min(100, pctValue));
                return (
                  <td key={metric.roleCode} className="is-num compare-cell">
                    {metric.postingCount > 0 && role ? (
                      <button
                        type="button"
                        className="compare-cell__btn"
                        onClick={() => onOpenEvidence(role, item)}
                        aria-label={`${role.roleName} ${item.canonicalName} ${metric.postingCount}건 ${pctText} 근거 보기`}
                      >
                        <span className="compare-cell__stats tabular">
                          <strong>{pctText}</strong> ({metric.postingCount}건)
                        </span>
                        <svg
                          className="compare-bar-svg"
                          viewBox="0 0 100 6"
                          preserveAspectRatio="none"
                          aria-hidden="true"
                        >
                          <rect
                            x="0"
                            y="0"
                            width="100"
                            height="6"
                            rx="3"
                            className="compare-bar-svg__track"
                          />
                          <rect
                            x="0"
                            y="0"
                            width={barWidth}
                            height="6"
                            rx="3"
                            fill={SERIES_COLOR_VARS[idx]}
                          />
                        </svg>
                      </button>
                    ) : (
                      <span className="compare-cell__zero tabular">
                        {pctText} (0건)
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
