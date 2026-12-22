import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExperienceCompareSection } from './components/ExperienceCompareSection';
import { FeedbackOverlays } from './components/FeedbackOverlays';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HeroFilterBar } from './components/HeroFilterBar';
import { KeywordTableSection } from './components/KeywordTableSection';
import { KpiStrip } from './components/KpiStrip';
import { RecommendationPanel } from './components/RecommendationPanel';
import { StackFrequencySection } from './components/StackFrequencySection';
import { ThemeSettingsDrawer } from './components/ThemeSettingsDrawer';
import {
  EXPERIENCE_COMPARE,
  STACK_FREQUENCIES,
  getExperience,
  getRole,
} from './data/mockData';
import { DEFAULT_THEME_ID, normalizeStoredThemeId } from './data/themes';
import type {
  CompareView,
  ExperienceId,
  KeywordSortKey,
  ReqFilter,
  RoleId,
  SortDirection,
  StackMode,
  ThemeId,
  ToastItem,
  TooltipPayload,
} from './types/roleAtlas';
import {
  THEME_STORAGE_KEY,
  computeRecommendationState,
  exportKeywordsCsv,
  filterAndSortKeywords,
  getCurrentQueryLabel,
  getRecommendedRoleTabs,
  getRolePostingsForExperience,
  getSkillPctForExperience,
  loadOwnedSkills,
  readExperienceFromUrl,
  readRoleFromUrl,
  recordRoleVisitSignal,
  saveOwnedSkills,
  writeFiltersToUrl,
} from './utils/roleHelpers';

function getInitialTheme(): ThemeId {
  const attr = document.documentElement.getAttribute('data-theme');
  const resolved = normalizeStoredThemeId(attr);
  document.documentElement.setAttribute('data-theme', resolved);
  return resolved;
}

