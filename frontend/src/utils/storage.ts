import {
  DEFAULT_THEME_ID,
  THEME_STORAGE_KEY,
  normalizeStoredThemeId,
  type ThemeId,
} from '../data/themes';

export const SELECTED_ROLE_STORAGE_KEY = 'roleatlas:selectedRoleCode';

export function readStoredRoleCode(): string | null {
  try {
    const value = window.localStorage.getItem(SELECTED_ROLE_STORAGE_KEY);
    if (!value) return null;
    const normalized = value.trim().toUpperCase();
    return normalized || null;
  } catch {
    return null;
  }
}

export function writeStoredRoleCode(roleCode: string): void {
  try {
    window.localStorage.setItem(SELECTED_ROLE_STORAGE_KEY, roleCode);
  } catch {
    // Gracefully degrade to in-memory state when storage is unavailable.
  }
}

export function readStoredThemeId(): ThemeId {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return normalizeStoredThemeId(raw);
  } catch {
    return DEFAULT_THEME_ID;
  }
}

export function writeStoredThemeId(themeId: ThemeId): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, themeId);
  } catch {
    // Gracefully degrade to in-memory state when storage is unavailable.
  }
}
