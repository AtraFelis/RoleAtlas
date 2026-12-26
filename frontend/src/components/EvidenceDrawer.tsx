import React, { useId, useRef } from 'react';
import type { EvidenceResponse, RequirementTypeFilter } from '../api/types';
import {
  ATS_LABELS,
  POSTING_STATUS_LABELS,
  REQUIREMENT_FILTER_LABELS,
  REQUIREMENT_TYPE_LABELS,
  formatSafeHttpUrl,
} from '../utils/format';
import { useNativeDialog } from '../utils/useNativeDialog';
import { Icon } from './Icons';

interface EvidenceDrawerProps {
  isOpen: boolean;
  requirementType: RequirementTypeFilter;
  selectedItemName: string | null;
  contextSubtitle?: string | null;
  data: EvidenceResponse | undefined;
  isLoading: boolean;
  isFetching: boolean;
  error: Error | null;
  page: number;
  onPageChange: (nextPage: number) => void;
  onRetry: () => void;
  onClose: () => void;
}

const DIALOG_CLOSED_BY_ATTR = {
  closedby: 'any',
} as React.DialogHTMLAttributes<HTMLDialogElement>;

export const EvidenceDrawer: React.FC<EvidenceDrawerProps> = ({
  isOpen,
  requirementType,
  selectedItemName,
  contextSubtitle = null,
  data,
  isLoading,
  isFetching,
  error,
  page,
  onPageChange,
  onRetry,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  useNativeDialog(dialogRef, isOpen, onClose);

  const filterLabel = REQUIREMENT_FILTER_LABELS[requirementType];
  const headingText = data?.canonicalName ?? selectedItemName ?? '통계 근거';
  const totalCount = data?.totalCount ?? 0;
  const pageSize = data?.size ?? 20;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const hasPrev = page > 0;
  const hasNext = page + 1 < totalPages;

  return (
    <dialog
      ref={dialogRef}
      className="drawer-dialog"
      aria-labelledby={titleId}
      {...DIALOG_CLOSED_BY_ATTR}
    >
      <header className="drawer-header">
        <div className="drawer-header__copy">
          <span className="drawer-header__kicker mono">
            통계 근거 조회 · {filterLabel}
            {contextSubtitle ? ` · ${contextSubtitle}` : ''}
          </span>
          <h2 id={titleId} className="drawer-title">
            {headingText}
          </h2>
          {data && (
            <span className="drawer-header__kicker tabular">
              근거 공고 {data.totalCount}건 (중복 통합 기준 1:1 일치)
            </span>
          )}
        </div>

        <button
          type="button"
          className="drawer-close-btn"
          onClick={onClose}
          aria-label="근거 패널 닫기"
        >
          <span>닫기</span>
          <Icon name="x" size={14} />
        </button>
      </header>

      <div className="drawer-body">
        {isLoading ? (
          <div className="state-panel is-inline">
            <p className="state-panel__title">근거 공고를 불러오는 중입니다</p>
            <p className="state-panel__desc">잠시만 기다려 주세요.</p>
          </div>
        ) : error ? (
          <div className="state-panel is-error" role="alert">
            <Icon name="alert" size={20} />
            <p className="state-panel__title">근거 공고를 불러오지 못했습니다</p>
            <p className="state-panel__desc">{error.message}</p>
            <button type="button" className="action-btn" onClick={onRetry}>
              <Icon name="refresh" size={14} />
              <span>다시 시도</span>
            </button>
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="state-panel is-inline">
            <p className="state-panel__title">표시할 근거 공고가 없습니다</p>
            <p className="state-panel__desc">
              선택한 직무 및 구분({filterLabel}) 조건에 일치하는 공고가 없습니다.
            </p>
          </div>
        ) : (
          <ol className="evidence-list" aria-busy={isFetching}>
            {data.items.map((posting) => {
              const statusClass =
                posting.status === 'OPEN'
                  ? 'is-status-open'
                  : posting.status === 'CLOSED'
                    ? 'is-status-closed'
                    : 'is-status-unavailable';

              return (
                <li key={posting.postingId} className="evidence-card">
                  <div className="evidence-card__top">
                    <div>
                      <span className="evidence-card__company">
                        {posting.companyName}
                      </span>
                      <h3 className="evidence-card__title">
                        {posting.originalTitle}
                      </h3>
                    </div>
                    <span className={`semantic-badge ${statusClass}`}>
                      {POSTING_STATUS_LABELS[posting.status]}
                    </span>
                  </div>

                  <div className="badge-row">
                    {posting.requirementTypes.map((reqType) => {
                      const reqClass =
                        reqType === 'REQUIRED'
                          ? 'is-req-required'
                          : reqType === 'PREFERRED'
                            ? 'is-req-preferred'
                            : 'is-req-unspecified';
                      return (
                        <span
                          key={`${posting.postingId}-${reqType}`}
                          className={`semantic-badge ${reqClass}`}
                        >
                          {REQUIREMENT_TYPE_LABELS[reqType]}
                        </span>
                      );
                    })}
                  </div>

                  {posting.originalSpellings.length > 0 && (
                    <div className="evidence-meta-line">
                      <span>원문 표기:</span>
                      {posting.originalSpellings.map((spelling) => (
                        <span key={spelling} className="spelling-chip">
                          {spelling}
                        </span>
                      ))}
                    </div>
                  )}

                  {posting.evidenceSnippets.length > 0 ? (
                    <blockquote className="evidence-snippets">
                      {posting.evidenceSnippets.map((snippet, idx) => (
                        <p key={idx} className="evidence-snippet-text">
                          {snippet}
                        </p>
                      ))}
                    </blockquote>
                  ) : (
                    <p className="evidence-policy-note">
                      미확인 출처 정책에 따라 원문 문장은 저장하지 않고 구조화
                      근거와 원문 링크만 제공합니다.
                    </p>
                  )}

                  {posting.status === 'UNAVAILABLE' && (
                    <p className="unavailable-note">
                      원문이 삭제되었거나 접근할 수 없어 원문 확인 불가 상태로
                      표시됩니다. 저장된 구조화 근거는 유지됩니다.
                    </p>
                  )}

                  {posting.sourceLinks.length > 0 && (
                    <div className="evidence-links">
                      {posting.sourceLinks.map((source, idx) => {
                        const safeHref = formatSafeHttpUrl(source.url);
                        const label = `${ATS_LABELS[source.atsType]} 원문${
                          source.active ? '' : ' (비활성)'
                        }`;
                        if (!safeHref) {
                          return (
                            <span
                              key={`${posting.postingId}-src-${idx}`}
                              className="semantic-badge is-status-unavailable"
                            >
                              {label}
                            </span>
                          );
                        }
                        return (
                          <a
                            key={`${posting.postingId}-src-${idx}`}
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="source-link"
                          >
                            <Icon name="link" size={12} />
                            <span>{label}</span>
                          </a>
                        );
                      })}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <footer className="drawer-footer">
        <span className="pagination-status mono">
          {data && data.totalCount > 0
            ? `${page + 1} / ${totalPages} 페이지 · 총 ${data.totalCount}건`
            : '총 0건'}
        </span>
        <div className="pagination-controls">
          <button
            type="button"
            className="action-btn is-secondary"
            disabled={!hasPrev || isFetching}
            onClick={() => onPageChange(Math.max(0, page - 1))}
          >
            <Icon name="chevronLeft" size={14} />
            <span>이전</span>
          </button>
          <button
            type="button"
            className="action-btn is-secondary"
            disabled={!hasNext || isFetching}
            onClick={() => onPageChange(page + 1)}
          >
            <span>다음</span>
            <Icon name="chevronRight" size={14} />
          </button>
        </div>
      </footer>
    </dialog>
  );
};
