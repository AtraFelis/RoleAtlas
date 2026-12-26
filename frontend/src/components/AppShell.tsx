import React, { useCallback, useEffect, useState } from 'react';
import { useRolesQuery } from '../api/queries';
import { DEFAULT_THEME_ID, type ThemeId } from '../data/themes';
import { userProfileStore } from '../utils/userProfileStore';
import { Footer } from './Footer';
import { Header } from './Header';
import { ThemeSettingsDrawer } from './ThemeSettingsDrawer';

interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const [activeTheme, setActiveTheme] = useState<ThemeId>(() =>
    userProfileStore.getThemeId(),
  );
  const [isThemeDrawerOpen, setIsThemeDrawerOpen] = useState(false);
  const rolesQuery = useRolesQuery();
  const rolesData = rolesQuery.data;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', activeTheme);
    userProfileStore.setThemeId(activeTheme);
  }, [activeTheme]);

  const handleCloseThemeDrawer = useCallback(() => {
    setIsThemeDrawerOpen(false);
  }, []);

  return (
    <>
      <Header
        activeTheme={activeTheme}
        onOpenThemeDrawer={() => setIsThemeDrawerOpen(true)}
      />

      <main id="main-content" className="container main-content">
        {children}
      </main>

      {rolesData && (
        <Footer
          sourceScopeLabel={rolesData.sourceScopeLabel}
          windowMonths={rolesData.windowMonths}
          lastCollectedAt={rolesData.lastCollectedAt}
        />
      )}

      <ThemeSettingsDrawer
        isOpen={isThemeDrawerOpen}
        activeTheme={activeTheme}
        onSelectTheme={setActiveTheme}
        onResetDefault={() => setActiveTheme(DEFAULT_THEME_ID)}
        onClose={handleCloseThemeDrawer}
      />
    </>
  );
};
