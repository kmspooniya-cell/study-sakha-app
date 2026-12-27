import React from 'react';
import {
  Alert,
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
} from 'react-native';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { FocusSessionSetupModal, type FocusSessionSetup } from '../components/FocusSessionSetupModal';
import { FocusSessionProvider, useFocusSession, type FocusSessionContextValue } from '../lib/focusSession';

let mockFocusLockNative: {
  getBlockingStatus: jest.Mock<() => Promise<{ accessibilityEnabled: boolean; serviceRunning: boolean }>>;
  getInstalledApps: jest.Mock<() => Promise<unknown[]>>;
  startBlockingSession: jest.Mock<() => Promise<{ id: string; status: string }>>;
  stopBlockingSession: jest.Mock<() => Promise<{ id: string; status: string }>>;
  getActiveSession: jest.Mock<() => Promise<null>>;
} | null = null;

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    multiGet: jest.fn(async () => []),
    multiSet: jest.fn(async () => undefined),
  },
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  scheduleNotificationAsync: jest.fn(async () => 'notif-1'),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  AndroidImportance: { HIGH: 4 },
}));

jest.mock('expo-linear-gradient', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  return {
    LinearGradient: ({ children, ...props }: Record<string, unknown>) =>
      ReactActual.createElement(View, props, children),
  };
});

jest.mock('@expo/vector-icons/Ionicons', () => {
  const ReactActual = require('react');
  const { Text } = require('react-native');
  return {
    __esModule: true,
    default: ({ name }: { name: string }) => ReactActual.createElement(Text, null, name),
  };
});

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

jest.mock('react-native-svg', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  const Comp = ({ children, ...props }: Record<string, unknown>) =>
    ReactActual.createElement(View, props, children);
  return new Proxy(
    { __esModule: true, default: Comp },
    {
      get(target, prop) {
        if (prop in target) return target[prop as keyof typeof target];
        return Comp;
      },
    },
  );
});

jest.mock('../lib/ssds', () => require('./ssdsScreenMocks'));

jest.mock('../lib/focusLockNative', () => ({
  get focusLockNative() {
    return mockFocusLockNative;
  },
  subscribeFocusLockEvent: () => () => undefined,
}));

jest.mock('../lib/focusLockSnapshot', () => ({
  readFocusLockSnapshot: jest.fn(async () => null),
}));

jest.mock('../lib/focusHistory', () => ({
  appendFocusHistory: jest.fn(async () => []),
  readFocusHistory: jest.fn(async () => []),
  subscribeFocusHistory: () => () => undefined,
}));

jest.mock('../lib/store', () => ({
  useStore: () => ({
    state: {
      storageReady: true,
      user: { id: 'user-1', name: 'Aspirant', email: 'aspirant@example.com', exam: 'upsc' },
      settings: {
        focusDurationMinutes: 25,
        dailyGoalMin: 120,
        themeMode: 'light',
        preferredSubjects: ['Polity', 'History'],
      },
      plannerTasks: [],
      plannerSettings: { recurringTasksEnabled: true },
      plannerScheduleItems: [],
      plannerScheduleCompletions: {},
      plannerScheduleRecovery: [],
      plannerCustomSubjects: [],
      plannerCustomTimeframes: [],
      focusHistory: [],
      plannerTaskStudySeconds: {},
    },
    streak: 3,
    todayMinutes: 45,
    dispatch: jest.fn(),
  }),
  dayKey: () => '2026-12-27',
  getUserScopedStorageKey: (base: string, userId?: string | null) => (userId ? `${base}:user:${userId}` : base),
}));

jest.mock('../lib/theme', () => {
  const actual = jest.requireActual<typeof import('../lib/theme')>('../lib/theme');
  return {
    ...actual,
    useTheme: () => ({
      scheme: 'light',
      colors: {
        bg: '#F8FAFC',
        surface: '#FFFFFF',
        surfaceAlt: '#F3F4F6',
        surfaceRaised: '#FFFFFF',
        surfaceInteractive: '#E2E8F0',
        text: '#0F172A',
        textPrimary: '#0F172A',
        textSecondary: '#475569',
        textMuted: '#64748B',
        blue: '#2563EB',
        brandPrimary: '#2563EB',
        border: '#CBD5E1',
        borderSubtle: '#E2E8F0',
        overlay: 'rgba(0,0,0,0.6)',
        warning: '#F59E0B',
        danger: '#E11D48',
      },
      f: (n: number) => n,
    }),
  };
});

jest.mock('@react-navigation/native', () => ({
  NavigationContext: require('react').createContext(undefined),
  useNavigation: () => ({
    navigate: jest.fn(),
    goBack: jest.fn(),
    canGoBack: () => true,
    setParams: jest.fn(),
  }),
  useRoute: () => ({ params: {} }),
  useFocusEffect: (cb: () => void) => {
    const ReactActual = require('react');
    ReactActual.useEffect(() => cb(), [cb]);
  },
}));

