import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockStorage = new Map<string, string>();
const mockCreateStudyGroup = jest.fn(async () => undefined);
const mockListDiscoverableStudyGroups = jest.fn(async () => [
  {
    id: 'grp-existing',
    name: 'Existing Study Circle',
    privacy: 'Public' as const,
    joinMethod: 'Open Join' as const,
    ownerId: 'user-1',
    createdAt: '2026-12-01T00:00:00.000Z',
    memberCount: 12,
    isMember: true,
    memberRole: 'Member',
  },
]);

const mockRequestMediaPermissions = jest.fn(async () => ({ granted: true, status: 'granted' }));
const mockLaunchImageLibrary = jest.fn(async (_opts: unknown) => ({
  canceled: false,
  assets: [{ uri: 'file:///mock/group-photo.jpg', mimeType: 'image/jpeg' }],
}));

jest.mock('../lib/ssds', () => require('./ssdsScreenMocks'));

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStorage.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      mockStorage.delete(key);
    }),
  },
}));

jest.mock('expo-linear-gradient', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  return {
    LinearGradient: ({ children, ...rest }: { children?: React.ReactNode }) =>
      ReactActual.createElement(View, rest, children),
  };
});

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: () => mockRequestMediaPermissions(),
  launchImageLibraryAsync: (opts: unknown) => mockLaunchImageLibrary(opts),
}));

jest.mock('react-native-svg', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  const Stub = ({ children, ...rest }: { children?: React.ReactNode }) =>
    ReactActual.createElement(View, rest, children);
  return {
    __esModule: true,
    default: Stub,
    Svg: Stub,
    Defs: Stub,
    LinearGradient: Stub,
    RadialGradient: Stub,
    Stop: Stub,
    Ellipse: Stub,
    Path: Stub,
    Circle: Stub,
    Rect: Stub,
  };
});

jest.mock('lucide-react-native', () => {
  const ReactActual = require('react');
  const { Text } = require('react-native');
  return new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === '__esModule') return true;
        return (props: Record<string, unknown>) =>
          ReactActual.createElement(Text, { accessibilityLabel: props.accessibilityLabel ?? String(prop) }, String(prop));
      },
    }
  );
});

const mockNav = {
  navigate: jest.fn(),
  push: jest.fn(),
  replace: jest.fn(),
  goBack: jest.fn(),
  popTo: jest.fn(),
  setParams: jest.fn(),
  getParent: () => null,
  getState: () => ({ index: 0, routes: [{ name: 'Groups' }] }),
  addListener: jest.fn(() => jest.fn()),
};

jest.mock('@react-navigation/native', () => {
  const ReactActual = require('react');
  return {
    NavigationContext: ReactActual.createContext(mockNav),
    useNavigation: () => mockNav,
    useRoute: () => ({ key: 'Groups-1', name: 'Groups', params: undefined }),
    useFocusEffect: jest.fn(),
    useIsFocused: () => true,
  };
});

jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

jest.mock('../components/Shell', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  return {
    Shell: ({ children }: { children: React.ReactNode }) => ReactActual.createElement(View, null, children),
    useLayout: () => ({ width: 390, isMobile: true, isTablet: false, isDesktop: false }),
  };
});

jest.mock('../lib/theme', () => {
  const actual = jest.requireActual<typeof import('../lib/theme')>('../lib/theme');
  return {
    ...actual,
    useTheme: () => ({
      mode: 'light',
      scheme: 'light',
      f: (n: number) => n,
      reduceMotion: false,
      animationIntensity: 'balanced',
      layoutDensity: 'comfortable',
      colors: actual.lightPalette,
    }),
  };
});

jest.mock('../lib/store', () => ({
  useStore: () => ({
    state: {
      user: {
        id: 'user-1',
        name: 'Aarav',
        display_name: 'Aarav',
        email: 'aarav@example.com',
      },
      settings: { language: 'en' },
    },
    dispatch: jest.fn(),
    streak: 5,
  }),
  dayKey: () => '2026-12-16',
  getUserScopedStorageKey: (key: string, userId?: string | null) => `${key}:user:${userId ?? 'local'}`,
}));

