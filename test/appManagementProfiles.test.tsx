import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { act, fireEvent, waitFor, within } from '@testing-library/react-native';
import { Platform, StyleSheet } from 'react-native';
import { afterAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { renderWithSSDS } from './ssdsTestUtils';
import {
  FOCUS_LOCK_STORAGE_KEY,
  readFocusLockSnapshot,
  resolveMigratedFocusLockPermissions,
} from '../lib/focusLockSnapshot';

const mockStorage = new Map<string, string>();
const mockGetInstalledApps = jest.fn<() => Promise<unknown[]>>();
const mockGetBlockingStatus = jest.fn<() => Promise<unknown>>();
const mockSetManualProtection = jest.fn<(...args: unknown[]) => Promise<void>>();
const mockUpdateActiveSessionApps = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockSetScheduledProtection = jest.fn<(...args: unknown[]) => Promise<void>>();
const mockSetActiveUser = jest.fn<(...args: unknown[]) => Promise<void>>();
let mockRouteParams: Record<string, unknown> = {};
let mockUserId = 'u1';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

jest.mock('@react-navigation/native', () => {
  const ReactActual = require('react');
  const navigation = { setParams: jest.fn(), navigate: jest.fn() };
  return {
    useFocusEffect: (cb: () => void | (() => void)) => ReactActual.useEffect(cb, [cb]),
    useNavigation: () => navigation,
    useRoute: () => ({ params: mockRouteParams }),
  };
});

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStorage.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      mockStorage.delete(key);
    }),
  },
}));

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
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
      user: { id: mockUserId, name: 'Asha' },
      settings: { themeMode: 'light' },
      plannerScheduleItems: [],
    },
    dispatch: jest.fn(),
  }),
  dayKey: () => '2026-12-20',
  getUserScopedStorageKey: (base: string, userId?: string | null) => (userId ? `${base}:user:${userId}` : base),
}));

jest.mock('../lib/theme', () => ({
  useTheme: () => ({
    scheme: 'light',
    reduceMotion: true,
    colors: {
      bg: '#F8FAFC',
      card: '#FFFFFF',
      surface: '#F1F5F9',
      border: '#E2E8F0',
      text: '#0F172A',
      sub: '#475569',
      muted: '#64748B',
      accent: '#4F46E5',
      success: '#059669',
      warning: '#D97706',
      danger: '#E11D48',
    },
  }),
}));

jest.mock('../lib/focusLockNative', () => ({
  focusLockNative: {
    getInstalledApps: () => mockGetInstalledApps(),
    getBlockingStatus: () => mockGetBlockingStatus(),
    getUsageStats: jest.fn(async () => []),
    getAppUsageLimits: jest.fn(async () => ({})),
    setAppUsageLimits: jest.fn(async () => undefined),
    getReminderSuspensions: jest.fn(async () => ({})),
    getEmergencyAccessState: jest.fn(async () => null),
    setManualProtection: (...args: unknown[]) => mockSetManualProtection(...args),
    setScheduledProtection: (...args: unknown[]) => mockSetScheduledProtection(...args),
    updateActiveSessionApps: (...args: unknown[]) => mockUpdateActiveSessionApps(...args),
    setActiveUser: (...args: unknown[]) => mockSetActiveUser(...args),
    peekPendingCompletions: jest.fn(async () => []),
    acknowledgePendingCompletions: jest.fn(async () => undefined),
  },
  subscribeFocusLockEvent: () => () => undefined,
}));

jest.mock('../lib/focusHistory', () => ({
  appendFocusHistory: jest.fn(async () => []),
}));

import FocusLockScreen from '../screens/FocusLockScreen';

const INSTALLED_APPS = [
  { packageId: 'com.instagram.android', name: 'Instagram', category: 'Social' },
  { packageId: 'com.google.android.youtube', name: 'YouTube', category: 'Video' },
  { packageId: 'com.google.android.apps.docs', name: 'Google Docs', category: 'Productivity' },
];

