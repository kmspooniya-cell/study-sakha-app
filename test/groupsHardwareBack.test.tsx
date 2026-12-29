import React from 'react';
import { BackHandler, Platform } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
const mockPopTo = jest.fn();
const mockDispatch = jest.fn();
let mockCanGoBack = true;
let mockStackRoutes: Array<{ name: string }> = [{ name: 'DashboardRoot' }, { name: 'Groups' }];
let mockStackIndex = 1;
let mockFocusCallbacks: Array<() => void | (() => void)> = [];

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
    getState: () => ({ index: mockStackIndex, routes: mockStackRoutes }),
    getParent: () => ({ getState: () => ({ history: [], routes: [] }) }),
    addListener: () => () => {},
  }),
  useRoute: () => ({ name: 'Groups', params: undefined }),
  useFocusEffect: (cb: () => void | (() => void)) => {
    const ReactActual = require('react');
    ReactActual.useEffect(() => {
      mockFocusCallbacks.push(cb);
      return cb();
    }, [cb]);
  },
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
const { SSDSThemeProvider } = require('../lib/ssds') as typeof import('../lib/ssds');
const GroupsScreen = require('../screens/GroupsScreen').default as typeof import('../screens/GroupsScreen').default;

const mobileMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 24, right: 0, bottom: 20, left: 0 },
};

function renderGroups() {
  return render(
    <SafeAreaProvider initialMetrics={mobileMetrics}>
      <ThemeProvider mode="light">
        <SSDSThemeProvider>
          <GroupsScreen />
        </SSDSThemeProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

describe('Groups tab Android hardware BackHandler', () => {
  const originalPlatform = Platform.OS;
  let activeBackHandlers: Array<(event: never) => boolean | null | undefined> = [];
  let removeMocks: jest.Mock[] = [];

  beforeEach(() => {
    jest.clearAllMocks();
    Platform.OS = 'android';
    mockCanGoBack = true;
    mockStackRoutes = [{ name: 'DashboardRoot' }, { name: 'Groups' }];
    mockStackIndex = 1;
    mockFocusCallbacks = [];
    activeBackHandlers = [];
    removeMocks = [];

    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      activeBackHandlers.push(handler);
      const remove = jest.fn(() => {
        activeBackHandlers = activeBackHandlers.filter((h) => h !== handler);
      });
      removeMocks.push(remove);
      return { remove } as ReturnType<typeof BackHandler.addEventListener>;
    });
  });

  afterEach(() => {
    Platform.OS = originalPlatform;
    jest.restoreAllMocks();
  });

  const pressHardwareBack = () => {
    expect(activeBackHandlers.length).toBe(1);
    let handled = false;
    act(() => {
      handled = Boolean(activeBackHandlers[activeBackHandlers.length - 1](undefined as never));
    });
    return handled;
  };

  it('registers a single BackHandler listener on Android and navigates to DashboardRoot from main screen', async () => {
    const screen = renderGroups();

    await waitFor(() => {
      expect(screen.getByText('RAS Mains Warriors')).toBeTruthy();
    });

    expect(activeBackHandlers.length).toBe(1);
    expect(pressHardwareBack()).toBe(true);
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'POP_TO', payload: { name: 'DashboardRoot' } });

    screen.unmount();
    expect(activeBackHandlers.length).toBe(0);
    expect(removeMocks.some((m) => m.mock.calls.length > 0)).toBe(true);
  });

  it('falls back to navigate("DashboardRoot") when DashboardRoot is not in the navigation stack', async () => {
    mockStackRoutes = [{ name: 'Groups' }];
    mockStackIndex = 0;

    const screen = renderGroups();

    await waitFor(() => {
      expect(screen.getByText('RAS Mains Warriors')).toBeTruthy();
    });

    expect(pressHardwareBack()).toBe(true);
    expect(mockPopTo).not.toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalledWith({ type: 'POP_TO', payload: { name: 'DashboardRoot' } });
    expect(mockNavigate).toHaveBeenCalledWith('DashboardRoot');

    screen.unmount();
  });

  it('navigates backward through nested Group screens (Settings -> Detail -> Main -> DashboardRoot) without re-registering duplicate listeners', async () => {
    const screen = renderGroups();

    await waitFor(() => {
      expect(screen.getByText('RAS Mains Warriors')).toBeTruthy();
    });

    const initialListenerCount = (BackHandler.addEventListener as jest.Mock).mock.calls.length;

    // Open group detail
    fireEvent.press(screen.getByText('RAS Mains Warriors'));
    await waitFor(() => {
      expect(screen.getByLabelText('Group settings')).toBeTruthy();
    });

    // Open group settings
    fireEvent.press(screen.getByLabelText('Group settings'));
    await waitFor(() => {
      expect(screen.getByTestId('settings-row-profile')).toBeTruthy();
    });

    // Open nested settings screen
    fireEvent.press(screen.getByTestId('settings-row-profile'));

    // Listener was not churned across nested state transitions
    expect((BackHandler.addEventListener as jest.Mock).mock.calls.length).toBe(initialListenerCount);
    expect(activeBackHandlers.length).toBe(1);

    // 1. Nested settings screen -> GroupSettings root
    expect(pressHardwareBack()).toBe(true);
    await waitFor(() => {
      expect(screen.getByTestId('settings-row-profile')).toBeTruthy();
    });

    // 2. GroupSettings root -> Group detail
    expect(pressHardwareBack()).toBe(true);
    await waitFor(() => {
      expect(screen.getByLabelText('Group settings')).toBeTruthy();
    });

    // 3. Group detail -> Group main
    expect(pressHardwareBack()).toBe(true);
    await waitFor(() => {
      expect(screen.getByText('RAS Mains Warriors')).toBeTruthy();
    });

    // 4. Group main -> DashboardRoot
    expect(pressHardwareBack()).toBe(true);
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'POP_TO', payload: { name: 'DashboardRoot' } });

    screen.unmount();
    expect(activeBackHandlers.length).toBe(0);
  });

  it('handles repeated forward/back navigation between Group main and Explore/Detail', async () => {
    const screen = renderGroups();

    await waitFor(() => {
      expect(screen.getByText('RAS Mains Warriors')).toBeTruthy();
    });

    for (let i = 0; i < 3; i += 1) {
      fireEvent.press(screen.getByText('RAS Mains Warriors'));
      await waitFor(() => {
        expect(screen.getByLabelText('Group settings')).toBeTruthy();
      });

      expect(pressHardwareBack()).toBe(true);
      await waitFor(() => {
        expect(screen.getByText('RAS Mains Warriors')).toBeTruthy();
      });
    }

    expect(activeBackHandlers.length).toBe(1);
    screen.unmount();
    expect(activeBackHandlers.length).toBe(0);
  });
});
