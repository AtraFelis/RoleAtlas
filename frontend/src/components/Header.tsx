import React from 'react';
import { Link } from 'react-router';
import { getThemeById, type ThemeId } from '../data/themes';

interface HeaderProps {
  activeTheme: ThemeId;
  onOpenThemeDrawer: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTheme,
  onOpenThemeDrawer,
}) => {
  const themeDef = getThemeById(activeTheme);
  const swatchColors = [
    themeDef.preview.headerBg,
    themeDef.preview.bars[0],
    themeDef.preview.bars[1],
  ];

  return (
    <header className="site-header">
      <a href="#main-content" className="skip-link visually-hidden">
        본문으로 바로가기
      </a>
      <div className="container site-header__inner">
        <Link to="/" className="brand-link">
          <span className="brand-mark" aria-hidden="true">
            RA
          </span>
          <span>RoleAtlas</span>
        </Link>

        <nav className="header-nav" aria-label="대시보드 섹션">
          <a href="#tech-stacks" className="header-nav__link">
            기술 스택
          </a>
          <a href="#competencies" className="header-nav__link">
            직무 역량
          </a>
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
