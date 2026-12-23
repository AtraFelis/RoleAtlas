import React, { useId, useRef } from 'react';
import {
  DEFAULT_THEME_ID,
  THEMES,
  type ThemeCatalogItem,
  type ThemeId,
} from '../data/themes';
import { useNativeDialog } from '../utils/useNativeDialog';
import { Icon } from './Icons';

interface ThemeSettingsDrawerProps {
  isOpen: boolean;
  activeTheme: ThemeId;
  onSelectTheme: (themeId: ThemeId) => void;
  onResetDefault: () => void;
  onClose: () => void;
}

const DIALOG_CLOSED_BY_ATTR = {
  closedby: 'any',
} as React.DialogHTMLAttributes<HTMLDialogElement>;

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
        <rect x="0" y="0" width="96" height="58" fill={preview.canvasBg} />
        <rect x="0" y="0" width="96" height="11" fill={preview.headerBg} />
        <rect
          x="6"
          y="4.5"
          width="28"
          height="2.2"
          fill={preview.headerLine}
          opacity="0.92"
        />
        <rect x="6" y="18" width="34" height="3.2" fill={preview.titleLine} />
        <rect x="57" y="24" width="9" height="27" fill={preview.bars[0]} />
        <rect x="69" y="32" width="9" height="19" fill={preview.bars[1]} />
        <rect x="81" y="38" width="9" height="13" fill={preview.bars[2]} />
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
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  useNativeDialog(dialogRef, isOpen, onClose);

  const isDefaultActive = activeTheme === DEFAULT_THEME_ID;

  return (
    <dialog
      ref={dialogRef}
      id="theme-settings-drawer"
      className="drawer-dialog"
      aria-labelledby={titleId}
      {...DIALOG_CLOSED_BY_ATTR}
    >
      <header className="drawer-header">
        <div className="drawer-header__copy">
          <span className="drawer-header__kicker mono">
            WCAG 2.2 AA 컬러 테마 ({THEMES.length}종)
          </span>
          <h2 id={titleId} className="drawer-title">
            테마 설정
          </h2>
        </div>

        <button
          type="button"
          className="drawer-close-btn"
          onClick={onClose}
          aria-label="테마 설정 닫기"
        >
          <span>닫기</span>
          <Icon name="x" size={14} />
        </button>
      </header>

      <div className="drawer-body">
        <div className="drawer-intro">
          <p className="drawer-intro__kicker mono">
            TOKENS.CSS · 8-THEME CONTRACT
          </p>
          <p className="drawer-intro__desc">
            페이지, 배지, 차트 막대와 근거 패널의 배색을 즉시 전환합니다.
            레이아웃과 정보 구조는 동일하게 유지됩니다.
          </p>
        </div>

        <ul className="theme-list">
          {THEMES.map((item) => {
            const isActive = item.id === activeTheme;
            return (
              <li key={item.id}>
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
                      <span className="theme-row-mode">
                        {item.isDark ? '다크' : '라이트'}
                      </span>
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

      <footer className="drawer-footer">
        <button
          type="button"
          className="action-btn is-secondary"
          disabled={isDefaultActive}
          onClick={onResetDefault}
        >
          기본 테마로 되돌리기
        </button>
        <span className="pagination-status mono">이 브라우저에 자동 저장</span>
      </footer>
    </dialog>
  );
};
