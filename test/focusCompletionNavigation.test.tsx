import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { FocusCompletionPayload } from '../lib/focusSession';

let mockFocusEffectCallbacks: (() => void | (() => void))[] = [];
let mockFocusCleanups: ((() => void) | void)[] = [];

const mockNavigation = {
  navigate: jest.fn(),
  push: jest.fn(),
  setParams: jest.fn(),
  replace: jest.fn(),
  dispatch: jest.fn(),
  popTo: jest.fn(),
  goBack: jest.fn(),
  canGoBack: () => true,
  addListener: jest.fn(() => jest.fn()),
};
const mockRoute = { params: {} as Record<string, unknown> };
const mockStorage = new Map<string, string>();
const mockAppendFocusHistory = jest.fn(async (_key: string, record: { id: string }) => [record]);
const mockStore = {
  state: {
    storageReady: true,
    plannerTasksLoaded: true,
    plannerTaskLoadError: null,
    plannerTasks: [],
    plannerScheduleItems: [],
    plannerTaskStudySeconds: {},
    plannerScheduleCompletions: {},
    settings: { shortBreakMinutes: 5, longBreakMinutes: 15, focusDurationMinutes: 25 },
    user: { id: 'user-1', name: 'Test User', display_name: 'Test User' },
  },
  dispatch: jest.fn(),
};

