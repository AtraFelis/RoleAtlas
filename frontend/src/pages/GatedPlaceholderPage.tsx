import React from 'react';
import { Link } from 'react-router';
import type { FeatureKey } from '../api/types';
import { AppShell } from '../components/AppShell';
import { FeatureGate } from '../components/FeatureGate';

interface GatedPlaceholderPageProps {
  featureKey: FeatureKey;
  title: string;
  description: string;
}

export const GatedPlaceholderPage: React.FC<GatedPlaceholderPageProps> = ({
  featureKey,
  title,
  description,
}) => {
  return (
    <AppShell>
      <FeatureGate
        featureKey={featureKey}
        title={title}
        description={description}
      >
        <section className="state-panel">
          <h1 className="state-panel__title">{title}</h1>
          <p className="state-panel__desc">{description}</p>
          <Link to="/" className="action-btn is-secondary">
            대시보드로 돌아가기
          </Link>
        </section>
      </FeatureGate>
    </AppShell>
  );
};
