import React, { useState } from 'react';
import type {
  RequirementTypeFilter,
  RoleSummaryItemDto,
  SeniorityFilter,
} from '../api/types';
import {
  REQUIREMENT_FILTER_OPTIONS,
  SENIORITY_FILTER_LABELS,
  SENIORITY_FILTER_OPTIONS,
  formatKstDateTime,
} from '../utils/format';
import { RoleSearchCombobox } from './RoleSearchCombobox';

interface RoleHeroBarProps {
  roles: RoleSummaryItemDto[];
  recentRoleCodes: string[];
  selectedRoleCode: string;
  selectedRoleName: string;
  totalPostings: number;
  excludedUnspecifiedCount: number;
  originalTitles: string[];
  sourceScopeLabel: string;
  windowMonths: number;
  lastCollectedAt: string | null;
  requirementType: RequirementTypeFilter;
  seniority: SeniorityFilter;
  hasActiveFilters: boolean;
  copyStatusMessage: string | null;
  onSelectRole: (roleCode: string) => void;
  onSelectRequirementType: (next: RequirementTypeFilter) => void;
  onSelectSeniority: (next: SeniorityFilter) => void;
  onResetFilters: () => void;
  onCopyFilterLink: () => void;
}

const INITIAL_TITLE_LIMIT = 10;

