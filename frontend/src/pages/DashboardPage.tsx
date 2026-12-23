import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import {
  useEvidenceQuery,
  useRoleDemandQuery,
  useRolesQuery,
} from '../api/queries';
import type { DemandItemDto, RequirementTypeFilter } from '../api/types';
import { DemandSection } from '../components/DemandSection';
import { EvidenceDrawer } from '../components/EvidenceDrawer';
import { Footer } from '../components/Footer';
import { Header } from '../components/Header';
import { Icon } from '../components/Icons';
import { RoleHeroBar } from '../components/RoleHeroBar';
import { SampleKpiStrip } from '../components/SampleKpiStrip';
import { ThemeSettingsDrawer } from '../components/ThemeSettingsDrawer';
import { DEFAULT_THEME_ID, type ThemeId } from '../data/themes';
import {
  parseRequirementTypeFilter,
  parseSkillIdParam,
} from '../utils/format';
import {
  readStoredRoleCode,
  readStoredThemeId,
  writeStoredRoleCode,
  writeStoredThemeId,
} from '../utils/storage';

export const DashboardPage: React.FC = () => {
  const { roleCode: urlRoleParam } = useParams<{ roleCode?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [activeTheme, setActiveTheme] = useState<ThemeId>(() =>
    readStoredThemeId(),
  );
  const [isThemeDrawerOpen, setIsThemeDrawerOpen] = useState(false);
  const [evidencePage, setEvidencePage] = useState(0);

  const requirementType = parseRequirementTypeFilter(searchParams.get('type'));
  const selectedSkillId = parseSkillIdParam(searchParams.get('item'));

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', activeTheme);
    writeStoredThemeId(activeTheme);
  }, [activeTheme]);

  const rolesQuery = useRolesQuery();
  const rolesData = rolesQuery.data;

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
    const stored = readStoredRoleCode();
    if (stored && validRoleCodes.has(stored)) {
      return stored;
    }
    return rolesData.defaultRoleCode;
  }, [normalizedUrlRole, rolesData, validRoleCodes]);

  useEffect(() => {
    if (resolvedRoleCode && normalizedUrlRole && !isInvalidUrlRole) {
      writeStoredRoleCode(resolvedRoleCode);
    }
  }, [isInvalidUrlRole, normalizedUrlRole, resolvedRoleCode]);

  const demandQuery = useRoleDemandQuery(resolvedRoleCode, requirementType);
  const demandData = demandQuery.data;

  const evidenceQuery = useEvidenceQuery({
    roleCode: resolvedRoleCode,
    skillId: selectedSkillId,
    requirementType,
    page: evidencePage,
    size: 20,
  });

  useEffect(() => {
    setEvidencePage(0);
  }, [resolvedRoleCode, selectedSkillId, requirementType]);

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

  const handleSelectRole = useCallback(
    (nextRoleCode: string) => {
      writeStoredRoleCode(nextRoleCode);
      const nextParams = new URLSearchParams();
      if (requirementType !== 'ALL') {
        nextParams.set('type', requirementType);
      }
      const query = nextParams.toString();
      navigate(`/roles/${encodeURIComponent(nextRoleCode)}${query ? `?${query}` : ''}`);
    },
    [navigate, requirementType],
  );

  const handleSelectRequirementType = useCallback(
    (nextType: RequirementTypeFilter) => {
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

  const handleSelectDemandItem = useCallback(
    (item: DemandItemDto) => {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set('item', String(item.skillId));
      setEvidencePage(0);
      setSearchParams(nextParams);
    },
    [searchParams, setSearchParams],
  );

  const handleCloseEvidence = useCallback(() => {
    const nextParams = new URLSearchParams(searchParams);
    if (!nextParams.has('item')) return;
    nextParams.delete('item');
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams]);

  const handleCloseThemeDrawer = useCallback(() => {
    setIsThemeDrawerOpen(false);
  }, []);

  const handleReturnToDefault = useCallback(() => {
    if (!rolesData) return;
    navigate(`/roles/${encodeURIComponent(rolesData.defaultRoleCode)}`);
  }, [navigate, rolesData]);

  return (
    <>
      <Header
        activeTheme={activeTheme}
        onOpenThemeDrawer={() => setIsThemeDrawerOpen(true)}
      />

      <main id="main-content" className="container main-content">
        {rolesQuery.isLoading ? (
          <div className="state-panel">
            <h1 className="state-panel__title">직무 정보를 불러오는 중입니다</h1>
            <p className="state-panel__desc">잠시만 기다려 주세요.</p>
          </div>
        ) : rolesQuery.error || !rolesData ? (
          <div className="state-panel is-error" role="alert">
            <Icon name="alert" size={24} />
            <h1 className="state-panel__title">
              직무 목록을 불러오지 못했습니다
            </h1>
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
              selectedRoleCode={demandData.roleCode}
              selectedRoleName={demandData.roleName}
              totalPostings={demandData.totalPostings}
              originalTitles={demandData.originalTitles}
              sourceScopeLabel={demandData.sourceScopeLabel}
              windowMonths={rolesData.windowMonths}
              lastCollectedAt={demandData.lastCollectedAt}
              requirementType={requirementType}
              onSelectRole={handleSelectRole}
              onSelectRequirementType={handleSelectRequirementType}
            />

            <SampleKpiStrip
              totalPostings={demandData.totalPostings}
              sourceScopeLabel={demandData.sourceScopeLabel}
              sampleComposition={demandData.sampleComposition}
              topTech={demandData.techStacks[0] ?? null}
              topCompetency={demandData.competencies[0] ?? null}
            />

            <div className="demand-grid">
              <DemandSection
                id="tech-stacks"
                indexLabel="01 · TECH STACKS"
                title="기술 스택 순위"
                subtitle="언어·프레임워크·인프라·데이터 도구 요구 비율"
                totalPostings={demandData.totalPostings}
                requirementType={requirementType}
                items={demandData.techStacks}
                selectedSkillId={selectedSkillId}
                onSelectItem={handleSelectDemandItem}
              />

              <DemandSection
                id="competencies"
                indexLabel="02 · COMPETENCIES"
                title="직무 역량 순위"
                subtitle="설계·성능·협업·테스트 등 직무 역량 요구 비율"
                totalPostings={demandData.totalPostings}
                requirementType={requirementType}
                items={demandData.competencies}
                selectedSkillId={selectedSkillId}
                onSelectItem={handleSelectDemandItem}
              />
            </div>
          </>
        ) : null}
      </main>

      {rolesData && (
        <Footer
          sourceScopeLabel={rolesData.sourceScopeLabel}
          windowMonths={rolesData.windowMonths}
          lastCollectedAt={rolesData.lastCollectedAt}
        />
      )}

      <EvidenceDrawer
        isOpen={selectedSkillId !== null && Boolean(resolvedRoleCode)}
        requirementType={requirementType}
        selectedItemName={selectedItemName}
        data={evidenceQuery.data}
        isLoading={evidenceQuery.isLoading}
        isFetching={evidenceQuery.isFetching}
        error={evidenceQuery.error}
        page={evidencePage}
        onPageChange={setEvidencePage}
        onRetry={() => evidenceQuery.refetch()}
        onClose={handleCloseEvidence}
      />

      <ThemeSettingsDrawer
        isOpen={isThemeDrawerOpen}
        activeTheme={activeTheme}
        onSelectTheme={setActiveTheme}
        onResetDefault={() => setActiveTheme(DEFAULT_THEME_ID)}
        onClose={handleCloseThemeDrawer}
      />
    </>
  );
};
