import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { NativeAnalyticsPeriod, NativeAnalyticsSnapshot } from '../src/services/deviceUsageAnalytics';

const mockAsyncStorageStore = new Map<string, string>();

const mockGetPermissionState = jest.fn<() => Promise<{ usageAccess: boolean; notificationAccess: boolean; android: boolean }>>();
const mockGetSnapshot = jest.fn<(period: string) => Promise<NativeAnalyticsSnapshot>>();
let mockActiveFocusCleanups: Array<(() => void) | void> = [];
let mockActiveFocusCallbacks: Array<() => void | (() => void)> = [];

jest.mock('@react-navigation/native', () => {
  const ReactActual = require('react');
  return {
    useFocusEffect: (callback: () => void | (() => void)) => {
      ReactActual.useEffect(() => {
        mockActiveFocusCallbacks.push(callback);
        const cleanup = callback();
        mockActiveFocusCleanups.push(cleanup);
        return () => {
          if (typeof cleanup === 'function') cleanup();
        };
      }, [callback]);
    },
  };
});

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

jest.mock('react-native-svg', () => {
  const { View } = require('react-native');
  return new Proxy(
    { __esModule: true, default: View },
    {
      get: (_target, prop) => (prop === '__esModule' ? true : View),
    }
  );
});

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (key: string) => mockAsyncStorageStore.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => {
    mockAsyncStorageStore.set(key, value);
  }),
  removeItem: jest.fn(async (key: string) => {
    mockAsyncStorageStore.delete(key);
  }),
}));

jest.mock('../lib/store', () => ({
  useStore: () => ({
    state: {
      user: { id: 'u-analytics-1', name: 'Asha' },
      settings: { themeMode: 'light' },
      focusHistory: [],
    },
    dispatch: jest.fn(),
  }),
  getUserScopedStorageKey: (base: string, userId?: string | null) =>
    userId ? `${base}:user:${userId}` : base,
}));

jest.mock('../lib/theme', () => {
  const actual = jest.requireActual<typeof import('../lib/theme')>('../lib/theme');
  return {
    ...actual,
    useTheme: () => ({
      scheme: 'light',
      reduceMotion: true,
      f: (size: number) => size,
      colors: {
        ...actual.lightPalette,
        brandPrimary: '#2B4C7E',
        primaryLight: '#EBF1FA',
        tint: 'rgba(235, 241, 250, 0.85)',
        brandSecondary: '#2E6F6B',
        tealTint: '#E7F3F2',
        brandAccent: '#B87314',
        accentSoft: '#FDF4E7',
        bg: '#F7F8FA',
        surface: '#FFFFFF',
        surfaceAlt: '#F1F5F9',
        border: '#E2E7EF',
      },
    }),
  };
});

jest.mock('../src/services/deviceUsageAnalytics', () => ({
  deviceUsageAnalytics: {
    isAvailable: true,
    getPermissionState: () => mockGetPermissionState(),
    getSnapshot: (period: string) => mockGetSnapshot(period),
    openUsageAccessSettings: jest.fn(async () => undefined),
    openNotificationAccessSettings: jest.fn(async () => undefined),
  },
}));

import DeviceUsageAnalyticsScreen from '../screens/DeviceUsageAnalyticsScreen';
import { clearDeviceUsageAnalyticsMemoryCache } from '../src/services/deviceUsageAnalyticsCache';

