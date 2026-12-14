import './mocks/native';
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { BackHandler, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { StudyRoomParticipant } from '../lib/groupRoomRealtime';
import type { State } from '../lib/store';

const mockStorage = new Map<string, string>();
const mockBackListeners: (() => boolean)[] = [];
const mockSendSilentReaction = jest.fn(async () => undefined);

const mockNavigation = {
  navigate: jest.fn(),
  push: jest.fn(),
  setParams: jest.fn(),
  replace: jest.fn(),
  dispatch: jest.fn(),
  popTo: jest.fn(),
  goBack: jest.fn(),
  canGoBack: jest.fn(() => true),
  getState: jest.fn(() => ({ index: 0, routes: [{ name: 'DashboardRoot' }] })),
  getParent: jest.fn(() => null),
  addListener: jest.fn(() => jest.fn()),
};

const mockRoute: { params: Record<string, unknown> } = { params: {} };

const MOCK_PARTICIPANTS_BY_GROUP: Record<string, StudyRoomParticipant[]> = {
  'grp-ras': [
    {
      userId: 'user-self',
      name: 'Aarav Sharma',
      initials: 'AS',
      subject: 'Polity',
      focusSessionId: 'sess-1',
      focusStartedAt: '2026-12-14T02:00:00.000Z',
      streak: 5,
      focusing: true,
      focusSessionActive: true,
      focusSessionState: 'focusing',
      focusElapsedSeconds: 600,
      focusUpdatedAt: '2026-12-14T02:10:00.000Z',
    },
    {
      userId: 'peer-priya',
      name: 'Priya Rathore',
      initials: 'PR',
      subject: 'Rajasthan History',
      focusSessionId: 'sess-p1',
      focusStartedAt: '2026-12-14T02:00:00.000Z',
      streak: 8,
      focusing: true,
      focusSessionActive: true,
      focusSessionState: 'focusing',
      focusElapsedSeconds: 1200,
      focusUpdatedAt: '2026-12-14T02:20:00.000Z',
    },
    {
      userId: 'peer-sneha',
      name: 'Sneha Meena',
      initials: 'SM',
      subject: 'Quantitative Aptitude',
      focusSessionId: 'sess-p2',
      focusStartedAt: '2026-12-14T02:00:00.000Z',
      streak: 3,
      focusing: false,
      focusSessionActive: true,
      focusSessionState: 'paused',
      focusElapsedSeconds: 450,
      focusUpdatedAt: '2026-12-14T02:15:00.000Z',
    },
  ],
  'grp-upsc': [
    {
      userId: 'peer-rohan',
      name: 'Rohan Verma',
      initials: 'RV',
      subject: 'Indian Economy',
      focusSessionId: 'sess-p3',
      focusStartedAt: '2026-12-14T02:00:00.000Z',
      streak: 10,
      focusing: true,
      focusSessionActive: true,
      focusSessionState: 'focusing',
      focusElapsedSeconds: 1800,
      focusUpdatedAt: '2026-12-14T02:30:00.000Z',
    },
  ],
};

let mockGroupsList = [
  { id: 'grp-ras', name: 'RAS Mains 2026' },
  { id: 'grp-upsc', name: 'UPSC Dawn Batch' },
];

let mockPartnerCounts: Record<string, number> = {
  'grp-ras': 2,
  'grp-upsc': 1,
};

let mockStoreState: Partial<State> = {};

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => { mockStorage.set(key, value); }),
    removeItem: jest.fn(async (key: string) => { mockStorage.delete(key); }),
  },
}));

jest.mock('@react-navigation/native', () => {
  const ReactActual = require('react');
  return {
    NavigationContext: ReactActual.createContext(mockNavigation),
    useNavigation: () => mockNavigation,
    useRoute: () => mockRoute,
    useFocusEffect: (callback: React.EffectCallback) => ReactActual.useEffect(callback, [callback]),
  };
});

jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return {
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 20, left: 0 }),
  };
});

jest.mock('@expo/vector-icons/Ionicons', () => {
  const ReactActual = require('react');
  const { Text } = require('react-native');
  return { __esModule: true, default: ({ name, color }: { name: string; color?: string }) => ReactActual.createElement(Text, { testID: `icon-${name}`, style: { color } }, name) };
});

