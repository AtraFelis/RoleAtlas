import React, { useEffect, useMemo, useRef, useState } from 'react';
import { STAGE_LABELS } from '../data/mockData';
import type {
  ExperienceId,
  ExperienceLevel,
  RecommendationResult,
  RoleId,
  RoleInfo,
  StackItem,
} from '../types/roleAtlas';
import {
  getCrossRoleSkillMatches,
  getSkillPctForExperience,
} from '../utils/roleHelpers';
import { Icon } from './Icons';

interface RecommendationPanelProps {
  role: RoleId;
  roleInfo: RoleInfo;
  experience: ExperienceId;
  expInfo: ExperienceLevel;
  stacks: StackItem[];
  ownedList: string[];
  ownedSet: Record<string, boolean>;
  recommendation: RecommendationResult;
  onToggleSkill: (skillName: string) => void;
  onAddCustomSkill: (skillName: string) => void;
  onResetSkills: () => void;
  onJumpToKeyword: (keyword: string) => void;
  onSelectExperience: (expId: ExperienceId) => void;
  onSelectRole: (roleId: RoleId) => void;
}

export const RecommendationPanel: React.FC<RecommendationPanelProps> = ({
  role,
  roleInfo,
  experience,
  expInfo,
  stacks,
  ownedList,
  ownedSet,
  recommendation,
  onToggleSkill,
  onAddCustomSkill,
  onResetSkills,
  onJumpToKeyword,
  onSelectExperience,
  onSelectRole,
}) => {
  const [skillQuery, setSkillQuery] = useState('');
  const skillInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSkillQuery('');
  }, [role]);

  const {
    filteredCore,
    filteredExtra,
    crossMatches,
    hasExactMatch,
  } = useMemo(() => {
    const rawQuery = skillQuery.trim();
    const q = rawQuery.toLowerCase();

    const sortedCore = [...stacks].sort(
      (a, b) =>
        getSkillPctForExperience(b, experience) -
        getSkillPctForExperience(a, experience)
    );

    const coreNameMap: Record<string, boolean> = {};
    sortedCore.forEach((it) => {
      coreNameMap[it.name.toLowerCase()] = true;
    });

    const extraOwned = ownedList.filter(
      (name) => !coreNameMap[name.toLowerCase()]
    );

    const fCore = q
      ? sortedCore.filter((it) => {
          const hay = [it.name, it.category, it.comboWith.join(' ')]
            .join(' ')
            .toLowerCase();
          return hay.includes(q);
        })
      : sortedCore;

    const fExtra = q
      ? extraOwned.filter((name) => name.toLowerCase().includes(q))
      : extraOwned;

    const excludeForCross: Record<string, boolean> = { ...coreNameMap };
    extraOwned.forEach((n) => {
      excludeForCross[n.toLowerCase()] = true;
    });

    const cross = q ? getCrossRoleSkillMatches(role, q, excludeForCross) : [];

    const exact =
      Boolean(q) &&
      (fCore.some((it) => it.name.toLowerCase() === q) ||
        fExtra.some((n) => n.toLowerCase() === q) ||
        cross.some((m) => m.name.toLowerCase() === q));

    return {
      filteredCore: fCore,
      filteredExtra: fExtra,
      crossMatches: cross,
      hasExactMatch: exact,
    };
  }, [stacks, ownedList, skillQuery, role, experience]);

  const trimmedQuery = skillQuery.trim();
  const hasVisibleMatches =
    filteredCore.length > 0 || filteredExtra.length > 0 || crossMatches.length > 0;
  const hasAnyOwned = ownedList.length > 0;

  const recContextText =
    recommendation.ownedCount === 0
      ? `${roleInfo.label} · ${expInfo.label} 공고 기준 핵심 역량 Top 3 (보유 기술 체크 시 실시간 반영)`
      : `보유 기술 ${recommendation.ownedCount}개 제외 · 단계별 학습 우선순위 순`;

  const expPctPrefix =
    experience === 'all' ? '공고 출현 ' : `${expInfo.shortLabel} 공고 `;

  const handleAddCustom = (name: string) => {
    onAddCustomSkill(name);
    setSkillQuery('');
  };

  const handleSkillSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!trimmedQuery) return;
      if (filteredCore.length > 0) {
        onToggleSkill(filteredCore[0].name);
      } else if (filteredExtra.length > 0) {
        onToggleSkill(filteredExtra[0]);
      } else if (crossMatches.length > 0) {
        onToggleSkill(crossMatches[0].name);
      } else {
        handleAddCustom(trimmedQuery);
      }
    } else if (e.key === 'Escape') {
      setSkillQuery('');
    }
  };

  return (
    <section
      id="section-recommend"
      className="surface-paper recommend-panel"
      aria-labelledby="rec-title"
    >
      <div className="recommend-grid">
        {/* Left Column: Owned Skill Matcher + Extensible Search */}
        <div className="skill-check-col">
          <div className="section-head__copy">
            <span className="section-kicker">맞춤 역량 진단</span>
            <h2 className="section-title">내 보유 기술 체크</h2>
            <p className="section-desc">
              현재 다룰 수 있는 기술·역량을 검색하거나 선택하면 부족한 핵심 역량 Top 3와 학습 순서를 바로 추천합니다.
            </p>
          </div>

          <div className="readiness-block">
            <div className="readiness-head">
              <span className="readiness-label">
                {roleInfo.label} · {expInfo.label} 기준 충족률
              </span>
              <div className="readiness-num">
                <span className="readiness-pct">{recommendation.readinessPct}%</span>
                <span className="readiness-count">
                  {recommendation.ownedCount} / {recommendation.totalCount}개 보유
                </span>
                {hasAnyOwned && (
                  <button
                    type="button"
                    className="preset-reset-btn"
                    onClick={onResetSkills}
                  >
                    초기화
                  </button>
                )}
              </div>
            </div>
            <div
              className="readiness-track"
              role="progressbar"
              aria-valuenow={recommendation.readinessPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="선택 직무 핵심 기술 충족률"
            >
              <div
                className="readiness-fill"
                style={{ width: `${recommendation.readinessPct}%` }}
              />
            </div>
          </div>

          <div className="skill-search-box">
            <span className="search-box__icon">
              <Icon name="search" size={15} />
            </span>
            <input
              ref={skillInputRef}
              id="ra-skill-search"
              className="search-input"
              type="search"
              autoComplete="off"
              placeholder="기술스택·역량 검색 또는 직접 추가 (예: Spring, React, SQL)"
              value={skillQuery}
              aria-label="보유 기술스택 및 역량 검색"
              onChange={(e) => setSkillQuery(e.target.value)}
              onKeyDown={handleSkillSearchKeyDown}
            />
            {trimmedQuery && (
              <button
                type="button"
                className="search-clear-btn"
                aria-label="기술 검색어 지우기"
                onClick={() => {
                  setSkillQuery('');
                  skillInputRef.current?.focus();
                }}
              >
                <Icon name="x" size={14} />
              </button>
            )}
          </div>

          <div
            className="skill-toggle-grid"
            role="group"
            aria-label="보유 기술 선택 목록"
          >
            {trimmedQuery && !hasVisibleMatches ? (
              <div className="skill-search-empty">
                <span>현재 직군 목록에 &quot;{trimmedQuery}&quot; 항목이 없습니다.</span>
                <button
                  type="button"
                  className="skill-add-custom-btn"
                  onClick={() => handleAddCustom(trimmedQuery)}
                >
                  + &quot;{trimmedQuery}&quot; 보유 역량으로 추가
                </button>
              </div>
            ) : (
              <>
                {filteredCore.map((it) => {
                  const isOwned = !!ownedSet[it.name];
                  const pct = getSkillPctForExperience(it, experience);
                  return (
                    <button
                      key={it.name}
                      type="button"
                      className={`skill-toggle-btn${isOwned ? ' is-checked' : ''}`}
                      aria-pressed={isOwned}
                      onClick={() => onToggleSkill(it.name)}
                    >
                      <span className="skill-toggle-box" aria-hidden="true">
                        {isOwned && <Icon name="check" size={11} />}
                      </span>
                      <span>{it.name}</span>
                      <span className="skill-toggle-pct">{pct}%</span>
                    </button>
                  );
                })}

                {filteredExtra.map((name) => (
                  <button
                    key={`extra-${name}`}
                    type="button"
                    className="skill-toggle-btn is-checked"
                    aria-pressed={true}
                    onClick={() => onToggleSkill(name)}
                  >
                    <span className="skill-toggle-box" aria-hidden="true">
                      <Icon name="check" size={11} />
                    </span>
                    <span>{name}</span>
                    <span className="skill-toggle-pct">추가됨</span>
                  </button>
                ))}

                {crossMatches.map((m) => {
                  const isOwned = !!ownedSet[m.name];
                  return (
                    <button
                      key={`cross-${m.name}`}
                      type="button"
                      className={`skill-toggle-btn${isOwned ? ' is-checked' : ''}`}
                      aria-pressed={isOwned}
                      onClick={() => onToggleSkill(m.name)}
                    >
                      <span className="skill-toggle-box" aria-hidden="true">
                        {isOwned && <Icon name="check" size={11} />}
                      </span>
                      <span>{m.name}</span>
                      <span className="skill-toggle-pct">{m.subLabel}</span>
                    </button>
                  );
                })}

                {trimmedQuery && !hasExactMatch && (
                  <button
                    type="button"
                    className="skill-add-custom-btn"
                    onClick={() => handleAddCustom(trimmedQuery)}
                  >
                    + &quot;{trimmedQuery}&quot; 직접 추가
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right Column: Top 3 Missing Skills & Roadmap Order */}
        <div className="rec-col">
          <div className="rec-head">
            <div className="section-head__copy">
              <span className="section-kicker">단계별 학습 추천</span>
              <h2 id="rec-title" className="section-title">
                지금 보완할 추천 역량 Top 3
              </h2>
              <p className="rec-context">{recContextText}</p>
            </div>
          </div>

          {recommendation.top3.length > 0 ? (
            <div className="rec-list">
              {recommendation.top3.map((it, idx) => {
                const pct = getSkillPctForExperience(it, experience);
                const rankStr = `0${idx + 1}`;
                const stageLabel = STAGE_LABELS[it.stage] ?? '2단계 · 실무 확장';

                return (
                  <article key={it.name} className="rec-item">
                    <div className="rec-item__top">
                      <div className="rec-item__lead">
                        <span className="rec-item__rank">{rankStr}</span>
                        <h3 className="rec-item__title">{it.name}</h3>
                        <span className="rec-item__stage">{stageLabel}</span>
                      </div>
                      <span className="rec-item__pct">
                        {expPctPrefix}
                        {pct}%
                      </span>
                    </div>

                    <p className="rec-item__tip">
                      {it.actionTip || `${it.category} 영역 핵심 요구 역량입니다.`}
                    </p>

                    <div className="rec-item__foot">
                      <div className="rec-combos">
                        <span>함께 요구되는 조합</span>
                        <span aria-hidden="true">·</span>
                        {it.comboWith.map((comboName, cIdx) => (
                          <React.Fragment key={comboName}>
                            {cIdx > 0 && <span aria-hidden="true">·</span>}
                            <button
                              type="button"
                              className="rec-combo-link"
                              onClick={() => onJumpToKeyword(comboName)}
                            >
                              {comboName}
                            </button>
                          </React.Fragment>
                        ))}
                      </div>

                      <button
                        type="button"
                        className="rec-snippet-btn"
                        onClick={() => onJumpToKeyword(it.name)}
                      >
                        <span>공고 문구 보기</span>
                        <Icon name="arrowRight" size={13} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rec-complete">
              <div className="rec-complete__title">
                {roleInfo.label} 핵심 기술 {recommendation.totalCount}종을 모두 보유하고 있습니다.
              </div>
              <p className="rec-complete__desc">
                {experience === 'senior'
                  ? '경력(3년+) 공고의 핵심 기술 요건을 모두 충족했습니다. 하단 키워드 표에서 세부 우대 문구와 연관 기술을 확인하거나 다른 직군 역량을 비교해 보세요.'
                  : '선택한 직무의 주요 기술을 모두 체크했습니다. 경력(3년+) 기준의 아키텍처·운영 역량이나 전체 직무로 시야를 넓혀 보세요.'}
              </p>
              <div className="rec-complete__actions">
                {experience !== 'senior' && (
                  <button
                    type="button"
                    className="preset-link-btn"
                    onClick={() => onSelectExperience('senior')}
                  >
                    경력 (3년+) 기준으로 보기
                  </button>
                )}
                {role !== 'all' && (
                  <button
                    type="button"
                    className="preset-link-btn"
                    onClick={() => onSelectRole('all')}
                  >
                    전체 직무 역량 보기
                  </button>
                )}
                <button
                  type="button"
                  className="preset-reset-btn"
                  onClick={onResetSkills}
                >
                  선택 초기화
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
