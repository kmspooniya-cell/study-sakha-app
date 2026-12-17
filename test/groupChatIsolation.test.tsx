import React from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../lib/theme';
import {
  clearBucketsForGroup,
  createEmptyGroupChatState,
  ensureUserScopedChatState,
  getGroupChatBucketKey,
  reconcileFetchedGroupMessages,
} from '../lib/groupChatState';
import type { StudyGroupChatMessageRecord } from '../lib/groupRooms';

type PostgresChangeHandler = (payload: { new?: unknown; old?: unknown }) => void;

type MockChannelRecord = {
  topic: string;
  subscribed: boolean;
  removed: boolean;
  pgHandlers: { event: string; filter?: string; cb: PostgresChangeHandler }[];
  subscribeCallbacks: ((status: string) => void)[];
  on: jest.Mock<(type: string, config: { event?: string; filter?: string }, cb: PostgresChangeHandler) => MockChannelRecord>;
  subscribe: jest.Mock<(cb?: (status: string) => void) => MockChannelRecord>;
  unsubscribe: jest.Mock<() => Promise<string>>;
  emitPostgresChange: (event: 'INSERT' | 'UPDATE' | 'DELETE', payload: { new?: unknown; old?: unknown }) => void;
  emitStatus: (status: string) => void;
};

const mockChannels: MockChannelRecord[] = [];
const mockRemovedTopics: string[] = [];

const mockChannel = jest.fn((topic: string) => {
  const record: MockChannelRecord = {
    topic: `realtime:${topic}`,
    subscribed: false,
    removed: false,
    pgHandlers: [],
    subscribeCallbacks: [],
    on: jest.fn((type: string, config: { event?: string; filter?: string }, cb: PostgresChangeHandler) => {
      if (type === 'postgres_changes') {
        record.pgHandlers.push({
          event: config.event ?? '*',
          filter: config.filter,
          cb,
        });
      }
      return record;
    }),
    subscribe: jest.fn((cb?: (status: string) => void) => {
      record.subscribed = true;
      if (typeof cb === 'function') {
        record.subscribeCallbacks.push(cb);
        cb('SUBSCRIBED');
      }
      return record;
    }),
    unsubscribe: jest.fn(async () => 'ok'),
    emitPostgresChange(event, payload) {
      for (const handler of record.pgHandlers) {
        if (handler.event === event || handler.event === '*') {
          handler.cb(payload);
        }
      }
    },
    emitStatus(status) {
      for (const cb of record.subscribeCallbacks) {
        cb(status);
      }
    },
  };
  mockChannels.push(record);
  return record;
});

const mockRemoveChannel = jest.fn(async (channel: MockChannelRecord) => {
  channel.removed = true;
  mockRemovedTopics.push(channel.topic);
  return 'ok';
});

const mockStorage = new Map<string, string>();
let mockCurrentUser: { id: string; name: string; email: string } | null = {
  id: 'user-1',
  name: 'Aarav',
  email: 'aarav@example.com',
};

const mockDiscoverableGroups: {
  id: string;
  name: string;
  privacy: 'Public' | 'Private';
  joinMethod: 'Open Join' | 'Leader Approval' | 'Password Protected';
  ownerId: string;
  createdAt: string;
  memberCount: number;
  isMember: boolean;
  memberRole: 'Owner' | 'Member';
}[] = [];

const mockGetStudyGroupMessages = jest.fn<
  (groupId: string, channelId?: string, limit?: number, beforeCreatedAt?: string) => Promise<StudyGroupChatMessageRecord[]>
>();
const mockSendStudyGroupMessage = jest.fn<
  (input: { groupId: string; channelId?: string; message: string; senderName: string; senderInitials: string }) => Promise<StudyGroupChatMessageRecord>
>();
const mockCreateStudyGroup = jest.fn(async () => undefined);

const mockNavigation = {
  navigate: jest.fn(),
  push: jest.fn(),
  setParams: jest.fn(),
  replace: jest.fn(),
  dispatch: jest.fn(),
  popTo: jest.fn(),
  goBack: jest.fn(),
  addListener: jest.fn(() => jest.fn()),
};
const mockRoute = { params: {} as Record<string, unknown> };
const focusListeners: { focus: () => void | (() => void) }[] = [];
const focusCleanups: (() => void)[] = [];

