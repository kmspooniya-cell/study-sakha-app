import React from 'react';
import { Dimensions, FlatList, StyleSheet, View } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('../lib/ssds', () => require('./ssdsScreenMocks'));

jest.mock('@react-navigation/native', () => ({
  StackActions: { popTo: (name: string) => ({ type: 'POP_TO', payload: { name } }) },
  useNavigation: () => ({
    navigate: jest.fn(),
    popTo: jest.fn(),
    dispatch: jest.fn(),
    goBack: jest.fn(),
    getState: () => ({ index: 0, routes: [{ name: 'DashboardRoot' }] }),
    getParent: () => ({ getState: () => ({ history: [], routes: [] }) }),
    addListener: () => () => undefined,
  }),
  useRoute: () => ({ name: 'DashboardRoot', params: undefined }),
  useFocusEffect: () => undefined,
}));

jest.mock('@expo/vector-icons/Ionicons', () => ({ __esModule: true, default: () => null }));
jest.mock('expo-linear-gradient', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    LinearGradient: ({ children, style }: { children?: React.ReactNode; style?: unknown }) =>
      React.createElement(View, { style }, children),
  };
});
jest.mock('expo-blur', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    BlurView: ({ children, style }: { children?: React.ReactNode; style?: unknown }) =>
      React.createElement(View, { style }, children),
    BlurTargetView: React.forwardRef(
      ({ children, style }: { children?: React.ReactNode; style?: unknown }, _ref: unknown) =>
        React.createElement(View, { style }, children),
    ),
  };
});
jest.mock('react-native-worklets', () => ({}));
jest.mock('react-native-reanimated', () => {
  const React = require('react');
  const { View } = require('react-native');
  const Reanimated = {
    View,
    default: {
      View,
      createAnimatedComponent: (Comp: unknown) => Comp,
    },
    createAnimatedComponent: (Comp: unknown) => Comp,
    Easing: {
      out: () => () => 0,
      inOut: () => () => 0,
      cubic: () => 0,
      ease: () => 0,
      linear: () => 0,
    },
    useSharedValue: (v: unknown) => ({ value: v }),
    useAnimatedStyle: () => ({}),
    useAnimatedProps: () => ({}),
    useDerivedValue: (fn: () => unknown) => ({ value: fn() }),
    withTiming: (v: unknown) => v,
    withSpring: (v: unknown) => v,
    withRepeat: (v: unknown) => v,
    withSequence: (v: unknown) => v,
    withDelay: (_d: number, v: unknown) => v,
    cancelAnimation: () => undefined,
    interpolate: () => 0,
    Extrapolation: { CLAMP: 'clamp' },
    runOnJS: (fn: unknown) => fn,
  };
  return { __esModule: true, ...Reanimated, default: Reanimated };
});
jest.mock('../src/features/focus/completion/CelebrationShower', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    CelebrationShower: React.forwardRef((_props: unknown, ref: unknown) => {
      React.useImperativeHandle(ref, () => ({
        resetTouchWind: () => undefined,
        setTouchWind: () => undefined,
        burst: () => undefined,
        launchFullCelebration: () => undefined,
        launchCompactCelebration: () => undefined,
      }));
      return React.createElement(View);
    }),
  };
});
jest.mock('@shopify/react-native-skia', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    BlendMode: { SrcOver: 0, Plus: 1, DstOut: 2, SrcATop: 3 },
    Canvas: ({ children, style }: { children?: React.ReactNode; style?: unknown }) =>
      React.createElement(View, { style }, children),
    Picture: () => null,
  };
});
jest.mock('../hooks/useProceduralPicture', () => ({
  useProceduralPicture: () => null,
}));
jest.mock('react-native-svg', () => {
  const React = require('react');
  const { View } = require('react-native');
  const SvgMock = ({ children, ...props }: { children?: React.ReactNode }) =>
    React.createElement(View, props, children);
  return {
    __esModule: true,
    default: SvgMock,
    Svg: SvgMock,
    Circle: () => null,
    Ellipse: () => null,
    G: SvgMock,
    Line: () => null,
    Path: () => null,
    RadialGradient: SvgMock,
    Rect: () => null,
    Polygon: () => null,
    Defs: SvgMock,
    LinearGradient: SvgMock,
    Stop: () => null,
  };
});
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    clear: jest.fn(async () => undefined),
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
  },
}));
jest.mock('../lib/supabase', () => ({
  supabaseConfigured: false,
  supabase: { auth: { signInWithPassword: jest.fn(), updateUser: jest.fn() } },
}));
jest.mock('../components/FocusSessionSetupModal', () => ({
  FocusSessionSetupModal: () => null,
}));
jest.mock('../components/home/PrimaryExamBottomSheet', () => ({
  PrimaryExamBottomSheet: () => null,
}));
jest.mock('../components/MaterialSchedulePickers', () => ({
  MaterialDatePickerModal: () => null,
}));
jest.mock('../lib/store', () => ({
  ...(jest.requireActual('../lib/store') as object),
  useStore: () => ({
    state: {
      user: { id: 'u1', name: 'Asha', email: 'asha@example.test', role: 'learner', exam: 'upsc', joined: '2026-01-01' },
      settings: {
        themeMode: 'light',
        language: 'en',
        textScale: 1,
        accentColor: 'indigo',
        customAccentHex: null,
        highContrast: false,
        reduceMotion: true,
        animationIntensity: 'balanced',
        displayScaling: 100,
        layoutDensity: 'comfortable',
        backgroundId: 'none',
        backgroundOpacity: 1,
        overlayIntensity: 0,
        notifications: true,
        dailyGoalMin: 120,
        focusDurationMinutes: 25,
        shortBreakMinutes: 5,
        longBreakMinutes: 15,
        meditationDurationMinutes: 5,
        focusAutoStartNextSession: false,
        focusThemeId: 'gemini',
        reduceFocusMotion: true,
        focusMusicVolume: 0.5,
        focusMusicId: 'deep_positive_energy',
        aiResponseLanguage: 'English',
        aiResponseLength: 'balanced',
        aiDetailLevel: 'Standard',
        aiLearningMode: 'Teacher',
        aiSaveChatHistory: true,
        dashboardWidgets: { streakCard: true, dailyGoalRing: true },
        exams: [],
      },
      plannerTasks: [],
      plannerScheduleItems: [],
      plannerScheduleCompletions: {},
      plannerTaskStudySeconds: {},
      announcements: [],
      notifications: [],
    },
    streak: 4,
    todayMinutes: 60,
    unread: 0,
    syncStatus: 'synced',
    dispatch: jest.fn(),
  }),
}));

