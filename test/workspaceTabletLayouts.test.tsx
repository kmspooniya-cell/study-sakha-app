import React from 'react';
import { Dimensions, StyleSheet } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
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
      getState: () => ({ index: 0, routes: [{ name: 'Groups' }] }),
      getParent: () => ({ getState: () => ({ history: [], routes: [] }) }),
      addListener: () => () => undefined,
    }),
    useRoute: () => ({ name: 'Groups', params: undefined }),
    useFocusEffect: () => undefined,
  };
});

jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(async () => undefined),
  useAudioPlayer: () => ({ play: jest.fn(), pause: jest.fn(), release: jest.fn() }),
  useAudioPlayerStatus: () => ({ playing: false }),
}));
jest.mock('@expo/vector-icons/Ionicons', () => ({ __esModule: true, default: () => null }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => ({ __esModule: true, default: () => null }));
jest.mock('expo-linear-gradient', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    LinearGradient: ({ children, style }: { children?: React.ReactNode; style?: unknown }) =>
      React.createElement(View, { style }, children),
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
    RadialGradient: SvgMock,
    Rect: () => null,
    Polygon: () => null,
    Defs: SvgMock,
    LinearGradient: SvgMock,
    Stop: () => null,
  };
});
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../lib/supabase', () => ({
  supabaseConfigured: false,
  supabase: {
    auth: { signInWithPassword: jest.fn(), updateUser: jest.fn() },
    from: () => ({ select: () => ({ eq: () => ({ data: [], error: null }) }) }),
    channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
    removeChannel: jest.fn(),
  },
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
        preferredSubjects: ['Polity', 'Economy'],
      },
      notes: [],
      starred: [],
      focusHistory: [],
      studyLog: {},
      results: [],
      chat: [],
      recordedFocusSessionIds: [],
      planDone: {},
      plannerTasks: [],
      plannerTasksLoaded: true,
      plannerTaskLoadError: null,
      plannerPersistenceError: null,
      plannerDefaultOverrides: {},
      plannerDeletedDefaults: [],
      plannerScheduleItems: [],
      plannerSelectedDate: '2026-11-26',
      plannerTaskStudySeconds: {},
      plannerScheduleCompletions: {},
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
const GroupsScreen = require('../screens/GroupsScreen').default as typeof import('../screens/GroupsScreen').default;
const StudyPlannerScreen = require('../screens/StudyPlannerScreen').default as typeof import('../screens/StudyPlannerScreen').default;
const StudyPlanner = require('../screens/StudyPlanner').default as typeof import('../screens/StudyPlanner').default;
const { StudyJournalModule } = require('../screens/StudyJournal') as typeof import('../screens/StudyJournal');
const SakhaAIScreen = require('../screens/SakhaAIScreen').default as typeof import('../screens/SakhaAIScreen').default;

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

describe('Phase 4B Workspace Tablet Layouts', () => {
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

  it('GroupsScreen renders single-column on 390x844 and Master-Detail SplitView on 1024x768', async () => {
    setViewport(390, 844);
    const mobileView = render(withProviders(<GroupsScreen />, 390, 844));
    expect(mobileView.queryByTestId('groups-master-detail')).toBeNull();

    setViewport(1024, 768);
    const tabletView = render(withProviders(<GroupsScreen />, 1024, 768));
    await waitFor(() => {
      expect(tabletView.getByTestId('groups-master-detail')).toBeTruthy();
    });
    expect(tabletView.getByTestId('groups-tablet-empty-detail')).toBeTruthy();
  });

  it('StudyPlannerScreen and StudyPlanner adapt to 1024x768 vs 390x844', () => {
    setViewport(390, 844);
    const mobilePlanner = render(withProviders(<StudyPlannerScreen />, 390, 844));
    expect(mobilePlanner.getByTestId('planner-view-switcher')).toBeTruthy();
    expect(mobilePlanner.queryByTestId('planner-split-view')).toBeNull();

    setViewport(1024, 768);
    const tabletPlanner = render(withProviders(<StudyPlannerScreen />, 1024, 768));
    expect(tabletPlanner.getByTestId('planner-split-view')).toBeTruthy();
    expect(tabletPlanner.queryByTestId('planner-view-switcher')).toBeNull();

    const tabletQuickPlanner = render(withProviders(<StudyPlanner />, 1024, 768));
    expect(tabletQuickPlanner.getByText('Study Planner')).toBeTruthy();
  });

  it('StudyJournalModule renders single-column on 390x844 and 2-pane split on 1024x768', () => {
    setViewport(390, 844);
    const mobileJournal = render(withProviders(<StudyJournalModule />, 390, 844));
    expect(mobileJournal.queryByTestId('journal-split-view')).toBeNull();

    setViewport(1024, 768);
    const tabletJournal = render(withProviders(<StudyJournalModule />, 1024, 768));
    expect(tabletJournal.getByTestId('journal-split-view')).toBeTruthy();
  });

  it('SakhaAIScreen renders slide-over modal on 390x844 and collapsible history rail + 820dp column on 1024x768', () => {
    setViewport(390, 844);
    const mobileAI = render(withProviders(<SakhaAIScreen />, 390, 844));
    expect(mobileAI.queryByTestId('sakha-history-rail')).toBeNull();

    setViewport(1024, 768);
    const tabletAI = render(withProviders(<SakhaAIScreen />, 1024, 768));
    expect(tabletAI.getByTestId('sakha-history-rail')).toBeTruthy();
    expect(StyleSheet.flatten(tabletAI.getByTestId('sakha-composer-inner').props.style).maxWidth).toBe(820);

    fireEvent.press(tabletAI.getByLabelText('Collapse chat history'));
    expect(tabletAI.queryByTestId('sakha-history-rail')).toBeNull();
  });
});