jest.mock('../lib/ssds', () => require('./ssdsScreenMocks'));

jest.mock('@react-navigation/native', () => {
  const ReactActual = require('react');
  return {
    NavigationContext: ReactActual.createContext(mockNavigation),
    useNavigation: () => mockNavigation,
    useRoute: () => mockRoute,
    useFocusEffect: (callback: () => void | (() => void)) => {
      ReactActual.useEffect(() => {
        focusListeners.push({ focus: callback });
        const cleanup = callback();
        if (typeof cleanup === 'function') focusCleanups.push(cleanup);
        return () => {
          if (typeof cleanup === 'function') cleanup();
        };
      }, [callback]);
    },
  };
});

jest.mock('react-native-safe-area-context', () => {
  const ReactActual = require('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) =>
      ReactActual.createElement(View, null, children),
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  };
});

jest.mock('../components/Shell', () => {
  const ReactActual = require('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Shell: ({ children }: { children: React.ReactNode }) =>
      ReactActual.createElement(View, null, children),
  };
});

jest.mock('../components/Popup', () => {
  const ReactActual = require('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Popup: ({ children }: { children: React.ReactNode }) =>
      ReactActual.createElement(View, null, children),
  };
});

jest.mock('../components/RoomHeader', () => ({
  RoomHeader: () => null,
}));

jest.mock('../screens/SmartStudyRoomScreen', () => ({
  SmartStudyRoomScreen: () => null,
}));

jest.mock('@expo/vector-icons/Ionicons', () => ({ __esModule: true, default: () => null }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-svg', () => {
  const ReactActual = require('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Stub = ({ children }: { children?: React.ReactNode }) =>
    ReactActual.createElement(View, null, children);
  return {
    __esModule: true,
    default: Stub,
    Svg: Stub,
    Defs: Stub,
    Pattern: Stub,
    G: Stub,
    Path: Stub,
    Ellipse: Stub,
    Rect: Stub,
    Circle: Stub,
    Line: Stub,
  };
});

jest.mock('expo-linear-gradient', () => {
  const ReactActual = require('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    LinearGradient: ({ children, ...props }: { children?: React.ReactNode }) =>
      ReactActual.createElement(View, props, children),
  };
});

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => {}),
  ImpactFeedbackStyle: { Light: 'light' },
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => {}),
}));

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true })),
}));

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true })),
}));

jest.mock('expo-audio', () => {
  const player = {
    pause: jest.fn(),
    play: jest.fn(),
    replace: jest.fn(),
    seekTo: jest.fn(async () => undefined),
    loop: false,
  };
  return {
    setAudioModeAsync: jest.fn(async () => undefined),
    useAudioPlayer: () => player,
    useAudioPlayerStatus: () => ({ playing: false, error: null }),
  };
});

jest.mock('../lib/audioPlayerLifecycle', () => ({
  AudioPlayerLifecycle: class AudioPlayerLifecycle {
    run = jest.fn();
    close = jest.fn();
    isActive = true;
  },
}));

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

jest.mock('../lib/supabase', () => ({
  supabaseConfigured: true,
  supabase: {
    channel: (topic: string) => mockChannel(topic),
    removeChannel: (channel: MockChannelRecord) => mockRemoveChannel(channel),
    getChannels: () => mockChannels.filter((c) => !c.removed),
    realtime: { setAuth: jest.fn(async () => {}) },
    auth: {
      getSession: jest.fn(async () => ({
        data: { session: mockCurrentUser ? { access_token: 'tok', user: { id: mockCurrentUser.id } } : null },
      })),
    },
  },
}));

jest.mock('../lib/store', () => ({
  useStore: () => ({
    state: {
      user: mockCurrentUser,
      notifications: [],
      settings: { focusMusicVolume: 0.5 },
      plannerScheduleItems: [],
      plannerTasks: [],
      studyLogs: [],
    },
    dispatch: jest.fn(),
  }),
}));

jest.mock('../lib/focusSession', () => ({
  useOptionalFocusSession: () => null,
}));