jest.mock('../lib/focusSession', () => ({
  useOptionalFocusSession: () => null,
}));

jest.mock('../lib/supabase', () => ({
  supabaseConfigured: true,
  supabase: {
    channel: jest.fn(() => {
      const ch: Record<string, unknown> = {};
      ch.on = jest.fn(() => ch);
      ch.subscribe = jest.fn(() => ch);
      ch.unsubscribe = jest.fn(async () => 'ok');
      return ch;
    }),
    removeChannel: jest.fn(async () => 'ok'),
    auth: {
      getSession: jest.fn(async () => ({
        data: { session: { access_token: 'tok-1', user: { id: 'user-1' } } },
      })),
    },
  },
}));

jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(async () => undefined),
  useAudioPlayer: () => ({ play: jest.fn(), pause: jest.fn(), replace: jest.fn(), seekTo: jest.fn(async () => undefined), loop: false }),
  useAudioPlayerStatus: () => ({ playing: false, error: null }),
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => {}),
}));

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true })),
}));

jest.mock('../lib/groupRooms', () => {
  const actual = jest.requireActual<typeof import('../lib/groupRooms')>('../lib/groupRooms');
  return {
    ...actual,
    createStudyGroup: (...args: unknown[]) => mockCreateStudyGroup(...(args as [])),
    listDiscoverableStudyGroups: (...args: unknown[]) => mockListDiscoverableStudyGroups(...(args as [])),
    getStudyGroupMessages: jest.fn(async () => []),
    getStudyRoomLogs: jest.fn(async () => []),
    getStudyRoomProfiles: jest.fn(async () => []),
  };
});

jest.mock('../lib/groupRoomRealtime', () => ({
  useGroupRoomRealtime: () => ({
    participants: [],
    messages: [],
    phase: 'focus',
    setPhase: jest.fn(),
    connected: true,
    error: null,
    lastReaction: null,
    sendSilentReaction: jest.fn(),
  }),
}));

jest.mock('../screens/SmartStudyRoomScreen', () => ({
  SmartStudyRoomScreen: () => null,
}));

import { CreateGroupModal } from '../src/features/groups/components/CreateGroupModal';
import { BITMOJI_LIBRARY } from '../src/features/groups/types/groupCreator';
import GroupsScreen from '../screens/GroupsScreen';

const safeMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

