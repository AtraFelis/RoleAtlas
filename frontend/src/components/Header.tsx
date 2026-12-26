import React from 'react';
import { Link, useLocation } from 'react-router';
import { useFeaturesQuery } from '../api/queries';
import { getThemeById, type ThemeId } from '../data/themes';
import {
  PHASE5_NAV_FEATURES,
  isFeatureVisibleInNav,
  isPreviewFeaturesEnabled,
} from '../utils/featureGate';

interface HeaderProps {
  activeTheme: ThemeId;
  onOpenThemeDrawer: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTheme,
  onOpenThemeDrawer,
}) => {
  const location = useLocation();
  const featuresQuery = useFeaturesQuery();
  const previewMode = isPreviewFeaturesEnabled(location.search);
  const previewSuffix = previewMode ? '?preview=all' : '';

  const themeDef = getThemeById(activeTheme);
  const swatchColors = [
    themeDef.preview.headerBg,
    themeDef.preview.bars[0],
    themeDef.preview.bars[1],
  ];

  const isDashboardActive =
    location.pathname === '/' || location.pathname.startsWith('/roles/');

  const visibleFeatures = PHASE5_NAV_FEATURES.filter((feature) =>
    isFeatureVisibleInNav(featuresQuery.data, feature.key, previewMode),
  );

  return (
    <header className="site-header">
      <a href="#main-content" className="skip-link visually-hidden">
        본문으로 바로가기
      </a>
      <div className="container site-header__inner">
        <Link to={`/${previewSuffix}`} className="brand-link">
          <span className="brand-mark" aria-hidden="true">
            RA
          </span>
          <span>RoleAtlas</span>
        </Link>

        <nav className="header-nav" aria-label="주요 화면 이동">
          <Link
            to={`/${previewSuffix}`}
            className={`header-nav__link${isDashboardActive ? ' is-active' : ''}`}
            aria-current={isDashboardActive ? 'page' : undefined}
          >
            대시보드
          </Link>
          {visibleFeatures.map((feature) => {
            const isActive = location.pathname === feature.path;
            const isPreviewOnly =
              previewMode &&
              !featuresQuery.data?.features?.[feature.key]?.enabled;
            return (
              <Link
                key={feature.key}
                to={`${feature.path}${previewSuffix}`}
                className={`header-nav__link${isActive ? ' is-active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
              >
                <span>{feature.label}</span>
                {isPreviewOnly && (
                  <span className="nav-preview-pill">미리보기</span>
                )}
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          className="theme-trigger-btn"
          onClick={onOpenThemeDrawer}
          aria-haspopup="dialog"
        >
          <span className="theme-trigger-swatches" aria-hidden="true">
            {swatchColors.map((color, idx) => (
              <span
                key={`${activeTheme}-dot-${idx}`}
                className="theme-swatch-dot"
                style={{ backgroundColor: color }}
              />
            ))}
          </span>
          <span>테마 설정</span>
        </button>
      </div>
    </header>
  );
};
