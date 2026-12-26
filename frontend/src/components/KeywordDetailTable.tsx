import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  DemandItemDto,
  RequirementTypeFilter,
  SkillCatalogItemDto,
  SkillItemType,
} from '../api/types';
import { formatPercentage } from '../utils/format';

export type KeywordCategoryFilter = 'ALL' | SkillItemType;
export type KeywordTendencyFilter = 'ALL' | 'REQUIRED_HEAVY' | 'PREFERRED_HEAVY';
export type KeywordSortField =
  | 'totalPct'
  | 'requiredPct'
  | 'preferredPct'
  | 'postingCount'
  | 'canonicalName';

interface UnifiedKeywordRow {
  skillId: number;
  canonicalName: string;
  itemType: SkillItemType;
  postingCount: number;
  percentage: number | null;
  requiredCount: number;
  requiredPct: number | null;
  preferredCount: number;
  preferredPct: number | null;
  aliases: string[];
}

interface KeywordDetailTableProps {
  totalPostings: number;
  requirementType: RequirementTypeFilter;
  techStacks: DemandItemDto[];
  competencies: DemandItemDto[];
  catalogSkills: SkillCatalogItemDto[];
  expandedSkillId: number | null;
  searchQuery: string;
  onSearchQueryChange: (next: string) => void;
  onToggleExpand: (skillId: number) => void;
  onOpenEvidence: (item: DemandItemDto) => void;
  renderExpandedExtra?: (row: UnifiedKeywordRow) => React.ReactNode;
}

function defaultSortFieldFor(
  requirementType: RequirementTypeFilter,
): KeywordSortField {
  if (requirementType === 'REQUIRED') return 'requiredPct';
  if (requirementType === 'PREFERRED') return 'preferredPct';
  return 'totalPct';
}