describe('Create Study Group 3-Step Flow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStorage.clear();
  });

  it('starts completely blank with zero pre-filled values, enforces strict Step 1 validation, and preserves state on Back', async () => {
    const onCreateGroup = jest.fn(async () => undefined);
    const onClose = jest.fn();

    const view = render(
      <SafeAreaProvider initialMetrics={safeMetrics}>
        <CreateGroupModal visible={true} onClose={onClose} onCreateGroup={onCreateGroup} isDark={false} />
      </SafeAreaProvider>
    );

    // Zero pre-filled values: 3 "Select" rows, empty name, no TIP banner
    expect(view.getAllByText('Select').length).toBe(3);
    expect(view.getByText('0/200')).toBeTruthy();
    expect(view.queryByText(/TIP/i)).toBeNull();
    expect(view.getByText('Step 1 of 3 • Circle Details')).toBeTruthy();

    // Strict validation order: Name -> Category -> Daily goal -> Capacity
    fireEvent.press(view.getByLabelText('Next 1/3'));
    expect(view.getByText('Please enter a group name to continue.')).toBeTruthy();

    fireEvent.changeText(view.getByPlaceholderText('Enter group name'), 'RAS Focus Warriors');
    expect(view.queryByText('Please enter a group name to continue.')).toBeNull();

    fireEvent.press(view.getByLabelText('Next 1/3'));
    expect(view.getByText('Please select a category to continue.')).toBeTruthy();

    fireEvent.press(view.getByLabelText('Select Category'));
    fireEvent.press(view.getByText('RPSC · RAS & Allied Services'));
    expect(view.queryByText('Please select a category to continue.')).toBeNull();

    fireEvent.press(view.getByLabelText('Next 1/3'));
    expect(view.getByText('Please select a daily goal time to continue.')).toBeTruthy();

    fireEvent.press(view.getByLabelText('Select Daily goal time'));
    expect(view.getByText('--')).toBeTruthy();
    const eightHourNodes = view.getAllByText('8h');
    fireEvent.press(eightHourNodes[eightHourNodes.length - 1]);
    fireEvent.press(view.getByLabelText('Done'));
    expect(view.queryByText('Please select a daily goal time to continue.')).toBeNull();

    fireEvent.press(view.getByLabelText('Next 1/3'));
    expect(view.getByText('Please select group capacity to continue.')).toBeTruthy();

    fireEvent.press(view.getByLabelText('Select Capacity'));
    expect(view.getByText('--')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Increase capacity'));
    expect(view.getByText('people')).toBeTruthy();
    expect(view.getAllByText('2').length).toBeGreaterThanOrEqual(2);
    fireEvent.press(view.getByText('20'));
    fireEvent.press(view.getByLabelText('Done'));

    // Optional password & intro
    fireEvent.changeText(view.getByPlaceholderText('Optional password'), 'secret123');
    fireEvent.changeText(
      view.getByPlaceholderText('Write a short introduction for your group...'),
      'Daily 8h target for RAS 2026'
    );
    expect(view.getByText('28/200')).toBeTruthy();

    // Advance to Step 2
    fireEvent.press(view.getByLabelText('Next 1/3'));
    expect(view.getByText('Step 2 of 3 • Join Privacy')).toBeTruthy();
    expect(view.getByLabelText('Next 2/3').props.accessibilityState.disabled).toBe(true);

    // Select Join method -> enables Next 2/3
    fireEvent.press(view.getByText('Join now'));
    expect(view.getByLabelText('Next 2/3').props.accessibilityState.disabled).toBe(false);
    fireEvent.press(view.getByLabelText('Next 2/3'));

    // Step 3: all 12 bitmojis present, submit disabled initially
    expect(view.getByText('Step 3 of 3 • Group Icon')).toBeTruthy();
    expect(view.getByLabelText('Create Study Group 3/3').props.accessibilityState.disabled).toBe(true);
    for (const bitmoji of BITMOJI_LIBRARY) {
      expect(view.getByText(bitmoji.name)).toBeTruthy();
    }

    // Back 3 -> 2 -> 1 preserves all inputs
    fireEvent.press(view.getByLabelText('Back to previous step'));
    expect(view.getByText('Step 2 of 3 • Join Privacy')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Back to previous step'));
    expect(view.getByText('Step 1 of 3 • Circle Details')).toBeTruthy();
    expect(view.getByDisplayValue('RAS Focus Warriors')).toBeTruthy();
    expect(view.getByText('8h')).toBeTruthy();
    expect(view.getByText('20 people')).toBeTruthy();

    // Forward back to Step 3 and test search, filter, image upload & bitmoji selection
    fireEvent.press(view.getByLabelText('Next 1/3'));
    fireEvent.press(view.getByLabelText('Next 2/3'));

    // Search filter + Reset filters
    fireEvent.changeText(view.getByPlaceholderText('Search for a bitmoji (e.g. Owl, RAS, Chai)...'), 'zzzz');
    expect(view.getByText('No bitmojis match your search')).toBeTruthy();
    fireEvent.press(view.getByText('Reset filters'));
    expect(view.getByText('Sakha Owl')).toBeTruthy();

    // Upload image then clear
    await act(async () => {
      fireEvent.press(view.getByLabelText('Upload image'));
    });
    await waitFor(() => {
      expect(view.getByText('Change photo')).toBeTruthy();
      expect(view.getByText('Custom photo ready for your group!')).toBeTruthy();
      expect(view.getByLabelText('Create Study Group 3/3').props.accessibilityState.disabled).toBe(false);
    });
    fireEvent.press(view.getByLabelText('Clear uploaded image'));
    expect(view.getByText('Upload image')).toBeTruthy();
    expect(view.getByLabelText('Create Study Group 3/3').props.accessibilityState.disabled).toBe(true);

    // Select Bitmoji + Aura and submit
    fireEvent.press(view.getByLabelText('Select Jaipur Fort bitmoji'));
    expect(view.getByText('Rajasthan pride — RAS mission ready!')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Rose backdrop aura'));
    expect(view.getByLabelText('Create Study Group 3/3').props.accessibilityState.disabled).toBe(false);

    await act(async () => {
      fireEvent.press(view.getByLabelText('Create Study Group 3/3'));
    });

    expect(onCreateGroup).toHaveBeenCalledWith({
      name: 'RAS Focus Warriors',
      initials: 'RF',
      password: 'secret123',
      category: 'RPSC · RAS & Allied Services',
      dailyGoal: 8,
      capacity: 20,
      intro: 'Daily 8h target for RAS 2026',
      joinMethod: 'instant',
      iconType: 'bitmoji',
      bitmojiId: 'hawa_mahal',
      auraIndex: 4,
      imageUri: null,
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('integrates FAB and 3-Step modal in GroupsScreen and adds newly created group at top of list', async () => {
    const view = render(
      <SafeAreaProvider initialMetrics={safeMetrics}>
        <GroupsScreen />
      </SafeAreaProvider>
    );

    await waitFor(() => {
      expect(view.getByText('Existing Study Circle')).toBeTruthy();
    });

    // Open via + FAB
    fireEvent.press(view.getByLabelText('Create New Study Group'));
    expect(view.getByText('Step 1 of 3 • Circle Details')).toBeTruthy();

    fireEvent.changeText(view.getByPlaceholderText('Enter group name'), 'Dawn UPSC Squad');
    fireEvent.changeText(view.getByPlaceholderText('Optional password'), 'upsc2026');
    fireEvent.press(view.getByLabelText('Select Category'));
    fireEvent.press(view.getByText('UPSC · Civil Services (CSE)'));
    fireEvent.press(view.getByLabelText('Select Daily goal time'));
    fireEvent.press(view.getByText('10h'));
    fireEvent.press(view.getByLabelText('Done'));
    fireEvent.press(view.getByLabelText('Select Capacity'));
    fireEvent.press(view.getByText('30'));
    fireEvent.press(view.getByLabelText('Done'));

    fireEvent.press(view.getByLabelText('Next 1/3'));
    fireEvent.press(view.getByText('Join after approval'));
    fireEvent.press(view.getByLabelText('Next 2/3'));
    fireEvent.press(view.getByLabelText('Select Sakha Owl bitmoji'));

    await act(async () => {
      fireEvent.press(view.getByLabelText('Create Study Group 3/3'));
    });

    await waitFor(() => {
      expect(mockCreateStudyGroup).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Dawn UPSC Squad',
          privacy: 'Private',
          joinMethod: 'Leader Approval',
        })
      );
      expect(view.getByText('Dawn UPSC Squad')).toBeTruthy();
      expect(view.getByLabelText('Password protected')).toBeTruthy();
      expect(view.getByText('1/30 members • 10h/day')).toBeTruthy();
      expect(view.getByText('"Dawn UPSC Squad" created successfully!')).toBeTruthy();
    });

    // Reopening + FAB resets form completely to blank state
    fireEvent.press(view.getByLabelText('Create New Study Group'));
    expect(view.getAllByText('Select').length).toBe(3);
    expect(view.getByPlaceholderText('Enter group name').props.value).toBe('');
  });

  it('renders cleanly in Dark Mode', () => {
    const view = render(
      <SafeAreaProvider initialMetrics={safeMetrics}>
        <CreateGroupModal visible={true} onClose={jest.fn()} onCreateGroup={jest.fn<() => void>()} isDark={true} />
      </SafeAreaProvider>
    );
    expect(view.getByText('Create Study Group')).toBeTruthy();
  });
});