jest.mock('expo-blur', () => {
  const { View } = require('react-native');
  return { BlurTargetView: View, BlurView: View };
});

jest.mock('@shopify/react-native-skia', () => {
  const { View } = require('react-native');
  return {
    BlendMode: { SrcOver: 0, Plus: 1, DstOut: 2, SrcATop: 3, Multiply: 4, Screen: 5, Overlay: 6, Lighten: 7 },
    TileMode: { Clamp: 0, Repeat: 1, Mirror: 2, Decal: 3 },
    StrokeCap: { Butt: 0, Round: 1, Square: 2 },
    StrokeJoin: { Miter: 0, Round: 1, Bevel: 2 },
    PaintStyle: { Fill: 0, Stroke: 1 },
    BlurMask: View,
    Canvas: View,
    Circle: View,
    Path: View,
    Picture: View,
    Skia: { Path: { Make: () => ({ addArc: jest.fn() }) }, XYWHRect: jest.fn() },
  };
});

jest.mock('../hooks/useProceduralPicture', () => ({
  useProceduralPicture: () => null,
}));

let deskIllustrationRenderCount = 0;

jest.mock('../components/PulsingEmeraldDot', () => ({ PulsingEmeraldDot: () => null }));
jest.mock('../components/StudyDeskIllustration', () => ({
  StudyDeskIllustration: () => {
    deskIllustrationRenderCount += 1;
    return null;
  },
}));
jest.mock('../components/FocusMusicSelection', () => ({ FocusMusicSelection: () => null }));
jest.mock('../components/FocusSettingsSheet', () => ({ FocusSettingsSheet: () => null }));

jest.mock('../lib/store', () => ({
  useStore: () => ({ state: mockStoreState, dispatch: jest.fn(), streak: 1 }),
  dayKey: () => '2026-12-14',
  getUserScopedStorageKey: (key: string, userId?: string | null) => `${key}:user:${userId ?? 'local'}`,
}));

jest.mock('../lib/groupRooms', () => ({
  getActiveStudyGroups: jest.fn(async () => mockGroupsList),
}));

jest.mock('../lib/groupRoomRealtime', () => ({
  useGroupFocusPresence: () => ({
    diagnosticState: {
      sessionId: 'user-self',
      verifiedUserId: 'user-self',
      sessionExists: true,
      authTokenPresent: true,
      activeGroupMembershipMatch: true,
      topic: 'study-room:grp-ras:silent-focus',
      subscriptionStatus: 'SUBSCRIBED',
      authorizationError: null,
      subscriptionStartedBeforeAuth: false,
    },
    partnerCountsByGroup: mockPartnerCounts,
  }),
  useGroupRoomRealtime: ({ groupId, roomId }: { groupId: string; roomId: string | null }) => ({
    participants: roomId ? (MOCK_PARTICIPANTS_BY_GROUP[groupId] ?? []) : [],
    messages: [],
    phase: 'focus' as const,
    setPhase: jest.fn(),
    connected: Boolean(roomId),
    error: null,
    lastReaction: null,
    sendSilentReaction: mockSendSilentReaction,
  }),
}));

jest.mock('../lib/focusHistory', () => ({
  appendFocusHistory: jest.fn(async (_key: string, record: unknown) => [record]),
}));

const FocusCenterScreen = require('../screens/FocusCenterScreen').default as typeof import('../screens/FocusCenterScreen').default;
const GeminiFocusTimer = require('../components/GeminiFocusTimer').default as typeof import('../components/GeminiFocusTimer').default;
const { StudyChairCard } = require('../components/StudyChairCard') as typeof import('../components/StudyChairCard');
const { ThemeProvider } = require('../lib/theme') as typeof import('../lib/theme');

const safeMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 24, right: 0, bottom: 20, left: 0 },
};

