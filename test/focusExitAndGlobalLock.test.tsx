import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { BackHandler, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import fs from 'node:fs';
import path from 'node:path';

const mockStorage = new Map<string, string>();
const mockStopBlockingSession = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetActiveBlockingSession = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockPopTo = jest.fn();
const mockReplace = jest.fn();
const mockNavigate = jest.fn();
const mockSetParams = jest.fn();
const mockGoBack = jest.fn();
const mockAddListener = jest.fn((_event: string, _cb: unknown) => () => undefined);
let mockRouteParams: Record<string, unknown> = {};
let mockBackHandlerCallback: (() => boolean) | null = null;
let mockBeforeRemoveCallback: ((event: { data: { action: { type: string } }; preventDefault: () => void }) => void) | null = null;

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

jest.mock('@react-navigation/native', () => {
  const ReactActual = require('react');
  const navigation = {
    popTo: (...args: unknown[]) => mockPopTo(...args),
    replace: (...args: unknown[]) => mockReplace(...args),
    navigate: (...args: unknown[]) => mockNavigate(...args),
    setParams: (...args: unknown[]) => mockSetParams(...args),
    goBack: (...args: unknown[]) => mockGoBack(...args),
    canGoBack: () => true,
    addListener: (event: string, cb: unknown) => {
      if (event === 'beforeRemove') {
        mockBeforeRemoveCallback = cb as typeof mockBeforeRemoveCallback;
      }
      return mockAddListener(event, cb);
    },
  };
  return {
    useFocusEffect: (cb: () => void | (() => void)) => ReactActual.useEffect(cb, [cb]),
    useNavigation: () => navigation,
    useRoute: () => ({ params: mockRouteParams }),
  };
});

jest.mock('react-native-reanimated', () => {
  const { View: RNView } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: { View: RNView },
    useSharedValue: (init: number | boolean) => ({ value: init }),
    useAnimatedStyle: (fn: () => Record<string, unknown>) => fn(),
    withSpring: (val: number) => val,
    withTiming: (val: number) => val,
    interpolate: (_val: number, _input: number[], output: number[]) => output[0],
    runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
  };
});

jest.mock('@expo/vector-icons/Ionicons', () => {
  const ReactActual = require('react');
  const { Text: RNText } = require('react-native');
  return { __esModule: true, default: ({ name }: { name: string }) => ReactActual.createElement(RNText, null, name) };
});

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

jest.mock('../lib/groupRooms', () => ({
  getActiveStudyGroups: jest.fn(async () => []),
  submitStudyMemberActivityToGroups: jest.fn(async () => ({ groupIds: [], failures: [] })),
}));

jest.mock('../lib/groupRoomRealtime', () => ({
  useGroupFocusPresence: jest.fn(),
}));

jest.mock('../lib/focusHistory', () => ({
  appendFocusHistory: jest.fn(async (_k: string, record: unknown) => [record]),
}));

jest.mock('../lib/focusLockNative', () => ({
  focusLockNative: {
    getActiveSession: (...args: unknown[]) => mockGetActiveBlockingSession(...args),
    stopBlockingSession: (...args: unknown[]) => mockStopBlockingSession(...args),
    getBlockingStatus: jest.fn(async () => ({
      available: true,
      accessibilityEnabled: true,
      serviceRunning: true,
      activeSession: null,
    })),
    getInstalledApps: jest.fn(async () => []),
  },
  subscribeFocusLockEvent: () => () => undefined,
}));

jest.mock('../components/GeminiFocusTimer', () => {
  const ReactActual = require('react');
  const { Pressable, Text: RNText, View: RNView } = require('react-native');
  return {
    __esModule: true,
    default: ({ onStop }: { onStop: () => void }) =>
      ReactActual.createElement(
        RNView,
        { testID: 'mock-gemini-timer' },
        ReactActual.createElement(
          Pressable,
          { accessibilityRole: 'button', onPress: onStop },
          ReactActual.createElement(RNText, null, 'Stop Focus'),
        ),
      ),
  };
});

