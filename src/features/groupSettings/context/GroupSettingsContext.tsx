import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import {
  createStudyGroupInvite,
  getStudyGroupActivityInsights,
  getStudyRoomProfiles,
  listStudyGroupInvites,
  listStudyGroupJoinRequests,
  listStudyGroupMemberships,
  manageStudyGroupMembership,
  updateStudyGroupIcon,
  updateStudyGroupSettings,
} from '../../../../lib/groupRooms';
import { BITMOJI_AURAS, BitmojiId, GroupIconType } from '../../groups/types/groupCreator';
import type { GroupIconSelectionPayload } from '../../groups/components/GroupIconSelector';
import { getGroupInviteUrl } from '../../../../lib/shareLinks';
import { supabaseConfigured } from '../../../../lib/supabase';
import {
  GroupMember,
  GroupProfile,
  GroupState,
  JoinMethod,
  JoinRequestItem,
  NicknameRules,
  NotificationSettings,
  PersistedGroupSettingsData,
  SlowModeOption,
  SourceGroupDescriptor,
  StudiconId,
  UserRole,
} from '../types';

export const GROUP_SETTINGS_STORAGE_PREFIX = 'sakha-group-settings-v1';
export const GROUP_GLOBAL_PROFILE_STORAGE_PREFIX = 'sakha-group-global-profile-v1';

export function getGroupSettingsStorageKey(userId: string, groupId: string): string {
  return `${GROUP_SETTINGS_STORAGE_PREFIX}:${encodeURIComponent(userId || 'anon')}:${encodeURIComponent(groupId)}`;
}

export function getGlobalGroupProfileStorageKey(userId: string): string {
  return `${GROUP_GLOBAL_PROFILE_STORAGE_PREFIX}:${encodeURIComponent(userId || 'anon')}`;
}

