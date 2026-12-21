import React from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
const mockPopTo = jest.fn();
const mockDispatch = jest.fn();
let mockCanGoBack = true;
let mockRouteName: 'Groups' | 'DashboardRoot' = 'Groups';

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

const mockGroupsList = [
  {
    id: 'grp-joined-1',
    name: 'RAS Mains Warriors',
    privacy: 'Public' as const,
    joinMethod: 'Open Join' as const,
    memberCount: 18,
    isMember: true,
    memberRole: 'Leader',
    ownerId: 'user-1',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'grp-discover-2',
    name: 'UPSC Polity Focus Circle',
    privacy: 'Public' as const,
    joinMethod: 'Open Join' as const,
    memberCount: 12,
    isMember: false,
    memberRole: null,
    ownerId: 'user-2',
    createdAt: '2026-01-02T00:00:00.000Z',
  },
];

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
        if (prop === '__esModule') return true;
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
    Pattern: Comp,
    Ellipse: Comp,
    G: Comp,
    Line: Comp,
    Polygon: Comp,
  };
});

jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(async () => undefined),
  useAudioPlayer: () => ({
    play: jest.fn(),
    pause: jest.fn(),
    remove: jest.fn(),
    replace: jest.fn(),
    volume: 1,
    loop: false,
  }),
  useAudioPlayerStatus: () => ({ playing: false, error: null }),
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true })),
}));

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true })),
}));

jest.mock('../lib/audioPlayerLifecycle', () => ({
  AudioPlayerLifecycle: class AudioPlayerLifecycle {
    playSource = jest.fn(async () => undefined);
    pause = jest.fn();
    close = jest.fn();
  },
}));

