import fs from 'fs';
import path from 'path';
import React from 'react';
import { Modal, Text, View } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../lib/theme';

const mockStorage = new Map<string, string>();
const mockCreateStudyGroup = jest.fn(async () => undefined);
const mockUpdateStudyGroupIcon = jest.fn<(...args: any[]) => Promise<{ persistedRemote: boolean }>>(
  async () => ({ persistedRemote: true })
);
const mockUpdateStudyGroupSettings = jest.fn<(...args: any[]) => Promise<{ persistedRemote: boolean }>>(
  async () => ({ persistedRemote: true })
);

let mockRemoteGroups: any[] = [];
const mockListDiscoverableStudyGroups = jest.fn(async () => mockRemoteGroups);

const mockRequestMediaPermissions = jest.fn(async () => ({ granted: true, status: 'granted' }));
const mockLaunchImageLibrary = jest.fn(async (_opts: unknown) => ({
  canceled: false,
  assets: [{ uri: 'file:///mock/updated-group-photo.jpg', mimeType: 'image/jpeg' }],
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
  const { View: RNView } = require('react-native');
  return {
    LinearGradient: ({ children, ...rest }: { children?: React.ReactNode }) =>
      ReactActual.createElement(RNView, rest, children),
  };
});

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: () => mockRequestMediaPermissions(),
  launchImageLibraryAsync: (opts: unknown) => mockLaunchImageLibrary(opts),
}));

jest.mock('react-native-svg', () => {
  const ReactActual = require('react');
  const { View: RNView } = require('react-native');
  const Stub = ({ children, ...rest }: { children?: React.ReactNode }) =>
    ReactActual.createElement(RNView, rest, children);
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

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

jest.mock('lucide-react-native', () => {
  const ReactActual = require('react');
  const { Text: RNText } = require('react-native');
  return new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === '__esModule') return true;
        return (props: Record<string, unknown>) =>
          ReactActual.createElement(
            RNText,
            { accessibilityLabel: props.accessibilityLabel ?? String(prop) },
            String(prop)
          );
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
  const { View: RNView } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
    SafeAreaView: RNView,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

jest.mock('../components/Shell', () => {
  const ReactActual = require('react');
  const { View: RNView } = require('react-native');
  return {
    Shell: ({ children }: { children: React.ReactNode }) =>
      ReactActual.createElement(RNView, null, children),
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
        id: 'user-leader',
        name: 'KY Dhaka',
        display_name: 'KY Dhaka',
        email: 'ky@example.com',
      },
      settings: { language: 'en' },
    },
    dispatch: jest.fn(),
    streak: 5,
  }),
  dayKey: () => '2026-12-17',
  getUserScopedStorageKey: (key: string, userId?: string | null) =>
    `${key}:user:${userId ?? 'local'}`,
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
        data: { session: { access_token: 'tok-1', user: { id: 'user-leader' } } },
      })),
    },
  },
}));

jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(async () => undefined),
  useAudioPlayer: () => ({
    play: jest.fn(),
    pause: jest.fn(),
    replace: jest.fn(),
    seekTo: jest.fn(async () => undefined),
    loop: false,
  }),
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
    updateStudyGroupIcon: (...args: any[]) => mockUpdateStudyGroupIcon(...args),
    updateStudyGroupSettings: (...args: any[]) => mockUpdateStudyGroupSettings(...args),
    listDiscoverableStudyGroups: (...args: unknown[]) =>
      mockListDiscoverableStudyGroups(...(args as [])),
    listStudyGroupMemberships: jest.fn(async () => []),
    listStudyGroupJoinRequests: jest.fn(async () => []),
    listStudyGroupInvites: jest.fn(async () => []),
    getStudyGroupMessages: jest.fn(async () => []),
    getStudyRoomLogs: jest.fn(async () => []),
    getStudyRoomProfiles: jest.fn(async () => []),
    getStudyGroupActivityInsights: jest.fn(async () => []),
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

