import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import type { FocusLockSessionConfig, FocusSessionMode, FocusSessionSetup } from '../components/FocusSessionSetupModal';
import { appendFocusHistory } from './focusHistory';
import type { FocusSessionCategory, FocusTagType } from './focusHistory';
import { getFocusedMilliseconds, getFocusedSeconds, shouldPromptToSaveFocusSession } from './focusTimerAccounting';
import { retryPendingStudyMemberActivities, syncStudyMemberActivityWithRetry } from './groupActivitySync';
import {
  endGroupRoomFocus,
  getGroupRoomFocusContexts,
  publishGroupRoomFocus,
  subscribeGroupRoomFocusControls,
} from './groupRoomFocusBridge';
import type { GroupRoomFocusContext, GroupRoomFocusStatus } from './groupRoomFocusBridge';
import { useGroupFocusPresence } from './groupRoomRealtime';
import type { RealtimeDiagnosticState } from './groupRoomRealtime';
import { getActiveStudyGroups } from './groupRooms';
import type { ActiveStudyGroup, GroupRoomId } from './groupRooms';
import { classifySyncError, logStructuredSyncEvent } from './groupSyncErrors';
import { getSchedulePlanDurationSeconds } from './planner';
import { focusLockNative } from './focusLockNative';
import { readFocusLockSnapshot } from './focusLockSnapshot';
import { resolveEffectiveBlockedPackages } from './focusLockP2Helpers';
import { logFocusDiagnostic } from './focusDiagnostics';
import { dayKey, getUserScopedStorageKey, PlannerScheduleItem, PlannerTask, useStore } from './store';

export const FOCUS_STUDY_HISTORY_KEY = 'study-sakha-focus-history-v1';
export const FOCUS_ACTIVE_SESSION_KEY = 'study-sakha-focus-active-session-v1';
export const FOCUS_LOCK_STOP_PENDING_KEY = 'study-sakha-focus-lock-stop-pending-v1';

const NATIVE_FOCUS_LOCK_TIMEOUT_MS = 2000;
const NATIVE_FOCUS_LOCK_START_TIMEOUT_MS = 5000;

const EMPTY_PARTNER_COUNTS: Record<string, number> = {};

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      timeout = setTimeout(() => reject(new Error(message)), timeoutMs);
    }),
  ]).finally(() => clearTimeout(timeout));
}

export type SessionStatus = 'completed' | 'saved_early';
export type SessionPhase = 'focus' | 'break' | 'paused';

export type CompletionRecord = {
  id: string;
  sessionId: string;
  userId?: string;
  startedAt: string;
  endedAt: string;
  completedAt: string;
  date: string;
  focusedSeconds: number;
  actualSeconds: number;
  plannedSeconds: number | null;
  plannedMinutes?: number;
  mode: FocusSessionMode;
  sessionType: FocusSessionCategory;
  tagType?: FocusTagType;
  subject?: string;
  activity?: string;
  topic?: string;
  taskId?: string;
  scheduleId?: string;
  scheduleOccurrenceId?: string;
  groupId?: string;
  minutes: number;
  status: SessionStatus;
};

export type ActiveFocusSession = {
  id: string;
  userId: string | null;
  startedAt: string;
  mode: FocusSessionMode;
  sessionType: FocusSessionCategory;
  tagType?: FocusTagType | null;
  plannedSeconds: number | null;
  focusedMilliseconds: number;
  focusSegmentStartedAt: number | null;
  phase: SessionPhase;
  resumePhase: 'focus' | 'break' | null;
  breakElapsedMilliseconds: number;
  breakStartedAt: number | null;
  breakDurationSeconds?: number;
  subject: string | null;
  activity?: string | null;
  topic: string | null;
  taskId: string | null;
  scheduleId: string | null;
  scheduleOccurrenceId: string | null;
  schedulePlannedSeconds: number | null;
  task: PlannerTask | PlannerScheduleItem | null;
  groupId: string | null;
  sessionLabel: string;
  endRequested: boolean;
  /** Configuration only; native enforcement remains authoritative on Android. */
  focusLock?: FocusLockSessionConfig;
  pomodoro?: {
    focusMinutes: number;
    breakMinutes: number;
    rounds: number;
  };
  pendingRecord?: CompletionRecord;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object';
}

function isValidTimestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function isNonNegativeFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function isStoredFocusTask(value: unknown): value is PlannerTask | PlannerScheduleItem {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.category !== 'string') return false;
  return (
    (typeof value.label === 'string' && typeof value.targetDate === 'string') ||
    (typeof value.title === 'string' && (value.date === undefined || typeof value.date === 'string'))
  );
}

export function isCompletionRecord(value: unknown): value is CompletionRecord {
  return isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.sessionId === 'string' &&
    isValidTimestamp(value.startedAt) &&
    isValidTimestamp(value.endedAt) &&
    isValidTimestamp(value.completedAt) &&
    isNonNegativeFiniteNumber(value.focusedSeconds) &&
    isNonNegativeFiniteNumber(value.actualSeconds) &&
    (value.plannedSeconds === null || isNonNegativeFiniteNumber(value.plannedSeconds)) &&
    (value.mode === 'timer' || value.mode === 'pomodoro' || value.mode === 'stopwatch') &&
    (value.status === 'completed' || value.status === 'saved_early') &&
    isNonNegativeFiniteNumber(value.minutes) &&
    (value.scheduleId === undefined || typeof value.scheduleId === 'string') &&
    (value.scheduleOccurrenceId === undefined || typeof value.scheduleOccurrenceId === 'string');
}

export function isValidFocusSessionSetup(value: unknown): value is FocusSessionSetup {
  if (!isRecord(value)) return false;
  if (!['timer', 'pomodoro', 'stopwatch'].includes(String(value.mode))) return false;
  if (value.sessionId !== undefined && (typeof value.sessionId !== 'string' || value.sessionId.length === 0)) return false;
  if (
    !isNonNegativeFiniteNumber(value.durationMinutes) ||
    (value.mode !== 'stopwatch' && value.durationMinutes <= 0)
  ) return false;
  if (value.selection !== null && value.selection !== 'manual' && value.selection !== 'schedule') return false;
  if (typeof value.tag !== 'string') return false;
  if (value.tagType !== undefined && value.tagType !== 'subject' && value.tagType !== 'activity') return false;
  if (value.pomodoro !== undefined) {
    if (!isRecord(value.pomodoro)) return false;
    if (!isNonNegativeFiniteNumber(value.pomodoro.focusMinutes) ||
      value.pomodoro.focusMinutes < 5 ||
      value.pomodoro.focusMinutes > 120) return false;
    if (!isNonNegativeFiniteNumber(value.pomodoro.breakMinutes) ||
      value.pomodoro.breakMinutes < 1 ||
      value.pomodoro.breakMinutes > 45) return false;
    if (typeof value.pomodoro.rounds !== 'number' ||
      !Number.isInteger(value.pomodoro.rounds) ||
      ![2, 3, 4, 6].includes(value.pomodoro.rounds)) return false;
  }
  if (value.startInBreak !== undefined && typeof value.startInBreak !== 'boolean') return false;
  if (value.focusLock !== undefined) {
    if (!isRecord(value.focusLock) || typeof value.focusLock.enabled !== 'boolean') return false;
    if (value.focusLock.profileId !== undefined && typeof value.focusLock.profileId !== 'string') return false;
    if (value.focusLock.strategy !== undefined && value.focusLock.strategy !== 'block' && value.focusLock.strategy !== 'allow') return false;
    if (value.focusLock.strictLevel !== undefined && (
      typeof value.focusLock.strictLevel !== 'number' ||
      !Number.isInteger(value.focusLock.strictLevel) ||
      value.focusLock.strictLevel < 1 ||
      value.focusLock.strictLevel > 3
    )) return false;
    if (value.focusLock.selectedAppIds !== undefined && (!Array.isArray(value.focusLock.selectedAppIds) || !value.focusLock.selectedAppIds.every((id) => typeof id === 'string'))) return false;
    if (value.focusLock.syncPomodoro !== undefined && typeof value.focusLock.syncPomodoro !== 'boolean') return false;
  }
  if (
    value.scheduleOccurrenceId !== undefined &&
    (typeof value.scheduleOccurrenceId !== 'string' || value.scheduleOccurrenceId.length === 0)
  ) return false;
  if (value.selection === 'schedule' && !isStoredFocusTask(value.task)) return false;
  if (value.selection !== 'schedule' && value.task !== null) return false;
  return true;
}