describe('Focus Centre Translucent Group Silent Focus Hall Overlay', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStorage.clear();
    mockBackListeners.length = 0;
    deskIllustrationRenderCount = 0;
    mockGroupsList = [
      { id: 'grp-ras', name: 'RAS Mains 2026' },
      { id: 'grp-upsc', name: 'UPSC Dawn Batch' },
    ];
    mockPartnerCounts = { 'grp-ras': 2, 'grp-upsc': 1 };
    mockRoute.params = {
      focusSession: {
        mode: 'timer',
        durationMinutes: 25,
        selection: 'manual',
        tag: 'Polity',
        task: null,
      },
    };
    mockStoreState = {
      storageReady: true,
      user: {
        id: 'user-self',
        name: 'Aarav Sharma',
        email: 'aarav@test.dev',
        exam: 'ras',
        role: 'learner',
        joined: '2026-01-01',
      },
      settings: {
        focusDurationMinutes: 25,
        shortBreakMinutes: 5,
        longBreakMinutes: 15,
        focusThemeId: 'gemini',
        focusAnimationIntensity: 'balanced',
        reduceFocusMotion: false,
        focusMusicId: 'pure_cosmic_waves',
        focusMusicVolume: 0.65,
        focusAutoStartNextSession: true,
      } as State['settings'],
      plannerScheduleItems: [],
      plannerScheduleCompletions: {},
      plannerTaskStudySeconds: {},
      focusHistory: [],
    };
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('opens the translucent hall overlay inline, keeps timer running underneath, hides bottom controls when expanded, and toggles back via collapse or Group button', async () => {
    jest.useFakeTimers();
    const view = render(
      <SafeAreaProvider initialMetrics={safeMetrics}>
        <ThemeProvider mode="light">
          <FocusCenterScreen />
        </ThemeProvider>
      </SafeAreaProvider>,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(view.getByText('25:00')).toBeTruthy();

    // Closed Group button shows live green dot because partners are present
    expect(view.getByTestId('group-live-dot')).toBeTruthy();
    expect(view.getByTestId('focus-bottom-controls')).toBeTruthy();

    // Open Group overlay
    fireEvent.press(view.getByLabelText('Select study group'));
    expect(view.getByTestId('translucent-silent-hall-sheet')).toBeTruthy();

    // Group button turns active navy & hides green dot; bottom control bar hides completely
    const groupBtnStyle = StyleSheet.flatten(view.getByLabelText('Select study group').props.style);
    expect(groupBtnStyle.backgroundColor).toBe('#2B4C7E');
    expect(groupBtnStyle.borderColor).toBe('#1E3A63');
    expect(view.queryByTestId('group-live-dot')).toBeNull();
    expect(view.queryByTestId('focus-bottom-controls')).toBeNull();

    // Minimal interior: no redundant headers
    expect(view.queryByText(/study partners present/i)).toBeNull();
    expect(view.queryByText('STUDY FLOOR')).toBeNull();
    expect(view.queryByText('Silent Hall')).toBeNull();

    // Background Focus Centre timer AND Your Chair countdown tick without re-rendering partner cards every second!
    const rendersBeforeTick = deskIllustrationRenderCount;
    act(() => { jest.advanceTimersByTime(5_000); });
    expect(view.getAllByText('24:55').length).toBeGreaterThanOrEqual(1);
    expect(view.getByText('Focus · 24:55')).toBeTruthy();
    expect(deskIllustrationRenderCount).toBe(rendersBeforeTick);

    // Horizontal group selector strip shows both groups and live counts (1 self + partners)
    expect(view.getByTestId('group-selector-pill-grp-ras')).toBeTruthy();
    expect(view.getByTestId('group-selector-pill-grp-upsc')).toBeTruthy();

    // Seats for RAS Mains: Your Chair + Priya + Sneha -> All (3), Focusing (2), Paused (1)
    expect(view.getByText('All (3)')).toBeTruthy();
    expect(view.getByText('Focusing (2)')).toBeTruthy();
    expect(view.getByText('Paused (1)')).toBeTruthy();
    expect(view.getByText('Your Chair')).toBeTruthy();
    expect(view.getByText('Priya Rathore')).toBeTruthy();
    expect(view.getByText('Sneha Meena')).toBeTruthy();

    // Filter to Paused -> shows only Sneha
    fireEvent.press(view.getByTestId('hall-filter-paused'));
    expect(view.queryByText('Priya Rathore')).toBeNull();
    expect(view.getByText('Sneha Meena')).toBeTruthy();

    // Reset filter to All and tap partner seat -> shows frosted interaction bar & sends silent nod
    fireEvent.press(view.getByTestId('hall-filter-all'));
    fireEvent.press(view.getByText('Priya Rathore'));
    expect(view.getByTestId('selected-seat-frosted-bar')).toBeTruthy();
    await act(async () => {
      fireEvent.press(view.getByTestId('send-silent-nod-button'));
      await Promise.resolve();
    });
    expect(mockSendSilentReaction).toHaveBeenCalledWith('👋');

    // Tap collapse handle -> collapses sheet, keeps group strip visible, restores bottom controls
    fireEvent.press(view.getByTestId('hall-sheet-collapse-handle'));
    act(() => { jest.advanceTimersByTime(300); });
    expect(view.queryByTestId('translucent-silent-hall-sheet')).toBeNull();
    expect(view.getByTestId('group-selector-strip')).toBeTruthy();
    expect(view.getByTestId('focus-bottom-controls')).toBeTruthy();

    // Tap another group pill in strip -> re-expands sheet and switches seats immediately
    fireEvent.press(view.getByTestId('group-selector-pill-grp-upsc'));
    expect(view.getByTestId('translucent-silent-hall-sheet')).toBeTruthy();
    expect(view.queryByTestId('focus-bottom-controls')).toBeNull();
    expect(view.getByText('All (2)')).toBeTruthy();
    expect(view.getByText('Rohan Verma')).toBeTruthy();

    // Tap Group again -> closes overlay and restores bottom controls without navigating
    fireEvent.press(view.getByLabelText('Select study group'));
    act(() => { jest.advanceTimersByTime(300); });
    expect(view.queryByTestId('group-selector-strip')).toBeNull();
    expect(view.getByTestId('focus-bottom-controls')).toBeTruthy();
    expect(mockNavigation.navigate).not.toHaveBeenCalled();
  });

  it('closes the group overlay on Android hardware BackHandler instead of exiting Focus Centre', async () => {
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      mockBackListeners.push(handler as () => boolean);
      return { remove: jest.fn() } as ReturnType<typeof BackHandler.addEventListener>;
    });

    const view = render(
      <SafeAreaProvider initialMetrics={safeMetrics}>
        <ThemeProvider mode="light">
          <FocusCenterScreen />
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    await waitFor(() => expect(view.getByLabelText('Select study group')).toBeTruthy(), { timeout: 5000 });
    jest.useFakeTimers();

    fireEvent.press(view.getByLabelText('Select study group'));
    expect(view.getByTestId('translucent-silent-hall-sheet')).toBeTruthy();

    act(() => {
      const latest = mockBackListeners[mockBackListeners.length - 1];
      expect(latest?.()).toBe(true);
    });
    act(() => { jest.advanceTimersByTime(300); });
    expect(view.queryByTestId('translucent-silent-hall-sheet')).toBeNull();
    expect(view.getByTestId('focus-bottom-controls')).toBeTruthy();
    expect(mockNavigation.goBack).not.toHaveBeenCalled();
    expect(mockNavigation.popTo).not.toHaveBeenCalled();
  });

  it('shows empty states when no groups are joined or when a filter matches zero seats', async () => {
    mockGroupsList = [];
    mockPartnerCounts = {};

    const view = render(
      <SafeAreaProvider initialMetrics={safeMetrics}>
        <ThemeProvider mode="light">
          <FocusCenterScreen />
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    await waitFor(() => expect(view.getByLabelText('Select study group')).toBeTruthy(), { timeout: 5000 });

    // No partners -> no green dot on closed Group button
    expect(view.queryByTestId('group-live-dot')).toBeNull();

    // Opening with 0 groups shows frosted empty card with Browse Groups button
    fireEvent.press(view.getByLabelText('Select study group'));
    await waitFor(() => expect(view.getByTestId('no-groups-empty-card')).toBeTruthy());
    expect(view.getByText('No study groups joined yet')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Browse study groups'));
    expect(mockNavigation.navigate).toHaveBeenCalledWith('Groups');
    view.unmount();

    // Now test 0 paused members empty filter message
    mockGroupsList = [{ id: 'grp-upsc', name: 'UPSC Dawn Batch' }];
    const view2 = render(
      <SafeAreaProvider initialMetrics={safeMetrics}>
        <ThemeProvider mode="light">
          <FocusCenterScreen />
        </ThemeProvider>
      </SafeAreaProvider>,
    );
    await waitFor(() => expect(view2.getByLabelText('Select study group')).toBeTruthy(), { timeout: 5000 });

    fireEvent.press(view2.getByLabelText('Select study group'));
    await waitFor(() => expect(view2.getByText('Paused (0)')).toBeTruthy());
    fireEvent.press(view2.getByTestId('hall-filter-paused'));
    expect(view2.getByText('No members paused right now')).toBeTruthy();
  });

  it('applies translucentOverlay glass styling for light/dark themes and distinct Your Chair border + You badge', () => {
    const metrics = {
      width: 340,
      isMobile: true,
      isTablet: false,
      isDesktop: false,
      gridGap: 10,
      cardPadding: 8,
      cardMinHeight: 112,
      cardRadius: 16,
      containerPaddingX: 12,
      svgWidth: 42,
      svgHeight: 32,
    };
    const selfMember = {
      id: 'user-self',
      name: 'Aarav Sharma',
      initials: 'AS',
      avatarBgColor: '#2B4C7E',
      exam: null,
      state: 'focusing' as const,
      subject: 'Polity',
      topic: null,
      mode: 'Timer' as const,
      targetSeconds: 1500,
      elapsedSeconds: 300,
      startedAt: null,
    };

    const lightView = render(
      <ThemeProvider mode="light">
        <StudyChairCard
          member={selfMember}
          isCurrentUser
          isDark={false}
          metrics={metrics}
          cardWidth={100}
          onSelect={jest.fn()}
          variant="translucentOverlay"
        />
      </ThemeProvider>,
    );
    const lightStyle = StyleSheet.flatten(lightView.getByLabelText('Your chair, Focusing on Polity').props.style);
    expect(lightStyle.backgroundColor).toBe('rgba(255, 255, 255, 0.44)');
    expect(lightStyle.borderWidth).toBe(1.5);
    expect(lightStyle.borderColor).toBe('#2B4C7E');
    expect(lightStyle.borderRadius).toBe(16);
    expect(lightView.getByText('You')).toBeTruthy();
    expect(lightView.getByText('Your Chair')).toBeTruthy();
    lightView.unmount();

    const darkView = render(
      <ThemeProvider mode="dark">
        <StudyChairCard
          member={selfMember}
          isCurrentUser={false}
          isDark
          metrics={metrics}
          cardWidth={100}
          onSelect={jest.fn()}
          variant="translucentOverlay"
        />
      </ThemeProvider>,
    );
    const darkStyle = StyleSheet.flatten(darkView.getByLabelText('Aarav Sharma, Focusing on Polity').props.style);
    expect(darkStyle.backgroundColor).toBe('rgba(17, 24, 39, 0.44)');
    expect(darkStyle.borderRadius).toBe(16);
  });

  it('disables pointer events on chrome and overlay during Zen mode and restores seamlessly on Show', () => {
    const onToggleZen = jest.fn();
    const view = render(
      <SafeAreaProvider initialMetrics={safeMetrics}>
        <ThemeProvider mode="light">
          <GeminiFocusTimer
            timer={{
              totalSeconds: 1500,
              remainingSeconds: 1400,
              running: true,
              isBreak: false,
              sessionLabel: '25-minute Focus',
              modeLabel: 'TIMER',
            }}
            subject="Polity"
            groupName="Group"
            onPause={jest.fn()}
            onStop={jest.fn()}
            onBreak={jest.fn()}
            onReset={jest.fn()}
            onGroupPress={jest.fn()}
            onMusicPress={jest.fn()}
            blockedAppsCount={0}
            onManageBlockedApps={jest.fn()}
            groupOverlayOpen
            hideBottomControls={false}
            zenMode
            onToggleZenMode={onToggleZen}
          />
        </ThemeProvider>
      </SafeAreaProvider>,
    );

    // Circular timer remains visible during Zen mode + Show button is active
    expect(view.getByText('23:20')).toBeTruthy();
    expect(view.getByText('Show')).toBeTruthy();
    expect(view.getByTestId('focus-bottom-controls').props.pointerEvents).toBe('none');
    fireEvent.press(view.getByLabelText('Show timer UI'));
    expect(onToggleZen).toHaveBeenCalledTimes(1);
  });
});
