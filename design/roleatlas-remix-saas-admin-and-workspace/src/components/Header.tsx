import React from 'react';
import { getThemeDefinition } from '../data/themes';
import type { ThemeId } from '../types/roleAtlas';

interface HeaderProps {
  theme: ThemeId;
  isThemeDrawerOpen: boolean;
  onOpenThemeDrawer: () => void;
  onBrandHome: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  theme,
  isThemeDrawerOpen,
  onOpenThemeDrawer,
  onBrandHome,
}) => {
  const activeThemeDef = getThemeDefinition(theme);

  return (
    <header className="ra-header">
      <div className="ra-header__inner">
        <a
          href="#top"
          className="ra-brand"
          onClick={(e) => {
            e.preventDefault();
            onBrandHome();
          }}
        >
          RoleAtlas
        </a>

        <nav className="ra-nav" aria-label="핵심 섹션 이동">
          <a href="#section-recommend" className="ra-nav__link">
            맞춤 추천
          </a>
          <a href="#section-stacks" className="ra-nav__link">
            핵심 기술 스택
          </a>
          <a href="#section-compare" className="ra-nav__link">
            신입 vs 경력 비교
          </a>
          <a href="#section-keywords" className="ra-nav__link">
            필수·우대 키워드
          </a>
        </nav>

        <div className="ra-header__action">
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={onOpenThemeDrawer}
            aria-haspopup="dialog"
            aria-expanded={isThemeDrawerOpen}
            aria-controls="theme-settings-drawer"
            aria-label={`테마 설정 열기 (현재: ${activeThemeDef.name})`}
          >
            <span className="theme-toggle-swatches" aria-hidden="true">
              <span
                className="theme-toggle-swatch"
                style={{ backgroundColor: activeThemeDef.preview.headerBg }}
              />
              <span
                className="theme-toggle-swatch"
                style={{ backgroundColor: activeThemeDef.preview.bars[0] }}
              />
              <span
                className="theme-toggle-swatch"
                style={{ backgroundColor: activeThemeDef.preview.bars[1] }}
              />
            </span>
            <span>테마 설정</span>
          </button>
        </div>
      </div>
    </header>
  );
};