export async function loadPersistedGroupSettings(
  userId: string,
  groupId: string
): Promise<PersistedGroupSettingsData | null> {
  if (!groupId) return null;
  try {
    const raw = await AsyncStorage.getItem(getGroupSettingsStorageKey(userId, groupId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedGroupSettingsData;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function resolveIsGroupLeader(
  userId: string,
  sourceGroup: Pick<SourceGroupDescriptor, 'joined' | 'memberRole' | 'ownerId'>
): boolean {
  if (!userId || !sourceGroup.joined) return false;
  if (sourceGroup.memberRole === 'Owner' || sourceGroup.memberRole === 'Admin') return true;
  if (sourceGroup.ownerId && sourceGroup.ownerId === userId) return true;
  return false;
}

function buildInitials(name: string, fallback: string): string {
  const cleaned = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
  return cleaned || fallback.slice(0, 2).toUpperCase() || 'GS';
}

function studiconForIndex(index: number): StudiconId {
  const pool: StudiconId[] = ['desk', 'owl', 'reader', 'timer', 'books'];
  return pool[index % pool.length];
}

function mapBackendRoleToUiRole(
  backendRole: string
): GroupMember['role'] {
  if (backendRole === 'Owner') return 'leader';
  if (backendRole === 'Admin') return 'co-leader';
  return 'member';
}

function formatRelativeAge(isoDate: string): string {
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return 'Recently';
  const mins = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export interface GroupMetaPatch {
  name?: string;
  shortName?: string;
  description?: string;
  category?: string;
  dailyTargetHours?: number;
  memberLimit?: number;
  privacy?: 'Public' | 'Private';
  joinMethod?: SourceGroupDescriptor['joinMethod'];
  hasPassword?: boolean;
  membersCount?: number;
  iconType?: GroupIconType;
  bitmojiId?: BitmojiId | null;
  auraIndex?: number;
  imageUri?: string | null;
  accentHex?: string;
  groupChatEnabled?: boolean;
  slowMode?: SlowModeOption;
  muteChatInFocusHours?: boolean;
}

export function createGroupStateFromSource(
  sourceGroup: SourceGroupDescriptor,
  userId: string,
  userName: string
): GroupState {
  const isLeader = resolveIsGroupLeader(userId, sourceGroup);
  const rawTags = [
    sourceGroup.exam ? `#${sourceGroup.exam.replace(/\s+/g, '')}` : '',
    sourceGroup.subject ? `#${sourceGroup.subject.replace(/\s+/g, '')}` : '',
  ].filter(Boolean);
  const tags = Array.from(new Set(rawTags));
  const memberCount = sourceGroup.membersCount ?? (sourceGroup.joined ? 1 : 0);
  const capacity = sourceGroup.memberLimit ?? Math.max(memberCount, 20);

  const initialMembers: GroupMember[] =
    sourceGroup.joined && userId
      ? [
          {
            id: userId,
            userId,
            name: userName || 'You',
            role: isLeader
              ? sourceGroup.memberRole === 'Admin'
                ? 'co-leader'
                : 'leader'
              : 'member',
            backendRole:
              (sourceGroup.memberRole as GroupMember['backendRole']) ??
              (isLeader ? 'Owner' : 'Member'),
            status: 'Focused on daily target',
            studicon: 'desk',
            todayHours: 0,
            isOnline: true,
          },
        ]
      : [];

  return {
    id: sourceGroup.id,
    name: sourceGroup.name,
    initials: sourceGroup.shortName || buildInitials(sourceGroup.name, 'GS'),
    leaderName:
      sourceGroup.ownerId === userId || sourceGroup.memberRole === 'Owner'
        ? userName || 'Group Leader'
        : 'Group Leader',
    ownerId: sourceGroup.ownerId ?? null,
    privacy: sourceGroup.privacy,
    accentHex: sourceGroup.accentHex,
    iconType: sourceGroup.iconType,
    bitmojiId: sourceGroup.bitmojiId,
    auraIndex: sourceGroup.auraIndex,
    imageUri: sourceGroup.imageUri,
    introduction:
      sourceGroup.description || 'Collaborative exam preparation group on Study Sakha.',
    rules: [],
    tags,
    category: sourceGroup.category || sourceGroup.subject || sourceGroup.exam || 'General Focus',
    dailyGoalHours: sourceGroup.dailyTargetHours ?? 6,
    capacity,
    joinMethod: sourceGroup.joinMethod === 'Leader Approval' ? 'approval' : 'instant',
    nicknameRules: {
      enabled: false,
      prefix: '',
      minLength: 3,
      requireTargetYear: false,
    },
    isPasswordProtected: Boolean(
      sourceGroup.hasPassword || sourceGroup.joinMethod === 'Password Protected'
    ),
    password: '',
    groupChatEnabled: true,
    slowMode: 'off',
    muteChatInFocusHours: false,
    showAddedTime: true,
    lastPromotedText: 'Not promoted yet',
    lastNudgedText: 'Not nudged today',
    inviteCode: sourceGroup.id,
    challenges: [],
    missions: [],
    joinRequests: [],
    members: initialMembers,
    memberCount,
    notifications: {
      focusShield: true,
      dailyReminder: true,
      reminderTime: '06:00 AM',
      leaderNudges: true,
      chatMessages: true,
      challengeUpdates: true,
      memberJoins: false,
    },
    profile: {
      nickname: userName || 'Aspirant',
      statusMessage: 'Focused on daily target',
      studicon: 'desk',
      skin: 'sakura',
    },
  };
}

interface GroupSettingsContextValue {
  group: GroupState;
  role: UserRole;
  isLeader: boolean;
  isMember: boolean;
  currentUserId: string;
  toastMessage: string | null;
  showToast: (message: string) => void;
  openInviteModal: () => void;
  copyInviteLink: () => Promise<void>;
  saveProfile: (profile: GroupProfile, scope: 'current' | 'all') => Promise<void>;
  updateNotifications: (notifications: NotificationSettings) => Promise<void>;
  updateShowAddedTime: (showAddedTime: boolean) => Promise<void>;
  toggleChallengeJoin: (challengeId: string) => Promise<void>;
  createChallenge: (title: string, targetHours: number) => Promise<void>;
  addMission: (title: string) => Promise<void>;
  renameGroup: (name: string) => Promise<void>;
  updateGroupIcon: (selection: GroupIconSelectionPayload) => Promise<void>;
  updateIntroAndRules: (introduction: string, rules: string[]) => Promise<void>;
  updateCategory: (category: string) => Promise<void>;
  updateDailyGoal: (hours: number) => Promise<void>;
  updateCapacity: (capacity: number) => Promise<void>;
  updateJoinMethod: (method: JoinMethod) => Promise<void>;
  updateNicknameRules: (rules: NicknameRules) => Promise<void>;
  updatePasswordPrivacy: (isProtected: boolean, password: string) => Promise<void>;
  approveJoinRequest: (requestId: string) => Promise<void>;
  declineJoinRequest: (requestId: string) => Promise<void>;
  toggleCoLeader: (memberId: string) => Promise<void>;
  removeMember: (memberId: string) => Promise<void>;
  nudgeMember: (memberId: string) => Promise<void>;
  nudgeEveryone: (message: string) => Promise<void>;
  updateGroupChatSettings: (settings: {
    groupChatEnabled: boolean;
    slowMode: SlowModeOption;
    muteChatInFocusHours: boolean;
  }) => Promise<void>;
  promoteGroup: () => Promise<void>;
  disbandGroup: () => Promise<void>;
  leaveGroup: () => Promise<void>;
}

const GroupSettingsContext = createContext<GroupSettingsContextValue | undefined>(undefined);

export interface GroupSettingsProviderProps {
  children: React.ReactNode;
  userId: string;
  userName: string;
  sourceGroup: SourceGroupDescriptor;
  onOpenInvite: () => void;
  onApplyGroupPatch: (groupId: string, patch: GroupMetaPatch) => void;
  onDisbandGroup: (groupId: string) => Promise<void>;
  onLeaveGroup: (groupId: string) => Promise<void>;
  onSendNudgeMessage?: (groupId: string, text: string) => Promise<void>;
}

export const GroupSettingsProvider: React.FC<GroupSettingsProviderProps> = ({
  children,
  userId,
  userName,
  sourceGroup,
  onOpenInvite,
  onApplyGroupPatch,
  onDisbandGroup,
  onLeaveGroup,
  onSendNudgeMessage,
}) => {
  const [group, setGroup] = useState<GroupState>(() =>
    createGroupStateFromSource(sourceGroup, userId, userName)
  );
  const [liveMemberRole, setLiveMemberRole] = useState<string | null | undefined>(
    sourceGroup.memberRole
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeGroupIdRef = useRef(sourceGroup.id);
  const activeUserIdRef = useRef(userId);
  const groupRef = useRef(group);
  groupRef.current = group;

  const isLeader = useMemo(
    () =>
      resolveIsGroupLeader(userId, {
        joined: sourceGroup.joined,
        ownerId: sourceGroup.ownerId,
        memberRole: liveMemberRole !== undefined ? liveMemberRole : sourceGroup.memberRole,
      }),
    [liveMemberRole, sourceGroup.joined, sourceGroup.memberRole, sourceGroup.ownerId, userId]
  );
  const role: UserRole = isLeader ? 'leader' : 'member';
  const isMember = Boolean(userId && sourceGroup.joined);

  useEffect(() => {
    activeGroupIdRef.current = sourceGroup.id;
    activeUserIdRef.current = userId;
    setLiveMemberRole(sourceGroup.memberRole);
  }, [sourceGroup.id, sourceGroup.memberRole, userId]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = useCallback((message: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(message);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2400);
  }, []);

  const persistSettingsState = useCallback(
    async (next: GroupState) => {
      const payload: PersistedGroupSettingsData = {
        iconType: next.iconType,
        bitmojiId: next.bitmojiId,
        auraIndex: next.auraIndex,
        imageUri: next.imageUri,
        accentHex: next.accentHex,
        category: next.category,
        dailyGoalHours: next.dailyGoalHours,
        capacity: next.capacity,
        introduction: next.introduction,
        rules: next.rules,
        tags: next.tags,
        nicknameRules: next.nicknameRules,
        isPasswordProtected: next.isPasswordProtected,
        password: next.password,
        groupChatEnabled: next.groupChatEnabled,
        slowMode: next.slowMode,
        muteChatInFocusHours: next.muteChatInFocusHours,
        showAddedTime: next.showAddedTime,
        lastPromotedText: next.lastPromotedText,
        lastNudgedText: next.lastNudgedText,
        challenges: next.challenges,
        missions: next.missions,
        notifications: next.notifications,
        profile: next.profile,
      };
      try {
        await AsyncStorage.setItem(
          getGroupSettingsStorageKey(userId, next.id),
          JSON.stringify(payload)
        );
      } catch {
        // Ignore storage write failures gracefully
      }
    },
    [userId]
  );

  // Hydrate persisted settings + live Supabase members / join requests / invites for this exact group
  useEffect(() => {
    let active = true;
    const targetGroupId = sourceGroup.id;
    const targetUserId = userId;

    const hydrate = async () => {
      const base = createGroupStateFromSource(sourceGroup, targetUserId, userName);

      let persistedGroup: PersistedGroupSettingsData | null = null;
      let globalProfile: GroupProfile | null = null;
      try {
        const [rawGroup, rawGlobal] = await Promise.all([
          AsyncStorage.getItem(getGroupSettingsStorageKey(targetUserId, targetGroupId)),
          AsyncStorage.getItem(getGlobalGroupProfileStorageKey(targetUserId)),
        ]);
        if (rawGroup) {
          persistedGroup = JSON.parse(rawGroup) as PersistedGroupSettingsData;
        }
        if (rawGlobal) {
          globalProfile = JSON.parse(rawGlobal) as GroupProfile;
        }
      } catch {
        // Ignore malformed local cache
      }

      if (!active || activeGroupIdRef.current !== targetGroupId || activeUserIdRef.current !== targetUserId) {
        return;
      }

      const hasSourceIcon = Boolean(base.iconType && base.iconType !== 'initials');
      const hasPersistedIcon = Boolean(
        persistedGroup?.iconType && persistedGroup.iconType !== 'initials'
      );
      const resolvedIconFields = hasSourceIcon
        ? {
            iconType: base.iconType,
            bitmojiId: base.iconType === 'bitmoji' ? (base.bitmojiId ?? null) : null,
            auraIndex: base.auraIndex ?? 0,
            imageUri: base.iconType === 'image' ? (base.imageUri ?? null) : null,
            accentHex: base.accentHex,
          }
        : hasPersistedIcon
          ? {
              iconType: persistedGroup?.iconType,
              bitmojiId:
                persistedGroup?.iconType === 'bitmoji'
                  ? (persistedGroup.bitmojiId ?? null)
                  : null,
              auraIndex: persistedGroup?.auraIndex ?? base.auraIndex ?? 0,
              imageUri:
                persistedGroup?.iconType === 'image'
                  ? (persistedGroup.imageUri ?? null)
                  : null,
              accentHex: persistedGroup?.accentHex ?? base.accentHex,
            }
          : {
              iconType: base.iconType,
              bitmojiId: base.bitmojiId,
              auraIndex: base.auraIndex,
              imageUri: base.imageUri,
              accentHex: base.accentHex,
            };

      let merged: GroupState = {
        ...base,
        ...(persistedGroup ?? {}),
        ...resolvedIconFields,
        // Authoritative fields from backend group record always take precedence on load
        id: base.id,
        name: base.name,
        initials: base.initials,
        privacy: base.privacy,
        ownerId: base.ownerId,
        joinMethod: base.joinMethod,
        isPasswordProtected: base.isPasswordProtected || Boolean(persistedGroup?.isPasswordProtected),
        profile: persistedGroup?.profile ?? globalProfile ?? base.profile,
        notifications: persistedGroup?.notifications ?? base.notifications,
        nicknameRules: persistedGroup?.nicknameRules ?? base.nicknameRules,
        challenges: Array.isArray(persistedGroup?.challenges) ? persistedGroup.challenges : base.challenges,
        missions: Array.isArray(persistedGroup?.missions) ? persistedGroup.missions : base.missions,
        rules: Array.isArray(persistedGroup?.rules) ? persistedGroup.rules : base.rules,
        tags: Array.isArray(persistedGroup?.tags) ? persistedGroup.tags : base.tags,
      };

      setGroup(merged);

      if (!supabaseConfigured || !sourceGroup.joined || !targetUserId) {
        return;
      }

      try {
        const [memberships, insights, invites, pendingRequests] = await Promise.all([
          listStudyGroupMemberships(targetGroupId).catch(() => []),
          getStudyGroupActivityInsights(targetGroupId).catch(() => []),
          listStudyGroupInvites(targetGroupId).catch(() => []),
          isLeader ? listStudyGroupJoinRequests(targetGroupId).catch(() => []) : Promise.resolve([]),
        ]);

        if (!active || activeGroupIdRef.current !== targetGroupId || activeUserIdRef.current !== targetUserId) {
          return;
        }

        const activeMemberships = memberships.filter((m) => m.status === 'active');
        const selfMembership = activeMemberships.find((m) => m.user_id === targetUserId);
        if (selfMembership) {
          setLiveMemberRole(selfMembership.role);
        }
        const activeIds = activeMemberships.map((m) => m.user_id);
        const profiles = activeIds.length
          ? await getStudyRoomProfiles(targetGroupId, activeIds).catch(() => [])
          : [];

        if (!active || activeGroupIdRef.current !== targetGroupId || activeUserIdRef.current !== targetUserId) {
          return;
        }

        const profileMap = new Map(profiles.map((p) => [p.user_id, p]));
        const insightMap = new Map(insights.map((i) => [i.user_id, i]));

        const mappedMembers: GroupMember[] = activeMemberships.map((m, idx) => {
          const prof = profileMap.get(m.user_id);
          const ins = insightMap.get(m.user_id);
          const isSelf = m.user_id === targetUserId;
          const displayName = isSelf
            ? merged.profile.nickname || prof?.display_name || userName || 'You'
            : prof?.display_name || 'Study Aspirant';
          const hours = ins ? Math.round((ins.focus_seconds / 3600) * 10) / 10 : 0;
          return {
            id: m.user_id,
            userId: m.user_id,
            name: displayName,
            role: mapBackendRoleToUiRole(m.role),
            backendRole: m.role,
            status: isSelf
              ? merged.profile.statusMessage
              : prof?.streak
                ? `${prof.streak}d focus streak`
                : m.role,
            studicon: isSelf ? merged.profile.studicon : studiconForIndex(idx),
            todayHours: hours,
            isOnline: isSelf,
          };
        });

        const ownerMember =
          mappedMembers.find((m) => m.backendRole === 'Owner') ??
          mappedMembers.find((m) => m.backendRole === 'Admin');

        const mappedRequests: JoinRequestItem[] = pendingRequests.map((req) => ({
          id: req.user_id,
          userId: req.user_id,
          name: req.display_name,
          targetExam: merged.category,
          avgDailyHours: merged.dailyGoalHours,
          note: 'Requested to join this study group',
          requestedAt: formatRelativeAge(req.created_at),
        }));

        setGroup((prev) => ({
          ...prev,
          members: mappedMembers.length > 0 ? mappedMembers : prev.members,
          memberCount: Math.max(
            sourceGroup.membersCount ?? 0,
            mappedMembers.length > 0 ? mappedMembers.length : prev.memberCount
          ),
          capacity: Math.max(
            prev.capacity,
            mappedMembers.length > 0 ? mappedMembers.length : prev.memberCount
          ),
          leaderName: ownerMember?.name || prev.leaderName,
          joinRequests: mappedRequests,
          inviteCode: invites[0]?.token ?? prev.inviteCode,
        }));
      } catch {
        // Keep hydrated local state if network fails
      }
    };

    void hydrate();

    return () => {
      active = false;
    };
  }, [isLeader, sourceGroup, userId, userName]);

  const assertLeader = useCallback(() => {
    if (!isLeader) {
      const msg = 'Only a group leader can perform this action.';
      showToast(msg);
      throw new Error(msg);
    }
  }, [isLeader, showToast]);

  const assertMember = useCallback(() => {
    if (!isMember) {
      const msg = 'Join this group first to manage your settings.';
      showToast(msg);
      throw new Error(msg);
    }
  }, [isMember, showToast]);

  const updateGroupState = useCallback(
    (updater: (prev: GroupState) => GroupState) => {
      setGroup((prev) => {
        const next = updater(prev);
        void persistSettingsState(next);
        return next;
      });
    },
    [persistSettingsState]
  );

  const openInviteModal = useCallback(() => {
    onOpenInvite();
  }, [onOpenInvite]);

  const copyInviteLink = useCallback(async () => {
    if (!isMember) {
      showToast('Join this group before inviting peers.');
      return;
    }
    try {
      let token = groupRef.current.inviteCode;
      if (supabaseConfigured && (!token || token === groupRef.current.id)) {
        const existing = await listStudyGroupInvites(groupRef.current.id).catch(() => []);
        if (existing[0]?.token) {
          token = existing[0].token;
        } else {
          const created = await createStudyGroupInvite({ groupId: groupRef.current.id });
          token = created.token;
        }
      }
      const url = getGroupInviteUrl(token) ?? `studysakha://groups/invite/${encodeURIComponent(groupRef.current.id)}`;
      await Clipboard.setStringAsync(url);
      if (token !== groupRef.current.inviteCode) {
        updateGroupState((prev) => ({ ...prev, inviteCode: token }));
      }
      showToast('Invite link copied to clipboard!');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not copy invite link.');
    }
  }, [isMember, showToast, updateGroupState]);

  const saveProfile = useCallback(
    async (profile: GroupProfile, scope: 'current' | 'all') => {
      assertMember();
      updateGroupState((prev) => ({
        ...prev,
        profile,
        members: prev.members.map((m) =>
          m.userId === userId || m.id === userId
            ? {
                ...m,
                name: profile.nickname,
                status: profile.statusMessage,
                studicon: profile.studicon,
              }
            : m
        ),
      }));

      if (scope === 'all') {
        try {
          await AsyncStorage.setItem(
            getGlobalGroupProfileStorageKey(userId),
            JSON.stringify(profile)
          );
        } catch {
          // Ignore storage error
        }
        showToast('Profile saved for all groups!');
      } else {
        showToast(`Profile saved for ${groupRef.current.name}!`);
      }
    },
    [assertMember, showToast, updateGroupState, userId]
  );

  const updateNotifications = useCallback(
    async (notifications: NotificationSettings) => {
      assertMember();
      updateGroupState((prev) => ({ ...prev, notifications }));
      showToast('Notification preferences updated');
    },
    [assertMember, showToast, updateGroupState]
  );

  const updateShowAddedTime = useCallback(
    async (showAddedTime: boolean) => {
      assertMember();
      updateGroupState((prev) => ({ ...prev, showAddedTime }));
      showToast(`Show added time set to ${showAddedTime ? 'ON' : 'OFF'}`);
    },
    [assertMember, showToast, updateGroupState]
  );

  const toggleChallengeJoin = useCallback(
    async (challengeId: string) => {
      assertMember();
      updateGroupState((prev) => ({
        ...prev,
        challenges: prev.challenges.map((c) => {
          if (c.id !== challengeId) return c;
          const nextJoined = !c.joined;
          return {
            ...c,
            joined: nextJoined,
            participants: Math.max(0, c.participants + (nextJoined ? 1 : -1)),
          };
        }),
      }));
      showToast('Challenge participation updated');
    },
    [assertMember, showToast, updateGroupState]
  );

  const createChallenge = useCallback(
    async (title: string, targetHours: number) => {
      assertLeader();
      const trimmed = title.trim();
      if (!trimmed) {
        showToast('Enter a challenge title');
        return;
      }
      const hrs = Math.max(5, Number(targetHours) || 50);
      updateGroupState((prev) => ({
        ...prev,
        challenges: [
          {
            id: `ch_${Date.now()}`,
            title: trimmed,
            targetHours: hrs,
            currentHours: 0,
            durationDays: 7,
            participants: Math.max(1, prev.memberCount),
            joined: true,
          },
          ...prev.challenges,
        ],
      }));
      showToast('Group challenge created!');
    },
    [assertLeader, showToast, updateGroupState]
  );

  const addMission = useCallback(
    async (title: string) => {
      assertLeader();
      const trimmed = title.trim();
      if (!trimmed) {
        showToast('Enter a mission name');
        return;
      }
      updateGroupState((prev) => ({
        ...prev,
        missions: [
          {
            id: `ms_${Date.now()}`,
            title: trimmed,
            description: 'Collective milestone tracked across all active members.',
            progress: 25,
            rewardBadge: 'Legacy Scholar',
          },
          ...prev.missions,
        ],
      }));
      showToast('Legacy mission added');
    },
    [assertLeader, showToast, updateGroupState]
  );

  const renameGroup = useCallback(
    async (name: string) => {
      assertLeader();
      const trimmed = name.trim();
      if (trimmed.length < 2) {
        showToast('Group name must be at least 2 characters');
        return;
      }
      const current = groupRef.current;
      const backendJoinMethod: SourceGroupDescriptor['joinMethod'] = current.isPasswordProtected
        ? 'Password Protected'
        : current.joinMethod === 'approval'
          ? 'Leader Approval'
          : 'Open Join';
      const backendPrivacy: 'Public' | 'Private' =
        current.isPasswordProtected || current.joinMethod === 'approval' ? 'Private' : 'Public';

      await updateStudyGroupSettings({
        groupId: current.id,
        name: trimmed,
        privacy: current.privacy ?? backendPrivacy,
        joinMethod: backendJoinMethod,
      });

      const initials = buildInitials(trimmed, current.initials);
      updateGroupState((prev) => ({ ...prev, name: trimmed, initials }));
      onApplyGroupPatch(current.id, { name: trimmed, shortName: initials });
      showToast(`Group renamed to ${trimmed}`);
    },
    [assertLeader, onApplyGroupPatch, showToast, updateGroupState]
  );

  const updateGroupIcon = useCallback(
    async (selection: GroupIconSelectionPayload) => {
      assertLeader();
      const current = groupRef.current;
      const normalizedBitmojiId = selection.iconType === 'bitmoji' ? selection.bitmojiId : null;
      const normalizedImageUri = selection.iconType === 'image' ? selection.imageUri : null;
      const normalizedAuraIndex =
        selection.iconType === 'bitmoji' ? selection.auraIndex : current.auraIndex ?? 0;

      try {
        await updateStudyGroupIcon({
          groupId: current.id,
          iconType: selection.iconType,
          bitmojiId: normalizedBitmojiId,
          auraIndex: normalizedAuraIndex,
          imageUri: normalizedImageUri,
        });
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Could not update group icon.');
        throw error;
      }

      const nextAccentHex =
        selection.iconType === 'bitmoji'
          ? BITMOJI_AURAS[normalizedAuraIndex]?.dot ?? current.accentHex ?? '#2B6E63'
          : current.accentHex ?? '#2B6E63';

      updateGroupState((prev) => ({
        ...prev,
        iconType: selection.iconType,
        bitmojiId: normalizedBitmojiId,
        auraIndex: normalizedAuraIndex,
        imageUri: normalizedImageUri,
        accentHex: nextAccentHex,
      }));
      onApplyGroupPatch(current.id, {
        iconType: selection.iconType,
        bitmojiId: normalizedBitmojiId,
        auraIndex: normalizedAuraIndex,
        imageUri: normalizedImageUri,
        accentHex: nextAccentHex,
      });
      showToast('Group icon updated');
    },
    [assertLeader, onApplyGroupPatch, showToast, updateGroupState]
  );

  const updateIntroAndRules = useCallback(
    async (introduction: string, rules: string[]) => {
      assertLeader();
      const cleanedIntro = introduction.trim();
      const cleanedRules = rules.map((r) => r.trim()).filter(Boolean);
      updateGroupState((prev) => ({
        ...prev,
        introduction: cleanedIntro,
        rules: cleanedRules,
      }));
      onApplyGroupPatch(groupRef.current.id, { description: cleanedIntro });
      showToast('Group introduction & rules saved');
    },
    [assertLeader, onApplyGroupPatch, showToast, updateGroupState]
  );

  const updateCategory = useCallback(
    async (category: string) => {
      assertLeader();
      updateGroupState((prev) => ({ ...prev, category }));
      onApplyGroupPatch(groupRef.current.id, { category });
      showToast(`Category updated to ${category}`);
    },
    [assertLeader, onApplyGroupPatch, showToast, updateGroupState]
  );

  const updateDailyGoal = useCallback(
    async (hours: number) => {
      assertLeader();
      const clamped = Math.min(16, Math.max(1, Math.round(hours)));
      updateGroupState((prev) => ({ ...prev, dailyGoalHours: clamped }));
      onApplyGroupPatch(groupRef.current.id, { dailyTargetHours: clamped });
      showToast(`Daily goal set to ${clamped}h`);
    },
    [assertLeader, onApplyGroupPatch, showToast, updateGroupState]
  );

  const updateCapacity = useCallback(
    async (capacity: number) => {
      assertLeader();
      const minCap = Math.max(2, groupRef.current.memberCount, groupRef.current.members.length);
      const clamped = Math.min(100, Math.max(minCap, Math.round(capacity)));
      updateGroupState((prev) => ({ ...prev, capacity: clamped }));
      onApplyGroupPatch(groupRef.current.id, { memberLimit: clamped });
      showToast(`Group capacity updated to ${clamped} people`);
    },
    [assertLeader, onApplyGroupPatch, showToast, updateGroupState]
  );

  const updateJoinMethod = useCallback(
    async (method: JoinMethod) => {
      assertLeader();
      const current = groupRef.current;
      const backendJoinMethod: SourceGroupDescriptor['joinMethod'] =
        method === 'approval'
          ? 'Leader Approval'
          : current.isPasswordProtected
            ? 'Password Protected'
            : 'Open Join';
      const backendPrivacy: 'Public' | 'Private' =
        method === 'approval' || current.isPasswordProtected ? 'Private' : 'Public';

      await updateStudyGroupSettings({
        groupId: current.id,
        name: current.name,
        privacy: backendPrivacy,
        joinMethod: backendJoinMethod,
      });

      updateGroupState((prev) => ({
        ...prev,
        joinMethod: method,
        privacy: backendPrivacy,
      }));
      onApplyGroupPatch(current.id, {
        privacy: backendPrivacy,
        joinMethod: backendJoinMethod,
      });
      showToast(`Join method set to ${method === 'instant' ? 'Join now' : 'Approval'}`);
    },
    [assertLeader, onApplyGroupPatch, showToast, updateGroupState]
  );

  const updateNicknameRules = useCallback(
    async (nicknameRules: NicknameRules) => {
      assertLeader();
      updateGroupState((prev) => ({ ...prev, nicknameRules }));
      showToast(`Nickname rules ${nicknameRules.enabled ? 'enabled' : 'disabled'}`);
    },
    [assertLeader, showToast, updateGroupState]
  );

  const updatePasswordPrivacy = useCallback(
    async (isProtected: boolean, password: string) => {
      assertLeader();
      const trimmedPassword = password.trim();
      if (isProtected && trimmedPassword.length < 4) {
        showToast('Password must be at least 4 characters');
        throw new Error('Password must be at least 4 characters');
      }
      const current = groupRef.current;
      const backendJoinMethod: SourceGroupDescriptor['joinMethod'] = isProtected
        ? 'Password Protected'
        : current.joinMethod === 'approval'
          ? 'Leader Approval'
          : 'Open Join';
      const backendPrivacy: 'Public' | 'Private' =
        isProtected || current.joinMethod === 'approval' ? 'Private' : 'Public';

      await updateStudyGroupSettings({
        groupId: current.id,
        name: current.name,
        privacy: backendPrivacy,
        joinMethod: backendJoinMethod,
      });

      updateGroupState((prev) => ({
        ...prev,
        isPasswordProtected: isProtected,
        password: isProtected ? trimmedPassword : '',
        privacy: backendPrivacy,
      }));
      onApplyGroupPatch(current.id, {
        hasPassword: isProtected,
        privacy: backendPrivacy,
        joinMethod: backendJoinMethod,
      });
      showToast(isProtected ? 'Group password saved' : 'Group set to Public');
    },
    [assertLeader, onApplyGroupPatch, showToast, updateGroupState]
  );

  const approveJoinRequest = useCallback(
    async (requestId: string) => {
      assertLeader();
      const current = groupRef.current;
      if (current.memberCount >= current.capacity) {
        showToast('Group capacity full! Increase capacity first.');
        return;
      }
      const req = current.joinRequests.find((r) => r.id === requestId);
      if (!req) return;
      if (supabaseConfigured && req.userId) {
        await manageStudyGroupMembership({
          groupId: current.id,
          targetUserId: req.userId,
          action: 'approve',
        });
      }
      const nextCount = current.memberCount + 1;
      updateGroupState((prev) => ({
        ...prev,
        joinRequests: prev.joinRequests.filter((r) => r.id !== requestId),
        memberCount: nextCount,
        members: [
          ...prev.members,
          {
            id: req.userId ?? `mem_${Date.now()}`,
            userId: req.userId,
            name: req.name,
            role: 'member',
            backendRole: 'Member',
            status: req.targetExam,
            studicon: 'reader',
            todayHours: 0,
            isOnline: true,
          },
        ],
      }));
      onApplyGroupPatch(current.id, { membersCount: nextCount });
      showToast(`${req.name} approved & added to group`);
    },
    [assertLeader, onApplyGroupPatch, showToast, updateGroupState]
  );

  const declineJoinRequest = useCallback(
    async (requestId: string) => {
      assertLeader();
      const current = groupRef.current;
      const req = current.joinRequests.find((r) => r.id === requestId);
      if (supabaseConfigured && req?.userId) {
        await manageStudyGroupMembership({
          groupId: current.id,
          targetUserId: req.userId,
          action: 'decline',
        });
      }
      updateGroupState((prev) => ({
        ...prev,
        joinRequests: prev.joinRequests.filter((r) => r.id !== requestId),
      }));
      showToast('Join request declined');
    },
    [assertLeader, showToast, updateGroupState]
  );

  const toggleCoLeader = useCallback(
    async (memberId: string) => {
      assertLeader();
      const current = groupRef.current;
      const target = current.members.find((m) => m.id === memberId);
      if (!target || target.role === 'leader' || target.backendRole === 'Owner') {
        showToast('Cannot change the group owner role.');
        return;
      }
      const nextUiRole: GroupMember['role'] =
        target.role === 'co-leader' ? 'member' : 'co-leader';
      const nextBackendRole: 'Admin' | 'Member' =
        nextUiRole === 'co-leader' ? 'Admin' : 'Member';

      if (supabaseConfigured && target.userId) {
        await manageStudyGroupMembership({
          groupId: current.id,
          targetUserId: target.userId,
          action: 'set_role',
          role: nextBackendRole,
        });
      }

      updateGroupState((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId
            ? { ...m, role: nextUiRole, backendRole: nextBackendRole }
            : m
        ),
      }));
      showToast('Member role updated');
    },
    [assertLeader, showToast, updateGroupState]
  );

  const removeMember = useCallback(
    async (memberId: string) => {
      assertLeader();
      const current = groupRef.current;
      const target = current.members.find((m) => m.id === memberId);
      if (!target) return;
      if (target.role === 'leader' || target.backendRole === 'Owner' || target.userId === userId) {
        showToast('Cannot remove the group owner.');
        return;
      }
      if (supabaseConfigured && target.userId) {
        await manageStudyGroupMembership({
          groupId: current.id,
          targetUserId: target.userId,
          action: 'remove',
        });
      }
      const nextCount = Math.max(1, current.memberCount - 1);
      updateGroupState((prev) => ({
        ...prev,
        memberCount: nextCount,
        members: prev.members.filter((m) => m.id !== memberId),
      }));
      onApplyGroupPatch(current.id, { membersCount: nextCount });
      showToast(`${target.name} removed from group`);
    },
    [assertLeader, onApplyGroupPatch, showToast, updateGroupState, userId]
  );

  const nudgeMember = useCallback(
    async (memberId: string) => {
      assertLeader();
      const target = groupRef.current.members.find((m) => m.id === memberId);
      if (!target) return;
      if (onSendNudgeMessage) {
        try {
          await onSendNudgeMessage(
            groupRef.current.id,
            `Study Nudge for @${target.name}: Time to check in on your daily target!`
          );
        } catch {
          // Keep UX responsive if chat delivery fails
        }
      }
      showToast(`Nudged ${target.name}!`);
    },
    [assertLeader, onSendNudgeMessage, showToast]
  );

  const nudgeEveryone = useCallback(
    async (message: string) => {
      assertLeader();
      const trimmed = message.trim();
      if (!trimmed) return;
      if (onSendNudgeMessage) {
        await onSendNudgeMessage(groupRef.current.id, trimmed);
      }
      updateGroupState((prev) => ({ ...prev, lastNudgedText: 'Just now' }));
      showToast(`Nudge sent to all ${Math.max(1, groupRef.current.memberCount)} members!`);
    },
    [assertLeader, onSendNudgeMessage, showToast, updateGroupState]
  );

  const updateGroupChatSettings = useCallback(
    async (settings: {
      groupChatEnabled: boolean;
      slowMode: SlowModeOption;
      muteChatInFocusHours: boolean;
    }) => {
      assertLeader();
      updateGroupState((prev) => ({
        ...prev,
        groupChatEnabled: settings.groupChatEnabled,
        slowMode: settings.slowMode,
        muteChatInFocusHours: settings.muteChatInFocusHours,
      }));
      onApplyGroupPatch(groupRef.current.id, {
        groupChatEnabled: settings.groupChatEnabled,
        slowMode: settings.slowMode,
        muteChatInFocusHours: settings.muteChatInFocusHours,
      });
      showToast(`Group chat turned ${settings.groupChatEnabled ? 'ON' : 'OFF'}`);
    },
    [assertLeader, onApplyGroupPatch, showToast, updateGroupState]
  );

  const promoteGroup = useCallback(async () => {
    assertLeader();
    const current = groupRef.current;
    if (current.privacy === 'Private') {
      showToast('Set group to Public in Change password before promoting to Discovery.');
      return;
    }
    updateGroupState((prev) => ({ ...prev, lastPromotedText: 'Just now' }));
    showToast('Group bumped to top of Discovery feed!');
  }, [assertLeader, showToast, updateGroupState]);

  const disbandGroup = useCallback(async () => {
    assertLeader();
    const targetId = groupRef.current.id;
    await onDisbandGroup(targetId);
    try {
      await AsyncStorage.removeItem(getGroupSettingsStorageKey(userId, targetId));
    } catch {
      // Ignore cleanup errors
    }
  }, [assertLeader, onDisbandGroup, userId]);

  const leaveGroup = useCallback(async () => {
    assertMember();
    const targetId = groupRef.current.id;
    await onLeaveGroup(targetId);
    try {
      await AsyncStorage.removeItem(getGroupSettingsStorageKey(userId, targetId));
    } catch {
      // Ignore cleanup errors
    }
  }, [assertMember, onLeaveGroup, userId]);

  return (
    <GroupSettingsContext.Provider
      value={{
        group,
        role,
        isLeader,
        isMember,
        currentUserId: userId,
        toastMessage,
        showToast,
        openInviteModal,
        copyInviteLink,
        saveProfile,
        updateNotifications,
        updateShowAddedTime,
        toggleChallengeJoin,
        createChallenge,
        addMission,
        renameGroup,
        updateGroupIcon,
        updateIntroAndRules,
        updateCategory,
        updateDailyGoal,
        updateCapacity,
        updateJoinMethod,
        updateNicknameRules,
        updatePasswordPrivacy,
        approveJoinRequest,
        declineJoinRequest,
        toggleCoLeader,
        removeMember,
        nudgeMember,
        nudgeEveryone,
        updateGroupChatSettings,
        promoteGroup,
        disbandGroup,
        leaveGroup,
      }}
    >
      {children}
    </GroupSettingsContext.Provider>
  );
};

export const useGroupSettings = () => {
  const ctx = useContext(GroupSettingsContext);
  if (!ctx) {
    throw new Error('useGroupSettings must be used inside GroupSettingsProvider');
  }
  return ctx;
};
