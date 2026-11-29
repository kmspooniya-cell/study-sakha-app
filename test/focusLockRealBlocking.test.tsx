import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { renderWithSSDS } from './ssdsTestUtils';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FOCUS_LOCK_STORAGE_KEY } from '../lib/focusLockSnapshot';

const mockGetInstalledApps = jest.fn<(...args: unknown[]) => Promise<unknown[]>>();
const mockGetBlockingStatus = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetUsageStats = jest.fn<(...args: unknown[]) => Promise<unknown[]>>();
const mockSetAppUsageLimits = jest.fn<(...args: unknown[]) => Promise<void>>(async () => undefined);
const mockGetAppUsageLimits = jest.fn<(...args: unknown[]) => Promise<Record<string, number>>>(async () => ({}));
const mockSuspendAppReminder = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockRequestEmergencyAccess = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockSetManualProtection = jest.fn<(...args: unknown[]) => Promise<void>>();
let mockManualProtectionEnabled = false;
const mockFocusLockStorage = new Map<string, string>();

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

jest.mock('@react-navigation/native', () => {
  const React = require('react');
  const navigation = { setParams: jest.fn() };
  return {
    useFocusEffect: (callback: () => void | (() => void)) => React.useEffect(callback, [callback]),
    useNavigation: () => navigation,
    useRoute: () => ({ params: {} }),
  };
});

jest.mock('expo-notifications', () => ({
  scheduleNotificationAsync: jest.fn(async () => 'notif-1'),
}));

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (key: string) => mockFocusLockStorage.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => {
    mockFocusLockStorage.set(key, value);
  }),
  removeItem: jest.fn(async (key: string) => {
    mockFocusLockStorage.delete(key);
  }),
}));

jest.mock('../components/Shell', () => ({
  Shell: ({ children }: { children: React.ReactNode }) => {
    const { View } = require('react-native');
    return <View testID="mock-shell">{children}</View>;
  },
}));

jest.mock('../lib/store', () => ({
  useStore: () => ({
    state: {
      user: { id: 'u1', name: 'Asha' },
      settings: { themeMode: 'light' },
      plannerScheduleItems: [],
    },
    dispatch: jest.fn(),
  }),
  dayKey: () => '2026-11-28',
  getUserScopedStorageKey: (base: string, userId?: string | null) => (userId ? `${base}:user:${userId}` : base),
}));

jest.mock('../lib/theme', () => ({
  useTheme: () => ({
    scheme: 'light',
    reduceMotion: true,
    colors: {
      bg: '#F8FAFC',
      surface: '#FFFFFF',
      surfaceAlt: '#F1F5F9',
      surfaceInteractive: '#E2E8F0',
      border: '#E2E8F0',
      borderSubtle: '#F1F5F9',
      text: '#0F172A',
      textSecondary: '#475569',
      textMuted: '#64748B',
      brandPrimary: '#4F46E5',
      selectedSurface: '#EEF2FF',
      focusRing: '#6366F1',
      success: '#059669',
      danger: '#E11D48',
      warning: '#D97706',
      teal: '#0D9488',
      purple: '#7C3AED',
      info: '#0284C7',
    },
  }),
}));

jest.mock('../lib/focusLockNative', () => ({
  focusLockNative: {
    getInstalledApps: (...args: unknown[]) => mockGetInstalledApps(...args),
    getBlockingStatus: (...args: unknown[]) => mockGetBlockingStatus(...args),
    setManualProtection: (...args: unknown[]) => mockSetManualProtection(...args),
    getUsageStats: (...args: unknown[]) => mockGetUsageStats(...args),
    getAppUsageLimits: (...args: unknown[]) => mockGetAppUsageLimits(...args),
    setAppUsageLimits: (...args: unknown[]) => mockSetAppUsageLimits(...args),
    suspendAppReminder: (...args: unknown[]) => mockSuspendAppReminder(...args),
    requestEmergencyAccess: (...args: unknown[]) => mockRequestEmergencyAccess(...args),
    peekPendingCompletions: jest.fn(async () => []),
    acknowledgePendingCompletions: jest.fn(async () => undefined),
  },
  subscribeFocusLockEvent: () => () => undefined,
}));