import {
  GroupSettingsHost,
  LEADER_ONLY_ROUTES,
} from '../src/features/groupSettings/navigation/GroupSettingsNavigator';
import {
  GroupSettingsProvider,
  useGroupSettings,
} from '../src/features/groupSettings/context/GroupSettingsContext';
import { ChangeGroupIconScreen } from '../src/features/groupSettings/screens/LeaderConfigScreens';
import type { SourceGroupDescriptor } from '../src/features/groupSettings/types';
import {
  BITMOJI_CATEGORIES,
  BITMOJI_LIBRARY,
} from '../src/features/groups/types/groupCreator';
import GroupsScreen from '../screens/GroupsScreen';

const INITIAL_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function wrap(ui: React.ReactElement) {
  return (
    <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
      <ThemeProvider mode="light">{ui}</ThemeProvider>
    </SafeAreaProvider>
  );
}

const leaderBitmojiGroup: SourceGroupDescriptor = {
  id: 'grp-leader-icon-1',
  name: 'RAS Toppers Circle',
  shortName: 'RT',
  description: 'Focused RAS preparation.',
  exam: 'RPSC',
  subject: 'State PSC',
  category: 'RPSC · RAS & Allied Services',
  privacy: 'Public',
  joinMethod: 'Open Join',
  hasPassword: false,
  membersCount: 5,
  memberLimit: 25,
  dailyTargetHours: 8,
  joined: true,
  ownerId: 'user-leader',
  memberRole: 'Owner',
  accentHex: '#2B6E63',
  iconType: 'bitmoji',
  bitmojiId: 'sakha_owl',
  auraIndex: 0,
  imageUri: null,
};

const memberGroup: SourceGroupDescriptor = {
  ...leaderBitmojiGroup,
  id: 'grp-member-icon-2',
  name: 'UPSC Dawn Batch',
  shortName: 'UD',
  ownerId: 'user-other',
  memberRole: 'Member',
};

