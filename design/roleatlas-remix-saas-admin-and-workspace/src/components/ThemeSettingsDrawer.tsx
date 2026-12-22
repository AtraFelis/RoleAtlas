import React, { useEffect, useRef } from 'react';
import { DEFAULT_THEME_ID, THEMES } from '../data/themes';
import type { ThemeCatalogItem, ThemeId } from '../types/roleAtlas';
import { Icon } from './Icons';

interface ThemeSettingsDrawerProps {
  isOpen: boolean;
  activeTheme: ThemeId;
  onSelectTheme: (themeId: ThemeId) => void;
  onResetDefault: () => void;
  onClose: () => void;
}

const ThemePreviewThumb: React.FC<{
  item: ThemeCatalogItem;
  isActive: boolean;
}> = ({ item, isActive }) => {
  const { preview } = item;
  return (
    <span
      className={`theme-preview-frame${isActive ? ' is-active' : ''}`}
      aria-hidden="true"
    >
      <svg
        className="theme-preview-svg"
        viewBox="0 0 96 58"
        width={96}
        height={58}
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Canvas background */}
        <rect x="0" y="0" width="96" height="58" fill={preview.canvasBg} />

        {/* Masthead bar */}
        <rect x="0" y="0" width="96" height="11" fill={preview.headerBg} />
        <rect
          x="6"
          y="4.5"
          width="28"
          height="2.2"
          fill={preview.headerLine}
          opacity="0.92"
        />

        {/* Headline text bar */}
        <rect x="6" y="18" width="34" height="3.2" fill={preview.titleLine} />

        {/* 3-bar miniature chart */}
        <rect x="57" y="24" width="9" height="27" fill={preview.bars[0]} />
        <rect x="69" y="32" width="9" height="19" fill={preview.bars[1]} />
        <rect x="81" y="38" width="9" height="13" fill={preview.bars[2]} />

        {/* Bottom 6-swatch palette strip */}
        {preview.swatches.map((color, idx) => (
          <rect
            key={`${item.id}-sw-${idx}`}
            x={idx * 16}
            y="51"
            width="16"
            height="7"
            fill={color}
          />
        ))}
      </svg>
    </span>
  );
};

export const ThemeSettingsDrawer: React.FC<ThemeSettingsDrawerProps> = ({
  isOpen,
  activeTheme,
  onSelectTheme,
  onResetDefault,
  onClose,
}) => {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    closeBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const isDefaultActive = activeTheme === DEFAULT_THEME_ID;

  return (
    <div
      className={`theme-drawer-root${isOpen ? ' is-open' : ''}`}
      aria-hidden={!isOpen}
    >
      <div
        className="theme-drawer-backdrop"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        id="theme-settings-drawer"
        className="theme-drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="theme-drawer-title"
      >
        <header className="theme-drawer-header">
          <div className="theme-drawer-header__left">
            <span className="theme-drawer-code mono" aria-hidden="true">
              TH
            </span>
            <h2 id="theme-drawer-title" className="theme-drawer-title">
              테마 설정
            </h2>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            className="theme-drawer-close"
            onClick={onClose}
            aria-label="테마 설정 닫기"
          >
            <span>닫기</span>
            <Icon name="x" size={13} />
          </button>
        </header>

        <div className="theme-drawer-body">
          <div className="theme-drawer-intro">
            <p className="theme-drawer-kicker mono">
              WCAG 2.2 AA 고대비 컬러 테마 ({THEMES.length}종)
            </p>
            <p className="theme-drawer-desc">
              페이지, SVG 차트, 테이블과 필터 컨트롤의 배색을 즉시 전환합니다.
              레이아웃은 동일하게 유지됩니다.
            </p>
          </div>

          <ul className="theme-drawer-list" role="list">
            {THEMES.map((item) => {
              const isActive = item.id === activeTheme;
              return (
                <li key={item.id} className="theme-drawer-item">
                  <button
                    type="button"
                    className={`theme-row-btn${isActive ? ' is-active' : ''}`}
                    aria-pressed={isActive}
                    onClick={() => onSelectTheme(item.id)}
                  >
                    <ThemePreviewThumb item={item} isActive={isActive} />

                    <span className="theme-row-copy">
                      <span className="theme-row-name">
                        {item.name}
                        {item.isDefault ? ' (기본)' : ''}
                      </span>
                      <span className="theme-row-desc">{item.description}</span>
                    </span>

                    <span
                      className={`theme-row-check${isActive ? ' is-active' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <footer className="theme-drawer-footer">
          <button
            type="button"
            className="theme-drawer-reset"
            disabled={isDefaultActive}
            onClick={onResetDefault}
          >
            기본 테마로 복원
          </button>
          <span className="theme-drawer-autosave mono">
            이 브라우저에 자동 저장
          </span>
        </footer>
      </aside>
    </div>
  );
};
