import React from 'react';
import type {
  ExperienceLevel,
  RecommendationResult,
  RoleInfo,
} from '../types/roleAtlas';

interface KpiStripProps {
  roleInfo: RoleInfo;
  expInfo: ExperienceLevel;
  activePostings: number;
  topSkillName: string;
  topSkillPct: number;
  recommendation: RecommendationResult;
}

export const KpiStrip: React.FC<KpiStripProps> = ({
  roleInfo,
  expInfo,
  activePostings,
  topSkillName,
  topSkillPct,
  recommendation,
}) => {
  const seniorRatio = Math.round(
    (roleInfo.seniorPostings / Math.max(1, roleInfo.postings)) * 100
  );
  const juniorRatio = 100 - seniorRatio;

  return (
    <section className="kpi-strip" aria-label="선택 조건 핵심 요약 지표">
      <div className="kpi-card">
        <span className="kpi-card__label">
          {expInfo.shortLabel === '전체'
            ? '분석 채용 공고'
            : `${expInfo.shortLabel} 채용 공고`}
        </span>
        <span className="kpi-card__value">
          {activePostings}
          <span style={{ fontSize: 16, fontWeight: 500, marginLeft: 2 }}>건</span>
        </span>
        <span className="kpi-card__sub tabular">
          신입 {roleInfo.juniorPostings}건 · 경력 {roleInfo.seniorPostings}건
        </span>
      </div>

      <div className="kpi-card">
        <span className="kpi-card__label">
          {expInfo.shortLabel === '전체'
            ? '최다 요구 기술 1위'
            : `${expInfo.shortLabel} 최다 요구 1위`}
        </span>
        <span className="kpi-card__value" style={{ fontSize: 22, lineHeight: 1.3 }}>
          {topSkillName}
        </span>
        <span className="kpi-card__sub tabular">
          {expInfo.label} 공고의 {topSkillPct}%에서 언급
        </span>
      </div>

      <div className="kpi-card">
        <span className="kpi-card__label">내 핵심 역량 충족률</span>
        <span className="kpi-card__value">
          {recommendation.readinessPct}
          <span style={{ fontSize: 16, fontWeight: 500, marginLeft: 2 }}>%</span>
        </span>
        <span className="kpi-card__sub tabular">
          {recommendation.ownedCount} / {recommendation.totalCount}개 핵심 기술 보유 체크
        </span>
      </div>

      <div className="kpi-card">
        <span className="kpi-card__label">경력 채용 비중</span>
        <span className="kpi-card__value">
          {seniorRatio}
          <span style={{ fontSize: 16, fontWeight: 500, marginLeft: 2 }}>%</span>
        </span>
        <span className="kpi-card__sub tabular">
          경력 {seniorRatio}% · 신입 {juniorRatio}%
        </span>
      </div>
    </section>
  );
};
