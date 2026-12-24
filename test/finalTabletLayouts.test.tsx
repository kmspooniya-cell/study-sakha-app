import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { render, waitFor } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('../lib/ssds', () => require('./ssdsScreenMocks'));

jest.mock('@react-navigation/native', () => {
  const React = require('react');
  return {
    NavigationContext: React.createContext(undefined),
    NavigationRouteContext: React.createContext(undefined),
    StackActions: { popTo: (name: string) => ({ type: 'POP_TO', payload: { name } }) },
    useNavigation: () => ({
      navigate: jest.fn(),
      popTo: jest.fn(),
      dispatch: jest.fn(),
      goBack: jest.fn(),
      canGoBack: () => true,
      getState: () => ({ index: 0, routes: [{ name: 'Statistics' }] }),
      getParent: () => ({ getState: () => ({ history: [], routes: [] }) }),
      addListener: () => () => undefined,
    }),
    useRoute: () => ({ name: 'Statistics', params: undefined }),
    useFocusEffect: (cb: () => void | (() => void)) => {
      const React = require('react');
      React.useEffect(() => cb(), []);
    },
  };
});

jest.mock('@expo/vector-icons/Ionicons', () => ({ __esModule: true, default: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => ({ __esModule: true, default: () => null }));
jest.mock('expo-linear-gradient', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    LinearGradient: ({ children, style, testID }: { children?: React.ReactNode; style?: unknown; testID?: string }) =>
      React.createElement(View, { style, testID }, children),
  };
});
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
    Polyline: () => null,
    Polygon: () => null,
    RadialGradient: SvgMock,
    Rect: () => null,
    Defs: SvgMock,
    LinearGradient: SvgMock,
    Stop: () => null,
    Text: SvgMock,
    TSpan: SvgMock,
  };
});
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../lib/supabase', () => ({
  supabaseConfigured: false,
  supabase: {
    auth: { signInWithPassword: jest.fn(), updateUser: jest.fn() },
    from: () => ({
      select: () => ({
        eq: () => ({
          in: () => Promise.resolve({ data: [], error: null }),
          data: [],
          error: null,
        }),
      }),
    }),
    channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
    removeChannel: jest.fn(),
  },
}));
jest.mock('../src/services/deviceUsageAnalyticsCache', () => ({
  ensureDeviceUsageAnalyticsLoaded: jest.fn(async (_userId: string | undefined, opts?: { onPeriodLoaded?: Function }) => {
    const period = {
      available: true,
      hasUsageAccess: true,
      dateRange: 'Today',
      totalScreenTimeMinutes: 120,
      studyMinutes: 80,
      distractionMinutes: 40,
      otherMinutes: 0,
      unlockCount: 10,
      notificationCount: 12,
      apps: [
        {
          id: 'com.study',
          name: 'Study',
          category: 'Study',
          mins: 80,
          prevMins: 60,
          notifs: 2,
          restrictedInFocus: false,
          peakWindow: '9am-11am',
          weeklyMins: [60, 80, 70, 90, 50, 40, 80],
          weeklyNotifs: [2, 1, 3, 2, 1, 0, 2],
        },
      ],
      prevTotalMins: 90,
      dailyAvgMins: 120,
      appsUsedCount: 3,
      totalNotifs: 12,
      distractionAlertCount: 2,
      studySessionsCount: 4,
      focusBlocksCount: 2,
      longestFocusMins: 45,
      peakWindow: '9am-11am',
      barLabels: ['8a', '12p'],
      barValues: [40, 80],
    };
    const perms = { usageAccess: true, notifAccess: true };
    opts?.onPeriodLoaded?.('today', { period, isHistoryPartial: false }, perms);
    return {
      status: 'ok',
      data: {
        permissions: perms,
        customCategories: {},
        restrictedPackages: [],
        periods: {
          today: { period, isHistoryPartial: false },
          yesterday: { period: null, isHistoryPartial: false },
          '7days': { period: null, isHistoryPartial: false },
          '30days': { period: null, isHistoryPartial: false },
        },
      },
    };
  }),
  refreshDeviceUsageAnalytics: jest.fn(async () => ({ status: 'empty' })),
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
      },
      bookmarks: [],
      downloads: [],
      starred: [],
      progress: {},
      notes: [],
      results: [],
      focusHistory: [],
      planDone: {},
      plannerTasks: [],
      plannerDeletedDefaults: [],
      plannerDefaultOverrides: {},
      plannerCustomTasks: [],
      plannerTaskStudySeconds: {},
      plannerScheduleItems: [],
      plannerScheduleDone: {},
      plannerScheduleSkipped: {},
      plannerScheduleOverrides: {},
      plannerDeletedScheduleIds: [],
      focusSessions: [],
      studyLog: {},
      badges: [],
      studyMinutesToday: 40,
      streak: 5,
      tasks: [],
      notifications: [],
      managedContent: [],
    },
    badges: [],
    dispatch: jest.fn(),
  }),
}));