function makePeriod(periodKey: string, mins: number, notifs: number, label: string, appName: string): NativeAnalyticsPeriod {
  return {
    label,
    dateRange: `${label} Range`,
    prevLabel: 'previous period',
    prevMetricLabel: 'Previous',
    daysCount: periodKey === '7days' ? 7 : periodKey === '30days' ? 30 : 1,
    appsUsedCount: 1,
    prevTotalMins: Math.max(0, mins - 10),
    dailyAvgMins: mins,
    activeHours: mins / 60,
    barTitle: `${label} Screen Time`,
    barSubtitle: 'Tap any bar',
    barLabels: ['12 AM', '2 AM'],
    barValues: [Math.floor(mins / 2), mins - Math.floor(mins / 2)],
    peakPeriodName: '12 AM',
    notifTrendLabels: ['12 AM', '2 AM'],
    notifTrendValues: [notifs, 0],
    device: {
      supported: true,
      unlocks: periodKey === 'today' ? 14 : periodKey === 'yesterday' ? 22 : 95,
      unlockDelta: '+2 vs previous',
      sessions: 8,
      avgSession: 'Avg 5m 00s',
      firstActivity: '8:00 AM',
      lastActivity: '9:00 PM',
      trendLabels: ['12 AM', '2 AM'],
      trendValues: [4, 10],
    },
    focus: {
      sessions: 0,
      focusMins: 0,
      distractionChangePct: 0,
      compLabels: ['12 AM', '2 AM'],
      inFocusSeries: [0, 0],
      outsideSeries: [0, 0],
    },
    apps: [
      {
        id: 'com.study.sakha',
        name: appName,
        category: 'Education',
        restrictedInFocus: false,
        peakWindow: 'Morning',
        weeklyMins: [30, 40, 20, 10, 50, 60, mins],
        weeklyNotifs: [1, 2, 1, 0, 2, 1, notifs],
        iconBase64: 'data:image/png;base64,AAAA',
        mins,
        notifs,
        prevMins: Math.max(0, mins - 10),
      },
    ],
  };
}

function setupDefaultSnapshots(multiplier = 1) {
  mockGetPermissionState.mockResolvedValue({
    usageAccess: true,
    notificationAccess: true,
    android: true,
  });

  mockGetSnapshot.mockImplementation(async (period: string) => {
    const map: Record<string, NativeAnalyticsPeriod> = {
      today: makePeriod('today', 45 * multiplier, 5 * multiplier, 'Today', 'Study Sakha Today'),
      yesterday: makePeriod('yesterday', 90 * multiplier, 9 * multiplier, 'Yesterday', 'Study Sakha Yesterday'),
      '7days': makePeriod('7days', 310 * multiplier, 25 * multiplier, '7 Days', 'Study Sakha 7D'),
      '30days': makePeriod('30days', 1200 * multiplier, 80 * multiplier, '30 Days', 'Study Sakha 30D'),
    };
    return {
      android: true,
      usageAccess: true,
      notificationAccess: true,
      isHistoryPartial: false,
      current: map[period],
    };
  });
}

