import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  usePersonalGapAnalysisQuery,
  type PersonalGapItemDto,
} from '../api/personalGapApi';
import {
  useEvidenceQuery,
  useRolesQuery,
  useSkillCatalogQuery,
} from '../api/queries';
import type { SeniorityFilter, SkillCatalogItemDto } from '../api/types';
import { AppShell } from '../components/AppShell';
import { EvidenceDrawer } from '../components/EvidenceDrawer';
import { FeatureGate } from '../components/FeatureGate';
import { Icon } from '../components/Icons';
import '../styles/phase5e.css';
import {
  SENIORITY_FILTER_LABELS,
  SENIORITY_FILTER_OPTIONS,
  formatPercentage,
  parseSeniorityFilterWithStatus,
} from '../utils/format';
import {
  userProfileStore,
  type PersonalGapProfile,
} from '../utils/userProfileStore';

interface CatalogMatch {
  skill: SkillCatalogItemDto;
  matchedAlias: string | null;
  score: number;
}

function findCatalogMatches(
  catalog: SkillCatalogItemDto[],
  rawQuery: string,
): CatalogMatch[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    return catalog.slice(0, 12).map((skill) => ({
      skill,
      matchedAlias: null,
      score: 10,
    }));
  }

  const matches: CatalogMatch[] = [];
  for (const skill of catalog) {
    const canonicalLower = skill.canonicalName.toLowerCase();
    if (canonicalLower === q) {
      matches.push({ skill, matchedAlias: null, score: 0 });
      continue;
    }

    const exactAlias = skill.aliases.find((alias) => alias.toLowerCase() === q);
    if (exactAlias) {
      matches.push({ skill, matchedAlias: exactAlias, score: 1 });
      continue;
    }

    if (canonicalLower.startsWith(q)) {
      matches.push({ skill, matchedAlias: null, score: 2 });
      continue;
    }

    const prefixAlias = skill.aliases.find((alias) =>
      alias.toLowerCase().startsWith(q),
    );
    if (prefixAlias) {
      matches.push({ skill, matchedAlias: prefixAlias, score: 3 });
      continue;
    }

    if (canonicalLower.includes(q)) {
      matches.push({ skill, matchedAlias: null, score: 4 });
      continue;
    }

    const subAlias = skill.aliases.find((alias) =>
      alias.toLowerCase().includes(q),
    );
    if (subAlias) {
      matches.push({ skill, matchedAlias: subAlias, score: 5 });
    }
  }

  matches.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    return a.skill.canonicalName.localeCompare(b.skill.canonicalName, 'ko');
  });

  return matches.slice(0, 12);
}

function stagePillClass(stageLabel: string): string {
  if (stageLabel.startsWith('1단계')) return 'is-stage-1';
  if (stageLabel.startsWith('2단계')) return 'is-stage-2';
  return 'is-stage-3';
}

function sortItemsStable(items: PersonalGapItemDto[]): PersonalGapItemDto[] {
  return [...items].sort((a, b) => {
    const pctDiff = (b.percentage ?? -1) - (a.percentage ?? -1);
    if (pctDiff !== 0) return pctDiff;
    if (b.postingCount !== a.postingCount) return b.postingCount - a.postingCount;
    return a.canonicalName.localeCompare(b.canonicalName, 'ko');
  });
}

