import React, { useEffect, useState } from 'react';
import { ThemeSettingsDrawer } from './components/ThemeSettingsDrawer';
import { DEFAULT_THEME_ID, type ThemeId } from './data/themes';
import { readStoredThemeId, writeStoredThemeId } from './utils/storage';

export const App: React.FC = () => {
  const [activeTheme, setActiveTheme] = useState<ThemeId>(() =>
    readStoredThemeId(),
  );
  const [isThemeDrawerOpen, setIsThemeDrawerOpen] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', activeTheme);
    writeStoredThemeId(activeTheme);
  }, [activeTheme]);

  return (
    <main
      style={{
        minHeight: '100vh',
        padding: '2rem',
        background: 'var(--bg-page)',
        color: 'var(--ink-primary)',
        fontFamily: 'var(--font-sans)',
      }}
    >
      <h1>RoleAtlas</h1>
      <button
        type="button"
        onClick={() => setIsThemeDrawerOpen(true)}
        style={{
          padding: '0.5rem 1rem',
          borderRadius: 'var(--r-control)',
          border: '1px solid var(--border-strong)',
          background: 'var(--bg-surface)',
          color: 'var(--ink-primary)',
          cursor: 'pointer',
        }}
      >
        테마 설정
      </button>

      <ThemeSettingsDrawer
        isOpen={isThemeDrawerOpen}
        activeTheme={activeTheme}
        onSelectTheme={setActiveTheme}
        onResetDefault={() => setActiveTheme(DEFAULT_THEME_ID)}
        onClose={() => setIsThemeDrawerOpen(false)}
      />
    </main>
  );
};

export default App;