export const App: React.FC = () => {
  const [role, setRole] = useState<RoleId>(() => readRoleFromUrl());
  const [experience, setExperience] = useState<ExperienceId>(() =>
    readExperienceFromUrl()
  );
  const [theme, setTheme] = useState<ThemeId>(() => getInitialTheme());
  const [isThemeDrawerOpen, setIsThemeDrawerOpen] = useState(false);
  const [stackMode, setStackMode] = useState<StackMode>('all');
  const [compareView, setCompareView] = useState<CompareView>('chart');
  const [reqFilter, setReqFilter] = useState<ReqFilter>('all');
  const [search, setSearch] = useState('');
  const [sortState, setSortState] = useState<{
    col: KeywordSortKey | null;
    dir: SortDirection | null;
  }>({ col: null, dir: null });
  const [expandedKeywordId, setExpandedKeywordId] = useState<string | null>(null);
  const [ownedSkillsByRole, setOwnedSkillsByRole] = useState<
    Partial<Record<RoleId, string[]>>
  >(() => loadOwnedSkills());
  const [animNonce, setAnimNonce] = useState(0);
  const [tooltip, setTooltip] = useState<TooltipPayload | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toastSeqRef = useRef(1);

  const showToast = useCallback((message: string) => {
    const id = toastSeqRef.current++;
    setToasts((prev) => [...prev, { id, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 2400);
  }, []);

  /* Sync browser back/forward URL query parameters (?role=...&exp=...) */
  useEffect(() => {
    const handlePopState = () => {
      const nextRole = readRoleFromUrl();
      const nextExp = readExperienceFromUrl();
      setRole(nextRole);
      setExperience(nextExp);
      setExpandedKeywordId(null);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const roleInfo = useMemo(() => getRole(role), [role]);
  const expInfo = useMemo(() => getExperience(experience), [experience]);
  const stacks = useMemo(
    () => STACK_FREQUENCIES[role] ?? STACK_FREQUENCIES.all,
    [role]
  );
  const compareItems = useMemo(
    () => EXPERIENCE_COMPARE[role] ?? EXPERIENCE_COMPARE.all,
    [role]
  );

  /* Update document title based on active role & experience */
  useEffect(() => {
    const parts: string[] = [];
    if (role !== 'all') parts.push(roleInfo.label);
    if (experience !== 'all') parts.push(expInfo.shortLabel);
    document.title = parts.length
      ? `${parts.join(' · ')} 요구 역량 · RoleAtlas`
      : 'RoleAtlas — IT 직무별 채용 공고 요구 역량';
  }, [role, experience, roleInfo.label, expInfo.shortLabel]);

  const ownedList = useMemo(
    () => ownedSkillsByRole[role] ?? [],
    [ownedSkillsByRole, role]
  );

  const ownedSet = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const name of ownedList) {
      map[name] = true;
    }
    return map;
  }, [ownedList]);

  const recommendation = useMemo(
    () => computeRecommendationState(stacks, ownedSet, experience),
    [stacks, ownedSet, experience]
  );

  const visibleRoleTabs = useMemo(() => getRecommendedRoleTabs(role), [role]);

  const activePostings = useMemo(
    () => getRolePostingsForExperience(roleInfo, experience),
    [roleInfo, experience]
  );

  const { topSkillName, topSkillPct } = useMemo(() => {
    const top = [...stacks].sort(
      (a, b) =>
        getSkillPctForExperience(b, experience) -
        getSkillPctForExperience(a, experience)
    )[0];
    return {
      topSkillName: top ? top.name : roleInfo.leadSkill,
      topSkillPct: top
        ? getSkillPctForExperience(top, experience)
        : roleInfo.leadSkillPct,
    };
  }, [stacks, experience, roleInfo.leadSkill, roleInfo.leadSkillPct]);

  const keywordRows = useMemo(
    () =>
      filterAndSortKeywords(
        role,
        reqFilter,
        search,
        sortState.col,
        sortState.dir
      ),
    [role, reqFilter, search, sortState.col, sortState.dir]
  );

  /* Handlers */
  const handleSelectTheme = useCallback((nextTheme: ThemeId) => {
    document.documentElement.setAttribute('data-theme', nextTheme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Ignore storage write errors
    }
    setTheme(nextTheme);
  }, []);

  const handleResetDefaultTheme = useCallback(() => {
    handleSelectTheme(DEFAULT_THEME_ID);
  }, [handleSelectTheme]);

  const handleOpenThemeDrawer = useCallback(() => {
    setIsThemeDrawerOpen(true);
  }, []);

  const handleCloseThemeDrawer = useCallback(() => {
    setIsThemeDrawerOpen(false);
  }, []);

  const handleSelectRole = useCallback(
    (nextRole: RoleId, notifyToast = false) => {
      recordRoleVisitSignal(nextRole);
      writeFiltersToUrl(nextRole, experience, false);
      setRole((prev) => {
        if (prev !== nextRole) {
          setAnimNonce((n) => n + 1);
        }
        return nextRole;
      });
      setExpandedKeywordId(null);
      if (notifyToast) {
        showToast(`${getRole(nextRole).label} 직군으로 전환했습니다.`);
      }
    },
    [experience, showToast]
  );

  const handleSelectExperience = useCallback(
    (nextExp: ExperienceId) => {
      if (nextExp === experience) return;
      writeFiltersToUrl(role, nextExp, false);
      setExperience(nextExp);
      setAnimNonce((n) => n + 1);
    },
    [role, experience]
  );

  const handleBrandHome = useCallback(() => {
    if (role !== 'all' || experience !== 'all') {
      setRole('all');
      setExperience('all');
      setExpandedKeywordId(null);
      writeFiltersToUrl('all', 'all', false);
      setAnimNonce((n) => n + 1);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [role, experience]);

  const handleCopyLink = useCallback(() => {
    const urlText = window.location.href;
    const fallback = `주소창 URL: ${getCurrentQueryLabel(role, experience)}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(urlText).then(
        () => showToast('현재 직무·연차 필터 링크를 복사했습니다.'),
        () => showToast(fallback)
      );
    } else {
      showToast(fallback);
    }
  }, [role, experience, showToast]);

  const handleToggleSkill = useCallback(
    (skillName: string) => {
      setOwnedSkillsByRole((prev) => {
        const current = [...(prev[role] ?? [])];
        const idx = current.indexOf(skillName);
        if (idx === -1) {
          current.push(skillName);
        } else {
          current.splice(idx, 1);
        }
        const next = { ...prev, [role]: current };
        saveOwnedSkills(next);
        return next;
      });
    },
    [role]
  );

  const handleAddCustomSkill = useCallback(
    (rawName: string) => {
      const clean = rawName.trim();
      if (!clean) return;
      setOwnedSkillsByRole((prev) => {
        const current = [...(prev[role] ?? [])];
        const exists = current.some(
          (s) => s.toLowerCase() === clean.toLowerCase()
        );
        if (exists) return prev;
        const next = { ...prev, [role]: [...current, clean] };
        saveOwnedSkills(next);
        return next;
      });
      showToast(`"${clean}" 역량을 보유 목록에 추가했습니다.`);
    },
    [role, showToast]
  );

  const handleResetSkills = useCallback(() => {
    setOwnedSkillsByRole((prev) => {
      const next = { ...prev, [role]: [] };
      saveOwnedSkills(next);
      return next;
    });
    showToast('보유 기술 선택을 초기화했습니다.');
  }, [role, showToast]);

  const handleJumpToKeyword = useCallback(
    (keywordText: string) => {
      const cleanToken = keywordText.split('/')[0].split('(')[0].trim();
      if (!cleanToken) return;

      let nextQuery = cleanToken;
      let matches = filterAndSortKeywords(
        role,
        'all',
        nextQuery,
        sortState.col,
        sortState.dir
      );
      if (!matches.length && cleanToken.includes(' ')) {
        const firstWord = cleanToken.split(/\s+/)[0];
        const retryMatches = filterAndSortKeywords(
          role,
          'all',
          firstWord,
          sortState.col,
          sortState.dir
        );
        if (retryMatches.length) {
          nextQuery = firstWord;
          matches = retryMatches;
        }
      }

      setSearch(nextQuery);
      setReqFilter('all');
      setExpandedKeywordId(matches.length ? matches[0].id : null);

      const sec3 = document.getElementById('section-keywords');
      if (sec3) {
        sec3.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      showToast(`"${nextQuery}" 관련 실제 공고 요구 문구를 열었습니다.`);
    },
    [role, sortState.col, sortState.dir, showToast]
  );

  const handleSortColumn = useCallback((col: KeywordSortKey) => {
    setSortState((prev) => {
      if (prev.col !== col || prev.dir === null) {
        return { col, dir: 'asc' };
      }
      if (prev.dir === 'asc') {
        return { col, dir: 'desc' };
      }
      return { col: null, dir: null };
    });
  }, []);

  const handleToggleExpandKeyword = useCallback((id: string) => {
    setExpandedKeywordId((prev) => (prev === id ? null : id));
  }, []);

  const handleResetTableFilters = useCallback(() => {
    setSearch('');
    setReqFilter('all');
    setExpandedKeywordId(null);
  }, []);

  const handleExportCsv = useCallback(() => {
    exportKeywordsCsv(keywordRows, role, experience);
    showToast('키워드 데이터 CSV 파일을 다운로드했습니다.');
  }, [keywordRows, role, experience, showToast]);

  const handleShowTooltip = useCallback((payload: TooltipPayload) => {
    setTooltip(payload);
  }, []);

  const handleMoveTooltip = useCallback((x: number, y: number) => {
    setTooltip((prev) => (prev ? { ...prev, x, y } : null));
  }, []);

  const handleHideTooltip = useCallback(() => {
    setTooltip(null);
  }, []);

  return (
    <div id="roleatlas-root" className="ra-app">
      <Header
        theme={theme}
        isThemeDrawerOpen={isThemeDrawerOpen}
        onOpenThemeDrawer={handleOpenThemeDrawer}
        onBrandHome={handleBrandHome}
      />

      <main id="top" className="ra-main">
        <HeroFilterBar
          role={role}
          roleInfo={roleInfo}
          experience={experience}
          expInfo={expInfo}
          visibleRoleTabs={visibleRoleTabs}
          onSelectRole={handleSelectRole}
          onSelectExperience={handleSelectExperience}
          onCopyLink={handleCopyLink}
          onSearchInKeywords={handleJumpToKeyword}
        />

        <RecommendationPanel
          role={role}
          roleInfo={roleInfo}
          experience={experience}
          expInfo={expInfo}
          stacks={stacks}
          ownedList={ownedList}
          ownedSet={ownedSet}
          recommendation={recommendation}
          onToggleSkill={handleToggleSkill}
          onAddCustomSkill={handleAddCustomSkill}
          onResetSkills={handleResetSkills}
          onJumpToKeyword={handleJumpToKeyword}
          onSelectExperience={handleSelectExperience}
          onSelectRole={handleSelectRole}
        />

        <KpiStrip
          roleInfo={roleInfo}
          expInfo={expInfo}
          activePostings={activePostings}
          topSkillName={topSkillName}
          topSkillPct={topSkillPct}
          recommendation={recommendation}
        />

        <StackFrequencySection
          roleInfo={roleInfo}
          experience={experience}
          expInfo={expInfo}
          stacks={stacks}
          stackMode={stackMode}
          activePostings={activePostings}
          ownedSet={ownedSet}
          animKey={`stack-${role}-${experience}-${stackMode}-${animNonce}`}
          onChangeStackMode={setStackMode}
          onResetExperienceToAll={() => handleSelectExperience('all')}
          onSelectBarKeyword={handleJumpToKeyword}
          onShowTooltip={handleShowTooltip}
          onMoveTooltip={handleMoveTooltip}
          onHideTooltip={handleHideTooltip}
        />

        <ExperienceCompareSection
          roleInfo={roleInfo}
          experience={experience}
          compareItems={compareItems}
          compareView={compareView}
          animKey={`compare-${role}-${experience}-${animNonce}`}
          onChangeCompareView={setCompareView}
          onShowTooltip={handleShowTooltip}
          onMoveTooltip={handleMoveTooltip}
          onHideTooltip={handleHideTooltip}
        />

        <KeywordTableSection
          experience={experience}
          rows={keywordRows}
          search={search}
          reqFilter={reqFilter}
          sortBy={sortState.col}
          sortDir={sortState.dir}
          expandedKeywordId={expandedKeywordId}
          onChangeSearch={setSearch}
          onChangeReqFilter={setReqFilter}
          onSortColumn={handleSortColumn}
          onToggleExpand={handleToggleExpandKeyword}
          onResetFilters={handleResetTableFilters}
          onExportCsv={handleExportCsv}
        />
      </main>

      <Footer />
      <ThemeSettingsDrawer
        isOpen={isThemeDrawerOpen}
        activeTheme={theme}
        onSelectTheme={handleSelectTheme}
        onResetDefault={handleResetDefaultTheme}
        onClose={handleCloseThemeDrawer}
      />
      <FeedbackOverlays tooltip={tooltip} toasts={toasts} />
    </div>
  );
};

export default App;