export const PersonalGapPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [profile, setProfile] = useState<PersonalGapProfile>(() =>
    userProfileStore.getPersonalProfile(),
  );
  const [skillQuery, setSkillQuery] = useState('');
  const [isComboOpen, setIsComboOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const [inputFeedback, setInputFeedback] = useState<string | null>(null);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  const [evidenceTarget, setEvidenceTarget] = useState<{
    skillId: number;
    canonicalName: string;
  } | null>(null);
  const [evidencePage, setEvidencePage] = useState(0);
  const comboBlurTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (comboBlurTimerRef.current !== null) {
        window.clearTimeout(comboBlurTimerRef.current);
      }
    };
  }, []);

  const comboboxInputId = useId();
  const comboboxListId = useId();
  const roleSelectId = useId();

  const parsedSeniority = parseSeniorityFilterWithStatus(
    searchParams.get('seniority'),
  );
  const seniority: SeniorityFilter = parsedSeniority.value;

  useEffect(() => {
    if (!parsedSeniority.wasInvalid) return;
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('seniority');
    setRecoveryNotice(
      '유효하지 않은 경력 필터(seniority) 값을 기본값(전체)으로 복구했습니다.',
    );
    setSearchParams(nextParams, { replace: true });
  }, [parsedSeniority.wasInvalid, searchParams, setSearchParams]);

  const rolesQuery = useRolesQuery();
  const catalogQuery = useSkillCatalogQuery();
  const rolesData = rolesQuery.data;
  const catalogSkills = useMemo(
    () => catalogQuery.data?.skills ?? [],
    [catalogQuery.data],
  );

  const validRoleCodes = useMemo(
    () => new Set(rolesData?.roles.map((r) => r.roleCode) ?? []),
    [rolesData],
  );

  const resolvedTargetRoleCode = useMemo(() => {
    if (!rolesData) return null;
    if (
      profile.targetRoleCode &&
      validRoleCodes.has(profile.targetRoleCode)
    ) {
      return profile.targetRoleCode;
    }
    return rolesData.defaultRoleCode;
  }, [profile.targetRoleCode, rolesData, validRoleCodes]);

  const analysisQuery = usePersonalGapAnalysisQuery(
    resolvedTargetRoleCode,
    profile.ownedSkillIds,
    seniority,
  );
  const analysisData = analysisQuery.data;

  const evidenceQuery = useEvidenceQuery({
    roleCode: resolvedTargetRoleCode,
    skillId: evidenceTarget?.skillId ?? null,
    requirementType: 'ALL',
    seniority,
    page: evidencePage,
    size: 20,
  });

  useEffect(() => {
    setEvidencePage(0);
  }, [resolvedTargetRoleCode, evidenceTarget?.skillId, seniority]);

  useEffect(() => {
    document.title = analysisData
      ? `개인 역량 분석 · ${analysisData.targetRoleName} | RoleAtlas`
      : '개인 역량 분석 | RoleAtlas';
  }, [analysisData]);

  const commitProfile = useCallback((next: PersonalGapProfile) => {
    setProfile(next);
    userProfileStore.savePersonalProfile(next);
  }, []);

  const ownedIdSet = useMemo(
    () => new Set(profile.ownedSkillIds),
    [profile.ownedSkillIds],
  );

  const skillNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const s of catalogSkills) {
      map.set(s.skillId, s.canonicalName);
    }
    if (analysisData) {
      for (const item of [
        ...analysisData.matchedTechStacks,
        ...analysisData.missingTechStacks,
        ...analysisData.matchedCompetencies,
        ...analysisData.missingCompetencies,
      ]) {
        map.set(item.skillId, item.canonicalName);
      }
    }
    return map;
  }, [analysisData, catalogSkills]);

  const catalogMatches = useMemo(
    () => findCatalogMatches(catalogSkills, skillQuery),
    [catalogSkills, skillQuery],
  );

  const trimmedQuery = skillQuery.trim();
  const hasExactCatalogMatch = useMemo(() => {
    if (!trimmedQuery) return false;
    const lower = trimmedQuery.toLowerCase();
    return catalogSkills.some(
      (skill) =>
        skill.canonicalName.toLowerCase() === lower ||
        skill.aliases.some((alias) => alias.toLowerCase() === lower),
    );
  }, [catalogSkills, trimmedQuery]);

  const showCustomTagOption = Boolean(trimmedQuery) && !hasExactCatalogMatch;
  const totalDropdownOptions =
    catalogMatches.length + (showCustomTagOption ? 1 : 0);
  const safeHighlight =
    totalDropdownOptions > 0
      ? Math.min(highlightedIdx, totalDropdownOptions - 1)
      : -1;

  const handleChangeTargetRole = useCallback(
    (nextRoleCode: string) => {
      setEvidenceTarget(null);
      commitProfile({
        ...profile,
        targetRoleCode: nextRoleCode,
      });
    },
    [commitProfile, profile],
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

  const handleToggleOwnedSkill = useCallback(
    (skillId: number) => {
      const exists = profile.ownedSkillIds.includes(skillId);
      const nextOwned = exists
        ? profile.ownedSkillIds.filter((id) => id !== skillId)
        : [...profile.ownedSkillIds, skillId];
      commitProfile({
        ...profile,
        targetRoleCode: resolvedTargetRoleCode ?? profile.targetRoleCode,
        ownedSkillIds: nextOwned,
      });
    },
    [commitProfile, profile, resolvedTargetRoleCode],
  );

  const handleAddCatalogSkill = useCallback(
    (match: CatalogMatch) => {
      const alreadyOwned = profile.ownedSkillIds.includes(match.skill.skillId);
      if (!alreadyOwned) {
        commitProfile({
          ...profile,
          targetRoleCode: resolvedTargetRoleCode ?? profile.targetRoleCode,
          ownedSkillIds: [...profile.ownedSkillIds, match.skill.skillId],
        });
      }
      if (match.matchedAlias) {
        setInputFeedback(
          alreadyOwned
            ? `'${match.matchedAlias}' → '${match.skill.canonicalName}' 항목은 이미 보유 목록에 있습니다.`
            : `'${match.matchedAlias}' 입력을 '${match.skill.canonicalName}'(으)로 정규화해 추가했습니다.`,
        );
      } else {
        setInputFeedback(
          alreadyOwned
            ? `'${match.skill.canonicalName}' 항목은 이미 보유 목록에 있습니다.`
            : `'${match.skill.canonicalName}' 항목을 보유 목록에 추가했습니다.`,
        );
      }
      setSkillQuery('');
      setIsComboOpen(false);
      setHighlightedIdx(0);
    },
    [commitProfile, profile, resolvedTargetRoleCode],
  );

  const handleAddCustomTag = useCallback(
    (rawLabel: string) => {
      const cleaned = rawLabel.trim();
      if (!cleaned) return;
      const alreadyExists = profile.customSkillLabels.some(
        (label) => label.toLowerCase() === cleaned.toLowerCase(),
      );
      if (!alreadyExists) {
        commitProfile({
          ...profile,
          targetRoleCode: resolvedTargetRoleCode ?? profile.targetRoleCode,
          customSkillLabels: [...profile.customSkillLabels, cleaned],
        });
      }
      setInputFeedback(
        `'${cleaned}'을(를) 사용자 태그로 저장했습니다. 현재 공고 사전에 없어 통계 매칭에서 제외됩니다.`,
      );
      setSkillQuery('');
      setIsComboOpen(false);
      setHighlightedIdx(0);
    },
    [commitProfile, profile, resolvedTargetRoleCode],
  );

  const handleRemoveCustomTag = useCallback(
    (labelToRemove: string) => {
      commitProfile({
        ...profile,
        customSkillLabels: profile.customSkillLabels.filter(
          (label) => label !== labelToRemove,
        ),
      });
    },
    [commitProfile, profile],
  );

  const handleResetProfile = useCallback(() => {
    userProfileStore.resetPersonalProfile();
    const resetState: PersonalGapProfile = {
      targetRoleCode: resolvedTargetRoleCode,
      ownedSkillIds: [],
      customSkillLabels: [],
    };
    setProfile(resetState);
    if (resolvedTargetRoleCode) {
      userProfileStore.savePersonalProfile(resetState);
    }
    setInputFeedback('보유 역량 목록을 초기화했습니다.');
  }, [resolvedTargetRoleCode]);

  const handleComboboxKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isComboOpen) {
        setIsComboOpen(true);
        setHighlightedIdx(0);
        return;
      }
      if (totalDropdownOptions > 0) {
        setHighlightedIdx((prev) => (prev + 1) % totalDropdownOptions);
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isComboOpen) {
        setIsComboOpen(true);
        setHighlightedIdx(Math.max(0, totalDropdownOptions - 1));
        return;
      }
      if (totalDropdownOptions > 0) {
        setHighlightedIdx(
          (prev) => (prev - 1 + totalDropdownOptions) % totalDropdownOptions,
        );
      }
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (isComboOpen && safeHighlight >= 0) {
        if (safeHighlight < catalogMatches.length) {
          handleAddCatalogSkill(catalogMatches[safeHighlight]);
          return;
        }
        if (showCustomTagOption) {
          handleAddCustomTag(trimmedQuery);
          return;
        }
      }
      if (catalogMatches.length > 0 && hasExactCatalogMatch) {
        handleAddCatalogSkill(catalogMatches[0]);
      } else if (trimmedQuery) {
        handleAddCustomTag(trimmedQuery);
      }
    } else if (event.key === 'Escape') {
      setIsComboOpen(false);
    }
  };

  const quickTechItems = useMemo(() => {
    if (!analysisData) return [];
    return sortItemsStable([
      ...analysisData.matchedTechStacks,
      ...analysisData.missingTechStacks,
    ]).slice(0, 8);
  }, [analysisData]);

  const quickCompetencyItems = useMemo(() => {
    if (!analysisData) return [];
    return sortItemsStable([
      ...analysisData.matchedCompetencies,
      ...analysisData.missingCompetencies,
    ]).slice(0, 6);
  }, [analysisData]);

  const handleOpenEvidence = useCallback(
    (skillId: number, canonicalName: string) => {
      setEvidencePage(0);
      setEvidenceTarget({ skillId, canonicalName });
    },
    [],
  );

  const activeDescendant =
    isComboOpen && safeHighlight >= 0
      ? safeHighlight < catalogMatches.length
        ? `${comboboxListId}-skill-${catalogMatches[safeHighlight].skill.skillId}`
        : `${comboboxListId}-custom`
      : undefined;

  return (
    <AppShell>
      <FeatureGate
        featureKey="personalGap"
        title="개인 역량 분석"
        description="보유 기술과 목표 직무 요구사항을 비교해 우선 학습 역량과 타 직군 적합도를 확인합니다."
      >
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
        ) : (
          <>
            {/* Hero & Controls */}
            <section className="hero-card pg-hero" aria-labelledby="pg-heading">
              <div className="hero-meta-row">
                <span className="meta-pill">무로그인 · 브라우저 로컬 저장</span>
                <span className="meta-pill">
                  표본 출처: {rolesData.sourceScopeLabel}
                </span>
                <span className="meta-pill mono">
                  최근 {rolesData.windowMonths}개월 기준
                </span>
                {analysisData && (
                  <span className="meta-pill mono">
                    목표 직무 표본 {analysisData.totalPostings}건
                  </span>
                )}
                {analysisData &&
                  seniority !== 'ALL' &&
                  analysisData.excludedUnspecifiedCount > 0 && (
                    <span className="meta-pill mono">
                      경력 미명시 {analysisData.excludedUnspecifiedCount}건 제외
                    </span>
                  )}
                {analysisData?.lowSampleWarning && (
                  <span className="meta-pill is-warning">
                    소표본 주의 ({analysisData.totalPostings}건)
                  </span>
                )}
              </div>

              <div className="hero-title-group">
                <p className="hero-kicker mono">INT-014 · PERSONAL SKILL GAP</p>
                <h1 id="pg-heading" className="hero-heading">
                  개인 역량 분석
                  {analysisData && (
                    <span className="hero-heading__count">
                      {analysisData.targetRoleName} ·{' '}
                      {SENIORITY_FILTER_LABELS[seniority]}
                    </span>
                  )}
                </h1>
                <p className="hero-desc">
                  보유한 기술 스택과 직무 역량을 입력하면 목표 직무의 필수 요구
                  기준으로 지금 보완할 우선 역량 Top 3와 10개 IT 직군별 가중
                  매칭률을 실시간으로 계산합니다.
                </p>
              </div>

              <div className="pg-controls-row">
                <div className="pg-control-group">
                  <label htmlFor={roleSelectId} className="pg-control-label">
                    목표 직무 선택
                  </label>
                  <select
                    id={roleSelectId}
                    className="pg-role-select"
                    value={resolvedTargetRoleCode ?? ''}
                    onChange={(event) =>
                      handleChangeTargetRole(event.target.value)
                    }
                  >
                    {rolesData.roles.map((role) => (
                      <option key={role.roleCode} value={role.roleCode}>
                        {role.roleName} ({role.totalPostings}건)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pg-control-group">
                  <span className="pg-control-label">목표 직무 경력 필터</span>
                  <div
                    className="req-segment is-compact"
                    role="group"
                    aria-label="경력 수준 필터"
                  >
                    {SENIORITY_FILTER_OPTIONS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        className={`req-segment__btn${
                          seniority === option.value ? ' is-active' : ''
                        }`}
                        aria-pressed={seniority === option.value}
                        onClick={() => handleSelectSeniority(option.value)}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Owned Skill Input Panel */}
            <section
              className="surface-paper pg-input-panel"
              aria-labelledby="pg-input-heading"
            >
              <div className="section-header">
                <div className="section-header__copy">
                  <p className="section-index mono">01 · OWNED SKILLS INPUT</p>
                  <h2 id="pg-input-heading" className="section-title">
                    보유 기술·역량 입력
                  </h2>
                  <p className="section-subtitle">
                    별칭 검색으로 자동 정규화해 추가하거나, 목표 직무의 상위
                    요구 항목을 1클릭으로 체크하세요.
                  </p>
                </div>
                <span className="section-badge mono">
                  보유 {profile.ownedSkillIds.length}개
                  {profile.customSkillLabels.length > 0
                    ? ` · 사용자 태그 ${profile.customSkillLabels.length}개`
                    : ''}
                </span>
              </div>

              <div className="pg-input-grid">
                {/* Input 1: Alias-normalized skill search combobox */}
                <div className="pg-input-box">
                  <h3 className="pg-input-box__title">
                    1. 별칭 자동 정규화 검색
                  </h3>
                  <p className="pg-input-box__hint">
                    예: <code>k8s</code> → Kubernetes, <code>ts</code> →
                    TypeScript. 공고 사전에 없는 항목은 사용자 태그로 보관할 수
                    있습니다.
                  </p>

                  <div className="pg-combobox-row">
                    <div className="pg-combobox">
                      <label htmlFor={comboboxInputId} className="visually-hidden">
                        보유 기술 또는 별칭 검색
                      </label>
                      <input
                        id={comboboxInputId}
                        type="text"
                        role="combobox"
                        className="pg-combobox__input"
                        placeholder="기술·역량 또는 별칭 입력 (예: k8s, Java, 트래픽)"
                        value={skillQuery}
                        aria-expanded={isComboOpen}
                        aria-controls={comboboxListId}
                        aria-autocomplete="list"
                        aria-activedescendant={activeDescendant}
                        onFocus={() => {
                          if (comboBlurTimerRef.current !== null) {
                            window.clearTimeout(comboBlurTimerRef.current);
                            comboBlurTimerRef.current = null;
                          }
                          setIsComboOpen(true);
                        }}
                        onBlur={() => {
                          comboBlurTimerRef.current = window.setTimeout(() => {
                            comboBlurTimerRef.current = null;
                            setIsComboOpen(false);
                          }, 120);
                        }}
                        onChange={(event) => {
                          setSkillQuery(event.target.value);
                          setIsComboOpen(true);
                          setHighlightedIdx(0);
                        }}
                        onKeyDown={handleComboboxKeyDown}
                      />

                      {isComboOpen && totalDropdownOptions > 0 && (
                        <ul
                          id={comboboxListId}
                          role="listbox"
                          aria-label="기술·역량 검색 결과"
                          className="pg-combobox__list"
                        >
                          {catalogMatches.map((match, idx) => {
                            const isHighlighted = idx === safeHighlight;
                            const isOwned = ownedIdSet.has(match.skill.skillId);
                            return (
                              <li
                                key={match.skill.skillId}
                                id={`${comboboxListId}-skill-${match.skill.skillId}`}
                                role="option"
                                aria-selected={isHighlighted}
                                className={`pg-combobox__option${
                                  isHighlighted ? ' is-highlighted' : ''
                                }`}
                                onMouseDown={(event) => {
                                  event.preventDefault();
                                  handleAddCatalogSkill(match);
                                }}
                              >
                                <span className="pg-combobox__option-main">
                                  <span className="pg-combobox__option-name">
                                    {match.skill.canonicalName}
                                  </span>
                                  {match.matchedAlias && (
                                    <span className="pg-combobox__option-alias">
                                      (별칭: {match.matchedAlias})
                                    </span>
                                  )}
                                </span>
                                <span className="pg-combobox__option-meta mono">
                                  {isOwned
                                    ? '보유 중'
                                    : match.skill.itemType === 'TECH_STACK'
                                      ? '기술 스택'
                                      : '직무 역량'}
                                </span>
                              </li>
                            );
                          })}

                          {showCustomTagOption && (
                            <li
                              id={`${comboboxListId}-custom`}
                              role="option"
                              aria-selected={
                                safeHighlight === catalogMatches.length
                              }
                              className={`pg-combobox__option${
                                safeHighlight === catalogMatches.length
                                  ? ' is-highlighted'
                                  : ''
                              }`}
                              onMouseDown={(event) => {
                                event.preventDefault();
                                handleAddCustomTag(trimmedQuery);
                              }}
                            >
                              <span className="pg-combobox__option-main">
                                <span className="pg-combobox__option-name">
                                  &ldquo;{trimmedQuery}&rdquo; 사용자 태그로 추가
                                </span>
                              </span>
                              <span className="pg-combobox__option-meta">
                                사전 미등록
                              </span>
                            </li>
                          )}
                        </ul>
                      )}
                    </div>

                    <button
                      type="button"
                      className="pg-combobox__custom-btn"
                      disabled={!showCustomTagOption}
                      onClick={() => handleAddCustomTag(trimmedQuery)}
                    >
                      사용자 태그로 추가
                    </button>
                  </div>

                  {inputFeedback && (
                    <p className="pg-input-feedback" role="status">
                      {inputFeedback}
                    </p>
                  )}
                </div>

                {/* Input 2: Quick checkboxes for top items of target role */}
                <div className="pg-input-box">
                  <h3 className="pg-input-box__title">
                    2. 목표 직무 상위 항목 빠른 선택
                  </h3>
                  <p className="pg-input-box__hint">
                    체크하거나 해제하면 아래 Top 3 추천과 직군별 매칭률이 즉시
                    갱신됩니다.
                  </p>

                  {quickTechItems.length === 0 &&
                  quickCompetencyItems.length === 0 ? (
                    <p className="pg-empty-inline">
                      현재 조건의 목표 직무에 표시할 상위 항목이 없습니다.
                    </p>
                  ) : (
                    <div className="pg-quick-groups">
                      {quickTechItems.length > 0 && (
                        <div className="pg-quick-group">
                          <span className="pg-quick-group__label mono">
                            상위 기술 스택
                          </span>
                          <div className="pg-checkbox-grid">
                            {quickTechItems.map((item) => {
                              const checked = ownedIdSet.has(item.skillId);
                              const pctText = formatPercentage(item.percentage);
                              return (
                                <label
                                  key={item.skillId}
                                  className={`pg-checkbox-pill${
                                    checked ? ' is-checked' : ''
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      handleToggleOwnedSkill(item.skillId)
                                    }
                                  />
                                  <span>{item.canonicalName}</span>
                                  {pctText && (
                                    <span className="pg-checkbox-pill__pct mono">
                                      {pctText}
                                    </span>
                                  )}
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {quickCompetencyItems.length > 0 && (
                        <div className="pg-quick-group">
                          <span className="pg-quick-group__label mono">
                            상위 직무 역량
                          </span>
                          <div className="pg-checkbox-grid">
                            {quickCompetencyItems.map((item) => {
                              const checked = ownedIdSet.has(item.skillId);
                              const pctText = formatPercentage(item.percentage);
                              return (
                                <label
                                  key={item.skillId}
                                  className={`pg-checkbox-pill${
                                    checked ? ' is-checked' : ''
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      handleToggleOwnedSkill(item.skillId)
                                    }
                                  />
                                  <span>{item.canonicalName}</span>
                                  {pctText && (
                                    <span className="pg-checkbox-pill__pct mono">
                                      {pctText}
                                    </span>
                                  )}
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Owned Skills Chip Bar + Custom Uncatalogued Tags */}
              <div className="pg-chips-bar">
                <div className="pg-chips-header">
                  <span className="pg-chips-header__title">
                    선택한 보유 역량 ({profile.ownedSkillIds.length}개)
                  </span>
                  {(profile.ownedSkillIds.length > 0 ||
                    profile.customSkillLabels.length > 0) && (
                    <button
                      type="button"
                      className="filter-action-btn"
                      onClick={handleResetProfile}
                    >
                      보유 역량 초기화
                    </button>
                  )}
                </div>

                {profile.ownedSkillIds.length === 0 ? (
                  <p className="pg-empty-inline">
                    아직 선택한 보유 역량이 없습니다. 위 검색창이나 빠른 체크
                    목록에서 보유 기술·역량을 추가해 보세요.
                  </p>
                ) : (
                  <ul
                    className="pg-chip-list"
                    aria-label="보유 기술 및 역량 목록"
                  >
                    {profile.ownedSkillIds.map((skillId) => {
                      const label =
                        skillNameById.get(skillId) ?? `항목 #${skillId}`;
                      return (
                        <li key={skillId} className="pg-skill-chip">
                          <span>{label}</span>
                          <button
                            type="button"
                            className="pg-skill-chip__remove"
                            aria-label={`${label} 보유 목록에서 제거`}
                            onClick={() => handleToggleOwnedSkill(skillId)}
                          >
                            <Icon name="x" size={12} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {profile.customSkillLabels.length > 0 && (
                  <div className="pg-custom-tags-box" role="note">
                    <p className="pg-custom-tags-box__notice">
                      사용자 일반 태그 (현재 공고 사전에 없어 통계 매칭에서
                      제외됩니다)
                    </p>
                    <ul
                      className="pg-chip-list"
                      aria-label="사전 미등록 사용자 태그"
                    >
                      {profile.customSkillLabels.map((label) => (
                        <li key={label} className="pg-skill-chip is-custom">
                          <span>{label}</span>
                          <button
                            type="button"
                            className="pg-skill-chip__remove"
                            aria-label={`${label} 사용자 태그 삭제`}
                            onClick={() => handleRemoveCustomTag(label)}
                          >
                            <Icon name="x" size={12} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>

            {/* Analysis Results */}
            {analysisQuery.isLoading && !analysisData ? (
              <div className="state-panel">
                <h2 className="state-panel__title">
                  개인 역량 갭을 분석하는 중입니다
                </h2>
                <p className="state-panel__desc">잠시만 기다려 주세요.</p>
              </div>
            ) : analysisQuery.error && !analysisData ? (
              <div className="state-panel is-error" role="alert">
                <Icon name="alert" size={24} />
                <h2 className="state-panel__title">
                  개인 역량 분석 결과를 불러오지 못했습니다
                </h2>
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
                {/* Top 3 Recommendations */}
                <section
                  className="surface-paper pg-rec-section"
                  aria-labelledby="pg-top3-heading"
                  aria-busy={analysisQuery.isFetching}
                >
                  <div className="section-header">
                    <div className="section-header__copy">
                      <p className="section-index mono">
                        02 · PRIORITY RECOMMENDATIONS
                      </p>
                      <h2 id="pg-top3-heading" className="section-title">
                        지금 보완할 추천 역량 Top 3
                      </h2>
                      <p className="section-subtitle">
                        기술 스택과 직무 역량을 구분하지 않고 미보유 항목 전체에서
                        필수 비중 우선(동률 시 전체 출현율 순) 상위 3개를
                        실시간으로 선정합니다.
                      </p>
                    </div>
                    <span className="section-badge mono">
                      상위 {analysisData.topRecommendations.length}개 추천
                    </span>
                  </div>

                  <div className="pg-rec-disclaimer">
                    <span className="category-pill">집계 사실 vs 추천 가이드 구분</span>
                    <span>
                      우측 출현율·근거 공고는 실제 집계 사실이며, 단계 라벨과 한
                      줄 팁은 규칙·정적 사전 기반 학습 안내입니다.
                    </span>
                  </div>

                  {analysisData.totalPostings === 0 ? (
                    <div className="state-panel is-inline">
                      <p className="state-panel__title">
                        현재 조건의 분석 공고가 0건입니다
                      </p>
                      <p className="state-panel__desc">
                        선택한 직무({analysisData.targetRoleName})와 경력 조건(
                        {SENIORITY_FILTER_LABELS[seniority]})에 해당하는 집계
                        공고가 없습니다.
                      </p>
                      {seniority !== 'ALL' && (
                        <button
                          type="button"
                          className="action-btn is-compact"
                          onClick={() => handleSelectSeniority('ALL')}
                        >
                          경력 필터 초기화
                        </button>
                      )}
                    </div>
                  ) : analysisData.topRecommendations.length === 0 ? (
                    <div className="state-panel is-inline">
                      <p className="state-panel__title">
                        현재 목표 직무의 주요 요구 역량을 모두 보유하고 있습니다
                      </p>
                      <p className="state-panel__desc">
                        아래 타 직군 교차 검색 표에서 연관 직무의 요구 역량도
                        함께 확인해 보세요.
                      </p>
                    </div>
                  ) : (
                    <ol className="pg-rec-list">
                      {analysisData.topRecommendations.map((rec) => {
                        const appearanceText =
                          formatPercentage(rec.appearancePct) ?? '—';
                        const requiredText =
                          formatPercentage(rec.requiredPct) ?? '0%';
                        const rankText = String(rec.rank).padStart(2, '0');
                        const coSkillNames = rec.coOccurringSkills.map(
                          (item) => item.canonicalName,
                        );
                        return (
                          <li key={rec.skillId} className="pg-rec-card">
                            <div className="pg-rec-card__top">
                              <div className="pg-rec-card__identity">
                                <span className="pg-rec-rank mono">
                                  {rankText}
                                </span>
                                <div className="pg-rec-title-group">
                                  <div className="pg-rec-title-line">
                                    <h3 className="pg-rec-title">
                                      {rec.canonicalName}
                                    </h3>
                                    <span
                                      className={`pg-stage-pill ${stagePillClass(
                                        rec.stageLabel,
                                      )}`}
                                    >
                                      {rec.stageLabel}
                                    </span>
                                    <span className="category-pill">
                                      {rec.itemType === 'TECH_STACK'
                                        ? '기술 스택'
                                        : '직무 역량'}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="pg-rec-fact-box tabular">
                                <span className="pg-rec-fact-box__main">
                                  공고 출현 {appearanceText}
                                </span>
                                <span className="pg-rec-fact-box__sub mono">
                                  필수 {requiredText} · {rec.postingCount}건
                                </span>
                              </div>
                            </div>

                            <div className="pg-rec-tip-box">
                              <span className="pg-rec-tip-box__label mono">
                                {rec.tipSource === 'CURATED'
                                  ? '학습 가이드 · 큐레이션 팁'
                                  : '학습 가이드 · 집계 규칙 안내'}
                              </span>
                              <p className="pg-rec-tip-box__text">
                                {rec.actionTip}
                              </p>
                            </div>

                            <div className="pg-rec-card__footer">
                              <span className="pg-co-skills">
                                {coSkillNames.length > 0 ? (
                                  <>
                                    <strong>함께 요구되는 조합</strong> ·{' '}
                                    {coSkillNames.join(' · ')}
                                  </>
                                ) : (
                                  '함께 요구되는 조합 · 기준 공고 3건 미만으로 생략'
                                )}
                              </span>

                              <button
                                type="button"
                                className="pg-evidence-btn"
                                onClick={() =>
                                  handleOpenEvidence(
                                    rec.skillId,
                                    rec.canonicalName,
                                  )
                                }
                              >
                                근거 공고 보기 →
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </section>

                {/* Matched / Missing Split Gap Lists */}
                <div className="pg-gap-grid">
                  <GapBreakdownSection
                    indexLabel="03 · TECH STACK GAP"
                    title="기술 스택 보유·미보유"
                    matched={analysisData.matchedTechStacks}
                    missing={analysisData.missingTechStacks}
                    totalPostings={analysisData.totalPostings}
                    onToggleOwned={handleToggleOwnedSkill}
                    onOpenEvidence={handleOpenEvidence}
                  />

                  <GapBreakdownSection
                    indexLabel="04 · COMPETENCY GAP"
                    title="직무 역량 보유·미보유"
                    matched={analysisData.matchedCompetencies}
                    missing={analysisData.missingCompetencies}
                    totalPostings={analysisData.totalPostings}
                    onToggleOwned={handleToggleOwnedSkill}
                    onOpenEvidence={handleOpenEvidence}
                  />
                </div>

                {/* Cross-Role Matches Table (All 10 IT Roles) */}
                <section
                  className="surface-paper"
                  aria-labelledby="pg-cross-heading"
                >
                  <div className="section-header">
                    <div className="section-header__copy">
                      <p className="section-index mono">
                        05 · CROSS-ROLE MATCHING
                      </p>
                      <h2 id="pg-cross-heading" className="section-title">
                        타 직군 교차 검색
                      </h2>
                      <p className="section-subtitle">
                        현재 입력한 보유 역량이 10개 IT 직무 전체에서 얼마나
                        요구되는지 요구 비중 가중 매칭률(%)과 표본 공고 수로
                        비교합니다. 직무를 클릭하면 목표 직무로 바로 전환됩니다.
                      </p>
                    </div>
                    <span className="section-badge mono">
                      전체 {analysisData.crossRoleMatches.length}개 직군
                    </span>
                  </div>

                  <div className="pg-cross-table-wrap">
                    <table className="pg-cross-table">
                      <thead>
                        <tr>
                          <th scope="col">직무</th>
                          <th scope="col">요구 비중 가중 매칭률</th>
                          <th scope="col" className="is-num">
                            일치 항목 수
                          </th>
                          <th scope="col" className="is-num">
                            직무 전체 분석 공고 수
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {analysisData.crossRoleMatches.map((row) => {
                          const isCurrent =
                            row.roleCode === analysisData.targetRoleCode;
                          const pctText =
                            row.weightedMatchPct !== null
                              ? formatPercentage(row.weightedMatchPct)
                              : null;
                          const barWidth =
                            row.weightedMatchPct !== null
                              ? Math.max(
                                  0,
                                  Math.min(100, row.weightedMatchPct),
                                )
                              : 0;
                          return (
                            <tr
                              key={row.roleCode}
                              className={`pg-cross-row${
                                isCurrent ? ' is-current' : ''
                              }`}
                            >
                              <td>
                                <button
                                  type="button"
                                  className="pg-cross-role-btn"
                                  onClick={() =>
                                    handleChangeTargetRole(row.roleCode)
                                  }
                                >
                                  <span>{row.roleName}</span>
                                  {isCurrent && (
                                    <span className="pg-current-pill">
                                      현재 목표
                                    </span>
                                  )}
                                </button>
                              </td>
                              <td>
                                {pctText ? (
                                  <div className="pg-match-bar-cell">
                                    <div
                                      className="pg-match-track"
                                      aria-hidden="true"
                                    >
                                      <div
                                        className="pg-match-fill"
                                        style={{ width: `${barWidth}%` }}
                                      />
                                    </div>
                                    <span className="pg-match-value mono">
                                      {pctText}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="pg-empty-inline">
                                    집계 표본 없음
                                  </span>
                                )}
                              </td>
                              <td className="is-num tabular mono">
                                {row.matchedCount} / {row.totalRequiredItems}개
                              </td>
                              <td className="is-num tabular mono">
                                {row.totalPostings}건
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
            ) : null}
          </>
        )}

        <EvidenceDrawer
          isOpen={evidenceTarget !== null && Boolean(resolvedTargetRoleCode)}
          requirementType="ALL"
          selectedItemName={evidenceTarget?.canonicalName ?? null}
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

interface GapBreakdownSectionProps {
  indexLabel: string;
  title: string;
  matched: PersonalGapItemDto[];
  missing: PersonalGapItemDto[];
  totalPostings: number;
  onToggleOwned: (skillId: number) => void;
  onOpenEvidence: (skillId: number, canonicalName: string) => void;
}

const GapBreakdownSection: React.FC<GapBreakdownSectionProps> = ({
  indexLabel,
  title,
  matched,
  missing,
  totalPostings,
  onToggleOwned,
  onOpenEvidence,
}) => {
  const headingId = useId();
  return (
    <section className="surface-paper" aria-labelledby={headingId}>
      <div className="section-header">
        <div className="section-header__copy">
          <p className="section-index mono">{indexLabel}</p>
          <h2 id={headingId} className="section-title">
            {title}
          </h2>
        </div>
        <span className="section-badge mono">
          보유 {matched.length} · 미보유 {missing.length}
        </span>
      </div>

      {totalPostings === 0 ? (
        <p className="pg-empty-inline">
          분석 공고가 0건이어서 보유·미보유 항목을 계산할 수 없습니다.
        </p>
      ) : (
        <>
          <div className="pg-gap-subsection">
            <h3 className="pg-gap-subsection__title">
              <span>미보유 항목 (필수 비중 우선)</span>
              <span className="mono">{missing.length}개</span>
            </h3>
            {missing.length === 0 ? (
              <p className="pg-empty-inline">미보유 항목이 없습니다.</p>
            ) : (
              <ul className="pg-gap-list">
                {missing.map((item) => (
                  <li key={item.skillId} className="pg-gap-item">
                    <div className="pg-gap-item__main">
                      <span className="pg-gap-item__name">
                        {item.canonicalName}
                      </span>
                      <span className="pg-gap-item__stats tabular mono">
                        전체 {formatPercentage(item.percentage) ?? '—'} · 필수{' '}
                        {formatPercentage(item.requiredPct) ?? '0%'} ·{' '}
                        {item.postingCount}건
                      </span>
                    </div>
                    <div className="pg-gap-item__actions">
                      <button
                        type="button"
                        className="pg-mini-btn"
                        onClick={() => onToggleOwned(item.skillId)}
                      >
                        보유 추가
                      </button>
                      <button
                        type="button"
                        className="pg-mini-btn"
                        onClick={() =>
                          onOpenEvidence(item.skillId, item.canonicalName)
                        }
                      >
                        근거 보기
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="pg-gap-subsection">
            <h3 className="pg-gap-subsection__title">
              <span>보유 중인 항목</span>
              <span className="mono">{matched.length}개</span>
            </h3>
            {matched.length === 0 ? (
              <p className="pg-empty-inline">
                아직 이 영역에서 일치하는 보유 항목이 없습니다.
              </p>
            ) : (
              <ul className="pg-gap-list">
                {matched.map((item) => (
                  <li key={item.skillId} className="pg-gap-item is-matched">
                    <div className="pg-gap-item__main">
                      <span className="pg-gap-item__name">
                        {item.canonicalName}
                      </span>
                      <span className="pg-gap-item__stats tabular mono">
                        전체 {formatPercentage(item.percentage) ?? '—'} · 필수{' '}
                        {formatPercentage(item.requiredPct) ?? '0%'} ·{' '}
                        {item.postingCount}건
                      </span>
                    </div>
                    <div className="pg-gap-item__actions">
                      <button
                        type="button"
                        className="pg-mini-btn"
                        onClick={() => onToggleOwned(item.skillId)}
                      >
                        보유 해제
                      </button>
                      <button
                        type="button"
                        className="pg-mini-btn"
                        onClick={() =>
                          onOpenEvidence(item.skillId, item.canonicalName)
                        }
                      >
                        근거 보기
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
};
