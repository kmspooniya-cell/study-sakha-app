import React from 'react';
import { Dimensions, FlatList, StyleSheet } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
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
      getState: () => ({ index: 0, routes: [{ name: 'Library' }] }),
      getParent: () => ({ getState: () => ({ history: [], routes: [] }) }),
      addListener: () => () => undefined,
    }),
    useRoute: () => ({ name: 'Library', params: undefined }),
    useFocusEffect: () => undefined,
  };
});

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
    storage: { from: () => ({ createSignedUrl: jest.fn() }) },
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
      },
      bookmarks: [],
      downloads: [],
      starred: [],
      progress: {},
      notes: [],
      results: [
        {
          id: 'res-1',
          testId: 't1',
          title: 'UPSC Prelims GS Mock 1',
          date: '2026-04-01',
          score: 78,
          maxScore: 100,
          total: 100,
          correct: 78,
          incorrect: 12,
          skipped: 10,
          accuracy: 82,
          timeSpentMin: 45,
          timeTakenSec: 2700,
          percentile: 92,
          bySubject: [{ subject: 'Polity', correct: 8, total: 10 }],
          answers: {},
        },
      ],
      studyMinutesToday: 40,
      streak: 5,
      tasks: [],
      notifications: [],
      managedContent: [],
    },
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

describe('Phase 5A Study Suite Tablet Layouts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('LibraryScreen switches hub FlatList numColumns across compact (2), expanded (3), and large (4)', () => {
    const LibraryScreen = require('../screens/LibraryScreen').default;

    setViewport(390, 844);
    const compactTree = renderWithSafeArea(<LibraryScreen />);
    const compactList = compactTree.UNSAFE_getAllByType(FlatList)[0];
    expect(compactList.props.numColumns).toBe(2);
    compactTree.unmount();

    setViewport(960, 720);
    const expandedTree = renderWithSafeArea(<LibraryScreen />);
    const expandedList = expandedTree.UNSAFE_getAllByType(FlatList)[0];
    expect(expandedList.props.numColumns).toBe(3);
    expandedTree.unmount();

    setViewport(1280, 800);
    const largeTree = renderWithSafeArea(<LibraryScreen />);
    const largeList = largeTree.UNSAFE_getAllByType(FlatList)[0];
    expect(largeList.props.numColumns).toBe(4);
    largeTree.unmount();
  });

  it('TestsScreen uses ResponsiveGrid without 47.5% card cap and scales columns on wide viewports', () => {
    const TestsScreen = require('../screens/TestsScreen').default;

    setViewport(390, 844);
    const compactTree = renderWithSafeArea(<TestsScreen />);
    const compactGrid = compactTree.getByTestId('tests-categories-grid');
    expect(React.Children.count(compactGrid.props.children)).toBe(5);
    compactTree.unmount();

    setViewport(1280, 800);
    const largeTree = renderWithSafeArea(<TestsScreen />);
    const largeGrid = largeTree.getByTestId('tests-categories-grid');
    expect(React.Children.count(largeGrid.props.children)).toBe(3);
    largeTree.unmount();
  });

  it('TestPlayerScreen renders docked palette rail on 1024x768 and hides it on 390x844', async () => {
    const TestPlayerScreen = require('../screens/TestPlayerScreen').default;

    setViewport(390, 844);
    const compactTree = renderWithSafeArea(<TestPlayerScreen />);
    await waitFor(() => {
      expect(compactTree.queryByTestId('test-player-palette-rail')).toBeNull();
    });
    compactTree.unmount();

    setViewport(1024, 768);
    const expandedTree = renderWithSafeArea(<TestPlayerScreen />);
    await waitFor(() => {
      expect(expandedTree.queryByTestId('test-player-split-view')).toBeTruthy();
      expect(expandedTree.queryByTestId('test-player-palette-rail')).toBeTruthy();
    });
    expandedTree.unmount();
  });

  it('TestResultScreen activates 2-column summary split at 960x720 (>= 840dp)', () => {
    const TestResultScreen = require('../screens/TestResultScreen').default;

    setViewport(960, 720);
    const tree = renderWithSafeArea(<TestResultScreen />);
    const split = tree.getByTestId('test-result-split-view');
    const style = StyleSheet.flatten(split.props.style);
    expect(style.flexDirection).toBe('row');
  });

  it('BookReaderScreen constrains reading prose to <= 720dp on 1024x768', () => {
    const BookReaderScreen = require('../screens/BookReaderScreen').default;

    setViewport(1024, 768);
    const tree = renderWithSafeArea(<BookReaderScreen />);
    const startReadingBtn = tree.getByText(/Start reading/i);
    fireEvent.press(startReadingBtn);

    const prose = tree.getByTestId('book-reader-prose');
    const contentStyle = StyleSheet.flatten(prose.props.contentContainerStyle);
    expect(contentStyle.maxWidth).toBeLessThanOrEqual(720);
  });

  it('CurrentAffairsScreen switches FlatList between 1 column (390dp) and 2 columns (1024dp)', () => {
    const CurrentAffairsScreen = require('../screens/CurrentAffairsScreen').default;

    setViewport(390, 844);
    const compactTree = renderWithSafeArea(<CurrentAffairsScreen />);
    const compactList = compactTree.UNSAFE_getAllByType(FlatList)[0];
    expect(compactList.props.numColumns).toBe(1);

    setViewport(1024, 768);
    const expandedTree = renderWithSafeArea(<CurrentAffairsScreen />);
    const expandedList = expandedTree.UNSAFE_getAllByType(FlatList)[0];
    expect(expandedList.props.numColumns).toBe(2);
  });
});
