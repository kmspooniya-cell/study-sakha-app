import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import FocusCompletionScreen from '../screens/FocusCompletionScreen';
import { computeCompletionLayoutMetrics } from '../src/features/focus/completion/FocusCompletionScreen';
import { clampPercentage } from '../src/features/focus/completion/constants';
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
const mockWithTimingCalls: { toValue: unknown; config?: unknown }[] = [];
const mockWithRepeatCalls: { animation: unknown; numberOfReps?: number; reverse?: boolean }[] = [];
const mockCancelAnimation = jest.fn();
const mockUseFrameCallback = jest.fn();
const mockRunOnUI = jest.fn();
const mockSharedValuesInit: unknown[] = [];

jest.mock('react-native-reanimated', () => {
  const ReactActual = require('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const linear = (t: number) => t;
  return {
    __esModule: true,
    default: {
      View,
      createAnimatedComponent: (Comp: React.ComponentType<unknown>) => Comp,
    },
    createAnimatedComponent: (Comp: React.ComponentType<unknown>) => Comp,
    useSharedValue: <T,>(init: T) => {
      mockSharedValuesInit.push(init);
      return ReactActual.useRef({ value: init }).current;
    },
    useDerivedValue: <T,>(fn: () => T) => ReactActual.useRef({ value: fn() }).current,
    useAnimatedStyle: (fn: () => Record<string, unknown>) => fn(),
    useAnimatedProps: (fn: () => Record<string, unknown>) => fn(),
    useFrameCallback: () => {
      mockUseFrameCallback();
      return ReactActual.useRef({ setActive: jest.fn(), isActive: false, callbackId: 1 }).current;
    },
    withTiming: <T,>(toValue: T, config?: unknown, cb?: (finished?: boolean) => void) => {
      mockWithTimingCalls.push({ toValue, config });
      if (cb) cb(true);
      return toValue;
    },
    withRepeat: <T,>(animation: T, numberOfReps?: number, reverse?: boolean) => {
      mockWithRepeatCalls.push({ animation, numberOfReps, reverse });
      return animation;
    },
    cancelAnimation: (sv: unknown) => {
      mockCancelAnimation(sv);
    },
    runOnUI:
      <T extends (...args: never[]) => unknown>(fn: T) =>
      (...args: Parameters<T>) => {
        mockRunOnUI();
        return fn(...args);
      },
    runOnJS:
      <T extends (...args: never[]) => unknown>(fn: T) =>
      (...args: Parameters<T>) =>
        fn(...args),
    Easing: {
      linear,
      out: (fn: (t: number) => number) => fn,
      cubic: (t: number) => t,
    },
  };
});
jest.mock('@shopify/react-native-skia', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const makePath = () => ({
    moveTo: jest.fn().mockReturnThis(),
    cubicTo: jest.fn().mockReturnThis(),
    quadTo: jest.fn().mockReturnThis(),
    lineTo: jest.fn().mockReturnThis(),
    close: jest.fn().mockReturnThis(),
  });
  const makePaint = () => ({
    setAntiAlias: jest.fn(),
    setStyle: jest.fn(),
    setStrokeCap: jest.fn(),
    setColor: jest.fn(),
    setAlphaf: jest.fn(),
    setStrokeWidth: jest.fn(),
  });
  const makePicture = () => ({ dispose: jest.fn() });
  const makeRecorder = () => ({
    beginRecording: jest.fn(() => ({
      save: jest.fn(),
      restore: jest.fn(),
      translate: jest.fn(),
      rotate: jest.fn(),
      scale: jest.fn(),
      drawCircle: jest.fn(),
      drawPath: jest.fn(),
      drawRRect: jest.fn(),
    })),
    finishRecordingAsPicture: jest.fn(makePicture),
    dispose: jest.fn(),
  });
  return {
    Canvas: View,
    Picture: View,
    PaintStyle: { Fill: 0, Stroke: 1 },
    StrokeCap: { Butt: 0, Round: 1, Square: 2 },
    Skia: {
      Paint: jest.fn(makePaint),
      Path: { Make: jest.fn(makePath) },
      PictureRecorder: jest.fn(makeRecorder),
      XYWHRect: jest.fn((x: number, y: number, width: number, height: number) => ({ x, y, width, height })),
      RRectXY: jest.fn((rect: object, rx: number, ry: number) => ({ rect, rx, ry })),
      Color: jest.fn((hex: string) => new Float32Array([1, 1, 1, 1])),
    },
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
    mockWithTimingCalls.length = 0;
    mockWithRepeatCalls.length = 0;
    mockCancelAnimation.mockClear();
    mockUseFrameCallback.mockClear();
    mockRunOnUI.mockClear();
    mockSharedValuesInit.length = 0;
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

  it('cleans up entrance and celebration timers when unmounted early without creating stale callbacks', () => {
    const view = render(<FocusCompletionScreen />);
    view.unmount();
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('runs replay and medallion tap bursts cleanly without leaking timers after unmount', () => {
    const view = render(<FocusCompletionScreen />);
    act(() => {
      jest.advanceTimersByTime(1200);
    });

    const medallionBtn = view.getByLabelText('Focus completion medallion. Tap circle to celebrate.');
    fireEvent(medallionBtn, 'press', { nativeEvent: { locationX: 104, locationY: 104 } });
    fireEvent(medallionBtn, 'press', { nativeEvent: { locationX: 104, locationY: 104 } });
    view.unmount();

    act(() => {
      jest.advanceTimersByTime(2000);
    });
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('runs clockwise outer (24s) and counter-clockwise inner (32s) orbital loops once on mount without interruption', () => {
    const view = render(<FocusCompletionScreen />);

    expect(mockWithRepeatCalls).toEqual([
      { animation: 360, numberOfReps: -1, reverse: false },
      { animation: -360, numberOfReps: -1, reverse: false },
    ]);
    expect(mockWithTimingCalls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          toValue: 360,
          config: expect.objectContaining({ duration: 24000 }),
        }),
        expect.objectContaining({
          toValue: -360,
          config: expect.objectContaining({ duration: 32000 }),
        }),
      ]),
    );
    expect(mockCancelAnimation).not.toHaveBeenCalled();

    // Tapping the medallion or progressing tier must not restart or cancel orbital loops
    const medallionBtn = view.getByLabelText('Focus completion medallion. Tap circle to celebrate.');
    fireEvent(medallionBtn, 'press', { nativeEvent: { locationX: 104, locationY: 104 } });
    fireEvent.press(view.getByText('Mark as Completed'));
    act(() => {
      jest.advanceTimersByTime(1000);
    });

    expect(mockWithRepeatCalls).toHaveLength(2);
    expect(mockCancelAnimation).not.toHaveBeenCalled();

    view.unmount();
    expect(mockCancelAnimation).toHaveBeenCalledTimes(2);
  });

  it('enlarges the medallion proportionally across phones and tablets while respecting safe-area bounds', () => {
    const compactPhone = computeCompletionLayoutMetrics({
      screenWidth: 360,
      screenHeight: 640,
      insetTop: 24,
      insetBottom: 24,
      showTestControls: false,
    });
    const standardAndroid = computeCompletionLayoutMetrics({
      screenWidth: 360,
      screenHeight: 780,
      insetTop: 28,
      insetBottom: 20,
      showTestControls: false,
    });
    const largePhone = computeCompletionLayoutMetrics({
      screenWidth: 412,
      screenHeight: 915,
      insetTop: 32,
      insetBottom: 24,
      showTestControls: false,
    });
    const tablet = computeCompletionLayoutMetrics({
      screenWidth: 768,
      screenHeight: 1024,
      insetTop: 24,
      insetBottom: 20,
      showTestControls: false,
    });

    // Significantly larger than the original 208dp fixed medallion on standard/large screens
    expect(compactPhone.medallionSize).toBeGreaterThanOrEqual(208);
    expect(standardAndroid.medallionSize).toBeGreaterThanOrEqual(290);
    expect(largePhone.medallionSize).toBeGreaterThanOrEqual(330);
    expect(tablet.medallionSize).toBeGreaterThanOrEqual(380);

    // Outer orbital ring (236/208 ratio) never clips horizontally
    for (const [width, metrics] of [
      [360, compactPhone],
      [360, standardAndroid],
      [412, largePhone],
      [768, tablet],
    ] as const) {
      const outerOrbitWidth = metrics.medallionSize * (236 / 208);
      expect(outerOrbitWidth).toBeLessThan(width);
    }

    // Rendered medallion hit circle uses the enlarged responsive dimension
    const view = render(<FocusCompletionScreen />);
    const medallionBtn = view.getByLabelText('Focus completion medallion. Tap circle to celebrate.');
    expect(medallionBtn.props.style).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          width: expect.any(Number),
          height: expect.any(Number),
        }),
      ]),
    );
    const flatStyle = Object.assign({}, ...medallionBtn.props.style);
    expect(flatStyle.width).toBeGreaterThan(208);
    expect(flatStyle.width).toBe(flatStyle.height);
    view.unmount();
  });

  it('never crosses Skia JSI objects into Reanimated worklets or SharedValues and survives consecutive sessions', () => {
    const { Skia } = jest.requireMock<{
      Skia: { PictureRecorder: jest.Mock };
    }>('@shopify/react-native-skia');
    Skia.PictureRecorder.mockClear();

    for (let sessionIdx = 0; sessionIdx < 3; sessionIdx++) {
      mockRoute.params = {
        session: {
          ...initialSession,
          id: `session-${sessionIdx + 1}`,
          sessionId: `session-${sessionIdx + 1}`,
          focusedSeconds: 1500,
          actualSeconds: 1500,
          plannedSeconds: 1500,
          status: 'completed',
        },
        message: 'Great work!',
      };
      const view = render(<FocusCompletionScreen />);

      // Advance through entrance delay (260ms), side cannons (170ms), canopy showers (420ms, 860ms), and full fade-out
      act(() => {
        jest.advanceTimersByTime(6000);
      });

      expect(view.getByText('Start Another Session')).toBeTruthy();
      expect(mockUseFrameCallback).not.toHaveBeenCalled();
      expect(mockRunOnUI).not.toHaveBeenCalled();
      // Only numeric values are ever initialized into Reanimated SharedValues (never SkPicture HostObjects)
      expect(mockSharedValuesInit.every((val) => typeof val === 'number')).toBe(true);
      expect(Skia.PictureRecorder).toHaveBeenCalled();

      view.unmount();
      act(() => {
        jest.advanceTimersByTime(300);
      });
    }
  });

  it('guards non-finite dimensions, landscape layouts, and invalid percentages against NaN', () => {
    expect(clampPercentage(Number.NaN)).toBe(1);
    expect(clampPercentage(Number.POSITIVE_INFINITY)).toBe(1);
    expect(clampPercentage(120)).toBe(100);
    expect(clampPercentage(-5)).toBe(1);

    const malformedMetrics = computeCompletionLayoutMetrics({
      screenWidth: Number.NaN,
      screenHeight: -100,
      insetTop: Number.NaN,
      insetBottom: -10,
      showTestControls: false,
    });
    expect(Number.isFinite(malformedMetrics.medallionSize)).toBe(true);
    expect(malformedMetrics.medallionSize).toBeGreaterThanOrEqual(196);
    expect(Number.isFinite(malformedMetrics.contentMaxWidth)).toBe(true);
    expect(malformedMetrics.contentMaxWidth).toBeGreaterThan(0);

    const landscapeMetrics = computeCompletionLayoutMetrics({
      screenWidth: 780,
      screenHeight: 360,
      insetTop: 0,
      insetBottom: 0,
      showTestControls: false,
    });
    expect(Number.isFinite(landscapeMetrics.medallionSize)).toBe(true);
    expect(landscapeMetrics.medallionSize).toBeGreaterThanOrEqual(196);
    expect(landscapeMetrics.contentMaxWidth).toBeGreaterThan(0);
  });
});