jest.mock('../components/FocusMusicSelection', () => ({
  FocusMusicSelection: () => null,
}));

jest.mock('../components/FocusCentreGroupHallOverlay', () => ({
  FocusCentreGroupHallOverlay: () => null,
}));

jest.mock('../hooks/useFocusCentreGroupOverlay', () => ({
  useFocusCentreGroupOverlay: () => ({
    isGroupOverlayOpen: false,
    isHallSheetExpanded: false,
    selectedGroupId: null,
    statusFilter: 'all',
    selectedMember: null,
    yourSeat: { id: 'user-1' },
    filteredSeats: [],
    counts: { all: 0, focusing: 0, break: 0, paused: 0 },
    groupMemberCounts: {},
    hasActivePartners: false,
    hideBottomControls: false,
    groupsLoading: false,
    groupsError: '',
    realtimeConnected: false,
    realtimeError: '',
    lastReaction: null,
    nodFeedback: null,
    handleToggleGroupOverlay: jest.fn(),
    closeGroupOverlay: jest.fn(),
    handleSelectGroup: jest.fn(),
    handleSelectFilter: jest.fn(),
    handleToggleSheetExpanded: jest.fn(),
    handleSelectMember: jest.fn(),
    handleSendSilentNod: jest.fn(),
    clearSelectedMember: jest.fn(),
  }),
}));

const mockDispatch = jest.fn();
jest.mock('../lib/store', () => ({
  useStore: () => ({
    state: {
      storageReady: true,
      user: { id: 'user-1', name: 'Aspirant' },
      settings: {
        focusDurationMinutes: 25,
        shortBreakMinutes: 5,
        longBreakMinutes: 15,
        focusMusicId: 'pure_cosmic_waves',
        focusMusicVolume: 0.65,
      },
      plannerScheduleCompletions: {},
      plannerTaskStudySeconds: {},
    },
    dispatch: mockDispatch,
  }),
  dayKey: () => '2026-12-20',
  getUserScopedStorageKey: (key: string, userId?: string | null) => `${key}:user:${userId ?? 'local'}`,
}));

jest.mock('../lib/theme', () => ({
  useTheme: () => ({
    scheme: 'light',
    colors: {
      text: '#111827',
      textMuted: '#6B7280',
      surface: '#FFFFFF',
      surfaceAlt: '#F3F4F6',
      blue: '#2563EB',
      amber: '#F59E0B',
      danger: '#EF4444',
      border: '#E5E7EB',
    },
  }),
}));

jest.mock('../components/ui', () => {
  const ReactActual = require('react');
  const { Pressable, Text: RNText } = require('react-native');
  return {
    Button: ({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) =>
      ReactActual.createElement(Pressable, { accessibilityRole: 'button', onPress, disabled }, ReactActual.createElement(RNText, null, label)),
    Txt: ({ children }: { children: React.ReactNode }) => ReactActual.createElement(RNText, null, children),
  };
});

import FocusCenterScreen from '../screens/FocusCenterScreen';
import {
  FOCUS_ACTIVE_SESSION_KEY,
  FOCUS_LOCK_STOP_PENDING_KEY,
  FocusSessionProvider,
  type ActiveFocusSession,
} from '../lib/focusSession';

const safeMetrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 24, right: 0, bottom: 20, left: 0 } };

function makeSession(overrides: Partial<ActiveFocusSession> = {}): ActiveFocusSession {
  return {
    id: 'focus-lock-test-1',
    userId: 'user-1',
    startedAt: new Date(Date.now() - 45_000).toISOString(),
    mode: 'timer',
    sessionType: 'study',
    tagType: 'subject',
    plannedSeconds: 1500,
    focusedMilliseconds: 0,
    focusSegmentStartedAt: null,
    phase: 'paused',
    resumePhase: 'focus',
    breakElapsedMilliseconds: 0,
    breakStartedAt: null,
    breakDurationSeconds: 300,
    subject: 'Polity',
    topic: null,
    taskId: null,
    scheduleId: null,
    scheduleOccurrenceId: null,
    schedulePlannedSeconds: null,
    task: null,
    groupId: null,
    sessionLabel: '25-minute Focus',
    endRequested: false,
    focusLock: { enabled: true, strategy: 'allow', selectedAppIds: [] },
    ...overrides,
  };
}

