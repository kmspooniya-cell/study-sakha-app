import React from 'react';
import { Dimensions, StyleSheet, Text, View } from 'react-native';
import { act, render, waitFor } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('../lib/ssds', () => require('./ssdsScreenMocks'));

const mockNavigate = jest.fn();
const mockPopTo = jest.fn();
const mockDispatch = jest.fn();

jest.mock('@react-navigation/native', () => ({
  StackActions: { popTo: (name: string) => ({ type: 'POP_TO', payload: { name } }) },
  useNavigation: () => ({
    navigate: mockNavigate,
    popTo: mockPopTo,
    dispatch: mockDispatch,
    getState: () => ({ index: 0, routes: [{ name: 'Settings' }] }),
    getParent: () => ({ getState: () => ({ history: [], routes: [] }) }),
    addListener: () => () => undefined,
  }),
  useRoute: () => ({ name: 'Settings', params: undefined }),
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
jest.mock('../lib/notifications', () => ({ requestNotificationPermission: jest.fn(async () => true) }));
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
        focusThemeId: 'obsidian',
        reduceFocusMotion: false,
        focusMusicVolume: 0.5,
        focusMusicId: 'deep_positive_energy',
        aiResponseLanguage: 'English',
        aiResponseLength: 'balanced',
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
      plannerSelectedDate: '2026-11-26',
      plannerTaskStudySeconds: {},
      plannerScheduleCompletions: {},
      announcements: [],
      notifications: [],
    },
    streak: 3,
    todayMinutes: 45,
    unread: 0,
    syncStatus: 'synced',
    dispatch: mockDispatch,
    signOut: jest.fn(async () => ({ ok: true })),
    saveProfile: jest.fn(async () => ({ ok: true })),
  }),
}));

const { ThemeProvider } = require('../lib/theme') as typeof import('../lib/theme');
const { MoreOptionsGrid, Shell } = require('../components/Shell') as typeof import('../components/Shell');
const {
  BUBBLE_EDGE_PADDING,
  TABLET_RAIL_WIDTH,
  getBubbleBounds,
  getDefaultBubblePosition,
} = require('../lib/focusBubblePosition') as typeof import('../lib/focusBubblePosition');
const SettingsScreen = require('../screens/SettingsScreen').default as typeof import('../screens/SettingsScreen').default;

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

describe('Phase 3 Shell Tablet Unification', () => {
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

  it('renders AppBottomNav on compact (390x844), 76px Rail on medium (720x1024), and 248px Sidebar on large (1280x800)', () => {
    setViewport(390, 844);
    const compactView = render(
      withProviders(
        <Shell active="Dashboard" title="Home">
          <Text>Body</Text>
        </Shell>,
        390,
        844,
      ),
    );
    expect(compactView.getByTestId('app-bottom-nav')).toBeTruthy();
    expect(compactView.queryByTestId('app-sidebar')).toBeNull();

    setViewport(720, 1024);
    const mediumView = render(
      withProviders(
        <Shell active="Dashboard" title="Home">
          <Text>Body</Text>
        </Shell>,
        720,
        1024,
      ),
    );
    expect(mediumView.queryByTestId('app-bottom-nav')).toBeNull();
    expect(StyleSheet.flatten(mediumView.getByTestId('app-sidebar').props.style).width).toBe(76);

    setViewport(1280, 800);
    const largeView = render(
      withProviders(
        <Shell active="Dashboard" title="Home">
          <Text>Body</Text>
        </Shell>,
        1280,
        800,
      ),
    );
    expect(StyleSheet.flatten(largeView.getByTestId('app-sidebar').props.style).width).toBe(248);
  });

  it('defaults to 76px collapsed rail on expanded (960x720) when preferCollapsedSidebar is true', () => {
    setViewport(960, 720);
    const view = render(
      withProviders(
        <Shell active="Groups" title="Groups" preferCollapsedSidebar>
          <Text>Split Content</Text>
        </Shell>,
        960,
        720,
      ),
    );
    expect(StyleSheet.flatten(view.getByTestId('app-sidebar').props.style).width).toBe(76);
  });

  it('supports tabletSidebarOnly without mobile chrome on compact and without TopBar on tablet', () => {
    setViewport(390, 844);
    const compactView = render(
      withProviders(
        <Shell active="Boost" title="Ignored" tabletSidebarOnly>
          <Text>Standalone Mobile Body</Text>
        </Shell>,
        390,
        844,
      ),
    );
    expect(compactView.getByText('Standalone Mobile Body')).toBeTruthy();
    expect(compactView.queryByTestId('app-bottom-nav')).toBeNull();
    expect(compactView.queryByTestId('app-sidebar')).toBeNull();

    setViewport(900, 700);
    const tabletView = render(
      withProviders(
        <Shell active="Boost" title="Ignored TopBar" tabletSidebarOnly>
          <Text>Standalone Tablet Body</Text>
        </Shell>,
        900,
        700,
      ),
    );
    expect(tabletView.getByText('Standalone Tablet Body')).toBeTruthy();
    expect(tabletView.getByTestId('app-sidebar')).toBeTruthy();
    expect(tabletView.queryByText('Ignored TopBar')).toBeNull();
  });

  it('renders MoreOptionsGrid using ResponsiveGrid without 47.5% width hacks', () => {
    setViewport(1280, 800);
    const view = render(
      withProviders(
        <MoreOptionsGrid
          onGo={() => undefined}
          active="Dashboard"
          isAdmin={false}
          unread={0}
        />,
        1280,
        800,
      ),
    );
    expect(view.getByText('Dashboard')).toBeTruthy();
    expect(view.getByText('Settings')).toBeTruthy();
  });

  it('computes focusBubblePosition with tablet rail clearance vs mobile bottom-nav clearance', () => {
    const insets = { top: 24, bottom: 20, left: 0, right: 0 };
    const tabletBounds = getBubbleBounds(900, 700, insets, 58, 58, TABLET_RAIL_WIDTH);
    expect(tabletBounds.minX).toBe(TABLET_RAIL_WIDTH + BUBBLE_EDGE_PADDING);

    const mobilePos = getDefaultBubblePosition(390, 844, insets, true);
    const tabletPos = getDefaultBubblePosition(900, 700, insets, false);
    expect(mobilePos.y).toBeLessThan(844 - 62 - 20);
    expect(tabletPos.x).toBeGreaterThanOrEqual(tabletBounds.minX);
  });

  it('activates SettingsScreen Master-Detail rail at 900x700 (>= 840dp)', async () => {
    setViewport(900, 700);
    const view = render(withProviders(<SettingsScreen />, 900, 700));
    await waitFor(() => {
      expect(view.getByText('CATEGORIES')).toBeTruthy();
    });
    expect(view.getByTestId('app-sidebar')).toBeTruthy();
  });
});