const safeAreaInitialMetrics = {
  frame: { x: 0, y: 0, width: 1024, height: 768 },
  insets: { top: 24, bottom: 20, left: 0, right: 0 },
};

function renderWithSafeArea(ui: React.ReactElement) {
  return render(<SafeAreaProvider initialMetrics={safeAreaInitialMetrics}>{ui}</SafeAreaProvider>);
}

function setViewport(width: number, height: number) {
  const win = { width, height, scale: 2, fontScale: 1 };
  jest.spyOn(Dimensions, 'get').mockReturnValue(win as ReturnType<typeof Dimensions.get>);
  jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue(win);
}

describe('Phase 5B Final Tablet Layouts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('StatisticsScreen switches Bento grid from column (390dp) to 2-column row (1024dp)', () => {
    const StatisticsScreen = require('../screens/StatisticsScreen').default;

    setViewport(390, 844);
    const compactTree = renderWithSafeArea(<StatisticsScreen />);
    const compactBento = compactTree.getByTestId('statistics-bento-grid');
    expect(StyleSheet.flatten(compactBento.props.style).flexDirection).toBe('column');
    compactTree.unmount();

    setViewport(1024, 768);
    const expandedTree = renderWithSafeArea(<StatisticsScreen />);
    const expandedBento = expandedTree.getByTestId('statistics-bento-grid');
    expect(StyleSheet.flatten(expandedBento.props.style).flexDirection).toBe('row');
    expandedTree.unmount();
  });

  it('TaskPerformanceScreen renders SplitView side-by-side on 1024x768 and stacked on 390x844', async () => {
    const TaskPerformanceScreen = require('../screens/TaskPerformanceScreen').default;

    setViewport(390, 844);
    const compactTree = renderWithSafeArea(<TaskPerformanceScreen />);
    await waitFor(() => {
      const layout = compactTree.getByTestId('task-performance-tablet-layout');
      expect(StyleSheet.flatten(layout.props.style).flexDirection).not.toBe('row');
    });
    compactTree.unmount();

    setViewport(1024, 768);
    const expandedTree = renderWithSafeArea(<TaskPerformanceScreen />);
    await waitFor(() => {
      const layout = expandedTree.getByTestId('task-performance-tablet-layout');
      expect(StyleSheet.flatten(layout.props.style).flexDirection).toBe('row');
    });
    expandedTree.unmount();
  });

  it('FocusLockScreen renders focus-lock-split-view side-by-side on 1024x768 and stacked on 390x844', async () => {
    const FocusLockScreen = require('../screens/FocusLockScreen').default;

    setViewport(390, 844);
    const compactTree = renderWithSafeArea(<FocusLockScreen />);
    await waitFor(() => {
      const split = compactTree.getByTestId('focus-lock-split-view');
      expect(StyleSheet.flatten(split.props.style).flexDirection).not.toBe('row');
    });
    compactTree.unmount();

    setViewport(1024, 768);
    const expandedTree = renderWithSafeArea(<FocusLockScreen />);
    await waitFor(() => {
      const split = expandedTree.getByTestId('focus-lock-split-view');
      expect(StyleSheet.flatten(split.props.style).flexDirection).toBe('row');
    });
    expandedTree.unmount();
  });

  it('DeviceUsageAnalyticsScreen renders device-usage-bento as row on 1024x768 and column on 390x844', async () => {
    const { Platform } = require('react-native');
    const origOS = Platform.OS;
    Platform.OS = 'android';
    const DeviceUsageAnalyticsScreen = require('../screens/DeviceUsageAnalyticsScreen').default;

    setViewport(390, 844);
    const compactTree = renderWithSafeArea(<DeviceUsageAnalyticsScreen />);
    await waitFor(() => {
      const compactBento = compactTree.getByTestId('device-usage-bento');
      expect(StyleSheet.flatten(compactBento.props.style).flexDirection).toBe('column');
    });
    compactTree.unmount();

    setViewport(1024, 768);
    const expandedTree = renderWithSafeArea(<DeviceUsageAnalyticsScreen />);
    await waitFor(() => {
      const expandedBento = expandedTree.getByTestId('device-usage-bento');
      expect(StyleSheet.flatten(expandedBento.props.style).flexDirection).toBe('row');
    });
    expandedTree.unmount();
    Platform.OS = origOS;
  });

  it('ChairDetailBottomSheet docks as right side-sheet on 1024x768 and bottom sheet on 390x844', () => {
    const { ChairDetailBottomSheet } = require('../components/ChairDetailBottomSheet');
    const mockMember = {
      id: 'm1',
      name: 'Riya Sharma',
      initials: 'RS',
      avatarBgColor: '#4F46E5',
      state: 'focusing',
      subject: 'Polity',
      elapsedSeconds: 600,
      targetSeconds: 1800,
    };

    setViewport(390, 844);
    const compactTree = renderWithSafeArea(
      <ChairDetailBottomSheet
        member={mockMember}
        isCurrentUser={false}
        isOpen
        onClose={jest.fn()}
        isDark={false}
        onPauseToggle={jest.fn()}
        onEndSession={jest.fn()}
      />,
    );
    const compactSheet = compactTree.getByTestId('smart-room-chair-sheet');
    expect(StyleSheet.flatten(compactSheet.props.style).height).toBeUndefined();
    compactTree.unmount();

    setViewport(1024, 768);
    const expandedTree = renderWithSafeArea(
      <ChairDetailBottomSheet
        member={mockMember}
        isCurrentUser={false}
        isOpen
        onClose={jest.fn()}
        isDark={false}
        onPauseToggle={jest.fn()}
        onEndSession={jest.fn()}
      />,
    );
    const expandedSheet = expandedTree.getByTestId('smart-room-chair-sheet');
    expect(StyleSheet.flatten(expandedSheet.props.style).height).toBe('100%');
    expandedTree.unmount();
  });

  it('ProfileScreen renders 2-column profile-split-view on 1024x768 and SignUpScreen splits on 1024x768 only', () => {
    const ProfileScreen = require('../screens/ProfileScreen').default;
    const SignUpScreen = require('../screens/SignUpScreen').default;

    setViewport(1024, 768);
    const profileTree = renderWithSafeArea(<ProfileScreen />);
    const profileSplit = profileTree.getByTestId('profile-split-view');
    expect(StyleSheet.flatten(profileSplit.props.style).flexDirection).toBe('row');
    profileTree.unmount();

    setViewport(680, 1024);
    const portraitSignUp = renderWithSafeArea(<SignUpScreen />);
    expect(portraitSignUp.queryByTestId('signup-brand-pane')).toBeNull();
    portraitSignUp.unmount();

    setViewport(1024, 768);
    const landscapeSignUp = renderWithSafeArea(<SignUpScreen />);
    expect(landscapeSignUp.queryByTestId('signup-brand-pane')).toBeTruthy();
    landscapeSignUp.unmount();
  });
});
