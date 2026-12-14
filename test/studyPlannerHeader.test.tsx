import React from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
const mockPopTo = jest.fn();
const mockDispatch = jest.fn();
let mockCanGoBack = true;
let mockRouteName = 'StudyPlanner';

const mockStoreState = {
  storageReady: true,
  user: {
    id: 'user-1',
    name: 'Asha',
    email: 'asha@example.test',
    role: 'learner' as const,
    exam: 'upsc' as const,
    joined: '2026-01-01',
  },
  settings: {
    themeMode: 'light' as 'light' | 'dark' | 'system',
    language: 'en' as const,
    textScale: 1,
    accentColor: 'indigo',
    customAccentHex: null,
    highContrast: false,
    reduceMotion: true,
    animationIntensity: 'minimal' as const,
    displayScaling: 100,
    layoutDensity: 'comfortable' as const,
    backgroundId: 'none',
    backgroundOpacity: 100,
    overlayIntensity: 0,
    preferredSubjects: [],
    notifications: true,
    dailyGoalMin: 120,
    focusDurationMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    meditationDurationMinutes: 5,
    focusAutoStartNextSession: false,
    focusThemeId: 'obsidian',
    reduceFocusMotion: false,
    focusMusicVolume: 0.5,
    focusMusicId: 'deep_positive_energy',
    aiResponseLanguage: 'English',
    aiResponseLength: 'balanced' as const,
    aiDetailLevel: 'Standard',
    aiLearningMode: 'Teacher',
    aiSaveChatHistory: true,
    dashboardWidgets: { streakCard: true, dailyGoalRing: true },
  },
  plannerSettings: {
    dailyTargetHours: 3,
    weeklyTargetHours: 10,
    defaultTaskDurationMinutes: 45,
    autoCarryForward: true,
    recurringTasksEnabled: true,
    breakIntervalMinutes: 15,
    aiSuggestions: true,
  },
  notes: [],
  studyLog: {},
  results: [],
  recordedFocusSessionIds: [],
  planDone: {},
  plannerTasks: [],
  plannerTasksLoaded: true,
  plannerTaskLoadError: null,
  plannerPersistenceError: null,
  plannerDefaultOverrides: {},
  plannerDeletedDefaults: [],
  plannerScheduleItems: [],
  plannerSelectedDate: '2026-12-14',
  plannerTaskStudySeconds: {},
  plannerScheduleCompletions: {},
  announcements: [],
  notifications: [],
};

jest.mock('@react-navigation/native', () => ({
  StackActions: { popTo: (name: string) => ({ type: 'POP_TO', payload: { name } }) },
  useNavigation: () => ({
    navigate: mockNavigate,
    goBack: mockGoBack,
    canGoBack: () => mockCanGoBack,
    popTo: mockPopTo,
    dispatch: mockDispatch,
    setParams: jest.fn(),
    getState: () => ({ index: 1, routes: [{ name: 'DashboardRoot' }, { name: mockRouteName }] }),
    getParent: () => ({ getState: () => ({ history: [], routes: [] }) }),
    addListener: () => () => {},
  }),
  useRoute: () => ({ name: mockRouteName, params: undefined }),
  useFocusEffect: () => undefined,
}));

jest.mock('@expo/vector-icons/Ionicons', () => {
  const ReactActual = require('react');
  const { Text } = require('react-native');
  return {
    __esModule: true,
    default: ({ name }: { name: string }) => ReactActual.createElement(Text, null, name),
  };
});

jest.mock('lucide-react-native', () =>
  new Proxy(
    {},
    {
      get: (_target, prop) => {
        const ReactActual = require('react');
        const { Text } = require('react-native');
        return () => ReactActual.createElement(Text, null, String(prop));
      },
    }
  )
);

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

jest.mock('react-native-svg', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  const Comp = ({ children, ...props }: any) => ReactActual.createElement(View, props, children);
  return {
    __esModule: true,
    default: Comp,
    Svg: Comp,
    Defs: Comp,
    LinearGradient: Comp,
    RadialGradient: Comp,
    Stop: Comp,
    Rect: Comp,
    Circle: Comp,
    Path: Comp,
    Ellipse: Comp,
    G: Comp,
    Line: Comp,
    Polygon: Comp,
  };
});

jest.mock('../components/FocusSessionSetupModal', () => ({
  FocusSessionSetupModal: () => null,
}));

jest.mock('../lib/store', () => ({
  ...(jest.requireActual('../lib/store') as object),
  useStore: () => ({
    state: mockStoreState,
    dispatch: mockDispatch,
    unread: 2,
    syncStatus: 'synced' as const,
  }),
  getUserScopedStorageKey: (key: string, userId?: string | null) => `${key}:user:${userId ?? 'local'}`,
}));

