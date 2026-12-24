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

export type PeriodLoadedListener = (
  periodKey: AnalyticsPeriodKey,
  entry: CachedPeriodEntry,
  permissions: { usageAccess: boolean; notifAccess: boolean }
) => void;

export interface AnalyticsLoadOptions {
  onPeriodLoaded?: PeriodLoadedListener;
}

let inFlightLoad: {
  scopeKey: string;
  promise: Promise<AnalyticsLoadResult>;
  listeners: Set<PeriodLoadedListener>;
  loadedEntries: Partial<Record<AnalyticsPeriodKey, { entry: CachedPeriodEntry; permissions: { usageAccess: boolean; notifAccess: boolean } }>>;
} | null = null;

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

async function fetchAllPeriodsFromNative(
  onPeriodLoaded?: PeriodLoadedListener
): Promise<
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

  let notifAccess = Boolean(permissionState.notificationAccess);
  const snapshots: NativeAnalyticsSnapshot[] = await Promise.all(
    ANALYTICS_PERIODS.map(async (periodKey) => {
      const snapshot = await deviceUsageAnalytics.getSnapshot(periodKey);
      if (snapshot.notificationAccess) {
        notifAccess = true;
      }
      if (snapshot.usageAccess && onPeriodLoaded) {
        onPeriodLoaded(
          periodKey,
          {
            period: snapshot.current ?? null,
            isHistoryPartial: Boolean(snapshot.isHistoryPartial),
          },
          {
            usageAccess: true,
            notifAccess,
          }
        );
      }
      return snapshot;
    })
  );

  const anyDenied = snapshots.some((snapshot) => !snapshot.usageAccess);
  notifAccess =
    notifAccess ||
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

async function loadFreshFromNative(
  userId?: string | null,
  options?: AnalyticsLoadOptions
): Promise<AnalyticsLoadResult> {
  const scopeKey = getScopeKey(userId);

  if (inFlightLoad && inFlightLoad.scopeKey === scopeKey) {
    if (options?.onPeriodLoaded) {
      inFlightLoad.listeners.add(options.onPeriodLoaded);
      Object.entries(inFlightLoad.loadedEntries).forEach(([key, payload]) => {
        if (payload) {
          options.onPeriodLoaded?.(key as AnalyticsPeriodKey, payload.entry, payload.permissions);
        }
      });
    }
    return inFlightLoad.promise;
  }

  const listeners = new Set<PeriodLoadedListener>();
  if (options?.onPeriodLoaded) {
    listeners.add(options.onPeriodLoaded);
  }
  const loadedEntries: Partial<
    Record<AnalyticsPeriodKey, { entry: CachedPeriodEntry; permissions: { usageAccess: boolean; notifAccess: boolean } }>
  > = {};

  const promise = (async (): Promise<AnalyticsLoadResult> => {
    try {
      const nativeResult = await fetchAllPeriodsFromNative((periodKey, entry, permissions) => {
        loadedEntries[periodKey] = { entry, permissions };
        listeners.forEach((listener) => listener(periodKey, entry, permissions));
      });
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

  inFlightLoad = { scopeKey, promise, listeners, loadedEntries };
  return promise;
}

export async function ensureDeviceUsageAnalyticsLoaded(
  userId?: string | null,
  options?: AnalyticsLoadOptions
): Promise<AnalyticsLoadResult> {
  return loadFreshFromNative(userId, options);
}

export async function refreshDeviceUsageAnalytics(
  userId?: string | null,
  options?: AnalyticsLoadOptions
): Promise<AnalyticsLoadResult> {
  return loadFreshFromNative(userId, options);
}

export function clearDeviceUsageAnalyticsMemoryCache(): void {
  inFlightLoad = null;
}
