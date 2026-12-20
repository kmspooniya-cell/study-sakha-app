import AsyncStorage from '@react-native-async-storage/async-storage';
import { getUserScopedStorageKey } from './store';

export const FOCUS_LOCK_STORAGE_KEY = 'study-sakha-focus-lock-v2';

export type FocusLockSnapshot = {
  sessionState?: string;
  remainingSecs?: number;
  totalSessionSecs?: number;
  /** Independent Normal Mode permission list: manually blocked apps (default Allow). */
  normalBlockedApps?: string[];
  /** Independent Focus Mode permission list: explicitly allowed apps (default Block). */
  focusAllowedApps?: string[];
  /** Legacy fields retained for backwards-compatible migration only. */
  selectedAppIds?: string[];
  appStrategy?: 'block' | 'allow';
  activeProfileId?: string;
  selectedModeId?: string;
  strictLevel?: number;
  syncPomodoro?: boolean;
  blockedAttemptsToday?: number;
  focusPoints?: number;
  sessionStartTime?: string | null;
};

function sanitizeStringList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return Array.from(new Set(value.filter((id): id is string => typeof id === 'string' && id.length > 0)));
}

/**
 * Migrates legacy single-list Focus Lock storage into the two independent profiles:
 * - Normal Mode (`normalBlockedApps`): default Allow, preserves legacy blocklist apps.
 * - Focus Mode (`focusAllowedApps`): default Block, starts empty unless a legacy allowlist existed.
 */
export function resolveMigratedFocusLockPermissions(record: {
  normalBlockedApps?: unknown;
  focusAllowedApps?: unknown;
  selectedAppIds?: unknown;
  appStrategy?: unknown;
}): { normalBlockedApps: string[]; focusAllowedApps: string[] } {
  const legacyIds = sanitizeStringList(record.selectedAppIds) ?? [];
  const legacyStrategy = record.appStrategy === 'allow' || record.appStrategy === 'block'
    ? record.appStrategy
    : 'block';

  const explicitNormal = sanitizeStringList(record.normalBlockedApps);
  const explicitFocus = sanitizeStringList(record.focusAllowedApps);

  return {
    normalBlockedApps: explicitNormal ?? (legacyStrategy === 'block' ? legacyIds : []),
    focusAllowedApps: explicitFocus ?? (legacyStrategy === 'allow' ? legacyIds : []),
  };
}

export async function readFocusLockSnapshot(userId?: string | null): Promise<FocusLockSnapshot | null> {
  try {
    const raw = await AsyncStorage.getItem(getUserScopedStorageKey(FOCUS_LOCK_STORAGE_KEY, userId));
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') return null;
    const record = value as Record<string, unknown>;
    const migrated = resolveMigratedFocusLockPermissions(record);
    return {
      sessionState: typeof record.sessionState === 'string' ? record.sessionState : undefined,
      remainingSecs: typeof record.remainingSecs === 'number' && Number.isFinite(record.remainingSecs) ? record.remainingSecs : undefined,
      totalSessionSecs: typeof record.totalSessionSecs === 'number' && Number.isFinite(record.totalSessionSecs) ? record.totalSessionSecs : undefined,
      normalBlockedApps: migrated.normalBlockedApps,
      focusAllowedApps: migrated.focusAllowedApps,
      selectedAppIds: sanitizeStringList(record.selectedAppIds),
      appStrategy: record.appStrategy === 'allow' || record.appStrategy === 'block' ? record.appStrategy : undefined,
      activeProfileId: typeof record.activeProfileId === 'string' ? record.activeProfileId : undefined,
      selectedModeId: typeof record.selectedModeId === 'string' ? record.selectedModeId : undefined,
      strictLevel: typeof record.strictLevel === 'number' && Number.isFinite(record.strictLevel) ? record.strictLevel : undefined,
      syncPomodoro: typeof record.syncPomodoro === 'boolean' ? record.syncPomodoro : undefined,
      blockedAttemptsToday: typeof record.blockedAttemptsToday === 'number' && Number.isFinite(record.blockedAttemptsToday) ? record.blockedAttemptsToday : undefined,
      focusPoints: typeof record.focusPoints === 'number' && Number.isFinite(record.focusPoints) ? record.focusPoints : undefined,
      sessionStartTime: typeof record.sessionStartTime === 'string' ? record.sessionStartTime : null,
    };
  } catch {
    return null;
  }
}