jest.mock('../lib/groupRoomRealtime', () => ({
  useGroupRoomRealtime: () => ({
    participants: [],
    messages: [],
    phase: 'focus',
    setPhase: jest.fn(),
    connected: false,
    error: null,
    lastReaction: null,
    sendSilentReaction: jest.fn(),
  }),
}));

jest.mock('../lib/groupRooms', () => {
  const actual = jest.requireActual<typeof import('../lib/groupRooms')>('../lib/groupRooms');
  return {
    ...actual,
    createStudyGroup: (...args: unknown[]) => mockCreateStudyGroup(...(args as [])),
    listDiscoverableStudyGroups: jest.fn(async () => mockDiscoverableGroups),
    getStudyGroupMessages: (
      groupId: string,
      channelId?: string,
      limit?: number,
      beforeCreatedAt?: string,
    ) => mockGetStudyGroupMessages(groupId, channelId, limit, beforeCreatedAt),
    sendStudyGroupMessage: (input: {
      groupId: string;
      channelId?: string;
      message: string;
      senderName: string;
      senderInitials: string;
    }) => mockSendStudyGroupMessage(input),
    getStudyRoomLogs: jest.fn(async () => []),
    getStudyRoomProfiles: jest.fn(async () => []),
    getStudyGroupActivityInsights: jest.fn(async () => []),
    listStudyGroupMemberships: jest.fn(async () => []),
    listStudyGroupJoinRequests: jest.fn(async () => []),
    listStudyGroupInvites: jest.fn(async () => []),
    createStudyGroupInvite: jest.fn(async () => ({
      id: 'inv-test',
      groupId: 'grp-a',
      token: 'tok_test_invite_123456',
      expiresAt: '2026-12-30T00:00:00Z',
      maxUses: null,
      useCount: 0,
      createdAt: '2026-12-16T00:00:00Z',
    })),
    updateStudyGroupMessage: jest.fn(async () => undefined),
    toggleStudyGroupMessageReaction: jest.fn(async () => undefined),
  };
});

import GroupsScreen from '../screens/GroupsScreen';