const { ThemeProvider } = require('../lib/theme') as typeof import('../lib/theme');
const DashboardScreen = require('../screens/DashboardScreen').default as typeof import('../screens/DashboardScreen').default;
const GeminiFocusTimer = require('../components/GeminiFocusTimer').default as typeof import('../components/GeminiFocusTimer').default;
const { StudyPlannerOrbit, HOMEPAGE_THEMES } = require('../components/HomepageStudyOrbit') as typeof import('../components/HomepageStudyOrbit');
const { FocusCentreGroupHallOverlay } = require('../components/FocusCentreGroupHallOverlay') as typeof import('../components/FocusCentreGroupHallOverlay');
const { FocusCompletionScreen } = require('../src/features/focus/completion/FocusCompletionScreen') as typeof import('../src/features/focus/completion/FocusCompletionScreen');

function setViewport(width: number, height: number) {
  const originalWindow = Dimensions.get('window');
  const originalScreen = Dimensions.get('screen');
  act(() => {
    Dimensions.set({
      window: { ...originalWindow, width, height },
      screen: { ...originalScreen, width, height },
    });
  });
}

function withProviders(node: React.ReactElement, width: number, height: number) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width, height },
        insets: { top: 24, right: 0, bottom: 20, left: 0 },
      }}
    >
      <ThemeProvider mode="light" reduceMotion>
        {node}
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

