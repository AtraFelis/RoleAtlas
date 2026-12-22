import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EXPERIENCE_LEVELS, META, getRole } from '../data/mockData';
import type { ExperienceId, ExperienceLevel, RoleId, RoleInfo } from '../types/roleAtlas';
import {
  getCurrentQueryLabel,
  getRolePostingsForExperience,
  searchRoles,
} from '../utils/roleHelpers';
import { Icon } from './Icons';

interface HeroFilterBarProps {
  role: RoleId;
  roleInfo: RoleInfo;
  experience: ExperienceId;
  expInfo: ExperienceLevel;
  visibleRoleTabs: RoleInfo[];
  onSelectRole: (roleId: RoleId, notifyToast?: boolean) => void;
  onSelectExperience: (expId: ExperienceId) => void;
  onCopyLink: () => void;
  onSearchInKeywords: (query: string) => void;
}

export const HeroFilterBar: React.FC<HeroFilterBarProps> = ({
  role,
  roleInfo,
  experience,
  expInfo,
  visibleRoleTabs,
  onSelectRole,
  onSelectExperience,
  onCopyLink,
  onSearchInKeywords,
}) => {
  const [roleSearchQuery, setRoleSearchQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => searchRoles(roleSearchQuery), [roleSearchQuery]);

  useEffect(() => {
    setHighlightIndex(0);
  }, [roleSearchQuery]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        searchWrapRef.current &&
        !searchWrapRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('click', handleOutsideClick);
    return () => document.removeEventListener('click', handleOutsideClick);
  }, []);

  const handlePickRole = (pickedId: RoleId) => {
    setMenuOpen(false);
    setRoleSearchQuery('');
    setHighlightIndex(0);
    onSelectRole(pickedId, true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (matches.length) {
        setHighlightIndex((prev) => (prev + 1) % matches.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (matches.length) {
        setHighlightIndex((prev) => (prev - 1 + matches.length) % matches.length);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (matches.length) {
        const target = matches[highlightIndex] ?? matches[0];
        handlePickRole(target.id);
      }
    } else if (e.key === 'Escape') {
      setMenuOpen(false);
      inputRef.current?.blur();
    }
  };

  const queryLabel = getCurrentQueryLabel(role, experience);

  return (
    <section className="ra-hero" aria-label="직무 및 연차 필터 요약">
      <div className="ra-hero__top">
        <div className="ra-hero__copy">
          <div className="ra-meta-line">
            <span>{META.datasetLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{META.periodLabel}</span>
          </div>
          <h1 className="ra-title">
            {roleInfo.shortLabel}
            {experience !== 'all' ? ` · ${expInfo.shortLabel}` : ''} 채용 공고 요구 역량
          </h1>
          <p className="ra-lead">{roleInfo.description}</p>
        </div>

        <div className="ra-hero__utils">
          <button type="button" className="util-btn" onClick={onCopyLink}>
            <Icon name="link" size={14} />
            <span>필터 링크 복사</span>
          </button>
        </div>
      </div>

      <div className="ra-filter-bar">
        <div className="ra-filter-left">
          {/* 사용자 기반 추천 직군 4개 + 전체 탭 (getRecommendedRoleTabs 기반 동적 주입) */}
          <div className="role-tabs" role="tablist" aria-label="추천 IT 직무 필터">
            {visibleRoleTabs.map((r) => {
              const active = r.id === role;
              const countForExp = getRolePostingsForExperience(r, experience);
              return (
                <button
                  key={r.id}
                  type="button"
                  className={`role-tab${active ? ' is-active' : ''}`}
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    if (r.id !== role) {
                      setRoleSearchQuery('');
                      onSelectRole(r.id, false);
                    }
                  }}
                >
                  <span>{r.label}</span>
                  <span className="role-tab__count">{countForExp}</span>
                </button>
              );
            })}
          </div>

          {/* 직군 직접 검색 콤보박스 */}
          <div className="role-search-wrap" ref={searchWrapRef}>
            <span className="role-search-icon">
              <Icon name="search" size={15} />
            </span>
            <input
              ref={inputRef}
              id="ra-role-search"
              className="role-search-input"
              type="search"
              autoComplete="off"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={menuOpen}
              aria-controls="ra-role-search-menu"
              placeholder="직군 검색 (예: 백엔드, 프론트, AI, SRE)"
              value={roleSearchQuery}
              aria-label="IT 직군 검색"
              onFocus={() => setMenuOpen(true)}
              onChange={(e) => {
                setRoleSearchQuery(e.target.value);
                setMenuOpen(true);
              }}
              onKeyDown={handleKeyDown}
            />
            {roleSearchQuery.trim() && (
              <button
                type="button"
                className="role-search-clear"
                aria-label="직군 검색어 지우기"
                onClick={() => {
                  setRoleSearchQuery('');
                  setHighlightIndex(0);
                  inputRef.current?.focus();
                  setMenuOpen(true);
                }}
              >
                <Icon name="x" size={14} />
              </button>
            )}

            <div
              id="ra-role-search-menu"
              className={`role-search-menu${menuOpen ? ' is-open' : ''}`}
              role="listbox"
              aria-label="직군 검색 결과"
            >
              {matches.length > 0 ? (
                matches.map((r, idx) => {
                  const isHi = idx === highlightIndex;
                  const countForExp = getRolePostingsForExperience(r, experience);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      className={`role-search-option${isHi ? ' is-highlighted' : ''}`}
                      role="option"
                      aria-selected={r.id === role}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handlePickRole(r.id);
                      }}
                    >
                      <span className="role-search-option__main">
                        <span className="role-search-option__title">
                          {r.label} · {r.shortLabel}
                        </span>
                        <span className="role-search-option__sub">
                          대표 기술: {r.leadSkill}
                        </span>
                      </span>
                      <span className="role-search-option__count">{countForExp}건</span>
                    </button>
                  );
                })
              ) : (
                <div className="role-search-empty">
                  <span>&quot;{roleSearchQuery.trim()}&quot;에 해당하는 직군 리포트가 아직 없습니다.</span>
                  <button
                    type="button"
                    className="role-search-fallback-btn"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      const q = roleSearchQuery.trim();
                      setMenuOpen(false);
                      onSearchInKeywords(q);
                    }}
                  >
                    하단 키워드 표에서 &quot;{roleSearchQuery.trim()}&quot; 검색하기
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="ra-filter-right">
          <div className="exp-tabs" role="tablist" aria-label="연차 필터">
            {EXPERIENCE_LEVELS.map((e) => {
              const active = e.id === experience;
              return (
                <button
                  key={e.id}
                  type="button"
                  className={`exp-tab${active ? ' is-active' : ''}`}
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectExperience(e.id)}
                >
                  {e.id === 'all' ? '전체 연차' : e.label}
                </button>
              );
            })}
          </div>
          <div className="ra-query-hint">
            <span>현재 필터</span>
            <span className="ra-query-code">{queryLabel}</span>
          </div>
        </div>
      </div>
    </section>
  );
};

export { getRole };