const { ThemeProvider } = require('../lib/theme') as typeof import('../lib/theme');
const { SSDSThemeProvider, SSDSScreenHeader, useSSDSTheme } = require('../lib/ssds') as typeof import('../lib/ssds');
const { Shell, AppHeader } = require('../components/Shell') as typeof import('../components/Shell');
const StudyPlannerScreen = require('../screens/StudyPlannerScreen').default as typeof import('../screens/StudyPlannerScreen').default;

const mobileMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 24, right: 0, bottom: 20, left: 0 },
};

const desktopMetrics = {
  frame: { x: 0, y: 0, width: 1280, height: 800 },
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
};

function renderWithRealShell(
  ui: React.ReactElement,
  {
    metrics = mobileMetrics,
    mode = 'light',
  }: { metrics?: typeof mobileMetrics; mode?: 'light' | 'dark' } = {}
) {
  mockStoreState.settings.themeMode = mode;
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider mode={mode} reduceMotion>
        <SSDSThemeProvider>{ui}</SSDSThemeProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

describe('Study Planner dedicated screen header', () => {
  const originalGet = Dimensions.get.bind(Dimensions);

  beforeEach(() => {
    jest.clearAllMocks();
    mockCanGoBack = true;
    mockRouteName = 'StudyPlanner';
    jest.spyOn(Dimensions, 'get').mockImplementation((dim: 'window' | 'screen') => {
      if (dim === 'window') {
        return { width: 390, height: 844, scale: 2, fontScale: 1 };
      }
      return originalGet(dim);
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('replaces the global AppHeader with the dedicated SSDS ScreenHeader on StudyPlannerScreen', () => {
    const view = renderWithRealShell(<StudyPlannerScreen />);

    // Global header elements must NOT be present on Study Planner
    expect(view.queryByTestId('header-more-button')).toBeNull();
    expect(view.queryByLabelText('Toggle theme')).toBeNull();
    expect(view.queryByLabelText('Notifications')).toBeNull();
    expect(view.queryByLabelText('Account synced')).toBeNull();
    expect(view.queryByText('Study Sakha')).toBeNull();

    // Dedicated header elements must be present (and NOT duplicated in screen body)
    expect(view.getByLabelText('Go back')).toBeTruthy();
    expect(view.getAllByRole('header').some((node) => node.props.children === 'Study Planner')).toBe(true);
    expect(view.getAllByText('Study Planner')).toHaveLength(1);
    expect(view.getAllByText('Plan tasks, classes, exams and activities')).toHaveLength(1);

    // Bottom navigation and centered Calendar / List switcher remain intact
    expect(view.getByTestId('app-bottom-nav')).toBeTruthy();
    const switcherContainer = view.getByTestId('planner-view-switcher-container');
    expect(StyleSheet.flatten(switcherContainer.props.style)).toMatchObject({
      alignItems: 'center',
      justifyContent: 'center',
    });
    const switcher = view.getByTestId('planner-view-switcher');
    expect(StyleSheet.flatten(switcher.props.style)).toMatchObject({
      alignSelf: 'center',
    });
    expect(view.getByText('Calendar')).toBeTruthy();
    expect(view.getByText('List')).toBeTruthy();
  });

  it('matches Smart Alarm SSDSScreenHeader layout, SSDS tokens, and global AppHeader height', () => {
    let expectedSurface = '';
    let expectedDivider = '';

    function TokenProbe() {
      const { tokens } = useSSDSTheme();
      expectedSurface = tokens.colors.surface;
      expectedDivider = tokens.colors.divider;
      return null;
    }

    const plannerView = renderWithRealShell(
      <>
        <TokenProbe />
        <StudyPlannerScreen />
      </>
    );

    const globalHeaderView = renderWithRealShell(<AppHeader />);
    const globalSafeAreaRoot = globalHeaderView.toJSON() as any;
    const globalHeaderRoot = globalSafeAreaRoot.children[0];
    const globalOuterStyle = StyleSheet.flatten(globalHeaderRoot.props.style);
    const globalInnerRowStyle = StyleSheet.flatten(globalHeaderRoot.children[0].props.style);

    const alarmHeaderView = renderWithRealShell(
      <SSDSScreenHeader
        title="Smart Alarm"
        subtitle="Wake up. Show up. Stay consistent."
        onBackPress={jest.fn()}
      />
    );
    const alarmSafeAreaRoot = alarmHeaderView.toJSON() as any;
    const alarmHeaderRoot = alarmSafeAreaRoot.children[0];
    const alarmStyle = StyleSheet.flatten(alarmHeaderRoot.props.style);

    // SafeAreaProvider -> Shell root View -> children[0] is customHeader (SSDSScreenHeader)
    const safeAreaRoot = plannerView.toJSON() as any;
    const shellRoot = safeAreaRoot.children[0];
    const plannerHeaderNode = shellRoot.children[0];
    const plannerHeaderStyle = StyleSheet.flatten(plannerHeaderNode.props.style);

    // Matches AppHeader height (minHeight: 56 + insets.top) and paddingTop insets
    expect(globalOuterStyle.paddingTop).toBe(24);
    expect(globalInnerRowStyle.minHeight).toBe(56);
    expect(plannerHeaderStyle.minHeight).toBe(24 + 56);
    expect(plannerHeaderStyle.paddingTop).toBe(24 + 7);
    expect(plannerHeaderStyle.paddingBottom).toBe(8);

    // Matches Smart Alarm SSDS tokens (surface background, divider border, screenPadding)
    expect(plannerHeaderStyle.backgroundColor).toBe(expectedSurface);
    expect(plannerHeaderStyle.borderBottomColor).toBe(expectedDivider);
    expect(plannerHeaderStyle.borderBottomWidth).toBe(alarmStyle.borderBottomWidth);
    expect(plannerHeaderStyle.paddingHorizontal).toBe(alarmStyle.paddingHorizontal);
    expect(plannerHeaderStyle.flexDirection).toBe(alarmStyle.flexDirection);
    expect(plannerHeaderStyle.alignItems).toBe(alarmStyle.alignItems);
  });

  it('supports dark mode SSDS theme tokens on the dedicated header', () => {
    let darkSurface = '';
    let darkDivider = '';

    function TokenProbe() {
      const { tokens } = useSSDSTheme();
      darkSurface = tokens.colors.surface;
      darkDivider = tokens.colors.divider;
      return null;
    }

    const view = renderWithRealShell(
      <>
        <TokenProbe />
        <StudyPlannerScreen />
      </>,
      { mode: 'dark' }
    );

    const safeAreaRoot = view.toJSON() as any;
    const shellRoot = safeAreaRoot.children[0];
    const headerStyle = StyleSheet.flatten(shellRoot.children[0].props.style);
    expect(headerStyle.backgroundColor).toBe(darkSurface);
    expect(headerStyle.borderBottomColor).toBe(darkDivider);
  });

  it('navigates back to the previous screen when pressing the back arrow, with DashboardRoot fallback', () => {
    mockCanGoBack = true;
    const view = renderWithRealShell(<StudyPlannerScreen />);

    fireEvent.press(view.getByLabelText('Go back'));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
    expect(mockNavigate).not.toHaveBeenCalled();

    mockCanGoBack = false;
    fireEvent.press(view.getByLabelText('Go back'));
    expect(mockNavigate).toHaveBeenCalledWith('DashboardRoot');
  });

  it('preserves responsive desktop/web layout with Sidebar while hiding global AppHeader on StudyPlanner', () => {
    jest.spyOn(Dimensions, 'get').mockImplementation((dim: 'window' | 'screen') => {
      if (dim === 'window') {
        return { width: 1280, height: 800, scale: 2, fontScale: 1 };
      }
      return originalGet(dim);
    });

    const view = renderWithRealShell(<StudyPlannerScreen />, { metrics: desktopMetrics });

    // Global AppHeader controls must remain removed on Web/Desktop too
    expect(view.queryByTestId('header-more-button')).toBeNull();
    expect(view.queryByLabelText('Toggle theme')).toBeNull();
    expect(view.queryByLabelText('Notifications')).toBeNull();

    // Dedicated header & Sidebar remain present
    expect(view.getByLabelText('Go back')).toBeTruthy();
    expect(view.getByText('Collapse')).toBeTruthy();
    expect(view.getAllByRole('header').some((node) => node.props.children === 'Study Planner')).toBe(true);
  });

  it('does not alter the global AppHeader on other screens using Shell', () => {
    mockRouteName = 'DashboardRoot';
    const view = renderWithRealShell(
      <Shell active="Dashboard" title="" scroll={false}>
        <View />
      </Shell>
    );

    expect(view.getByTestId('header-more-button')).toBeTruthy();
    expect(view.getByLabelText('Toggle theme')).toBeTruthy();
    expect(view.getByLabelText('Notifications')).toBeTruthy();
    expect(view.queryByLabelText('Go back')).toBeNull();
  });
});
