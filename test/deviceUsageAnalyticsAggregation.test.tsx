import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { NativeAnalyticsApp, NativeAnalyticsPeriod, NativeAnalyticsSnapshot } from '../src/services/deviceUsageAnalytics';

const mockAsyncStorageStore = new Map<string, string>();

const mockGetPermissionState = jest.fn<() => Promise<{ usageAccess: boolean; notificationAccess: boolean; android: boolean }>>();
const mockGetSnapshot = jest.fn<(period: string) => Promise<NativeAnalyticsSnapshot>>();

jest.mock('@react-navigation/native', () => {
  const ReactActual = require('react');
  return {
    useFocusEffect: (callback: () => void | (() => void)) => {
      ReactActual.useEffect(() => {
        const cleanup = callback();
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
      user: { id: 'u-agg-1', name: 'Asha' },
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

function makeApp(
  id: string,
  name: string,
  category: string,
  mins: number,
  notifs: number,
  prevMins: number
): NativeAnalyticsApp {
  return {
    id,
    name,
    category,
    restrictedInFocus: false,
    peakWindow: 'Morning',
    weeklyMins: [0, 0, 0, 0, 0, 0, mins],
    weeklyNotifs: [0, 0, 0, 0, 0, 0, notifs],
    iconBase64: '',
    mins,
    notifs,
    prevMins,
  };
}

function buildPeriod(
  label: string,
  dateRange: string,
  daysCount: number,
  prevTotalMins: number,
  apps: NativeAnalyticsApp[]
): NativeAnalyticsPeriod {
  const totalMins = apps.reduce((sum, a) => sum + a.mins, 0);
  return {
    label,
    dateRange,
    prevLabel: `previous ${daysCount} days`,
    prevMetricLabel: `Prev ${daysCount} Days`,
    daysCount,
    appsUsedCount: apps.filter((a) => a.mins > 0).length,
    prevTotalMins,
    dailyAvgMins: totalMins / daysCount,
    activeHours: totalMins / 60,
    barTitle: `${label} Screen Time`,
    barSubtitle: 'Daily usage',
    barLabels: ['D1', 'D2'],
    barValues: [Math.floor(totalMins / 2), totalMins - Math.floor(totalMins / 2)],
    peakPeriodName: 'D1',
    notifTrendLabels: ['D1', 'D2'],
    notifTrendValues: [10, 5],
    device: {
      supported: true,
      unlocks: daysCount * 15,
      unlockDelta: '+3 vs previous',
      sessions: daysCount * 10,
      avgSession: 'Avg 6m 00s',
      firstActivity: '7:30 AM',
      lastActivity: '10:15 PM',
      trendLabels: ['D1', 'D2'],
      trendValues: [5, 10],
    },
    focus: {
      sessions: 0,
      focusMins: 0,
      distractionChangePct: 0,
      compLabels: ['D1', 'D2'],
      inFocusSeries: [0, 0],
      outsideSeries: [0, 0],
    },
    apps,
  };
}

describe('DeviceUsageAnalyticsScreen dynamic categories, 7d vs 30d separation, and aggregation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAsyncStorageStore.clear();
    clearDeviceUsageAnalyticsMemoryCache();
  });

  it('renders distinct 7-day and 30-day totals, date ranges, and dynamic multi-category breakdowns without omitting unknown categories', async () => {
    const todayApps: NativeAnalyticsApp[] = [
      makeApp('com.study.sakha', 'Study Sakha', 'Education', 60, 4, 45),
      makeApp('com.notion.id', 'Notion', 'Productivity', 40, 2, 30),
      makeApp('com.whatsapp', 'WhatsApp', 'Communication', 30, 15, 25),
      makeApp('com.instagram.android', 'Instagram', 'Social', 25, 8, 30),
      makeApp('com.google.android.youtube', 'YouTube', 'Entertainment', 20, 3, 15),
      makeApp('com.pubg.imobile', 'BGMI', 'Games', 15, 0, 10),
      makeApp('com.phonepe.app', 'PhonePe', 'Finance', 10, 2, 5),
      makeApp('com.strava', 'Strava', 'Health', 10, 1, 5),
      makeApp('com.amazon.mShop', 'Amazon', 'Lifestyle', 10, 2, 10),
      makeApp('com.android.calculator2', 'Calculator', 'Utilities', 10, 0, 5),
      makeApp('com.github.android', 'GitHub', 'Tools', 10, 1, 5),
      makeApp('com.vendor.custom', 'VendorApp', 'CustomVendorCat', 10, 1, 5),
      makeApp('com.unknown.app', 'UnknownApp', 'Uncategorized', 10, 1, 5),
      makeApp('com.zero.usage', 'ZeroApp', 'Finance', 0, 0, 0),
    ];

    const sevenDayApps: NativeAnalyticsApp[] = [
      makeApp('com.study.sakha', 'Study Sakha', 'Education', 180, 12, 150),
      makeApp('com.instagram.android', 'Instagram', 'Social', 127, 40, 100),
    ]; // 307m = 5h 07m

    const thirtyDayApps: NativeAnalyticsApp[] = [
      makeApp('com.study.sakha', 'Study Sakha', 'Education', 900, 50, 800),
      makeApp('com.instagram.android', 'Instagram', 'Social', 420, 120, 500),
      makeApp('com.whatsapp', 'WhatsApp', 'Communication', 300, 90, 280),
    ]; // 1620m = 27h

    mockGetPermissionState.mockResolvedValue({
      usageAccess: true,
      notificationAccess: true,
      android: true,
    });

    mockGetSnapshot.mockImplementation(async (period: string) => {
      const map: Record<string, NativeAnalyticsPeriod> = {
        today: buildPeriod('Today', 'Thu, Dec 24, 2026', 1, 195, todayApps),
        yesterday: buildPeriod('Yesterday', 'Wed, Dec 23, 2026', 1, 180, [
          makeApp('com.study.sakha', 'Study Sakha', 'Education', 90, 3, 80),
        ]),
        '7days': buildPeriod('7 Days', 'Dec 18 – Dec 24, 2026', 7, 250, sevenDayApps),
        '30days': buildPeriod('30 Days', 'Nov 25 – Dec 24, 2026', 30, 1580, thirtyDayApps),
      };
      return {
        android: true,
        usageAccess: true,
        notificationAccess: true,
        isHistoryPartial: false,
        current: map[period],
      };
    });

    const screen = render(<DeviceUsageAnalyticsScreen />);

    // Today total = 60+40+30+25+20+15+10*7 = 260m = 4h 20m
    await waitFor(() => {
      expect(screen.getByText('Thu, Dec 24, 2026')).toBeTruthy();
      expect(screen.getAllByText('4h 20m').length).toBeGreaterThan(0);
    });

    // Dynamic categories present in Today's dataset are all rendered in Usage Distribution
    for (const cat of [
      'Education',
      'Productivity',
      'Communication',
      'Social',
      'Entertainment',
      'Games',
      'Finance',
      'Health',
      'Lifestyle',
      'Utilities',
      'Tools',
      'CustomVendorCat',
      'Other',
    ]) {
      expect(screen.getByText(cat)).toBeTruthy();
    }

    // Apps mode excludes ZeroApp from donut legend
    const appsButtons = screen.getAllByText('Apps');
    fireEvent.press(appsButtons[appsButtons.length - 1]);
    expect(screen.queryByText('ZeroApp')).toBeNull();
    fireEvent.press(screen.getByText('Category'));

    // Switch to 7 Days: 5h 07m and Dec 18 – Dec 24, 2026
    fireEvent.press(screen.getByText('7 Days'));
    await waitFor(() => {
      expect(screen.getByText('Dec 18 – Dec 24, 2026')).toBeTruthy();
      expect(screen.getAllByText('5h 07m').length).toBeGreaterThan(0);
    });

    // Switch to 30 Days: 27h and Nov 25 – Dec 24, 2026 (strictly distinct from 7 Days)
    fireEvent.press(screen.getByText('30 Days'));
    await waitFor(() => {
      expect(screen.getByText('Nov 25 – Dec 24, 2026')).toBeTruthy();
      expect(screen.getAllByText('27h').length).toBeGreaterThan(0);
    });

    screen.unmount();
  }, 15000);
});
