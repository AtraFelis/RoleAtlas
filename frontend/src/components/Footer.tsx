import React from 'react';
import { formatKstDateTime } from '../utils/format';

interface FooterProps {
  sourceScopeLabel: string;
  windowMonths: number;
  lastCollectedAt: string | null;
}

export const Footer: React.FC<FooterProps> = ({
  sourceScopeLabel,
  windowMonths,
  lastCollectedAt,
}) => {
  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <div className="site-footer__meta">
          <span>
            <strong>RoleAtlas</strong> · 로그인 없는 공개 IT 직무 수요 대시보드
          </span>
          <span>표본 범위: {sourceScopeLabel}</span>
          <span>집계 기간: 최근 {windowMonths}개월</span>
        </div>
        <span className="mono">
          마지막 수집 완료: {formatKstDateTime(lastCollectedAt)}
        </span>
      </div>
    </footer>
  );
};
