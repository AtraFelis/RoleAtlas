import {
  DEFAULT_THEME_ID,
  THEME_STORAGE_KEY,
  normalizeStoredThemeId,
  type ThemeId,
} from '../data/themes';

export const SELECTED_ROLE_STORAGE_KEY = 'roleatlas:selectedRoleCode';
export const RECENT_ROLES_STORAGE_KEY = 'roleatlas:recentRoleCodes';
export const PERSONAL_PROFILE_STORAGE_KEY = 'roleatlas:personalGapProfile';
export const MAX_RECENT_ROLES = 4;

export interface PersonalGapProfile {
  targetRoleCode: string | null;
  ownedSkillIds: number[];
  customSkillLabels: string[];
}

export interface UserProfileStore {
  getSelectedRoleCode(): string | null;
  setSelectedRoleCode(roleCode: string): void;
  getRecentRoleCodes(): string[];
  recordRecentRoleCode(roleCode: string): string[];
  getThemeId(): ThemeId;
  setThemeId(themeId: ThemeId): void;
  getPersonalProfile(): PersonalGapProfile;
  savePersonalProfile(profile: PersonalGapProfile): void;
  resetPersonalProfile(): void;
}

const DEFAULT_PERSONAL_PROFILE: PersonalGapProfile = {
  targetRoleCode: null,
  ownedSkillIds: [],
  customSkillLabels: [],
};

export class LocalStorageUserProfileStore implements UserProfileStore {
  private memoryFallback = new Map<string, string>();
  private failedWriteKeys = new Set<string>();

  private readRaw(key: string): string | null {
    if (this.failedWriteKeys.has(key)) {
      return this.memoryFallback.get(key) ?? null;
    }
    try {
      return window.localStorage.getItem(key);
    } catch {
      return this.memoryFallback.get(key) ?? null;
    }
  }

  private writeRaw(key: string, value: string): void {
    this.memoryFallback.set(key, value);
    try {
      window.localStorage.setItem(key, value);
      this.failedWriteKeys.delete(key);
    } catch {
      // Fall back to in-memory store when storage is disabled or full.
      this.failedWriteKeys.add(key);
    }
  }

  private removeRaw(key: string): void {
    this.memoryFallback.delete(key);
    this.failedWriteKeys.delete(key);
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage removal errors in restricted browser modes.
    }
  }

  getSelectedRoleCode(): string | null {
    const raw = this.readRaw(SELECTED_ROLE_STORAGE_KEY);
    if (!raw) return null;
    const normalized = raw.trim().toUpperCase();
    return normalized || null;
  }

  setSelectedRoleCode(roleCode: string): void {
    const normalized = roleCode.trim().toUpperCase();
    if (!normalized) return;
    this.writeRaw(SELECTED_ROLE_STORAGE_KEY, normalized);
  }

  getRecentRoleCodes(): string[] {
    const raw = this.readRaw(RECENT_ROLES_STORAGE_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const seen = new Set<string>();
      const cleaned: string[] = [];
      for (const entry of parsed) {
        if (typeof entry !== 'string') continue;
        const normalized = entry.trim().toUpperCase();
        if (!normalized || seen.has(normalized)) continue;
        seen.add(normalized);
        cleaned.push(normalized);
        if (cleaned.length >= MAX_RECENT_ROLES) break;
      }
      return cleaned;
    } catch {
      return [];
    }
  }

  recordRecentRoleCode(roleCode: string): string[] {
    const normalized = roleCode.trim().toUpperCase();
    if (!normalized) return this.getRecentRoleCodes();
    const existing = this.getRecentRoleCodes().filter(
      (code) => code !== normalized,
    );
    const next = [normalized, ...existing].slice(0, MAX_RECENT_ROLES);
    this.writeRaw(RECENT_ROLES_STORAGE_KEY, JSON.stringify(next));
    return next;
  }

  getThemeId(): ThemeId {
    return normalizeStoredThemeId(this.readRaw(THEME_STORAGE_KEY) ?? DEFAULT_THEME_ID);
  }

  setThemeId(themeId: ThemeId): void {
    this.writeRaw(THEME_STORAGE_KEY, themeId);
  }

  getPersonalProfile(): PersonalGapProfile {
    const raw = this.readRaw(PERSONAL_PROFILE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PERSONAL_PROFILE };
    try {
      const parsed = JSON.parse(raw) as Partial<PersonalGapProfile>;
      const targetRoleCode =
        typeof parsed.targetRoleCode === 'string' && parsed.targetRoleCode.trim()
          ? parsed.targetRoleCode.trim().toUpperCase()
          : null;
      const ownedSkillIds = Array.isArray(parsed.ownedSkillIds)
        ? Array.from(
            new Set(
              parsed.ownedSkillIds.filter(
                (id): id is number =>
                  typeof id === 'number' && Number.isSafeInteger(id) && id > 0,
              ),
            ),
          )
        : [];
      const customSkillLabels = Array.isArray(parsed.customSkillLabels)
        ? Array.from(
            new Set(
              parsed.customSkillLabels
                .filter((label): label is string => typeof label === 'string')
                .map((label) => label.trim())
                .filter(Boolean),
            ),
          )
        : [];
      return { targetRoleCode, ownedSkillIds, customSkillLabels };
    } catch {
      return { ...DEFAULT_PERSONAL_PROFILE };
    }
  }

  savePersonalProfile(profile: PersonalGapProfile): void {
    this.writeRaw(PERSONAL_PROFILE_STORAGE_KEY, JSON.stringify(profile));
  }

  resetPersonalProfile(): void {
    this.removeRaw(PERSONAL_PROFILE_STORAGE_KEY);
  }
}

export const userProfileStore: UserProfileStore =
  new LocalStorageUserProfileStore();
