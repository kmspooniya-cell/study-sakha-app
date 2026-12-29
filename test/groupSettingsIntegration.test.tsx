import React from 'react';
import { Text, View } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../lib/theme';
import {
  GroupSettingsProvider,
  getGlobalGroupProfileStorageKey,
  getGroupSettingsStorageKey,
  resolveIsGroupLeader,
  useGroupSettings,
} from '../src/features/groupSettings/context/GroupSettingsContext';
import { GroupSettingsHost } from '../src/features/groupSettings/navigation/GroupSettingsNavigator';
import { ChangeGroupNameScreen } from '../src/features/groupSettings/screens/LeaderConfigScreens';
import type { SourceGroupDescriptor } from '../src/features/groupSettings/types';

const mockStorage = new Map<string, string>();
const mockClipboardSet = jest.fn<(...args: any[]) => Promise<boolean>>(async () => true);

const mockUpdateStudyGroupSettings = jest.fn<(...args: any[]) => Promise<{ persistedRemote: boolean }>>(
  async () => ({ persistedRemote: true })
);
const mockListStudyGroupMemberships = jest.fn<(...args: any[]) => Promise<any[]>>(async () => []);
const mockListStudyGroupJoinRequests = jest.fn<(...args: any[]) => Promise<any[]>>(async () => []);
const mockListStudyGroupInvites = jest.fn<(...args: any[]) => Promise<any[]>>(async () => []);
const mockCreateStudyGroupInvite = jest.fn<(...args: any[]) => Promise<any>>(async () => ({
  id: 'inv-1',
  groupId: 'grp-1',
  token: 'tok_settings_invite_123456',
  expiresAt: '2026-12-30T00:00:00Z',
  maxUses: null,
  useCount: 0,
  createdAt: '2026-12-16T00:00:00Z',
}));
const mockManageStudyGroupMembership = jest.fn<(...args: any[]) => Promise<void>>(async () => undefined);
const mockGetStudyRoomProfiles = jest.fn<(...args: any[]) => Promise<any[]>>(async () => []);
const mockGetStudyGroupActivityInsights = jest.fn<(...args: any[]) => Promise<any[]>>(async () => []);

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

jest.mock('expo-clipboard', () => ({
  setStringAsync: (...args: any[]) => mockClipboardSet(...args),
}));

jest.mock('@expo/vector-icons', () => ({
  Ionicons: () => null,
}));

jest.mock('../lib/supabase', () => ({
  supabaseConfigured: true,
  supabase: {},
}));

jest.mock('../lib/groupRooms', () => ({
  updateStudyGroupSettings: (...args: any[]) => mockUpdateStudyGroupSettings(...args),
  listStudyGroupMemberships: (...args: any[]) => mockListStudyGroupMemberships(...args),
  listStudyGroupJoinRequests: (...args: any[]) => mockListStudyGroupJoinRequests(...args),
  listStudyGroupInvites: (...args: any[]) => mockListStudyGroupInvites(...args),
  createStudyGroupInvite: (...args: any[]) => mockCreateStudyGroupInvite(...args),
  manageStudyGroupMembership: (...args: any[]) => mockManageStudyGroupMembership(...args),
  getStudyRoomProfiles: (...args: any[]) => mockGetStudyRoomProfiles(...args),
  getStudyGroupActivityInsights: (...args: any[]) => mockGetStudyGroupActivityInsights(...args),
}));

const INITIAL_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 24, left: 0, right: 0, bottom: 20 },
};

function wrap(ui: React.ReactElement) {
  return (
    <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
      <ThemeProvider mode="light">{ui}</ThemeProvider>
    </SafeAreaProvider>
  );
}

const leaderGroup: SourceGroupDescriptor = {
  id: 'grp-leader-1',
  name: 'RPSC Mains Circle',
  shortName: 'RM',
  description: 'Daily RAS & RPSC study accountability.',
  exam: 'RPSC',
  subject: 'State PSC',
  category: 'State PSC',
  privacy: 'Public',
  joinMethod: 'Open Join',
  hasPassword: false,
  membersCount: 4,
  memberLimit: 25,
  dailyTargetHours: 7,
  joined: true,
  ownerId: 'user-leader',
  memberRole: 'Owner',
  accentHex: '#2563EB',
  iconType: 'initials',
};

