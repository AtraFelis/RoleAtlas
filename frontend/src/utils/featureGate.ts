import type { FeatureKey, FeaturesResponse, FeatureStatusDto } from '../api/types';

export interface NavFeatureMeta {
  key: FeatureKey;
  path: string;
  label: string;
  unitLabel: string;
}

export const PHASE5_NAV_FEATURES: NavFeatureMeta[] = [
  { key: 'roleComparison', path: '/compare', label: '직무 비교', unitLabel: '건' },
  { key: 'personalGap', path: '/personal-gap', label: '개인 역량 분석', unitLabel: '건' },
  { key: 'experienceGap', path: '/experience-gap', label: '연차별 격차', unitLabel: '개 직무' },
  { key: 'trends', path: '/trends', label: '수요 추이', unitLabel: '개월' },
  { key: 'companies', path: '/companies', label: '기업별 분석', unitLabel: '개 기업' },
];

export function isPreviewFeaturesEnabled(search: string): boolean {
  const params = new URLSearchParams(search);
  if (params.get('preview') === 'all') {
    return true;
  }
  return import.meta.env.VITE_ENABLE_PREVIEW_FEATURES === 'true';
}

export function getFeatureStatus(
  data: FeaturesResponse | undefined,
  key: FeatureKey,
): FeatureStatusDto | null {
  if (!data?.features) return null;
  return data.features[key] ?? null;
}

export function isFeatureVisibleInNav(
  data: FeaturesResponse | undefined,
  key: FeatureKey,
  previewMode: boolean,
): boolean {
  if (previewMode) return true;
  return Boolean(data?.features?.[key]?.enabled);
}

export function formatFeatureProgress(
  status: FeatureStatusDto | null,
  meta: NavFeatureMeta,
): string {
  if (!status) {
    return '데이터 축적 상태를 확인하는 중입니다.';
  }
  const unit =
    status.reasonCode === 'INSUFFICIENT_POSTINGS' ? '건' : meta.unitLabel;
  return `현재 ${status.currentCount}${unit} / 공개 기준 ${status.requiredCount}${unit}`;
}