jest.mock('../lib/focusHistory', () => ({
  appendFocusHistory: jest.fn(async () => []),
}));

import FocusLockScreen from '../screens/FocusLockScreen';
import {
  computeSuspensionExpiryMs,
  formatUsageDuration,
  getRemainingLimitMs,
  isAppLimitExceeded,
} from '../lib/focusLockUsageLimits';

describe('Focus Lock Real Blocking, Usage Limits & Profiles Cleanup', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockManualProtectionEnabled = false;
    mockFocusLockStorage.clear();
    Platform.OS = 'android';
    mockGetInstalledApps.mockResolvedValue([
      { packageId: 'com.android.chrome', name: 'Chrome' },
      { packageId: 'com.instagram.android', name: 'Instagram' },
    ]);
    mockGetUsageStats.mockResolvedValue([
      { packageId: 'com.android.chrome', dailyMins: 5.5, usedMs: 330_000, launches: 4 },
    ]);
    mockGetBlockingStatus.mockImplementation(async () => ({
      available: true,
      accessibilityEnabled: true,
      usageAccessEnabled: true,
      exactAlarmEnabled: true,
      notificationsEnabled: true,
      batteryOptimizationIgnored: true,
      dndAccessEnabled: true,
      serviceRunning: true,
      manualProtectionEnabled: mockManualProtectionEnabled,
      manualBlockingActive: mockManualProtectionEnabled,
      activeSession: null,
      blockedAttemptsToday: 0,
    }));
    mockSetManualProtection.mockImplementation(async (...args) => {
      const config = args[0];
      if (config && typeof config === 'object' && 'enabled' in config && typeof config.enabled === 'boolean') {
        mockManualProtectionEnabled = config.enabled;
      }
    });
    mockSuspendAppReminder.mockResolvedValue({
      packageId: 'com.android.chrome',
      duration: 'rest_of_day',
      createdAtMs: Date.now(),
      suspendedUntilMs: Date.now() + 3600_000,
    });
  });

  it('computes per-app daily usage limit exceedance and temporary suspension expiry accurately', () => {
    const now = new Date(2026, 10, 28, 14, 30, 0, 0).getTime();
    expect(isAppLimitExceeded(5 * 60_000, 5, undefined, now)).toBe(true);
    expect(isAppLimitExceeded(4 * 60_000, 5, undefined, now)).toBe(false);
    expect(getRemainingLimitMs(5 * 60_000, 5)).toBe(0);
    expect(getRemainingLimitMs(3 * 60_000, 5)).toBe(120_000);
    expect(formatUsageDuration(125_000)).toBe('2m');

    const restOfDay = computeSuspensionExpiryMs('rest_of_day', now);
    const tillTomorrow = computeSuspensionExpiryMs('till_tomorrow', now);
    const sevenDays = computeSuspensionExpiryMs('7_days', now);

    expect(restOfDay).toBe(new Date(2026, 10, 29, 0, 0, 0, 0).getTime());
    expect(tillTomorrow).toBe(new Date(2026, 10, 30, 0, 0, 0, 0).getTime());
    expect(sevenDays).toBe(new Date(2026, 11, 5, 0, 0, 0, 0).getTime());
    expect(isAppLimitExceeded(10 * 60_000, 5, restOfDay, now)).toBe(false);
    expect(isAppLimitExceeded(10 * 60_000, 5, restOfDay, restOfDay + 1)).toBe(true);
  });

  it('verifies native Kotlin blocking, usage limits, intervention screen, and emergency pass contracts', () => {
    const nativeDir = path.join(process.cwd(), 'native', 'focus-lock', 'android', 'java', 'com', 'anonymous', 'agonpreview');
    const usageLimitsKt = fs.readFileSync(path.join(nativeDir, 'FocusLockUsageLimits.kt'), 'utf8');
    const serviceKt = fs.readFileSync(path.join(nativeDir, 'FocusLockAccessibilityService.kt'), 'utf8');
    const protectionSourcesKt = fs.readFileSync(path.join(nativeDir, 'FocusLockProtectionSources.kt'), 'utf8');
    const activityKt = fs.readFileSync(path.join(nativeDir, 'FocusLockBlockingActivity.kt'), 'utf8');
    const alarmKt = fs.readFileSync(path.join(nativeDir, 'FocusLockAlarm.kt'), 'utf8');
    const pluginJs = fs.readFileSync(path.join(process.cwd(), 'plugins', 'withFocusLock.js'), 'utf8');

    expect(pluginJs).toContain("'FocusLockUsageLimits.kt'");
    expect(pluginJs).toContain("'android:launchMode': 'singleInstance'");
    expect(pluginJs).toContain("'android:taskAffinity': ''");
    expect(usageLimitsKt).toContain('queryEvents(');
    expect(usageLimitsKt).toContain('resumedClasses');
    expect(usageLimitsKt).toContain('forceRefresh: Boolean = true');
    expect(usageLimitsKt).toContain('computeSuspensionExpiryMs');
    expect(usageLimitsKt).toContain('grantEmergencyPass');
    expect(usageLimitsKt).toContain('requiresPinForEmergency');

    expect(serviceKt).toContain('allowedPackageIds');
    expect(serviceKt).toContain('syncCachesFromPrefs()');
    expect(serviceKt).toContain('refreshLimitsAndRecheck()');
    expect(serviceKt).toContain('currentForegroundBaseUsedMs + liveDelta');
    expect(serviceKt).toContain('isHomeLauncherPackage');
    expect(serviceKt).toContain('mainHandler.postDelayed(limitCheckRunnable, BURST_DEBOUNCE_MS)');
    expect(serviceKt).toContain('FocusLockUsageLimits.isPackageUnderEmergencyPass');
    expect(serviceKt).toContain('reason = "usage_limit"');
    expect(serviceKt).toContain('FocusLockProtectionSources.isPackageBlockedByManual(this, packageId, activeUserId)');
    expect(serviceKt).toContain('recheckForegroundOnEmergencyExpiry');
    expect(serviceKt).toContain('evaluatePackage(pkg, isTimerTick = true, forceUsageRefresh = false)');
    expect(serviceKt).toContain('BlockingActivity visibility was not acknowledged');
    expect(serviceKt).toContain('acknowledgeBlockingActivityVisible');

    expect(activityKt).toContain('DAILY LIMIT EXCEEDED');
    expect(activityKt).toContain('isPackageBlockedBySession');
    expect(activityKt).toContain('isPackageBlockedByUsageLimit');
    expect(activityKt).toContain('effectiveReason');
    expect(activityKt).toContain('Close App');
    expect(activityKt).toContain('Rest of the day');
    expect(activityKt).toContain('Till tomorrow');
    expect(activityKt).toContain('7 days');
    expect(activityKt).toContain('if (authorized && targetPackageId.isNotBlank())');
    const manualPolicyStart = protectionSourcesKt.indexOf('fun isPackageBlockedByManual');
    const manualPolicyEnd = protectionSourcesKt.indexOf('fun isPackageBlockedBySchedule', manualPolicyStart);
    const manualPolicy = protectionSourcesKt.slice(manualPolicyStart, manualPolicyEnd);
    expect(manualPolicy).toContain('manualEnabled(context, userId)');
    expect(manualPolicy).not.toContain('SESSION_KEY');
    expect(protectionSourcesKt).toContain('.putString(MANUAL_KEY, source.toString())');

    const moduleKt = fs.readFileSync(path.join(nativeDir, 'FocusLockModule.kt'), 'utf8');
    expect(moduleKt).toContain('FocusLockAccessibilityService.instance?.refreshLimitsAndRecheck()');
    const stopSessionStart = moduleKt.indexOf('fun stopBlockingSession');
    const stopSessionEnd = moduleKt.indexOf('fun pauseBlockingSession', stopSessionStart);
    const stopSession = moduleKt.slice(stopSessionStart, stopSessionEnd);
    expect(stopSession).toContain('current.putString("status", "stopped")');
    expect(stopSession).not.toContain('MANUAL_KEY');

    expect(alarmKt).toContain('FOCUS_LOCK_EMERGENCY_EXPIRED');
    expect(alarmKt).toContain('scheduleEmergencyExpiry');
  });

  it('does not overwrite native app limits before nativeLimitsHydrated resolves', async () => {
    mockGetInstalledApps.mockResolvedValue([
      { packageId: 'com.android.chrome', name: 'Chrome' },
    ]);
    const mockReadNativeLimits = jest.fn(async () => ({ 'com.android.chrome': 5 }));
    const { focusLockNative } = require('../lib/focusLockNative');
    const prevGetLimits = focusLockNative.getAppUsageLimits;
    const prevGetSusp = focusLockNative.getReminderSuspensions;
    const prevGetEmg = focusLockNative.getEmergencyAccessState;
    focusLockNative.getAppUsageLimits = mockReadNativeLimits;
    focusLockNative.getReminderSuspensions = jest.fn(async () => ({}));
    focusLockNative.getEmergencyAccessState = jest.fn(async () => null);

    try {
      const view = renderWithSSDS(<FocusLockScreen />);
      await waitFor(() => expect(mockReadNativeLimits).toHaveBeenCalled());
      await waitFor(() => expect(mockSetAppUsageLimits).toHaveBeenCalledWith({ 'com.android.chrome': 5 }, 'u1'));
      expect(mockSetAppUsageLimits).not.toHaveBeenCalledWith({});
      view.unmount();
    } finally {
      focusLockNative.getAppUsageLimits = prevGetLimits;
      focusLockNative.getReminderSuspensions = prevGetSusp;
      focusLockNative.getEmergencyAccessState = prevGetEmg;
    }
  });

  it('saves profiles and enables persistent native blocking without a Focus Session', async () => {
    const view = renderWithSSDS(<FocusLockScreen />);
    await waitFor(() => expect(mockGetInstalledApps).toHaveBeenCalled());

    expect(view.queryByText('Duplicate')).toBeNull();
    expect(view.queryByText('Save Focus Profile')).toBeNull();
    const saveButton = view.getByTestId('focus-lock-save-settings');
    await waitFor(() => expect(saveButton.props.disabled).not.toBe(true));

    fireEvent.press(saveButton);
    await waitFor(() => expect(mockSetManualProtection).toHaveBeenLastCalledWith(expect.objectContaining({
      enabled: false,
      packageIds: [],
    })));
    expect(view.queryByText('Save Focus Profile')).toBeNull();

    // Saving a selected app persists it and enables the native manual source.
    fireEvent.press(view.getByText('App Selection'));
    fireEvent.press(view.getByText('Chrome'));
    const backButtons = view.UNSAFE_getAllByType(require('react-native').TouchableOpacity);
    await act(async () => {
      fireEvent.press(backButtons[0]);
    });

    await waitFor(() => expect(view.getByTestId('focus-lock-save-settings').props.disabled).not.toBe(true));
    fireEvent.press(view.getByTestId('focus-lock-save-settings'));
    await waitFor(() => expect(mockSetManualProtection).toHaveBeenLastCalledWith(expect.objectContaining({
      enabled: true,
      strategy: 'block',
      packageIds: ['com.android.chrome'],
    })));
    await waitFor(() => expect(AsyncStorage.setItem).toHaveBeenCalledWith(
      `${FOCUS_LOCK_STORAGE_KEY}:user:u1`,
      expect.stringContaining('"selectedAppIds":["com.android.chrome"]'),
    ));
    expect(view.queryByText('Save Focus Profile')).toBeNull();
    expect(view.queryByText('Duplicate')).toBeNull();
    expect(view.getByText('Quick Lock (1)')).toBeTruthy();

    view.unmount();
    const restoredView = renderWithSSDS(<FocusLockScreen />);
    await waitFor(() => expect(restoredView.getByText('Quick Lock (1)')).toBeTruthy());
    expect(restoredView.getByText('Manual protection: actively blocking')).toBeTruthy();

    fireEvent.press(restoredView.getByRole('switch', { name: 'Manual protection' }));
    await waitFor(() => expect(mockSetManualProtection).toHaveBeenLastCalledWith(expect.objectContaining({
      enabled: false,
      packageIds: ['com.android.chrome'],
    })));
  });

  it('allows setting per-app daily usage limits and temporary reminder suspension', async () => {
    const view = renderWithSSDS(<FocusLockScreen />);
    await waitFor(() => expect(mockGetInstalledApps).toHaveBeenCalled());

    fireEvent.press(view.getByText('App Selection'));
    const limitButtons = view.getAllByText('Set Daily Limit');
    fireEvent.press(limitButtons[0]);

    await waitFor(() => expect(view.getByText('Daily Limit: 5m')).toBeTruthy());
    await waitFor(() => expect(mockSetAppUsageLimits).toHaveBeenCalledWith({ 'com.android.chrome': 5 }, 'u1'));

    fireEvent.press(view.getByText('Turn Off Reminder'));
    expect(view.getByText('Rest of the day')).toBeTruthy();
    expect(view.getByText('Till tomorrow')).toBeTruthy();
    expect(view.getByText('7 days')).toBeTruthy();

    await act(async () => {
      fireEvent.press(view.getByText('Rest of the day'));
    });
    expect(mockSuspendAppReminder).toHaveBeenCalledWith('com.android.chrome', 'rest_of_day');
  });

  it('imports org.json.JSONObject and org.json.JSONArray in FocusLockBlockingActivity.kt and handles null/empty/multiple packages safely', () => {
    const blockingKt = fs.readFileSync(
      path.join(process.cwd(), 'native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockBlockingActivity.kt'),
      'utf8',
    );
    expect(blockingKt).toContain('import org.json.JSONArray');
    expect(blockingKt).toContain('import org.json.JSONObject');
    expect(blockingKt).toContain('private fun isPackageBlockedBySession(session: JSONObject?): Boolean');
    expect(blockingKt).toContain('private fun containsPackage(array: JSONArray?, packageId: String): Boolean');
    expect(blockingKt).toContain('if (array.isNull(i)) continue');
    expect(blockingKt).toContain('array.optString(i, "").trim()');
  });

  it('handles multiple selected applications and null/malformed usage limit inputs without disabling enforcement', async () => {
    expect(isAppLimitExceeded(0, 5)).toBe(false);
    expect(isAppLimitExceeded(300_000, 5)).toBe(true);
    expect(getRemainingLimitMs(-1000, 5)).toBe(300_000);
    expect(getRemainingLimitMs(120_000, 0)).toBe(0);

    mockGetInstalledApps.mockResolvedValue([
      { packageId: 'com.android.chrome', name: 'Chrome' },
      { packageId: 'com.instagram.android', name: 'Instagram' },
    ]);

    const view = renderWithSSDS(<FocusLockScreen />);
    await waitFor(() => expect(mockGetInstalledApps).toHaveBeenCalled());

    fireEvent.press(view.getByText('App Selection'));
    fireEvent.press(view.getByText('Chrome'));
    fireEvent.press(view.getByText('Instagram'));

    const backButtons = view.UNSAFE_getAllByType(require('react-native').TouchableOpacity);
    await act(async () => {
      fireEvent.press(backButtons[0]);
    });

    await waitFor(() => expect(view.getByTestId('focus-lock-save-settings').props.disabled).not.toBe(true));
    fireEvent.press(view.getByTestId('focus-lock-save-settings'));
    await waitFor(() => expect(view.getByText('Quick Lock (2)')).toBeTruthy());
  });
});
