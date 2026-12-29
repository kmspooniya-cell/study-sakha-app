import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ActiveFocusSession } from '../lib/focusSession';
import type { GroupRoomFocusStatus } from '../lib/groupRoomFocusBridge';
import { useGroupRoomRealtime } from '../lib/groupRoomRealtime';
import type { ActiveStudyGroup, GroupRoomId } from '../lib/groupRooms';
import type { ChairState, StudyMember } from '../lib/smartStudyRoomTypes';

const EMPTY_PARTICIPANTS: never[] = [];
const EMPTY_PARTNER_COUNTS: Record<string, number> = {};
const noopSetPhase = () => {};
const noopSendReaction = async () => {};

function useFallbackGroupRoomRealtime() {
  return {
    participants: EMPTY_PARTICIPANTS,
    messages: EMPTY_PARTICIPANTS,
    phase: 'focus' as const,
    setPhase: noopSetPhase,
    connected: false,
    error: null,
    lastReaction: null,
    sendSilentReaction: noopSendReaction,
  };
}

const useRoomRealtimeHook =
  typeof useGroupRoomRealtime === 'function'
    ? useGroupRoomRealtime
    : useFallbackGroupRoomRealtime;

export type HallStatusFilter = 'all' | 'focusing' | 'paused';

const PARTNER_AVATAR_PALETTE = [
  '#059669',
  '#4F46E5',
  '#0D9488',
  '#7C3AED',
  '#D97706',
  '#E11D48',
  '#2563EB',
];

function initialsForName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AS';
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('');
}

function avatarColorForId(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return PARTNER_AVATAR_PALETTE[hash % PARTNER_AVATAR_PALETTE.length];
}

export type UseFocusCentreGroupOverlayParams = {
  groups: ActiveStudyGroup[];
  groupsLoading: boolean;
  groupsError: string;
  userId: string | null;
  displayName: string;
  currentSession: ActiveFocusSession | null;
  isOnBreak: boolean;
  actualFocusedSeconds?: number;
  initialGroupId?: string | null;
  groupPartnerCounts?: Record<string, number>;
  setActiveOverlayGroupId?: (groupId: string | null) => void;
};