describe('DeviceUsageAnalyticsScreen session-based loading and lifecycle', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAsyncStorageStore.clear();
    clearDeviceUsageAnalyticsMemoryCache();
    mockActiveFocusCleanups = [];
    mockActiveFocusCallbacks = [];
  });

  it('fetches fresh data once per screen entry, keeps data stable across filters/tabs/rerenders, and reloads fresh data when reopened', async () => {
    setupDefaultSnapshots(1);

    const screen = render(<DeviceUsageAnalyticsScreen />);

    await waitFor(() => {
      expect(screen.getByText('Today Range')).toBeTruthy();
      expect(screen.getAllByText('45m').length).toBeGreaterThan(0);
    });

    // 1. One coordinated initial load for all 4 periods
    expect(mockGetSnapshot).toHaveBeenCalledTimes(4);
    expect(mockGetSnapshot.mock.calls.map((c) => c[0]).sort()).toEqual([
      '30days',
      '7days',
      'today',
      'yesterday',
    ]);
    expect(mockGetPermissionState).toHaveBeenCalledTimes(1);

    // 2. Rapidly switch Today -> Yesterday -> 7 Days -> 30 Days -> Today: zero additional fetches
    fireEvent.press(screen.getByText('Yesterday'));
    expect(screen.getByText('Yesterday Range')).toBeTruthy();
    expect(screen.getAllByText('1h 30m').length).toBeGreaterThan(0);

    fireEvent.press(screen.getByText('7 Days'));
    expect(screen.getByText('7 Days Range')).toBeTruthy();
    expect(screen.getAllByText('5h 10m').length).toBeGreaterThan(0);

    fireEvent.press(screen.getByText('30 Days'));
    expect(screen.getByText('30 Days Range')).toBeTruthy();
    expect(screen.getAllByText('20h').length).toBeGreaterThan(0);

    fireEvent.press(screen.getByText('Today'));
    expect(screen.getByText('Today Range')).toBeTruthy();
    expect(screen.getAllByText('45m').length).toBeGreaterThan(0);
    expect(mockGetSnapshot).toHaveBeenCalledTimes(4);

    // 3. Switch tabs and re-render: zero additional fetches
    fireEvent.press(screen.getAllByText('Apps')[0]);
    expect(screen.getByText('Study Sakha Today')).toBeTruthy();
    fireEvent.press(screen.getAllByText('Alerts')[0]);
    fireEvent.press(screen.getAllByText('Unlocks')[0]);
    fireEvent.press(screen.getAllByText('Overview')[0]);
    expect(screen.getByText('Today Range')).toBeTruthy();

    screen.rerender(<DeviceUsageAnalyticsScreen />);
    expect(mockGetSnapshot).toHaveBeenCalledTimes(4);

    // 4. Open individual app details from Apps tab and return: zero additional fetches
    fireEvent.press(screen.getAllByText('Apps')[0]);
    fireEvent.press(screen.getByText('Study Sakha Today'));
    expect(screen.getByText('Today Time')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Navigate back'));
    expect(screen.getByText('Today Range')).toBeTruthy();
    expect(mockGetSnapshot).toHaveBeenCalledTimes(4);

    // 5. Simulate blur -> refocus (navigating away and returning while mounted): fetches fresh data
    setupDefaultSnapshots(2); // updated values: Today 45m -> 1h 30m
    await act(async () => {
      const cleanup = mockActiveFocusCleanups[mockActiveFocusCleanups.length - 1];
      if (typeof cleanup === 'function') cleanup();
      const cb = mockActiveFocusCallbacks[mockActiveFocusCallbacks.length - 1];
      if (cb) {
        const nextCleanup = cb();
        mockActiveFocusCleanups.push(nextCleanup);
      }
    });

    await waitFor(() => {
      expect(screen.getAllByText('1h 30m').length).toBeGreaterThan(0);
    });
    expect(mockGetSnapshot).toHaveBeenCalledTimes(8);

    // 6. Unmount and reopen (remount): fetches fresh data again
    screen.unmount();
    setupDefaultSnapshots(3); // updated values: Today 45m * 3 = 2h 15m
    const reopened = render(<DeviceUsageAnalyticsScreen />);
    await waitFor(() => {
      expect(reopened.getByText('Today Range')).toBeTruthy();
      expect(reopened.getAllByText('2h 15m').length).toBeGreaterThan(0);
    });
    expect(mockGetSnapshot).toHaveBeenCalledTimes(12);
    reopened.unmount();
  }, 15000);

  it('handles React StrictMode double-invocation without duplicate native fetches', async () => {
    setupDefaultSnapshots(1);

    const screen = render(
      <React.StrictMode>
        <DeviceUsageAnalyticsScreen />
      </React.StrictMode>
    );

    await waitFor(() => {
      expect(screen.getByText('Today Range')).toBeTruthy();
      expect(screen.getAllByText('45m').length).toBeGreaterThan(0);
    });

    expect(mockGetPermissionState).toHaveBeenCalledTimes(1);
    expect(mockGetSnapshot).toHaveBeenCalledTimes(4);
    screen.unmount();
  });

  it('ignores stale async responses from an ended session and does not overwrite newer session data', async () => {
    mockGetPermissionState.mockResolvedValue({
      usageAccess: true,
      notificationAccess: true,
      android: true,
    });

    const staleResolvers: Array<(val: NativeAnalyticsSnapshot) => void> = [];
    mockGetSnapshot.mockImplementation((period: string) => {
      return new Promise<NativeAnalyticsSnapshot>((resolve) => {
        staleResolvers.push((val) => resolve(val));
      });
    });

    const screen = render(<DeviceUsageAnalyticsScreen />);
    await waitFor(() => {
      expect(mockGetSnapshot).toHaveBeenCalledTimes(4);
    });

    // End session 1 (blur) and start session 2 (focus) with fresh data
    setupDefaultSnapshots(2); // 1h 30m
    await act(async () => {
      const cleanup = mockActiveFocusCleanups[mockActiveFocusCleanups.length - 1];
      if (typeof cleanup === 'function') cleanup();
      clearDeviceUsageAnalyticsMemoryCache();
      const cb = mockActiveFocusCallbacks[mockActiveFocusCallbacks.length - 1];
      if (cb) {
        const nextCleanup = cb();
        mockActiveFocusCleanups.push(nextCleanup);
      }
    });

    await waitFor(() => {
      expect(screen.getAllByText('1h 30m').length).toBeGreaterThan(0);
    });

    // Now resolve the stale session 1 promises with 45m — must be ignored!
    await act(async () => {
      const stalePeriods = ['today', 'yesterday', '7days', '30days'];
      staleResolvers.forEach((resolve, idx) => {
        const periodKey = stalePeriods[idx] ?? 'today';
        resolve({
          android: true,
          usageAccess: true,
          notificationAccess: true,
          isHistoryPartial: false,
          current: makePeriod(periodKey, 45, 5, 'Stale', 'Stale App'),
        });
      });
    });

    expect(screen.getAllByText('1h 30m').length).toBeGreaterThan(0);
    expect(screen.queryByText('Stale App')).toBeNull();
    screen.unmount();
  });

  it('shows error state with deduplicated retry on initial failure, and retains data on refresh failure', async () => {
    mockGetPermissionState.mockResolvedValue({
      usageAccess: true,
      notificationAccess: true,
      android: true,
    });
    mockGetSnapshot.mockRejectedValue(new Error('Native query failed'));

    const screen = render(<DeviceUsageAnalyticsScreen />);

    await waitFor(() => {
      expect(screen.getByText('Unable to Load Usage Analytics')).toBeTruthy();
      expect(screen.getByText('Retry')).toBeTruthy();
    });

    // Setup pending promise for retry to verify duplicate taps don't fire duplicate requests
    let resolveRetry: ((val: NativeAnalyticsSnapshot) => void) | null = null;
    mockGetSnapshot.mockImplementation((period: string) => {
      if (period === 'today') {
        return new Promise<NativeAnalyticsSnapshot>((resolve) => {
          resolveRetry = resolve;
        });
      }
      return Promise.resolve({
        android: true,
        usageAccess: true,
        notificationAccess: true,
        isHistoryPartial: false,
        current: makePeriod(period, 45, 5, period, `App ${period}`),
      });
    });

    const callsBeforeRetry = mockGetSnapshot.mock.calls.length;
    const retryBtn = screen.getByText('Retry');
    fireEvent.press(retryBtn);
    // Pressing Retry immediately transitions to loading state so the button cannot be double-tapped
    expect(screen.queryByText('Retry')).toBeNull();

    await waitFor(() => {
      expect(mockGetSnapshot).toHaveBeenCalledTimes(callsBeforeRetry + 4);
    });

    await act(async () => {
      resolveRetry?.({
        android: true,
        usageAccess: true,
        notificationAccess: true,
        isHistoryPartial: false,
        current: makePeriod('today', 45, 5, 'Today', 'Study Sakha Today'),
      });
    });

    await waitFor(() => {
      expect(screen.getAllByText('45m').length).toBeGreaterThan(0);
    });

    // Manual refresh deduplicates concurrent refreshes
    let resolveFirstRefresh: ((value: NativeAnalyticsSnapshot) => void) | null = null;
    mockGetSnapshot.mockImplementation((period: string) => {
      if (period === 'today') {
        return new Promise<NativeAnalyticsSnapshot>((resolve) => {
          resolveFirstRefresh = resolve;
        });
      }
      return Promise.resolve({
        android: true,
        usageAccess: true,
        notificationAccess: true,
        isHistoryPartial: false,
        current: makePeriod(period, 200, 12, period, `Refreshed ${period}`),
      });
    });

    const callsBeforeRefresh = mockGetSnapshot.mock.calls.length;
    const refreshBtn = screen.getByLabelText('Refresh analytics data');
    fireEvent.press(refreshBtn);
    fireEvent.press(refreshBtn);

    await waitFor(() => {
      expect(mockGetSnapshot).toHaveBeenCalledTimes(callsBeforeRefresh + 4);
    });

    await act(async () => {
      resolveFirstRefresh?.({
        android: true,
        usageAccess: true,
        notificationAccess: true,
        isHistoryPartial: false,
        current: makePeriod('today', 200, 12, 'Today', 'Refreshed Today'),
      });
    });

    await waitFor(() => {
      expect(screen.getAllByText('3h 20m').length).toBeGreaterThan(0);
    });

    // Refresh failure retains previous valid data for the session
    mockGetSnapshot.mockRejectedValueOnce(new Error('Native query failed'));
    fireEvent.press(refreshBtn);

    await waitFor(() => {
      expect(screen.getByText('Device usage data could not be refreshed')).toBeTruthy();
    });
    expect(screen.getAllByText('3h 20m').length).toBeGreaterThan(0);

    screen.unmount();
  });

  it('renders Today immediately when ready while slower historical periods are still loading', async () => {
    mockGetPermissionState.mockResolvedValue({
      usageAccess: true,
      notificationAccess: true,
      android: true,
    });

    let resolve30Days: ((val: NativeAnalyticsSnapshot) => void) | null = null;
    mockGetSnapshot.mockImplementation((period: string) => {
      if (period === '30days') {
        return new Promise<NativeAnalyticsSnapshot>((resolve) => {
          resolve30Days = resolve;
        });
      }
      const mins = period === 'today' ? 45 : period === 'yesterday' ? 90 : 310;
      return Promise.resolve({
        android: true,
        usageAccess: true,
        notificationAccess: true,
        isHistoryPartial: false,
        current: makePeriod(period, mins, 5, period === 'today' ? 'Today' : period, `App ${period}`),
      });
    });

    const screen = render(<DeviceUsageAnalyticsScreen />);

    // Today renders immediately even though 30days has not resolved yet
    await waitFor(() => {
      expect(screen.getByText('Today Range')).toBeTruthy();
      expect(screen.getAllByText('45m').length).toBeGreaterThan(0);
    });

    // Switching to 30 Days before it finishes shows placeholder (not Today's data)
    fireEvent.press(screen.getByText('30 Days'));
    expect(screen.queryByText('Today Range')).toBeNull();
    expect(screen.queryByText('30 Days Range')).toBeNull();

    // Once 30 Days resolves, it populates immediately
    await act(async () => {
      resolve30Days?.({
        android: true,
        usageAccess: true,
        notificationAccess: true,
        isHistoryPartial: false,
        current: makePeriod('30days', 1200, 80, '30 Days', 'Study Sakha 30D'),
      });
    });

    await waitFor(() => {
      expect(screen.getByText('30 Days Range')).toBeTruthy();
      expect(screen.getAllByText('20h').length).toBeGreaterThan(0);
    });

    screen.unmount();
  });
});