jest.mock('../lib/ssds', () => require('./ssdsScreenMocks'));
jest.mock('@react-navigation/native', () => {
  const ReactActual = require('react');
  return {
    NavigationContext: ReactActual.createContext(mockNavigation),
    useNavigation: () => mockNavigation,
    useRoute: () => mockRoute,
    useFocusEffect: (callback: () => void | (() => void)) => {
      ReactActual.useEffect(() => {
        mockFocusEffectCallbacks.push(callback);
        const cleanup = callback();
        mockFocusCleanups.push(cleanup);
        return () => {
          if (typeof cleanup === 'function') cleanup();
        };
      }, [callback]);
    },
  };
});
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    SafeAreaProvider: View,
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});
jest.mock('../components/ui', () => {
  const ReactActual = require('react');
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Button: ({ label, onPress, disabled }: { label: string; onPress?: () => void; disabled?: boolean }) =>
      ReactActual.createElement(Pressable, { accessibilityRole: 'button', onPress, disabled }, ReactActual.createElement(Text, null, label)),
    Txt: ({ children }: { children: React.ReactNode }) => ReactActual.createElement(Text, null, children),
  };
});
jest.mock('@expo/vector-icons/Ionicons', () => ({ __esModule: true, default: () => null }));
jest.mock('../lib/store', () => ({
  useStore: () => mockStore,
  dayKey: () => '2026-12-24',
  getUserScopedStorageKey: (key: string) => `${key}:user-1`,
}));
jest.mock('../lib/groupRooms', () => {
  const actual = jest.requireActual<typeof import('../lib/groupRooms')>('../lib/groupRooms');
  return {
    ...actual,
    getActiveStudyGroups: jest.fn(async () => []),
    updateRoomSession: jest.fn(async () => undefined),
    finishRoomSession: jest.fn(async () => undefined),
    submitStudyMemberActivityToGroups: jest.fn(async () => ({ groupIds: [], failures: [] })),
    submitStudyMemberActivityToJoinedGroups: jest.fn(async () => ({ groupIds: [], failures: [] })),
  };
});
jest.mock('../lib/groupRoomRealtime', () => ({
  useGroupFocusPresence: jest.fn(),
  useGroupRoomRealtime: () => ({
    participants: [],
    messages: [],
    phase: 'focus',
    setPhase: jest.fn(),
    connected: false,
    error: null,
    lastReaction: null,
    sendSilentReaction: jest.fn(),
  }),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => { mockStorage.set(key, value); }),
    removeItem: jest.fn(async (key: string) => { mockStorage.delete(key); }),
  },
}));
jest.mock('../lib/focusHistory', () => ({
  appendFocusHistory: (...args: [string, { id: string }]) => mockAppendFocusHistory(...args),
}));
jest.mock('../components/GeminiFocusTimer', () => {
  const ReactActual = require('react');
  const { Pressable, Text, View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    default: ({ timer, onStop, onNavigateApp }: {
      timer: { remainingSeconds: number; running: boolean; modeLabel: string };
      onStop: () => void;
      onNavigateApp?: (route?: string) => void;
    }) => ReactActual.createElement(
      View,
      null,
      ReactActual.createElement(Text, null, timer.modeLabel),
      ReactActual.createElement(Pressable, { onPress: onStop }, ReactActual.createElement(Text, null, 'Stop Focus')),
      onNavigateApp
        ? ReactActual.createElement(Pressable, { onPress: () => onNavigateApp() }, ReactActual.createElement(Text, null, 'Hide'))
        : null,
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
    realtimeError: null,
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

const { FocusSessionProvider } = require('../lib/focusSession') as typeof import('../lib/focusSession');
const FocusCenterScreen = require('../screens/FocusCenterScreen').default as typeof import('../screens/FocusCenterScreen').default;

const safeMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
};

function renderWithProvider(onBackgroundCompletion = jest.fn<(payload: FocusCompletionPayload) => void>()) {
  return render(
    <SafeAreaProvider initialMetrics={safeMetrics}>
      <FocusSessionProvider onNavigateCompletion={onBackgroundCompletion}>
        <FocusCenterScreen />
      </FocusSessionProvider>
    </SafeAreaProvider>,
  );
}

describe('Focus Centre -> Focus Completion navigation', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockStorage.clear();
    mockRoute.params = {};
    mockFocusEffectCallbacks = [];
    mockFocusCleanups = [];
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('opens FocusCompletion instead of DashboardRoot when a 25-minute session is manually stopped at 2 minutes', async () => {
    mockRoute.params = {
      focusSession: { mode: 'timer', durationMinutes: 25, selection: 'manual', tag: 'Polity', task: null },
    };
    const view = renderWithProvider();
    await act(async () => { await Promise.resolve(); });

    act(() => jest.advanceTimersByTime(120_000));
    fireEvent.press(view.getByText('Stop Focus'));
    expect(view.getByText('End Focus Session?')).toBeTruthy();

    fireEvent.press(view.getByText('Save Session'));

    await waitFor(() => expect(mockNavigation.replace).toHaveBeenCalledTimes(1));
    expect(mockNavigation.replace).toHaveBeenCalledWith(
      'FocusCompletion',
      expect.objectContaining({
        session: expect.objectContaining({
          focusedSeconds: 120,
          actualSeconds: 120,
          plannedSeconds: 1500,
          plannedMinutes: 25,
          subject: 'Polity',
          startedAt: expect.any(String),
          endedAt: expect.any(String),
        }),
      }),
    );
    expect(mockNavigation.popTo).not.toHaveBeenCalled();
    expect(mockAppendFocusHistory).toHaveBeenCalledTimes(1);
  });

  it('opens FocusCompletion with accurate durations when manually stopped at 5 minutes', async () => {
    mockRoute.params = {
      focusSession: { mode: 'timer', durationMinutes: 25, selection: 'manual', tag: 'Economy', task: null },
    };
    const view = renderWithProvider();
    await act(async () => { await Promise.resolve(); });

    act(() => jest.advanceTimersByTime(300_000));
    fireEvent.press(view.getByText('Stop Focus'));
    expect(view.getByText('End Focus Session?')).toBeTruthy();

    fireEvent.press(view.getByText('Save Session'));

    await waitFor(() => expect(mockNavigation.replace).toHaveBeenCalledTimes(1));
    expect(mockNavigation.replace).toHaveBeenCalledWith(
      'FocusCompletion',
      expect.objectContaining({
        session: expect.objectContaining({
          focusedSeconds: 300,
          actualSeconds: 300,
          plannedSeconds: 1500,
          plannedMinutes: 25,
          subject: 'Economy',
          startedAt: expect.any(String),
          endedAt: expect.any(String),
        }),
      }),
    );
    expect(mockNavigation.popTo).not.toHaveBeenCalled();
  });

  it('preserves natural session completion navigation to FocusCompletion', async () => {
    mockRoute.params = {
      focusSession: { mode: 'timer', durationMinutes: 1, selection: null, tag: '', task: null },
    };
    renderWithProvider();
    await act(async () => { await Promise.resolve(); });

    act(() => jest.advanceTimersByTime(60_000));

    await waitFor(() => expect(mockNavigation.replace).toHaveBeenCalledTimes(1));
    expect(mockNavigation.replace).toHaveBeenCalledWith(
      'FocusCompletion',
      expect.objectContaining({
        session: expect.objectContaining({
          focusedSeconds: 60,
          actualSeconds: 60,
          plannedSeconds: 60,
          status: 'completed',
        }),
      }),
    );
    expect(mockNavigation.popTo).not.toHaveBeenCalled();
  });

  it('navigates to FocusCompletion after navigating away and returning to Focus Centre', async () => {
    mockRoute.params = {
      focusSession: { mode: 'timer', durationMinutes: 25, selection: 'manual', tag: 'History', task: null },
    };
    const view = renderWithProvider();
    await act(async () => { await Promise.resolve(); });

    // Minimize / navigate away
    fireEvent.press(view.getByText('Hide'));
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);

    // Simulate screen blur and subsequent re-focus when returning to Focus Centre
    act(() => {
      mockFocusCleanups.forEach((cleanup) => {
        if (typeof cleanup === 'function') cleanup();
      });
      mockFocusCleanups = mockFocusEffectCallbacks.map((cb) => cb());
    });

    act(() => jest.advanceTimersByTime(125_000));
    fireEvent.press(view.getByText('Stop Focus'));
    fireEvent.press(view.getByText('Save Session'));

    await waitFor(() => expect(mockNavigation.replace).toHaveBeenCalledTimes(1));
    expect(mockNavigation.replace).toHaveBeenCalledWith(
      'FocusCompletion',
      expect.objectContaining({
        session: expect.objectContaining({
          focusedSeconds: 125,
          plannedSeconds: 1500,
          subject: 'History',
        }),
      }),
    );
    expect(mockNavigation.popTo).not.toHaveBeenCalled();
  });
});
