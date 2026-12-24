import { NativeModules, Platform } from 'react-native';

export type NativeCategoryName =
  | 'Education'
  | 'Productivity'
  | 'Communication'
  | 'Social'
  | 'Entertainment'
  | 'Social & Entertainment'
  | 'Games'
  | 'Utilities'
  | 'Lifestyle'
  | 'Finance'
  | 'Health'
  | 'Tools'
  | 'Other'
  | (string & {});

export type NativeAnalyticsApp = {
  id: string;
  name: string;
  category: NativeCategoryName;
  restrictedInFocus: boolean;
  peakWindow: string;
  weeklyMins: number[];
  weeklyNotifs: number[];
  iconBase64?: string;
  mins: number;
  notifs: number;
  prevMins: number;
};

export type NativeAnalyticsPeriod = {
  label: string;
  dateRange: string;
  prevLabel: string;
  prevMetricLabel: string;
  daysCount: number;
  appsUsedCount: number;
  prevTotalMins: number;
  dailyAvgMins: number;
  activeHours: number;
  barTitle: string;
  barSubtitle: string;
  barLabels: string[];
  barValues: number[];
  peakPeriodName: string;
  notifTrendLabels: string[];
  notifTrendValues: number[];
  device: {
    supported: boolean;
    unlocks: number;
    unlockDelta: string;
    sessions: number;
    avgSession: string;
    firstActivity: string;
    lastActivity: string;
    trendLabels: string[];
    trendValues: number[];
  };
  focus: {
    sessions: number;
    focusMins: number;
    distractionChangePct: number;
    compLabels: string[];
    inFocusSeries: number[];
    outsideSeries: number[];
  };
  apps: NativeAnalyticsApp[];
};

export type NativeAnalyticsSnapshot = {
  android?: boolean;
  usageAccess: boolean;
  notificationAccess: boolean;
  isHistoryPartial?: boolean;
  current?: NativeAnalyticsPeriod;
  previousTotalMins?: number;
};

type DeviceUsageAnalyticsNativeModule = {
  getPermissionState(): Promise<{ usageAccess: boolean; notificationAccess: boolean; android: boolean }>;
  getAnalyticsSnapshot(period: string): Promise<NativeAnalyticsSnapshot>;
  openUsageAccessSettings(): Promise<void>;
  openNotificationAccessSettings(): Promise<void>;
};

const native = NativeModules.StudySakhaDeviceUsageAnalytics as DeviceUsageAnalyticsNativeModule | undefined;

export const deviceUsageAnalytics = {
  isAvailable: Platform.OS === 'android' && Boolean(native),
  getPermissionState: async () => native?.getPermissionState() ?? { usageAccess: false, notificationAccess: false, android: false },
  getSnapshot: async (period: string): Promise<NativeAnalyticsSnapshot> => native?.getAnalyticsSnapshot(period) ?? {
    android: false,
    usageAccess: false,
    notificationAccess: false,
  },
  openUsageAccessSettings: async () => {
    await native?.openUsageAccessSettings();
  },
  openNotificationAccessSettings: async () => {
    await native?.openNotificationAccessSettings();
  },
};