describe('App Management two-profile independent permissions', () => {
  const originalPlatform = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    mockStorage.clear();
    mockRouteParams = {};
    mockUserId = 'u1';
    Platform.OS = 'android';
    mockGetInstalledApps.mockResolvedValue(INSTALLED_APPS);
    mockGetBlockingStatus.mockResolvedValue({
      available: true,
      accessibilityEnabled: true,
      usageAccessEnabled: true,
      exactAlarmEnabled: true,
      notificationsEnabled: true,
      batteryOptimizationIgnored: true,
      dndAccessEnabled: true,
      serviceRunning: true,
      manualProtectionEnabled: false,
      manualBlockingActive: false,
      scheduledProtectionEnabled: false,
      scheduledBlockingActive: false,
      activeSession: null,
      blockedAttemptsToday: 0,
    });
    mockSetManualProtection.mockResolvedValue(undefined);
    mockSetScheduledProtection.mockResolvedValue(undefined);
    mockSetActiveUser.mockResolvedValue(undefined);
    mockUpdateActiveSessionApps.mockResolvedValue({ id: 's1', status: 'active' });
  });

  afterAll(() => {
    Platform.OS = originalPlatform;
  });

  it('migrates legacy storage into independent normalBlockedApps and focusAllowedApps profiles', async () => {
    expect(resolveMigratedFocusLockPermissions({
      appStrategy: 'block',
      selectedAppIds: ['com.instagram.android', 'com.instagram.android'],
    })).toEqual({
      normalBlockedApps: ['com.instagram.android'],
      focusAllowedApps: [],
    });

    expect(resolveMigratedFocusLockPermissions({
      appStrategy: 'allow',
      selectedAppIds: ['com.google.android.apps.docs'],
    })).toEqual({
      normalBlockedApps: [],
      focusAllowedApps: ['com.google.android.apps.docs'],
    });

    expect(resolveMigratedFocusLockPermissions({
      normalBlockedApps: ['com.instagram.android'],
      focusAllowedApps: ['com.google.android.youtube'],
      appStrategy: 'block',
      selectedAppIds: ['com.other.app'],
    })).toEqual({
      normalBlockedApps: ['com.instagram.android'],
      focusAllowedApps: ['com.google.android.youtube'],
    });

    mockStorage.set(
      `${FOCUS_LOCK_STORAGE_KEY}:user:u1`,
      JSON.stringify({
        normalBlockedApps: ['com.instagram.android'],
        focusAllowedApps: ['com.google.android.apps.docs'],
      }),
    );
    const snapshot = await readFocusLockSnapshot('u1');
    expect(snapshot?.normalBlockedApps).toEqual(['com.instagram.android']);
    expect(snapshot?.focusAllowedApps).toEqual(['com.google.android.apps.docs']);
  });

  it('shows only Normal Mode and Focus Mode buttons and enforces independent red/green toggle logic', async () => {
    const view = renderWithSSDS(<FocusLockScreen />);
    await waitFor(() => expect(view.getByText('App Selection')).toBeTruthy());

    fireEvent.press(view.getByText('App Selection'));
    await waitFor(() => expect(view.getByText('App Management')).toBeTruthy());

    // Exactly two horizontal profile buttons; no All/Blocked/Allowed tabs
    expect(view.getAllByRole('tab')).toHaveLength(2);
    expect(view.getByTestId('app-mode-normal')).toBeTruthy();
    expect(view.getByTestId('app-mode-focus')).toBeTruthy();
    expect(view.queryByRole('tab', { name: 'All' })).toBeNull();
    expect(view.queryByRole('tab', { name: 'Blocked' })).toBeNull();
    expect(view.queryByRole('tab', { name: 'Blocked / Not Allowed' })).toBeNull();
    expect(view.queryByRole('tab', { name: 'Allowed' })).toBeNull();

    // Normal Mode: all apps Allowed by default (unselected)
    expect(view.getByTestId('app-mode-normal').props.accessibilityState).toEqual({ selected: true });
    for (const appId of ['com.instagram.android', 'com.google.android.apps.docs', 'com.google.android.youtube']) {
      expect(within(view.getByTestId(`app-row-${appId}`)).getByText('Allowed')).toBeTruthy();
    }
    for (const appId of ['com.instagram.android', 'com.google.android.apps.docs', 'com.google.android.youtube']) {
      expect(within(view.getByTestId(`app-row-${appId}`)).queryByText('Blocked')).toBeNull();
    }

    // Tap Instagram in Normal Mode -> SELECTED / RED / Blocked
    fireEvent.press(view.getByText('Instagram'));
    expect(view.getByTestId('app-checkbox-com.instagram.android').props.accessibilityState).toEqual({ checked: true });
    expect(StyleSheet.flatten(view.getByTestId('app-checkbox-com.instagram.android').props.style).backgroundColor).toBe('#DC2626');
    expect(within(view.getByTestId('app-row-com.instagram.android')).getByText('Blocked')).toBeTruthy();
    expect(within(view.getByTestId('app-row-com.google.android.apps.docs')).getByText('Allowed')).toBeTruthy();
    expect(within(view.getByTestId('app-row-com.google.android.youtube')).getByText('Allowed')).toBeTruthy();

    // Switch to Focus Mode -> ALL apps Blocked by default (unselected), independent of Normal Mode
    fireEvent.press(view.getByTestId('app-mode-focus'));
    expect(view.getByTestId('app-mode-focus').props.accessibilityState).toEqual({ selected: true });
    for (const appId of ['com.instagram.android', 'com.google.android.apps.docs', 'com.google.android.youtube']) {
      expect(within(view.getByTestId(`app-row-${appId}`)).getByText('Blocked')).toBeTruthy();
    }
    expect(view.getByTestId('app-checkbox-com.instagram.android').props.accessibilityState).toEqual({ checked: false });

    // Tap Google Docs in Focus Mode -> SELECTED / GREEN / Allowed
    fireEvent.press(view.getByText('Google Docs'));
    expect(view.getByTestId('app-checkbox-com.google.android.apps.docs').props.accessibilityState).toEqual({ checked: true });
    expect(StyleSheet.flatten(view.getByTestId('app-checkbox-com.google.android.apps.docs').props.style).backgroundColor).toBe('#059669');
    expect(within(view.getByTestId('app-row-com.google.android.apps.docs')).getByText('Allowed')).toBeTruthy();
    expect(within(view.getByTestId('app-row-com.instagram.android')).getByText('Blocked')).toBeTruthy();
    expect(within(view.getByTestId('app-row-com.google.android.youtube')).getByText('Blocked')).toBeTruthy();

    // Switching back to Normal Mode preserves Instagram blocked & Google Docs allowed
    fireEvent.press(view.getByTestId('app-mode-normal'));
    expect(view.getByTestId('app-checkbox-com.instagram.android').props.accessibilityState).toEqual({ checked: true });
    expect(view.getByTestId('app-checkbox-com.google.android.apps.docs').props.accessibilityState).toEqual({ checked: false });

    // Tapping Instagram again in Normal Mode unselects it (Allowed)
    fireEvent.press(view.getByText('Instagram'));
    expect(view.getByTestId('app-checkbox-com.instagram.android').props.accessibilityState).toEqual({ checked: false });
    for (const appId of ['com.instagram.android', 'com.google.android.apps.docs', 'com.google.android.youtube']) {
      expect(within(view.getByTestId(`app-row-${appId}`)).getByText('Allowed')).toBeTruthy();
    }

    // Focus Mode selection (Google Docs Allowed) remains completely unaffected!
    fireEvent.press(view.getByTestId('app-mode-focus'));
    expect(view.getByTestId('app-checkbox-com.google.android.apps.docs').props.accessibilityState).toEqual({ checked: true });
    expect(within(view.getByTestId('app-row-com.google.android.apps.docs')).getByText('Allowed')).toBeTruthy();

    // Search & Set Daily Limit remain intact
    fireEvent.changeText(view.getByPlaceholderText('Search installed applications...'), 'Docs');
    expect(view.getByText('Google Docs')).toBeTruthy();
    expect(view.queryByText('Instagram')).toBeNull();
    expect(view.getByText('Set Daily Limit')).toBeTruthy();

    // Persistence stores both independent lists
    await waitFor(() => {
      const persisted = JSON.parse(mockStorage.get(`${FOCUS_LOCK_STORAGE_KEY}:user:u1`) ?? '{}');
      expect(persisted.normalBlockedApps).toEqual([]);
      expect(persisted.focusAllowedApps).toEqual(['com.google.android.apps.docs']);
    });

    // Toggle Google Docs off in Focus Mode -> Blocked again
    await act(async () => {
      fireEvent.press(view.getByText('Google Docs'));
    });
    expect(view.getByTestId('app-checkbox-com.google.android.apps.docs').props.accessibilityState).toEqual({ checked: false });
    expect(within(view.getByTestId('app-row-com.google.android.apps.docs')).getByText('Blocked')).toBeTruthy();
  });

  it('enforces Focus Allowlist as primary gate over Normal Mode in native Kotlin and focusSession', () => {
    const root = path.resolve(__dirname, '..');
    const serviceKt = fs.readFileSync(
      path.join(root, 'native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockAccessibilityService.kt'),
      'utf8',
    );
    const activityKt = fs.readFileSync(
      path.join(root, 'native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockBlockingActivity.kt'),
      'utf8',
    );
    const moduleKt = fs.readFileSync(
      path.join(root, 'native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockModule.kt'),
      'utf8',
    );
    const focusSessionTsx = fs.readFileSync(path.join(root, 'lib/focusSession.tsx'), 'utf8');

    expect(serviceKt).toContain('if (cachedStrategy == "allow" && !blockedBySession)');
    expect(activityKt).toContain('if (allowedArray != null)');
    expect(activityKt).toContain('activeSession.optString("strategy") == "allow"');
    expect(moduleKt).toContain('if (allowedPackages.isNotEmpty() || strategy == "allow")');
    expect(focusSessionTsx).toContain('snapshot?.focusAllowedApps');
  });
});