describe('Phase 4A Flagship Tablet Layouts', () => {
  const originalWindow = Dimensions.get('window');
  const originalScreen = Dimensions.get('screen');

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    act(() => {
      Dimensions.set({ window: originalWindow, screen: originalScreen });
    });
  });

  it('DashboardScreen stays single-column on 390x844 and switches to 2-pane Bento on 1024x768 & 720x500 landscape', () => {
    setViewport(390, 844);
    const mobileView = render(withProviders(<DashboardScreen />, 390, 844));
    expect(mobileView.queryByTestId('dashboard-bento-split')).toBeNull();

    setViewport(1024, 768);
    const tabletView = render(withProviders(<DashboardScreen />, 1024, 768));
    expect(tabletView.getByTestId('dashboard-bento-split')).toBeTruthy();

    setViewport(720, 500);
    const mediumLandscapeView = render(withProviders(<DashboardScreen />, 720, 500));
    expect(mediumLandscapeView.getByTestId('dashboard-bento-split')).toBeTruthy();
  });

  it('StudyPlannerOrbit renders cleanly inside a narrow 320dp split-screen pane', () => {
    setViewport(320, 640);
    const view = render(
      withProviders(
        <View style={{ width: 320 }}>
          <StudyPlannerOrbit
            theme={HOMEPAGE_THEMES.light}
            owlMood="IDLE"
            onOwlTap={() => undefined}
            onSelectAction={() => undefined}
            boostPercent={0}
            focusTimerRunning={false}
            focusLockActive={false}
            pendingTaskCount={2}
            isAppActive={false}
          />
        </View>,
        320,
        640,
      ),
    );
    expect(view.getByText('Focus Timer')).toBeTruthy();
  });

  it('GeminiFocusTimer renders vertical on 390x844 and 2-pane Focus Studio Split on 1024x768 & 840x440', () => {
    const timer = {
      totalSeconds: 1500,
      remainingSeconds: 1200,
      running: true,
      isBreak: false,
      sessionLabel: 'Polity Revision',
      modeLabel: 'Focus Timer',
    };

    setViewport(390, 844);
    const mobileView = render(
      withProviders(
        <GeminiFocusTimer
          timer={timer}
          subject="Polity"
          groupName="UPSC Circle"
          onPause={() => undefined}
          onStop={() => undefined}
          onBreak={() => undefined}
          onReset={() => undefined}
          onGroupPress={() => undefined}
          onMusicPress={() => undefined}
        />,
        390,
        844,
      ),
    );
    expect(mobileView.queryByTestId('focus-studio-split')).toBeNull();

    setViewport(1024, 768);
    const tabletView = render(
      withProviders(
        <GeminiFocusTimer
          timer={timer}
          subject="Polity"
          groupName="UPSC Circle"
          onPause={() => undefined}
          onStop={() => undefined}
          onBreak={() => undefined}
          onReset={() => undefined}
          onGroupPress={() => undefined}
          onMusicPress={() => undefined}
        />,
        1024,
        768,
      ),
    );
    expect(tabletView.getByTestId('focus-studio-split')).toBeTruthy();
    expect(tabletView.getByText('Polity Revision')).toBeTruthy();

    setViewport(840, 440);
    const shortLandscapeView = render(
      withProviders(
        <GeminiFocusTimer
          timer={timer}
          subject="Polity"
          groupName="UPSC Circle"
          onPause={() => undefined}
          onStop={() => undefined}
          onBreak={() => undefined}
          onReset={() => undefined}
          onGroupPress={() => undefined}
          onMusicPress={() => undefined}
        />,
        840,
        440,
      ),
    );
    expect(shortLandscapeView.getByTestId('focus-studio-split')).toBeTruthy();
  });

  it.each([
    [390, 3],
    [960, 4],
    [1280, 5],
  ])('FocusCentreGroupHallOverlay sets FlatList numColumns at %idp to %i', (width, expectedCols) => {
    setViewport(width, 900);
    const view = render(
      withProviders(
        <FocusCentreGroupHallOverlay
          isOpen
          isExpanded
          isDark={false}
          zenMode={false}
          groups={[{ id: 'g1', name: 'UPSC Circle', activeCount: 2 } as never]}
          groupsLoading={false}
          groupsError=""
          selectedGroupId="g1"
          groupMemberCounts={{ g1: 2 }}
          statusFilter="all"
          counts={{ allCount: 2, focusingCount: 2, pausedCount: 0 }}
          filteredSeats={[
            { id: 'm1', name: 'Asha', initials: 'AS', state: 'focusing', elapsedSeconds: 120, avatarBgColor: '#2B4C7E' } as never,
            { id: 'm2', name: 'Rohan', initials: 'RO', state: 'focusing', elapsedSeconds: 90, avatarBgColor: '#2E6F6B' } as never,
          ]}
          currentUserId="m1"
          selectedMember={null}
          realtimeConnected
          realtimeError={null}
          lastReaction={null}
          nodFeedback={null}
          onSelectGroup={() => undefined}
          onSelectFilter={() => undefined}
          onToggleSheetExpanded={() => undefined}
          onSelectMember={() => undefined}
          onClearSelectedMember={() => undefined}
          onSendSilentNod={() => undefined}
          onBrowseGroups={() => undefined}
        />,
        width,
        900,
      ),
    );
    const flatList = view
      .UNSAFE_getAllByType(FlatList)
      .find((node) => node.props.testID === 'silent-hall-seats-grid');
    expect(flatList?.props.numColumns).toBe(expectedCols);
  });

  it('FocusCompletionScreen renders single-column on 390x844 and 2-column split on 1024x768', () => {
    setViewport(390, 844);
    const mobileView = render(
      withProviders(
        <FocusCompletionScreen
          plannedMinutes={25}
          focusedSeconds={1500}
        />,
        390,
        844,
      ),
    );
    expect(mobileView.queryByTestId('completion-split-view')).toBeNull();

    setViewport(1024, 768);
    const tabletView = render(
      withProviders(
        <FocusCompletionScreen
          plannedMinutes={25}
          focusedSeconds={1500}
        />,
        1024,
        768,
      ),
    );
    expect(tabletView.getByTestId('completion-split-view')).toBeTruthy();
  });
});
