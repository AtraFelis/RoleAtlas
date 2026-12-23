import React, { useState } from 'react';
import type { RequirementTypeFilter, RoleSummaryItemDto } from '../api/types';
import {
  REQUIREMENT_FILTER_OPTIONS,
  formatKstDateTime,
} from '../utils/format';

interface RoleHeroBarProps {
  roles: RoleSummaryItemDto[];
  selectedRoleCode: string;
  selectedRoleName: string;
  totalPostings: number;
  originalTitles: string[];
  sourceScopeLabel: string;
  windowMonths: number;
  lastCollectedAt: string | null;
  requirementType: RequirementTypeFilter;
  onSelectRole: (roleCode: string) => void;
  onSelectRequirementType: (next: RequirementTypeFilter) => void;
}

const INITIAL_TITLE_LIMIT = 10;

export const RoleHeroBar: React.FC<RoleHeroBarProps> = ({
  roles,
  selectedRoleCode,
  selectedRoleName,
  totalPostings,
  originalTitles,
  sourceScopeLabel,
  windowMonths,
  lastCollectedAt,
  requirementType,
  onSelectRole,
  onSelectRequirementType,
}) => {
  const [showAllTitles, setShowAllTitles] = useState(false);

  const primaryRoles = roles.filter((role) => role.roleCode !== 'OTHER');
  const otherRole = roles.find((role) => role.roleCode === 'OTHER') ?? null;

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
            동일 직무의 전체 분석 공고({totalPostings}건)를 분모로 요구 기술
            스택과 직무 역량 비율을 산출합니다. 항목을 누르면 실제 공고 근거를
            확인할 수 있습니다.
          </p>
        </div>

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
    </section>
  );
};
