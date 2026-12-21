import AsyncStorage from '@react-native-async-storage/async-storage';
import { getUserScopedStorageKey } from '../../lib/store';
import {
  deviceUsageAnalytics,
  type NativeAnalyticsPeriod,
  type NativeAnalyticsSnapshot,
} from './deviceUsageAnalytics';

export type AnalyticsPeriodKey = 'today' | 'yesterday' | '7days' | '30days';

export const ANALYTICS_PERIODS: readonly AnalyticsPeriodKey[] = [
  'today',
  'yesterday',
  '7days',
  '30days',
];

const CACHE_STORAGE_KEY = 'study-sakha-device-usage-analytics-v1';

export interface CachedPeriodEntry {
  period: NativeAnalyticsPeriod | null;
  isHistoryPartial: boolean;
}

export interface DeviceUsageAnalyticsCacheData {
  dayKey: string;
  fetchedAt: number;
  permissions: {
    usageAccess: boolean;
    notifAccess: boolean;
  };
  periods: Record<AnalyticsPeriodKey, CachedPeriodEntry>;
}

interface PersistedAnalyticsPayload {
  dayKey: string;
  fetchedAt: number;
  permissions: {
    usageAccess: boolean;
    notifAccess: boolean;
  };
  icons: Record<string, string>;
  periods: Record<AnalyticsPeriodKey, CachedPeriodEntry>;
}

export type AnalyticsLoadResult =
  | {
      status: 'ok';
      source: 'memory' | 'storage' | 'native';
      data: DeviceUsageAnalyticsCacheData;
    }
  | {
      status: 'no-usage-access';
      permissions: { usageAccess: boolean; notifAccess: boolean };
    }
  | {
      status: 'error';
      error: unknown;
      previousData: DeviceUsageAnalyticsCacheData | null;
    };

let memoryCache: DeviceUsageAnalyticsCacheData | null = null;
let memoryScopeKey: string | null = null;
let inFlightInitialLoad: { scopeKey: string; promise: Promise<AnalyticsLoadResult> } | null = null;
let inFlightRefresh: { scopeKey: string; promise: Promise<AnalyticsLoadResult> } | null = null;

export function getLocalAnalyticsDayKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getScopeKey(userId?: string | null): string {
  return getUserScopedStorageKey(CACHE_STORAGE_KEY, userId);
}

function isCacheValidForScope(scopeKey: string): boolean {
  return (
    memoryCache !== null &&
    memoryScopeKey === scopeKey &&
    memoryCache.dayKey === getLocalAnalyticsDayKey() &&
    memoryCache.permissions.usageAccess
  );
}

export function getCachedDeviceUsageAnalytics(
  userId?: string | null
): DeviceUsageAnalyticsCacheData | null {
  const scopeKey = getScopeKey(userId);
  return isCacheValidForScope(scopeKey) ? memoryCache : null;
}

function serializeForStorage(data: DeviceUsageAnalyticsCacheData): PersistedAnalyticsPayload {
  const icons: Record<string, string> = {};
  const strippedPeriods = {} as Record<AnalyticsPeriodKey, CachedPeriodEntry>;

  for (const periodKey of ANALYTICS_PERIODS) {
    const entry = data.periods[periodKey];
    if (!entry.period) {
      strippedPeriods[periodKey] = { period: null, isHistoryPartial: entry.isHistoryPartial };
      continue;
    }
    const apps = entry.period.apps.map((app) => {
      if (app.iconBase64 && !icons[app.id]) {
        icons[app.id] = app.iconBase64;
      }
      if (!app.iconBase64) return app;
      const { iconBase64: _omitted, ...rest } = app;
      return rest;
    });
    strippedPeriods[periodKey] = {
      isHistoryPartial: entry.isHistoryPartial,
      period: {
        ...entry.period,
        apps,
      },
    };
  }

  return {
    dayKey: data.dayKey,
    fetchedAt: data.fetchedAt,
    permissions: data.permissions,
    icons,
    periods: strippedPeriods,
  };
}

function hydrateFromStorage(raw: string): DeviceUsageAnalyticsCacheData | null {
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedAnalyticsPayload>;
    if (
      !parsed ||
      typeof parsed.dayKey !== 'string' ||
      parsed.dayKey !== getLocalAnalyticsDayKey() ||
      !parsed.permissions?.usageAccess ||
      !parsed.periods
    ) {
      return null;
    }

    const icons = parsed.icons && typeof parsed.icons === 'object' ? parsed.icons : {};
    const periods = {} as Record<AnalyticsPeriodKey, CachedPeriodEntry>;

    for (const periodKey of ANALYTICS_PERIODS) {
      const entry = parsed.periods[periodKey];
      if (!entry || typeof entry !== 'object') return null;
      if (!entry.period) {
        periods[periodKey] = { period: null, isHistoryPartial: Boolean(entry.isHistoryPartial) };
        continue;
      }
      periods[periodKey] = {
        isHistoryPartial: Boolean(entry.isHistoryPartial),
        period: {
          ...entry.period,
          apps: Array.isArray(entry.period.apps)
            ? entry.period.apps.map((app) => ({
                ...app,
                iconBase64: app.iconBase64 || icons[app.id],
              }))
            : [],
        },
      };
    }

    return {
      dayKey: parsed.dayKey,
      fetchedAt: typeof parsed.fetchedAt === 'number' ? parsed.fetchedAt : Date.now(),
      permissions: {
        usageAccess: Boolean(parsed.permissions.usageAccess),
        notifAccess: Boolean(parsed.permissions.notifAccess),
      },
      periods,
    };
  } catch {
    return null;
  }
}