export function useFocusCentreGroupOverlay({
  groups,
  groupsLoading,
  groupsError,
  userId,
  displayName,
  currentSession,
  isOnBreak,
  initialGroupId = null,
  groupPartnerCounts = EMPTY_PARTNER_COUNTS,
  setActiveOverlayGroupId,
}: UseFocusCentreGroupOverlayParams) {
  const [isGroupOverlayOpen, setIsGroupOverlayOpen] = useState(false);
  const [isHallSheetExpanded, setIsHallSheetExpanded] = useState(true);
  const [requestedGroupId, setRequestedGroupId] = useState<string | null>(
    initialGroupId ?? groups[0]?.id ?? null,
  );
  const [statusFilter, setStatusFilter] = useState<HallStatusFilter>('all');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [nodFeedback, setNodFeedback] = useState<string | null>(null);
  const nodTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const selectedGroupId = useMemo(() => {
    if (groups.length === 0) return null;
    if (requestedGroupId && groups.some((group) => group.id === requestedGroupId)) {
      return requestedGroupId;
    }
    if (initialGroupId && groups.some((group) => group.id === initialGroupId)) {
      return initialGroupId;
    }
    return groups[0]?.id ?? null;
  }, [groups, initialGroupId, requestedGroupId]);

  useEffect(() => () => {
    if (nodTimerRef.current) clearTimeout(nodTimerRef.current);
  }, []);

  useEffect(() => {
    const activeGroupId = isGroupOverlayOpen && selectedGroupId ? selectedGroupId : null;
    setActiveOverlayGroupId?.(activeGroupId);
  }, [isGroupOverlayOpen, selectedGroupId, setActiveOverlayGroupId]);

  useEffect(() => () => {
    setActiveOverlayGroupId?.(null);
  }, [setActiveOverlayGroupId]);

  const yourSeatStatus: ChairState = !currentSession
    ? 'available'
    : currentSession.phase === 'paused' || isOnBreak
      ? 'paused'
      : 'focusing';

  const presenceStatus: GroupRoomFocusStatus | null = currentSession
    ? isOnBreak
      ? 'break'
      : currentSession.phase === 'paused'
        ? 'paused'
        : 'focusing'
    : null;

  const currentSubject = currentSession
    ? currentSession.tagType === 'activity'
      ? currentSession.activity || 'Studying'
      : currentSession.subject ?? currentSession.topic ?? 'General Study'
    : 'Studying';

  const sessionId = currentSession?.id ?? null;
  const sessionStartedAt = currentSession?.startedAt ?? null;
  const sessionFocusedMs = currentSession?.focusedMilliseconds ?? 0;
  const sessionSegmentStartedAt = currentSession?.focusSegmentStartedAt ?? null;
  const sessionActivity = currentSession?.activity ?? null;
  const sessionSubject = currentSession?.subject ?? null;
  const sessionTopic = currentSession?.topic ?? null;
  const sessionTagType = currentSession?.tagType ?? null;
  const sessionMode = currentSession?.mode ?? null;
  const sessionPlannedSeconds = currentSession?.plannedSeconds ?? null;

  const focusActivity = useMemo(() => {
    if (!sessionId || !sessionStartedAt || !presenceStatus || !isGroupOverlayOpen || !selectedGroupId) {
      return null;
    }
    const updatedTimestamp = sessionSegmentStartedAt !== null
      ? new Date(sessionSegmentStartedAt).toISOString()
      : sessionStartedAt;
    return {
      roomSessionId: `focus-overlay-${selectedGroupId}`,
      focusSessionId: sessionId,
      startedAt: sessionStartedAt,
      subject: currentSubject,
      status: presenceStatus,
      elapsedSeconds: Math.max(0, Math.floor(sessionFocusedMs / 1000)),
      updatedAt: updatedTimestamp,
    };
  }, [
    currentSubject,
    isGroupOverlayOpen,
    presenceStatus,
    selectedGroupId,
    sessionFocusedMs,
    sessionId,
    sessionSegmentStartedAt,
    sessionStartedAt,
  ]);

  const activeGroupIdForRealtime = isGroupOverlayOpen && selectedGroupId ? selectedGroupId : '';
  const activeRoomIdForRealtime: GroupRoomId | null =
    isGroupOverlayOpen && selectedGroupId ? 'silent-focus' : null;

  const roomRealtime = useRoomRealtimeHook({
    groupId: activeGroupIdForRealtime,
    roomId: activeRoomIdForRealtime,
    userId,
    displayName: displayName || 'Aspirant',
    subject: currentSubject,
    focusing: yourSeatStatus === 'focusing',
    focusActivity,
  });

  const yourSeat = useMemo<StudyMember>(() => ({
    id: userId ?? 'current-user',
    name: displayName || 'You',
    initials: initialsForName(displayName || 'You'),
    avatarBgColor: '#2B4C7E',
    avatarTextColor: '#FFFFFF',
    exam: null,
    state: yourSeatStatus,
    subject: sessionId
      ? sessionTagType === 'activity'
        ? sessionActivity ?? null
        : sessionSubject ?? sessionTopic ?? null
      : null,
    topic: sessionTopic ?? null,
    mode: sessionMode === 'timer'
      ? 'Timer'
      : sessionMode === 'stopwatch'
        ? 'Stopwatch'
        : sessionMode === 'pomodoro'
          ? 'Pomodoro'
          : null,
    targetSeconds: sessionPlannedSeconds ?? null,
    elapsedSeconds: 0,
    startedAt: sessionStartedAt ?? null,
  }), [
    displayName,
    sessionActivity,
    sessionId,
    sessionMode,
    sessionPlannedSeconds,
    sessionStartedAt,
    sessionSubject,
    sessionTagType,
    sessionTopic,
    userId,
    yourSeatStatus,
  ]);

  const partnerSeats = useMemo<StudyMember[]>(() => {
    if (!roomRealtime.participants.length) return [];
    return roomRealtime.participants
      .filter((participant) => participant.userId !== userId)
      .map((participant) => {
        const state: ChairState = participant.focusSessionActive
          ? participant.focusSessionState === 'focusing'
            ? 'focusing'
            : participant.focusSessionState === 'paused' || participant.focusSessionState === 'break'
              ? 'paused'
              : 'available'
          : 'available';

        return {
          id: participant.userId,
          name: participant.name,
          initials: participant.initials || initialsForName(participant.name),
          avatarBgColor: avatarColorForId(participant.userId),
          avatarTextColor: '#FFFFFF',
          exam: null,
          state,
          subject: participant.subject || null,
          topic: null,
          mode: null,
          targetSeconds: null,
          elapsedSeconds: participant.focusElapsedSeconds ?? 0,
          startedAt: participant.focusStartedAt ?? null,
          focusUpdatedAt: participant.focusUpdatedAt ?? null,
        };
      });
  }, [roomRealtime.participants, userId]);

  const counts = useMemo(() => {
    const allCount = 1 + partnerSeats.length;
    const focusingCount =
      (yourSeatStatus === 'focusing' ? 1 : 0) +
      partnerSeats.filter((member) => member.state === 'focusing').length;
    const pausedCount =
      (yourSeatStatus === 'paused' ? 1 : 0) +
      partnerSeats.filter((member) => member.state === 'paused').length;
    return { allCount, focusingCount, pausedCount };
  }, [partnerSeats, yourSeatStatus]);

  const filteredSeats = useMemo<StudyMember[]>(() => {
    const includeSelf = statusFilter === 'all' || yourSeatStatus === statusFilter;
    const filteredPartners = partnerSeats.filter(
      (member) => statusFilter === 'all' || member.state === statusFilter,
    );
    return includeSelf ? [yourSeat, ...filteredPartners] : filteredPartners;
  }, [partnerSeats, statusFilter, yourSeat, yourSeatStatus]);

  const selectedMember = useMemo<StudyMember | null>(() => {
    if (!selectedMemberId) return null;
    if (selectedMemberId === yourSeat.id) return yourSeat;
    return partnerSeats.find((member) => member.id === selectedMemberId) ?? null;
  }, [partnerSeats, selectedMemberId, yourSeat]);

  const groupMemberCounts = useMemo<Record<string, number>>(() => {
    const result: Record<string, number> = {};
    for (const group of groups) {
      if (isGroupOverlayOpen && group.id === selectedGroupId && roomRealtime.connected) {
        result[group.id] = 1 + partnerSeats.length;
      } else {
        result[group.id] = 1 + (groupPartnerCounts[group.id] ?? 0);
      }
    }
    return result;
  }, [
    groupPartnerCounts,
    groups,
    isGroupOverlayOpen,
    partnerSeats.length,
    roomRealtime.connected,
    selectedGroupId,
  ]);

  const hasActivePartners = useMemo(
    () =>
      Object.values(groupPartnerCounts).some((count) => count > 0) ||
      (isGroupOverlayOpen && partnerSeats.length > 0),
    [groupPartnerCounts, isGroupOverlayOpen, partnerSeats.length],
  );

  const handleToggleGroupOverlay = useCallback(() => {
    setIsGroupOverlayOpen((currentlyOpen) => {
      if (!currentlyOpen) {
        setIsHallSheetExpanded(true);
        setRequestedGroupId((current) => {
          if (current && groups.some((group) => group.id === current)) return current;
          if (initialGroupId && groups.some((group) => group.id === initialGroupId)) return initialGroupId;
          return groups[0]?.id ?? null;
        });
        return true;
      }
      setSelectedMemberId(null);
      setNodFeedback(null);
      return false;
    });
  }, [groups, initialGroupId]);

  const closeGroupOverlay = useCallback(() => {
    setIsGroupOverlayOpen(false);
    setSelectedMemberId(null);
    setNodFeedback(null);
  }, []);

  const handleSelectGroup = useCallback((groupId: string) => {
    setRequestedGroupId(groupId);
    setIsHallSheetExpanded(true);
    setSelectedMemberId(null);
    setNodFeedback(null);
  }, []);

  const handleSelectFilter = useCallback((filter: HallStatusFilter) => {
    setStatusFilter(filter);
    setSelectedMemberId(null);
  }, []);

  const handleToggleSheetExpanded = useCallback(() => {
    setIsHallSheetExpanded((expanded) => !expanded);
    setSelectedMemberId(null);
  }, []);

  const handleSelectMember = useCallback((member: StudyMember) => {
    setSelectedMemberId((current) => (current === member.id ? null : member.id));
    setNodFeedback(null);
  }, []);

  const handleSendSilentNod = useCallback(async (member: StudyMember) => {
    try {
      await roomRealtime.sendSilentReaction('👋');
      setNodFeedback(`Sent silent nod to ${member.name.split(' ')[0]}`);
    } catch (error) {
      setNodFeedback(error instanceof Error ? error.message : 'Silent nod unavailable');
    }
    if (nodTimerRef.current) clearTimeout(nodTimerRef.current);
    nodTimerRef.current = setTimeout(() => setNodFeedback(null), 2200);
  }, [roomRealtime]);

  const hideBottomControls = isGroupOverlayOpen && isHallSheetExpanded;

  return {
    isGroupOverlayOpen,
    isHallSheetExpanded,
    selectedGroupId,
    statusFilter,
    selectedMemberId,
    selectedMember,
    yourSeat,
    yourSeatStatus,
    partnerSeats,
    filteredSeats,
    counts,
    groupMemberCounts,
    hasActivePartners,
    hideBottomControls,
    groupsLoading,
    groupsError,
    realtimeConnected: roomRealtime.connected,
    realtimeError: roomRealtime.error,
    lastReaction: roomRealtime.lastReaction,
    nodFeedback,
    handleToggleGroupOverlay,
    closeGroupOverlay,
    handleSelectGroup,
    handleSelectFilter,
    handleToggleSheetExpanded,
    handleSelectMember,
    handleSendSilentNod,
    clearSelectedMember: useCallback(() => setSelectedMemberId(null), []),
  };
}
