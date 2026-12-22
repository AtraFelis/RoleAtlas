import React, { useRef } from 'react';
import type {
  ExperienceId,
  KeywordRow,
  KeywordSortKey,
  ReqFilter,
  SortDirection,
} from '../types/roleAtlas';
import { Icon } from './Icons';

interface KeywordTableSectionProps {
  experience: ExperienceId;
  rows: KeywordRow[];
  search: string;
  reqFilter: ReqFilter;
  sortBy: KeywordSortKey | null;
  sortDir: SortDirection | null;
  expandedKeywordId: string | null;
  onChangeSearch: (value: string) => void;
  onChangeReqFilter: (filter: ReqFilter) => void;
  onSortColumn: (col: KeywordSortKey) => void;
  onToggleExpand: (id: string) => void;
  onResetFilters: () => void;
  onExportCsv: () => void;
}

export const KeywordTableSection: React.FC<KeywordTableSectionProps> = ({
  experience,
  rows,
  search,
  reqFilter,
  sortBy,
  sortDir,
  expandedKeywordId,
  onChangeSearch,
  onChangeReqFilter,
  onSortColumn,
  onToggleExpand,
  onResetFilters,
  onExportCsv,
}) => {
  const searchInputRef = useRef<HTMLInputElement>(null);

  const renderSortHeader = (
    colKey: KeywordSortKey,
    label: string,
    isRight: boolean,
    extraClass = ''
  ) => {
    const isSorted = sortBy === colKey && sortDir !== null;
    const iconName = !isSorted
      ? 'sortNone'
      : sortDir === 'asc'
        ? 'sortAsc'
        : 'sortDesc';
    const ariaSort: 'none' | 'ascending' | 'descending' = !isSorted
      ? 'none'
      : sortDir === 'asc'
        ? 'ascending'
        : 'descending';
    const className = `${isRight ? 'is-right' : ''} ${extraClass}`.trim();

    return (
      <th className={className || undefined} aria-sort={ariaSort}>
        <button
          type="button"
          className={`sort-btn${isSorted ? ' is-sorted' : ''}`}
          onClick={() => onSortColumn(colKey)}
        >
          <span>{label}</span>
          <span className="sort-arrow">
            <Icon name={iconName} size={13} />
          </span>
        </button>
      </th>
    );
  };

  return (
    <section
      id="section-keywords"
      className="surface-paper"
      aria-labelledby="sec3-title"
    >
      <div className="section-head">
        <div className="section-head__copy">
          <span className="section-kicker">03. 채용 키워드 상세 탐색</span>
          <h2 id="sec3-title" className="section-title">
            최근 공고 기반 필수·우대 키워드 테이블
          </h2>
          <p className="section-desc">
            키워드 검색과 컬럼별 정렬을 지원합니다. 각 행을 클릭하면 실제 채용 공고의 필수·우대 문구 예시를 펼쳐 볼 수 있습니다.
          </p>
        </div>

        <button type="button" className="card-action-btn" onClick={onExportCsv}>
          <Icon name="download" size={14} />
          <span>CSV 다운로드</span>
        </button>
      </div>

      <div className="table-toolbar">
        <div className="table-toolbar__left">
          <div className="search-box">
            <span className="search-box__icon">
              <Icon name="search" size={15} />
            </span>
            <input
              ref={searchInputRef}
              id="ra-keyword-search"
              className="search-input"
              type="search"
              placeholder="기술명, 카테고리, 연관 키워드 검색 (예: Kafka, Next.js, 핀테크)"
              value={search}
              aria-label="필수 및 우대 키워드 검색"
              onChange={(e) => onChangeSearch(e.target.value)}
            />
            {search.trim() && (
              <button
                type="button"
                className="search-clear-btn"
                aria-label="검색어 지우기"
                onClick={() => {
                  onChangeSearch('');
                  searchInputRef.current?.focus();
                }}
              >
                <Icon name="x" size={14} />
              </button>
            )}
          </div>

          <div
            className="card-segmented"
            role="tablist"
            aria-label="필수 또는 우대 구분 필터"
          >
            <button
              type="button"
              className={`card-segmented__btn${reqFilter === 'all' ? ' is-active' : ''}`}
              onClick={() => onChangeReqFilter('all')}
            >
              전체 구분
            </button>
            <button
              type="button"
              className={`card-segmented__btn${reqFilter === '필수' ? ' is-active' : ''}`}
              onClick={() => onChangeReqFilter('필수')}
            >
              필수 중심
            </button>
            <button
              type="button"
              className={`card-segmented__btn${reqFilter === '우대' ? ' is-active' : ''}`}
              onClick={() => onChangeReqFilter('우대')}
            >
              우대 중심
            </button>
          </div>
        </div>

        <div className="table-toolbar__right">
          <span className="table-count tabular">
            검색 결과 {rows.length}개 키워드
          </span>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state__title">조건에 맞는 채용 키워드가 없습니다.</div>
          <div className="empty-state__desc">
            검색어를 변경하거나 직무·구분 필터를 초기화해 보세요.
          </div>
          <button
            type="button"
            className="card-action-btn"
            onClick={onResetFilters}
          >
            검색·필터 초기화
          </button>
        </div>
      ) : (
        <div className="table-scroll">
          <table className="kw-table">
            <thead>
              <tr>
                {renderSortHeader('keyword', '키워드 · 직무', false)}
                {renderSortHeader('requirementType', '구분', false)}
                {renderSortHeader('frequencyPct', '출현 빈도', true)}
                {renderSortHeader('requiredSharePct', '필수 비율', true)}
                {renderSortHeader(
                  'juniorPct',
                  '신입 요구',
                  true,
                  experience === 'junior' ? 'matrix-col-focus' : ''
                )}
                {renderSortHeader(
                  'seniorPct',
                  '경력 요구',
                  true,
                  experience === 'senior' ? 'matrix-col-focus' : ''
                )}
                {renderSortHeader('trendDelta', '30일 증감', true)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const isExp = expandedKeywordId === r.id;
                const trendClass =
                  r.trendDelta > 0.5
                    ? 'trend-val--up'
                    : r.trendDelta < -0.2
                      ? 'trend-val--down'
                      : 'trend-val--flat';
                const trendStr =
                  r.trendDelta > 0
                    ? `+${r.trendDelta.toFixed(1)}%p`
                    : `${r.trendDelta.toFixed(1)}%p`;
                const reqClass =
                  r.requirementType === '필수'
                    ? 'req-label--required'
                    : 'req-label--preferred';

                return (
                  <React.Fragment key={r.id}>
                    <tr
                      className={`kw-row${isExp ? ' is-expanded' : ''}`}
                      onClick={() => onToggleExpand(r.id)}
                    >
                      <td>
                        <div className="kw-name-wrap">
                          <span className="kw-name">
                            <span className="expand-caret">
                              <Icon name="chevronRight" size={14} />
                            </span>
                            <span>{r.keyword}</span>
                          </span>
                          <span className="kw-sub">
                            {r.roleLabel} · {r.category}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className={`req-label ${reqClass}`}>
                          {r.requirementType} 중심
                        </span>
                      </td>
                      <td className="is-right">
                        <div className="mini-bar-cell">
                          <div className="mini-bar-track">
                            <div
                              className="mini-bar-fill"
                              style={{ width: `${r.frequencyPct}%` }}
                            />
                          </div>
                          <span
                            className="mono"
                            style={{ fontWeight: 600, minWidth: 36 }}
                          >
                            {r.frequencyPct}%
                          </span>
                        </div>
                      </td>
                      <td className="is-right mono">{r.requiredSharePct}%</td>
                      <td
                        className={`is-right mono${
                          experience === 'junior' ? ' matrix-col-focus' : ''
                        }`}
                      >
                        {r.juniorPct}%
                      </td>
                      <td
                        className={`is-right mono${
                          experience === 'senior' ? ' matrix-col-focus' : ''
                        }`}
                      >
                        {r.seniorPct}%
                      </td>
                      <td className="is-right">
                        <span className={`trend-val ${trendClass}`}>
                          {trendStr}
                        </span>
                      </td>
                    </tr>

                    {isExp && (
                      <tr className="kw-detail-row">
                        <td colSpan={7}>
                          <div className="kw-detail-grid">
                            <div>
                              <div className="kw-detail-heading">
                                최근 공고 실제 요구 문구 예시
                              </div>
                              <ul className="kw-snippet-list">
                                {r.sampleSnippets.map((snippet, sIdx) => (
                                  <li key={sIdx}>{snippet}</li>
                                ))}
                              </ul>
                            </div>
                            <div className="kw-detail-meta">
                              <div>
                                <strong>언급 공고 수:</strong>{' '}
                                <span className="mono">{r.mentions}건</span> (
                                {r.roleLabel} 공고 대비 {r.frequencyPct}%)
                              </div>
                              <div>
                                <strong>함께 요구되는 기술:</strong>{' '}
                                {r.relatedSkills.join(' · ')}
                              </div>
                              <div>
                                <strong>주요 채용 기업군:</strong>{' '}
                                {r.sampleCompanyTypes}
                              </div>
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
    </section>
  );
};
