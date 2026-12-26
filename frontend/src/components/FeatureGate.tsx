import React from 'react';
import { Link, useLocation } from 'react-router';
import { useFeaturesQuery } from '../api/queries';
import type { FeatureKey } from '../api/types';
import {
  PHASE5_NAV_FEATURES,
  formatFeatureProgress,
  getFeatureStatus,
  isPreviewFeaturesEnabled,
} from '../utils/featureGate';

interface FeatureGateProps {
  featureKey: FeatureKey;
  title: string;
  description: string;
  children: React.ReactNode;
}

export const FeatureGate: React.FC<FeatureGateProps> = ({
  featureKey,
  title,
  description,
  children,
}) => {
  const location = useLocation();
  const featuresQuery = useFeaturesQuery();
  const previewMode = isPreviewFeaturesEnabled(location.search);
  const status = getFeatureStatus(featuresQuery.data, featureKey);
  const meta = PHASE5_NAV_FEATURES.find((item) => item.key === featureKey);
  const isEnabled = Boolean(status?.enabled);

  if (featuresQuery.isLoading && !previewMode) {
    return (
      <div className="state-panel">
        <h1 className="state-panel__title">{title} 준비 상태를 확인 중입니다</h1>
        <p className="state-panel__desc">잠시만 기다려 주세요.</p>
      </div>
    );
  }

  if (!isEnabled && !previewMode) {
    const progressText = meta
      ? formatFeatureProgress(status, meta)
      : '데이터 축적 중입니다.';
    return (
      <section className="state-panel" aria-labelledby="feature-gate-heading">
        <span className="status-badge is-warning">데이터 축적 중</span>
        <h1 id="feature-gate-heading" className="state-panel__title">
          {title} 기능은 데이터 축적 후 자동 공개됩니다
        </h1>
        <p className="state-panel__desc">{description}</p>
        <p className="state-panel__meta mono">{progressText}</p>
        <Link to="/" className="action-btn">
          대시보드로 돌아가기
        </Link>
      </section>
    );
  }

  return (
    <>
      {!isEnabled && previewMode && (
        <div className="preview-banner" role="status">
          <span className="status-badge is-preview">미리보기</span>
          <span>
            전역 공개 기준 미달 상태({meta ? formatFeatureProgress(status, meta) : '축적 중'})를
            개발·검증용 미리보기 모드로 보고 있습니다.
          </span>
        </div>
      )}
      {children}
    </>
  );
};