describe('Critical tablet bottom-sheet, keyboard flickering, and focus session fixes', () => {
  const originalWindow = Dimensions.get('window');
  const originalScreen = Dimensions.get('screen');
  const originalOS = Platform.OS;

  beforeEach(() => {
    mockFocusLockNative = null;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    act(() => Dimensions.set({ window: originalWindow, screen: originalScreen }));
    jest.restoreAllMocks();
  });

  it.each([
    ['tablet portrait', 900, 1200],
    ['tablet landscape', 1180, 760],
  ])('presents FocusSessionSetupModal as a bottom-anchored sheet on %s', (_label, width, height) => {
    Dimensions.set({ window: { ...originalWindow, width, height }, screen: { ...originalScreen, width, height } });
    const metrics = { frame: { x: 0, y: 0, width, height }, insets: { top: 24, right: 0, bottom: 20, left: 0 } };
    const setup: FocusSessionSetup = {
      mode: 'timer',
      durationMinutes: 25,
      selection: null,
      tag: '',
      task: null,
    };

    const keyboardListeners: Record<string, ((event: Record<string, unknown>) => void)[]> = {};
    const addListenerSpy = jest.spyOn(Keyboard, 'addListener').mockImplementation((eventName, cb) => {
      keyboardListeners[eventName] = keyboardListeners[eventName] ?? [];
      keyboardListeners[eventName].push(cb as unknown as (event: Record<string, unknown>) => void);
      return { remove: jest.fn() } as unknown as ReturnType<typeof Keyboard.addListener>;
    });

    const view = render(
      <SafeAreaProvider initialMetrics={metrics}>
        <FocusSessionSetupModal
          visible
          value={setup}
          onChange={jest.fn()}
          onClose={jest.fn()}
          onContinue={jest.fn()}
        />
      </SafeAreaProvider>,
    );

    const sheet = view.getByTestId('focus-session-sheet');
    const sheetStyle = StyleSheet.flatten(sheet.props.style);
    expect(sheetStyle.borderTopLeftRadius).toBe(30);
    expect(sheetStyle.borderTopRightRadius).toBe(30);
    expect(sheetStyle.borderBottomWidth).toBe(0);
    expect(sheetStyle.borderRadius).toBeUndefined();

    const backdrop = view.getByTestId('focus-session-backdrop');
    const backdropStyle = StyleSheet.flatten(backdrop.props.style);
    expect(backdropStyle.justifyContent).toBe('flex-end');

    // KeyboardAvoidingView on Android must not use 'height' (prevents rapid flickering)
    expect(view.UNSAFE_getByType(KeyboardAvoidingView).props.behavior).toBeUndefined();

    // Preserves all Focus Session Setup controls
    expect(view.getByText('Timer')).toBeTruthy();
    expect(view.getByText('Pomodoro')).toBeTruthy();
    expect(view.getByText('From Schedule')).toBeTruthy();
    expect(view.getByText('Tag Manually')).toBeTruthy();
    expect(view.getByText('15m')).toBeTruthy();
    expect(view.getAllByText('25m').length).toBeGreaterThanOrEqual(1);
    expect(view.getByText('40m')).toBeTruthy();
    expect(view.getByText('Custom')).toBeTruthy();
    expect(view.getByText('Continue to Full Focus')).toBeTruthy();
  });

  it('keeps StudyPlannerScreen Add Plan bottom sheet full-height, bottom-anchored, and category-complete on tablets', async () => {
    const StudyPlannerScreen = require('../screens/StudyPlannerScreen').default;
    const width = 1024;
    const height = 768;
    Dimensions.set({ window: { ...originalWindow, width, height }, screen: { ...originalScreen, width, height } });
    const metrics = { frame: { x: 0, y: 0, width, height }, insets: { top: 24, right: 0, bottom: 20, left: 0 } };

    const keyboardListeners: Record<string, ((event: Record<string, unknown>) => void)[]> = {};
    const addListenerSpy = jest.spyOn(Keyboard, 'addListener').mockImplementation((eventName, cb) => {
      keyboardListeners[eventName] = keyboardListeners[eventName] ?? [];
      keyboardListeners[eventName].push(cb as unknown as (event: Record<string, unknown>) => void);
      return { remove: jest.fn() } as unknown as ReturnType<typeof Keyboard.addListener>;
    });

    const view = render(
      <SafeAreaProvider initialMetrics={metrics}>
        <StudyPlannerScreen />
      </SafeAreaProvider>,
    );

    const addPlanButtons = view.getAllByText('Add Plan');
    fireEvent.press(addPlanButtons[0]);

    await waitFor(() => expect(view.getByTestId('planner-bottom-sheet')).toBeTruthy());
    const plannerSheet = view.getByTestId('planner-bottom-sheet');
    const sheetStyle = StyleSheet.flatten(plannerSheet.props.style);

    // Must have an explicit positive height (not undefined) and bottom-anchored top corners
    expect(typeof sheetStyle.height).toBe('number');
    expect(sheetStyle.height).toBeGreaterThan(400);
    expect(sheetStyle.borderTopLeftRadius).toBe(32);
    expect(sheetStyle.borderTopRightRadius).toBe(32);

    const backdropStyle = StyleSheet.flatten(view.getByTestId('planner-sheet-backdrop').props.style);
    expect(backdropStyle.justifyContent).toBe('flex-end');

    // All 5 plan categories must be visible and selectable inside the sheet
    const sheetScope = within(plannerSheet);
    expect(sheetScope.getByText('Tasks')).toBeTruthy();
    expect(sheetScope.getByText('Classes')).toBeTruthy();
    expect(sheetScope.getByText('Exams')).toBeTruthy();
    expect(sheetScope.getByText('Vacations')).toBeTruthy();
    expect(sheetScope.getByText('Activities')).toBeTruthy();

    fireEvent.press(sheetScope.getByText('Classes'));
    await waitFor(() => expect(view.getByText('Save Class')).toBeTruthy());
    expect(view.getByPlaceholderText('Room 204, Building A')).toBeTruthy();

    // Simulate keyboard open on tablet — sheet remains mounted and does not use Android 'height' behavior
    const kavs = view.UNSAFE_getAllByType(KeyboardAvoidingView);
    kavs.forEach((kav) => {
      expect(kav.props.behavior).toBeUndefined();
    });
    act(() => {
      (keyboardListeners.keyboardDidShow ?? []).forEach((fn) =>
        fn({ endCoordinates: { height: 280, screenY: 488, width: 1024, screenX: 0 } }),
      );
    });
    expect(view.getByTestId('planner-bottom-sheet')).toBeTruthy();

    // Close and reopen: stale form category resets to Tasks
    fireEvent.press(view.getByText('Cancel'));
    act(() => {
      (keyboardListeners.keyboardDidHide ?? []).forEach((fn) => fn({}));
    });
    addListenerSpy.mockRestore();
    fireEvent.press(view.getAllByText('Add Plan')[0]);
    await waitFor(() => expect(view.queryByText('Save Class')).toBeNull());
    expect(view.getByText(/Save \(\d+ free tasks remaining\)/)).toBeTruthy();
  });

  it('starts a standard Focus Session on Android even when Focus Lock monitoring is disabled or unavailable', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mockFocusLockNative = {
      getBlockingStatus: jest.fn(async () => ({ accessibilityEnabled: false, serviceRunning: false })),
      getInstalledApps: jest.fn(async () => []),
      startBlockingSession: jest.fn(async () => ({ id: 's1', status: 'active' })),
      stopBlockingSession: jest.fn(async () => ({ id: 's1', status: 'stopped' })),
      getActiveSession: jest.fn(async () => null),
    };

    let ctx: FocusSessionContextValue | null = null;
    function Harness() {
      ctx = useFocusSession();
      return null;
    }

    render(
      <FocusSessionProvider>
        <Harness />
      </FocusSessionProvider>,
    );

    await waitFor(() => expect(ctx?.sessionStorageReady).toBe(true));

    let started: unknown = null;
    await act(async () => {
      started = await ctx!.startProtectedSession({
        mode: 'timer',
        durationMinutes: 25,
        selection: 'manual',
        tag: 'Polity',
        tagType: 'subject',
        task: null,
      });
    });

    expect(started).toBeTruthy();
    expect(ctx!.session).toBeTruthy();
    expect(ctx!.session?.plannedSeconds).toBe(25 * 60);
    expect(ctx!.session?.subject).toBe('Polity');
    expect(ctx!.session?.focusLock).toBeUndefined();
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('throws the underlying Focus Lock error only when Focus Lock was explicitly required and unavailable', async () => {
    mockFocusLockNative = {
      getBlockingStatus: jest.fn(async () => ({ accessibilityEnabled: false, serviceRunning: false })),
      getInstalledApps: jest.fn(async () => []),
      startBlockingSession: jest.fn(async () => ({ id: 's1', status: 'active' })),
      stopBlockingSession: jest.fn(async () => ({ id: 's1', status: 'stopped' })),
      getActiveSession: jest.fn(async () => null),
    };

    let ctx: FocusSessionContextValue | null = null;
    function Harness() {
      ctx = useFocusSession();
      return null;
    }

    render(
      <FocusSessionProvider>
        <Harness />
      </FocusSessionProvider>,
    );

    await waitFor(() => expect(ctx?.sessionStorageReady).toBe(true));

    await expect(
      act(async () => {
        await ctx!.startProtectedSession({
          mode: 'timer',
          durationMinutes: 25,
          selection: 'manual',
          tag: 'Polity',
          tagType: 'subject',
          task: null,
          focusLock: { enabled: true },
        });
      }),
    ).rejects.toThrow('Android Focus Lock monitoring is unavailable.');
  });
});