const INITIAL_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function makeDbMessage(
  overrides: Partial<StudyGroupChatMessageRecord> & { id: string; group_id: string; message: string },
): StudyGroupChatMessageRecord {
  return {
    channel_id: 'general-chat',
    user_id: 'user-other',
    sender_name: 'Priya',
    sender_initials: 'PR',
    sender_role: 'Member',
    attachment: null,
    poll: null,
    pinned: false,
    reply_to_id: null,
    edited_at: null,
    deleted_at: null,
    reactions: {},
    created_at: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function renderGroupsScreen() {
  return render(
    <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
      <ThemeProvider mode="light">
        <GroupsScreen />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

async function openGroupChat(
  view: ReturnType<typeof renderGroupsScreen>,
  groupName: string,
) {
  await waitFor(() => expect(view.getByLabelText(`Open ${groupName}`)).toBeTruthy());
  fireEvent.press(view.getByLabelText(`Open ${groupName}`));
  await waitFor(() => expect(view.getByRole('tab', { name: 'Chat' })).toBeTruthy());
  fireEvent.press(view.getByRole('tab', { name: 'Chat' }));
}

function getGroupChatChannels(groupId?: string) {
  return mockChannels.filter(
    (ch) => ch.topic.startsWith('realtime:group-chat:') && (!groupId || ch.topic.includes(`:${groupId}:`)),
  );
}

describe('lib/groupChatState unit guarantees', () => {
  it('creates collision-free bucket keys per groupId and channelId', () => {
    const keyA = getGroupChatBucketKey('grp-A', 'general-chat');
    const keyB = getGroupChatBucketKey('grp-B', 'general-chat');
    const keyColon1 = getGroupChatBucketKey('a:b', 'c');
    const keyColon2 = getGroupChatBucketKey('a', 'b:c');

    expect(keyA).not.toBe(keyB);
    expect(keyColon1).not.toBe(keyColon2);
    expect(getGroupChatBucketKey('', 'general-chat')).toBe('');
  });

  it('reconciles empty group fetches without carrying over stale server messages', () => {
    const staleConfirmed = {
      id: 'm-1',
      createdAt: '2026-12-01T10:00:00.000Z',
      sender: 'Priya',
      initials: 'PR',
      role: 'Member',
      time: '10:00 AM',
      status: 'sent' as const,
      text: 'Old message',
      reactions: [],
      replies: 0,
    };
    const pendingLocal = {
      ...staleConfirmed,
      id: 'temp-1',
      status: 'sending' as const,
      text: 'Sending now',
    };

    expect(reconcileFetchedGroupMessages([staleConfirmed], [], false)).toEqual([]);
    expect(reconcileFetchedGroupMessages([staleConfirmed, pendingLocal], [], false)).toEqual([pendingLocal]);
  });

  it('resets scoped state on user change and clears disbanded group buckets only', () => {
    const s1 = createEmptyGroupChatState('user-1');
    s1.messagesByBucket[getGroupChatBucketKey('grp-A', 'general-chat')] = [
      {
        id: 'm-a',
        sender: 'Priya',
        initials: 'PR',
        role: 'Member',
        time: '10:00 AM',
        text: 'Secret A',
        reactions: [],
        replies: 0,
      },
    ];
    s1.messagesByBucket[getGroupChatBucketKey('grp-B', 'general-chat')] = [
      {
        id: 'm-b',
        sender: 'Rohan',
        initials: 'RO',
        role: 'Member',
        time: '10:01 AM',
        text: 'Secret B',
        reactions: [],
        replies: 0,
      },
    ];

    const afterDisbandA = clearBucketsForGroup(s1, 'grp-A');
    expect(afterDisbandA.messagesByBucket[getGroupChatBucketKey('grp-A', 'general-chat')]).toBeUndefined();
    expect(afterDisbandA.messagesByBucket[getGroupChatBucketKey('grp-B', 'general-chat')]).toHaveLength(1);

    const afterSwitchUser = ensureUserScopedChatState(afterDisbandA, 'user-2');
    expect(afterSwitchUser.userId).toBe('user-2');
    expect(afterSwitchUser.messagesByBucket).toEqual({});
  });
});

describe('Group Chat Message Isolation Regression Suite', () => {
  const defaultHistory: Record<string, StudyGroupChatMessageRecord[]> = {
    'grp-a': [
      makeDbMessage({
        id: 'msg-a1',
        group_id: 'grp-a',
        message: 'Alpha Group Polity Discussion',
        created_at: '2026-12-01T10:00:00.000Z',
      }),
    ],
    'grp-b': [
      makeDbMessage({
        id: 'msg-b1',
        group_id: 'grp-b',
        message: 'Beta Group Economy Notes',
        created_at: '2026-12-01T11:00:00.000Z',
      }),
    ],
    'grp-c': [
      makeDbMessage({
        id: 'msg-c1',
        group_id: 'grp-c',
        message: 'Gamma Group CSAT Practice',
        created_at: '2026-12-01T12:00:00.000Z',
      }),
    ],
    'grp-empty': [],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockChannels.length = 0;
    mockRemovedTopics.length = 0;
    mockStorage.clear();
    focusListeners.length = 0;
    focusCleanups.length = 0;
    mockCurrentUser = { id: 'user-1', name: 'Aarav', email: 'aarav@example.com' };

    mockDiscoverableGroups.length = 0;
    mockDiscoverableGroups.push(
      {
        id: 'grp-a',
        name: 'Group Alpha',
        privacy: 'Public',
        joinMethod: 'Open Join',
        ownerId: 'user-1',
        createdAt: '2026-12-01T08:00:00.000Z',
        memberCount: 5,
        isMember: true,
        memberRole: 'Owner',
      },
      {
        id: 'grp-b',
        name: 'Group Beta',
        privacy: 'Public',
        joinMethod: 'Open Join',
        ownerId: 'user-2',
        createdAt: '2026-12-01T08:05:00.000Z',
        memberCount: 4,
        isMember: true,
        memberRole: 'Member',
      },
      {
        id: 'grp-c',
        name: 'Group Gamma',
        privacy: 'Public',
        joinMethod: 'Open Join',
        ownerId: 'user-2',
        createdAt: '2026-12-01T08:10:00.000Z',
        memberCount: 3,
        isMember: true,
        memberRole: 'Member',
      },
      {
        id: 'grp-empty',
        name: 'Newly Created Empty Group',
        privacy: 'Public',
        joinMethod: 'Open Join',
        ownerId: 'user-1',
        createdAt: '2026-12-01T09:00:00.000Z',
        memberCount: 1,
        isMember: true,
        memberRole: 'Owner',
      },
    );

    mockGetStudyGroupMessages.mockImplementation(async (groupId) => {
      return defaultHistory[groupId] ?? [];
    });

    mockSendStudyGroupMessage.mockImplementation(async (input) => {
      return makeDbMessage({
        id: `sent-${input.groupId}-${Date.now()}`,
        group_id: input.groupId,
        channel_id: input.channelId ?? 'general-chat',
        user_id: mockCurrentUser?.id ?? 'user-1',
        sender_name: input.senderName,
        sender_initials: input.senderInitials,
        message: input.message,
        created_at: new Date().toISOString(),
      });
    });
  });

  afterEach(() => {
    jest.clearAllTimers();
  });

  it('scenarios 1-5: isolates Group A, Group B, Group C, and an empty group with zero message leakage', async () => {
    const view = renderGroupsScreen();

    // 1. Open Group A -> verify A's messages
    await openGroupChat(view, 'Group Alpha');
    await waitFor(() => expect(view.getByText('Alpha Group Polity Discussion')).toBeTruthy());
    expect(view.queryByText('Beta Group Economy Notes')).toBeNull();

    // 2. Navigate back and open Group B -> verify only B's messages
    fireEvent.press(view.getByTestId('group-chat-back-btn'));
    await openGroupChat(view, 'Group Beta');
    await waitFor(() => expect(view.getByText('Beta Group Economy Notes')).toBeTruthy());
    expect(view.queryByText('Alpha Group Polity Discussion')).toBeNull();

    // 3. Switch B -> C -> A -> verify each group's correct history
    fireEvent.press(view.getByTestId('group-chat-back-btn'));
    await openGroupChat(view, 'Group Gamma');
    await waitFor(() => expect(view.getByText('Gamma Group CSAT Practice')).toBeTruthy());
    expect(view.queryByText('Beta Group Economy Notes')).toBeNull();
    expect(view.queryByText('Alpha Group Polity Discussion')).toBeNull();

    fireEvent.press(view.getByTestId('group-chat-back-btn'));
    await openGroupChat(view, 'Group Alpha');
    await waitFor(() => expect(view.getByText('Alpha Group Polity Discussion')).toBeTruthy());
    expect(view.queryByText('Gamma Group CSAT Practice')).toBeNull();
    expect(view.queryByText('Beta Group Economy Notes')).toBeNull();

    // 4 & 5. Open a newly created empty group -> verify empty state and no previous messages
    fireEvent.press(view.getByTestId('group-chat-back-btn'));
    await openGroupChat(view, 'Newly Created Empty Group');
    await waitFor(() => expect(view.getByTestId('chat-empty-state')).toBeTruthy());
    expect(view.queryByText('Alpha Group Polity Discussion')).toBeNull();
    expect(view.queryByText('Beta Group Economy Notes')).toBeNull();
    expect(view.queryByText('Gamma Group CSAT Practice')).toBeNull();

    view.unmount();
  }, 15000);

  it('scenarios 6 & 7: prevents stale async fetch and load-older responses from overwriting the active group during rapid switching', async () => {
    const fetchADeferred = deferred<StudyGroupChatMessageRecord[]>();
    const fetchBDeferred = deferred<StudyGroupChatMessageRecord[]>();
    const fetchCDeferred = deferred<StudyGroupChatMessageRecord[]>();

    mockGetStudyGroupMessages.mockImplementation((groupId) => {
      if (groupId === 'grp-a') return fetchADeferred.promise;
      if (groupId === 'grp-b') return fetchBDeferred.promise;
      if (groupId === 'grp-c') return fetchCDeferred.promise;
      return Promise.resolve([]);
    });

    const view = renderGroupsScreen();

    // Open Group A while fetch A is still pending
    await openGroupChat(view, 'Group Alpha');
    expect(view.getByTestId('chat-loading-skeleton')).toBeTruthy();

    // Rapidly switch A -> B -> C before A or B resolve
    fireEvent.press(view.getByTestId('group-chat-back-btn'));
    await openGroupChat(view, 'Group Beta');
    fireEvent.press(view.getByTestId('group-chat-back-btn'));
    await openGroupChat(view, 'Group Gamma');

    // Resolve Group C first, then stale Group B and stale Group A AFTER Group C is active
    await act(async () => {
      fetchCDeferred.resolve(defaultHistory['grp-c']);
      await Promise.resolve();
    });
    await waitFor(() => expect(view.getByText('Gamma Group CSAT Practice')).toBeTruthy());

    await act(async () => {
      fetchADeferred.resolve(defaultHistory['grp-a']);
      fetchBDeferred.resolve(defaultHistory['grp-b']);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(view.getByText('Gamma Group CSAT Practice')).toBeTruthy();
    expect(view.queryByText('Alpha Group Polity Discussion')).toBeNull();
    expect(view.queryByText('Beta Group Economy Notes')).toBeNull();

    // Also test stale "load older messages" pagination race (Group A -> Group B)
    const olderADeferred = deferred<StudyGroupChatMessageRecord[]>();
    const pageA50 = Array.from({ length: 50 }, (_, idx) =>
      makeDbMessage({
        id: `a-page-${idx}`,
        group_id: 'grp-a',
        message: idx === 0 ? 'Group A Page Top' : `Group A Msg ${idx}`,
        created_at: new Date(Date.UTC(2026, 11, 1, 9, idx)).toISOString(),
      }),
    );

    mockGetStudyGroupMessages.mockImplementation((groupId, _channelId, _limit, beforeCreatedAt) => {
      if (groupId === 'grp-a' && beforeCreatedAt) return olderADeferred.promise;
      if (groupId === 'grp-a') return Promise.resolve(pageA50);
      if (groupId === 'grp-b') return Promise.resolve(defaultHistory['grp-b']);
      return Promise.resolve([]);
    });

    fireEvent.press(view.getByTestId('group-chat-back-btn'));
    await openGroupChat(view, 'Group Alpha');
    await waitFor(() => expect(view.getByText('Group A Msg 49')).toBeTruthy());

    // Trigger Load older messages in Group A, then switch to Group B before it resolves
    fireEvent.press(view.getByLabelText('Load older messages'));
    fireEvent.press(view.getByTestId('group-chat-back-btn'));
    await openGroupChat(view, 'Group Beta');
    await waitFor(() => expect(view.getByText('Beta Group Economy Notes')).toBeTruthy());

    await act(async () => {
      olderADeferred.resolve([
        makeDbMessage({
          id: 'a-older-1',
          group_id: 'grp-a',
          message: 'Group A Older Leaked Message',
          created_at: '2026-12-01T08:00:00.000Z',
        }),
      ]);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(view.getByText('Beta Group Economy Notes')).toBeTruthy();
    expect(view.queryByText('Group A Older Leaked Message')).toBeNull();

    view.unmount();
  });

  it('scenario 8: sending a message in Group A never appears in Group B', async () => {
    const view = renderGroupsScreen();

    await openGroupChat(view, 'Group Alpha');
    await waitFor(() => expect(view.getByText('Alpha Group Polity Discussion')).toBeTruthy());

    fireEvent.changeText(view.getByTestId('chat-message-input'), 'Only for Group Alpha');
    await act(async () => {
      fireEvent.press(view.getByLabelText('Send message'));
      await Promise.resolve();
    });

    await waitFor(() => expect(view.getByText('Only for Group Alpha')).toBeTruthy());
    expect(mockSendStudyGroupMessage).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: 'grp-a', channelId: 'general-chat', message: 'Only for Group Alpha' }),
    );

    fireEvent.press(view.getByTestId('group-chat-back-btn'));
    await openGroupChat(view, 'Group Beta');
    await waitFor(() => expect(view.getByText('Beta Group Economy Notes')).toBeTruthy());
    expect(view.queryByText('Only for Group Alpha')).toBeNull();

    view.unmount();
  });

  it('scenario 9 & 10: cleans up Realtime subscriptions on switch/exit, rejects cross-group Realtime events, and avoids duplicate messages on reopen', async () => {
    const view = renderGroupsScreen();

    await openGroupChat(view, 'Group Alpha');
    await waitFor(() => expect(view.getByText('Alpha Group Polity Discussion')).toBeTruthy());

    const alphaChannels = getGroupChatChannels('grp-a');
    expect(alphaChannels).toHaveLength(1);
    const firstAlphaChannel = alphaChannels[0];
    expect(firstAlphaChannel.pgHandlers).toHaveLength(3);
    expect(firstAlphaChannel.pgHandlers.every((h) => h.filter === 'group_id=eq.grp-a')).toBe(true);

    // Switch back and open Group Beta -> Alpha channel must be removed
    fireEvent.press(view.getByTestId('group-chat-back-btn'));
    await waitFor(() => expect(firstAlphaChannel.removed).toBe(true));

    await openGroupChat(view, 'Group Beta');
    await waitFor(() => expect(view.getByText('Beta Group Economy Notes')).toBeTruthy());

    const betaChannels = getGroupChatChannels('grp-b');
    expect(betaChannels).toHaveLength(1);
    const activeBetaChannel = betaChannels[0];
    expect(activeBetaChannel.pgHandlers.every((h) => h.filter === 'group_id=eq.grp-b')).toBe(true);

    // 9a. Simulate a stale Realtime INSERT firing on the old Group A channel while Group B is open
    await act(async () => {
      firstAlphaChannel.emitPostgresChange('INSERT', {
        new: makeDbMessage({
          id: 'rt-a-stale',
          group_id: 'grp-a',
          message: 'Realtime Alpha Leak Attempt 1',
          created_at: '2026-12-01T12:05:00.000Z',
        }),
      });
    });
    expect(view.queryByText('Realtime Alpha Leak Attempt 1')).toBeNull();

    // 9b. Even if a misrouted payload with group_id='grp-a' arrives on Group B's channel, reject it
    await act(async () => {
      activeBetaChannel.emitPostgresChange('INSERT', {
        new: makeDbMessage({
          id: 'rt-a-misrouted',
          group_id: 'grp-a',
          message: 'Realtime Alpha Leak Attempt 2',
          created_at: '2026-12-01T12:06:00.000Z',
        }),
      });
    });
    expect(view.queryByText('Realtime Alpha Leak Attempt 2')).toBeNull();

    // 10. Navigate away and reopen Group Alpha -> history loads cleanly with no duplicate messages
    fireEvent.press(view.getByTestId('group-chat-back-btn'));
    await waitFor(() => expect(activeBetaChannel.removed).toBe(true));

    await openGroupChat(view, 'Group Alpha');
    await waitFor(() => expect(view.getAllByText('Alpha Group Polity Discussion')).toHaveLength(1));

    const alphaChannelsAfterReopen = getGroupChatChannels('grp-a');
    expect(alphaChannelsAfterReopen).toHaveLength(2);
    expect(alphaChannelsAfterReopen[0].removed).toBe(true);
    expect(alphaChannelsAfterReopen[1].removed).toBe(false);

    view.unmount();
    expect(alphaChannelsAfterReopen[1].removed).toBe(true);
  });

  it('scenario 11: restores active group messages upon Realtime disconnect and reconnect without leaking other groups', async () => {
    const appStateListeners: ((status: AppStateStatus) => void)[] = [];
    const appStateSpy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      appStateListeners.push(listener as (status: AppStateStatus) => void);
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });

    const view = renderGroupsScreen();
    await openGroupChat(view, 'Group Beta');
    await waitFor(() => expect(view.getByText('Beta Group Economy Notes')).toBeTruthy());

    const betaChannel = getGroupChatChannels('grp-b')[0];

    // Simulate missed message added on server while disconnected
    mockGetStudyGroupMessages.mockImplementation(async (groupId) => {
      if (groupId === 'grp-b') {
        return [
          ...defaultHistory['grp-b'],
          makeDbMessage({
            id: 'msg-b-restored',
            group_id: 'grp-b',
            message: 'Beta Message After Reconnect',
            created_at: '2026-12-01T11:15:00.000Z',
          }),
        ];
      }
      return defaultHistory[groupId] ?? [];
    });

    // Disconnect -> Reconnect on Realtime channel restores missed messages for Group Beta
    await act(async () => {
      betaChannel.emitStatus('CLOSED');
      betaChannel.emitStatus('SUBSCRIBED');
      await Promise.resolve();
    });

    await waitFor(() => expect(view.getByText('Beta Message After Reconnect')).toBeTruthy());
    expect(view.queryByText('Alpha Group Polity Discussion')).toBeNull();

    appStateSpy.mockRestore();
    view.unmount();
  });

  it('scenario 12: clears previous session messages on logout/login and account switching', async () => {
    const view = renderGroupsScreen();

    await openGroupChat(view, 'Group Alpha');
    await waitFor(() => expect(view.getByText('Alpha Group Polity Discussion')).toBeTruthy());

    // Simulate logout -> user becomes null
    mockCurrentUser = null;
    view.rerender(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <ThemeProvider mode="light">
          <GroupsScreen />
        </ThemeProvider>
      </SafeAreaProvider>,
    );

    await waitFor(() => expect(view.queryByText('Alpha Group Polity Discussion')).toBeNull());

    // Simulate login as a different account (user-2) who only belongs to Group Beta
    mockCurrentUser = { id: 'user-2', name: 'Neha', email: 'neha@example.com' };
    mockDiscoverableGroups.splice(0, mockDiscoverableGroups.length, {
      id: 'grp-b',
      name: 'Group Beta',
      privacy: 'Public',
      joinMethod: 'Open Join',
      ownerId: 'user-2',
      createdAt: '2026-12-01T08:05:00.000Z',
      memberCount: 4,
      isMember: true,
      memberRole: 'Owner',
    });

    view.rerender(
      <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
        <ThemeProvider mode="light">
          <GroupsScreen />
        </ThemeProvider>
      </SafeAreaProvider>,
    );

    await openGroupChat(view, 'Group Beta');
    await waitFor(() => expect(view.getByText('Beta Group Economy Notes')).toBeTruthy());
    expect(view.queryByText('Alpha Group Polity Discussion')).toBeNull();

    view.unmount();
  });

  it('scenario 13: header Share and Settings icons replace 3-dot menu and open Invite and role-aware Group Settings', async () => {
    const view = renderGroupsScreen();

    await openGroupChat(view, 'Group Alpha');
    await waitFor(() => expect(view.getByTestId('group-chat-share-btn')).toBeTruthy());
    expect(view.getByTestId('group-chat-settings-btn')).toBeTruthy();
    expect(view.queryByTestId('group-chat-more-btn')).toBeNull();

    // Share icon opens Invite modal
    fireEvent.press(view.getByTestId('group-chat-share-btn'));
    await waitFor(() => expect(view.getByText('Invite to your group')).toBeTruthy());
    fireEvent.press(view.getByLabelText('Close invite dialog'));

    // Settings icon opens Group Settings Hub for Leader (Group Alpha has memberRole: 'Owner')
    fireEvent.press(view.getByTestId('group-chat-settings-btn'));
    await waitFor(() => expect(view.getByText('Group info/settings')).toBeTruthy());
    expect(view.getByText('Group leader menu')).toBeTruthy();

    // Back returns to Group Detail header
    fireEvent.press(view.getByTestId('group-settings-back-btn'));
    await waitFor(() => expect(view.getByTestId('group-chat-header')).toBeTruthy());

    // Switch to Group Beta (memberRole: 'Member') -> Settings opens Member View without Leader Menu
    fireEvent.press(view.getByTestId('group-chat-back-btn'));
    await openGroupChat(view, 'Group Beta');
    await waitFor(() => expect(view.getByTestId('group-chat-settings-btn')).toBeTruthy());
    fireEvent.press(view.getByTestId('group-chat-settings-btn'));
    await waitFor(() => expect(view.getByText('Group info/settings')).toBeTruthy());
    expect(view.queryByText('Group leader menu')).toBeNull();
    expect(view.getByText('Leave group')).toBeTruthy();

    view.unmount();
  });
});