export function isActiveFocusSession(value: unknown): value is ActiveFocusSession {
  return isRecord(value) &&
    typeof value.id === 'string' &&
    (value.userId === null || typeof value.userId === 'string') &&
    isValidTimestamp(value.startedAt) &&
    (value.mode === 'timer' || value.mode === 'pomodoro' || value.mode === 'stopwatch') &&
    (value.plannedSeconds === null || isNonNegativeFiniteNumber(value.plannedSeconds)) &&
    isNonNegativeFiniteNumber(value.focusedMilliseconds) &&
    (value.focusSegmentStartedAt === null || isNonNegativeFiniteNumber(value.focusSegmentStartedAt)) &&
    (value.phase === 'focus' || value.phase === 'break' || value.phase === 'paused') &&
    (value.resumePhase === null || value.resumePhase === 'focus' || value.resumePhase === 'break') &&
    isNonNegativeFiniteNumber(value.breakElapsedMilliseconds) &&
    (value.breakDurationSeconds === undefined || isNonNegativeFiniteNumber(value.breakDurationSeconds)) &&
    (value.breakStartedAt === null || isNonNegativeFiniteNumber(value.breakStartedAt)) &&
    (value.subject === null || typeof value.subject === 'string') &&
    (value.activity === undefined || value.activity === null || typeof value.activity === 'string') &&
    (value.tagType === undefined || value.tagType === null || value.tagType === 'subject' || value.tagType === 'activity') &&
    (value.topic === null || typeof value.topic === 'string') &&
    (value.taskId === null || typeof value.taskId === 'string') &&
    (value.scheduleId === undefined || value.scheduleId === null || typeof value.scheduleId === 'string') &&
    (value.scheduleOccurrenceId === undefined || value.scheduleOccurrenceId === null || typeof value.scheduleOccurrenceId === 'string') &&
    (value.schedulePlannedSeconds === undefined || value.schedulePlannedSeconds === null || isNonNegativeFiniteNumber(value.schedulePlannedSeconds)) &&
    (value.task === null || isStoredFocusTask(value.task)) &&
    (value.groupId === null || typeof value.groupId === 'string') &&
    typeof value.sessionLabel === 'string' &&
    typeof value.endRequested === 'boolean' &&
    (value.focusLock === undefined || (
      isRecord(value.focusLock) &&
      typeof value.focusLock.enabled === 'boolean' &&
      (value.focusLock.syncPomodoro === undefined || typeof value.focusLock.syncPomodoro === 'boolean')
    )) &&
    (value.pomodoro === undefined || (
      isRecord(value.pomodoro) &&
      isNonNegativeFiniteNumber(value.pomodoro.focusMinutes) &&
      isNonNegativeFiniteNumber(value.pomodoro.breakMinutes) &&
      Number.isInteger(value.pomodoro.rounds)
    )) &&
    (value.pendingRecord === undefined || isCompletionRecord(value.pendingRecord));
}

export function createFocusSessionId() {
  return `focus-${Date.now()}-${Math.floor(Math.random() * 1_000_000_000)}`;
}

