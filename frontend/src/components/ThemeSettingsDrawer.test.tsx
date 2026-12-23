import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { ThemeSettingsDrawer } from './ThemeSettingsDrawer';
import {
  DEFAULT_THEME_ID,
  THEMES,
  THEME_STORAGE_KEY,
  type ThemeId,
} from '../data/themes';
import { writeStoredThemeId } from '../utils/storage';

function Harness() {
  const [theme, setTheme] = useState<ThemeId>(DEFAULT_THEME_ID);
  const [isOpen, setIsOpen] = useState(true);

  const handleSelect = (next: ThemeId) => {
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    writeStoredThemeId(next);
  };

  return (
    <ThemeSettingsDrawer
      isOpen={isOpen}
      activeTheme={theme}
      onSelectTheme={handleSelect}
      onResetDefault={() => handleSelect(DEFAULT_THEME_ID)}
      onClose={() => setIsOpen(false)}
    />
  );
}

describe('ThemeSettingsDrawer (8 Themes)', () => {
  it('renders all 8 themes, persists selection, and resets to default', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const dialog = screen.getByRole('dialog');
    const themeItems = within(dialog).getAllByRole('listitem');
    expect(themeItems).toHaveLength(THEMES.length);
    expect(THEMES).toHaveLength(8);

    const nightBtn = within(dialog).getByRole('button', {
      name: /나이트 에디션/,
    });
    await user.click(nightBtn);

    expect(document.documentElement.getAttribute('data-theme')).toBe(
      'night-edition',
    );
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe(
      'night-edition',
    );
    expect(nightBtn).toHaveAttribute('aria-pressed', 'true');

    await user.click(
      within(dialog).getByRole('button', { name: '기본 테마로 되돌리기' }),
    );
    expect(document.documentElement.getAttribute('data-theme')).toBe(
      DEFAULT_THEME_ID,
    );
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe(
      DEFAULT_THEME_ID,
    );
  });
});