describe('Change Group Icon Dedicated Full-Screen Flow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStorage.clear();
    mockRemoteGroups = [
      {
        id: 'grp-leader-icon-1',
        name: 'RAS Toppers Circle',
        privacy: 'Public' as const,
        joinMethod: 'Open Join' as const,
        ownerId: 'user-leader',
        createdAt: '2026-12-01T00:00:00.000Z',
        memberCount: 5,
        isMember: true,
        memberRole: 'Owner',
        iconType: 'bitmoji' as const,
        bitmojiId: 'sakha_owl',
        auraIndex: 0,
        imageUri: null,
      },
      {
        id: 'grp-other-2',
        name: 'SSC Quant Lab',
        privacy: 'Public' as const,
        joinMethod: 'Open Join' as const,
        ownerId: 'user-other',
        createdAt: '2026-12-02T00:00:00.000Z',
        memberCount: 9,
        isMember: true,
        memberRole: 'Member',
        iconType: 'bitmoji' as const,
        bitmojiId: 'chai_notes',
        auraIndex: 2,
        imageUri: null,
      },
    ];
  });

  it('navigates to a dedicated full-screen Change Group Icon screen without a modal, reuses Step 3 selector, supports Cancel/Back, and saves Bitmoji & Image updates', async () => {
    const onApplyGroupPatch = jest.fn();

    const ui = render(
      wrap(
        <GroupSettingsHost
          userId="user-leader"
          userName="KY Dhaka"
          sourceGroup={leaderBitmojiGroup}
          onCloseToDetail={jest.fn()}
          onExitToMain={jest.fn()}
          onOpenInvite={jest.fn()}
          onApplyGroupPatch={onApplyGroupPatch}
          onDisbandGroup={jest.fn(async () => {})}
          onLeaveGroup={jest.fn(async () => {})}
        />
      )
    );

    await waitFor(() => {
      expect(ui.getByTestId('settings-row-change-group-icon')).toBeTruthy();
    });

    expect(ui.getByText('Change Group Icon')).toBeTruthy();
    expect(ui.getByText("Update your group's profile picture.")).toBeTruthy();

    // Tapping row navigates to full-screen Change Group Icon screen (NOT a Modal / popup)
    fireEvent.press(ui.getByTestId('settings-row-change-group-icon'));

    expect(ui.UNSAFE_queryAllByType(Modal)).toHaveLength(0);
    expect(ui.queryByText('Group info/settings')).toBeNull();
    expect(ui.getByText('Change Group Icon')).toBeTruthy();
    expect(ui.getByTestId('group-settings-back-btn')).toBeTruthy();

    // Create Study Group header & Step 3 progress chrome MUST be absent
    expect(ui.queryByText('Create Study Group')).toBeNull();
    expect(ui.queryByText('Step 3 of 3 • Group Icon')).toBeNull();
    expect(ui.queryByText('3 / 3')).toBeNull();

    // All original Step 3 avatar selection features are present
    expect(ui.getByPlaceholderText('Search for a bitmoji (e.g. Owl, RAS, Chai)...')).toBeTruthy();
    for (const cat of BITMOJI_CATEGORIES) {
      expect(ui.getByText(cat)).toBeTruthy();
    }
    for (const item of BITMOJI_LIBRARY) {
      expect(ui.getByText(item.name)).toBeTruthy();
    }

    // Current icon (sakha_owl) is preselected
    expect(ui.getByLabelText('Select Sakha Owl bitmoji').props.accessibilityState.selected).toBe(true);
    expect(ui.getByText('Hoot! Ready for a deep focus sprint?')).toBeTruthy();
    expect(ui.getByTestId('save-group-icon-btn')).toBeTruthy();
    expect(ui.getByTestId('cancel-group-icon-btn')).toBeTruthy();

    // Modify selection, then tap Cancel -> discards unsaved changes & returns to Group Settings
    fireEvent.press(ui.getByLabelText('Select Jaipur Fort bitmoji'));
    fireEvent.press(ui.getByTestId('cancel-group-icon-btn'));

    expect(ui.getByText('Group info/settings')).toBeTruthy();
    expect(mockUpdateStudyGroupIcon).not.toHaveBeenCalled();
    expect(onApplyGroupPatch).not.toHaveBeenCalled();

    // Re-enter screen: original sakha_owl is still preselected; test Back button discard too
    fireEvent.press(ui.getByTestId('settings-row-change-group-icon'));
    expect(ui.getByLabelText('Select Sakha Owl bitmoji').props.accessibilityState.selected).toBe(true);
    fireEvent.press(ui.getByLabelText('Select Jaipur Fort bitmoji'));
    fireEvent.press(ui.getByTestId('group-settings-back-btn'));
    expect(ui.getByText('Group info/settings')).toBeTruthy();
    expect(mockUpdateStudyGroupIcon).not.toHaveBeenCalled();

    // Enter screen, filter category, select Bitmoji + Backdrop aura, and Save
    fireEvent.press(ui.getByTestId('settings-row-change-group-icon'));
    fireEvent.press(ui.getByText('Heritage'));
    expect(ui.getByText('Jaipur Fort')).toBeTruthy();
    expect(ui.queryByText('Sakha Owl')).toBeNull();
    fireEvent.press(ui.getByLabelText('Select Jaipur Fort bitmoji'));
    fireEvent.press(ui.getByLabelText('Rose backdrop aura'));

    await act(async () => {
      fireEvent.press(ui.getByTestId('save-group-icon-btn'));
    });

    await waitFor(() => {
      expect(mockUpdateStudyGroupIcon).toHaveBeenCalledWith({
        groupId: 'grp-leader-icon-1',
        iconType: 'bitmoji',
        bitmojiId: 'hawa_mahal',
        auraIndex: 4,
        imageUri: null,
      });
      expect(onApplyGroupPatch).toHaveBeenCalledWith(
        'grp-leader-icon-1',
        expect.objectContaining({
          iconType: 'bitmoji',
          bitmojiId: 'hawa_mahal',
          auraIndex: 4,
          imageUri: null,
          accentHex: '#E11D48',
        })
      );
      expect(mockCreateStudyGroup).not.toHaveBeenCalled();
      expect(ui.getByText('Group info/settings')).toBeTruthy();
    });

    // Preserved group metadata
    expect(ui.getByText('8h/day')).toBeTruthy();
    expect(ui.getByText('5/25')).toBeTruthy();

    // Re-enter screen -> updated bitmoji is preselected; upload custom image and Save
    fireEvent.press(ui.getByTestId('settings-row-change-group-icon'));
    expect(ui.getByLabelText('Select Jaipur Fort bitmoji').props.accessibilityState.selected).toBe(true);

    await act(async () => {
      fireEvent.press(ui.getByLabelText('Upload image'));
    });
    await waitFor(() => {
      expect(ui.getByText('Change photo')).toBeTruthy();
      expect(ui.getByText('Custom photo ready for your group!')).toBeTruthy();
    });

    await act(async () => {
      fireEvent.press(ui.getByTestId('save-group-icon-btn'));
    });

    await waitFor(() => {
      expect(mockUpdateStudyGroupIcon).toHaveBeenLastCalledWith({
        groupId: 'grp-leader-icon-1',
        iconType: 'image',
        bitmojiId: null,
        auraIndex: 4,
        imageUri: 'file:///mock/updated-group-photo.jpg',
      });
      expect(onApplyGroupPatch).toHaveBeenLastCalledWith(
        'grp-leader-icon-1',
        expect.objectContaining({
          iconType: 'image',
          bitmojiId: null,
          imageUri: 'file:///mock/updated-group-photo.jpg',
        })
      );
      expect(ui.getByText('Group info/settings')).toBeTruthy();
    });

    // Re-enter again -> uploaded photo is preselected
    fireEvent.press(ui.getByTestId('settings-row-change-group-icon'));
    expect(ui.getByText('Change photo')).toBeTruthy();
    expect(ui.getByText('Custom photo ready for your group!')).toBeTruthy();
  });

  it('enforces leader-only access on UI, route guard, direct screen render, and context action', async () => {
    expect(LEADER_ONLY_ROUTES.has('ChangeGroupIcon')).toBe(true);

    let capturedCtx: ReturnType<typeof useGroupSettings> | null = null;
    const ContextProbe = () => {
      capturedCtx = useGroupSettings();
      return (
        <View>
          <Text>{capturedCtx.role}</Text>
          <ChangeGroupIconScreen
            navigation={{ navigate: jest.fn(), goBack: jest.fn(), popToTop: jest.fn() }}
          />
        </View>
      );
    };

    const memberSettings = render(
      wrap(
        <GroupSettingsHost
          userId="user-member"
          userName="Aarav"
          sourceGroup={memberGroup}
          onCloseToDetail={jest.fn()}
          onExitToMain={jest.fn()}
          onOpenInvite={jest.fn()}
          onApplyGroupPatch={jest.fn()}
          onDisbandGroup={jest.fn(async () => {})}
          onLeaveGroup={jest.fn(async () => {})}
        />
      )
    );

    await waitFor(() => {
      expect(memberSettings.getByText('Group info/settings')).toBeTruthy();
    });
    expect(memberSettings.queryByTestId('settings-row-change-group-icon')).toBeNull();
    expect(memberSettings.queryByText('Change Group Icon')).toBeNull();

    const directGuard = render(
      wrap(
        <GroupSettingsProvider
          userId="user-member"
          userName="Aarav"
          sourceGroup={memberGroup}
          onOpenInvite={jest.fn()}
          onApplyGroupPatch={jest.fn()}
          onDisbandGroup={jest.fn(async () => {})}
          onLeaveGroup={jest.fn(async () => {})}
        >
          <ContextProbe />
        </GroupSettingsProvider>
      )
    );

    await waitFor(() => {
      expect(directGuard.getByText('Leader permission required')).toBeTruthy();
    });
    expect(directGuard.queryByTestId('save-group-icon-btn')).toBeNull();

    await act(async () => {
      await expect(
        capturedCtx!.updateGroupIcon({
          iconType: 'bitmoji',
          bitmojiId: 'focus_rocket',
          auraIndex: 1,
          imageUri: null,
        })
      ).rejects.toThrow('Only a group leader can perform this action.');
    });
    expect(mockUpdateStudyGroupIcon).not.toHaveBeenCalled();
  });

  it('refreshes avatar across Group Settings, Group Header, and Groups list, and persists across app restart', async () => {
    mockUpdateStudyGroupIcon.mockImplementation(async (args) => {
      mockRemoteGroups = mockRemoteGroups.map((g) =>
        g.id === args.groupId
          ? {
              ...g,
              iconType: args.iconType,
              bitmojiId: args.bitmojiId ?? null,
              auraIndex: args.auraIndex ?? 0,
              imageUri: args.imageUri ?? null,
            }
          : g
      );
      return { persistedRemote: true };
    });

    const firstMount = render(wrap(<GroupsScreen />));

    await waitFor(() => {
      expect(firstMount.getByText('RAS Toppers Circle')).toBeTruthy();
      expect(firstMount.getByText('SSC Quant Lab')).toBeTruthy();
    });

    // Open group detail -> Group Settings -> Change Group Icon full screen
    fireEvent.press(firstMount.getByLabelText('Open RAS Toppers Circle'));
    await waitFor(() => {
      expect(firstMount.getByTestId('group-chat-header')).toBeTruthy();
    });

    fireEvent.press(firstMount.getByTestId('group-chat-settings-btn'));
    await waitFor(() => {
      expect(firstMount.getByTestId('settings-row-change-group-icon')).toBeTruthy();
    });

    fireEvent.press(firstMount.getByTestId('settings-row-change-group-icon'));
    expect(firstMount.getByTestId('save-group-icon-btn')).toBeTruthy();
    expect(firstMount.queryByText('Create Study Group')).toBeNull();

    fireEvent.press(firstMount.getByLabelText('Select Focus Rocket bitmoji'));
    fireEvent.press(firstMount.getByLabelText('Violet backdrop aura'));

    await act(async () => {
      fireEvent.press(firstMount.getByTestId('save-group-icon-btn'));
    });

    await waitFor(() => {
      expect(mockUpdateStudyGroupIcon).toHaveBeenCalledWith({
        groupId: 'grp-leader-icon-1',
        iconType: 'bitmoji',
        bitmojiId: 'focus_rocket',
        auraIndex: 3,
        imageUri: null,
      });
      expect(mockCreateStudyGroup).not.toHaveBeenCalled();
      expect(firstMount.getByText('Group info/settings')).toBeTruthy();
    });

    // Verify other group was untouched
    expect(mockRemoteGroups.find((g) => g.id === 'grp-other-2')?.bitmojiId).toBe('chai_notes');

    // Back to Group Header, then back to Groups list
    fireEvent.press(firstMount.getByTestId('group-settings-back-btn'));
    await waitFor(() => {
      expect(firstMount.getByTestId('group-chat-header')).toBeTruthy();
    });

    fireEvent.press(firstMount.getByTestId('group-chat-back-btn'));
    await waitFor(() => {
      expect(firstMount.getByText('RAS Toppers Circle')).toBeTruthy();
    });

    firstMount.unmount();

    // Simulate app restart
    const reopened = render(wrap(<GroupsScreen />));
    await waitFor(() => {
      expect(reopened.getByText('RAS Toppers Circle')).toBeTruthy();
    });
    fireEvent.press(reopened.getByLabelText('Open RAS Toppers Circle'));
    fireEvent.press(reopened.getByTestId('group-chat-settings-btn'));
    await waitFor(() => {
      expect(reopened.getByTestId('settings-row-change-group-icon')).toBeTruthy();
    });
    fireEvent.press(reopened.getByTestId('settings-row-change-group-icon'));
    expect(
      reopened.getByLabelText('Select Focus Rocket bitmoji').props.accessibilityState.selected
    ).toBe(true);
  });

  it('defines authorized backend migration and RPCs for group icons', () => {
    const migrationPath = path.join(
      __dirname,
      '../supabase/migrations/202612170001_study_group_icon_rpc.sql'
    );
    const sql = fs.readFileSync(migrationPath, 'utf8');
    expect(sql).toContain('add column if not exists icon_type');
    expect(sql).toContain('add column if not exists bitmoji_id');
    expect(sql).toContain('add column if not exists aura_index');
    expect(sql).toContain('add column if not exists image_uri');
    expect(sql).toContain('create or replace function public.update_study_group_icon');
    expect(sql).toContain('public.is_study_group_admin(normalized_group_id)');
    expect(sql).toContain('set search_path = pg_catalog, public');
    expect(sql).toContain('grant execute on function public.update_study_group_icon');
  });
});
