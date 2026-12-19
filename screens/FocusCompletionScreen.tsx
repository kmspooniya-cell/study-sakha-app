import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation, useRoute } from '@react-navigation/native';
import { CircleAlert, Info } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import type { FocusHistoryRecord } from '../lib/focusHistory';
import type { AppNavigation, AppRoute } from '../lib/navigation';
import {
  SSDSButton,
  SSDSIcon,
  SSDSSurface,
  SSDSText,
  useSSDSTheme,
} from '../lib/ssds';
import { dayKey, getUserScopedStorageKey, useStore } from '../lib/store';
import { FocusCompletionScreen as NewFocusCompletionScreen } from '../src/features/focus/completion/FocusCompletionScreen';
import { StudyProofShareModal, type MoodType } from '../src/features/focus/completion/StudyProofShareModal';
import type { CompletionLanguage } from '../src/features/focus/completion/types';

type CompletionSession = AppRoute<'FocusCompletion'>['params']['session'];

function formatDuration(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remaining = total % 60;
  return hours > 0
    ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`
    : `${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`;
}

function formatMinutes(minutes: number) {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const remainder = total % 60;
  return hours > 0 ? `${hours}h${remainder > 0 ? ` ${remainder}m` : ''}` : `${total}m`;
}

function isValidCompletionSession(value: unknown): value is CompletionSession {
  if (!value || typeof value !== 'object') return false;
  const session = value as Record<string, unknown>;
  const validTimestamp = (timestamp: unknown) => typeof timestamp === 'string' && Number.isFinite(Date.parse(timestamp));
  const validNumber = (number: unknown) => typeof number === 'number' && Number.isFinite(number) && number >= 0;
  return typeof session.id === 'string' && session.id.length > 0 &&
    typeof session.sessionId === 'string' && session.sessionId.length > 0 &&
    validTimestamp(session.startedAt) && validTimestamp(session.endedAt) &&
    (session.completedAt === undefined || validTimestamp(session.completedAt)) &&
    validNumber(session.focusedSeconds) &&
    (session.actualSeconds === undefined || validNumber(session.actualSeconds)) &&
    (session.plannedSeconds === null || validNumber(session.plannedSeconds)) &&
    (session.plannedMinutes === undefined || validNumber(session.plannedMinutes)) &&
    (session.mode === 'timer' || session.mode === 'stopwatch' || session.mode === 'pomodoro') &&
    (session.status === 'completed' || session.status === 'saved_early') &&
    (session.tagType === undefined || session.tagType === 'subject' || session.tagType === 'activity') &&
    (session.subject === undefined || typeof session.subject === 'string') &&
    (session.activity === undefined || typeof session.activity === 'string') &&
    (session.topic === undefined || typeof session.topic === 'string') &&
    (session.taskId === undefined || typeof session.taskId === 'string') &&
    (session.scheduleId === undefined || typeof session.scheduleId === 'string') &&
    (session.scheduleOccurrenceId === undefined || typeof session.scheduleOccurrenceId === 'string') &&
    (session.groupId === undefined || typeof session.groupId === 'string');
}

function InvalidCompletionSession({ onBack }: { onBack: () => void }) {
  const { tokens } = useSSDSTheme();
  return (
    <SSDSSurface
      variant="flat"
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: tokens.colors.background }}
    >
      <View style={[styles.invalidStateIcon, { backgroundColor: tokens.colors.dangerBackground }]}>
        <SSDSIcon icon={CircleAlert} size={28} color={tokens.colors.danger} />
      </View>
      <SSDSText variant="ScreenTitle" align="center" style={{ marginTop: 16 }}>
        This focus session could not be opened.
      </SSDSText>
      <SSDSText variant="BodySecondary" align="center" style={{ marginTop: 8 }}>
        The saved session data is incomplete or invalid.
      </SSDSText>
      <SSDSButton variant="primary" onPress={onBack} style={{ minHeight: 48, marginTop: 20 }}>
        Return to Dashboard
      </SSDSButton>
    </SSDSSurface>
  );
}

export default function FocusCompletionScreen() {
  const navigation = useNavigation<AppNavigation>();
  const route = useRoute<AppRoute<'FocusCompletion'>>();
  const session = route.params?.session;
  if (!isValidCompletionSession(session) || typeof route.params?.message !== 'string') {
    return <InvalidCompletionSession onBack={() => navigation.popTo('DashboardRoot')} />;
  }
  return <FocusCompletionContent />;
}

function FocusCompletionContent() {
  const navigation = useNavigation<AppNavigation>();
  const { params } = useRoute<AppRoute<'FocusCompletion'>>();
  const { state, streak, dispatch } = useStore();
  const { tokens } = useSSDSTheme();
  const { session } = params;
  const userId = state.user?.id;
  const darkMode = tokens.isDark;

  const [markedCompleted, setMarkedCompleted] = useState(false);
  const [shareModalVisible, setShareModalVisible] = useState(false);
  const [hasOpenedShareModal, setHasOpenedShareModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [toastOpacityAnim] = useState(() => new Animated.Value(0));
  const [toastTranslateYAnim] = useState(() => new Animated.Value(8));

  const focusedSeconds = Math.max(0, session.focusedSeconds);
  const plannedSeconds = session.plannedSeconds;
  const hasReachedPlannedDuration = plannedSeconds === null || focusedSeconds >= plannedSeconds;
  const isCompleted = markedCompleted || (session.status === 'completed' && hasReachedPlannedDuration);
  const sessionType: 'early' | 'complete' = isCompleted ? 'complete' : 'early';

  const plannedMinutes = useMemo(() => {
    if (session.plannedMinutes !== undefined && session.plannedMinutes > 0) {
      return Math.max(1, Math.round(session.plannedMinutes));
    }
    if (plannedSeconds !== null && plannedSeconds > 0) {
      return Math.max(1, Math.round(plannedSeconds / 60));
    }
    if (session.status === 'completed') {
      return Math.max(1, Math.round(focusedSeconds / 60));
    }
    return Math.max(25, Math.ceil(focusedSeconds / 60));
  }, [focusedSeconds, plannedSeconds, session.plannedMinutes, session.status]);

  const initialCompletion = useMemo(() => {
    if (isCompleted) return 100;
    if (plannedSeconds !== null && plannedSeconds > 0) {
      return Math.max(1, Math.min(100, Math.round((focusedSeconds / plannedSeconds) * 100)));
    }
    return Math.max(1, Math.min(99, Math.round((focusedSeconds / (plannedMinutes * 60)) * 100)));
  }, [focusedSeconds, isCompleted, plannedMinutes, plannedSeconds]);

  const isActivitySession = session.tagType === 'activity';
  const selectedSubject = isActivitySession
    ? (session.activity || session.subject || 'Activity')
    : (session.subject || session.topic || 'General Study');
  const mood: MoodType = session.focusQuality ?? 'steady';

  const sessionStartedAt = useMemo(() => new Date(session.startedAt), [session.startedAt]);
  const sessionEndedAt = useMemo(() => new Date(session.endedAt), [session.endedAt]);
  const sessionDateKey = dayKey(sessionEndedAt);
  const dailyMinutes = state.studyLog[sessionDateKey] ?? 0;
  const dailyPlain = formatMinutes(dailyMinutes);
  const currentStreakDays = dailyMinutes > 0 ? Math.max(0, streak - 1) : streak;

  const weeklyStreakHistory = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) => {
        const date = new Date(sessionEndedAt);
        date.setDate(date.getDate() - (6 - index));
        return (state.studyLog[dayKey(date)] ?? 0) > 0;
      }) as [boolean, boolean, boolean, boolean, boolean, boolean, boolean],
    [sessionEndedAt, state.studyLog],
  );

  const weekStreak = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) => {
        const date = new Date(sessionEndedAt);
        date.setDate(date.getDate() - (6 - index));
        const key = dayKey(date);
        return {
          day: date.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 1).toUpperCase(),
          done: (state.studyLog[key] ?? 0) > 0,
        };
      }),
    [sessionEndedAt, state.studyLog],
  );

  const initialLanguage: CompletionLanguage =
    state.settings?.language === 'en' ? 'english' : 'hinglish';

  const sessionDisplayId = session.id.slice(-8).toUpperCase();
  const sessionDateLabel = sessionEndedAt.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const sessionTimeLabel = `${sessionStartedAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}–${sessionEndedAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
  const sharePercent = isCompleted
    ? 100
    : plannedSeconds && plannedSeconds > 0
      ? Math.max(0, Math.min(100, Math.round((focusedSeconds / plannedSeconds) * 100)))
      : 0;

  const showToast = useCallback(
    (msg: string) => {
      setToastMessage(msg);
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      Animated.parallel([
        Animated.timing(toastOpacityAnim, {
          toValue: 1,
          duration: 240,
          useNativeDriver: true,
        }),
        Animated.timing(toastTranslateYAnim, {
          toValue: 0,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();

      toastTimerRef.current = setTimeout(() => {
        Animated.parallel([
          Animated.timing(toastOpacityAnim, {
            toValue: 0,
            duration: 260,
            useNativeDriver: true,
          }),
          Animated.timing(toastTranslateYAnim, {
            toValue: 8,
            duration: 260,
            useNativeDriver: true,
          }),
        ]).start(() => setToastMessage(null));
      }, 2400);
    },
    [toastOpacityAnim, toastTranslateYAnim],
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastOpacityAnim.stopAnimation();
      toastTranslateYAnim.stopAnimation();
    };
  }, [toastOpacityAnim, toastTranslateYAnim]);

  useEffect(() => {
    if (params.groupSyncWarning) {
      showToast(`Saved on this device. Group stats could not sync: ${params.groupSyncWarning}`);
    }
  }, [params.groupSyncWarning, showToast]);

  const linkedScheduleId = session.scheduleId ?? session.taskId;
  const matchedSchedule = linkedScheduleId && Array.isArray(state.plannerScheduleItems)
    ? state.plannerScheduleItems.find((item) => item.id === linkedScheduleId) ?? null
    : null;
  const matchedPlannerTask = !matchedSchedule && session.taskId && Array.isArray(state.plannerTasks)
    ? state.plannerTasks.find((item) => item.id === session.taskId) ?? null
    : null;
  const matchedTask = matchedSchedule ?? matchedPlannerTask;

  const remainingSeconds = plannedSeconds === null
    ? null
    : Math.max(0, plannedSeconds - focusedSeconds);

  const handleStartAnotherSession = useCallback(() => {
    navigation.navigate('FocusCenter', {
      focusSession: {
        mode: session.mode,
        durationMinutes: Math.max(1, plannedMinutes),
        selection: matchedTask ? 'schedule' : 'manual',
        tag: selectedSubject,
        ...(session.tagType ? { tagType: session.tagType } : {}),
        task: matchedTask,
        ...(matchedSchedule && session.scheduleOccurrenceId
          ? { scheduleOccurrenceId: session.scheduleOccurrenceId }
          : {}),
      },
    });
  }, [
    matchedSchedule,
    matchedTask,
    navigation,
    plannedMinutes,
    selectedSubject,
    session.mode,
    session.scheduleOccurrenceId,
    session.tagType,
  ]);

  const handleResumeSession = useCallback(() => {
    const durationMinutes = remainingSeconds === null
      ? 25
      : Math.max(1, Math.ceil(remainingSeconds / 60));
    navigation.navigate('FocusCenter', {
      focusSession: {
        mode: session.mode,
        durationMinutes,
        selection: matchedTask ? 'schedule' : 'manual',
        tag: selectedSubject,
        ...(session.tagType ? { tagType: session.tagType } : {}),
        task: matchedTask,
        ...(matchedSchedule && session.scheduleOccurrenceId
          ? { scheduleOccurrenceId: session.scheduleOccurrenceId }
          : {}),
      },
    });
  }, [
    matchedSchedule,
    matchedTask,
    navigation,
    remainingSeconds,
    selectedSubject,
    session.mode,
    session.scheduleOccurrenceId,
    session.tagType,
  ]);

  const handleMarkCompleted = useCallback(
    (finalFocusedSeconds: number) => {
      setMarkedCompleted(true);
      const completedAt = session.completedAt ?? session.endedAt ?? new Date().toISOString();
      const creditedSeconds = focusedSeconds > 0
        ? focusedSeconds
        : Math.max(0, Math.round(finalFocusedSeconds));
      const existingRecord = Array.isArray(state.focusHistory)
        ? state.focusHistory.find((item) => item.id === session.id)
        : undefined;
      const updatedRecord: FocusHistoryRecord = {
        ...(existingRecord ?? {}),
        id: session.id,
        sessionId: session.sessionId,
        startedAt: session.startedAt,
        endedAt: session.endedAt,
        completedAt,
        date: sessionDateKey,
        focusedSeconds: creditedSeconds,
        actualSeconds: session.actualSeconds ?? creditedSeconds,
        plannedSeconds: session.plannedSeconds,
        ...(session.plannedMinutes !== undefined ? { plannedMinutes: session.plannedMinutes } : {}),
        mode: session.mode,
        ...(session.tagType ? { tagType: session.tagType } : {}),
        ...(session.subject ? { subject: session.subject } : {}),
        ...(session.activity ? { activity: session.activity } : {}),
        ...(session.topic ? { topic: session.topic } : {}),
        ...(session.focusQuality ? { focusQuality: session.focusQuality } : {}),
        ...(session.taskId ? { taskId: session.taskId } : {}),
        ...(session.scheduleId ? { scheduleId: session.scheduleId } : {}),
        ...(session.scheduleOccurrenceId ? { scheduleOccurrenceId: session.scheduleOccurrenceId } : {}),
        ...(session.groupId ? { groupId: session.groupId } : {}),
        minutes: creditedSeconds / 60,
        status: 'completed',
      };
      dispatch({ type: 'upsertFocusHistory', record: updatedRecord });

      if (!state.recordedFocusSessionIds.includes(session.id) && creditedSeconds > 0) {
        dispatch({
          type: 'recordFocusStudy',
          id: session.sessionId,
          date: sessionDateKey,
          taskId: session.taskId ?? null,
          seconds: creditedSeconds,
          taskTitle: session.topic,
          category: session.subject,
          plannedMinutes: session.plannedSeconds === null ? undefined : session.plannedSeconds / 60,
          scheduleOccurrenceId: session.scheduleOccurrenceId,
          status: 'completed',
          sessionType: 'study',
        });
      }

      const historyKey = getUserScopedStorageKey('study-sakha-focus-history-v1', userId);
      void AsyncStorage.getItem(historyKey)
        .then((raw) => {
          if (!raw) return;
          const parsed: unknown = JSON.parse(raw);
          if (!Array.isArray(parsed)) return;
          const exists = parsed.some(
            (item) => item && typeof item === 'object' && (item as { id?: unknown }).id === session.id,
          );
          const nextHistory = exists
            ? parsed.map((item) =>
                item && typeof item === 'object' && (item as { id?: unknown }).id === session.id
                  ? { ...item, status: 'completed', completedAt }
                  : item,
              )
            : [updatedRecord, ...parsed];
          return AsyncStorage.setItem(historyKey, JSON.stringify(nextHistory));
        })
        .catch((error: unknown) => {
          console.error('Focus session completion status could not be updated in AsyncStorage:', error);
        });
    },
    [
      dispatch,
      focusedSeconds,
      session,
      sessionDateKey,
      state.focusHistory,
      state.recordedFocusSessionIds,
      userId,
    ],
  );

  const handlePressStatistics = useCallback(() => {
    navigation.navigate('Statistics');
  }, [navigation]);

  const handlePressShare = useCallback(() => {
    setHasOpenedShareModal(true);
    setShareModalVisible(true);
  }, []);

  const handleCloseShare = useCallback(() => {
    setShareModalVisible(false);
  }, []);

  const handlePressHome = useCallback(() => {
    navigation.popTo('DashboardRoot');
  }, [navigation]);

  const handlePostToGroup = useCallback(() => {
    showToast('Opening Study Groups...');
    navigation.navigate('Groups');
  }, [navigation, showToast]);

  return (
    <View style={styles.container}>
      <NewFocusCompletionScreen
        initialCompletion={initialCompletion}
        plannedMinutes={plannedMinutes}
        focusedSeconds={focusedSeconds}
        currentStreakDays={currentStreakDays}
        weeklyStreakHistory={weeklyStreakHistory}
        initialLanguage={initialLanguage}
        isDark={darkMode}
        showTestControls={false}
        onStartAnotherSession={handleStartAnotherSession}
        onResumeSession={handleResumeSession}
        onMarkCompleted={handleMarkCompleted}
        onPressStatistics={handlePressStatistics}
        onPressShare={handlePressShare}
        onPressHome={handlePressHome}
      />

      {hasOpenedShareModal ? (
        <StudyProofShareModal
          visible={shareModalVisible}
          onClose={handleCloseShare}
          onShowToast={showToast}
          onPostToGroup={handlePostToGroup}
          darkMode={darkMode}
          sessionType={sessionType}
          percent={sharePercent}
          focusedTimeText={formatDuration(focusedSeconds)}
          dailyPlain={dailyPlain}
          streak={streak}
          weekStreak={weekStreak}
          selectedSubject={selectedSubject}
          mood={mood}
          sessionMode={session.mode}
          sessionDisplayId={sessionDisplayId}
          sessionDateLabel={sessionDateLabel}
          sessionTimeLabel={sessionTimeLabel}
          sessionEndedAt={sessionEndedAt}
        />
      ) : null}

      {toastMessage ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.toastPill,
            {
              opacity: toastOpacityAnim,
              transform: [{ translateY: toastTranslateYAnim }],
            },
          ]}
        >
          <SSDSSurface variant="elevated" style={styles.toastContent}>
            <SSDSIcon icon={Info} size={16} color={tokens.colors.info} />
            <SSDSText variant="BodySecondary">
              {toastMessage}
            </SSDSText>
          </SSDSSurface>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  invalidStateIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastPill: {
    position: 'absolute',
    top: 64,
    alignSelf: 'center',
    zIndex: 50,
  },
  toastContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
});
