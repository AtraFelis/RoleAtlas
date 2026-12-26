import React from 'react';
import type { DemandItemDto, RequirementTypeFilter } from '../api/types';
import {
  REQUIREMENT_FILTER_LABELS,
  formatPercentage,
} from '../utils/format';

interface DemandSectionProps {
  id: string;
  indexLabel: string;
  title: string;
  subtitle: string;
  totalPostings: number;
  requirementType: RequirementTypeFilter;
  items: DemandItemDto[];
  maxVisibleItems?: number;
  selectedSkillId: number | null;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
  onSelectItem: (item: DemandItemDto) => void;
}

export const DemandSection: React.FC<DemandSectionProps> = ({
  id,
  indexLabel,
  title,
  subtitle,
  totalPostings,
  requirementType,
  items,
  maxVisibleItems = 10,
  selectedSkillId,
  hasActiveFilters = false,
  onResetFilters,
  onSelectItem,
}) => {
  const filterLabel = REQUIREMENT_FILTER_LABELS[requirementType];
  const visibleItems = items.slice(0, maxVisibleItems);
  const maxCount = visibleItems.reduce(
    (max, item) => Math.max(max, item.postingCount),
    0,
  );

  return (
    <section
      id={id}
      className="surface-paper"
      aria-labelledby={`${id}-heading`}
    >
      <div className="section-header">
        <div className="section-header__copy">
          <p className="section-index mono">{indexLabel}</p>
          <h2 id={`${id}-heading`} className="section-title">
            {title}
          </h2>
          <p className="section-subtitle">{subtitle}</p>
        </div>
        <span className="section-badge mono">
          {filterLabel} · {items.length > maxVisibleItems
            ? `Top ${maxVisibleItems} / ${items.length}개`
            : `${items.length}개 항목`}
        </span>
      </div>

      {totalPostings === 0 ? (
        <div className="state-panel is-inline">
          <p className="state-panel__title">아직 집계된 공고가 없습니다</p>
          <p className="state-panel__desc">
            이 조건은 분석 대상 공고가 0건이므로 비율을 표시하지 않습니다. 다른
            IT 직무나 필터 조건을 선택해 확인해 보세요.
          </p>
          {hasActiveFilters && onResetFilters && (
            <button
              type="button"
              className="action-btn is-secondary"
              onClick={onResetFilters}
            >
              필터 초기화
            </button>
          )}
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="state-panel is-inline">
          <p className="state-panel__title">
            {filterLabel} 조건에 해당하는 요구 공고 0건
          </p>
          <p className="state-panel__desc">
            전체 분석 공고({totalPostings}건) 중 선택한 구분({filterLabel})으로
            추출된 항목이 없습니다. &lsquo;전체&rsquo; 보기로 전환해 확인해
            보세요.
          </p>
        </div>
      ) : (
        <ol className="demand-list">
          {visibleItems.map((item, index) => {
            const pctText = formatPercentage(item.percentage);
            const barWidth =
              maxCount > 0 ? Math.max(4, (item.postingCount / maxCount) * 100) : 0;
            const isSelected = selectedSkillId === item.skillId;
            const toneClass =
              index === 0 ? ' is-peak' : index >= 3 ? ' is-secondary' : '';

            return (
              <li key={item.skillId}>
                <button
                  type="button"
                  className={`demand-row-btn${toneClass}${
                    isSelected ? ' is-selected' : ''
                  }`}
                  onClick={() => onSelectItem(item)}
                  aria-label={`${item.canonicalName} ${item.postingCount}건${
                    pctText ? ` ${pctText}` : ''
                  } 상세 보기`}
                >
                  <span className="demand-rank">{index + 1}</span>
                  <span className="demand-main">
                    <span className="demand-name-row">
                      <span className="demand-name">{item.canonicalName}</span>
                      {requirementType === 'ALL' && (
                        <span className="demand-split mono">
                          필수 {item.requiredCount} · 우대 {item.preferredCount}
                        </span>
                      )}
                    </span>
                    <span className="demand-track" aria-hidden="true">
                      <span
                        className="demand-bar"
                        style={{ width: `${barWidth}%` }}
                      />
                    </span>
                  </span>
                  <span className="demand-metrics">
                    {pctText !== null && (
                      <span className="demand-pct">{pctText}</span>
                    )}
                    <span className="demand-count">{item.postingCount}건</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
};
