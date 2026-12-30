import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, fireEvent, waitFor, within } from '@testing-library/react-native';
import { renderWithSSDS } from './ssdsTestUtils';
import { afterAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Platform } from 'react-native';

const mockDispatch = jest.fn();
const mockSecureStore = new Map<string, string>();
const mockAsyncStorage = new Map<string, string>();
const mockStartBlockingSession = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockStopBlockingSession = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetInstalledApps = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetBlockingStatus = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetUsageStats = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockSetManualProtection = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockConsumePendingCompletions = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockAppendFocusHistory = jest.fn<(...args: unknown[]) => Promise<unknown[]>>(async () => []);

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

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
  getItemAsync: jest.fn(async (key: string) => mockSecureStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStore.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureStore.delete(key);
  }),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (key: string) => mockAsyncStorage.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => {
    mockAsyncStorage.set(key, value);
  }),
  removeItem: jest.fn(async (key: string) => {
    mockAsyncStorage.delete(key);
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
    },
    dispatch: mockDispatch,
  }),
  dayKey: () => '2026-11-27',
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
    getUsageStats: (...args: unknown[]) => mockGetUsageStats(...args),
    setManualProtection: (...args: unknown[]) => mockSetManualProtection(...args),
    startBlockingSession: (...args: unknown[]) => mockStartBlockingSession(...args),
    stopBlockingSession: (...args: unknown[]) => mockStopBlockingSession(...args),
    consumePendingCompletions: (...args: unknown[]) => mockConsumePendingCompletions(...args),
  },
  subscribeFocusLockEvent: () => () => undefined,
}));

jest.mock('../lib/focusHistory', () => ({
  appendFocusHistory: (...args: unknown[]) => mockAppendFocusHistory(...args),
}));

import FocusLockScreen, {
  resolveBlockedPackages,
  type InstalledApp,
} from '../screens/FocusLockScreen';
import { FOCUS_LOCK_STORAGE_KEY } from '../lib/focusLockSnapshot';
import { clearExitPin, loadExitPin, saveExitPin, verifyExitPin } from '../lib/focusLockPin';

const SAMPLE_APPS: InstalledApp[] = [
  {
    id: 'com.instagram.android',
    name: 'Instagram',
    pkg: 'com.instagram.android',
    category: 'Installed Apps',
    dailyMins: 45,
    recent: true,
    distracting: true,
    gradientColors: ['#4F46E5', '#0EA5E9'],
    short: 'IN',
  },
  {
    id: 'com.google.android.youtube',
    name: 'YouTube',
    pkg: 'com.google.android.youtube',
    category: 'Installed Apps',
    dailyMins: 60,
    recent: true,
    distracting: true,
    gradientColors: ['#4F46E5', '#0EA5E9'],
    short: 'YO',
  },
  {
    id: 'com.ichi2.anki',
    name: 'AnkiDroid',
    pkg: 'com.ichi2.anki',
    category: 'Installed Apps',
    dailyMins: 20,
    recent: true,
    distracting: false,
    gradientColors: ['#4F46E5', '#0EA5E9'],
    short: 'AN',
  },
];