export const RoleHeroBar: React.FC<RoleHeroBarProps> = ({
  roles,
  recentRoleCodes,
  selectedRoleCode,
  selectedRoleName,
  totalPostings,
  excludedUnspecifiedCount,
  originalTitles,
  sourceScopeLabel,
  windowMonths,
  lastCollectedAt,
  requirementType,
  seniority,
  hasActiveFilters,
  copyStatusMessage,
  onSelectRole,
  onSelectRequirementType,
  onSelectSeniority,
  onResetFilters,
  onCopyFilterLink,
}) => {
  const [showAllTitles, setShowAllTitles] = useState(false);

  const primaryRoles = roles.filter((role) => role.roleCode !== 'OTHER');
  const otherRole = roles.find((role) => role.roleCode === 'OTHER') ?? null;

  const roleMap = new Map(roles.map((r) => [r.roleCode, r]));
  const recentRoles = recentRoleCodes
    .map((code) => roleMap.get(code))
    .filter((r): r is RoleSummaryItemDto => Boolean(r));
  const showRecentRoles = recentRoles.length >= 2;

  const visibleTitles = showAllTitles
    ? originalTitles
    : originalTitles.slice(0, INITIAL_TITLE_LIMIT);
  const hiddenTitleCount = Math.max(
    0,
    originalTitles.length - INITIAL_TITLE_LIMIT,
  );

  return (
    <section className="hero-card" aria-labelledby="active-role-heading">
      <div className="hero-meta-row">
        <span className="meta-pill">표본 출처: {sourceScopeLabel}</span>
        <span className="meta-pill">집계 기간: 최근 {windowMonths}개월</span>
        <span className="meta-pill mono">
          마지막 수집 완료: {formatKstDateTime(lastCollectedAt)}
        </span>
      </div>

      <div className="hero-title-row">
        <div className="hero-title-group">
          <p className="hero-kicker mono">{selectedRoleCode}</p>
          <h1 id="active-role-heading" className="hero-heading" tabIndex={-1}>
            {selectedRoleName}
            <span className="hero-heading__count">{totalPostings}건</span>
          </h1>
          <p className="hero-desc">
            동일 직무{seniority !== 'ALL' ? ` · ${SENIORITY_FILTER_LABELS[seniority]}` : ''}의
            전체 분석 공고({totalPostings}건)를 분모로 요구 기술 스택과 직무
            역량 비율을 산출합니다. 차트 막대를 누르면 아래 상세 표로 이동해
            근거 공고를 확인할 수 있습니다.
          </p>
        </div>

        <div className="hero-controls">
          <div
            className="req-segment"
            role="group"
            aria-label="요구 구분 필터"
          >
            {REQUIREMENT_FILTER_OPTIONS.map((option) => {
              const isActive = option.value === requirementType;
              return (
                <button
                  key={option.value}
                  type="button"
                  className={`req-segment__btn${isActive ? ' is-active' : ''}`}
                  aria-pressed={isActive}
                  onClick={() => onSelectRequirementType(option.value)}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="filter-bar" aria-label="공고 필터 및 공유">
        <div
          className="filter-bar__group"
          role="group"
          aria-label="경력 구분 필터"
        >
          <span className="filter-bar__label">경력 구분</span>
          <div className="req-segment is-compact">
            {SENIORITY_FILTER_OPTIONS.map((option) => {
              const isActive = option.value === seniority;
              return (
                <button
                  key={option.value}
                  type="button"
                  className={`req-segment__btn${isActive ? ' is-active' : ''}`}
                  aria-pressed={isActive}
                  onClick={() => onSelectSeniority(option.value)}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="filter-bar__actions">
          {seniority !== 'ALL' && (
            <span className="meta-pill is-warning tabular">
              경력 미명시 {excludedUnspecifiedCount}건 제외
            </span>
          )}
          {hasActiveFilters && (
            <button
              type="button"
              className="filter-action-btn"
              onClick={onResetFilters}
            >
              필터 초기화
            </button>
          )}
          <button
            type="button"
            className="filter-action-btn"
            onClick={onCopyFilterLink}
          >
            필터 링크 복사
          </button>
          {copyStatusMessage && (
            <span className="copy-status-text" role="status">
              {copyStatusMessage}
            </span>
          )}
        </div>
      </div>

      {originalTitles.length > 0 && (
        <div className="original-titles-block">
          <span className="original-titles-block__label">
            포함된 원래 직무명 ({originalTitles.length}종)
          </span>
          <ul className="original-titles-list">
            {visibleTitles.map((title) => (
              <li key={title} className="original-title-chip">
                {title}
              </li>
            ))}
          </ul>
          {hiddenTitleCount > 0 && (
            <button
              type="button"
              className="original-titles-toggle"
              aria-expanded={showAllTitles}
              onClick={() => setShowAllTitles((prev) => !prev)}
            >
              {showAllTitles
                ? '원래 직무명 접기'
                : `나머지 ${hiddenTitleCount}종 더 보기`}
            </button>
          )}
        </div>
      )}

      <div className="role-explorer">
        <div className="role-explorer__top">
          <RoleSearchCombobox
            roles={roles}
            selectedRoleCode={selectedRoleCode}
            activeOriginalTitles={originalTitles}
            onSelectRole={onSelectRole}
          />
          {showRecentRoles && (
            <div className="recent-roles" aria-label="최근 본 직무">
              <span className="recent-roles__label">최근 본 직무</span>
              <ul className="recent-roles__list">
                {recentRoles.map((role) => (
                  <li key={`recent-${role.roleCode}`}>
                    <button
                      type="button"
                      className={`recent-role-chip${
                        role.roleCode === selectedRoleCode ? ' is-active' : ''
                      }`}
                      onClick={() => onSelectRole(role.roleCode)}
                    >
                      {role.roleName}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <nav className="role-nav" aria-label="IT 직무 선택">
          <span className="role-nav__label">IT 직무 선택 ({roles.length}종)</span>
          <div className="role-nav__groups">
            <ul className="role-nav__list">
              {primaryRoles.map((role) => {
                const isActive = role.roleCode === selectedRoleCode;
                return (
                  <li key={role.roleCode}>
                    <button
                      type="button"
                      className={`role-pill-btn${isActive ? ' is-active' : ''}`}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => onSelectRole(role.roleCode)}
                    >
                      <span>{role.roleName}</span>
                      <span className="role-pill-btn__count">
                        {role.totalPostings}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>

            {otherRole && (
              <>
                <span className="role-nav__divider" aria-hidden="true" />
                <ul className="role-nav__list" aria-label="기타 직무 분류">
                  <li>
                    <button
                      type="button"
                      className={`role-pill-btn is-other${
                        otherRole.roleCode === selectedRoleCode ? ' is-active' : ''
                      }`}
                      aria-current={
                        otherRole.roleCode === selectedRoleCode
                          ? 'page'
                          : undefined
                      }
                      onClick={() => onSelectRole(otherRole.roleCode)}
                    >
                      <span>{otherRole.roleName}</span>
                      <span className="role-pill-btn__count">
                        {otherRole.totalPostings}
                      </span>
                    </button>
                  </li>
                </ul>
              </>
            )}
          </div>
        </nav>
      </div>
    </section>
  );
};