export const KeywordDetailTable: React.FC<KeywordDetailTableProps> = ({
  totalPostings,
  requirementType,
  techStacks,
  competencies,
  catalogSkills,
  expandedSkillId,
  searchQuery,
  onSearchQueryChange,
  onToggleExpand,
  onOpenEvidence,
  renderExpandedExtra,
}) => {
  const [categoryFilter, setCategoryFilter] =
    useState<KeywordCategoryFilter>('ALL');
  const [tendencyFilter, setTendencyFilter] =
    useState<KeywordTendencyFilter>('ALL');
  const [sortField, setSortField] = useState<KeywordSortField>(() =>
    defaultSortFieldFor(requirementType),
  );
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const rowRefs = useRef<Map<number, HTMLTableRowElement>>(new Map());

  useEffect(() => {
    setSortField(defaultSortFieldFor(requirementType));
    setSortDir('desc');
  }, [requirementType]);

  useEffect(() => {
    if (expandedSkillId === null) return;
    const rowEl = rowRefs.current.get(expandedSkillId);
    if (rowEl && typeof rowEl.scrollIntoView === 'function') {
      rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [expandedSkillId]);

  const aliasMap = useMemo(() => {
    const map = new Map<number, string[]>();
    for (const skill of catalogSkills) {
      map.set(skill.skillId, skill.aliases);
    }
    return map;
  }, [catalogSkills]);

  const unifiedRows = useMemo<UnifiedKeywordRow[]>(() => {
    const toRow = (
      item: DemandItemDto,
      itemType: SkillItemType,
    ): UnifiedKeywordRow => {
      const calcPct = (count: number) =>
        totalPostings > 0
          ? Math.round((count * 10000) / totalPostings) / 100
          : null;
      return {
        skillId: item.skillId,
        canonicalName: item.canonicalName,
        itemType,
        postingCount: item.postingCount,
        percentage: item.percentage,
        requiredCount: item.requiredCount,
        requiredPct: calcPct(item.requiredCount),
        preferredCount: item.preferredCount,
        preferredPct: calcPct(item.preferredCount),
        aliases: aliasMap.get(item.skillId) ?? [],
      };
    };

    return [
      ...techStacks.map((item) => toRow(item, 'TECH_STACK')),
      ...competencies.map((item) => toRow(item, 'COMPETENCY')),
    ];
  }, [aliasMap, competencies, techStacks, totalPostings]);

  const filteredAndSortedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = unifiedRows.filter((row) => {
      if (categoryFilter !== 'ALL' && row.itemType !== categoryFilter) {
        return false;
      }
      if (
        tendencyFilter === 'REQUIRED_HEAVY' &&
        !(row.requiredCount > row.preferredCount)
      ) {
        return false;
      }
      if (
        tendencyFilter === 'PREFERRED_HEAVY' &&
        !(row.preferredCount > row.requiredCount)
      ) {
        return false;
      }
      if (!q) return true;
      const haystack = [row.canonicalName, ...row.aliases]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortField === 'canonicalName') {
        const cmp = a.canonicalName.localeCompare(b.canonicalName, 'ko');
        if (cmp !== 0) return cmp * dir;
      } else {
        const valA =
          sortField === 'totalPct'
            ? (a.percentage ?? -1)
            : sortField === 'requiredPct'
              ? (a.requiredPct ?? -1)
              : sortField === 'preferredPct'
                ? (a.preferredPct ?? -1)
                : a.postingCount;
        const valB =
          sortField === 'totalPct'
            ? (b.percentage ?? -1)
            : sortField === 'requiredPct'
              ? (b.requiredPct ?? -1)
              : sortField === 'preferredPct'
                ? (b.preferredPct ?? -1)
                : b.postingCount;
        if (valA !== valB) return (valA - valB) * dir;
      }
      if (b.postingCount !== a.postingCount) {
        return b.postingCount - a.postingCount;
      }
      if (b.requiredCount !== a.requiredCount) {
        return b.requiredCount - a.requiredCount;
      }
      return a.canonicalName.localeCompare(b.canonicalName, 'ko');
    });
  }, [categoryFilter, searchQuery, sortDir, sortField, tendencyFilter, unifiedRows]);

  const handleSortClick = (field: KeywordSortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir(field === 'canonicalName' ? 'asc' : 'desc');
    }
  };

  const sortIndicator = (field: KeywordSortField) => {
    if (sortField !== field) return '';
    return sortDir === 'desc' ? ' ↓' : ' ↑';
  };

  return (
    <section
      id="keyword-detail-table"
      className="surface-paper keyword-table-section"
      aria-labelledby="keyword-table-heading"
    >
      <div className="section-header">
        <div className="section-header__copy">
          <p className="section-index mono">03 · KEYWORD DIRECTORY</p>
          <h2 id="keyword-table-heading" className="section-title">
            키워드 상세 표
          </h2>
          <p className="section-subtitle">
            기술 스택과 직무 역량을 대표명·별칭으로 검색하고 필수·우대 성향과
            컬럼별로 정렬해 근거 공고까지 확인합니다.
          </p>
        </div>
        <span className="section-badge mono">
          {filteredAndSortedRows.length} / {unifiedRows.length}개 표시
        </span>
      </div>

      {totalPostings === 0 ? (
        <div className="state-panel is-inline">
          <p className="state-panel__title">표시할 키워드가 없습니다</p>
          <p className="state-panel__desc">
            현재 조건의 분석 공고가 0건입니다.
          </p>
        </div>
      ) : (
        <>
          <div className="table-toolbar">
            <label className="table-search">
              <span className="visually-hidden">키워드 또는 별칭 검색</span>
              <input
                type="search"
                className="table-search__input"
                placeholder="키워드·별칭 검색 (예: Java, k8s, 트래픽)"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
              />
            </label>

            <div className="table-toolbar__filters">
              <div
                className="req-segment is-compact"
                role="group"
                aria-label="카테고리 필터"
              >
                {(
                  [
                    ['ALL', '전체'],
                    ['TECH_STACK', '기술 스택'],
                    ['COMPETENCY', '직무 역량'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    className={`req-segment__btn${
                      categoryFilter === val ? ' is-active' : ''
                    }`}
                    aria-pressed={categoryFilter === val}
                    onClick={() => setCategoryFilter(val)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div
                className="req-segment is-compact"
                role="group"
                aria-label="요구 성향 필터"
              >
                {(
                  [
                    ['ALL', '전체 성향'],
                    ['REQUIRED_HEAVY', '필수 중심'],
                    ['PREFERRED_HEAVY', '우대 중심'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    className={`req-segment__btn${
                      tendencyFilter === val ? ' is-active' : ''
                    }`}
                    aria-pressed={tendencyFilter === val}
                    onClick={() => setTendencyFilter(val)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredAndSortedRows.length === 0 ? (
            <div className="state-panel is-inline">
              <p className="state-panel__title">일치하는 키워드가 없습니다</p>
              <p className="state-panel__desc">
                검색어나 카테고리·성향 필터 조건을 완화해 다시 확인해 보세요.
              </p>
            </div>
          ) : (
            <div className="keyword-table-wrap">
              <table className="keyword-table">
                <thead>
                  <tr>
                    <th scope="col">
                      <button
                        type="button"
                        className="table-sort-btn"
                        onClick={() => handleSortClick('canonicalName')}
                      >
                        키워드{sortIndicator('canonicalName')}
                      </button>
                    </th>
                    <th scope="col" className="is-num">
                      <button
                        type="button"
                        className="table-sort-btn"
                        onClick={() => handleSortClick('totalPct')}
                      >
                        전체 출현율{sortIndicator('totalPct')}
                      </button>
                    </th>
                    <th scope="col" className="is-num">
                      <button
                        type="button"
                        className="table-sort-btn"
                        onClick={() => handleSortClick('requiredPct')}
                      >
                        필수 비율{sortIndicator('requiredPct')}
                      </button>
                    </th>
                    <th scope="col" className="is-num">
                      <button
                        type="button"
                        className="table-sort-btn"
                        onClick={() => handleSortClick('preferredPct')}
                      >
                        우대 비율{sortIndicator('preferredPct')}
                      </button>
                    </th>
                    <th scope="col" className="is-num">
                      <button
                        type="button"
                        className="table-sort-btn"
                        onClick={() => handleSortClick('postingCount')}
                      >
                        언급 공고 수{sortIndicator('postingCount')}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAndSortedRows.map((row) => {
                    const isExpanded = expandedSkillId === row.skillId;
                    const totalPctText = formatPercentage(row.percentage) ?? '—';
                    const reqPctText = formatPercentage(row.requiredPct) ?? '—';
                    const prefPctText = formatPercentage(row.preferredPct) ?? '—';
                    return (
                      <React.Fragment key={row.skillId}>
                        <tr
                          ref={(el) => {
                            if (el) rowRefs.current.set(row.skillId, el);
                            else rowRefs.current.delete(row.skillId);
                          }}
                          className={`keyword-table__row${
                            isExpanded ? ' is-expanded' : ''
                          }`}
                        >
                          <td>
                            <button
                              type="button"
                              className="keyword-row-toggle"
                              aria-expanded={isExpanded}
                              onClick={() => onToggleExpand(row.skillId)}
                            >
                              <span className="keyword-row-toggle__chevron" aria-hidden="true">
                                {isExpanded ? '▾' : '▸'}
                              </span>
                              <span className="keyword-row-toggle__name">
                                {row.canonicalName}
                              </span>
                              <span className="category-pill">
                                {row.itemType === 'TECH_STACK'
                                  ? '기술 스택'
                                  : '직무 역량'}
                              </span>
                            </button>
                          </td>
                          <td className="is-num tabular">{totalPctText}</td>
                          <td className="is-num tabular">{reqPctText}</td>
                          <td className="is-num tabular">{prefPctText}</td>
                          <td className="is-num tabular">{row.postingCount}건</td>
                        </tr>
                        {isExpanded && (
                          <tr className="keyword-table__detail-row">
                            <td colSpan={5}>
                              <div className="keyword-detail-panel">
                                <div className="keyword-detail-panel__metrics tabular">
                                  <span>
                                    언급 공고 <strong>{row.postingCount}건</strong>
                                  </span>
                                  <span>
                                    필수 <strong>{row.requiredCount}건</strong> ({reqPctText})
                                  </span>
                                  <span>
                                    우대 <strong>{row.preferredCount}건</strong> ({prefPctText})
                                  </span>
                                </div>
                                {renderExpandedExtra && renderExpandedExtra(row)}
                                <div className="keyword-detail-panel__actions">
                                  <button
                                    type="button"
                                    className="action-btn is-compact"
                                    onClick={() =>
                                      onOpenEvidence({
                                        skillId: row.skillId,
                                        canonicalName: row.canonicalName,
                                        postingCount: row.postingCount,
                                        percentage: row.percentage,
                                        requiredCount: row.requiredCount,
                                        preferredCount: row.preferredCount,
                                      })
                                    }
                                  >
                                    근거 공고 {row.postingCount}건 보기
                                  </button>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
};
