import React from 'react';
import { META } from '../data/mockData';

export const Footer: React.FC = () => {
  return (
    <footer className="ra-footer">
      <div className="ra-footer__inner">
        <span>RoleAtlas · IT 직무별 채용 공고 요구 역량 탐색기</span>
        <span>
          국내 IT 채용 공고 기반 가상 집계 데이터 ({META.totalPostings}건 ·{' '}
          {META.companyCount}개 기업군 모델링)
        </span>
      </div>
    </footer>
  );
};
