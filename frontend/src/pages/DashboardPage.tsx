import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  useEvidenceQuery,
  useRoleDemandQuery,
  useRolesQuery,
  useSkillCatalogQuery,
} from '../api/queries';
import type {
  AssociatedSkillDto,
  DemandItemDto,
  RequirementTypeFilter,
  SeniorityFilter,
} from '../api/types';
import { AppShell } from '../components/AppShell';
import { DemandSection } from '../components/DemandSection';
import { EvidenceDrawer } from '../components/EvidenceDrawer';
import { Icon } from '../components/Icons';
import { KeywordDetailTable } from '../components/KeywordDetailTable';
import { RoleHeroBar } from '../components/RoleHeroBar';
import { SampleKpiStrip } from '../components/SampleKpiStrip';
import { SkillAssociationsPanel } from '../components/SkillAssociationsPanel';
import {
  parseRequirementTypeFilterWithStatus,
  parseSeniorityFilterWithStatus,
  parseSkillIdParamWithStatus,
} from '../utils/format';
import { userProfileStore } from '../utils/userProfileStore';

export const DashboardPage: React.FC = () => {
  const { roleCode: urlRoleParam } = useParams<{ roleCode?: string }>();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [evidencePage, setEvidencePage] = useState(0);
  const [expandedSkillId, setExpandedSkillId] = useState<number | null>(null);
  const [tableSearchQuery, setTableSearchQuery] = useState('');
  const [coEvidenceContext, setCoEvidenceContext] = useState<{
    skillId: number;
    canonicalName: string;
  } | null>(null);
  const [recentRoleCodes, setRecentRoleCodes] = useState<string[]>(() =>
    userProfileStore.getRecentRoleCodes(),
  );
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  const [copyStatusMessage, setCopyStatusMessage] = useState<string | null>(
    null,
  );
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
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
  const parsedItem = parseSkillIdParamWithStatus(searchParams.get('item'));
  const parsedCoItem = parseSkillIdParamWithStatus(searchParams.get('coItem'));

  const requirementType: RequirementTypeFilter = parsedType.value;
  const seniority: SeniorityFilter = parsedSeniority.value;
  const selectedSkillId: number | null = parsedItem.value;
  const selectedCoSkillId: number | null =
    selectedSkillId !== null ? parsedCoItem.value : null;
  const hasInvalidQuery =
    parsedType.wasInvalid ||
    parsedSeniority.wasInvalid ||
    parsedItem.wasInvalid ||
    parsedCoItem.wasInvalid;

  // Recover invalid query params safely without crashing, and normalize the URL via replaceState.
  useEffect(() => {
    if (!hasInvalidQuery) return;
    const recoveredFields: string[] = [];
    const nextParams = new URLSearchParams(searchParams);
    if (parsedType.wasInvalid) {
      nextParams.delete('type');
      recoveredFields.push('요구 구분');
    }
    if (parsedSeniority.wasInvalid) {
      nextParams.delete('seniority');
      recoveredFields.push('경력 구분');
    }
    if (parsedItem.wasInvalid) {
      nextParams.delete('item');
      recoveredFields.push('근거 항목');
    }
    if (parsedCoItem.wasInvalid) {
      nextParams.delete('coItem');
      recoveredFields.push('연관 항목');
    }
    setRecoveryNotice(
      `유효하지 않은 URL 조건(${recoveredFields.join(', ')})을 기본값으로 복구했습니다.`,
    );
    setSearchParams(nextParams, { replace: true });
  }, [
    hasInvalidQuery,
    parsedCoItem.wasInvalid,
    parsedItem.wasInvalid,
    parsedSeniority.wasInvalid,
    parsedType.wasInvalid,
    searchParams,
    setSearchParams,
  ]);

  const rolesQuery = useRolesQuery();
  const rolesData = rolesQuery.data;
  const catalogQuery = useSkillCatalogQuery();

  const normalizedUrlRole = urlRoleParam
    ? urlRoleParam.trim().toUpperCase()
    : null;

  const validRoleCodes = useMemo(
    () => new Set(rolesData?.roles.map((role) => role.roleCode) ?? []),
    [rolesData],
  );

  const isInvalidUrlRole = Boolean(
    rolesData && normalizedUrlRole && !validRoleCodes.has(normalizedUrlRole),
  );

  const resolvedRoleCode = useMemo(() => {
    if (!rolesData) return null;
    if (normalizedUrlRole) {
      return validRoleCodes.has(normalizedUrlRole) ? normalizedUrlRole : null;
    }
    const stored = userProfileStore.getSelectedRoleCode();
    if (stored && validRoleCodes.has(stored)) {
      return stored;
    }
    return rolesData.defaultRoleCode;
  }, [normalizedUrlRole, rolesData, validRoleCodes]);

  useEffect(() => {
    if (!resolvedRoleCode || isInvalidUrlRole) return;
    if (normalizedUrlRole) {
      userProfileStore.setSelectedRoleCode(resolvedRoleCode);
    }
    setRecentRoleCodes(userProfileStore.recordRecentRoleCode(resolvedRoleCode));
  }, [isInvalidUrlRole, normalizedUrlRole, resolvedRoleCode]);

  const demandQuery = useRoleDemandQuery(
    resolvedRoleCode,
    requirementType,
    seniority,
  );
  const demandData = demandQuery.data;

  const evidenceQuery = useEvidenceQuery({
    roleCode: resolvedRoleCode,
    skillId: selectedSkillId,
    requirementType: selectedCoSkillId !== null ? 'ALL' : requirementType,
    seniority,
    coSkillId: selectedCoSkillId,
    page: evidencePage,
    size: 20,
  });

  useEffect(() => {
    setEvidencePage(0);
  }, [
    resolvedRoleCode,
    selectedSkillId,
    selectedCoSkillId,
    requirementType,
    seniority,
  ]);

  useEffect(() => {
    if (demandData) {
      document.title = `${demandData.roleName} | RoleAtlas`;
    } else {
      document.title = 'RoleAtlas — IT 직무별 요구 기술·역량 수요 대시보드';
    }
  }, [demandData]);

  const selectedItemName = useMemo(() => {
    if (selectedSkillId === null || !demandData) return null;
    const match =
      demandData.techStacks.find((item) => item.skillId === selectedSkillId) ??
      demandData.competencies.find((item) => item.skillId === selectedSkillId);
    return match?.canonicalName ?? null;
  }, [demandData, selectedSkillId]);

  const selectedCoSkillName = useMemo(() => {
    if (selectedCoSkillId === null) return null;
    if (coEvidenceContext?.skillId === selectedCoSkillId) {
      return coEvidenceContext.canonicalName;
    }
    const fromCatalog = catalogQuery.data?.skills.find(
      (s) => s.skillId === selectedCoSkillId,
    );
    if (fromCatalog) return fromCatalog.canonicalName;
    const fromDemand =
      demandData?.techStacks.find((i) => i.skillId === selectedCoSkillId) ??
      demandData?.competencies.find((i) => i.skillId === selectedCoSkillId);
    return fromDemand?.canonicalName ?? null;
  }, [
    catalogQuery.data,
    coEvidenceContext,
    demandData,
    selectedCoSkillId,
  ]);

  const hasActiveFilters = requirementType !== 'ALL' || seniority !== 'ALL';

  const handleSelectRole = useCallback(
    (nextRoleCode: string) => {
      userProfileStore.setSelectedRoleCode(nextRoleCode);
      setRecentRoleCodes(userProfileStore.recordRecentRoleCode(nextRoleCode));
      setExpandedSkillId(null);
      setTableSearchQuery('');
      setCoEvidenceContext(null);
      setRecoveryNotice(null);
      const nextParams = new URLSearchParams();
      if (requirementType !== 'ALL') {
        nextParams.set('type', requirementType);
      }
      if (seniority !== 'ALL') {
        nextParams.set('seniority', seniority);
      }
      if (searchParams.get('preview') === 'all') {
        nextParams.set('preview', 'all');
      }
      const query = nextParams.toString();
      navigate(
        `/roles/${encodeURIComponent(nextRoleCode)}${query ? `?${query}` : ''}`,
      );
    },
    [navigate, requirementType, searchParams, seniority],
  );

  const handleSelectRequirementType = useCallback(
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

  const handleSelectSeniority = useCallback(
    (nextSeniority: SeniorityFilter) => {
      setRecoveryNotice(null);
      const nextParams = new URLSearchParams(searchParams);
      if (nextSeniority === 'ALL') {
        nextParams.delete('seniority');
      } else {
        nextParams.set('seniority', nextSeniority);
      }
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const handleResetFilters = useCallback(() => {
    setRecoveryNotice(null);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('type');
    nextParams.delete('seniority');
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleCopyFilterLink = useCallback(async () => {
    if (!resolvedRoleCode) return;
    const params = new URLSearchParams();
    if (requirementType !== 'ALL') params.set('type', requirementType);
    if (seniority !== 'ALL') params.set('seniority', seniority);
    if (selectedSkillId !== null) params.set('item', String(selectedSkillId));
    if (selectedCoSkillId !== null) {
      params.set('coItem', String(selectedCoSkillId));
    }
    const query = params.toString();
    const path = `/roles/${encodeURIComponent(resolvedRoleCode)}${query ? `?${query}` : ''}`;
    const fullUrl =
      typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}${path}`
        : path;

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(fullUrl);
        setCopyStatusMessage('필터 링크를 복사했습니다');
      } else {
        setCopyStatusMessage(`공유 URL: ${path}`);
      }
    } catch {
      setCopyStatusMessage(`공유 URL: ${path}`);
    }
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopyStatusMessage(null);
    }, 3000);
  }, [
    requirementType,
    resolvedRoleCode,
    selectedCoSkillId,
    selectedSkillId,
    seniority,
  ]);

  const handleChartSelectItem = useCallback((item: DemandItemDto) => {
    setTableSearchQuery('');
    setExpandedSkillId(item.skillId);
  }, []);

  const handleToggleTableRow = useCallback((skillId: number) => {
    setExpandedSkillId((prev) => (prev === skillId ? null : skillId));
  }, []);

  const handleJumpToSkillRow = useCallback((skillId: number) => {
    setTableSearchQuery('');
    setExpandedSkillId(skillId);
  }, []);

  const handleOpenEvidence = useCallback(
    (item: DemandItemDto) => {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set('item', String(item.skillId));
      nextParams.delete('coItem');
      setCoEvidenceContext(null);
      setEvidencePage(0);
      setSearchParams(nextParams);
    },
    [searchParams, setSearchParams],
  );

  const handleOpenCoEvidence = useCallback(
    (
      baseSkillId: number,
      _baseSkillName: string,
      associated: AssociatedSkillDto,
    ) => {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set('item', String(baseSkillId));
      nextParams.set('coItem', String(associated.skillId));
      setCoEvidenceContext({
        skillId: associated.skillId,
        canonicalName: associated.canonicalName,
      });
      setEvidencePage(0);
      setSearchParams(nextParams);
    },
    [searchParams, setSearchParams],
  );

  const handleCloseEvidence = useCallback(() => {
    const nextParams = new URLSearchParams(searchParams);
    if (!nextParams.has('item') && !nextParams.has('coItem')) return;
    nextParams.delete('item');
    nextParams.delete('coItem');
    setCoEvidenceContext(null);
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleReturnToDefault = useCallback(() => {
    if (!rolesData) return;
    const previewSuffix =
      new URLSearchParams(location.search).get('preview') === 'all'
        ? '?preview=all'
        : '';
    navigate(
      `/roles/${encodeURIComponent(rolesData.defaultRoleCode)}${previewSuffix}`,
    );
  }, [location.search, navigate, rolesData]);

  return (
    <AppShell>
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

      {rolesQuery.isLoading ? (
        <div className="state-panel">
          <h1 className="state-panel__title">직무 정보를 불러오는 중입니다</h1>
          <p className="state-panel__desc">잠시만 기다려 주세요.</p>
        </div>
      ) : rolesQuery.error || !rolesData ? (
        <div className="state-panel is-error" role="alert">
          <Icon name="alert" size={24} />
          <h1 className="state-panel__title">직무 목록을 불러오지 못했습니다</h1>
          <p className="state-panel__desc">
            {rolesQuery.error?.message ?? '서버 응답을 확인하지 못했습니다.'}
          </p>
          <button
            type="button"
            className="action-btn"
            onClick={() => rolesQuery.refetch()}
          >
            <Icon name="refresh" size={14} />
            <span>다시 시도</span>
          </button>
        </div>
      ) : isInvalidUrlRole ? (
        <div className="state-panel is-error" role="alert">
          <Icon name="alert" size={24} />
          <h1 className="state-panel__title">존재하지 않는 직무 코드입니다</h1>
          <p className="state-panel__desc">
            요청한 직무({normalizedUrlRole})를 찾을 수 없습니다. 대표 직무
            대시보드로 돌아가 확인해 주세요.
          </p>
          <button
            type="button"
            className="action-btn"
            onClick={handleReturnToDefault}
          >
            대표 직무로 돌아가기
          </button>
        </div>
      ) : demandQuery.isLoading && !demandData ? (
        <div className="state-panel">
          <h1 className="state-panel__title">
            수요 집계 데이터를 불러오는 중입니다
          </h1>
          <p className="state-panel__desc">잠시만 기다려 주세요.</p>
        </div>
      ) : demandQuery.error && !demandData ? (
        <div className="state-panel is-error" role="alert">
          <Icon name="alert" size={24} />
          <h1 className="state-panel__title">
            수요 집계 데이터를 불러오지 못했습니다
          </h1>
          <p className="state-panel__desc">{demandQuery.error.message}</p>
          <button
            type="button"
            className="action-btn"
            onClick={() => demandQuery.refetch()}
          >
            <Icon name="refresh" size={14} />
            <span>다시 시도</span>
          </button>
        </div>
      ) : demandData ? (
        <>
          {demandQuery.error && (
            <div className="state-panel is-error" role="alert">
              <p className="state-panel__desc">
                최신 데이터 갱신에 실패해 이전 조회 결과를 유지하고 있습니다.
              </p>
              <button
                type="button"
                className="action-btn is-secondary"
                onClick={() => demandQuery.refetch()}
              >
                <Icon name="refresh" size={14} />
                <span>다시 시도</span>
              </button>
            </div>
          )}

          <RoleHeroBar
            key={demandData.roleCode}
            roles={rolesData.roles}
            recentRoleCodes={recentRoleCodes}
            selectedRoleCode={demandData.roleCode}
            selectedRoleName={demandData.roleName}
            totalPostings={demandData.totalPostings}
            excludedUnspecifiedCount={
              demandData.excludedUnspecifiedCount ??
              (seniority === 'ALL'
                ? 0
                : demandData.sampleComposition.unspecifiedCount)
            }
            originalTitles={demandData.originalTitles}
            sourceScopeLabel={demandData.sourceScopeLabel}
            windowMonths={rolesData.windowMonths}
            lastCollectedAt={demandData.lastCollectedAt}
            requirementType={requirementType}
            seniority={seniority}
            hasActiveFilters={hasActiveFilters}
            copyStatusMessage={copyStatusMessage}
            onSelectRole={handleSelectRole}
            onSelectRequirementType={handleSelectRequirementType}
            onSelectSeniority={handleSelectSeniority}
            onResetFilters={handleResetFilters}
            onCopyFilterLink={handleCopyFilterLink}
          />

          <SampleKpiStrip
            totalPostings={demandData.totalPostings}
            lowSampleWarning={
              demandData.lowSampleWarning ??
              (demandData.totalPostings > 0 && demandData.totalPostings < 5)
            }
            sourceScopeLabel={demandData.sourceScopeLabel}
            sampleComposition={demandData.sampleComposition}
            topTech={demandData.techStacks[0] ?? null}
            topCompetency={demandData.competencies[0] ?? null}
          />

          <div className="demand-grid">
            <DemandSection
              id="tech-stacks"
              indexLabel="01 · TECH STACKS"
              title="기술 스택 Top 10"
              subtitle="언어·프레임워크·인프라·데이터 도구 요구 비율"
              totalPostings={demandData.totalPostings}
              requirementType={requirementType}
              items={demandData.techStacks}
              maxVisibleItems={10}
              selectedSkillId={expandedSkillId ?? selectedSkillId}
              hasActiveFilters={hasActiveFilters}
              onResetFilters={handleResetFilters}
              onSelectItem={handleChartSelectItem}
            />

            <DemandSection
              id="competencies"
              indexLabel="02 · COMPETENCIES"
              title="직무 역량 Top 10"
              subtitle="설계·성능·협업·테스트 등 직무 역량 요구 비율"
              totalPostings={demandData.totalPostings}
              requirementType={requirementType}
              items={demandData.competencies}
              maxVisibleItems={10}
              selectedSkillId={expandedSkillId ?? selectedSkillId}
              hasActiveFilters={hasActiveFilters}
              onResetFilters={handleResetFilters}
              onSelectItem={handleChartSelectItem}
            />
          </div>

          <KeywordDetailTable
            totalPostings={demandData.totalPostings}
            requirementType={requirementType}
            techStacks={demandData.techStacks}
            competencies={demandData.competencies}
            catalogSkills={catalogQuery.data?.skills ?? []}
            expandedSkillId={expandedSkillId}
            searchQuery={tableSearchQuery}
            onSearchQueryChange={setTableSearchQuery}
            onToggleExpand={handleToggleTableRow}
            onOpenEvidence={handleOpenEvidence}
            renderExpandedExtra={(row) => (
              <SkillAssociationsPanel
                roleCode={demandData.roleCode}
                skillId={row.skillId}
                canonicalName={row.canonicalName}
                seniority={seniority}
                onOpenCoEvidence={handleOpenCoEvidence}
                onJumpToSkillRow={handleJumpToSkillRow}
              />
            )}
          />
        </>
      ) : null}

      <EvidenceDrawer
        isOpen={selectedSkillId !== null && Boolean(resolvedRoleCode)}
        requirementType={selectedCoSkillId !== null ? 'ALL' : requirementType}
        selectedItemName={
          selectedCoSkillName && selectedItemName
            ? `${selectedItemName} + ${selectedCoSkillName}`
            : selectedItemName
        }
        contextSubtitle={
          selectedCoSkillName ? `${selectedCoSkillName} 동시 요구 공고` : null
        }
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
