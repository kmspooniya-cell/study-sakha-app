import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import FocusCompletionScreen from '../screens/FocusCompletionScreen';
import type { AppStackParamList } from '../lib/navigation';
import AsyncStorage from '@react-native-async-storage/async-storage';

const mockNavigation = {
  navigate: jest.fn<(route: string, params?: object) => void>(),
  popTo: jest.fn<(route: string) => void>(),
};
const mockDispatch = jest.fn();
const initialSession: AppStackParamList['FocusCompletion']['session'] = {
  id: 'session-1',
  sessionId: 'session-1',
  startedAt: '2026-11-19T10:00:00.000Z',
  endedAt: '2026-11-19T10:02:35.000Z',
  completedAt: '2026-11-19T10:02:35.000Z',
  focusedSeconds: 155,
  actualSeconds: 155,
  plannedSeconds: 1500,
  minutes: 155 / 60,
  mode: 'stopwatch',
  status: 'saved_early',
  topic: 'Review Polity',
  subject: 'Polity',
};
const mockRoute: { params: AppStackParamList['FocusCompletion'] } = {
  params: {
    session: initialSession,
    message: 'Good Effort! Your Focus Session Has Been Saved.',
  },
};
let mockScheme: 'light' | 'dark' = 'light';
let mockThemeMode: 'light' | 'dark' | 'system' = 'light';
let mockLanguage: 'en' | 'hi' | undefined = 'en';
let mockRecordedFocusSessionIds = ['session-1'];

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('react-native-safe-area-context', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    SafeAreaView: ({ children, ...props }: { children: React.ReactNode }) =>
      React.createElement(View, props, children),
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) =>
      React.createElement(View, null, children),
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});
jest.mock('expo-linear-gradient', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    LinearGradient: ({ children, ...props }: { children?: React.ReactNode }) =>
      React.createElement(View, props, children),
  };
});
jest.mock('react-native-svg', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const MockSvg = ({ children, ...props }: { children?: React.ReactNode }) =>
    React.createElement(View, props, children);
  return {
    __esModule: true,
    default: MockSvg,
    Svg: MockSvg,
    Circle: MockSvg,
    Defs: MockSvg,
    Ellipse: MockSvg,
    G: MockSvg,
    LinearGradient: MockSvg,
    Path: MockSvg,
    RadialGradient: MockSvg,
    Rect: MockSvg,
    Stop: MockSvg,
  };
});
jest.mock('../lib/ssds', () => {
  const mocks = jest.requireActual<typeof import('./ssdsScreenMocks')>('./ssdsScreenMocks');
  return {
    ...mocks,
    useSSDSTheme: () => ({
      ...mocks.useSSDSTheme(),
      tokens: {
        ...mocks.useSSDSTheme().tokens,
        isDark: mockScheme === 'dark',
      },
    }),
  };
});
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useRoute: () => mockRoute,
}));
jest.mock('../lib/store', () => ({
  dayKey: (date: Date) => {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  },
  getUserScopedStorageKey: (key: string, userId: string | null | undefined) =>
    userId ? `${key}:user:${userId}` : key,
  useStore: () => ({
    state: {
      user: { id: 'user-1' },
      settings: { dailyGoalMin: 120, themeMode: mockThemeMode, language: mockLanguage },
      studyLog: { '2026-11-19': 42 },
      recordedFocusSessionIds: mockRecordedFocusSessionIds,
      focusHistory: [],
    },
    streak: 3,
    dispatch: mockDispatch,
  }),
}));
jest.mock('../lib/focusHistory', () => ({
  updateFocusHistoryRecord: jest.fn(() => Promise.resolve([])),
}));
jest.mock('expo-media-library', () => ({
  Asset: { create: () => Promise.resolve({}) },
  requestPermissionsAsync: () => Promise.resolve({ status: 'granted' }),
}));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: () => Promise.resolve(true),
  shareAsync: () => Promise.resolve(),
}));
jest.mock('react-native-view-shot', () => ({
  captureRef: () => Promise.resolve('file://proof.png'),
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@expo/vector-icons/Ionicons', () => ({ __esModule: true, default: () => null }));

describe('focus completion screen', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockNavigation.navigate.mockClear();
    mockNavigation.popTo.mockClear();
    mockDispatch.mockClear();
    mockRoute.params = {
      session: { ...initialSession },
      message: 'Good Effort! Your Focus Session Has Been Saved.',
    };
    mockScheme = 'light';
    mockThemeMode = 'light';
    mockLanguage = 'en';
    mockRecordedFocusSessionIds = ['session-1'];
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it.each(['light', 'dark'] as const)('renders session details in %s mode', (scheme) => {
    mockScheme = scheme;
    const view = render(<FocusCompletionScreen />);

    expect(view.getByText('FOCUSED TIME')).toBeTruthy();
    expect(view.getByText('2m 35s')).toBeTruthy();
    expect(view.getByText(/\/ 25m/)).toBeTruthy();
    expect(view.getByText('STREAK')).toBeTruthy();
    expect(view.getByText('2 Days')).toBeTruthy();
    expect(view.getByText('Resume')).toBeTruthy();
    expect(view.getByText('Mark as Completed')).toBeTruthy();
    expect(view.getByText('Statistics')).toBeTruthy();
    expect(view.getByText('Share')).toBeTruthy();
    expect(view.getByText('Home')).toBeTruthy();
    view.unmount();
  });

  it('defaults to hinglish when app language is hi or unset', () => {
    mockLanguage = 'hi';
    mockRoute.params.session = {
      ...initialSession,
      focusedSeconds: 1500,
      actualSeconds: 1500,
      plannedSeconds: 1500,
      status: 'completed',
    };
    const view = render(<FocusCompletionScreen />);
    act(() => {
      jest.advanceTimersByTime(1200);
    });

    expect(view.getByText('Zabardast! 100% Focus Pura!')).toBeTruthy();
    view.unmount();
  });

  it('resumes with the uncompleted duration and selected subject', () => {
    const view = render(<FocusCompletionScreen />);

    fireEvent.press(view.getByText('Resume'));

    expect(mockNavigation.navigate).toHaveBeenCalledWith('FocusCenter', {
      focusSession: {
        mode: 'stopwatch',
        durationMinutes: 23,
        selection: 'manual',
        tag: 'Polity',
        task: null,
      },
    });
  });

  it('shows 100% completed layout and starts another session when completed', () => {
    mockRoute.params.session = {
      ...mockRoute.params.session,
      focusedSeconds: 1500,
      actualSeconds: 1500,
      plannedSeconds: 1500,
      status: 'completed',
    };
    const view = render(<FocusCompletionScreen />);
    act(() => {
      jest.advanceTimersByTime(1200);
    });

    expect(view.getByText('3 Days')).toBeTruthy();
    expect(view.getByText('+1 Today')).toBeTruthy();
    expect(view.queryByText('Resume')).toBeNull();
    fireEvent.press(view.getByText('Start Another Session'));

    expect(mockNavigation.navigate).toHaveBeenCalledWith('FocusCenter', {
      focusSession: {
        mode: 'stopwatch',
        durationMinutes: 25,
        selection: 'manual',
        tag: 'Polity',
        task: null,
      },
    });
  });

  it('marks an early session as completed and updates store + AsyncStorage', async () => {
    await AsyncStorage.setItem(
      'study-sakha-focus-history-v1:user:user-1',
      JSON.stringify([{ id: 'session-1', completedAt: '2026-11-19T10:02:35.000Z', status: 'saved_early' }]),
    );
    const view = render(<FocusCompletionScreen />);
    act(() => {
      jest.advanceTimersByTime(1100);
    });

    fireEvent.press(view.getByText('Mark as Completed'));
    act(() => {
      jest.advanceTimersByTime(1000);
    });

    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'upsertFocusHistory',
        record: expect.objectContaining({
          id: 'session-1',
          status: 'completed',
        }),
      }),
    );
    expect(view.getByText('Start Another Session')).toBeTruthy();
  });

  it('does not report 100% completion when a completed record is short of its plan', () => {
    mockRoute.params.session = {
      ...mockRoute.params.session,
      focusedSeconds: 120,
      actualSeconds: 120,
      plannedSeconds: 1500,
      status: 'completed',
    };
    const view = render(<FocusCompletionScreen />);

    expect(view.getByText('Resume')).toBeTruthy();
    expect(view.getByText('Mark as Completed')).toBeTruthy();
    expect(view.queryByText('Start Another Session')).toBeNull();
  });

  it('shows a safe recovery screen for malformed session parameters', () => {
    mockRoute.params = { session: { id: 'broken' } } as never;
    const view = render(<FocusCompletionScreen />);

    expect(view.getByText('This focus session could not be opened.')).toBeTruthy();
    fireEvent.press(view.getByText('Return to Dashboard'));
    expect(mockNavigation.popTo).toHaveBeenCalledWith('DashboardRoot');
  });

  it('does not render a success state for an interrupted session', () => {
    mockRoute.params.session = {
      ...initialSession,
      status: 'interrupted' as never,
    };
    const view = render(<FocusCompletionScreen />);

    expect(view.getByText('This focus session could not be opened.')).toBeTruthy();
    expect(view.queryByText('Start Another Session')).toBeNull();
  });

  it('routes statistics and home to their existing screens', () => {
    const view = render(<FocusCompletionScreen />);

    fireEvent.press(view.getByText('Statistics'));
    expect(mockNavigation.navigate).toHaveBeenCalledWith('Statistics');

    fireEvent.press(view.getByText('Home'));
    expect(mockNavigation.popTo).toHaveBeenCalledWith('DashboardRoot');
  });

  it('opens the preserved Study Proof Card modal when Share is tapped', () => {
    const view = render(<FocusCompletionScreen />);

    expect(view.queryByText('Study Proof Card')).toBeNull();
    fireEvent.press(view.getByText('Share'));

    expect(view.getByText('Study Proof Card')).toBeTruthy();
    expect(view.getByText('Obsidian')).toBeTruthy();
    expect(view.getByText('Aura')).toBeTruthy();
    expect(view.getByText('Focus Pass')).toBeTruthy();
    expect(view.getByText('Swiss')).toBeTruthy();
    expect(view.getByText('Share Proof Card')).toBeTruthy();
    expect(view.getByText('Save PNG Card')).toBeTruthy();

    fireEvent.press(view.getByText('Focus Pass'));
    expect(view.getByText(/PROOF PASS/)).toBeTruthy();

    fireEvent.press(view.getByText('Post to Group'));
    expect(mockNavigation.navigate).toHaveBeenCalledWith('Groups');
  });
});
