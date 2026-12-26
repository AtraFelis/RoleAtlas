import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useEvidenceQuery, useRolesQuery } from '../api/queries';
import {
  useCompaniesQuery,
  useCompanyAnalysisQuery,
  type CompanySkillItemDto,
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

interface ActiveCompanyEvidence {
  skillId: number;
  canonicalName: string;
}

function formatKstDateOnly(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function renderRepeatBadge(item: CompanySkillItemDto) {
  if (item.repeatBasis === 'MULTI_MONTH') {
    return <span className="p5f-badge is-repeat-month">시기 반복</span>;
  }
  if (item.repeatBasis === 'MULTI_POSTING') {
    return <span className="p5f-badge is-repeat-posting">다건 반복</span>;
  }
  return null;
}

export const CompaniesPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [companySearch, setCompanySearch] = useState('');
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  const [activeEvidence, setActiveEvidence] =
    useState<ActiveCompanyEvidence | null>(null);
  const [evidencePage, setEvidencePage] = useState(0);

  const rolesQuery = useRolesQuery();
  const companiesQuery = useCompaniesQuery();
  const companiesData = companiesQuery.data;

  const rawCompany = searchParams.get('company');
  const rawRole = searchParams.get('role');
  const parsedType = parseRequirementTypeFilterWithStatus(
    searchParams.get('type'),
  );
  const requirementType: RequirementTypeFilter = parsedType.value;

  const validRoleCodes = useMemo(
    () => new Set(rolesQuery.data?.roles.map((r) => r.roleCode) ?? []),
    [rolesQuery.data],
  );

  const companyNames = useMemo(
    () => new Set(companiesData?.companies.map((c) => c.companyName) ?? []),
    [companiesData],
  );

  const isCompanyInvalid = Boolean(
    companiesData && rawCompany && !companyNames.has(rawCompany),
  );

  const normalizedRole = rawRole ? rawRole.trim().toUpperCase() : null;
  const isRoleInvalid = Boolean(
    rolesQuery.data &&
      normalizedRole &&
      normalizedRole !== 'ALL' &&
      !validRoleCodes.has(normalizedRole),
  );

  const selectedCompanyName = useMemo(() => {
    if (!companiesData || companiesData.companies.length === 0) return null;
    if (rawCompany && companyNames.has(rawCompany)) {
      return rawCompany;
    }
    return companiesData.companies[0].companyName;
  }, [companiesData, companyNames, rawCompany]);

  const selectedRoleCode = useMemo(() => {
    if (!normalizedRole || normalizedRole === 'ALL') return 'ALL';
    if (rolesQuery.data && !validRoleCodes.has(normalizedRole)) return 'ALL';
    return normalizedRole;
  }, [normalizedRole, rolesQuery.data, validRoleCodes]);

  const hasInvalidQuery =
    isCompanyInvalid || isRoleInvalid || parsedType.wasInvalid;

  useEffect(() => {
    if (!hasInvalidQuery) return;
    const recoveredFields: string[] = [];
    const nextParams = new URLSearchParams(searchParams);
    if (isCompanyInvalid) {
      nextParams.delete('company');
      recoveredFields.push('기업');
    }
    if (isRoleInvalid) {
      nextParams.delete('role');
      recoveredFields.push('직무');
    }
    if (parsedType.wasInvalid) {
      nextParams.delete('type');
      recoveredFields.push('요구 구분');
    }
    setRecoveryNotice(
      `유효하지 않은 URL 조건(${recoveredFields.join(', ')})을 기본값으로 복구했습니다.`,
    );
    setSearchParams(nextParams, { replace: true });
  }, [
    hasInvalidQuery,
    isCompanyInvalid,
    isRoleInvalid,
    parsedType.wasInvalid,
    searchParams,
    setSearchParams,
  ]);

  const analysisQuery = useCompanyAnalysisQuery(
    selectedCompanyName,
    selectedRoleCode,
    requirementType,
  );
  const analysisData = analysisQuery.data;

  const evidenceQuery = useEvidenceQuery({
    roleCode: analysisData?.roleCode ?? null,
    skillId: activeEvidence?.skillId ?? null,
    requirementType,
    companyName: analysisData?.companyName ?? null,
    page: evidencePage,
    size: 20,
  });

  useEffect(() => {
    setEvidencePage(0);
  }, [
    analysisData?.companyName,
    analysisData?.roleCode,
    activeEvidence?.skillId,
    requirementType,
  ]);

  useEffect(() => {
    document.title = analysisData
      ? `${analysisData.companyName} 역량 분석 | RoleAtlas`
      : '기업별 역량 분석 | RoleAtlas';
  }, [analysisData]);

  const filteredCompanies = useMemo(() => {
    const list = companiesData?.companies ?? [];
    const q = companySearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((c) => c.companyName.toLowerCase().includes(q));
  }, [companiesData, companySearch]);

  const updateParams = useCallback(
    (mutator: (next: URLSearchParams) => void) => {
      setRecoveryNotice(null);
      const next = new URLSearchParams(searchParams);
      mutator(next);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const handleSelectCompany = useCallback(
    (companyName: string) => {
      setActiveEvidence(null);
      updateParams((next) => {
        next.set('company', companyName);
        next.delete('role');
      });
    },
    [updateParams],
  );

  const handleSelectRole = useCallback(
    (roleCode: string) => {
      setActiveEvidence(null);
      updateParams((next) => {
        if (roleCode === 'ALL') {
          next.delete('role');
        } else {
          next.set('role', roleCode);
        }
      });
    },
    [updateParams],
  );

  const handleSelectReqType = useCallback(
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

  const handleOpenEvidence = useCallback((item: CompanySkillItemDto) => {
    setEvidencePage(0);
    setActiveEvidence({
      skillId: item.skillId,
      canonicalName: item.canonicalName,
    });
  }, []);

  const totalCompanyPostingsAcrossRoles = useMemo(() => {
    if (!analysisData) return 0;
    return analysisData.availableRoles.reduce(
      (sum, role) => sum + role.postingCount,
      0,
    );
  }, [analysisData]);

  const windowRangeText = useMemo(() => {
    const start = formatKstDateOnly(
      analysisData?.windowStart ?? companiesData?.windowStart,
    );
    const end = formatKstDateOnly(
      analysisData?.windowEnd ?? companiesData?.windowEnd,
    );
    if (start && end) {
      return `${start} ~ ${end}`;
    }
    return null;
  }, [analysisData, companiesData]);

  const renderSkillSection = (
    title: string,
    items: CompanySkillItemDto[],
    emptyLabel: string,
  ) => (
    <section className="p5f-skill-section" aria-label={title}>
      <h3 className="p5f-section-heading">{title}</h3>
      {items.length === 0 ? (
        <p className="p5f-subtitle">{emptyLabel}</p>
      ) : (
        <ul className="p5f-skill-list">
          {items.map((item) => (
            <li key={item.skillId}>
              <button
                type="button"
                className="p5f-skill-row-btn"
                onClick={() => handleOpenEvidence(item)}
              >
                <div className="p5f-skill-row__top">
                  <span className="p5f-skill-row__name-group">
                    <span className="p5f-skill-row__name">
                      {item.canonicalName}
                    </span>
                    {renderRepeatBadge(item)}
                  </span>
                  <span className="p5f-skill-row__metrics tabular">
                    {item.postingCount}건 ({item.percentage.toFixed(1)}%)
                  </span>
                </div>
                <div className="p5f-bar-track" aria-hidden="true">
                  <div
                    className="p5f-bar-fill"
                    style={{
                      width: `${Math.max(4, Math.min(100, item.percentage))}%`,
                    }}
                  />
                </div>
                <div className="p5f-skill-row__bottom">
                  <span className="tabular">
                    필수 {item.requiredCount} · 우대 {item.preferredCount}
                  </span>
                  {item.activeMonths.length > 0 && (
                    <span className="mono">
                      등장 월: {item.activeMonths.join(', ')}
                    </span>
                  )}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <AppShell>
      <FeatureGate
        featureKey="companies"
        title="기업별 역량 분석"
        description="최근 12개월 기업별 공고에서 반복적으로 요구되는 기술과 역량을 분석합니다."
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

          <section className="p5f-card" aria-labelledby="companies-page-title">
            <div className="p5f-header-row">
              <div>
                <p className="hero-kicker mono">COMPANY ANALYSIS · INT-015</p>
                <h1 id="companies-page-title" className="p5f-title">
                  기업별 역량 분석
                </h1>
                <p className="p5f-subtitle">
                  최근 {companiesData?.windowMonths ?? 12}개월간 추출 완료된 IT
                  공고에서 기업별 반복 요구 기술과 직무 역량을 확인합니다.
                </p>
              </div>
              <div className="hero-meta-row">
                <span className="meta-pill mono">
                  집계 기간: 최근 {companiesData?.windowMonths ?? 12}개월
                </span>
                {windowRangeText && (
                  <span className="meta-pill mono">{windowRangeText}</span>
                )}
              </div>
            </div>
          </section>

          {companiesQuery.isLoading && !companiesData ? (
            <div className="state-panel">
              <h2 className="state-panel__title">
                기업 목록을 불러오는 중입니다
              </h2>
              <p className="state-panel__desc">잠시만 기다려 주세요.</p>
            </div>
          ) : companiesQuery.error && !companiesData ? (
            <div className="state-panel is-error" role="alert">
              <Icon name="alert" size={22} />
              <h2 className="state-panel__title">
                기업 목록을 불러오지 못했습니다
              </h2>
              <p className="state-panel__desc">
                {companiesQuery.error.message}
              </p>
              <button
                type="button"
                className="action-btn"
                onClick={() => companiesQuery.refetch()}
              >
                <Icon name="refresh" size={14} />
                <span>다시 시도</span>
              </button>
            </div>
          ) : !companiesData || companiesData.companies.length === 0 ? (
            <div className="state-panel">
              <h2 className="state-panel__title">
                최근 12개월 분석 가능한 기업 공고가 없습니다
              </h2>
              <p className="state-panel__desc">
                IT 공고가 수집·추출되면 공고가 1건 이상인 기업부터 자동으로
                표시됩니다.
              </p>
            </div>
          ) : (
            <div className="p5f-companies-layout">
              <aside
                className="p5f-company-sidebar"
                aria-label="기업 목록 선택"
              >
                <div className="p5f-header-row">
                  <h2 className="p5f-section-heading">
                    기업 목록 ({companiesData.companies.length})
                  </h2>
                </div>
                <input
                  type="search"
                  className="p5f-search-input"
                  value={companySearch}
                  onChange={(e) => setCompanySearch(e.target.value)}
                  placeholder="기업명 검색..."
                  aria-label="기업명 검색"
                />
                {filteredCompanies.length === 0 ? (
                  <p className="p5f-subtitle">일치하는 기업이 없습니다.</p>
                ) : (
                  <ul className="p5f-company-list">
                    {filteredCompanies.map((company) => {
                      const isActive =
                        company.companyName === selectedCompanyName;
                      return (
                        <li key={company.companyName}>
                          <button
                            type="button"
                            className={`p5f-company-btn${
                              isActive ? ' is-active' : ''
                            }`}
                            aria-current={isActive ? 'true' : undefined}
                            onClick={() =>
                              handleSelectCompany(company.companyName)
                            }
                          >
                            <div className="p5f-company-btn__top">
                              <span className="p5f-company-name">
                                {company.companyName}
                              </span>
                              <span className="p5f-company-count tabular">
                                {company.totalPostings}건
                              </span>
                            </div>
                            <span className="p5f-company-meta mono">
                              {company.firstSeenMonth && company.lastSeenMonth
                                ? `${company.firstSeenMonth} ~ ${company.lastSeenMonth}`
                                : '최근 12개월'}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </aside>

              <section className="p5f-card" aria-label="선택 기업 역량 상세">
                {analysisQuery.isLoading && !analysisData ? (
                  <div className="state-panel is-inline">
                    <p className="state-panel__title">
                      기업 역량 분석을 불러오는 중입니다
                    </p>
                  </div>
                ) : analysisQuery.error && !analysisData ? (
                  <div className="state-panel is-error" role="alert">
                    <Icon name="alert" size={20} />
                    <p className="state-panel__title">
                      기업 분석 데이터를 불러오지 못했습니다
                    </p>
                    <p className="state-panel__desc">
                      {analysisQuery.error.message}
                    </p>
                    <button
                      type="button"
                      className="action-btn"
                      onClick={() => analysisQuery.refetch()}
                    >
                      <Icon name="refresh" size={14} />
                      <span>다시 시도</span>
                    </button>
                  </div>
                ) : analysisData ? (
                  <>
                    <div className="p5f-header-row">
                      <div>
                        <h2 className="p5f-title">
                          {analysisData.companyName}
                        </h2>
                        <p className="p5f-subtitle">
                          {analysisData.roleName} · 분석 공고{' '}
                          {analysisData.totalPostings}건 · 활동 월{' '}
                          {analysisData.distinctMonths}개월
                        </p>
                      </div>
                      {analysisData.lowSampleWarning && (
                        <span className="status-badge is-warning" role="status">
                          소표본 주의 (현재 {analysisData.totalPostings}건 · 권장
                          3건 이상)
                        </span>
                      )}
                    </div>

                    <div className="p5f-controls-grid">
                      <div className="p5f-control-group">
                        <span className="p5f-control-label">직무 범위</span>
                        <div
                          className="p5f-role-chips"
                          role="group"
                          aria-label="기업 직무 필터"
                        >
                          <button
                            type="button"
                            className={`p5f-role-chip${
                              analysisData.roleCode === 'ALL'
                                ? ' is-active'
                                : ''
                            }`}
                            aria-pressed={analysisData.roleCode === 'ALL'}
                            onClick={() => handleSelectRole('ALL')}
                          >
                            전체 IT 직무 ({totalCompanyPostingsAcrossRoles}건)
                          </button>
                          {analysisData.availableRoles.map((role) => (
                            <button
                              key={role.roleCode}
                              type="button"
                              className={`p5f-role-chip${
                                analysisData.roleCode === role.roleCode
                                  ? ' is-active'
                                  : ''
                              }`}
                              aria-pressed={
                                analysisData.roleCode === role.roleCode
                              }
                              onClick={() => handleSelectRole(role.roleCode)}
                            >
                              {role.roleName} ({role.postingCount}건)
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
                              onClick={() => handleSelectReqType(opt.value)}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="p5f-tooltip-bar">
                      <span className="p5f-badge is-repeat-month">
                        시기 반복
                      </span>
                      <span>2개 이상 서로 다른 월에 반복 등장 (우선)</span>
                      <span className="p5f-badge is-repeat-posting">
                        다건 반복
                      </span>
                      <span>단일 월 내 독립 공고 2건 이상 등장</span>
                    </div>

                    <div className="p5f-skill-sections">
                      {renderSkillSection(
                        '기술 스택',
                        analysisData.techStacks,
                        '선택한 조건에 해당하는 기술 스택 항목이 없습니다.',
                      )}
                      {renderSkillSection(
                        '직무 역량',
                        analysisData.competencies,
                        '선택한 조건에 해당하는 직무 역량 항목이 없습니다.',
                      )}
                    </div>
                  </>
                ) : null}
              </section>
            </div>
          )}
        </div>

        <EvidenceDrawer
          isOpen={activeEvidence !== null && Boolean(analysisData)}
          requirementType={requirementType}
          selectedItemName={
            activeEvidence && analysisData
              ? `${analysisData.companyName} · ${activeEvidence.canonicalName}`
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
