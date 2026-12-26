import React from 'react';
import type { DemandItemDto, SampleCompositionDto } from '../api/types';
import { formatPercentage } from '../utils/format';

interface SampleKpiStripProps {
  totalPostings: number;
  lowSampleWarning?: boolean;
  sourceScopeLabel: string;
  sampleComposition: SampleCompositionDto;
  topTech: DemandItemDto | null;
  topCompetency: DemandItemDto | null;
}

export const SampleKpiStrip: React.FC<SampleKpiStripProps> = ({
  totalPostings,
  lowSampleWarning = false,
  sourceScopeLabel,
  sampleComposition,
  topTech,
  topCompetency,
}) => {
  const entryJuniorShareText =
    totalPostings > 0
      ? (formatPercentage(sampleComposition.entryJuniorSharePct) ?? '—')
      : '—';

  const topTechPct =
    totalPostings > 0 && topTech ? formatPercentage(topTech.percentage) : null;
  const topCompPct =
    totalPostings > 0 && topCompetency
      ? formatPercentage(topCompetency.percentage)
      : null;

  return (
    <section className="kpi-strip" aria-label="표본 구성 요약 지표">
      <div className="kpi-card">
        <span className="kpi-card__label">전체 분석 공고 수</span>
        <span className="kpi-card__value tabular">{totalPostings}건</span>
        <p className="kpi-card__sub">{sourceScopeLabel}</p>
        {lowSampleWarning && totalPostings > 0 && (
          <span className="status-badge is-warning">
            소표본 주의 (현재 {totalPostings}건 · 권장 5건 이상)
          </span>
        )}
      </div>

      <div className="kpi-card">
        <span className="kpi-card__label">신입·주니어 비중</span>
        <span className="kpi-card__value tabular">{entryJuniorShareText}</span>
        <p className="kpi-card__sub tabular">
          신입·인턴 {sampleComposition.entryInternCount} · 주니어{' '}
          {sampleComposition.juniorCount} · 경력{' '}
          {sampleComposition.experiencedCount} · 미명시{' '}
          {sampleComposition.unspecifiedCount}
        </p>
      </div>

      <div className="kpi-card">
        <span className="kpi-card__label">기술 스택 1위</span>
        <span className="kpi-card__value">
          {topTech ? topTech.canonicalName : '집계 항목 없음'}
        </span>
        <p className="kpi-card__sub tabular">
          {topTech
            ? topTechPct
              ? `${topTech.postingCount}건 · ${topTechPct}`
              : `${topTech.postingCount}건`
            : '조건에 맞는 항목이 없습니다'}
        </p>
      </div>

      <div className="kpi-card">
        <span className="kpi-card__label">직무 역량 1위</span>
        <span className="kpi-card__value">
          {topCompetency ? topCompetency.canonicalName : '집계 항목 없음'}
        </span>
        <p className="kpi-card__sub tabular">
          {topCompetency
            ? topCompPct
              ? `${topCompetency.postingCount}건 · ${topCompPct}`
              : `${topCompetency.postingCount}건`
            : '조건에 맞는 항목이 없습니다'}
        </p>
      </div>
    </section>
  );
};
