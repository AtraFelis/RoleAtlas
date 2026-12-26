import type { ThemeId } from '../data/themes';
import {
  SELECTED_ROLE_STORAGE_KEY,
  userProfileStore,
} from './userProfileStore';

export { SELECTED_ROLE_STORAGE_KEY };

export function readStoredRoleCode(): string | null {
  return userProfileStore.getSelectedRoleCode();
}

export function writeStoredRoleCode(roleCode: string): void {
  userProfileStore.setSelectedRoleCode(roleCode);
}

export function readStoredThemeId(): ThemeId {
  return userProfileStore.getThemeId();
}

export function writeStoredThemeId(themeId: ThemeId): void {
  userProfileStore.setThemeId(themeId);
}
