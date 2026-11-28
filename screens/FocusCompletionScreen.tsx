import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import Svg, {
  Circle,
  Defs,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import type { AppNavigation, AppRoute } from '../lib/navigation';
import { Shell } from '../components/Shell';
import { updateFocusHistoryRecord } from '../lib/focusHistory';
import { PREDEFINED_FOCUS_ACTIVITIES } from '../lib/focusSetup';
import { getPreferredSubjectOptions, normalizeSubjectList } from '../lib/subjectRegistry';
import { dayKey, getUserScopedStorageKey, useStore } from '../lib/store';
import {
  SSDSBadge,
  SSDSButton,
  SSDSCard,
  SSDSIcon,
  SSDSIconButton,
  SSDSSurface,
  SSDSText,
  SSDSTextInput,
  useSSDSTheme,
} from '../lib/ssds';
import {
  Award,
  BadgeCheck,
  BookOpen,
  CalendarDays,
  CircleAlert,
  Check,
  CheckCircle2,
  ChevronRight,
  Cloud,
  Coffee,
  Download,
  Flame,
  Info,
  Moon,
  Move,
  Play,
  Plus,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  Timer,
  TrendingUp,
  Users,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';

// ============================================================================
// TYPES & INTERFACES
// ============================================================================

type SessionType = 'early' | 'complete';
type MoodType = 'distracted' | 'steady' | 'flow';
type ShareThemeId = 'obsidian' | 'aura' | 'receipt' | 'minimal';

interface SessionConfig {
  time: string;
  planned: string;
  percent: number;
  statusLabel: string;
  title: string;
  subtitle: string;
  dailyPlain: string;
  dailyPercent: number;
  ctaText: string;
}

interface ShareThemeMeta {
  id: ShareThemeId;
  label: string;
  dotColors: [string, string, ...string[]];
}

interface ConfettiParticle {
  id: number;
  leftPercent: number;
  topOffset: number;
  color: string;
  delay: number;
  anim: Animated.Value;
}

// Export-card templates keep their user-selectable artwork palettes; screen surfaces use SSDS tokens.
const SAKHA = {
  50: '#ecfdf5',
  100: '#d1fae5',
  200: '#a7f3d0',
  300: '#6ee7b7',
  400: '#34d399',
  500: '#10b981',
  600: '#059669',
  700: '#047857',
  950: '#022c22',
};

const SLATE = {
  50: '#f8fafc',
  100: '#f1f5f9',
  200: '#e2e8f0',
  300: '#cbd5e1',
  400: '#94a3b8',
  500: '#64748b',
  600: '#475569',
  700: '#334155',
  800: '#1e293b',
  900: '#0f172a',
  950: '#020617',
  darkBg: '#0B1120',
};

const FONT_MONO = Platform.select({
  ios: 'JetBrainsMono-Bold',
  android: 'monospace',
  default: 'monospace',
});

const RING_RADIUS = 76;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS; // 477.52
const MINI_RING_RADIUS = 26;
const MINI_RING_CIRCUMFERENCE = 2 * Math.PI * MINI_RING_RADIUS;
const BARCODE_WIDTHS = [2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 1, 3, 2, 1, 2, 1, 3, 1, 2, 1, 1, 2];
const SHARE_THEMES: ShareThemeMeta[] = [
  { id: 'obsidian', label: 'Obsidian', dotColors: ['#0f172a', '#059669'] },
  { id: 'aura', label: 'Aura', dotColors: ['#4f46e5', '#14b8a6', '#34d399'] },
  { id: 'receipt', label: 'Focus Pass', dotColors: ['#fef3c7', '#d6d3d1'] },
  { id: 'minimal', label: 'Swiss', dotColors: ['#f1f5f9', '#94a3b8'] },
];

const MOOD_META: Record<MoodType, { icon: LucideIcon; label: string; shortLabel: string }> = {
  distracted: { icon: Cloud, label: 'Distracted', shortLabel: 'Distracted' },
  steady: { icon: Target, label: 'Steady Focus', shortLabel: 'Steady' },
  flow: { icon: Zap, label: 'Deep Flow', shortLabel: 'Deep Flow' },
};

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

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

// ============================================================================
// MAIN COMPONENT
// ============================================================================

type CompletionSession = AppRoute<'FocusCompletion'>['params']['session'];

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
  const { width } = useWindowDimensions();
  const { session } = params;
  const userId = state.user?.id;
  const themeMode = state.settings.themeMode ?? 'system';
  const darkMode = tokens.isDark;
  const hasReachedPlannedDuration = session.plannedSeconds === null ||
    session.focusedSeconds >= session.plannedSeconds;
  const sessionType: SessionType = session.status === 'completed' && hasReachedPlannedDuration
    ? 'complete'
    : 'early';
  const isActivitySession = session.tagType === 'activity';
  const [selectedSubject, setSelectedSubject] = useState<string>(
    () => (isActivitySession
      ? (session.activity || session.subject || 'Activity')
      : (session.subject || session.topic || 'General Study')),
  );
  const [subjects, setSubjects] = useState<string[]>(() => normalizeSubjectList(
    isActivitySession
      ? [
          session.activity ?? '',
          ...PREDEFINED_FOCUS_ACTIVITIES,
          ...(state.settings?.customActivities ?? []),
        ]
      : [
          session.subject ?? '',
          session.topic ?? '',
          ...getPreferredSubjectOptions(
            state.settings?.preferredSubjects ?? [],
            state.settings?.customSubjectPackages ?? [],
          ),
        ],
  ));
  const [mood, setMood] = useState<MoodType>(() => session.focusQuality ?? 'steady');
  const [shareTheme, setShareTheme] = useState<ShareThemeId>('obsidian');
  const [showVerifiedSeal, setShowVerifiedSeal] = useState<boolean>(true);

  // --- Modals & UI Feedback State ---
  const [shareModalVisible, setShareModalVisible] = useState<boolean>(false);
  const [isExportingCard, setIsExportingCard] = useState<boolean>(false);
  const [tagModalVisible, setTagModalVisible] = useState<boolean>(false);
  const [customTagInput, setCustomTagInput] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string>('Saved');
  const [confetti, setConfetti] = useState<ConfettiParticle[]>([]);

  // --- Refs & Animated Values ---
  const proofCardRef = useRef<View>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confettiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confettiColorsRef = useRef<string[]>([]);
  const [cardLayout, setCardLayout] = useState({ width: 340, height: 320 });

  // Hero Ring SVG Stroke Offset
  const [ringOffsetAnim] = useState(() => new Animated.Value(RING_CIRCUMFERENCE));
  // Daily Goal Bar Progress
  const [dailyBarAnim] = useState(() => new Animated.Value(0));
  // Auto-saved pulse scale
  const [autoSaveScaleAnim] = useState(() => new Animated.Value(1));
  // Toast animations
  const [toastOpacityAnim] = useState(() => new Animated.Value(0));
  const [toastTranslateYAnim] = useState(() => new Animated.Value(8));
  // Share Modal float-in animation
  const [modalFloatAnim] = useState(() => new Animated.Value(0));

  // Interactive 3D Collectible Card Tilt & Holographic Sheen
  const [tiltXAnim] = useState(() => new Animated.Value(0));
  const [tiltYAnim] = useState(() => new Animated.Value(0));
  const [cardScaleAnim] = useState(() => new Animated.Value(1));
  const [sheenXAnim] = useState(() => new Animated.Value(0.5));
  const [sheenYAnim] = useState(() => new Animated.Value(0.5));
  const [sheenOpacityAnim] = useState(() => new Animated.Value(0));

  const focusedSeconds = Math.max(0, session.focusedSeconds);
  const plannedSeconds = session.plannedSeconds;
  const isStudyTimeCredited = state.recordedFocusSessionIds.includes(session.id);
  const percent = plannedSeconds && plannedSeconds > 0
    ? Math.max(0, Math.min(100, Math.round((focusedSeconds / plannedSeconds) * 100)))
    : sessionType === 'complete' ? 100 : 0;
  const sessionDateKey = dayKey(new Date(session.endedAt));
  const dailyMinutes = state.studyLog[sessionDateKey] ?? 0;
  const dailyGoalMinutes = Math.max(0, state.settings.dailyGoalMin);
  const minutesToDailyGoal = Math.max(0, Math.ceil(dailyGoalMinutes - dailyMinutes));
  const dailyPlain = formatMinutes(dailyMinutes);
  const remainingSeconds = plannedSeconds === null
    ? null
    : Math.max(0, plannedSeconds - focusedSeconds);
  const cfg: SessionConfig = {
    time: formatDuration(focusedSeconds),
    planned: plannedSeconds === null
      ? 'Open-ended session'
      : `of ${formatDuration(plannedSeconds)} goal`,
    percent,
    statusLabel: sessionType === 'complete' ? 'Goal Achieved' : 'Saved Early',
    title: params.message || (sessionType === 'complete'
      ? 'Locked in! Session complete.'
      : 'Every focused start counts!'),
    subtitle: sessionType === 'complete'
      ? `You stayed consistent for ${formatDuration(focusedSeconds)}. Take a quick breather to recharge your mind.`
      : `Your ${formatDuration(focusedSeconds)} focus session is saved. Pick up where you left off whenever you’re ready.`,
    dailyPlain,
    dailyPercent: dailyGoalMinutes
      ? Math.min(100, Math.round((dailyMinutes / dailyGoalMinutes) * 100))
      : 0,
    ctaText: sessionType === 'complete'
      ? 'Take 5m Smart Break'
      : remainingSeconds === null
        ? 'Continue Focus Session'
        : `Resume Remaining (${formatDuration(remainingSeconds)})`,
  };
  const sessionDisplayId = session.id.slice(-8).toUpperCase();
  const sessionStartedAt = new Date(session.startedAt);
  const sessionEndedAt = new Date(session.endedAt);
  const sessionDateLabel = sessionEndedAt.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const sessionTimeLabel = `${sessionStartedAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}–${sessionEndedAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
  const weekStreak = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(sessionEndedAt);
    date.setDate(date.getDate() - (6 - index));
    const key = dayKey(date);
    return {
      day: date.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 1).toUpperCase(),
      done: (state.studyLog[key] ?? 0) > 0,
    };
  });
  const resumeSession = (subject: string) => {
    const durationMinutes = remainingSeconds === null
      ? 25
      : Math.max(1, Math.ceil(remainingSeconds / 60));
    const linkedScheduleId = session.scheduleId ?? session.taskId;
    const matchedSchedule = linkedScheduleId && Array.isArray(state.plannerScheduleItems)
      ? state.plannerScheduleItems.find((item) => item.id === linkedScheduleId) ?? null
      : null;
    const matchedPlannerTask = !matchedSchedule && session.taskId && Array.isArray(state.plannerTasks)
      ? state.plannerTasks.find((item) => item.id === session.taskId) ?? null
      : null;
    const matchedTask = matchedSchedule ?? matchedPlannerTask;
    showToast(`Opening ${subject} focus session`);
    navigation.navigate('FocusCenter', {
      focusSession: {
        mode: session.mode,
        durationMinutes,
        selection: matchedTask ? 'schedule' : 'manual',
        tag: subject,
        tagType: session.tagType,
        task: matchedTask,
        ...(matchedSchedule && session.scheduleOccurrenceId
          ? { scheduleOccurrenceId: session.scheduleOccurrenceId }
          : {}),
      },
    });
  };

  // --- Toast Helper ---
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
        ]).start();
      }, 2400);
    },
    [toastOpacityAnim, toastTranslateYAnim]
  );

  // --- Auto-Saved Pulse Helper ---
  const pulseAutoSaved = useCallback(() => {
    Animated.sequence([
      Animated.timing(autoSaveScaleAnim, {
        toValue: 1.06,
        duration: 120,
        useNativeDriver: true,
      }),
      Animated.timing(autoSaveScaleAnim, {
        toValue: 1,
        duration: 140,
        useNativeDriver: true,
      }),
    ]).start();
  }, [autoSaveScaleAnim]);

  // --- Confetti Celebration ---
  const triggerConfetti = useCallback(() => {
    const colors = confettiColorsRef.current;
    const particles: ConfettiParticle[] = Array.from({ length: 24 }, (_, idx) => ({
      id: Date.now() + idx,
      leftPercent: 15 + Math.random() * 70,
      topOffset: Math.random() * 20,
      color: colors[Math.floor(Math.random() * colors.length)],
      delay: Math.random() * 250,
      anim: new Animated.Value(0),
    }));

    setConfetti(particles);

    particles.forEach((p) => {
      Animated.timing(p.anim, {
        toValue: 1,
        duration: 1300,
        delay: p.delay,
        easing: Easing.bezier(0.2, 0.8, 0.3, 1),
        useNativeDriver: true,
      }).start();
    });

    if (confettiTimerRef.current) clearTimeout(confettiTimerRef.current);
    confettiTimerRef.current = setTimeout(() => {
      setConfetti([]);
    }, 1700);
  }, []);

  // --- Animate Progress Ring & Daily Bar on Mount & State Change ---
  useEffect(() => {
    const targetOffset = RING_CIRCUMFERENCE - (cfg.percent / 100) * RING_CIRCUMFERENCE;
    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(ringOffsetAnim, {
          toValue: targetOffset,
          duration: 900,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: false,
        }),
        Animated.timing(dailyBarAnim, {
          toValue: cfg.dailyPercent,
          duration: 700,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
      ]).start();
    }, 120);

    return () => clearTimeout(timer);
  }, [cfg.percent, cfg.dailyPercent, ringOffsetAnim, dailyBarAnim]);

  // Cleanup toast timer on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (confettiTimerRef.current) clearTimeout(confettiTimerRef.current);
    };
  }, []);

  useEffect(() => {
    confettiColorsRef.current = [
      tokens.colors.success,
      tokens.colors.secondary,
      tokens.colors.accent,
      tokens.colors.primary,
    ];
  }, [tokens.colors.accent, tokens.colors.primary, tokens.colors.secondary, tokens.colors.success]);

  useEffect(() => {
    if (sessionType === 'complete') {
      // The confetti state change intentionally starts the completion animation on mount.
      triggerConfetti();
    }
  }, [sessionType, triggerConfetti]);

  useEffect(() => {
    if (params.groupSyncWarning) {
      showToast(`Saved on this device. Group stats could not sync: ${params.groupSyncWarning}`);
    }
  }, [params.groupSyncWarning, showToast]);

  const persistReflection = useCallback(async (patch: { subject?: string; focusQuality?: MoodType }) => {
    const historyPatch = patch.subject !== undefined && isActivitySession
      ? { activity: patch.subject, tagType: 'activity' as const, ...(patch.focusQuality ? { focusQuality: patch.focusQuality } : {}) }
      : patch;
    try {
      await updateFocusHistoryRecord(
        getUserScopedStorageKey('study-sakha-focus-history-v1', userId),
        session.id,
        historyPatch,
      );
      dispatch({ type: 'updateFocusHistory', id: session.id, patch: historyPatch });
    } catch (error) {
      console.error('Focus session reflection could not be saved:', error);
      showToast('Unable to save your focus reflection');
    }
  }, [dispatch, isActivitySession, session.id, showToast, userId]);

  const handleSelectSubject = useCallback((subject: string) => {
    setSelectedSubject(subject);
    pulseAutoSaved();
    void persistReflection({ subject });
  }, [persistReflection, pulseAutoSaved]);

  const handleSelectMood = useCallback((nextMood: MoodType) => {
    setMood(nextMood);
    pulseAutoSaved();
    void persistReflection({ focusQuality: nextMood });
  }, [persistReflection, pulseAutoSaved]);

  // --- Custom Subject Tag Handler ---
  const handleAddCustomTag = async () => {
    const clean = customTagInput.trim().slice(0, 18);
    if (clean) {
      if (!subjects.includes(clean)) {
        setSubjects((prev) => [...prev, clean]);
      }
      handleSelectSubject(clean);
    }
    setCustomTagInput('');
    setTagModalVisible(false);
  };

  // --- Primary CTA Handler ---
  const handlePrimaryAction = () => {
    if (sessionType === 'early') {
      resumeSession(selectedSubject);
    } else {
      showToast('Starting 5-minute Smart Break timer');
      navigation.navigate('FocusCenter', {
        focusSession: {
          mode: 'timer',
          durationMinutes: Math.max(1, Math.ceil((plannedSeconds ?? 25 * 60) / 60)),
          selection: 'manual',
          tag: selectedSubject,
          task: null,
          startInBreak: true,
        },
      });
    }
  };

  const handleThemeToggle = () => {
    dispatch({
      type: 'settings',
      patch: { themeMode: themeMode === 'light' ? 'dark' : themeMode === 'dark' ? 'system' : 'light' },
    });
  };

  // --- Share Modal Open / Close ---
  const openShareModal = () => {
    setShareModalVisible(true);
    modalFloatAnim.setValue(0);
    Animated.timing(modalFloatAnim, {
      toValue: 1,
      duration: 380,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  };

  const closeShareModal = () => {
    setShareModalVisible(false);
  };

  // --- 3D Card Tilt PanResponder (Exact Match for Mouse/Touch 3D Tilt & Holo Sheen) ---
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          const { locationX, locationY } = evt.nativeEvent;
          const { width, height } = cardLayout;
          const nx = Math.max(0, Math.min(1, locationX / (width || 340)));
          const ny = Math.max(0, Math.min(1, locationY / (height || 320)));

          Animated.parallel([
            Animated.spring(cardScaleAnim, { toValue: 1.015, useNativeDriver: true }),
            Animated.timing(tiltYAnim, { toValue: (nx - 0.5) * 14, duration: 120, useNativeDriver: true }),
            Animated.timing(tiltXAnim, { toValue: (0.5 - ny) * 14, duration: 120, useNativeDriver: true }),
            Animated.timing(sheenXAnim, { toValue: nx, duration: 80, useNativeDriver: true }),
            Animated.timing(sheenYAnim, { toValue: ny, duration: 80, useNativeDriver: true }),
            Animated.timing(sheenOpacityAnim, { toValue: 1, duration: 180, useNativeDriver: true }),
          ]).start();
        },
        onPanResponderMove: (evt) => {
          const { locationX, locationY } = evt.nativeEvent;
          const { width, height } = cardLayout;
          const nx = Math.max(0, Math.min(1, locationX / (width || 340)));
          const ny = Math.max(0, Math.min(1, locationY / (height || 320)));

          tiltYAnim.setValue((nx - 0.5) * 14);
          tiltXAnim.setValue((0.5 - ny) * 14);
          sheenXAnim.setValue(nx);
          sheenYAnim.setValue(ny);
        },
        onPanResponderRelease: () => {
          Animated.parallel([
            Animated.spring(tiltXAnim, { toValue: 0, friction: 6, useNativeDriver: true }),
            Animated.spring(tiltYAnim, { toValue: 0, friction: 6, useNativeDriver: true }),
            Animated.spring(cardScaleAnim, { toValue: 1, friction: 6, useNativeDriver: true }),
            Animated.timing(sheenOpacityAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
          ]).start();
        },
        onPanResponderTerminate: () => {
          Animated.parallel([
            Animated.spring(tiltXAnim, { toValue: 0, useNativeDriver: true }),
            Animated.spring(tiltYAnim, { toValue: 0, useNativeDriver: true }),
            Animated.spring(cardScaleAnim, { toValue: 1, useNativeDriver: true }),
            Animated.timing(sheenOpacityAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
          ]).start();
        },
      }),
    [cardLayout, cardScaleAnim, sheenOpacityAnim, sheenXAnim, sheenYAnim, tiltXAnim, tiltYAnim]
  );

  const rotateXInterpolate = tiltXAnim.interpolate({
    inputRange: [-10, 10],
    outputRange: ['-10deg', '10deg'],
  });
  const rotateYInterpolate = tiltYAnim.interpolate({
    inputRange: [-10, 10],
    outputRange: ['-10deg', '10deg'],
  });
  const sheenTranslateX = sheenXAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-130, 130],
  });
  const sheenTranslateY = sheenYAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-110, 110],
  });

  // --- High-DPI PNG Capture, Native OS Share & Gallery Save ---
  const captureProofCardUri = async (): Promise<string> => {
    if (!proofCardRef.current) throw new Error('The proof card is not ready to export.');
    return captureRef(proofCardRef, {
      format: 'png',
      quality: 1.0,
      result: 'tmpfile',
      width: 900,
    });
  };

  const shareProofCardImage = async () => {
    setIsExportingCard(true);
    try {
      const uri = await captureProofCardUri();
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) throw new Error('Sharing is not supported on this device.');
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        dialogTitle: 'My Study Sakha Focus Proof',
        UTI: 'public.png',
      });
      closeShareModal();
      showToast('Study Proof Card shared!');
    } catch (error) {
      console.error('Study proof card could not be shared:', error);
      showToast(error instanceof Error ? error.message : 'Unable to share the Study Proof Card.');
    } finally {
      setIsExportingCard(false);
    }
  };

  const downloadProofCardImage = async () => {
    if (Platform.OS === 'web') {
      showToast('Gallery saving is available in the mobile app');
      return;
    }
    try {
      const uri = await captureProofCardUri();
      const { Asset, requestPermissionsAsync } = await import('expo-media-library');
      const { status } = await requestPermissionsAsync(true);
      if (status !== 'granted') {
        showToast('Gallery permission needed to save PNG');
        return;
      }
      await Asset.create(uri);
      showToast('High-res Proof Card PNG saved!');
    } catch (error) {
      console.error('Study proof card could not be saved:', error);
      showToast(error instanceof Error ? error.message : 'Unable to save the Study Proof Card.');
    }
  };

  const postCardToGroup = () => {
    closeShareModal();
    showToast('Opening Study Groups...');
    navigation.navigate('Groups');
  };

  // --- Contextual focus insight ---
  const renderAIInsightText = () => {
    const strongColor = tokens.colors.textPrimary;
    const subjectColor = tokens.colors.primary;

    if (sessionType === 'early') {
      if (mood === 'distracted') {
        return (
          <SSDSText variant="BodySecondary" style={styles.aiBody}>
            Getting started is the hardest part. Try putting your phone on DND and doing a quick{' '}
            <SSDSText variant="BodyPrimary" style={{ fontWeight: '700', color: strongColor }}>10-minute warm-up sprint</SSDSText>{' '}
            on <SSDSText variant="BodyPrimary" style={{ fontWeight: '600', color: subjectColor }}>{selectedSubject}</SSDSText>.
          </SSDSText>
        );
      }
      if (mood === 'steady') {
        return (
          <SSDSText variant="BodySecondary" style={styles.aiBody}>
            Short warm-ups beat zero minutes! Your focus felt steady.{' '}
            {minutesToDailyGoal > 0
              ? <>Another <SSDSText variant="BodyPrimary" style={{ fontWeight: '700', color: strongColor }}>{minutesToDailyGoal} minutes</SSDSText> would reach your daily goal.</>
              : 'You have already reached your daily goal.'}
          </SSDSText>
        );
      }
      return (
        <SSDSText variant="BodySecondary" style={styles.aiBody}>
          You hit flow quickly in{' '}
          <SSDSText variant="BodyPrimary" style={{ fontWeight: '600', color: subjectColor }}>{selectedSubject}</SSDSText>! Since
          your energy is high right now,{' '}
          {remainingSeconds === null
            ? 'starting another open-ended session'
            : <>resuming for <SSDSText variant="BodyPrimary" style={{ fontWeight: '700', color: strongColor }}>{formatDuration(remainingSeconds)}</SSDSText></>}{' '}
          should feel effortless.
        </SSDSText>
      );
    }

    // sessionType === 'complete'
    if (mood === 'distracted') {
      return (
        <SSDSText variant="BodySecondary" style={styles.aiBody}>
          Impressive grit—you finished {formatDuration(focusedSeconds)} despite distractions! Step
          away from screens for <SSDSText variant="BodyPrimary" style={{ fontWeight: '700', color: strongColor }}>5 minutes</SSDSText>{' '}
          to reset your attention span.
        </SSDSText>
      );
    }
    if (mood === 'steady') {
      return (
        <SSDSText variant="BodySecondary" style={styles.aiBody}>
          Solid consistency on{' '}
          <SSDSText variant="BodyPrimary" style={{ fontWeight: '600', color: subjectColor }}>{selectedSubject}</SSDSText>! You
          showed up for your goal today—great timing to take a quick recharge.
        </SSDSText>
      );
    }
    return (
      <SSDSText variant="BodySecondary" style={styles.aiBody}>
        Peak Deep Flow unlocked! After a short 5m break, you’re primed to tackle the hardest
        problems in <SSDSText variant="BodyPrimary" style={{ fontWeight: '600', color: subjectColor }}>{selectedSubject}</SSDSText>
        .
      </SSDSText>
    );
  };

  // --- Proof Card Renderer (All 4 Themes: Obsidian, Aura, Focus Pass / Receipt, Swiss) ---
  const renderProofCardContent = () => {
    const moodInfo = MOOD_META[mood];
    const miniOffset = MINI_RING_CIRCUMFERENCE - (cfg.percent / 100) * MINI_RING_CIRCUMFERENCE;

    // THEME 3: Focus Pass (Thermal Receipt / Boarding Pass)
    if (shareTheme === 'receipt') {
      const notchBg = darkMode ? SLATE[900] : '#ffffff';
      return (
        <View style={[styles.proofCardBase, styles.receiptCard]}>
          <View style={styles.proofCardPadding}>
            {/* Ticket Top */}
            <View style={styles.receiptTopRow}>
              <View style={styles.brandRow}>
                <View style={styles.receiptLogoBox}>
                  <SSDSIcon icon={Sparkles} size={14} color={SAKHA[400]} />
                </View>
                <View>
                  <Text style={styles.receiptBrandTitle}>
                    STUDY <Text style={{ color: SAKHA[600] }}>SAKHA</Text>
                  </Text>
                  <Text style={styles.receiptPassCode}>PROOF PASS • #{sessionDisplayId}</Text>
                </View>
              </View>
              <View style={styles.receiptGoalPill}>
                <Text style={styles.receiptGoalText}>{cfg.percent}% GOAL</Text>
              </View>
            </View>

            {/* Main Focus Readout */}
            <View style={styles.receiptHeroRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.receiptKicker}>ACTUAL FOCUS</Text>
                <Text style={styles.receiptBigTime}>{cfg.time}</Text>
                <View style={styles.receiptChip}>
                  <SSDSIcon icon={BookOpen} size={12} color={SAKHA[700]} />
                  <Text style={styles.receiptChipText}>
                    {selectedSubject}
                  </Text>
                  <View style={styles.receiptChipDivider} />
                  <SSDSIcon icon={moodInfo.icon} size={12} color={SAKHA[700]} />
                  <Text style={styles.receiptChipText}>{moodInfo.label}</Text>
                </View>
              </View>

              {showVerifiedSeal && (
                <View style={styles.receiptStamp}>
                  <Text style={styles.receiptStampTop}>VERIFIED</Text>
                  <SSDSIcon icon={Check} size={12} color={SAKHA[700]} />
                  <Text style={styles.receiptStampDate}>{sessionDateLabel.toUpperCase()}</Text>
                </View>
              )}
            </View>

            {/* Perforated Divider with Semi-Circle Notches */}
            <View style={styles.perforationWrap}>
              <View style={styles.perforationLine} />
              <View
                style={[
                  styles.ticketNotchLeft,
                  { backgroundColor: notchBg, borderColor: '#e7e5e4' },
                ]}
              />
              <View
                style={[
                  styles.ticketNotchRight,
                  { backgroundColor: notchBg, borderColor: '#e7e5e4' },
                ]}
              />
            </View>

            {/* Itemized Breakdown */}
            <View style={styles.receiptStatsGrid}>
              <View style={{ flex: 1 }}>
                <Text style={styles.receiptStatLabel}>TODAY</Text>
                <Text style={styles.receiptStatValue}>{cfg.dailyPlain}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.receiptStatLabel}>STREAK</Text>
                <View style={styles.receiptStatIconValue}>
                  <Text style={styles.receiptStatValue}>{streak} days</Text>
                  <SSDSIcon icon={Flame} size={12} color={SAKHA[600]} />
                </View>
              </View>
              <View style={{ flex: 1, alignItems: 'flex-end' }}>
                <Text style={styles.receiptStatLabel}>MODE</Text>
                <Text style={styles.receiptStatValue}>{session.mode}</Text>
              </View>
            </View>

            {/* Decorative Barcode */}
            <View style={styles.receiptBarcodeRow}>
              <View style={styles.barcodeContainer}>
                {BARCODE_WIDTHS.map((w, idx) => (
                  <View key={idx} style={[styles.barcodeBar, { width: w }]} />
                ))}
              </View>
              <Text style={styles.receiptTimestamp}>{sessionTimeLabel}</Text>
            </View>
          </View>
        </View>
      );
    }

    // THEMES: Obsidian Holo, Sakha Aura, Swiss Minimal
    const isMinimal = shareTheme === 'minimal';
    const isAura = shareTheme === 'aura';

    const gradientColors: [string, string, string] = isMinimal
      ? ['#ffffff', '#f8fafc', '#ecfdf5']
      : isAura
        ? ['#1e1b4b', '#134e4a', '#065f46']
        : ['#070C17', '#0B1726', '#062920'];

    const primaryText = isMinimal ? SLATE[900] : '#ffffff';
    const subText = isMinimal ? SLATE[500] : 'rgba(203, 213, 225, 0.8)';
    const chipBg = isMinimal ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.1)';
    const chipBorder = isMinimal ? SLATE[200] : 'rgba(255, 255, 255, 0.12)';
    const statPanelBg = isMinimal ? 'rgba(255, 255, 255, 0.92)' : 'rgba(255, 255, 255, 0.07)';
    const statPanelBorder = isMinimal ? 'rgba(226, 232, 240, 0.85)' : 'rgba(255, 255, 255, 0.12)';
    const trackStroke = isMinimal ? SLATE[200] : 'rgba(255, 255, 255, 0.14)';
    const arcStroke =
      sessionType === 'complete' ? '#10b981' : isAura ? '#34d399' : '#f59e0b';

    return (
      <LinearGradient
        colors={gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.proofCardBase,
          {
            borderColor: isMinimal
              ? SLATE[200]
              : isAura
                ? 'rgba(255,255,255,0.16)'
                : 'rgba(255,255,255,0.1)',
          },
        ]}
      >
        {/* Top Accent Bar for Swiss Minimal or Ambient Orbs for Dark Themes */}
        {isMinimal ? (
          <LinearGradient
            colors={['#10b981', '#2dd4bf', '#06b6d4']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.minimalTopBar}
          />
        ) : (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Svg width="100%" height="100%">
              <Defs>
                <RadialGradient id="orbTopRight" cx="92%" cy="8%" r="48%">
                  <Stop
                    offset="0%"
                    stopColor={isAura ? '#22d3ee' : '#10b981'}
                    stopOpacity={isAura ? '0.28' : '0.24'}
                  />
                  <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
                </RadialGradient>
                <RadialGradient id="orbBottomLeft" cx="10%" cy="94%" r="46%">
                  <Stop
                    offset="0%"
                    stopColor={isAura ? '#8b5cf6' : '#14b8a6'}
                    stopOpacity={isAura ? '0.32' : '0.18'}
                  />
                  <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
                </RadialGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" fill="url(#orbTopRight)" />
              <Rect x="0" y="0" width="100%" height="100%" fill="url(#orbBottomLeft)" />
            </Svg>
          </View>
        )}

        <View style={styles.proofCardPadding}>
          {/* Header Row */}
          <View style={styles.proofHeaderRow}>
            <View style={styles.brandRow}>
              <View
                style={[
                  styles.proofLogoBox,
                  {
                    backgroundColor: isMinimal ? SLATE[900] : 'rgba(16, 185, 129, 0.2)',
                    borderColor: isMinimal ? 'transparent' : 'rgba(52, 211, 153, 0.3)',
                    borderWidth: isMinimal ? 0 : 1,
                  },
                ]}
              >
                <SSDSIcon icon={Sparkles} size={14} color={isMinimal ? SAKHA[400] : '#6ee7b7'} />
              </View>
              <View>
                <Text style={[styles.proofBrandName, { color: primaryText }]}>
                  Study{' '}
                  <Text style={{ color: isMinimal ? SAKHA[600] : SAKHA[400] }}>Sakha</Text>
                </Text>
                <Text style={[styles.proofBrandSub, { color: subText }]}>FOCUS PROOF</Text>
              </View>
            </View>

            {showVerifiedSeal ? (
              <View
                style={[
                  styles.verifiedPill,
                  {
                    backgroundColor: isMinimal ? SAKHA[50] : 'rgba(52, 211, 153, 0.15)',
                    borderColor: isMinimal ? SAKHA[200] : 'rgba(52, 211, 153, 0.25)',
                  },
                ]}
              >
                <SSDSIcon icon={BadgeCheck} size={12} color={isMinimal ? SAKHA[700] : SAKHA[300]} />
                <Text
                  style={[
                    styles.verifiedPillText,
                    { color: isMinimal ? SAKHA[700] : SAKHA[300] },
                  ]}
                >
                  Verified
                </Text>
              </View>
            ) : (
              <View
                style={[
                  styles.verifiedPill,
                  { backgroundColor: chipBg, borderColor: chipBorder },
                ]}
              >
                <SSDSIcon icon={Flame} size={12} color={primaryText} />
                <Text style={[styles.verifiedPillText, { color: primaryText }]}>
                {streak} Day Streak
                </Text>
              </View>
            )}
          </View>

          {/* Center Hero: Focus Time + Mini Circular Progress Ring */}
          <View style={styles.proofHeroRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.proofHeroKicker, { color: subText }]}>FOCUSED TIME</Text>
              <Text style={[styles.proofBigTime, { color: primaryText, fontSize: width < 360 ? 34 : 40 }]}>{cfg.time}</Text>
              <View style={styles.proofChipsWrap}>
                <View
                  style={[styles.proofChip, { backgroundColor: chipBg, borderColor: chipBorder }]}
                >
                  <View style={styles.proofChipContent}>
                    <SSDSIcon icon={BookOpen} size={12} color={primaryText} />
                    <Text style={[styles.proofChipTextBold, { color: primaryText }]}>{selectedSubject}</Text>
                  </View>
                </View>
                <View
                  style={[styles.proofChip, { backgroundColor: chipBg, borderColor: chipBorder }]}
                >
                  <View style={styles.proofChipContent}>
                    <SSDSIcon icon={moodInfo.icon} size={12} color={primaryText} />
                    <Text style={[styles.proofChipText, { color: primaryText }]}>{moodInfo.label}</Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Mini Circular Progress Ring */}
            <View style={styles.miniRingContainer}>
              <Svg width={68} height={68} viewBox="0 0 64 64">
                <Circle
                  cx="32"
                  cy="32"
                  r={MINI_RING_RADIUS}
                  fill="none"
                  stroke={trackStroke}
                  strokeWidth="5.5"
                />
                <Circle
                  cx="32"
                  cy="32"
                  r={MINI_RING_RADIUS}
                  fill="none"
                  stroke={arcStroke}
                  strokeWidth="5.5"
                  strokeLinecap="round"
                  strokeDasharray={MINI_RING_CIRCUMFERENCE}
                  strokeDashoffset={miniOffset}
                  rotation="-90"
                  origin="32, 32"
                />
              </Svg>
              <View style={styles.miniRingCenter}>
                <Text style={[styles.miniRingPercent, { color: primaryText }]}>
                  {cfg.percent}%
                </Text>
                <Text style={[styles.miniRingLabel, { color: subText }]}>GOAL</Text>
              </View>
            </View>
          </View>

          {/* 7-Day Streak Consistency Strip + Metrics */}
          <View
            style={[
              styles.streakPanel,
              { backgroundColor: statPanelBg, borderColor: statPanelBorder },
            ]}
          >
            <View style={{ flex: 1 }}>
              <View style={styles.streakPanelTitleRow}>
                <Text style={[styles.streakPanelLabel, { color: subText }]}>7-DAY STREAK • {streak}D</Text>
                <SSDSIcon icon={Flame} size={12} color={SAKHA[400]} />
              </View>
              <View style={styles.streakSquaresRow}>
                {weekStreak.map((item, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.streakDayBox,
                      {
                        backgroundColor: item.done
                          ? isMinimal
                            ? SAKHA[500]
                            : SAKHA[400]
                          : isMinimal
                            ? SLATE[200]
                            : 'rgba(255, 255, 255, 0.1)',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.streakDayLetter,
                        {
                          color: item.done
                            ? isMinimal
                              ? '#ffffff'
                              : SLATE[950]
                            : isMinimal
                              ? SLATE[400]
                              : 'rgba(255, 255, 255, 0.4)',
                        },
                      ]}
                    >
                      {item.day}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            <View
              style={[
                styles.streakRightMetric,
                { borderLeftColor: isMinimal ? SLATE[200] : 'rgba(255, 255, 255, 0.1)' },
              ]}
            >
              <Text style={[styles.streakPanelLabel, { color: subText, marginBottom: 1 }]}>
                TODAY
              </Text>
              <Text style={[styles.streakTodayVal, { color: primaryText }]}>{cfg.dailyPlain}</Text>
            </View>
          </View>

          {/* Footer Stamp */}
          <View style={styles.proofFooterRow}>
            <Text style={[styles.proofFooterText, { color: subText }]}>
              {sessionDateLabel} • {sessionEndedAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
            </Text>
            <Text style={[styles.proofFooterCode, { color: subText }]}>#{sessionDisplayId}</Text>
          </View>
        </View>
      </LinearGradient>
    );
  };

  // --- Derived Theme Colors ---
  const screenBg = tokens.colors.background;
  const cardBg = tokens.colors.surface;
  const cardBorder = tokens.colors.border;

  const dailyBarWidth = dailyBarAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  const appHeaderActions = (
    <View style={styles.headerActions}>
      <SSDSIconButton
        icon={Share2}
        onPress={openShareModal}
        label="Share Study Card"
        variant="outline"
        size="small"
      />
      <SSDSIconButton
        icon={X}
        onPress={() => navigation.popTo('DashboardRoot')}
        label="Close"
        variant="outline"
        size="small"
      />
    </View>
  );

  return (
    <Shell
      active="Dashboard"
      title=""
      scroll={false}
      contentPadding={0}
      appHeaderActions={appHeaderActions}
      fitContentToBottomNav
    >
      <View style={[styles.safeRoot, { backgroundColor: screenBg }]}>
      <StatusBar barStyle={darkMode ? 'light-content' : 'dark-content'} />

      <View style={styles.topControlsBar}>
        <SSDSButton
          variant="outline"
          size="small"
          leadingIcon={darkMode ? Sun : Moon}
          onPress={handleThemeToggle}
          accessibilityLabel="Toggle Theme"
        >
          {darkMode ? 'Light' : 'Dark'}
        </SSDSButton>
      </View>

      <View style={[styles.viewport, { backgroundColor: screenBg }]}>
        {/* Confetti Layer */}
        <View style={styles.confettiLayer} pointerEvents="none">
          {confetti.map((p) => {
            const translateY = p.anim.interpolate({
              inputRange: [0, 1],
              outputRange: [-10, 140],
            });
            const rotate = p.anim.interpolate({
              inputRange: [0, 1],
              outputRange: ['0deg', '360deg'],
            });
            const opacity = p.anim.interpolate({
              inputRange: [0, 0.75, 1],
              outputRange: [1, 0.85, 0],
            });
            return (
              <Animated.View
                key={p.id}
                style={[
                  styles.confettiPiece,
                  {
                    left: `${p.leftPercent}%`,
                    top: p.topOffset,
                    backgroundColor: p.color,
                    opacity,
                    transform: [{ translateY }, { rotate }],
                  },
                ]}
              />
            );
          })}
        </View>

        {/* Scrollable Body Content */}
        <ScrollView
          style={styles.scrollBody}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Session outcome and actual completed duration */}
          <View style={styles.heroSection}>
            <View style={styles.heroOutcome}>
              <View
                style={[
                  styles.heroOutcomeIcon,
                  {
                    backgroundColor: sessionType === 'complete'
                      ? tokens.colors.successBackground
                      : tokens.colors.warningBackground,
                  },
                ]}
              >
                <SSDSIcon
                  icon={sessionType === 'complete' ? CheckCircle2 : Check}
                  size={24}
                  color={sessionType === 'complete' ? tokens.colors.success : tokens.colors.warning}
                />
              </View>
              <SSDSBadge variant={sessionType === 'complete' ? 'success' : 'warning'} dot>
                {sessionType === 'complete' ? 'Goal Met' : cfg.statusLabel}
              </SSDSBadge>
            </View>
            <SSDSText variant="ScreenTitle" align="center" style={styles.heroTitle}>
              {cfg.title}
            </SSDSText>
            <SSDSText variant="BodySecondary" align="center" style={styles.heroSubtitle}>
              {cfg.subtitle}
            </SSDSText>
          </View>

          <SSDSCard style={[styles.durationCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
            <SSDSText variant="Overline" color="textSecondary">ACTUAL FOCUS TIME</SSDSText>
            <View
              style={styles.ringWrapper}
              accessibilityRole="progressbar"
              accessibilityLabel={`${cfg.percent}% of planned focus duration`}
              accessibilityValue={{ min: 0, max: 100, now: cfg.percent }}
            >
              <Svg width={192} height={192} viewBox="0 0 180 180">
                <Circle
                  cx="90"
                  cy="90"
                  r={RING_RADIUS}
                  fill="none"
                  strokeWidth="11"
                  stroke={tokens.colors.border}
                />
                <AnimatedCircle
                  cx="90"
                  cy="90"
                  r={RING_RADIUS}
                  fill="none"
                  strokeWidth="11"
                  strokeLinecap="round"
                  stroke={sessionType === 'complete' ? tokens.colors.success : tokens.colors.warning}
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={ringOffsetAnim}
                  rotation="-90"
                  origin="90, 90"
                />
              </Svg>
              <View style={styles.ringCenterOverlay}>
                <SSDSBadge variant={sessionType === 'complete' ? 'success' : 'warning'} dot>
                  {cfg.statusLabel}
                </SSDSBadge>
                <SSDSText variant="StatisticValue" mono style={styles.heroTimeText}>
                  {cfg.time}
                </SSDSText>
                <View style={styles.heroPlannedRow}>
                  <SSDSText variant="Caption" color="textSecondary">{cfg.planned}</SSDSText>
                  <SSDSText variant="Caption" color={sessionType === 'complete' ? 'success' : 'warning'}>
                    {cfg.percent}%
                  </SSDSText>
                </View>
              </View>
            </View>
            <View style={styles.sessionMetaRow}>
              <SSDSIcon icon={CalendarDays} size={15} color={tokens.colors.textSecondary} />
              <SSDSText variant="Caption" color="textSecondary">
                {sessionDateLabel} · {sessionTimeLabel}
              </SSDSText>
            </View>
            {isStudyTimeCredited && (
              <View style={[styles.creditStatus, { backgroundColor: tokens.colors.successBackground }]}>
                <SSDSIcon icon={CheckCircle2} size={16} color={tokens.colors.success} />
                <SSDSText variant="BodySecondary" color="success">Study time added to your log</SSDSText>
              </View>
            )}
          </SSDSCard>

          {/* Session statistics */}
          <View style={styles.bentoGrid}>
            <SSDSCard compact style={[styles.bentoCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
              <View style={styles.bentoTopRow}>
                <SSDSText variant="StatisticLabel" color="textSecondary">TODAY</SSDSText>
                <SSDSIcon icon={Target} size={15} color={tokens.colors.primary} />
              </View>
              <SSDSText variant="CardTitle">{cfg.dailyPlain}</SSDSText>
              <SSDSText variant="Caption" color="textSecondary">
                of {formatMinutes(dailyGoalMinutes)} daily goal
              </SSDSText>
              <View
                style={[
                  styles.bentoProgressTrack,
                  { backgroundColor: tokens.colors.surfaceTertiary },
                ]}
              >
                <Animated.View style={[styles.bentoProgressFill, { width: dailyBarWidth, backgroundColor: tokens.colors.primary }]} />
              </View>
            </SSDSCard>

            <SSDSCard compact style={[styles.bentoCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
              <View style={styles.bentoTopRow}>
                <SSDSText variant="StatisticLabel" color="textSecondary">STREAK</SSDSText>
                <SSDSIcon icon={Flame} size={15} color={tokens.colors.accent} />
              </View>
              <SSDSText variant="CardTitle">{streak} days</SSDSText>
              <SSDSText variant="Caption" color="textSecondary">Current study streak</SSDSText>
            </SSDSCard>

            <SSDSCard compact style={[styles.bentoCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
              <View style={styles.bentoTopRow}>
                <SSDSText variant="StatisticLabel" color="textSecondary">SESSION MODE</SSDSText>
                <SSDSIcon icon={Timer} size={15} color={tokens.colors.secondary} />
              </View>
              <SSDSText variant="CardTitle">{session.mode}</SSDSText>
              <SSDSText variant="Caption" color="textSecondary">Focus timer setting</SSDSText>
            </SSDSCard>
          </View>

          {/* 3. SMART SESSION TAGGING & REFLECTION CARD */}
          <SSDSCard style={styles.reflectionCard}>
            {/* Subject Selector */}
            <View>
              <View style={styles.reflectionHeaderRow}>
                <View style={styles.reflectionLabelRow}>
                  <SSDSIcon icon={BookOpen} size={16} color={tokens.colors.primary} />
                  <SSDSText variant="CardTitle">
                    What did you study?
                  </SSDSText>
                </View>

                <Animated.View
                  style={[
                    styles.autoSavedBadge,
                    { transform: [{ scale: autoSaveScaleAnim }] },
                  ]}
                >
                  <SSDSBadge variant="success" size="sm">Auto-saved</SSDSBadge>
                </Animated.View>
              </View>

              <View style={styles.subjectChipsWrap}>
                {subjects.map((subj) => {
                  const active = selectedSubject === subj;
                  return (
                    <TouchableOpacity
                      key={subj}
                      activeOpacity={0.78}
                      onPress={() => void handleSelectSubject(subj)}
                      accessibilityRole="radio"
                      accessibilityLabel={subj}
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.subjectChip,
                        {
                          backgroundColor: active ? tokens.colors.primaryLight : tokens.colors.surfaceSecondary,
                          borderColor: active ? tokens.colors.borderSelected : tokens.colors.border,
                        },
                      ]}
                    >
                      <SSDSText variant="Caption" color={active ? 'primary' : 'textSecondary'} numberOfLines={1}>
                        {subj}
                      </SSDSText>
                    </TouchableOpacity>
                  );
                })}

                <SSDSButton
                  variant="outline"
                  size="small"
                  leadingIcon={Plus}
                  onPress={() => setTagModalVisible(true)}
                  accessibilityLabel="Add a subject tag"
                >
                  Add tag
                </SSDSButton>
              </View>
            </View>

            <View style={[styles.cardDivider, { backgroundColor: tokens.colors.divider }]} />

            {/* Focus Quality Pulse */}
            <View>
              <SSDSText variant="CardTitle" style={styles.focusQualityTitle}>
                How was your focus quality?
              </SSDSText>

              <View style={styles.moodGrid}>
                {(['distracted', 'steady', 'flow'] as MoodType[]).map((m) => {
                  const selected = mood === m;
                  const meta = MOOD_META[m];
                  return (
                    <TouchableOpacity
                      key={m}
                      activeOpacity={0.78}
                      onPress={() => handleSelectMood(m)}
                      accessibilityRole="radio"
                      accessibilityLabel={meta.label}
                      accessibilityState={{ selected }}
                      style={[
                        styles.moodBtn,
                        {
                          borderWidth: selected ? 2 : 1,
                          borderColor: selected ? tokens.colors.borderSelected : tokens.colors.border,
                          backgroundColor: selected ? tokens.colors.primaryLight : tokens.colors.surfaceSecondary,
                        },
                      ]}
                    >
                      <SSDSIcon icon={meta.icon} size={18} color={selected ? tokens.colors.primary : tokens.colors.textSecondary} />
                      <SSDSText variant="Caption" color={selected ? 'primary' : 'textSecondary'} style={styles.moodLabel}>
                        {meta.shortLabel}
                      </SSDSText>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </SSDSCard>

          <SSDSCard style={styles.aiCard}>
            <View style={styles.aiRow}>
              <SSDSIcon icon={Sparkles} size={18} color={tokens.colors.secondary} />

              <View style={{ flex: 1 }}>
                <View style={styles.aiHeaderRow}>
                  <SSDSText variant="CardTitle">
                    SAKHA AI INSIGHT
                  </SSDSText>
                  <SSDSButton
                    variant="text"
                    size="small"
                    trailingIcon={ChevronRight}
                    onPress={() => {
                      showToast('Opening Sakha AI Coach...');
                      navigation.navigate('SakhaAI', {
                        prompt: `Give me a practical next step after my ${formatDuration(focusedSeconds)} focus session on ${selectedSubject}.`,
                      });
                    }}
                    accessibilityLabel="Ask Sakha AI"
                  >
                    Ask AI
                  </SSDSButton>
                </View>

                {renderAIInsightText()}
              </View>
            </View>
          </SSDSCard>
        </ScrollView>

        <SSDSSurface
          variant="elevated"
          style={[styles.bottomDock, { borderTopColor: tokens.colors.border }]}
        >
          <SSDSButton
            variant="primary"
            size="large"
            fullWidth
            leadingIcon={sessionType === 'complete' ? Coffee : Play}
            onPress={handlePrimaryAction}
            accessibilityLabel={cfg.ctaText}
          >
            {cfg.ctaText}
          </SSDSButton>

          <View style={styles.secondaryCtaRow}>
            <SSDSButton
              variant="outline"
              size="medium"
              leadingIcon={TrendingUp}
              style={styles.secondaryCtaBtn}
              onPress={() => {
                showToast('Opening Focus Analytics...');
                navigation.navigate('Statistics');
              }}
            >
              View Statistics
            </SSDSButton>

            <SSDSButton
              variant="outline"
              size="medium"
              leadingIcon={SlidersHorizontal}
              style={styles.secondaryCtaBtn}
              onPress={() => {
                showToast('Opening Focus Centre...');
                navigation.navigate('FocusCenter');
              }}
            >
              Focus Centre
            </SSDSButton>
          </View>
        </SSDSSurface>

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
            <SSDSText variant="BodySecondary">{toastMessage}</SSDSText>
          </SSDSSurface>
        </Animated.View>
      </View>

      {/* =================================================================== */}
      {/* SHAREABLE STUDY PROOF CARD STUDIO MODAL                             */}
      {/* =================================================================== */}
      <Modal
        visible={shareModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeShareModal}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: darkMode ? 'rgba(0,0,0,0.72)' : 'rgba(17,24,39,0.52)' }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeShareModal} />

          <Animated.View
            style={[
              styles.shareSheetMotion,
              {
                opacity: modalFloatAnim,
                transform: [
                  {
                    translateY: modalFloatAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [14, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <SSDSSurface variant="elevated" style={styles.shareSheet}>
              <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
              {/* Modal Header */}
              <View style={styles.shareHeaderRow}>
                <View>
                  <View style={styles.shareTitleRow}>
                    <SSDSIcon icon={Award} size={18} color={tokens.colors.accent} />
                    <SSDSText variant="CardTitle">
                      Study Proof Card
                    </SSDSText>
                  </View>
                  <SSDSText variant="Caption" color="textSecondary">
                    Pick a vibe &amp; share as a verified image card
                  </SSDSText>
                </View>

                <SSDSIconButton
                  icon={X}
                  onPress={closeShareModal}
                  label="Close Share Modal"
                  variant="outline"
                  size="small"
                />
              </View>

              {/* Card Style Selector Pills */}
              <View style={styles.themePillsGrid}>
                {SHARE_THEMES.map((t) => {
                  const active = shareTheme === t.id;
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => setShareTheme(t.id)}
                      accessibilityRole="radio"
                      accessibilityLabel={`${t.label} card style`}
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.themePillBtn,
                        {
                          backgroundColor: active ? tokens.colors.primaryLight : tokens.colors.surfaceSecondary,
                          borderColor: active ? tokens.colors.borderSelected : tokens.colors.border,
                        },
                      ]}
                    >
                      <LinearGradient
                        colors={t.dotColors}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.themePillDot}
                      />
                      <SSDSText
                        variant="Caption"
                        numberOfLines={1}
                        color={active ? 'primary' : 'textSecondary'}
                        style={styles.themePillLabel}
                      >
                        {t.label}
                      </SSDSText>
                    </Pressable>
                  );
                })}
              </View>

              {/* Interactive 3D Collectible Proof Card Stage */}
              <View style={styles.proofStageWrap}>
                <Animated.View
                  {...panResponder.panHandlers}
                  onLayout={(e) => {
                    setCardLayout({
                      width: e.nativeEvent.layout.width,
                      height: e.nativeEvent.layout.height,
                    });
                  }}
                  style={[
                    styles.proofCard3DContainer,
                    {
                      transform: [
                        { perspective: 900 },
                        { rotateX: rotateXInterpolate },
                        { rotateY: rotateYInterpolate },
                        { scale: cardScaleAnim },
                      ],
                    },
                  ]}
                >
                  {/* Capturable Card Ref */}
                  <View ref={proofCardRef} collapsable={false}>
                    {renderProofCardContent()}
                  </View>

                  {/* Holographic Sheen Overlay */}
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.holoSheenOverlay,
                      {
                        opacity: sheenOpacityAnim,
                        transform: [
                          { translateX: sheenTranslateX },
                          { translateY: sheenTranslateY },
                        ],
                      },
                    ]}
                  >
                    <Svg width={260} height={260} viewBox="0 0 260 260">
                      <Defs>
                        <RadialGradient id="holoSpot" cx="50%" cy="50%" r="50%">
                          <Stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
                          <Stop offset="45%" stopColor="#ffffff" stopOpacity="0.06" />
                          <Stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                        </RadialGradient>
                      </Defs>
                      <Circle cx="130" cy="130" r="130" fill="url(#holoSpot)" />
                    </Svg>
                  </Animated.View>
                </Animated.View>
              </View>

              {/* Quick Customization Toggle Row */}
              <View style={styles.shareCustomizeRow}>
                <View style={styles.tiltHintRow}>
                  <SSDSIcon icon={Move} size={14} color={tokens.colors.textTertiary} />
                  <SSDSText variant="Caption" color="textSecondary" style={styles.tiltHintText}>
                    Move/touch card for 3D sheen
                  </SSDSText>
                </View>

                <SSDSButton
                  variant="text"
                  size="small"
                  leadingIcon={ShieldCheck}
                  onPress={() => setShowVerifiedSeal((prev) => !prev)}
                  accessibilityLabel="Toggle verified seal"
                >
                  Verified seal {showVerifiedSeal ? 'on' : 'off'}
                </SSDSButton>
              </View>

              <SSDSButton
                variant="primary"
                size="large"
                fullWidth
                leadingIcon={Share2}
                disabled={isExportingCard}
                loading={isExportingCard}
                onPress={shareProofCardImage}
                accessibilityLabel="Share Proof Card"
              >
                {isExportingCard ? 'Generating Proof Card...' : 'Share Proof Card'}
              </SSDSButton>

              <View style={styles.shareSecondaryRow}>
                <SSDSButton
                  variant="outline"
                  size="medium"
                  leadingIcon={Download}
                  style={styles.shareSecondaryBtn}
                  onPress={downloadProofCardImage}
                >
                  Save PNG Card
                </SSDSButton>

                <SSDSButton
                  variant="outline"
                  size="medium"
                  leadingIcon={Users}
                  style={styles.shareSecondaryBtn}
                  onPress={postCardToGroup}
                >
                  Post to Group
                </SSDSButton>
              </View>
              </ScrollView>
            </SSDSSurface>
          </Animated.View>
        </View>
      </Modal>

      {/* =================================================================== */}
      {/* CUSTOM SUBJECT TAG INPUT MODAL (CROSS-PLATFORM EQUIVALENT OF prompt)*/}
      {/* =================================================================== */}
      <Modal
        visible={tagModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setTagModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[
            styles.tagModalBackdrop,
            { backgroundColor: darkMode ? 'rgba(0,0,0,0.72)' : 'rgba(17,24,39,0.52)' },
          ]}
        >
          <SSDSCard style={styles.tagModalCard}>
            <SSDSText variant="SectionTitle">
              Add a subject or topic tag
            </SSDSText>
            <SSDSTextInput
              label="Subject or topic"
              value={customTagInput}
              onChangeText={setCustomTagInput}
              placeholder="e.g., Organic Chem"
              maxLength={18}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleAddCustomTag}
            />
            <View style={styles.tagModalActions}>
              <SSDSButton
                variant="outline"
                size="medium"
                onPress={() => {
                  setCustomTagInput('');
                  setTagModalVisible(false);
                }}
              >
                Cancel
              </SSDSButton>
              <SSDSButton
                variant="primary"
                size="medium"
                onPress={handleAddCustomTag}
              >
                Add tag
              </SSDSButton>
            </View>
          </SSDSCard>
        </KeyboardAvoidingView>
      </Modal>
      </View>
    </Shell>
  );
}

// ============================================================================
// Geometry for the screen and the separately themed share-card artwork.
// ============================================================================

const styles = StyleSheet.create({
  safeRoot: {
    flex: 1,
  },
  invalidStateIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },

  topControlsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'android' ? 12 : 6,
    paddingBottom: 8,
    gap: 8,
    zIndex: 20,
  },
  viewport: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  confettiLayer: {
    position: 'absolute',
    top: 40,
    left: 0,
    right: 0,
    height: 176,
    zIndex: 30,
    overflow: 'hidden',
  },
  confettiPiece: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 2,
  },

  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scrollBody: {
    flex: 1,
    zIndex: 10,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 152,
    gap: 16,
  },

  heroSection: {
    alignItems: 'center',
    gap: 8,
  },
  heroOutcome: {
    alignItems: 'center',
    gap: 8,
  },
  heroOutcomeIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  durationCard: {
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    paddingVertical: 16,
  },
  ringWrapper: {
    width: 192,
    height: 192,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenterOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  heroTimeText: {
    marginTop: 2,
  },
  heroPlannedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  heroTitle: {
    maxWidth: 340,
  },
  heroSubtitle: {
    maxWidth: 340,
  },
  sessionMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  creditStatus: {
    width: '100%',
    minHeight: 40,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 10,
  },
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  bentoCard: {
    flexGrow: 1,
    flexBasis: 132,
  },
  bentoTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  bentoProgressTrack: {
    width: '100%',
    height: 6,
    borderRadius: 999,
    marginTop: 8,
    overflow: 'hidden',
  },
  bentoProgressFill: {
    height: '100%',
    borderRadius: 999,
  },
  reflectionCard: {
    gap: 16,
  },
  reflectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  reflectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  autoSavedBadge: {
    opacity: 0.9,
  },
  subjectChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  subjectChip: {
    paddingHorizontal: 12,
    minHeight: 44,
    maxWidth: '100%',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  cardDivider: {
    height: 1,
    width: '100%',
  },
  moodGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  moodBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  moodLabel: {
    textAlign: 'center',
    flexShrink: 1,
  },
  focusQualityTitle: {
    marginBottom: 10,
  },
  aiCard: {
    width: '100%',
  },
  aiRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  aiHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  aiBody: {
    marginTop: 6,
  },

  bottomDock: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 20,
    gap: 10,
  },
  secondaryCtaRow: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryCtaBtn: {
    flex: 1,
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

  // =========================================================================
  // SHARE MODAL & PROOF CARD STUDIO STYLES
  // =========================================================================
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: 12,
  },
  shareSheetMotion: {
    maxHeight: '92%',
  },
  shareSheet: {
    maxHeight: '100%',
    padding: 16,
  },
  shareHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  shareTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  shareTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  shareSubtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  themePillsGrid: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 14,
  },
  themePillBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 6,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
  },
  themePillDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 0.5,
    borderColor: 'rgba(0,0,0,0.12)',
  },
  themePillLabel: {
    fontSize: 11,
    flexShrink: 1,
  },
  proofStageWrap: {
    marginBottom: 14,
  },
  proofCard3DContainer: {
    borderRadius: 22,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.25,
    shadowRadius: 22,
    elevation: 8,
  },
  holoSheenOverlay: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginLeft: -130,
    marginTop: -130,
    width: 260,
    height: 260,
    zIndex: 20,
  },

  // Shared Proof Card Layout
  proofCardBase: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
  },
  proofCardPadding: {
    padding: 20,
    position: 'relative',
  },
  minimalTopBar: {
    height: 6,
    width: '100%',
  },
  proofHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  proofLogoBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  proofBrandName: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  proofBrandSub: {
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 0.8,
    marginTop: 2,
  },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  verifiedPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  proofHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginVertical: 20,
  },
  proofHeroKicker: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.6,
  },
  proofBigTime: {
    fontFamily: FONT_MONO,
    fontSize: 40,
    lineHeight: 44,
    fontWeight: '700',
    letterSpacing: -1,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  proofChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  proofChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  proofChipTextBold: {
    fontSize: 11,
    fontWeight: '700',
  },
  proofChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  miniRingContainer: {
    width: 68,
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniRingCenter: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniRingPercent: {
    fontFamily: FONT_MONO,
    fontSize: 12,
    fontWeight: '800',
  },
  miniRingLabel: {
    fontSize: 8,
    fontWeight: '700',
  },
  streakPanel: {
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  streakPanelLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.7,
    marginBottom: 6,
  },
  streakSquaresRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  streakDayBox: {
    width: 18,
    height: 18,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  streakDayLetter: {
    fontSize: 8,
    fontWeight: '800',
  },
  streakRightMetric: {
    alignItems: 'flex-end',
    paddingLeft: 10,
    borderLeftWidth: 1,
  },
  streakTodayVal: {
    fontFamily: FONT_MONO,
    fontSize: 14,
    fontWeight: '800',
  },
  streakXpVal: {
    fontSize: 10,
    fontWeight: '700',
  },
  proofFooterRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  proofFooterText: {
    fontSize: 10,
    fontWeight: '500',
  },
  proofFooterCode: {
    fontFamily: FONT_MONO,
    fontSize: 10,
    opacity: 0.85,
  },

  // Focus Pass (Receipt Theme) Specific Styles
  receiptCard: {
    backgroundColor: '#FAF7F0',
    borderColor: 'rgba(231, 229, 228, 0.95)',
  },
  receiptTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderBottomColor: '#d6d3d1',
  },
  receiptLogoBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: SLATE[900],
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptBrandTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: SLATE[900],
    letterSpacing: -0.2,
  },
  receiptPassCode: {
    fontFamily: FONT_MONO,
    fontSize: 9,
    color: '#78716c',
    marginTop: 2,
  },
  receiptGoalPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    backgroundColor: SAKHA[100],
    borderWidth: 1,
    borderColor: SAKHA[200],
  },
  receiptGoalText: {
    fontFamily: FONT_MONO,
    fontSize: 10,
    fontWeight: '700',
    color: '#065f46',
  },
  receiptHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
  },
  receiptKicker: {
    fontFamily: FONT_MONO,
    fontSize: 10,
    letterSpacing: 1.5,
    color: '#78716c',
  },
  receiptBigTime: {
    fontFamily: FONT_MONO,
    fontSize: 38,
    lineHeight: 42,
    fontWeight: '700',
    color: SLATE[900],
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  receiptChip: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: 'rgba(231, 229, 228, 0.75)',
  },
  receiptChipDivider: {
    width: 1,
    height: 14,
    backgroundColor: '#a8a29e',
    marginHorizontal: 2,
  },
  receiptChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: SLATE[800],
    flexShrink: 1,
  },
  receiptStamp: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: 'rgba(5, 150, 105, 0.72)',
    backgroundColor: 'rgba(236, 253, 245, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-12deg' }],
  },
  receiptStampTop: {
    fontFamily: FONT_MONO,
    fontSize: 8,
    fontWeight: '800',
    color: SAKHA[700],
    letterSpacing: 0.6,
  },
  receiptStampCheck: {
    fontSize: 12,
    color: SAKHA[700],
    marginVertical: 1,
  },
  receiptStampDate: {
    fontFamily: FONT_MONO,
    fontSize: 7,
    fontWeight: '700',
    color: SAKHA[700],
  },
  perforationWrap: {
    position: 'relative',
    justifyContent: 'center',
    height: 18,
    marginHorizontal: -20,
    marginVertical: 2,
  },
  perforationLine: {
    marginHorizontal: 18,
    borderTopWidth: 2,
    borderStyle: 'dashed',
    borderTopColor: 'rgba(214, 211, 209, 0.95)',
  },
  ticketNotchLeft: {
    position: 'absolute',
    left: -9,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderRightWidth: 1,
  },
  ticketNotchRight: {
    position: 'absolute',
    right: -9,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderLeftWidth: 1,
  },
  receiptStatsGrid: {
    flexDirection: 'row',
    paddingTop: 10,
    gap: 8,
  },
  receiptStatIconValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  receiptStatLabel: {
    fontFamily: FONT_MONO,
    fontSize: 9,
    color: '#a8a29e',
  },
  receiptStatValue: {
    fontFamily: FONT_MONO,
    fontSize: 12,
    fontWeight: '700',
    color: SLATE[900],
    marginTop: 2,
  },
  receiptBarcodeRow: {
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(231, 229, 228, 0.85)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  barcodeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 20,
    opacity: 0.78,
  },
  barcodeBar: {
    height: '100%',
    backgroundColor: SLATE[900],
  },
  receiptTimestamp: {
    fontFamily: FONT_MONO,
    fontSize: 9,
    color: '#78716c',
  },

  // Share Modal Customization & Actions
  shareCustomizeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingHorizontal: 4,
    marginBottom: 14,
    gap: 8,
  },
  tiltHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tiltHintText: {
    fontSize: 11,
    fontWeight: '500',
  },
  shareSecondaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 8,
  },
  shareSecondaryBtn: {
    flex: 1,
    minWidth: 140,
  },

  // Custom Tag Prompt Modal
  tagModalBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  tagModalCard: {
    width: '100%',
    maxWidth: 340,
    padding: 18,
    gap: 12,
  },
  tagModalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  proofChipContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  streakPanelTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});