describe('Focus Lock P0 Critical Fixes', () => {
  const originalPlatform = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    mockSecureStore.clear();
    mockAsyncStorage.clear();
    Platform.OS = 'android';
    mockGetInstalledApps.mockResolvedValue([
      { packageId: 'com.instagram.android', name: 'Instagram' },
      { packageId: 'com.google.android.youtube', name: 'YouTube' },
      { packageId: 'com.ichi2.anki', name: 'AnkiDroid' },
    ]);
    mockGetUsageStats.mockResolvedValue([]);
    mockGetBlockingStatus.mockResolvedValue({
      available: true,
      accessibilityEnabled: true,
      usageAccessEnabled: true,
      serviceRunning: true,
      activeSession: null,
      blockedAttemptsToday: 0,
      manualProtectionEnabled: false,
    });
    mockSetManualProtection.mockImplementation(async (...args: unknown[]) => {
      const { enabled } = args[0] as { enabled: boolean };
      mockGetBlockingStatus.mockResolvedValue({
        available: true,
        accessibilityEnabled: true,
        usageAccessEnabled: true,
        serviceRunning: true,
        activeSession: null,
        blockedAttemptsToday: 0,
        manualProtectionEnabled: enabled,
        manualBlockingActive: enabled,
      });
    });
    mockStartBlockingSession.mockResolvedValue({
      id: 'session-1',
      userId: 'u1',
      startedAt: Date.now(),
      endsAt: Date.now() + 50 * 60 * 1000,
      packageIds: [],
      status: 'active',
    });
    mockStopBlockingSession.mockResolvedValue(null);
    mockConsumePendingCompletions.mockResolvedValue([]);
  });

  afterAll(() => {
    Platform.OS = originalPlatform;
  });

  it('resolves Blocklist vs Allowlist packages accurately', () => {
    expect(resolveBlockedPackages(SAMPLE_APPS, ['com.instagram.android'], 'block')).toEqual([
      'com.instagram.android',
    ]);
    expect(resolveBlockedPackages(SAMPLE_APPS, ['com.ichi2.anki'], 'allow')).toEqual([
      'com.instagram.android',
      'com.google.android.youtube',
    ]);
  });

  it('distinguishes Android permission enabled from a disconnected monitoring service', async () => {
    mockGetBlockingStatus.mockResolvedValue({
      available: true,
      accessibilityPermissionGranted: true,
      accessibilityEnabled: true,
      usageAccessEnabled: true,
      serviceRunning: false,
      activeSession: null,
    });
    const view = renderWithSSDS(<FocusLockScreen />);
    await waitFor(() => expect(mockGetBlockingStatus).toHaveBeenCalled());
    await waitFor(() => expect(view.getByText('Android Protection Readiness')).toBeTruthy());
    expect(view.queryByTestId('focus-lock-start-button')).toBeNull();
    expect(mockStartBlockingSession).not.toHaveBeenCalled();
  });

  it('ignores legacy Focus Lock session timer snapshots', async () => {
    mockAsyncStorage.set('study-sakha-focus-lock-v2:user:u1', JSON.stringify({
      sessionState: 'active_focus',
      sessionStartTime: new Date().toISOString(),
      totalSessionSecs: 3000,
      remainingSecs: 2500,
    }));
    const view = renderWithSSDS(<FocusLockScreen />);
    await waitFor(() => expect(mockGetBlockingStatus).toHaveBeenCalled());
    await waitFor(() => expect(view.queryByText('Focus Lock session active')).toBeNull());
    expect(mockStartBlockingSession).not.toHaveBeenCalled();
    expect(mockStopBlockingSession).not.toHaveBeenCalled();
  });

  it('does not present a native session as active when monitoring is disconnected', async () => {
    const now = Date.now();
    mockGetBlockingStatus.mockResolvedValue({
      available: true,
      accessibilityPermissionGranted: true,
      accessibilityEnabled: true,
      usageAccessEnabled: true,
      serviceRunning: false,
      activeSession: {
        id: 'session-disconnected',
        userId: 'u1',
        startedAt: now,
        endsAt: now + 60_000,
        packageIds: ['com.instagram.android'],
        status: 'active',
      },
    });
    const view = renderWithSSDS(<FocusLockScreen />);
    await waitFor(() => expect(view.getByText('Android Protection Readiness')).toBeTruthy());
    expect(view.queryByText('Shield Active')).toBeNull();
  });

  it('keeps Focus Lock focused on protection management instead of session controls', async () => {
    const view = renderWithSSDS(<FocusLockScreen />);
    await waitFor(() => expect(mockGetInstalledApps).toHaveBeenCalled());
    expect(view.queryByText('Manual protection')).toBeNull();
    expect(view.queryByText('Scheduled protection')).toBeNull();
    expect(view.getByText('Lock Mode & Strictness')).toBeTruthy();
    expect(view.getByText('App Selection')).toBeTruthy();
    expect(view.queryByText('Open Focus Centre')).toBeNull();
    expect(view.queryByTestId('focus-lock-save-settings')).toBeNull();
    expect(view.queryByText('Start Focus Session')).toBeNull();
    expect(view.queryByText('Complete Session')).toBeNull();
    expect(view.queryByText('Take Break')).toBeNull();
    const source = fs.readFileSync(path.resolve(__dirname, '../screens/FocusLockScreen.tsx'), 'utf8');
    expect(source).not.toContain('startBlockingSession');
    expect(source).not.toContain('pauseBlockingSession');
    expect(source).not.toContain('stopBlockingSession');
    expect(view.queryByText('Complete Session')).toBeNull();
  });

  it('uses app filters without changing independent app access states', async () => {
    mockAsyncStorage.set(`${FOCUS_LOCK_STORAGE_KEY}:user:u1`, JSON.stringify({
      selectedAppIds: ['com.instagram.android'],
      appStrategy: 'block',
    }));
    const view = renderWithSSDS(<FocusLockScreen />);
    await waitFor(() => expect(view.getByText('App Selection')).toBeTruthy());
    fireEvent.press(view.getByText('App Selection'));
    await waitFor(() => expect(view.getByText('Instagram')).toBeTruthy());

    expect(within(view.getByTestId('app-row-com.instagram.android')).getByText('Blocked', { exact: true })).toBeTruthy();
    expect(within(view.getByTestId('app-row-com.google.android.youtube')).getByText('Allowed', { exact: true })).toBeTruthy();
    expect(within(view.getByTestId('app-row-com.ichi2.anki')).getByText('Allowed', { exact: true })).toBeTruthy();
    expect(view.getAllByRole('tab')).toHaveLength(2);
    expect(view.getByRole('tab', { name: 'Normal Mode' })).toBeTruthy();
    expect(view.getByRole('tab', { name: 'Focus Mode' })).toBeTruthy();
    expect(view.queryByRole('tab', { name: 'All' })).toBeNull();
    expect(view.queryByRole('tab', { name: 'Blocked / Not Allowed' })).toBeNull();
    expect(view.queryByRole('tab', { name: 'Allowed' })).toBeNull();
    expect(view.queryByText('Select All')).toBeNull();
    expect(view.queryByText('Clear')).toBeNull();
    expect(view.queryByText(/^Blocklist \(/)).toBeNull();
    expect(view.queryByText(/^Allowed Apps \(/)).toBeNull();

    // Toggling YouTube in Normal Mode updates only normalBlockedApps
    fireEvent.press(view.getByText('YouTube'));
    expect(within(view.getByTestId('app-row-com.instagram.android')).getByText('Blocked', { exact: true })).toBeTruthy();
    expect(within(view.getByTestId('app-row-com.google.android.youtube')).getByText('Blocked', { exact: true })).toBeTruthy();
    expect(within(view.getByTestId('app-row-com.ichi2.anki')).getByText('Allowed', { exact: true })).toBeTruthy();

    // Focus Mode remains completely independent (empty allowlist -> all 3 Blocked)
    fireEvent.press(view.getByRole('tab', { name: 'Focus Mode' }));
    expect(within(view.getByTestId('app-row-com.instagram.android')).getByText('Blocked', { exact: true })).toBeTruthy();
    expect(within(view.getByTestId('app-row-com.google.android.youtube')).getByText('Blocked', { exact: true })).toBeTruthy();
    expect(within(view.getByTestId('app-row-com.ichi2.anki')).getByText('Blocked', { exact: true })).toBeTruthy();
    // The filter chip remains visible; app-row assertions above verify each
    // app's actual status independently from the chip label.
    expect(view.getByText('Allowed', { exact: true })).toBeTruthy();

    await waitFor(() => expect(mockAsyncStorage.get(`${FOCUS_LOCK_STORAGE_KEY}:user:u1`))
      .toContain('"normalBlockedApps":["com.instagram.android","com.google.android.youtube"]'));
  });

  it('enables manual native protection without starting a Focus Session', async () => {
    mockAsyncStorage.set('study-sakha-focus-lock-v2:user:u1', JSON.stringify({
      selectedAppIds: ['com.instagram.android'],
      appStrategy: 'block',
    }));
    const view = renderWithSSDS(<FocusLockScreen />);

    await waitFor(() => expect(view.getByText(/1 blocked • \d+ focus allowed/)).toBeTruthy());
    fireEvent.press(view.getByText('App Selection'));
    fireEvent.press(view.getByText('Instagram'));

    await waitFor(() => expect(mockSetManualProtection).toHaveBeenCalledWith({
      userId: 'u1',
      enabled: true,
      strategy: 'block',
      packageIds: ['com.instagram.android'],
      allowedPackageIds: undefined,
    }));
    expect(mockStartBlockingSession).not.toHaveBeenCalled();
    expect(view.queryByRole('switch', { name: 'Manual protection' })).toBeNull();
  });

  it('handles Exit PIN setup, validation, empty PIN rejection, and recovery reset', async () => {
    expect(await loadExitPin('u1')).toBeNull();
    expect(await verifyExitPin('', 'u1')).toBe(false);
    expect(await saveExitPin('', 'u1')).toBe(false);
    expect(await saveExitPin('12ab', 'u1')).toBe(false);

    expect(await saveExitPin('4829', 'u1')).toBe(true);
    expect(await loadExitPin('u1')).toBe('4829');
    expect(await verifyExitPin('0000', 'u1')).toBe(false);
    expect(await verifyExitPin('4829', 'u1')).toBe(true);

    await clearExitPin('u1');
    expect(await loadExitPin('u1')).toBeNull();
    expect(await verifyExitPin('4829', 'u1')).toBe(false);

    const view = renderWithSSDS(<FocusLockScreen />);
    await waitFor(() => expect(view.getByText('Lock Mode & Strictness')).toBeTruthy());
    fireEvent.press(view.getByText('Lock Mode & Strictness'));
    await waitFor(() => expect(view.getByText('Safeguards & Friction')).toBeTruthy());
    expect(view.getByText('PIN protection (Not configured)')).toBeTruthy();
  });

  it('does not consume Focus Centre completions or credit study time', async () => {
    const view = renderWithSSDS(<FocusLockScreen />);
    await waitFor(() => expect(mockGetInstalledApps).toHaveBeenCalled());
    expect(mockConsumePendingCompletions).not.toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'recordFocusStudy' }));
    expect(mockDispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'upsertFocusHistory' }));
    view.unmount();
  });

  it('verifies native Kotlin clock-change, monotonic timing, and pending completion invariants', () => {
    const nativeDir = path.resolve(__dirname, '../native/focus-lock/android/java/com/anonymous/agonpreview');
    const timingKt = fs.readFileSync(path.join(nativeDir, 'FocusLockSessionTiming.kt'), 'utf8');
    const alarmKt = fs.readFileSync(path.join(nativeDir, 'FocusLockAlarm.kt'), 'utf8');
    const bootKt = fs.readFileSync(path.join(nativeDir, 'FocusLockBootReceiver.kt'), 'utf8');
    const serviceKt = fs.readFileSync(path.join(nativeDir, 'FocusLockAccessibilityService.kt'), 'utf8');
    const moduleKt = fs.readFileSync(path.join(nativeDir, 'FocusLockModule.kt'), 'utf8');
    const blockingActivityKt = fs.readFileSync(path.join(nativeDir, 'FocusLockBlockingActivity.kt'), 'utf8');
    const protectionSourcesKt = fs.readFileSync(path.join(nativeDir, 'FocusLockProtectionSources.kt'), 'utf8');

    expect(timingKt).toContain('SystemClock.elapsedRealtime()');
    expect(timingKt).toContain('Settings.Global.BOOT_COUNT');
    expect(timingKt).toContain('recordPendingCompletion');
    expect(timingKt).toContain('rebaseForBootOrClockChange');

    expect(alarmKt).toContain('AlarmManager.ELAPSED_REALTIME_WAKEUP');
    expect(alarmKt).toContain('FocusLockSessionTiming.recordPendingCompletion');
    expect(alarmKt).toContain('rebaseForBootOrClockChange');

    expect(bootKt).toContain('Intent.ACTION_TIME_CHANGED');
    expect(bootKt).toContain('Intent.ACTION_TIMEZONE_CHANGED');
    expect(bootKt).toContain('FocusLockSessionTiming.rebaseForBootOrClockChange');

    expect(serviceKt).toContain('FocusLockSessionTiming.isExpired');
    expect(serviceKt).toContain('FocusLockSessionTiming.recordPendingCompletion');
    expect(serviceKt).toContain('com.android.documentsui');
    expect(serviceKt).toContain('com.google.android.providers.media.module');
    expect(serviceKt).toContain('com.android.intentresolver');
    const pickerTransitionStart = serviceKt.indexOf('private fun shouldPreservePickerTransition');
    const pickerTransitionEnd = serviceKt.indexOf('override fun onAccessibilityEvent', pickerTransitionStart);
    const pickerTransition = serviceKt.slice(pickerTransitionStart, pickerTransitionEnd);
    expect(pickerTransition).toContain('isAllowlistSessionActive()');
    expect(pickerTransition).toContain('cachedAllowedPackages.contains(foreground)');
    expect(pickerTransition).toContain('packageId == activePicker');
    expect(pickerTransition).toContain('PICKER_TRANSITION_GRACE_MS');
    const pickerClassifierStart = serviceKt.indexOf('private fun isPickerActivity');
    const pickerClassifierEnd = serviceKt.indexOf('private fun clearPickerTransition', pickerClassifierStart);
    expect(serviceKt.slice(pickerClassifierStart, pickerClassifierEnd)).not.toContain('com.android.systemui');

    expect(moduleKt).toContain('fun consumePendingCompletions');
    expect(moduleKt).toContain('Accessibility monitoring service is disconnected');
    expect(serviceKt).toContain('refreshUsageInBackground');
    expect(serviceKt).toContain('visibility was not acknowledged');
    expect(serviceKt).toContain('performGlobalAction(GLOBAL_ACTION_HOME)');
    expect(serviceKt).toContain('FocusLockProtectionSources.isPackageBlockedByManual');
    expect(serviceKt).toContain('FocusLockProtectionSources.isPackageBlockedBySchedule');
    expect(blockingActivityKt).toContain('FocusLockProtectionSources.isPackageBlockedByManual');
    expect(blockingActivityKt).toContain('FocusLockProtectionSources.isPackageBlockedBySchedule');
    expect(blockingActivityKt).toContain('SCHEDULE_EVALUATION_KEY');
    expect(blockingActivityKt).not.toContain('forceRefresh = true');
    expect(protectionSourcesKt).toContain('fun setManual');
    expect(protectionSourcesKt).toContain('fun setSchedules');
    expect(protectionSourcesKt).toContain('FocusLockAlarm.scheduleScheduleBoundary');
    expect(alarmKt).toContain('SCHEDULE_EVALUATION_KEY');
    expect(bootKt).toContain('FocusLockProtectionSources.refreshScheduleBoundary(context)');
    expect(blockingActivityKt).toContain('studysakha://focus/lock?emergencyPkg=');
    expect(blockingActivityKt).toContain('acknowledgeBlockingActivityVisible');
  });
});