async function persistCache(scopeKey: string, data: DeviceUsageAnalyticsCacheData): Promise<void> {
  try {
    const payload = serializeForStorage(data);
    await AsyncStorage.setItem(scopeKey, JSON.stringify(payload));
  } catch {
    // Ignore storage write failures; in-memory cache remains valid.
  }
}

async function fetchAllPeriodsFromNative(): Promise<
  | { status: 'ok'; data: DeviceUsageAnalyticsCacheData }
  | { status: 'no-usage-access'; permissions: { usageAccess: boolean; notifAccess: boolean } }
> {
  const permissionState = await deviceUsageAnalytics.getPermissionState();
  if (!permissionState.usageAccess) {
    return {
      status: 'no-usage-access',
      permissions: {
        usageAccess: false,
        notifAccess: Boolean(permissionState.notificationAccess),
      },
    };
  }

  const snapshots: NativeAnalyticsSnapshot[] = await Promise.all(
    ANALYTICS_PERIODS.map((periodKey) => deviceUsageAnalytics.getSnapshot(periodKey))
  );

  const anyDenied = snapshots.some((snapshot) => !snapshot.usageAccess);
  const notifAccess =
    Boolean(permissionState.notificationAccess) ||
    snapshots.some((snapshot) => Boolean(snapshot.notificationAccess));

  if (anyDenied) {
    return {
      status: 'no-usage-access',
      permissions: {
        usageAccess: false,
        notifAccess,
      },
    };
  }

  const periods = {} as Record<AnalyticsPeriodKey, CachedPeriodEntry>;
  ANALYTICS_PERIODS.forEach((periodKey, index) => {
    const snapshot = snapshots[index];
    periods[periodKey] = {
      period: snapshot.current ?? null,
      isHistoryPartial: Boolean(snapshot.isHistoryPartial),
    };
  });

  return {
    status: 'ok',
    data: {
      dayKey: getLocalAnalyticsDayKey(),
      fetchedAt: Date.now(),
      permissions: {
        usageAccess: true,
        notifAccess,
      },
      periods,
    },
  };
}

export async function ensureDeviceUsageAnalyticsLoaded(
  userId?: string | null
): Promise<AnalyticsLoadResult> {
  const scopeKey = getScopeKey(userId);

  if (isCacheValidForScope(scopeKey) && memoryCache) {
    return {
      status: 'ok',
      source: 'memory',
      data: memoryCache,
    };
  }

  if (inFlightRefresh && inFlightRefresh.scopeKey === scopeKey) {
    return inFlightRefresh.promise;
  }

  if (inFlightInitialLoad && inFlightInitialLoad.scopeKey === scopeKey) {
    return inFlightInitialLoad.promise;
  }

  const promise = (async (): Promise<AnalyticsLoadResult> => {
    try {
      const storedRaw = await AsyncStorage.getItem(scopeKey);
      if (storedRaw) {
        const hydrated = hydrateFromStorage(storedRaw);
        if (hydrated) {
          const perm = await deviceUsageAnalytics.getPermissionState();
          if (!perm.usageAccess) {
            return {
              status: 'no-usage-access',
              permissions: {
                usageAccess: false,
                notifAccess: Boolean(perm.notificationAccess),
              },
            };
          }
          if (Boolean(perm.notificationAccess) === hydrated.permissions.notifAccess) {
            memoryCache = hydrated;
            memoryScopeKey = scopeKey;
            return {
              status: 'ok',
              source: 'storage',
              data: hydrated,
            };
          }
        }
      }

      const nativeResult = await fetchAllPeriodsFromNative();
      if (nativeResult.status === 'no-usage-access') {
        return nativeResult;
      }

      memoryCache = nativeResult.data;
      memoryScopeKey = scopeKey;
      await persistCache(scopeKey, nativeResult.data);
      return {
        status: 'ok',
        source: 'native',
        data: nativeResult.data,
      };
    } catch (error) {
      return {
        status: 'error',
        error,
        previousData: isCacheValidForScope(scopeKey) ? memoryCache : null,
      };
    } finally {
      if (inFlightInitialLoad?.scopeKey === scopeKey) {
        inFlightInitialLoad = null;
      }
    }
  })();

  inFlightInitialLoad = { scopeKey, promise };
  return promise;
}

export async function refreshDeviceUsageAnalytics(
  userId?: string | null
): Promise<AnalyticsLoadResult> {
  const scopeKey = getScopeKey(userId);

  if (inFlightRefresh && inFlightRefresh.scopeKey === scopeKey) {
    return inFlightRefresh.promise;
  }

  const promise = (async (): Promise<AnalyticsLoadResult> => {
    try {
      const nativeResult = await fetchAllPeriodsFromNative();
      if (nativeResult.status === 'no-usage-access') {
        return nativeResult;
      }

      memoryCache = nativeResult.data;
      memoryScopeKey = scopeKey;
      await persistCache(scopeKey, nativeResult.data);
      return {
        status: 'ok',
        source: 'native',
        data: nativeResult.data,
      };
    } catch (error) {
      return {
        status: 'error',
        error,
        previousData: memoryScopeKey === scopeKey ? memoryCache : null,
      };
    } finally {
      if (inFlightRefresh?.scopeKey === scopeKey) {
        inFlightRefresh = null;
      }
    }
  })();

  inFlightRefresh = { scopeKey, promise };
  return promise;
}

export function clearDeviceUsageAnalyticsMemoryCache(): void {
  memoryCache = null;
  memoryScopeKey = null;
  inFlightInitialLoad = null;
  inFlightRefresh = null;
}