const memberGroup: SourceGroupDescriptor = {
  ...leaderGroup,
  id: 'grp-member-2',
  name: 'UPSC Dawn Batch',
  shortName: 'UD',
  ownerId: 'user-other-owner',
  memberRole: 'Member',
};

describe('Complete Group Settings Integration & Role Enforcement', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStorage.clear();
  });

  it('determines leader vs member strictly from authenticated user, membership, and role', () => {
    expect(resolveIsGroupLeader('user-leader', leaderGroup)).toBe(true);
    expect(resolveIsGroupLeader('user-admin', { joined: true, memberRole: 'Admin', ownerId: 'other' })).toBe(true);
    expect(resolveIsGroupLeader('user-member', memberGroup)).toBe(false);
    expect(resolveIsGroupLeader('user-leader', { ...leaderGroup, joined: false })).toBe(false);
    expect(resolveIsGroupLeader('', leaderGroup)).toBe(false);
  });

  it('renders full Leader View with all administrative sections and navigates sub-screens + back cleanly', async () => {
    const onCloseToDetail = jest.fn();
    const onApplyGroupPatch = jest.fn();
    const onOpenInvite = jest.fn();

    const { getByText, getAllByText, getByTestId, queryByText } = render(
      wrap(
        <GroupSettingsHost
          userId="user-leader"
          userName="KY Dhaka"
          sourceGroup={leaderGroup}
          onCloseToDetail={onCloseToDetail}
          onExitToMain={jest.fn()}
          onOpenInvite={onOpenInvite}
          onApplyGroupPatch={onApplyGroupPatch}
          onDisbandGroup={jest.fn(async () => {})}
          onLeaveGroup={jest.fn(async () => {})}
        />
      )
    );

    await waitFor(() => {
      expect(getByText('Group info/settings')).toBeTruthy();
    });

    // Overview card + Personal settings + Challenges & Missions + Leader Menu + Community & Moderation + Danger zone
    expect(getAllByText('RPSC Mains Circle').length).toBeGreaterThanOrEqual(1);
    expect(getByText('Personal settings')).toBeTruthy();
    expect(getByText('Challenges & Missions')).toBeTruthy();
    expect(getByText('Group leader menu')).toBeTruthy();
    expect(getByText('Community & Moderation')).toBeTruthy();
    expect(getByText('Change group name')).toBeTruthy();
    expect(getByText('Group introduction/rules')).toBeTruthy();
    expect(getByText('Change category')).toBeTruthy();
    expect(getByText('Change daily goal')).toBeTruthy();
    expect(getByText('Change capacity')).toBeTruthy();
    expect(getByText('Join method')).toBeTruthy();
    expect(getByText('Nickname rules')).toBeTruthy();
    expect(getByText('Change password')).toBeTruthy();
    expect(getByText('Join requests')).toBeTruthy();
    expect(getByText('Manage group members')).toBeTruthy();
    expect(getByText('Nudge everyone at once')).toBeTruthy();
    expect(getByText('Group chat')).toBeTruthy();
    expect(getByText('Show added time')).toBeTruthy();
    expect(getByText('Promote group')).toBeTruthy();
    expect(getByText('Disband group')).toBeTruthy();
    expect(queryByText('Leave group')).toBeNull();

    // Overview Invite button opens Share / Invite modal
    fireEvent.press(getByTestId('settings-overview-invite-btn'));
    expect(onOpenInvite).toHaveBeenCalledTimes(1);

    // Search filters rows dynamically
    fireEvent.changeText(getByTestId('group-settings-search-input'), 'capacity');
    expect(getByText('Change capacity')).toBeTruthy();
    expect(queryByText('Change password')).toBeNull();
    fireEvent.changeText(getByTestId('group-settings-search-input'), '');

    // Navigate to ChangeGroupName, rename, and save -> calls backend & patches parent group
    fireEvent.press(getByTestId('settings-row-change-group-name'));
    expect(getByTestId('change-group-name-input')).toBeTruthy();
    fireEvent.changeText(getByTestId('change-group-name-input'), 'RAS Toppers 2027');
    await act(async () => {
      fireEvent.press(getByTestId('save-group-name-btn'));
    });

    await waitFor(() => {
      expect(mockUpdateStudyGroupSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          groupId: 'grp-leader-1',
          name: 'RAS Toppers 2027',
        })
      );
      expect(onApplyGroupPatch).toHaveBeenCalledWith(
        'grp-leader-1',
        expect.objectContaining({ name: 'RAS Toppers 2027', shortName: 'RT' })
      );
      expect(getByText('Group info/settings')).toBeTruthy();
    });

    // Back from Hub returns to Group Detail
    fireEvent.press(getByTestId('group-settings-back-btn'));
    expect(onCloseToDetail).toHaveBeenCalledTimes(1);
  });

  it('renders Member View without any leader-only controls and enforces member permissions at action level', async () => {
    const { getByText, queryByText } = render(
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
      expect(getByText('Group info/settings')).toBeTruthy();
    });

    // Member-authorized sections & rows
    expect(getByText('Personal settings')).toBeTruthy();
    expect(getByText('Profile')).toBeTruthy();
    expect(getByText('Group notification settings')).toBeTruthy();
    expect(getByText('Group info')).toBeTruthy();
    expect(getByText('Group introduction/rules')).toBeTruthy();
    expect(getByText('Group leader')).toBeTruthy();
    expect(getByText('Challenges & Missions')).toBeTruthy();
    expect(getByText('Group challenge')).toBeTruthy();
    expect(getByText('Legacy Group missions')).toBeTruthy();
    expect(getByText('Group details')).toBeTruthy();
    expect(getByText('Show added time')).toBeTruthy();
    expect(getByText('Leave group')).toBeTruthy();

    // Leader-only sections & controls MUST be hidden
    expect(queryByText('Group leader menu')).toBeNull();
    expect(queryByText('Community & Moderation')).toBeNull();
    expect(queryByText('Change group name')).toBeNull();
    expect(queryByText('Change password')).toBeNull();
    expect(queryByText('Manage group members')).toBeNull();
    expect(queryByText('Disband group')).toBeNull();
  });

  it('blocks direct access to leader-only screens and rejects leader mutations when invoked by a member', async () => {
    let latestContext: ReturnType<typeof useGroupSettings> | null = null;
    const ContextProbe = () => {
      latestContext = useGroupSettings();
      return (
        <View>
          <Text>{latestContext.role}</Text>
          <ChangeGroupNameScreen
            navigation={{ navigate: jest.fn(), goBack: jest.fn(), popToTop: jest.fn() }}
          />
        </View>
      );
    };

    const { getByText, queryByTestId } = render(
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
      expect(getByText('Leader permission required')).toBeTruthy();
    });
    expect(queryByTestId('change-group-name-input')).toBeNull();

    // Even direct programmatic invocation of leader mutations rejects with authorization error
    await act(async () => {
      await expect(latestContext!.renameGroup('Hacked Name')).rejects.toThrow(
        'Only a group leader can perform this action.'
      );
      await expect(latestContext!.updateDailyGoal(10)).rejects.toThrow(
        'Only a group leader can perform this action.'
      );
      await expect(latestContext!.disbandGroup()).rejects.toThrow(
        'Only a group leader can perform this action.'
      );
    });
    expect(mockUpdateStudyGroupSettings).not.toHaveBeenCalled();
  });

  it('isolates settings state per group when switching between groups and supports global profile save', async () => {
    const firstRender = render(
      wrap(
        <GroupSettingsHost
          userId="user-leader"
          userName="KY Dhaka"
          sourceGroup={leaderGroup}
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
      expect(firstRender.getAllByText('RPSC Mains Circle').length).toBeGreaterThanOrEqual(1);
    });

    // Save profile for all groups from group 1
    fireEvent.press(firstRender.getByTestId('settings-row-profile'));
    await act(async () => {
      fireEvent.press(firstRender.getByText('Save for all groups'));
    });

    expect(mockStorage.get(getGroupSettingsStorageKey('user-leader', leaderGroup.id))).toBeTruthy();
    expect(mockStorage.get(getGlobalGroupProfileStorageKey('user-leader'))).toBeTruthy();

    // Switching to Group 2 must not leak Group 1's name, capacity, or daily goal
    firstRender.rerender(
      wrap(
        <GroupSettingsHost
          userId="user-leader"
          userName="KY Dhaka"
          sourceGroup={{
            ...memberGroup,
            id: 'grp-second',
            name: 'SSC CGL Quant',
            shortName: 'SC',
            dailyTargetHours: 4,
            memberLimit: 50,
            memberRole: 'Member',
          }}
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
      expect(firstRender.getByText('SSC CGL Quant')).toBeTruthy();
      expect(firstRender.queryByText('RPSC Mains Circle')).toBeNull();
      expect(firstRender.getByText('4h/day')).toBeTruthy();
    });
  });

  it('executes real disbandGroup (Leader) and leaveGroup (Member) flows from DangerZone', async () => {
    const onDisband = jest.fn(async () => {});
    const onLeave = jest.fn(async () => {});
    const onExit = jest.fn();

    const leaderUi = render(
      wrap(
        <GroupSettingsHost
          userId="user-leader"
          userName="KY Dhaka"
          sourceGroup={leaderGroup}
          onCloseToDetail={jest.fn()}
          onExitToMain={onExit}
          onOpenInvite={jest.fn()}
          onApplyGroupPatch={jest.fn()}
          onDisbandGroup={onDisband}
          onLeaveGroup={onLeave}
        />
      )
    );

    await waitFor(() => expect(leaderUi.getByTestId('settings-row-disband-group')).toBeTruthy());
    fireEvent.press(leaderUi.getByTestId('settings-row-disband-group'));
    fireEvent.changeText(leaderUi.getByTestId('disband-confirm-input'), 'RPSC Mains Circle');
    await act(async () => {
      fireEvent.press(leaderUi.getByTestId('danger-zone-confirm-btn'));
    });

    await waitFor(() => {
      expect(onDisband).toHaveBeenCalledWith('grp-leader-1');
      expect(onExit).toHaveBeenCalledTimes(1);
    });

    const memberUi = render(
      wrap(
        <GroupSettingsHost
          userId="user-member"
          userName="Aarav"
          sourceGroup={memberGroup}
          onCloseToDetail={jest.fn()}
          onExitToMain={onExit}
          onOpenInvite={jest.fn()}
          onApplyGroupPatch={jest.fn()}
          onDisbandGroup={onDisband}
          onLeaveGroup={onLeave}
        />
      )
    );

    await waitFor(() => expect(memberUi.getByTestId('settings-row-leave-group')).toBeTruthy());
    fireEvent.press(memberUi.getByTestId('settings-row-leave-group'));
    await act(async () => {
      fireEvent.press(memberUi.getByTestId('danger-zone-confirm-btn'));
    });

    await waitFor(() => {
      expect(onLeave).toHaveBeenCalledWith('grp-member-2');
    });
  });

  it('supports leader configuration, challenges, missions, moderation, and member personal settings end-to-end', async () => {
    mockListStudyGroupMemberships.mockResolvedValue([
      { user_id: 'user-leader', role: 'Owner', status: 'active', created_at: '2026-12-01T00:00:00Z' },
      { user_id: 'user-peer', role: 'Member', status: 'active', created_at: '2026-12-02T00:00:00Z' },
    ]);
    mockGetStudyRoomProfiles.mockResolvedValue([
      { user_id: 'user-leader', display_name: 'KY Dhaka', streak: 10 },
      { user_id: 'user-peer', display_name: 'Priya', streak: 6 },
    ]);
    mockListStudyGroupJoinRequests.mockResolvedValue([
      { user_id: 'user-req-1', display_name: 'Rohan', created_at: '2026-12-16T00:00:00Z' },
    ]);

    const onApplyGroupPatch = jest.fn();
    const onSendNudgeMessage = jest.fn(async () => {});

    const ui = render(
      wrap(
        <GroupSettingsHost
          userId="user-leader"
          userName="KY Dhaka"
          sourceGroup={leaderGroup}
          onCloseToDetail={jest.fn()}
          onExitToMain={jest.fn()}
          onOpenInvite={jest.fn()}
          onApplyGroupPatch={onApplyGroupPatch}
          onDisbandGroup={jest.fn(async () => {})}
          onLeaveGroup={jest.fn(async () => {})}
          onSendNudgeMessage={onSendNudgeMessage}
        />
      )
    );

    await waitFor(() => {
      expect(ui.getByTestId('settings-row-join-requests')).toBeTruthy();
      expect(ui.getByText('1')).toBeTruthy();
    });

    // Notification settings
    fireEvent.press(ui.getByTestId('settings-row-notifications'));
    expect(ui.getByText('Focus Protection')).toBeTruthy();
    await act(async () => {
      fireEvent.press(ui.getByText('Save Notification Settings'));
    });
    await waitFor(() => expect(ui.getByText('Group info/settings')).toBeTruthy());

    // Group Challenge: leader creates a challenge
    fireEvent.press(ui.getByTestId('settings-row-group-challenge'));
    fireEvent.changeText(ui.getByPlaceholderText('e.g. 7-Day RAS Answer Writing Sprint'), 'Mock Sprint');
    await act(async () => {
      fireEvent.press(ui.getByText('+ Launch Challenge'));
    });
    expect(ui.getByText('Mock Sprint')).toBeTruthy();
    fireEvent.press(ui.getByTestId('group-settings-back-btn'));

    // Legacy Missions: leader adds a mission
    fireEvent.press(ui.getByTestId('settings-row-legacy-missions'));
    fireEvent.changeText(ui.getByPlaceholderText('e.g. Reach 500 collective focus hours'), '500h Milestone');
    await act(async () => {
      fireEvent.press(ui.getByText('+ Add Mission'));
    });
    expect(ui.getByText('500h Milestone')).toBeTruthy();
    fireEvent.press(ui.getByTestId('group-settings-back-btn'));

    // Change Daily Goal
    fireEvent.press(ui.getByTestId('settings-row-change-daily-goal'));
    fireEvent.press(ui.getByText('10h / day'));
    await act(async () => {
      fireEvent.press(ui.getByText('Save Daily Goal (10h)'));
    });
    await waitFor(() => {
      expect(onApplyGroupPatch).toHaveBeenCalledWith(
        'grp-leader-1',
        expect.objectContaining({ dailyTargetHours: 10 })
      );
    });

    // Join Requests -> Approve
    fireEvent.press(ui.getByTestId('settings-row-join-requests'));
    await waitFor(() => expect(ui.getByText('Rohan')).toBeTruthy());
    await act(async () => {
      fireEvent.press(ui.getByText('Approve'));
    });
    expect(mockManageStudyGroupMembership).toHaveBeenCalledWith({
      groupId: 'grp-leader-1',
      targetUserId: 'user-req-1',
      action: 'approve',
    });
    fireEvent.press(ui.getByTestId('group-settings-back-btn'));

    // Manage Members -> Promote Co-Leader & Nudge
    fireEvent.press(ui.getByTestId('settings-row-manage-members'));
    await waitFor(() => expect(ui.getByText('Priya')).toBeTruthy());
    await act(async () => {
      const roleButtons = ui.getAllByText('Co-Leader');
      fireEvent.press(roleButtons[0]);
    });
    expect(mockManageStudyGroupMembership).toHaveBeenCalledWith({
      groupId: 'grp-leader-1',
      targetUserId: 'user-peer',
      action: 'set_role',
      role: 'Admin',
    });
    fireEvent.press(ui.getByTestId('group-settings-back-btn'));

    // Nudge Everyone
    fireEvent.press(ui.getByTestId('settings-row-nudge-everyone'));
    await act(async () => {
      fireEvent.press(ui.getByText(/Send Nudge to/));
    });
    expect(onSendNudgeMessage).toHaveBeenCalledWith(
      'grp-leader-1',
      'Time to lock in! Silent Focus Hall is open.'
    );
    await waitFor(() => expect(ui.getByText('Group info/settings')).toBeTruthy());

    // Group Chat settings
    fireEvent.press(ui.getByTestId('settings-row-group-chat'));
    fireEvent.press(ui.getByText('30S'));
    await act(async () => {
      fireEvent.press(ui.getByText('Save Chat Settings'));
    });
    await waitFor(() => {
      expect(onApplyGroupPatch).toHaveBeenCalledWith(
        'grp-leader-1',
        expect.objectContaining({ groupChatEnabled: true, slowMode: '30s' })
      );
    });
  });
});