jest.mock('../lib/supabase', () => ({
  supabaseConfigured: false,
  supabase: {},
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

jest.mock('../lib/focusSession', () => ({
  useOptionalFocusSession: () => null,
}));

jest.mock('../lib/groupRooms', () => ({
  createRoomSession: jest.fn(),
  createStudyGroup: jest.fn(),
  createStudyGroupInvite: jest.fn(),
  disbandStudyGroup: jest.fn(),
  finishRoomSession: jest.fn(),
  getStudyGroupInvitePreview: jest.fn(),
  getStudyGroupMessages: jest.fn(async () => []),
  getStudyRoomLogs: jest.fn(async () => []),
  getStudyRoomProfiles: jest.fn(async () => []),
  joinOpenStudyGroup: jest.fn(async () => undefined),
  joinStudyGroupByInvite: jest.fn(),
  leaveStudyGroup: jest.fn(),
  listDiscoverableStudyGroups: jest.fn(async () => mockGroupsList),
  listStudyGroupInvites: jest.fn(async () => []),
  reportRoomMember: jest.fn(),
  revokeStudyGroupInvite: jest.fn(),
  sendBreakRoomMessage: jest.fn(),
  sendStudyGroupMessage: jest.fn(),
  toggleStudyGroupMessageReaction: jest.fn(),
  updateRoomSession: jest.fn(),
  updateSharedRoomPhase: jest.fn(),
  updateStudyGroupMessage: jest.fn(),
}));

jest.mock('../lib/studyFriends', () => ({
  getStudyFriendRelationship: jest.fn(async () => 'none'),
  getStudyFriendsDashboard: jest.fn(async () => ({
    friends: [],
    incoming_requests: [],
    outgoing_requests: [],
    privacy: {
      allow_friend_requests: true,
      show_online_status: true,
      allow_group_invites: true,
      discoverable_in_search: true,
      share_wake_target: false,
    },
    blocked_users: [],
  })),
  respondStudyFriendRequest: jest.fn(async () => true),
  removeStudyFriend: jest.fn(async () => undefined),
  searchStudyUsers: jest.fn(async () => []),
  sendStudyFriendRequest: jest.fn(async () => 'req-1'),
  blockStudyUser: jest.fn(async () => undefined),
  unblockStudyUser: jest.fn(async () => undefined),
  updateStudyFriendPrivacy: jest.fn(async () => undefined),
}));

jest.mock('../screens/SmartStudyRoomScreen', () => ({
  SmartStudyRoomScreen: () => null,
}));

jest.mock('../components/FocusSessionSetupModal', () => ({
  FocusSessionSetupModal: () => null,
}));

const { ThemeProvider } = require('../lib/theme') as typeof import('../lib/theme');
const { SSDSThemeProvider, SSDSScreenHeader, useSSDSTheme } = require('../lib/ssds') as typeof import('../lib/ssds');
const { Shell, AppHeader } = require('../components/Shell') as typeof import('../components/Shell');
const GroupsScreen = require('../screens/GroupsScreen').default as typeof import('../screens/GroupsScreen').default;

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

describe('Groups screen dedicated header and search layout', () => {
  const originalGet = Dimensions.get.bind(Dimensions);

  beforeEach(() => {
    jest.clearAllMocks();
    mockCanGoBack = true;
    mockRouteName = 'Groups';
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

  it('replaces the global AppHeader with the dedicated SSDS header across Groups, Friends, and Requests tabs', async () => {
    const view = renderWithRealShell(<GroupsScreen />);

    await waitFor(() => {
      expect(view.getByText('RAS Mains Warriors')).toBeTruthy();
    });

    const assertNoGlobalHeaderAndDedicatedHeaderPresent = () => {
      expect(view.queryByTestId('header-more-button')).toBeNull();
      expect(view.queryByLabelText('Toggle theme')).toBeNull();
      expect(view.queryByLabelText('Notifications')).toBeNull();
      expect(view.queryByLabelText('Account synced')).toBeNull();
      expect(view.queryByText('Study Sakha')).toBeNull();

      expect(view.getByLabelText('Go back')).toBeTruthy();
      expect(view.getAllByRole('header').some((node) => node.props.children === 'Groups')).toBe(true);
      expect(view.getByTestId('app-bottom-nav')).toBeTruthy();
    };

    assertNoGlobalHeaderAndDedicatedHeaderPresent();

    // Switch to Friends tab
    await act(async () => {
      fireEvent.press(view.getByRole('tab', { name: 'Friends' }));
      await Promise.resolve();
    });
    assertNoGlobalHeaderAndDedicatedHeaderPresent();
    expect(view.getByTestId('friends-search-input')).toBeTruthy();

    // Switch to Requests tab
    await act(async () => {
      fireEvent.press(view.getByRole('tab', { name: 'Requests' }));
      await Promise.resolve();
    });
    assertNoGlobalHeaderAndDedicatedHeaderPresent();
    expect(view.getByText('No pending friend requests.')).toBeTruthy();

    // Switch back to Groups tab
    await act(async () => {
      fireEvent.press(view.getByRole('tab', { name: 'Groups' }));
      await Promise.resolve();
    });
    assertNoGlobalHeaderAndDedicatedHeaderPresent();
    expect(view.getByTestId('groups-search-input')).toBeTruthy();
  });

  it('matches Study Planner SSDSScreenHeader layout, SSDS tokens, and global AppHeader height', async () => {
    let expectedSurface = '';
    let expectedDivider = '';

    function TokenProbe() {
      const { tokens } = useSSDSTheme();
      expectedSurface = tokens.colors.surface;
      expectedDivider = tokens.colors.divider;
      return null;
    }

    const groupsView = renderWithRealShell(
      <>
        <TokenProbe />
        <GroupsScreen />
      </>
    );

    await waitFor(() => {
      expect(groupsView.getByText('RAS Mains Warriors')).toBeTruthy();
    });

    const globalHeaderView = renderWithRealShell(<AppHeader />);
    const globalSafeAreaRoot = globalHeaderView.toJSON() as any;
    const globalHeaderRoot = globalSafeAreaRoot.children[0];
    const globalOuterStyle = StyleSheet.flatten(globalHeaderRoot.props.style);
    const globalInnerRowStyle = StyleSheet.flatten(globalHeaderRoot.children[0].props.style);

    const referenceHeaderView = renderWithRealShell(
      <SSDSScreenHeader
        title="Study Planner"
        subtitle="Plan tasks, classes, exams and activities"
        onBackPress={jest.fn()}
        safeTop
        style={{ paddingTop: 24 + 7, paddingBottom: 8 }}
      />
    );
    const refSafeAreaRoot = referenceHeaderView.toJSON() as any;
    const refHeaderStyle = StyleSheet.flatten(refSafeAreaRoot.children[0].props.style);

    const safeAreaRoot = groupsView.toJSON() as any;
    const shellRoot = safeAreaRoot.children[0];
    const groupsHeaderNode = shellRoot.children[0];
    const groupsHeaderStyle = StyleSheet.flatten(groupsHeaderNode.props.style);

    expect(globalOuterStyle.paddingTop).toBe(24);
    expect(globalInnerRowStyle.minHeight).toBe(56);
    expect(groupsHeaderStyle.minHeight).toBe(refHeaderStyle.minHeight);
    expect(groupsHeaderStyle.paddingTop).toBe(refHeaderStyle.paddingTop);
    expect(groupsHeaderStyle.paddingBottom).toBe(refHeaderStyle.paddingBottom);
    expect(groupsHeaderStyle.backgroundColor).toBe(expectedSurface);
    expect(groupsHeaderStyle.borderBottomColor).toBe(expectedDivider);
    expect(groupsHeaderStyle.borderBottomWidth).toBe(refHeaderStyle.borderBottomWidth);
    expect(groupsHeaderStyle.paddingHorizontal).toBe(refHeaderStyle.paddingHorizontal);
    expect(groupsHeaderStyle.flexDirection).toBe(refHeaderStyle.flexDirection);
    expect(groupsHeaderStyle.alignItems).toBe(refHeaderStyle.alignItems);
  });

  it('positions the Groups search section below the segmented tab selector and matches Friends search field styling', async () => {
    const view = renderWithRealShell(<GroupsScreen />);

    await waitFor(() => {
      expect(view.getByText('RAS Mains Warriors')).toBeTruthy();
    });

    // Verify exact vertical hierarchy in rendered JSON tree:
    // Dedicated Header -> Segmented Tabs -> Groups Search Bar -> Group List
    const collectedTokens: string[] = [];
    const visitNode = (node: any) => {
      if (node == null) return;
      if (typeof node === 'string' || typeof node === 'number') {
        collectedTokens.push(String(node));
        return;
      }
      if (Array.isArray(node)) {
        node.forEach(visitNode);
        return;
      }
      if (node.props?.testID) {
        collectedTokens.push(String(node.props.testID));
      }
      if (Array.isArray(node.children)) {
        node.children.forEach(visitNode);
      }
    };
    visitNode(view.toJSON());

    const headerIndex = collectedTokens.indexOf('Study circles, friends and live rooms');
    const tabsIndex = collectedTokens.indexOf('groups-community-tabs');
    const searchIndex = collectedTokens.indexOf('groups-search-input');
    const listIndex = collectedTokens.indexOf('RAS Mains Warriors');

    expect(headerIndex).toBeGreaterThan(-1);
    expect(tabsIndex).toBeGreaterThan(headerIndex);
    expect(searchIndex).toBeGreaterThan(tabsIndex);
    expect(listIndex).toBeGreaterThan(searchIndex);

    // Compare Groups search field container styling against Friends search field container styling
    const groupsSearchInput = view.getByTestId('groups-search-input');
    const groupsSearchBoxStyle = StyleSheet.flatten(groupsSearchInput.parent?.props?.style);
    const groupsInputStyle = StyleSheet.flatten(groupsSearchInput.props.style);

    await act(async () => {
      fireEvent.press(view.getByRole('tab', { name: 'Friends' }));
      await Promise.resolve();
    });

    const friendsSearchInput = view.getByTestId('friends-search-input');
    const friendsSearchBoxStyle = StyleSheet.flatten(friendsSearchInput.parent?.props?.style);
    const friendsInputStyle = StyleSheet.flatten(friendsSearchInput.props.style);

    expect(groupsSearchBoxStyle.minHeight).toBe(friendsSearchBoxStyle.minHeight);
    expect(groupsSearchBoxStyle.borderRadius).toBe(friendsSearchBoxStyle.borderRadius);
    expect(groupsSearchBoxStyle.borderWidth).toBe(friendsSearchBoxStyle.borderWidth);
    expect(groupsSearchBoxStyle.borderColor).toBe(friendsSearchBoxStyle.borderColor);
    expect(groupsSearchBoxStyle.backgroundColor).toBe(friendsSearchBoxStyle.backgroundColor);
    expect(groupsSearchBoxStyle.paddingHorizontal).toBe(friendsSearchBoxStyle.paddingHorizontal);
    expect(groupsSearchBoxStyle.gap).toBe(friendsSearchBoxStyle.gap);
    expect(groupsInputStyle.fontSize).toBe(friendsInputStyle.fontSize);
    expect(groupsInputStyle.paddingVertical).toBe(friendsInputStyle.paddingVertical);
  });

  it('filters groups inline via the Groups search field and works properly across tab switches', async () => {
    const view = renderWithRealShell(<GroupsScreen />);

    await waitFor(() => {
      expect(view.getByText('RAS Mains Warriors')).toBeTruthy();
    });
    expect(view.queryByText('UPSC Polity Focus Circle')).toBeNull();

    // Search for discoverable group
    fireEvent.changeText(view.getByTestId('groups-search-input'), 'Polity');
    expect(view.getByText('UPSC Polity Focus Circle')).toBeTruthy();
    expect(view.queryByText('RAS Mains Warriors')).toBeNull();

    // Switch to Friends tab and back to Groups tab
    await act(async () => {
      fireEvent.press(view.getByRole('tab', { name: 'Friends' }));
      await Promise.resolve();
    });
    expect(view.getByTestId('friends-search-input')).toBeTruthy();

    await act(async () => {
      fireEvent.press(view.getByRole('tab', { name: 'Groups' }));
      await Promise.resolve();
    });
    expect(view.getByTestId('groups-search-input').props.value).toBe('Polity');
    expect(view.getByText('UPSC Polity Focus Circle')).toBeTruthy();

    // Non-matching search shows empty state
    fireEvent.changeText(view.getByTestId('groups-search-input'), 'NoSuchSubject');
    expect(view.getByText('No groups found')).toBeTruthy();

    // Clearing search restores joined groups list
    fireEvent.press(view.getByLabelText('Clear group search'));
    expect(view.getByText('RAS Mains Warriors')).toBeTruthy();
    expect(view.queryByText('UPSC Polity Focus Circle')).toBeNull();
  });

  it('navigates back on Go back press and preserves desktop/web Sidebar and other screens global AppHeader', async () => {
    mockCanGoBack = true;
    const view = renderWithRealShell(<GroupsScreen />);

    await waitFor(() => {
      expect(view.getByText('RAS Mains Warriors')).toBeTruthy();
    });

    fireEvent.press(view.getByLabelText('Go back'));
    expect(mockGoBack).toHaveBeenCalledTimes(1);

    mockCanGoBack = false;
    fireEvent.press(view.getByLabelText('Go back'));
    expect(mockNavigate).toHaveBeenCalledWith('DashboardRoot');

    // Desktop layout keeps Sidebar and removes global AppHeader
    jest.spyOn(Dimensions, 'get').mockImplementation((dim: 'window' | 'screen') => {
      if (dim === 'window') {
        return { width: 1280, height: 800, scale: 2, fontScale: 1 };
      }
      return originalGet(dim);
    });
    const desktopView = renderWithRealShell(<GroupsScreen />, { metrics: desktopMetrics });
    await waitFor(() => {
      expect(desktopView.getByText('RAS Mains Warriors')).toBeTruthy();
    });
    expect(desktopView.queryByTestId('header-more-button')).toBeNull();
    expect(desktopView.getByText('Collapse')).toBeTruthy();

    // Other screens using Shell still render the global AppHeader unchanged
    mockRouteName = 'DashboardRoot';
    const otherScreenView = renderWithRealShell(
      <Shell active="Dashboard" title="" scroll={false}>
        <View />
      </Shell>
    );
    expect(otherScreenView.getByTestId('header-more-button')).toBeTruthy();
    expect(otherScreenView.getByLabelText('Toggle theme')).toBeTruthy();
    expect(otherScreenView.getByLabelText('Notifications')).toBeTruthy();
    expect(otherScreenView.queryByLabelText('Go back')).toBeNull();
  });

  it('renders Group Details without Learn Together or Events tabs and preserves remaining tabs in light and dark themes', async () => {
    for (const mode of ['light', 'dark'] as const) {
      mockStoreState.settings.themeMode = mode;
      const view = renderWithRealShell(<GroupsScreen />);

      await waitFor(() => {
        expect(view.getByText('RAS Mains Warriors')).toBeTruthy();
      });

      await act(async () => {
        fireEvent.press(view.getByText('RAS Mains Warriors'));
        await Promise.resolve();
      });

      await waitFor(() => {
        expect(view.getByRole('tab', { name: /Live Study/i })).toBeTruthy();
      });

      expect(view.queryByRole('tab', { name: /Learn Together/i })).toBeNull();
      expect(view.queryByRole('tab', { name: /Events/i })).toBeNull();

      for (const tabLabel of ['Live Study', 'Chat', 'Goals', 'Members', 'Insights']) {
        const tab = view.getByRole('tab', { name: new RegExp(tabLabel, 'i') });
        expect(tab).toBeTruthy();
        await act(async () => {
          fireEvent.press(tab);
          await Promise.resolve();
        });
        expect(tab.props.accessibilityState?.selected).toBe(true);
      }

      view.unmount();
    }
    mockStoreState.settings.themeMode = 'light';
  });
});
