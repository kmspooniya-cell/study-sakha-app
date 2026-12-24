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

export type AnalyticsLoadResult =
  | {
      status: 'ok';
      source: 'native';
      data: DeviceUsageAnalyticsCacheData;
    }
  | {
      status: 'no-usage-access';
      permissions: { usageAccess: boolean; notifAccess: boolean };
    }
  | {
      status: 'error';
      error: unknown;
      previousData: null;
    };

let inFlightLoad: { scopeKey: string; promise: Promise<AnalyticsLoadResult> } | null = null;

export function getLocalAnalyticsDayKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getScopeKey(userId?: string | null): string {
  return getUserScopedStorageKey(CACHE_STORAGE_KEY, userId);
}

/**
 * Cross-visit caching is intentionally disabled so every screen entry
 * fetches fresh device usage data from native.
 */
export function getCachedDeviceUsageAnalytics(
  _userId?: string | null
): DeviceUsageAnalyticsCacheData | null {
  return null;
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

async function loadFreshFromNative(userId?: string | null): Promise<AnalyticsLoadResult> {
  const scopeKey = getScopeKey(userId);

  if (inFlightLoad && inFlightLoad.scopeKey === scopeKey) {
    return inFlightLoad.promise;
  }

  const promise = (async (): Promise<AnalyticsLoadResult> => {
    try {
      const nativeResult = await fetchAllPeriodsFromNative();
      if (nativeResult.status === 'no-usage-access') {
        return nativeResult;
      }

      return {
        status: 'ok',
        source: 'native',
        data: nativeResult.data,
      };
    } catch (error) {
      return {
        status: 'error',
        error,
        previousData: null,
      };
    } finally {
      if (inFlightLoad?.scopeKey === scopeKey) {
        inFlightLoad = null;
      }
    }
  })();

  inFlightLoad = { scopeKey, promise };
  return promise;
}

export async function ensureDeviceUsageAnalyticsLoaded(
  userId?: string | null
): Promise<AnalyticsLoadResult> {
  return loadFreshFromNative(userId);
}

export async function refreshDeviceUsageAnalytics(
  userId?: string | null
): Promise<AnalyticsLoadResult> {
  return loadFreshFromNative(userId);
}

export function clearDeviceUsageAnalyticsMemoryCache(): void {
  inFlightLoad = null;
}