function renderFocusCenter(session: ActiveFocusSession) {
  mockStorage.set(`${FOCUS_ACTIVE_SESSION_KEY}:user:user-1`, JSON.stringify(session));
  return render(
    <SafeAreaProvider initialMetrics={safeMetrics}>
      <FocusSessionProvider>
        <View>
          <FocusCenterScreen />
        </View>
      </FocusSessionProvider>
    </SafeAreaProvider>,
  );
}

describe('Focus Centre exit flow, Focus Lock isolation, and global restriction', () => {
  const originalPlatform = Platform.OS;
  let backHandlerSpy: jest.SpiedFunction<typeof BackHandler.addEventListener>;

  beforeEach(() => {
    jest.clearAllMocks();
    mockStorage.clear();
    mockRouteParams = {};
    mockBackHandlerCallback = null;
    mockBeforeRemoveCallback = null;
    Platform.OS = 'android';
    mockStopBlockingSession.mockResolvedValue({ id: 'focus-lock-test-1', status: 'stopped' });
    mockGetActiveBlockingSession.mockResolvedValue(null);
    backHandlerSpy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      mockBackHandlerCallback = handler as () => boolean;
      return { remove: jest.fn() };
    });
  });

  afterEach(() => {
    Platform.OS = originalPlatform;
    backHandlerSpy.mockRestore();
  });

  it('exits Focus Centre on a single Leave tap, saves elapsed time, and ignores duplicate taps', async () => {
    const view = renderFocusCenter(makeSession({ focusedMilliseconds: 30_000 }));
    await waitFor(() => expect(view.getByText('Stop Focus')).toBeTruthy());

    // No Focus Lock UI inside Focus Centre
    expect(view.queryByText(/Focus Lock/i)).toBeNull();
    expect(view.queryByText(/Blocking session could not stop/i)).toBeNull();
    expect(view.queryByText(/Apps configured to block/i)).toBeNull();

    fireEvent.press(view.getByText('Stop Focus'));
    await waitFor(() => expect(view.getByText('Are you sure you want to leave?')).toBeTruthy());
    expect(view.getByText('Your focused time will be saved before you leave.')).toBeTruthy();
    expect(view.queryByText('This session has not been saved.')).toBeNull();

    const leaveBtn = view.getByText('Leave');
    await act(async () => {
      fireEvent.press(leaveBtn);
      fireEvent.press(leaveBtn);
    });

    await waitFor(() => expect(mockPopTo).toHaveBeenCalledTimes(1));
    expect(mockPopTo).toHaveBeenCalledWith('DashboardRoot');
    expect(mockStopBlockingSession).toHaveBeenCalledTimes(1);
    expect(mockStopBlockingSession).toHaveBeenCalledWith('focus-lock-test-1', false);
    expect(mockDispatch).toHaveBeenCalledWith(expect.objectContaining({
      type: 'recordFocusStudy',
      seconds: 30,
      status: 'saved_early',
    }));
    expect(mockStorage.get(`${FOCUS_LOCK_STOP_PENDING_KEY}:user:user-1`)).toBeUndefined();
  });

  it('shows accurate copy when 0 focused seconds recorded and exits on single Leave tap', async () => {
    const view = renderFocusCenter(makeSession({ focusedMilliseconds: 0 }));
    await waitFor(() => expect(view.getByText('Stop Focus')).toBeTruthy());

    fireEvent.press(view.getByText('Stop Focus'));
    await waitFor(() => expect(view.getByText('No focused time has been recorded yet.')).toBeTruthy());

    await act(async () => {
      fireEvent.press(view.getByText('Leave'));
    });

    await waitFor(() => expect(mockPopTo).toHaveBeenCalledTimes(1));
    expect(mockStopBlockingSession).toHaveBeenCalledTimes(1);
    expect(mockStopBlockingSession).toHaveBeenCalledWith('focus-lock-test-1', true);
    expect(mockDispatch).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'recordFocusStudy' }));
  });

  it('still exits Focus Centre when native Focus Lock cleanup fails, retaining pending cleanup state', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      mockStopBlockingSession.mockRejectedValue(new Error('Blocking session could not stop.'));
      mockGetActiveBlockingSession.mockResolvedValue({ id: 'focus-lock-test-1', status: 'active' });

      const view = renderFocusCenter(makeSession({ focusedMilliseconds: 25_000 }));
      await waitFor(() => expect(view.getByText('Stop Focus')).toBeTruthy());

      fireEvent.press(view.getByText('Stop Focus'));
      await waitFor(() => expect(view.getByText('Leave')).toBeTruthy());

      await act(async () => {
        fireEvent.press(view.getByText('Leave'));
      });

      await waitFor(() => expect(mockPopTo).toHaveBeenCalledTimes(1));
      expect(view.queryByText(/Blocking session could not stop/i)).toBeNull();
      expect(view.queryByText(/Focus Lock unavailable/i)).toBeNull();

      // Pending stop must be retained because native state did not confirm stop
      const pendingRaw = mockStorage.get(`${FOCUS_LOCK_STOP_PENDING_KEY}:user:user-1`);
      expect(pendingRaw).toBeDefined();
      expect(JSON.parse(pendingRaw as string)).toMatchObject({ sessionId: 'focus-lock-test-1' });
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('dismisses the exit modal on Stay, Close icon, and Android Back without ending the session', async () => {
    const view = renderFocusCenter(makeSession({ focusedMilliseconds: 20_000 }));
    await waitFor(() => expect(view.getByText('Stop Focus')).toBeTruthy());

    // Stay
    fireEvent.press(view.getByText('Stop Focus'));
    await waitFor(() => expect(view.getByText('Stay')).toBeTruthy());
    fireEvent.press(view.getByText('Stay'));
    await waitFor(() => expect(view.queryByText('Are you sure you want to leave?')).toBeNull());
    expect(mockPopTo).not.toHaveBeenCalled();

    // Close icon
    fireEvent.press(view.getByText('Stop Focus'));
    await waitFor(() => expect(view.getByLabelText('Close leave confirmation')).toBeTruthy());
    fireEvent.press(view.getByLabelText('Close leave confirmation'));
    await waitFor(() => expect(view.queryByText('Are you sure you want to leave?')).toBeNull());
    expect(mockPopTo).not.toHaveBeenCalled();

    // Hardware Back opens modal, second Back dismisses modal
    act(() => {
      expect(mockBackHandlerCallback?.()).toBe(true);
    });
    await waitFor(() => expect(view.getByText('Are you sure you want to leave?')).toBeTruthy());
    act(() => {
      expect(mockBackHandlerCallback?.()).toBe(true);
    });
    await waitFor(() => expect(view.queryByText('Are you sure you want to leave?')).toBeNull());
    expect(mockPopTo).not.toHaveBeenCalled();

    act(() => {
      expect(mockBackHandlerCallback?.()).toBe(true);
    });
    await waitFor(() => expect(view.getAllByText('Are you sure you want to leave?')).toHaveLength(1));
    expect(mockPopTo).not.toHaveBeenCalled();
  });

  it('reconciles a pending native Focus Lock stop on startup and clears it once confirmed', async () => {
    mockStorage.set(
      `${FOCUS_LOCK_STOP_PENDING_KEY}:user:user-1`,
      JSON.stringify({ sessionId: 'stale-session-99', emergencyExit: true }),
    );
    mockGetActiveBlockingSession.mockResolvedValue({ id: 'stale-session-99', status: 'active' });
    mockStopBlockingSession.mockResolvedValue({ id: 'stale-session-99', status: 'stopped' });

    render(
      <SafeAreaProvider initialMetrics={safeMetrics}>
        <FocusSessionProvider>
          <View />
        </FocusSessionProvider>
      </SafeAreaProvider>,
    );

    await waitFor(() => {
      expect(mockStopBlockingSession).toHaveBeenCalledWith('stale-session-99', true);
    });
    await waitFor(() => {
      expect(mockStorage.get(`${FOCUS_LOCK_STOP_PENDING_KEY}:user:user-1`)).toBeUndefined();
    });
  });

  it('enforces native Kotlin stop resolution, global departure detection, and App.tsx redirect handling', () => {
    const root = path.resolve(__dirname, '..');
    const moduleKt = fs.readFileSync(
      path.join(root, 'native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockModule.kt'),
      'utf8',
    );
    const serviceKt = fs.readFileSync(
      path.join(root, 'native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockAccessibilityService.kt'),
      'utf8',
    );
    const pluginJs = fs.readFileSync(path.join(root, 'plugins/withFocusLock.js'), 'utf8');
    const appTsx = fs.readFileSync(path.join(root, 'App.tsx'), 'utf8');
    const focusLockScreenTsx = fs.readFileSync(path.join(root, 'screens/FocusLockScreen.tsx'), 'utf8');

    // FocusLockModule.stopBlockingSession must resolve WritableMap, not raw JSONObject
    const stopStart = moduleKt.indexOf('fun stopBlockingSession');
    const stopEnd = moduleKt.indexOf('fun pauseBlockingSession', stopStart);
    const stopBody = moduleKt.slice(stopStart, stopEnd);
    expect(stopBody).toContain('val payload = jsonToWritableMap(session)');
    expect(stopBody).toContain('promise.resolve(payload)');
    expect(stopBody).not.toContain('promise.resolve(session)');
    expect(moduleKt).toContain('com.android.permissioncontroller');
    expect(moduleKt).toContain('com.google.android.permissioncontroller');

    // FocusLockAccessibilityService helper methods must NOT be nested inside isPickerActivity
    const pickerStart = serviceKt.indexOf('private fun isPickerActivity');
    const recentsStart = serviceKt.indexOf('private fun isRecentsActivity');
    const pickerBody = serviceKt.slice(pickerStart, recentsStart);
    expect(pickerBody.trimEnd().endsWith('}')).toBe(true);
    expect(serviceKt).toMatch(/^  private fun isRecentsActivity\(/m);
    expect(serviceKt).toMatch(/^  private fun cancelPendingDepartureRedirect\(/m);
    expect(serviceKt).toMatch(/^  private fun scheduleDepartureRedirect\(/m);

    // Global departure detection must use ACTION_VIEW, check userId, and ignore transient SystemUI events
    expect(serviceKt).toContain('Intent(Intent.ACTION_VIEW, uri)');
    expect(serviceKt).toContain('session.optString("userId") == activeUserId');
    expect(serviceKt).toContain('packageId != "com.android.systemui"');
    expect(serviceKt).toContain('queryIntentActivities(homeIntent, 0)');
    expect(pluginJs).toContain("addQueryIntent('android.intent.category.HOME')");

    // App.tsx must globally listen to onAppRedirected so redirects work from any screen
    expect(appTsx).toContain("subscribeFocusLockEvent('onAppRedirected'");
    expect(appTsx).toContain("screen: 'FocusLock'");
    expect(appTsx).toContain('showRestriction: true');
    expect(appTsx).toContain('restrictionDeliveryTracker.accept');
    expect(focusLockScreenTsx).not.toContain("subscribeFocusLockEvent('onAppRedirected'");
    expect(serviceKt).toContain('appendQueryParameter("attemptId", attemptId)');
    expect(serviceKt).toContain('putString("attemptId", attemptId)');
  });
});