export function formatFocusClock(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remaining = total % 60;
  return hours > 0
    ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`
    : `${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`;
}

function getTaskTitle(task: PlannerTask | PlannerScheduleItem | null) {
  if (!task) return null;
  return 'label' in task ? task.label : task.title;
}

export const PRAISE_MESSAGES = [
  "Outstanding Work! You've made great progress.",
  'A strong session. Keep building on this momentum.',
  'You showed up for your goals. That matters.',
  'Focused effort adds up. Be proud of this step.',
];

export const EARLY_PRAISE_MESSAGES = [
  'Good Effort! Your Focus Session Has Been Saved.',
  'You made time for your goal. Keep going when you are ready.',
  'Every focused minute counts. Nice work showing up.',
];

function randomMessage(messages: string[]) {
  return messages[Math.floor(Math.random() * messages.length)];
}

export type FocusCompletionPayload = {
  session: CompletionRecord;
  message: string;
  groupSyncWarning?: string;
};

type CompleteCallbacks = {
  onCompleted?: (payload: FocusCompletionPayload) => void;
};

export type ActiveHallContext = {
  groupId: string;
  groupName: string;
  roomId: GroupRoomId;
  roomName: string;
  roomSessionId: string;
  isInsideHall: boolean;
};

export type FocusSessionContextValue = {
  session: ActiveFocusSession | null;
  sessionRef: React.MutableRefObject<ActiveFocusSession | null>;
  clockNow: number;
  sessionStorageReady: boolean;
  isFinalizing: boolean;
  saveError: string;
  setSaveError: React.Dispatch<React.SetStateAction<string>>;
  endConfirmationVisible: boolean;
  setEndConfirmationVisible: React.Dispatch<React.SetStateAction<boolean>>;
  earlyExitConfirmationVisible: boolean;
  setEarlyExitConfirmationVisible: React.Dispatch<React.SetStateAction<boolean>>;
  resumeAfterEarlyExit: boolean;
  cancelEndSession: () => void;
  joinedGroups: ActiveStudyGroup[];
  joinedGroupsLoading: boolean;
  joinedGroupsError: string;
  groupPresenceError: string;
  groupPartnerCounts: Record<string, number>;
  setActiveOverlayGroupId: (groupId: string | null) => void;
  diagnosticState: RealtimeDiagnosticState;
  activeRoomContext: GroupRoomFocusContext | null;
  setActiveRoomContext: (ctx: GroupRoomFocusContext | null) => void;
  activeHallContext: ActiveHallContext | null;
  setActiveHallContext: (ctx: ActiveHallContext | null) => void;
  registerHallOpener: (handler: (() => void) | null) => void;
  openActiveHall: () => void;
  currentRouteName: string | undefined;
  setCurrentRouteName: (name: string | undefined) => void;
  startSession: (setup: FocusSessionSetup, roomFocus?: GroupRoomFocusContext | null) => ActiveFocusSession | null;
  startProtectedSession: (setup: FocusSessionSetup, roomFocus?: GroupRoomFocusContext | null) => Promise<ActiveFocusSession | null>;
  togglePause: () => void;
  toggleBreak: () => void;
  toggleProtectedPause: () => Promise<void>;
  toggleProtectedBreak: () => Promise<void>;
  resetSession: () => void;
  updateSessionSubject: (subject: string) => void;
  requestEndSession: (now?: number, callbacks?: CompleteCallbacks) => void;
  completeSession: (
    value: ActiveFocusSession,
    status: SessionStatus,
    existingRecord?: CompletionRecord,
    callbacks?: CompleteCallbacks,
  ) => Promise<void>;
  discardSession: (value: ActiveFocusSession, onDiscarded?: () => void) => Promise<void>;
  stayInSession: () => void;
  registerCompletionHandler: (handler: ((payload: FocusCompletionPayload) => void) | null) => void;
  refreshJoinedGroups: () => void;
  actualFocusedSeconds: number;
  secondsRemaining: number;
  isOnBreak: boolean;
  isRunning: boolean;
};

const FocusSessionCtx = createContext<FocusSessionContextValue | null>(null);

export function useOptionalFocusSession(): FocusSessionContextValue | null {
  return useContext(FocusSessionCtx);
}

export function useFocusSession(): FocusSessionContextValue {
  const ctx = useContext(FocusSessionCtx);
  if (!ctx) throw new Error('useFocusSession must be used inside FocusSessionProvider');
  return ctx;
}

export function FocusSessionProvider({
  children,
  onNavigateCompletion,
}: {
  children: React.ReactNode;
  onNavigateCompletion?: (payload: FocusCompletionPayload) => void;
}) {
  const { state: storeState, dispatch } = useStore();
  const breakSeconds = Math.max(0, (storeState.settings?.shortBreakMinutes ?? 5) * 60);
  const userId = storeState.user?.id ?? null;
  const activeStorageKey = useMemo(
    () => getUserScopedStorageKey(FOCUS_ACTIVE_SESSION_KEY, userId),
    [userId],
  );
  const pendingNativeStopStorageKey = useMemo(
    () => getUserScopedStorageKey(FOCUS_LOCK_STOP_PENDING_KEY, userId),
    [userId],
  );

  const [session, setSession] = useState<ActiveFocusSession | null>(null);
  const sessionRef = useRef<ActiveFocusSession | null>(null);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const [hydratedStorageKey, setHydratedStorageKey] = useState<string | null>(null);
  const sessionStorageReady = hydratedStorageKey === activeStorageKey;
  const [endConfirmationVisible, setEndConfirmationVisible] = useState(false);
  const [earlyExitConfirmationVisible, setEarlyExitConfirmationVisible] = useState(false);
  const [resumeAfterEarlyExit, setResumeAfterEarlyExit] = useState(false);
  const [resumeAfterEndConfirmation, setResumeAfterEndConfirmation] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [activeRoomContext, setActiveRoomContextState] = useState<GroupRoomFocusContext | null>(null);
  const activeRoomContextRef = useRef<GroupRoomFocusContext | null>(null);
  const setActiveRoomContext = useCallback((ctx: GroupRoomFocusContext | null) => {
    activeRoomContextRef.current = ctx;
    setActiveRoomContextState(ctx);
  }, []);
  const [activeHallContext, setActiveHallContext] = useState<ActiveHallContext | null>(null);
  const [currentRouteName, setCurrentRouteNameState] = useState<string | undefined>(undefined);
  const setCurrentRouteName = useCallback((name: string | undefined) => {
    setCurrentRouteNameState((previous) => previous === name ? previous : name);
  }, []);
  const hallOpenerRef = useRef<(() => void) | null>(null);
  const registerHallOpener = useCallback((handler: (() => void) | null) => {
    hallOpenerRef.current = handler;
  }, []);
  const openActiveHall = useCallback(() => {
    hallOpenerRef.current?.();
  }, []);
  const [joinedGroups, setJoinedGroups] = useState<ActiveStudyGroup[]>([]);
  const [joinedGroupsLoading, setJoinedGroupsLoading] = useState(Boolean(userId));
  const [joinedGroupsError, setJoinedGroupsError] = useState('');
  const [groupPresenceError, setGroupPresenceError] = useState('');
  const [activeOverlayGroupId, setActiveOverlayGroupIdState] = useState<string | null>(null);
  const setActiveOverlayGroupId = useCallback((groupId: string | null) => {
    setActiveOverlayGroupIdState((previous) => (previous === groupId ? previous : groupId));
  }, []);

  const finalizing = useRef(false);
  const nativeStopRequests = useRef(new Map<string, Promise<void>>());
  const mountedRef = useRef(true);
  const persistenceQueue = useRef<Promise<void>>(Promise.resolve());
  const completionHandlerRef = useRef<((payload: FocusCompletionPayload) => void) | null>(null);
  const onNavigateCompletionRef = useRef(onNavigateCompletion);
  onNavigateCompletionRef.current = onNavigateCompletion;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refreshJoinedGroups = useCallback(() => {
    if (!userId) {
      setJoinedGroups([]);
      setJoinedGroupsLoading(false);
      return;
    }
    setJoinedGroupsLoading(true);
    void getActiveStudyGroups(userId).then((groups) => {
      if (mountedRef.current) {
        setJoinedGroups(groups);
        setJoinedGroupsError('');
        setJoinedGroupsLoading(false);
      }
    }).catch((error: unknown) => {
      if (mountedRef.current) {
        setJoinedGroupsError(error instanceof Error ? error.message : 'Could not load your joined groups.');
        setJoinedGroupsLoading(false);
      }
    });
  }, [userId]);

  useEffect(() => {
    refreshJoinedGroups();
  }, [refreshJoinedGroups]);

  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    const retryPending = () => {
      void retryPendingStudyMemberActivities(userId).then((failures) => {
        if (active && failures.length) {
          console.warn('Previously saved group activity could not be synchronized:', failures);
        }
      }).catch((error: unknown) => {
        if (active) console.error('Saved group activity retries could not be loaded:', error);
      });
    };
    retryPending();
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') retryPending();
    });
    const handleOnline = () => retryPending();
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('online', handleOnline);
    }
    return () => {
      active = false;
      subscription.remove();
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('online', handleOnline);
      }
    };
  }, [userId]);

  const commitSession = useCallback((next: ActiveFocusSession | null) => {
    const previous = sessionRef.current;
    logFocusDiagnostic('focus_session.transition', {
      previousSessionId: previous?.id ?? null,
      previousStatus: previous?.phase ?? null,
      nextSessionId: next?.id ?? null,
      nextStatus: next?.phase ?? null,
      nextEndRequested: next?.endRequested ?? false,
    });
    sessionRef.current = next;
    setSession(next);
    setClockNow(Date.now());
  }, []);

  const persistSession = useCallback((next: ActiveFocusSession | null) => {
    const write = persistenceQueue.current.catch(() => {}).then(async () => {
      if (next) await AsyncStorage.setItem(activeStorageKey, JSON.stringify(next));
      else await AsyncStorage.removeItem(activeStorageKey);
    });
    persistenceQueue.current = write;
    return write;
  }, [activeStorageKey]);

  const stopNativeFocusLock = useCallback((sessionId: string, emergencyExit = false): Promise<void> => {
    if (Platform.OS !== 'android') return Promise.resolve();
    const existing = nativeStopRequests.current.get(sessionId);
    if (existing) return existing;
    const stopTask = (async () => {
      if (!focusLockNative) throw new Error('Android Focus Lock is unavailable.');
      await AsyncStorage.setItem(pendingNativeStopStorageKey, JSON.stringify({ sessionId, emergencyExit }));
      const stopped = await withTimeout(
        focusLockNative.stopBlockingSession(sessionId, emergencyExit),
        NATIVE_FOCUS_LOCK_TIMEOUT_MS,
        'Android Focus Lock stop timed out.',
      );
      if (stopped?.id !== sessionId || stopped.status !== 'stopped') {
        const active = await withTimeout(
          focusLockNative.getActiveSession(),
          NATIVE_FOCUS_LOCK_TIMEOUT_MS,
          'Android Focus Lock status check timed out.',
        );
        if (active?.id === sessionId) {
          throw new Error('Android Focus Lock still reports the session as active.');
        }
      }
      await AsyncStorage.removeItem(pendingNativeStopStorageKey);
    })();
    nativeStopRequests.current.set(sessionId, stopTask);
    void stopTask.then(
      () => {
        if (nativeStopRequests.current.get(sessionId) === stopTask) nativeStopRequests.current.delete(sessionId);
      },
      () => {
        if (nativeStopRequests.current.get(sessionId) === stopTask) nativeStopRequests.current.delete(sessionId);
      },
    );
    return stopTask;
  }, [pendingNativeStopStorageKey]);

  const reconcilePendingNativeStop = useCallback(async () => {
    if (Platform.OS !== 'android' || !focusLockNative) return;
    const raw = await AsyncStorage.getItem(pendingNativeStopStorageKey);
    if (!raw) return;
    const pending: unknown = JSON.parse(raw);
    if (
      typeof pending !== 'object' ||
      pending === null ||
      !('sessionId' in pending) ||
      typeof pending.sessionId !== 'string' ||
      !pending.sessionId
    ) {
      throw new Error('Saved Focus Lock cleanup state has an invalid format.');
    }
    if (sessionRef.current?.id === pending.sessionId) return;
    const active = await withTimeout(
      focusLockNative.getActiveSession(),
      NATIVE_FOCUS_LOCK_TIMEOUT_MS,
      'Android Focus Lock status check timed out.',
    );
    if (active?.id !== pending.sessionId) {
      await AsyncStorage.removeItem(pendingNativeStopStorageKey);
      return;
    }
    await stopNativeFocusLock(pending.sessionId, 'emergencyExit' in pending && pending.emergencyExit === true);
  }, [pendingNativeStopStorageKey, stopNativeFocusLock]);

  const publishRoomUpdate = useCallback((
    next: ActiveFocusSession,
    status: GroupRoomFocusStatus,
    eventType: 'start' | 'pause' | 'resume' | 'break' | 'update' = 'update',
    now = Date.now(),
  ) => {
    const elapsedSeconds = getFocusedSeconds({
      accumulatedMilliseconds: next.focusedMilliseconds,
      startedAtMilliseconds: next.focusSegmentStartedAt,
      plannedSeconds: next.plannedSeconds,
      mode: next.mode,
      phase: next.phase,
    }, now);
    const currentRoomCtx = activeRoomContextRef.current;
    const contexts = [
      ...(currentRoomCtx ? [currentRoomCtx] : []),
      ...getGroupRoomFocusContexts(),
    ];
    const uniqueContexts = Array.from(new Map(
      contexts.map((context) => [context.roomSessionId, context])
    ).values());
    uniqueContexts.forEach((roomFocus) => {
      publishGroupRoomFocus({
        ...roomFocus,
        focusSessionId: next.id,
        subject: next.subject ?? 'General Study',
        status,
        startedAt: next.startedAt,
        elapsedSeconds,
        updatedAt: new Date(now).toISOString(),
      }, eventType);
    });
  }, []);

  const endRoomFocus = useCallback(() => {
    const currentRoomCtx = activeRoomContextRef.current;
    const contexts = [
      ...(currentRoomCtx ? [currentRoomCtx] : []),
      ...getGroupRoomFocusContexts(),
    ];
    const roomSessionIds = Array.from(new Set(contexts.map((context) => context.roomSessionId)));
    roomSessionIds.forEach((roomSessionId) => endGroupRoomFocus(roomSessionId));
    setActiveRoomContext(null);
  }, [setActiveRoomContext]);

  const createRuntime = useCallback((
    setup: FocusSessionSetup,
    now = Date.now(),
    roomFocus?: GroupRoomFocusContext | null,
  ): ActiveFocusSession => {
    const task = setup.selection === 'schedule' ? setup.task : null;
    const trimmedSetupTag = setup.tag.trim();
    const taskSubject = task ? ('subject' in task ? task.subject?.trim() : undefined) : undefined;
    let tagType: FocusTagType | null = null;
    let subject: string | null = null;
    let activity: string | null = null;
    let sessionType: FocusSessionCategory = setup.startInBreak ? 'break' : 'study';

    if (task) {
      if (taskSubject) {
        tagType = 'subject';
        subject = taskSubject;
      } else if (trimmedSetupTag) {
        tagType = setup.tagType ?? 'subject';
        if (tagType === 'activity') {
          activity = trimmedSetupTag;
        } else {
          subject = trimmedSetupTag;
        }
      } else {
        tagType = 'subject';
        subject = task.category;
      }
    } else if (setup.selection === 'manual' && trimmedSetupTag) {
      tagType = setup.tagType === 'activity' ? 'activity' : 'subject';
      if (tagType === 'activity') {
        activity = trimmedSetupTag;
        if (!setup.startInBreak) {
          const lower = trimmedSetupTag.toLowerCase();
          if (lower === 'meditation') sessionType = 'meditation';
          else if (lower === 'break') sessionType = 'break';
        }
      } else {
        subject = trimmedSetupTag;
      }
    }

    const scheduleId = task && 'title' in task ? task.id : null;
    return {
      id: setup.sessionId ?? createFocusSessionId(),
      userId,
      startedAt: new Date(now).toISOString(),
      mode: setup.mode,
      sessionType,
      tagType,
      plannedSeconds: setup.mode === 'stopwatch' ? null : setup.durationMinutes * 60,
      focusedMilliseconds: 0,
      focusSegmentStartedAt: setup.startInBreak ? null : now,
      phase: setup.startInBreak ? 'break' : 'focus',
      resumePhase: null,
      breakElapsedMilliseconds: 0,
      breakStartedAt: setup.startInBreak ? now : null,
      breakDurationSeconds: setup.mode === 'pomodoro'
        ? (setup.pomodoro?.breakMinutes ?? storeState.settings?.shortBreakMinutes ?? 5) * 60
        : (storeState.settings?.shortBreakMinutes ?? 5) * 60,
      ...(setup.pomodoro ? { pomodoro: setup.pomodoro } : {}),
      subject,
      activity,
      topic: getTaskTitle(task),
      taskId: task?.id ?? setup.scheduleOccurrenceId ?? null,
      scheduleId,
      scheduleOccurrenceId: setup.scheduleOccurrenceId ?? null,
      schedulePlannedSeconds: setup.scheduleOccurrenceId && task && 'title' in task
        ? getSchedulePlanDurationSeconds(task)
        : null,
      task,
      groupId: roomFocus?.groupId ?? activeRoomContextRef.current?.groupId ?? null,
      sessionLabel: setup.startInBreak
        ? 'Smart Break'
        : setup.mode === 'pomodoro'
          ? 'Pomodoro'
          : `${setup.durationMinutes}-minute Focus`,
      endRequested: false,
      ...(setup.focusLock ? { focusLock: setup.focusLock } : {}),
    };
  }, [storeState.settings?.shortBreakMinutes, userId]);

  const completeSession = useCallback(async (
    value: ActiveFocusSession,
    status: SessionStatus,
    existingRecord?: CompletionRecord,
    callbacks?: CompleteCallbacks,
  ) => {
    if (finalizing.current) return;
    finalizing.current = true;
    setIsFinalizing(true);
    setSaveError('');
    const now = Date.now();
    const focusedSeconds = existingRecord?.focusedSeconds ?? getFocusedSeconds({
      accumulatedMilliseconds: value.focusedMilliseconds,
      startedAtMilliseconds: value.focusSegmentStartedAt,
      plannedSeconds: value.plannedSeconds,
      mode: value.mode,
      phase: value.phase,
    }, now);
    if (focusedSeconds <= 0) {
      finalizing.current = false;
      setIsFinalizing(false);
      return;
    }

    const endedAt = existingRecord?.endedAt ?? new Date(now).toISOString();
    const dateStr = existingRecord?.date ?? dayKey(new Date(endedAt));
    const sessionType: FocusSessionCategory = existingRecord?.sessionType ?? value.sessionType ?? 'study';
    const tagType: FocusTagType | undefined = existingRecord?.tagType ?? value.tagType ?? (value.activity ? 'activity' : value.subject ? 'subject' : undefined);
    const record: CompletionRecord = existingRecord ?? {
      id: value.id,
      sessionId: value.id,
      ...(value.userId ? { userId: value.userId } : {}),
      startedAt: value.startedAt,
      endedAt,
      completedAt: endedAt,
      date: dateStr,
      focusedSeconds,
      actualSeconds: focusedSeconds,
      plannedSeconds: value.plannedSeconds,
      ...(value.plannedSeconds === null ? {} : { plannedMinutes: value.plannedSeconds / 60 }),
      mode: value.mode,
      sessionType,
      ...(tagType ? { tagType } : {}),
      ...(tagType !== 'activity' && value.subject ? { subject: value.subject } : {}),
      ...(tagType === 'activity' && value.activity ? { activity: value.activity } : {}),
      ...(value.topic ? { topic: value.topic } : {}),
      ...(value.taskId ? { taskId: value.taskId } : {}),
      ...(value.scheduleId ? { scheduleId: value.scheduleId } : {}),
      ...(value.scheduleOccurrenceId ? { scheduleOccurrenceId: value.scheduleOccurrenceId } : {}),
      ...(value.groupId ? { groupId: value.groupId } : {}),
      minutes: focusedSeconds / 60,
      status,
    };
    const pendingRuntime: ActiveFocusSession = {
      ...value,
      focusedMilliseconds: focusedSeconds * 1000,
      focusSegmentStartedAt: null,
      phase: 'paused',
      resumePhase: 'focus',
      breakStartedAt: null,
      endRequested: false,
      pendingRecord: record,
    };
    commitSession(pendingRuntime);

    let groupSyncWarning: string | undefined;
    const occurrenceId = value.scheduleOccurrenceId;
    const studySecondsMap = storeState.plannerTaskStudySeconds ?? {};
    const scheduleCompletionsMap = storeState.plannerScheduleCompletions ?? {};
    const existingOccurrenceSeconds = occurrenceId
      ? studySecondsMap[occurrenceId] ?? 0
      : 0;
    const scheduleAlreadyComplete = Boolean(occurrenceId &&
      (scheduleCompletionsMap[occurrenceId] ||
        existingOccurrenceSeconds >= (value.schedulePlannedSeconds ?? Number.POSITIVE_INFINITY)));
    const completesScheduleOccurrence = Boolean(
      sessionType === 'study' &&
      occurrenceId &&
      !scheduleAlreadyComplete &&
      value.schedulePlannedSeconds !== null &&
      value.schedulePlannedSeconds !== undefined &&
      value.schedulePlannedSeconds > 0 &&
      existingOccurrenceSeconds + focusedSeconds >= value.schedulePlannedSeconds
    );
    try {
      await persistSession(pendingRuntime);
      const stopPromise = value.focusLock?.enabled && Platform.OS === 'android'
        ? stopNativeFocusLock(value.id).catch((error: unknown) => {
            console.error('Focus Lock cleanup after focus completion could not be confirmed:', error);
          })
        : null;
      await appendFocusHistory(
        getUserScopedStorageKey(FOCUS_STUDY_HISTORY_KEY, value.userId),
        record,
      );
      dispatch({ type: 'upsertFocusHistory', record });

      dispatch({
        type: 'recordFocusStudy',
        id: record.sessionId,
        date: dateStr,
        taskId: record.taskId ?? null,
        seconds: record.focusedSeconds,
        taskTitle: record.topic,
        category: record.subject,
        plannedMinutes: record.plannedSeconds === null ? undefined : record.plannedSeconds / 60,
        scheduleOccurrenceId: value.scheduleOccurrenceId ?? undefined,
        schedulePlannedSeconds: value.schedulePlannedSeconds ?? undefined,
        status: record.status,
        sessionType,
      });

      if (value.userId && value.groupId) {
        try {
          const activity = {
            userId: value.userId,
            eventId: record.sessionId,
            activityType: 'focus_session' as const,
            taskId: record.taskId,
            subject: record.subject,
            actualSeconds: record.focusedSeconds,
            status: record.status,
            occurredAt: record.endedAt,
            startedAt: record.startedAt,
            endedAt: record.endedAt,
            plannedSeconds: record.plannedSeconds,
            mode: record.mode,
            scheduleId: record.scheduleId,
            scheduleOccurrenceId: record.scheduleOccurrenceId,
          };
          const groupIds = joinedGroups.length ? joinedGroups.map((group) => group.id) : [value.groupId];
          const syncResult = await syncStudyMemberActivityWithRetry(activity, groupIds);
          const syncFailures = [...syncResult.failures];
          if (completesScheduleOccurrence && value.task && 'title' in value.task && occurrenceId) {
            const completionResult = await syncStudyMemberActivityWithRetry({
              userId: value.userId,
              eventId: `${occurrenceId}-completed`,
              activityType: 'planner_task_completed',
              taskId: occurrenceId,
              subject: value.task.subject || value.task.category,
              actualSeconds: 0,
              occurredAt: record.endedAt,
              scheduleId: value.task.id,
              scheduleOccurrenceId: occurrenceId,
            }, groupIds);
            syncFailures.push(...completionResult.failures);
          }
          if (syncFailures.length) {
            groupSyncWarning = syncFailures.map((failure) => `${failure.groupId}: ${failure.message}`).join(' ');
            console.warn('Focus session group activity could not be synchronized:', syncFailures);
          }
        } catch (error) {
          groupSyncWarning = error instanceof Error ? error.message : 'Group activity could not be synchronized.';
          console.warn('Focus session group activity could not be synchronized:', error);
        }
      }

      if (status === 'completed' && sessionType === 'study' && !callbacks?.onCompleted && !completionHandlerRef.current) {
        const focusLabel = record.topic || record.subject || 'Focus session';
        dispatch({
          type: 'notify',
          notif: {
            id: `focus-complete-${record.sessionId}`,
            title: 'Focus session completed',
            body: `${focusLabel}: ${Math.max(1, Math.round(record.focusedSeconds / 60))}m logged.`,
            at: Date.now(),
            kind: 'focus',
            read: false,
            ...(record.scheduleId || record.taskId
              ? { plannerItemId: record.scheduleId ?? record.taskId, taskId: record.taskId }
              : {}),
          },
        });
      }

      if (stopPromise) await stopPromise;
      await persistSession(null);
      if (!mountedRef.current) return;
      commitSession(null);
      setEndConfirmationVisible(false);
      setEarlyExitConfirmationVisible(false);
      setResumeAfterEarlyExit(false);
      setResumeAfterEndConfirmation(false);
      endRoomFocus();

      const payload: FocusCompletionPayload = {
        session: record,
        message: status === 'completed'
          ? randomMessage(PRAISE_MESSAGES)
          : randomMessage(EARLY_PRAISE_MESSAGES),
        ...(groupSyncWarning ? { groupSyncWarning } : {}),
      };
      if (callbacks?.onCompleted) {
        callbacks.onCompleted(payload);
      } else if (completionHandlerRef.current) {
        completionHandlerRef.current(payload);
      } else {
        onNavigateCompletionRef.current?.(payload);
      }
    } catch (error) {
      console.error('Focus session could not be saved:', error);
      if (mountedRef.current) {
        setSaveError(error instanceof Error ? error.message : 'Focus session could not be saved.');
      }
    } finally {
      finalizing.current = false;
      if (mountedRef.current) setIsFinalizing(false);
    }
  }, [
    commitSession,
    dispatch,
    endRoomFocus,
    joinedGroups,
    persistSession,
    stopNativeFocusLock,
    storeState.plannerScheduleCompletions,
    storeState.plannerTaskStudySeconds,
  ]);

  const discardSession = useCallback(async (value: ActiveFocusSession, onDiscarded?: () => void) => {
    if (finalizing.current) return;
    finalizing.current = true;
    setIsFinalizing(true);
    setSaveError('');
    try {
      const now = Date.now();
      const focusedMilliseconds = getFocusedMilliseconds({
        accumulatedMilliseconds: value.focusedMilliseconds,
        startedAtMilliseconds: value.focusSegmentStartedAt,
        plannedSeconds: value.plannedSeconds,
        mode: value.mode,
        phase: value.phase,
      }, now);
      const frozen: ActiveFocusSession = {
        ...value,
        focusedMilliseconds,
        focusSegmentStartedAt: null,
        phase: 'paused',
        resumePhase: value.phase === 'break' ? 'break' : 'focus',
        breakElapsedMilliseconds: value.phase === 'break' && value.breakStartedAt !== null
          ? value.breakElapsedMilliseconds + Math.max(0, now - value.breakStartedAt)
          : value.breakElapsedMilliseconds,
        breakStartedAt: null,
        endRequested: true,
      };
      commitSession(frozen);
      await persistSession(frozen);
      const stopPromise = value.focusLock?.enabled && Platform.OS === 'android'
        ? stopNativeFocusLock(value.id, true).catch((error: unknown) => {
            console.error('Focus Lock cleanup after focus discard could not be confirmed:', error);
          })
        : null;
      if (stopPromise) await stopPromise;
      await persistSession(null);
      if (!mountedRef.current) return;
      commitSession(null);
      setEndConfirmationVisible(false);
      setEarlyExitConfirmationVisible(false);
      setResumeAfterEarlyExit(false);
      setResumeAfterEndConfirmation(false);
      endRoomFocus();
      onDiscarded?.();
    } catch (error) {
      console.error('Focus session could not be discarded:', error);
      if (mountedRef.current) {
        setSaveError(error instanceof Error ? error.message : 'Focus session could not be discarded.');
      }
    } finally {
      finalizing.current = false;
      if (mountedRef.current) setIsFinalizing(false);
    }
  }, [commitSession, endRoomFocus, persistSession, stopNativeFocusLock]);

  const requestEndSession = useCallback((now = Date.now(), callbacks?: CompleteCallbacks) => {
    const current = sessionRef.current;
    logFocusDiagnostic('focus_session.end_request', {
      sessionId: current?.id ?? null,
      sessionStatus: current?.phase ?? null,
      pendingRecord: Boolean(current?.pendingRecord),
      endRequested: Boolean(current?.endRequested),
      finalizing: finalizing.current,
    });
    if (!current || current.pendingRecord || current.endRequested || finalizing.current) {
      logFocusDiagnostic('focus_session.end_request.ignored', {
        sessionId: current?.id ?? null,
        reason: !current ? 'no-session' : current.pendingRecord ? 'pending-record' : current.endRequested ? 'already-requested' : 'finalizing',
      });
      return;
    }
    const focusedMilliseconds = getFocusedMilliseconds({
      accumulatedMilliseconds: current.focusedMilliseconds,
      startedAtMilliseconds: current.focusSegmentStartedAt,
      plannedSeconds: current.plannedSeconds,
      mode: current.mode,
      phase: current.phase,
    }, now);
    const focusedSeconds = Math.floor(focusedMilliseconds / 1000);
    if (
      current.phase === 'focus' &&
      current.mode !== 'stopwatch' &&
      current.plannedSeconds !== null &&
      focusedSeconds >= current.plannedSeconds
    ) {
      void completeSession({
        ...current,
        focusedMilliseconds: current.plannedSeconds * 1000,
        focusSegmentStartedAt: null,
        phase: 'paused',
        resumePhase: 'focus',
      }, 'completed', undefined, callbacks);
      return;
    }
    if (!shouldPromptToSaveFocusSession(focusedSeconds)) {
      const wasRunning = current.phase === 'focus' || current.phase === 'break';
      const frozen: ActiveFocusSession = {
        ...current,
        focusedMilliseconds,
        focusSegmentStartedAt: null,
        phase: 'paused',
        resumePhase: current.phase === 'break' || current.resumePhase === 'break' ? 'break' : 'focus',
        breakElapsedMilliseconds: current.phase === 'break' && current.breakStartedAt !== null
          ? current.breakElapsedMilliseconds + Math.max(0, now - current.breakStartedAt)
          : current.breakElapsedMilliseconds,
        breakStartedAt: null,
      };
      commitSession(frozen);
      setEndConfirmationVisible(false);
      setEarlyExitConfirmationVisible(true);
      setResumeAfterEarlyExit(wasRunning);
      setSaveError('');
      if (wasRunning) publishRoomUpdate(frozen, 'paused', 'pause', now);
      void persistSession(frozen).catch((error: unknown) => {
        console.error('Focus session state could not be saved:', error);
        setSaveError(error instanceof Error ? error.message : 'Focus session state could not be saved.');
      });
      return;
    }

    const wasRunning = current.phase === 'focus' || current.phase === 'break';
    const breakElapsed = current.phase === 'break' && current.breakStartedAt !== null
      ? current.breakElapsedMilliseconds + Math.max(0, now - current.breakStartedAt)
      : current.breakElapsedMilliseconds;
    const frozen: ActiveFocusSession = {
      ...current,
      focusedMilliseconds,
      focusSegmentStartedAt: null,
      phase: 'paused',
      resumePhase: current.phase === 'break' || current.resumePhase === 'break' ? 'break' : 'focus',
      breakElapsedMilliseconds: breakElapsed,
      breakStartedAt: null,
      endRequested: true,
    };
    commitSession(frozen);
    setEndConfirmationVisible(true);
    setResumeAfterEndConfirmation(wasRunning);
    setSaveError('');
    if (wasRunning) publishRoomUpdate(frozen, 'paused', 'pause', now);
    void persistSession(frozen).catch((error: unknown) => {
      console.error('Focus session state could not be saved:', error);
      setSaveError(error instanceof Error ? error.message : 'Focus session state could not be saved.');
    });
  }, [commitSession, completeSession, persistSession, publishRoomUpdate]);

  const startSession = useCallback((
    setup: FocusSessionSetup,
    roomFocus?: GroupRoomFocusContext | null,
  ): ActiveFocusSession | null => {
    const active = sessionRef.current;
    if (active) {
      if (setup.sessionId === active.id) return active;
      setSaveError('A focus session is already active.');
      return null;
    }
    if (!isValidFocusSessionSetup(setup)) {
      setSaveError('This focus session setup is invalid. Please choose the duration again.');
      return null;
    }
    if (roomFocus) setActiveRoomContext(roomFocus);
    const now = Date.now();
    const next = createRuntime(setup, now, roomFocus);
    commitSession(next);
    setEndConfirmationVisible(false);
    setEarlyExitConfirmationVisible(false);
    setResumeAfterEarlyExit(false);
    setSaveError('');
    void persistSession(next).catch((error: unknown) => {
      console.error('Active focus session could not be persisted:', error);
      setSaveError(error instanceof Error ? error.message : 'Active focus session could not be persisted.');
    });
    publishRoomUpdate(
      next,
      setup.startInBreak ? 'break' : 'focusing',
      setup.startInBreak ? 'break' : 'start',
      now,
    );
    return next;
  }, [commitSession, createRuntime, persistSession, publishRoomUpdate]);

  const startProtectedSession = useCallback(async (
    requestedSetup: FocusSessionSetup,
    roomFocus?: GroupRoomFocusContext | null,
  ) => {
    if (Platform.OS !== 'android') return startSession(requestedSetup, roomFocus);
    if (!isValidFocusSessionSetup(requestedSetup)) return startSession(requestedSetup, roomFocus);
    const active = sessionRef.current;
    if (active) return requestedSetup.sessionId === active.id ? active : null;
    const focusLockExplicitlyRequested = requestedSetup.focusLock?.enabled === true;
    if (!focusLockNative) {
      if (focusLockExplicitlyRequested) {
        throw new Error('Android Focus Lock is unavailable.');
      }
      return startSession(requestedSetup, roomFocus);
    }

    const sessionId = requestedSetup.sessionId ?? createFocusSessionId();
    const setup: FocusSessionSetup = {
      ...requestedSetup,
      sessionId,
      focusLock: { ...(requestedSetup.focusLock ?? { enabled: true }), enabled: true, strategy: 'allow' },
    };
    let startAttempted = false;
    try {
      const [status, snapshot, apps] = await Promise.all([
        withTimeout(
          focusLockNative.getBlockingStatus(),
          NATIVE_FOCUS_LOCK_TIMEOUT_MS,
          'Android Focus Lock status check timed out.',
        ),
        readFocusLockSnapshot(userId),
        withTimeout(
          focusLockNative.getInstalledApps(),
          NATIVE_FOCUS_LOCK_START_TIMEOUT_MS,
          'Android installed apps check timed out.',
        ),
      ]);
      if (!status.accessibilityEnabled || !status.serviceRunning) {
        if (focusLockExplicitlyRequested) {
          throw new Error('Android Focus Lock monitoring is unavailable.');
        }
        return startSession({ ...requestedSetup, sessionId }, roomFocus);
      }
      const selectedAppIds = requestedSetup.focusLock?.strategy === 'allow' && Array.isArray(requestedSetup.focusLock?.selectedAppIds)
        ? requestedSetup.focusLock.selectedAppIds
        : Array.isArray(snapshot?.focusAllowedApps)
          ? snapshot.focusAllowedApps
          : snapshot?.appStrategy === 'allow'
            ? snapshot.selectedAppIds ?? []
            : [];
      const strategy = 'allow';
      setup.focusLock = {
        ...setup.focusLock,
        enabled: true,
        strategy,
        selectedAppIds,
        syncPomodoro: requestedSetup.focusLock?.syncPomodoro ?? snapshot?.syncPomodoro ?? true,
      };
      const packageIds = resolveEffectiveBlockedPackages(
        apps.map((app) => ({ id: app.packageId, pkg: app.packageId })),
        selectedAppIds,
        strategy,
        false,
      );
      const startedAt = Date.now();
      const endsAt = startedAt + (
        setup.mode === 'stopwatch'
          ? 30 * 24 * 60 * 60 * 1000
          : Math.max(1, setup.durationMinutes) * 60_000
      );
      startAttempted = true;
      const native = await withTimeout(
        focusLockNative.startBlockingSession({
          sessionId,
          userId: userId ?? 'local-user',
          startedAt,
          endsAt,
          packageIds,
          allowedPackageIds: selectedAppIds,
          strategy,
        }),
        NATIVE_FOCUS_LOCK_START_TIMEOUT_MS,
        'Android Focus Lock start timed out.',
      );
      if (native.id !== sessionId || native.status !== 'active') {
        throw new Error('Android did not confirm active blocking.');
      }
      const started = startSession(setup, roomFocus);
      if (!started) throw new Error('Focus Timer could not be started.');
      return started;
    } catch (error) {
      if (startAttempted) {
        void stopNativeFocusLock(sessionId, true).catch((cleanupError) => {
          console.error('Focus Lock cleanup after a failed timer start could not be confirmed:', cleanupError);
        });
      }
      if (!focusLockExplicitlyRequested) {
        console.warn('Focus Lock protection unavailable; starting standard focus session:', error);
        return startSession({ ...requestedSetup, sessionId }, roomFocus);
      }
      throw error;
    }
  }, [startSession, stopNativeFocusLock, userId]);

  const togglePause = useCallback(() => {
    const current = sessionRef.current;
    if (!current || current.endRequested || current.pendingRecord) return;
    const now = Date.now();
    let next: ActiveFocusSession;
    let status: GroupRoomFocusStatus;
    let eventType: 'pause' | 'resume';

    if (current.phase === 'paused') {
      if (current.resumePhase === 'break') {
        next = {
          ...current,
          phase: 'break',
          resumePhase: null,
          breakStartedAt: now,
        };
        status = 'break';
      } else {
        next = {
          ...current,
          phase: 'focus',
          resumePhase: null,
          focusSegmentStartedAt: now,
        };
        status = 'focusing';
      }
      eventType = 'resume';
    } else if (current.phase === 'break') {
      next = {
        ...current,
        phase: 'paused',
        resumePhase: 'break',
        breakElapsedMilliseconds: current.breakElapsedMilliseconds +
          Math.max(0, now - (current.breakStartedAt ?? now)),
        breakStartedAt: null,
      };
      status = 'paused';
      eventType = 'pause';
    } else {
      next = {
        ...current,
        focusedMilliseconds: getFocusedMilliseconds({
          accumulatedMilliseconds: current.focusedMilliseconds,
          startedAtMilliseconds: current.focusSegmentStartedAt,
          plannedSeconds: current.plannedSeconds,
          mode: current.mode,
          phase: current.phase,
        }, now),
        phase: 'paused',
        resumePhase: 'focus',
        focusSegmentStartedAt: null,
      };
      status = 'paused';
      eventType = 'pause';
    }

    commitSession(next);
    void persistSession(next).catch((error: unknown) => {
      console.error('Focus session state could not be persisted:', error);
      setSaveError(error instanceof Error ? error.message : 'Focus session state could not be persisted.');
    });
    publishRoomUpdate(next, status, eventType, now);
  }, [commitSession, persistSession, publishRoomUpdate]);

  const stayInSession = useCallback(() => {
    const shouldResume = resumeAfterEarlyExit;
    setEarlyExitConfirmationVisible(false);
    setResumeAfterEarlyExit(false);
    if (shouldResume) togglePause();
  }, [resumeAfterEarlyExit, togglePause]);

  const cancelEndSession = useCallback(() => {
    const current = sessionRef.current;
    if (!current || current.pendingRecord || finalizing.current) {
      setEndConfirmationVisible(false);
      setResumeAfterEndConfirmation(false);
      return;
    }
    const now = Date.now();
    const shouldResume = resumeAfterEndConfirmation;
    const targetPhase: SessionPhase = shouldResume
      ? (current.resumePhase === 'break' ? 'break' : 'focus')
      : 'paused';
    const next: ActiveFocusSession = {
      ...current,
      phase: targetPhase,
      resumePhase: shouldResume ? null : current.resumePhase,
      focusSegmentStartedAt: targetPhase === 'focus' ? now : null,
      breakStartedAt: targetPhase === 'break' ? now : null,
      endRequested: false,
    };
    commitSession(next);
    setEndConfirmationVisible(false);
    setResumeAfterEndConfirmation(false);
    setSaveError('');
    void persistSession(next).catch((error: unknown) => {
      console.error('Focus session state could not be persisted:', error);
      setSaveError(error instanceof Error ? error.message : 'Focus session state could not be persisted.');
    });
    if (shouldResume) {
      publishRoomUpdate(
        next,
        targetPhase === 'break' ? 'break' : 'focusing',
        'resume',
        now,
      );
    }
  }, [commitSession, persistSession, publishRoomUpdate, resumeAfterEndConfirmation]);

  const toggleBreak = useCallback(() => {
    const current = sessionRef.current;
    if (!current || current.endRequested || current.pendingRecord) return;
    const now = Date.now();
    let next: ActiveFocusSession;
    if (current.phase === 'break' || (current.phase === 'paused' && current.resumePhase === 'break')) {
      next = {
        ...current,
        phase: 'focus',
        resumePhase: null,
        breakElapsedMilliseconds: 0,
        breakStartedAt: null,
        focusSegmentStartedAt: now,
      };
      publishRoomUpdate(next, 'focusing', 'resume', now);
    } else {
      const focusMilliseconds = getFocusedMilliseconds({
        accumulatedMilliseconds: current.focusedMilliseconds,
        startedAtMilliseconds: current.focusSegmentStartedAt,
        plannedSeconds: current.plannedSeconds,
        mode: current.mode,
        phase: current.phase,
      }, now);
      next = {
        ...current,
        focusedMilliseconds: focusMilliseconds,
        phase: 'break',
        resumePhase: null,
        focusSegmentStartedAt: null,
        breakElapsedMilliseconds: 0,
        breakStartedAt: now,
        breakDurationSeconds: (current.mode === 'pomodoro'
          ? current.pomodoro?.breakMinutes ?? storeState.settings?.longBreakMinutes ?? 15
          : storeState.settings?.shortBreakMinutes ?? 5) * 60,
      };
      publishRoomUpdate(next, 'break', 'break', now);
    }
    commitSession(next);
    void persistSession(next).catch((error: unknown) => {
      console.error('Focus session state could not be persisted:', error);
      setSaveError(error instanceof Error ? error.message : 'Focus session state could not be persisted.');
    });
  }, [commitSession, persistSession, publishRoomUpdate, storeState.settings?.longBreakMinutes, storeState.settings?.shortBreakMinutes]);

  const toggleProtectedPause = useCallback(async () => {
    const current = sessionRef.current;
    if (!current || finalizing.current) return;
    if (current.focusLock?.enabled && Platform.OS === 'android') {
      if (!focusLockNative) throw new Error('Android Focus Lock is unavailable.');
      const operation = current.phase === 'paused'
        ? focusLockNative.resumeBlockingSession?.(current.id)
        : focusLockNative.pauseBlockingSession?.(current.id);
      if (!operation) throw new Error('Android Focus Lock pause control is unavailable.');
      const next = await withTimeout(
        operation,
        NATIVE_FOCUS_LOCK_TIMEOUT_MS,
        'Android Focus Lock pause change timed out.',
      );
      if (!next || (next.status !== 'active' && next.status !== 'paused')) {
        throw new Error('Android did not confirm the blocking change.');
      }
    }
    if (sessionRef.current?.id === current.id) togglePause();
  }, [togglePause]);

  const toggleProtectedBreak = useCallback(async () => {
    const current = sessionRef.current;
    if (!current || finalizing.current) return;
    if (current.focusLock?.enabled && Platform.OS === 'android') {
      if (!focusLockNative) throw new Error('Android Focus Lock is unavailable.');
      const leavingBreak = current.phase === 'break' ||
        (current.phase === 'paused' && current.resumePhase === 'break');
      const operation = leavingBreak
        ? focusLockNative.resumeBlockingSession?.(current.id)
        : focusLockNative.pauseBlockingSession?.(current.id);
      if (!operation) throw new Error('Android Focus Lock break control is unavailable.');
      const next = await withTimeout(
        operation,
        NATIVE_FOCUS_LOCK_TIMEOUT_MS,
        'Android Focus Lock break change timed out.',
      );
      if (!next || (next.status !== 'active' && next.status !== 'paused')) {
        throw new Error('Android did not confirm the break change.');
      }
    }
    if (sessionRef.current?.id === current.id) toggleBreak();
  }, [toggleBreak]);

  const resetSession = useCallback(() => {
    const current = sessionRef.current;
    if (!current || finalizing.current) return;
    setEndConfirmationVisible(false);
    const next = createRuntime({
      mode: 'timer',
      durationMinutes: storeState.settings?.focusDurationMinutes ?? 25,
      selection: current.task ? 'schedule' : current.subject ? 'manual' : null,
      tag: current.subject ?? '',
      task: current.task,
      sessionId: current.id,
      ...(current.focusLock ? { focusLock: current.focusLock } : {}),
      ...(current.scheduleOccurrenceId ? { scheduleOccurrenceId: current.scheduleOccurrenceId } : {}),
    });
    commitSession(next);
    void persistSession(next).catch((error: unknown) => {
      console.error('Reset focus session could not be persisted:', error);
      setSaveError(error instanceof Error ? error.message : 'Reset focus session could not be persisted.');
    });
    publishRoomUpdate(next, 'focusing', 'start');
  }, [commitSession, createRuntime, persistSession, publishRoomUpdate, storeState.settings?.focusDurationMinutes]);

  const updateSessionSubject = useCallback((subject: string) => {
    const current = sessionRef.current;
    if (!current || current.endRequested || current.pendingRecord) return;
    const next: ActiveFocusSession = {
      ...current,
      subject: subject === 'No subject selected' ? null : subject,
      ...(current.taskId ? {} : { topic: null }),
    };
    commitSession(next);
    void persistSession(next).catch((error: unknown) => {
      console.error('Focus session subject could not be persisted:', error);
      setSaveError(error instanceof Error ? error.message : 'Focus session subject could not be persisted.');
    });
  }, [commitSession, persistSession]);

  const advanceSession = useCallback((now = Date.now()) => {
    const current = sessionRef.current;
    if (!current || finalizing.current || current.endRequested || current.pendingRecord) return;
    if (current.phase === 'break') {
      const elapsed = current.breakElapsedMilliseconds +
        Math.max(0, now - (current.breakStartedAt ?? now));
      if (elapsed >= (current.breakDurationSeconds ?? breakSeconds) * 1000) {
        const next: ActiveFocusSession = {
          ...current,
          phase: storeState.settings?.focusAutoStartNextSession !== false ? 'focus' : 'break',
          resumePhase: null,
          breakElapsedMilliseconds: storeState.settings?.focusAutoStartNextSession !== false
            ? 0
            : (current.breakDurationSeconds ?? breakSeconds) * 1000,
          breakStartedAt: null,
          focusSegmentStartedAt: storeState.settings?.focusAutoStartNextSession !== false ? now : null,
        };
        commitSession(next);
        void persistSession(next).catch((error: unknown) => {
          console.error('Focus session state could not be persisted:', error);
          setSaveError(error instanceof Error ? error.message : 'Focus session state could not be persisted.');
        });
        publishRoomUpdate(
          next,
          storeState.settings?.focusAutoStartNextSession !== false ? 'focusing' : 'paused',
          storeState.settings?.focusAutoStartNextSession !== false ? 'resume' : 'pause',
          now,
        );
      }
      return;
    }
    if (current.phase !== 'focus' || current.mode === 'stopwatch' || current.plannedSeconds === null) return;
    const focusedSeconds = getFocusedSeconds({
      accumulatedMilliseconds: current.focusedMilliseconds,
      startedAtMilliseconds: current.focusSegmentStartedAt,
      plannedSeconds: current.plannedSeconds,
      mode: current.mode,
      phase: current.phase,
    }, now);
    if (focusedSeconds >= current.plannedSeconds) {
      void completeSession({
        ...current,
        focusedMilliseconds: current.plannedSeconds * 1000,
        focusSegmentStartedAt: null,
        phase: 'paused',
        resumePhase: 'focus',
      }, 'completed');
    }
  }, [breakSeconds, commitSession, completeSession, persistSession, publishRoomUpdate, storeState.settings?.focusAutoStartNextSession]);

  const completeSessionRef = useRef(completeSession);
  const shortBreakMinutesRef = useRef(storeState.settings?.shortBreakMinutes);

  useEffect(() => {
    completeSessionRef.current = completeSession;
    shortBreakMinutesRef.current = storeState.settings?.shortBreakMinutes;
  }, [completeSession, storeState.settings?.shortBreakMinutes]);

  // Hydrate persisted active session at app startup / account switch
  useEffect(() => {
    if (storeState.storageReady === false) return;
    let active = true;
    commitSession(null);
    AsyncStorage.getItem(activeStorageKey).then((raw) => {
      if (!active) return;
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (!isActiveFocusSession(parsed)) {
        throw new Error('Saved focus session has an invalid format.');
      }
      const restored: ActiveFocusSession = {
        ...parsed,
        sessionType: parsed.sessionType ?? 'study',
        scheduleId: parsed.scheduleId ?? null,
        scheduleOccurrenceId: parsed.scheduleOccurrenceId ?? null,
        schedulePlannedSeconds: parsed.schedulePlannedSeconds ?? null,
        breakDurationSeconds: parsed.breakDurationSeconds ?? (shortBreakMinutesRef.current ?? 5) * 60,
      };
      commitSession(restored);
      setEndConfirmationVisible(restored.endRequested);
      if (restored.pendingRecord) {
        void completeSessionRef.current(restored, restored.pendingRecord.status, restored.pendingRecord);
      }
    }).catch((error: unknown) => {
      if (!active) return;
      console.error('Active focus session could not be restored:', error);
      setSaveError(error instanceof Error ? error.message : 'Active focus session could not be restored.');
    }).finally(() => {
      if (!active) return;
      setHydratedStorageKey(activeStorageKey);
    });
    return () => {
      active = false;
    };
  }, [activeStorageKey, commitSession, storeState.storageReady]);

  useEffect(() => {
    if (!sessionStorageReady || Platform.OS !== 'android') return undefined;
    let active = true;
    const reconcile = () => {
      void reconcilePendingNativeStop().catch((error: unknown) => {
        if (active) console.error('Pending Focus Lock cleanup could not be reconciled:', error);
      });
    };
    reconcile();
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') reconcile();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [reconcilePendingNativeStop, session?.id, sessionStorageReady]);

  useEffect(() => {
    const native = focusLockNative;
    if (
      !sessionStorageReady ||
      Platform.OS !== 'android' ||
      !session?.focusLock?.enabled ||
      session.pendingRecord ||
      session.endRequested ||
      !native
    ) return undefined;
    let active = true;
    let syncing = false;
    const syncNativePhase = async () => {
      if (syncing || finalizing.current) return;
      syncing = true;
      try {
        const nativeSession = await withTimeout(
          native.getActiveSession(),
          NATIVE_FOCUS_LOCK_TIMEOUT_MS,
          'Android Focus Lock status check timed out.',
        );
        if (!active || nativeSession?.id !== session.id) return;
        const shouldPause = session.phase === 'paused' ||
          (session.phase === 'break' && session.mode === 'pomodoro' && session.focusLock?.syncPomodoro !== false);
        if (shouldPause && nativeSession.status === 'active') {
          if (!native.pauseBlockingSession) throw new Error('Android cannot pause Focus Lock with the current bridge.');
          await withTimeout(
            native.pauseBlockingSession(session.id),
            NATIVE_FOCUS_LOCK_TIMEOUT_MS,
            'Android Focus Lock pause timed out.',
          );
        } else if (!shouldPause && nativeSession.status === 'paused') {
          if (!native.resumeBlockingSession) throw new Error('Android cannot resume Focus Lock with the current bridge.');
          await withTimeout(
            native.resumeBlockingSession(session.id),
            NATIVE_FOCUS_LOCK_TIMEOUT_MS,
            'Android Focus Lock resume timed out.',
          );
        }
      } catch (error) {
        if (active) console.error('Focus Lock phase could not be synchronized with the active focus session:', error);
      } finally {
        syncing = false;
      }
    };
    void syncNativePhase();
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void syncNativePhase();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [
    session?.endRequested,
    session?.focusLock?.enabled,
    session?.focusLock?.syncPomodoro,
    session?.id,
    session?.mode,
    session?.pendingRecord,
    session?.phase,
    sessionStorageReady,
  ]);

  // Global 1-second timer ticker (persists across navigation!)
  useEffect(() => {
    if (
      !session ||
      session.pendingRecord ||
      session.endRequested ||
      session.phase === 'paused'
    ) return;
    const timer = setInterval(() => {
      const now = Date.now();
      setClockNow(now);
      advanceSession(now);
    }, 1000);
    return () => clearInterval(timer);
  }, [advanceSession, session]);

  // Catch up timer on AppState foreground & persist on background
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        const now = Date.now();
        setClockNow(now);
        advanceSession(now);
      } else if (sessionRef.current) {
        void persistSession(sessionRef.current).catch((error: unknown) => {
          console.error('Active focus session could not be persisted in the background:', error);
          setSaveError(error instanceof Error ? error.message : 'Active focus session could not be persisted.');
        });
      }
    });
    return () => subscription.remove();
  }, [advanceSession, persistSession]);

  // Subscribe to Silent Focus Hall remote controls
  useEffect(() => {
    return subscribeGroupRoomFocusControls((event) => {
      const currentRoomSessionIds = new Set([
        ...(activeRoomContext ? [activeRoomContext.roomSessionId] : []),
        ...getGroupRoomFocusContexts().map((context) => context.roomSessionId),
      ]);
      if (!currentRoomSessionIds.has(event.roomSessionId)) return;
      if (event.type === 'togglePause') togglePause();
      if (event.type === 'end') requestEndSession();
    });
  }, [activeRoomContext, requestEndSession, togglePause]);

  // 15s Group room heartbeat
  useEffect(() => {
    if (!session) return;
    const heartbeat = setInterval(() => {
      const current = sessionRef.current;
      if (!current || current.pendingRecord || current.endRequested) return;
      const status: GroupRoomFocusStatus = current.phase === 'break' ||
        (current.phase === 'paused' && current.resumePhase === 'break')
        ? 'break'
        : current.phase === 'paused'
          ? 'paused'
          : 'focusing';
      publishRoomUpdate(current, status);
    }, 15_000);
    return () => clearInterval(heartbeat);
  }, [publishRoomUpdate, session]);

  const currentSession = session;
  const focusedMilliseconds = currentSession
    ? getFocusedMilliseconds({
      accumulatedMilliseconds: currentSession.focusedMilliseconds,
      startedAtMilliseconds: currentSession.focusSegmentStartedAt,
      plannedSeconds: currentSession.plannedSeconds,
      mode: currentSession.mode,
      phase: currentSession.phase === 'paused' && currentSession.resumePhase === 'break'
        ? 'break'
        : currentSession.phase,
    }, clockNow)
    : 0;
  const isOnBreak = Boolean(
    currentSession?.phase === 'break' ||
    (currentSession?.phase === 'paused' && currentSession?.resumePhase === 'break')
  );
  const breakElapsed = currentSession
    ? currentSession.breakElapsedMilliseconds +
      (currentSession.phase === 'break' && currentSession.breakStartedAt !== null
        ? Math.max(0, clockNow - currentSession.breakStartedAt)
        : 0)
    : 0;
  const secondsRemaining = !currentSession
    ? 0
    : isOnBreak
      ? Math.max(0, (currentSession.breakDurationSeconds ?? breakSeconds) - Math.floor(breakElapsed / 1000))
      : currentSession.mode === 'stopwatch'
        ? Math.floor(focusedMilliseconds / 1000)
        : Math.max(0, (currentSession.plannedSeconds ?? 0) - Math.floor(focusedMilliseconds / 1000));
  const actualFocusedSeconds = currentSession
    ? getFocusedSeconds({
      accumulatedMilliseconds: currentSession.focusedMilliseconds,
      startedAtMilliseconds: currentSession.focusSegmentStartedAt,
      plannedSeconds: currentSession.plannedSeconds,
      mode: currentSession.mode,
      phase: currentSession.phase === 'paused' && currentSession.resumePhase === 'break'
        ? 'break'
        : currentSession.phase,
    }, clockNow)
    : 0;
  const isRunning = Boolean(currentSession && (currentSession.phase === 'focus' || currentSession.phase === 'break'));

  const focusPresenceStatus: GroupRoomFocusStatus | null = currentSession
    ? isOnBreak
      ? 'break'
      : currentSession.phase === 'paused'
        ? 'paused'
        : 'focusing'
    : null;

  const reportPresenceError = useCallback((message: string) => {
    if (!message) {
      setGroupPresenceError('');
      return;
    }
    if (/\b(?:socket|websocket)\s+closed\s*:\s*1000\b/i.test(message) || (/\b1000\b/.test(message) && /closed|normal/i.test(message))) return;
    const classified = classifySyncError(message);
    logStructuredSyncEvent(
      classified.requiresUserAction ? 'error' : 'warn',
      'group_presence_error',
      { category: classified.category, message: classified.message },
      `group_presence:${classified.category}`,
    );
    if (classified.requiresUserAction) {
      setGroupPresenceError(classified.message);
    }
  }, []);

  const activeSilentRoomGroupId = activeRoomContext?.roomId === 'silent-focus'
    ? activeRoomContext.groupId
    : null;
  const groupFocusPresence = useGroupFocusPresence({
    groupIds: joinedGroups
      .map((group) => group.id)
      .filter((groupId) => groupId !== activeSilentRoomGroupId && groupId !== activeOverlayGroupId),
    userId,
    activity: currentSession && focusPresenceStatus
      ? {
          sessionId: currentSession.id,
          subject: currentSession.subject ?? 'General Study',
          startedAt: currentSession.startedAt,
          status: focusPresenceStatus,
          elapsedSeconds: actualFocusedSeconds,
        }
      : null,
    onError: reportPresenceError,
  });

  const groupPartnerCounts = groupFocusPresence?.partnerCountsByGroup ?? EMPTY_PARTNER_COUNTS;

  const diagnosticState: RealtimeDiagnosticState = groupFocusPresence?.diagnosticState ?? {
    sessionId: null,
    verifiedUserId: null,
    sessionExists: false,
    authTokenPresent: false,
    activeGroupMembershipMatch: false,
    topic: null,
    subscriptionStatus: 'idle',
    authorizationError: null,
    subscriptionStartedBeforeAuth: false,
  };

  const registerCompletionHandler = useCallback((handler: ((payload: FocusCompletionPayload) => void) | null) => {
    completionHandlerRef.current = handler;
  }, []);

  const value = useMemo<FocusSessionContextValue>(() => ({
    session,
    sessionRef,
    clockNow,
    sessionStorageReady,
    isFinalizing,
    saveError,
    setSaveError,
    endConfirmationVisible,
    setEndConfirmationVisible,
    earlyExitConfirmationVisible,
    setEarlyExitConfirmationVisible,
    resumeAfterEarlyExit,
    joinedGroups,
    joinedGroupsLoading,
    joinedGroupsError,
    groupPresenceError,
    groupPartnerCounts,
    setActiveOverlayGroupId,
    diagnosticState,
    activeRoomContext,
    setActiveRoomContext,
    activeHallContext,
    setActiveHallContext,
    registerHallOpener,
    openActiveHall,
    currentRouteName,
    setCurrentRouteName,
    startSession,
    startProtectedSession,
    togglePause,
    toggleBreak,
    toggleProtectedPause,
    toggleProtectedBreak,
    resetSession,
    updateSessionSubject,
    requestEndSession,
    completeSession,
    discardSession,
    stayInSession,
    cancelEndSession,
    registerCompletionHandler,
    refreshJoinedGroups,
    actualFocusedSeconds,
    secondsRemaining,
    isOnBreak,
    isRunning,
  }), [
    session,
    clockNow,
    sessionStorageReady,
    isFinalizing,
    saveError,
    endConfirmationVisible,
    earlyExitConfirmationVisible,
    resumeAfterEarlyExit,
    joinedGroups,
    joinedGroupsLoading,
    joinedGroupsError,
    groupPresenceError,
    groupPartnerCounts,
    setActiveOverlayGroupId,
    diagnosticState,
    activeRoomContext,
    activeHallContext,
    registerHallOpener,
    openActiveHall,
    currentRouteName,
    startSession,
    startProtectedSession,
    togglePause,
    toggleBreak,
    toggleProtectedPause,
    toggleProtectedBreak,
    resetSession,
    updateSessionSubject,
    requestEndSession,
    completeSession,
    discardSession,
    stayInSession,
    cancelEndSession,
    registerCompletionHandler,
    refreshJoinedGroups,
    actualFocusedSeconds,
    secondsRemaining,
    isOnBreak,
    isRunning,
  ]);

  return <FocusSessionCtx.Provider value={value}>{children}</FocusSessionCtx.Provider>;
}
