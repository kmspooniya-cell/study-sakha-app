import Ionicons from '@expo/vector-icons/Ionicons';
import { NavigationContext } from '@react-navigation/native';
import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Txt } from './ui';
import type { PlannerScheduleItem, PlannerTask } from '../lib/store';
import { useStore } from '../lib/store';
import {
  getPlannerScheduleOccurrence,
  getPlannerScheduleOccurrences,
  getFocusScheduleItems,
  PlannerScheduleOccurrence,
} from '../lib/planner';
import {
  calculateScheduleFocusDuration,
  FOCUS_DURATION_PRESETS,
  isFocusDurationPreset,
  MIN_FOCUS_DURATION_MINUTES,
  PREDEFINED_FOCUS_ACTIVITIES,
  validateCustomFocusDuration,
} from '../lib/focusSetup';
import { spacing, useTheme } from '../lib/theme';
import { getPreferredSubjectOptions, normalizeSubjectList } from '../lib/subjectRegistry';

export type FocusSessionMode = 'timer' | 'stopwatch' | 'pomodoro';
export type FocusSessionSelection = 'schedule' | 'manual' | null;
export type FocusSessionTagType = 'subject' | 'activity';
export type FocusLockSessionConfig = {
  /** A request to use the Android blocker; web always remains timer-only. */
  enabled: boolean;
  profileId?: string;
  selectedAppIds?: string[];
  strategy?: 'block' | 'allow';
  strictLevel?: number;
  syncPomodoro?: boolean;
};
export type FocusSessionSetup = {
  /** Assigned by the unified coordinator immediately before the session starts. */
  sessionId?: string;
  mode: FocusSessionMode;
  durationMinutes: number;
  pomodoro?: {
    focusMinutes: number;
    breakMinutes: number;
    rounds: number;
  };
  selection: FocusSessionSelection;
  tag: string;
  tagType?: FocusSessionTagType;
  task: PlannerTask | PlannerScheduleItem | null;
  scheduleOccurrenceId?: string;
  startInBreak?: boolean;
  focusLock?: FocusLockSessionConfig;
};

type SetupSubView = 'setup' | 'schedule' | 'tag';
type TagModalTab = 'subject' | 'activity';
type ScheduleTabStatus = 'upcoming' | 'missed' | 'completed';

function toLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getSetupTaskTitle(task: PlannerTask | PlannerScheduleItem): string {
  return 'label' in task ? task.label : task.title;
}

function getSetupTaskMeta(task: PlannerTask | PlannerScheduleItem): string {
  if ('label' in task) return `${task.category} · ${task.targetDate}`;
  const date = task.date || task.fromDate || '';
  const time = task.startTime || task.time;
  const subject = task.subject || task.category;
  return [subject, date, time].filter(Boolean).join(' · ');
}

function getTaskOccurrenceDate(
  task: PlannerTask | PlannerScheduleItem,
  scheduleOccurrenceId: string | undefined,
  fallbackDate: string,
): string {
  if (scheduleOccurrenceId) {
    const separator = scheduleOccurrenceId.lastIndexOf('::');
    if (separator !== -1) {
      const parsedDate = scheduleOccurrenceId.slice(separator + 2);
      if (/^\d{4}-\d{2}-\d{2}$/.test(parsedDate)) return parsedDate;
    }
  }
  if ('label' in task) return task.targetDate || fallbackDate;
  return task.date || task.fromDate || fallbackDate;
}

function formatPlanDuration(seconds: number | null) {
  if (seconds === null) return 'No planned time';
  const minutes = Math.round(seconds / 60);
  if (minutes <= 0) return '0m';
  return minutes >= 60
    ? `${Math.floor(minutes / 60)}h ${minutes % 60 ? `${minutes % 60}m` : ''}`.trim()
    : `${minutes}m`;
}

function SchedulePlanList({
  occurrences,
  search,
  status,
  selectedOccurrenceId,
  surfaceBg,
  colors,
  isDark,
  onSelect,
  onLaunch,
}: {
  occurrences: PlannerScheduleOccurrence[];
  search: string;
  status: ScheduleTabStatus;
  selectedOccurrenceId: string | null;
  surfaceBg: string;
  colors: ReturnType<typeof useTheme>['colors'];
  isDark: boolean;
  onSelect: (occurrence: PlannerScheduleOccurrence) => void;
  onLaunch: (occurrence: PlannerScheduleOccurrence) => void;
}) {
  const query = search.trim().toLowerCase();
  const filtered = useMemo(
    () => occurrences
      .filter((occurrence) => {
        if (occurrence.status !== status) return false;
        const item = occurrence.item;
        if (!query) return true;
        return [
          item.title,
          item.subject,
          item.category,
          item.taskType,
          item.examType,
          item.activityType,
          item.startTime,
          item.time,
          item.endTime,
          occurrence.date,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query));
      })
      .sort((a, b) => a.date.localeCompare(b.date)),
    [occurrences, query, status],
  );

  if (filtered.length === 0) {
    const emptyTitle = status === 'missed'
      ? 'No missed plans'
      : status === 'completed'
        ? 'No completed plans'
        : 'No upcoming plans';
    const emptyMessage = status === 'missed'
      ? 'You’re all caught up with past plans.'
      : status === 'completed'
        ? 'Completed plans will appear here.'
        : 'Add a plan in Study Planner to see it here.';
    return (
      <View style={styles.scheduleEmptyState}>
        <Ionicons name="calendar-outline" size={24} color={colors.textMuted} />
        <Txt color={colors.text} size={14} weight="700">{emptyTitle}</Txt>
        <Txt color={colors.textMuted} size={12}>{emptyMessage}</Txt>
      </View>
    );
  }

  return (
    <FlatList
      data={filtered}
      keyExtractor={(occurrence) => occurrence.id}
      style={styles.subScrollArea}
      contentContainerStyle={styles.planListContent}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      renderItem={({ item: occurrence }) => {
        const { item } = occurrence;
        const selected = selectedOccurrenceId === occurrence.id;
        const time = item.startTime || item.time;
        const subject = item.subject || item.category;
        const summary = calculateScheduleFocusDuration(occurrence);
        const duration = formatPlanDuration(summary.plannedSeconds);
        const actual = formatPlanDuration(summary.actualFocusedSeconds);
        const remainingText = summary.remainingSeconds === null
          ? null
          : summary.remainingSeconds === 0
            ? '0m left'
            : `${formatPlanDuration(summary.remainingSeconds)} left`;
        const pct = Math.max(0, Math.min(100, occurrence.progressPercent));
        const isCompleted = summary.isTaskComplete || status === 'completed';
        return (
          <Pressable
            key={occurrence.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onSelect(occurrence)}
            style={[styles.planCard, { backgroundColor: surfaceBg, borderColor: selected ? (colors.blue ?? '#1B6350') : colors.border }]}
          >
            <View style={styles.planTopRow}>
              <View style={[styles.subjectBadge, { backgroundColor: isCompleted ? `${colors.blue}18` : (isDark ? 'rgba(38,137,111,0.16)' : '#EBF5F1') }]}>
                <Text style={[styles.subjectBadgeText, { color: isCompleted ? colors.textMuted : (isDark ? '#26896F' : '#1B6350') }]}>{subject || 'Study'}</Text>
              </View>
              <Text style={[styles.planTimeChip, { color: colors.textMuted }]}>🕒 {occurrence.date}{time ? ` · ${time}` : ''}</Text>
            </View>
            <View style={styles.planMainRow}>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={2} style={[styles.planTopic, { color: colors.text }]}>{item.title}</Text>
                <Text style={[styles.planDateSub, { color: colors.textMuted }]}>Planned {duration} · Focused {actual}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => onLaunch(occurrence)}
                style={[styles.planStartBtn, { backgroundColor: isCompleted ? surfaceBg : (isDark ? '#26896F' : '#1B6350'), borderWidth: isCompleted ? 1 : 0, borderColor: isDark ? '#26896F' : '#1B6350' }]}
              >
                <Text style={[styles.planStartBtnText, { color: isCompleted ? (isDark ? '#26896F' : '#1B6350') : '#FFFFFF' }]}>▶ {isCompleted ? 'Restart' : 'Start'}</Text>
              </Pressable>
            </View>
            <View style={styles.planProgressWrap}>
              <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
                <View style={[styles.progressFill, { width: `${Math.max(pct, 4)}%`, backgroundColor: isCompleted ? (isDark ? '#26896F' : '#1B6350') : (colors.blue ?? '#1B6350') }]} />
              </View>
              <View style={styles.planStatsMeta}>
                <Text style={[styles.planMetaText, { color: colors.textMuted }]}>{remainingText ?? 'No remaining time'}</Text>
                <Text style={[styles.planMetaText, { color: colors.textMuted }]}>{pct}% done</Text>
              </View>
            </View>
          </Pressable>
        );
      }}
    />
  );
}

function SchedulePriorityCard({
  isActive,
  isDark,
  colors,
  onPress,
}: {
  isActive: boolean;
  isDark: boolean;
  colors: ReturnType<typeof useTheme>['colors'];
  onPress: () => void;
}) {
  const [boxSize, setBoxSize] = useState({ width: 0, height: 0 });
  const orbit = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const sheen = useRef(new Animated.Value(0)).current;
  const ping = useRef(new Animated.Value(0)).current;
  const AnimatedRect = useMemo(() => Animated.createAnimatedComponent(Rect), []);
  const emerald = isDark ? '#26896F' : '#1B6350';
  const soft = isDark ? 'rgba(38,137,111,0.16)' : '#EBF5F1';
  const border = isDark ? 'rgba(38,137,111,0.35)' : '#C5E2D7';

  useEffect(() => {
    if (isActive) {
      orbit.stopAnimation();
      pulse.stopAnimation();
      sheen.stopAnimation();
      ping.stopAnimation();
      return;
    }
    orbit.setValue(0);
    pulse.setValue(0);
    sheen.setValue(0);
    ping.setValue(0);
    const orbitLoop = Animated.loop(Animated.timing(orbit, { toValue: 1, duration: 3800, easing: Easing.linear, useNativeDriver: false }));
    const pulseLoop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
      Animated.timing(pulse, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
    ]));
    const sheenLoop = Animated.loop(Animated.sequence([
      Animated.delay(2400),
      Animated.timing(sheen, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(sheen, { toValue: 0, duration: 0, useNativeDriver: true }),
    ]));
    const pingLoop = Animated.loop(Animated.sequence([
      Animated.timing(ping, { toValue: 1, duration: 1800, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.delay(400),
      Animated.timing(ping, { toValue: 0, duration: 0, useNativeDriver: true }),
    ]));
    orbitLoop.start();
    pulseLoop.start();
    sheenLoop.start();
    pingLoop.start();
    return () => {
      orbitLoop.stop();
      pulseLoop.stop();
      sheenLoop.stop();
      pingLoop.stop();
    };
  }, [isActive, orbit, pulse, sheen, ping]);

  const inset = 1;
  const rectW = Math.max(0, boxSize.width - inset * 2);
  const rectH = Math.max(0, boxSize.height - inset * 2);
  const perimeter = 2 * (rectW - 29) + 2 * (rectH - 29) + 2 * Math.PI * 14.5;
  const beamLength = Math.max(48, perimeter * 0.22);
  const orbitOffset = orbit.interpolate({ inputRange: [0, 1], outputRange: [0, -perimeter] });
  const pulseBorder = pulse.interpolate({ inputRange: [0, 1], outputRange: [border, emerald] });
  const sheenX = sheen.interpolate({ inputRange: [0, 1], outputRange: [-140, Math.max(220, boxSize.width + 100)] });
  const pingScale = ping.interpolate({ inputRange: [0, 1], outputRange: [0.85, 2.2] });
  const pingOpacity = ping.interpolate({ inputRange: [0, 0.75, 1], outputRange: [0.85, 0.15, 0] });

  return (
    <Pressable onPress={onPress} onLayout={(event) => setBoxSize(event.nativeEvent.layout)} style={styles.halfCardSlot}>
      {({ pressed }) => (
        <Animated.View style={[styles.taskCard, { backgroundColor: isActive ? soft : (isDark ? '#1B2622' : '#F4F7F6'), borderColor: isActive ? emerald : pulseBorder, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
          {!isActive ? (
            <>
              <View pointerEvents="none" style={styles.sheenClipLayer}>
                <Animated.View style={[styles.sheenBeam, { backgroundColor: isDark ? 'rgba(52,160,131,0.22)' : 'rgba(255,255,255,0.55)', transform: [{ translateX: sheenX }, { skewX: '-18deg' }] }]} />
              </View>
              {boxSize.width > 0 && boxSize.height > 0 ? (
                <View pointerEvents="none" style={styles.orbitOverlay}>
                  <Svg width={boxSize.width} height={boxSize.height}>
                    <Defs>
                      <LinearGradient id="scheduleOrbitGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <Stop offset="0%" stopColor={isDark ? 'rgba(52,160,131,0.2)' : 'rgba(27,99,80,0.15)'} />
                        <Stop offset="60%" stopColor={isDark ? 'rgba(52,211,153,0.85)' : 'rgba(27,99,80,0.85)'} />
                        <Stop offset="100%" stopColor={isDark ? '#6EE7B7' : '#2FA384'} />
                      </LinearGradient>
                    </Defs>
                    <AnimatedRect x={inset} y={inset} width={rectW} height={rectH} rx={14.5} ry={14.5} fill="none" stroke={isDark ? '#6EE7B7' : '#2FA384'} strokeOpacity={0.28} strokeWidth={3.6} strokeLinecap="round" strokeDasharray={`${beamLength} ${Math.max(1, perimeter - beamLength)}`} strokeDashoffset={orbitOffset} />
                    <AnimatedRect x={inset} y={inset} width={rectW} height={rectH} rx={14.5} ry={14.5} fill="none" stroke="url(#scheduleOrbitGrad)" strokeWidth={2} strokeLinecap="round" strokeDasharray={`${beamLength} ${Math.max(1, perimeter - beamLength)}`} strokeDashoffset={orbitOffset} />
                  </Svg>
                </View>
              ) : null}
              <View pointerEvents="none" style={styles.scheduleDotWrap}>
                <Animated.View style={[styles.scheduleDotPing, { borderColor: emerald, opacity: pingOpacity, transform: [{ scale: pingScale }] }]} />
                <View style={[styles.scheduleDotCore, { backgroundColor: emerald }]} />
              </View>
            </>
          ) : null}
          <View style={[styles.taskIconBox, { backgroundColor: soft }]}>
            <Ionicons name="calendar-outline" size={18} color={emerald} />
          </View>
          <View style={styles.taskCardTextWrap}>
            <Text numberOfLines={1} style={[styles.taskCardTitle, { color: colors.text }]}>From Schedule</Text>
          </View>
        </Animated.View>
      )}
    </Pressable>
  );
}

type Props = {
  visible: boolean;
  value: FocusSessionSetup;
  onChange: (value: FocusSessionSetup) => void;
  onClose: () => void;
  onContinue: (value: FocusSessionSetup) => void;
  onOpenSubjectPreferences?: () => void;
};

export function FocusSessionSetupModal({
  visible,
  value,
  onChange,
  onClose,
  onContinue,
  onOpenSubjectPreferences,
}: Props) {
  const { colors, scheme } = useTheme();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { state, dispatch, streak } = useStore();
  const navigation = useContext(NavigationContext);
  const [subView, setSubView] = useState<SetupSubView>('setup');
  const [scheduleStatusTab, setScheduleStatusTab] = useState<ScheduleTabStatus>('upcoming');
  const [tagTab, setTagTab] = useState<TagModalTab>('subject');
  const [draftSubject, setDraftSubject] = useState('');
  const [draftActivity, setDraftActivity] = useState('');
  const [customTagInput, setCustomTagInput] = useState('');
  const [scheduleSearch, setScheduleSearch] = useState('');
  const [tagSearch, setTagSearch] = useState('');
  const [customActive, setCustomActive] = useState(
    () => value.selection === 'schedule' || !isFocusDurationPreset(value.durationMinutes),
  );
  const [customDurationText, setCustomDurationText] = useState(
    () => ((value.selection === 'schedule' || !isFocusDurationPreset(value.durationMinutes)) && value.durationMinutes > 0
      ? String(value.durationMinutes)
      : ''),
  );
  const customInputRef = useRef<TextInput | null>(null);
  const pomoFocusInputRef = useRef<TextInput | null>(null);
  const [pomoFocus, setPomoFocus] = useState(() => value.pomodoro?.focusMinutes ?? 25);
  const [pomoBreak, setPomoBreak] = useState(() => value.pomodoro?.breakMinutes ?? 5);
  const [pomoFocusText, setPomoFocusText] = useState(() => String(value.pomodoro?.focusMinutes ?? 25));
  const [pomoBreakText, setPomoBreakText] = useState(() => String(value.pomodoro?.breakMinutes ?? 5));
  const [pomoRounds, setPomoRounds] = useState(() => value.pomodoro?.rounds ?? 4);
  const [segmentWidth, setSegmentWidth] = useState(0);
  const segmentAnim = useRef(new Animated.Value(value.mode === 'pomodoro' ? 1 : 0)).current;
  const sheetTranslateY = useRef(new Animated.Value(0)).current;
  const scrimOpacity = useRef(new Animated.Value(0)).current;
  const viewSlideX = useRef(new Animated.Value(0)).current;
  const viewFade = useRef(new Animated.Value(1)).current;
  const wasVisibleRef = useRef(false);
  const closingRef = useRef(false);

  const isDark = scheme === 'dark';
  const surfaceBg = isDark ? '#18191C' : colors.surface;
  const surfaceAltBg = isDark ? '#202225' : colors.surfaceAlt;
  const dangerColor = colors.danger ?? '#EF4444';
  const warningColor = colors.warning ?? '#F59E0B';
  const overlayBg = colors.overlay ?? 'rgba(0,0,0,0.6)';

  useEffect(() => {
    const justOpened = visible && !wasVisibleRef.current;
    wasVisibleRef.current = visible;
    if (!visible) {
      closingRef.current = false;
      return;
    }
    if (justOpened) {
      closingRef.current = false;
      navigateSubView('setup');
      const shouldUseCustom = value.selection === 'schedule' || !isFocusDurationPreset(value.durationMinutes);
      setCustomActive(shouldUseCustom);
      setCustomDurationText(
        shouldUseCustom && value.durationMinutes >= 0 ? String(value.durationMinutes) : '',
      );
      setPomoFocus(value.pomodoro?.focusMinutes ?? 25);
      setPomoBreak(value.pomodoro?.breakMinutes ?? 5);
      setPomoFocusText(String(value.pomodoro?.focusMinutes ?? 25));
      setPomoBreakText(String(value.pomodoro?.breakMinutes ?? 5));
      setPomoRounds(value.pomodoro?.rounds ?? 4);
      scrimOpacity.setValue(0);
      sheetTranslateY.setValue(30);
      Animated.parallel([
        Animated.timing(scrimOpacity, { toValue: 1, duration: 260, easing: Easing.out(Easing.ease), useNativeDriver: true }),
        Animated.timing(sheetTranslateY, { toValue: 0, duration: 340, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ]).start();
    }
  }, [value.durationMinutes, value.selection, visible]);

  const close = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    Keyboard.dismiss();
    navigateSubView('setup');
    Animated.parallel([
      Animated.timing(scrimOpacity, { toValue: 0, duration: 220, easing: Easing.in(Easing.ease), useNativeDriver: true }),
      Animated.timing(sheetTranslateY, { toValue: 30, duration: 260, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) onClose();
    });
  };

  const handleRequestClose = () => {
    if (subView !== 'setup') {
      Keyboard.dismiss();
      navigateSubView('setup');
      return;
    }
    close();
  };

  const update = (patch: Partial<FocusSessionSetup>) => onChange({ ...value, ...patch });

  const todayKey = toLocalDateKey(new Date());
  const selectedScheduleSummary = useMemo(() => {
    if (value.selection !== 'schedule' || !value.task || !('title' in value.task)) return null;
    const occurrenceDate = getTaskOccurrenceDate(value.task, value.scheduleOccurrenceId, todayKey);
    const occurrence = getPlannerScheduleOccurrence(state, value.task, occurrenceDate, todayKey);
    return calculateScheduleFocusDuration(occurrence);
  }, [state, todayKey, value.scheduleOccurrenceId, value.selection, value.task]);

  const customValidation = useMemo(
    () => validateCustomFocusDuration(customDurationText),
    [customDurationText],
  );

  const isDurationRequired = value.mode !== 'stopwatch';
  const isDurationValid = !isDurationRequired || (
    customActive
      ? customValidation.valid && value.durationMinutes === customValidation.minutes
      : Number.isInteger(value.durationMinutes) &&
        value.durationMinutes >= MIN_FOCUS_DURATION_MINUTES
  );

  const handleSelectPreset = (minutes: number) => {
    Keyboard.dismiss();
    setCustomActive(false);
    setCustomDurationText('');
    update({ durationMinutes: minutes });
  };

  const handlePressCustom = () => {
    setCustomActive(true);
    if (!customDurationText.trim() && !isFocusDurationPreset(value.durationMinutes) && value.durationMinutes > 0) {
      setCustomDurationText(String(value.durationMinutes));
    }
    setTimeout(() => customInputRef.current?.focus(), 20);
  };

  const handleChangeCustomDuration = (rawText: string) => {
    setCustomActive(true);
    setCustomDurationText(rawText);
    const result = validateCustomFocusDuration(rawText);
    if (result.valid) {
      update({ durationMinutes: result.minutes });
    }
  };

  const handleSelectOccurrence = (occurrence: PlannerScheduleOccurrence) => {
    const summary = calculateScheduleFocusDuration(occurrence);
    const taskSubject = occurrence.item.subject?.trim();
    const subjectTag = taskSubject || occurrence.item.category || 'Study';
    const tagType: FocusSessionTagType = 'subject';
    const nextDuration = summary.remainingMinutes ?? 0;
    setCustomActive(true);
    setCustomDurationText(summary.remainingMinutes === null ? '' : String(summary.remainingMinutes));

    update({
      task: occurrence.item,
      scheduleOccurrenceId: occurrence.id,
      selection: 'schedule',
      tag: subjectTag,
      tagType,
      durationMinutes: nextDuration,
    });
    setSubView('setup');
  };

  const preferredSubjectOptions = useMemo(
    () => getPreferredSubjectOptions(
      state.settings?.preferredSubjects ?? [],
      state.settings?.customSubjectPackages ?? [],
    ),
    [state.settings?.customSubjectPackages, state.settings?.preferredSubjects],
  );

  const activityOptions = useMemo(
    () => normalizeSubjectList([
      ...PREDEFINED_FOCUS_ACTIVITIES,
      ...(state.settings?.customActivities ?? []),
    ]),
    [state.settings?.customActivities],
  );

  const openTagManually = () => {
    const isManual = value.selection === 'manual';
    const currentType: TagModalTab = isManual && value.tagType === 'activity' ? 'activity' : 'subject';
    setTagTab(currentType);
    setDraftSubject(isManual && currentType === 'subject' ? value.tag : '');
    setDraftActivity(isManual && currentType === 'activity' ? value.tag : '');
    setCustomTagInput('');
    setTagSearch('');
    navigateSubView('tag');
  };

  const handleConfirmTag = () => {
    Keyboard.dismiss();
    if (draftActivity) {
      update({
        tag: draftActivity,
        tagType: 'activity',
        selection: 'manual',
        task: null,
        scheduleOccurrenceId: undefined,
      });
    } else if (draftSubject) {
      update({
        tag: draftSubject,
        tagType: 'subject',
        selection: 'manual',
        task: null,
        scheduleOccurrenceId: undefined,
      });
    }
    setCustomTagInput('');
    setSubView('setup');
  };

  const handleAddCustomActivity = () => {
    const clean = customTagInput.trim();
    if (!clean) return;
    const existingMatch = activityOptions.find(
      (item) => item.toLowerCase() === clean.toLowerCase(),
    );
    const resolved = existingMatch ?? clean;
    if (!existingMatch) {
      const nextCustom = normalizeSubjectList([...(state.settings?.customActivities ?? []), clean]);
      dispatch({ type: 'settings', patch: { customActivities: nextCustom } });
    }
    setDraftActivity(resolved);
    setDraftSubject('');
    setCustomTagInput('');
    Keyboard.dismiss();
  };

  const handleOpenSubjectPreferences = () => {
    close();
    if (onOpenSubjectPreferences) {
      onOpenSubjectPreferences();
      return;
    }
    navigation?.navigate({ name: 'Settings', params: { openDetail: 'preferred_subjects' } } as never);
  };

  const handleContinuePress = () => {
    if (!isDurationValid) return;
    Keyboard.dismiss();
    const sessionSetup: FocusSessionSetup = value.mode === 'pomodoro'
      ? {
          ...value,
          durationMinutes: pomoFocus * pomoRounds,
          pomodoro: { focusMinutes: pomoFocus, breakMinutes: pomoBreak, rounds: pomoRounds },
        }
      : { ...value };
    delete sessionSetup.focusLock;
    onContinue(sessionSetup);
  };

  const navigateSubView = (next: SetupSubView) => {
    const enteringSub = next !== 'setup';
    viewSlideX.setValue(enteringSub ? 18 : -18);
    viewFade.setValue(0);
    setSubView(next);
    Animated.parallel([
      Animated.timing(viewSlideX, { toValue: 0, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(viewFade, { toValue: 1, duration: 220, useNativeDriver: true }),
    ]).start();
  };

  const openSchedule = () => {
    setScheduleStatusTab('upcoming');
    setScheduleSearch('');
    navigateSubView('schedule');
  };

  const handleBackdropPress = () => {
    if (subView !== 'setup') {
      Keyboard.dismiss();
      navigateSubView('setup');
      return;
    }
    close();
  };

  const activePomoPreset = pomoFocus === 25 && pomoBreak === 5
    ? 'classic'
    : pomoFocus === 50 && pomoBreak === 10
      ? 'deep'
      : 'custom';
  const totalPomoStudy = pomoFocus * pomoRounds;
  const totalPomoBreaks = pomoBreak * Math.max(0, pomoRounds - 1);
  const totalPomoSession = totalPomoStudy + totalPomoBreaks;
  const pomoRatio = pomoFocus / Math.max(1, pomoBreak);
  const paceLabel = pomoRatio > 6.5
    ? `Intense Sprint`
    : pomoRatio < 3.5
      ? `Gentle Pace`
      : `Balanced Flow`;

  const allScheduleOccurrences = useMemo(() => {
    const focusScheduleItems = getFocusScheduleItems(state);
    if (
      !visible ||
      focusScheduleItems.length === 0
    ) return [];
    const dates = focusScheduleItems
      .flatMap((item) => [item.date, item.fromDate, item.rangeFrom])
      .filter((date): date is string => Boolean(date));
    const sortedDates = dates.sort();
    const earliestDate = sortedDates[0] ?? todayKey;
    const latestDate = sortedDates[sortedDates.length - 1] ?? todayKey;
    const rangeStart = new Date(`${earliestDate}T00:00:00`);
    const rangeEnd = new Date(`${todayKey}T00:00:00`);
    rangeEnd.setDate(rangeEnd.getDate() + 365);
    const latestScheduledDate = new Date(`${latestDate}T00:00:00`);
    if (!Number.isNaN(latestScheduledDate.getTime()) && latestScheduledDate > rangeEnd) {
      rangeEnd.setTime(latestScheduledDate.getTime());
    }
    return getPlannerScheduleOccurrences(
      { ...state, plannerScheduleItems: focusScheduleItems },
      toLocalDateKey(rangeStart),
      toLocalDateKey(rangeEnd),
      todayKey,
    );
  }, [state, todayKey]);
  const scheduleCounts = useMemo(() => ({
    upcoming: allScheduleOccurrences.filter((item) => item.status === 'upcoming').length,
    missed: allScheduleOccurrences.filter((item) => item.status === 'missed').length,
    completed: allScheduleOccurrences.filter((item) => item.status === 'completed').length,
  }), [allScheduleOccurrences]);

  const handleLaunchOccurrence = (occurrence: PlannerScheduleOccurrence) => {
    const summary = calculateScheduleFocusDuration(occurrence);
    const taskSubject = occurrence.item.subject?.trim();
    const subjectTag = taskSubject || occurrence.item.category || 'Study';
    const nextDuration = summary.remainingMinutes ?? 1;
    const setup: FocusSessionSetup = value.mode === 'pomodoro'
      ? {
          ...value,
          task: occurrence.item,
          scheduleOccurrenceId: occurrence.id,
          selection: 'schedule',
          tag: subjectTag,
          tagType: 'subject',
          durationMinutes: pomoFocus * pomoRounds,
          pomodoro: { focusMinutes: pomoFocus, breakMinutes: pomoBreak, rounds: pomoRounds },
        }
      : {
          ...value,
          task: occurrence.item,
          scheduleOccurrenceId: occurrence.id,
          selection: 'schedule',
          tag: subjectTag,
          tagType: 'subject',
          durationMinutes: nextDuration,
        };
    delete setup.focusLock;
    onContinue(setup);
  };

  const usableHeight = Math.max(0, height - insets.top - insets.bottom);
  const showZeroCompleteBanner = Boolean(
    selectedScheduleSummary?.plannedSeconds &&
    selectedScheduleSummary.isTaskComplete &&
    (value.durationMinutes === 0 || (customActive && customDurationText.trim() === '0')),
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleRequestClose}
    >
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardRoot}>
        <View style={[styles.bottomSheetBackdrop, { backgroundColor: overlayBg, paddingTop: insets.top }]}>
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? 'rgba(5,10,8,0.62)' : 'rgba(14,24,21,0.46)', opacity: scrimOpacity }]} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close focus session setup backdrop"
            style={StyleSheet.absoluteFill}
            onPress={handleBackdropPress}
          />
          <Animated.View
            style={[
              styles.bottomSheetCard,
              {
                maxHeight: usableHeight * 0.92,
                paddingBottom: Math.max(24, insets.bottom + 16),
                backgroundColor: surfaceBg,
                borderColor: colors.border,
                transform: [{ translateY: sheetTranslateY }],
              },
            ]}
          >
            <View style={styles.sheetHandleBar} />

            {subView === 'setup' ? (
              <>
                <View style={styles.sheetHeaderRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={[styles.headerIcon, { backgroundColor: isDark ? 'rgba(38,137,111,0.16)' : '#EBF5F1' }]}>
                      <Ionicons name="timer-outline" size={20} color={isDark ? '#26896F' : '#1B6350'} />
                    </View>
                    <View>
                      <Txt color={colors.text} size={18} weight="800">Focus Session</Txt>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                        <View style={[styles.liveDot, { backgroundColor: isDark ? '#26896F' : '#1B6350' }]} />
                        <Txt color={colors.textMuted} size={11.5} numberOfLines={1}>
                          {value.mode === 'timer'
                            ? `Ends at ${new Date(Date.now() + value.durationMinutes * 60000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • Keep ${Math.max(0, streak ?? 0)}-day streak`
                            : `1st break at ${new Date(Date.now() + pomoFocus * 60000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • ${pomoFocus}m / ${pomoBreak}m`}
                        </Txt>
                      </View>
                    </View>
                  </View>
                  <Pressable
                    onPress={close}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Close focus session setup"
                  >
                    <Ionicons name="close" size={20} color={colors.textMuted} />
                  </Pressable>
                </View>

                <ScrollView
                  style={styles.setupScroll}
                  contentContainerStyle={styles.setupScrollContent}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  <View
                    onLayout={(event) => setSegmentWidth(event.nativeEvent.layout.width)}
                    style={[styles.modeTabsRow, { backgroundColor: surfaceAltBg, marginBottom: 16 }]}
                  >
                    {segmentWidth > 0 ? (
                      <Animated.View
                        pointerEvents="none"
                        style={[
                          styles.segmentSlider,
                          {
                            width: (segmentWidth - 8) / 2,
                            backgroundColor: isDark ? '#23332D' : '#FFFFFF',
                            transform: [{
                              translateX: segmentAnim.interpolate({
                                inputRange: [0, 1],
                                outputRange: [0, (segmentWidth - 8) / 2],
                              }),
                            }],
                          },
                        ]}
                      />
                    ) : null}
                    {(['timer', 'pomodoro'] as const).map((mode) => (
                      <Pressable
                        key={mode}
                        onPress={() => {
                          update({ mode });
                          Animated.spring(segmentAnim, {
                            toValue: mode === 'timer' ? 0 : 1,
                            tension: 120,
                            friction: 14,
                            useNativeDriver: true,
                          }).start();
                        }}
                        style={styles.modeTabItem}
                      >
                        <Ionicons
                          name={mode === 'timer' ? 'time-outline' : 'timer-outline'}
                          size={14}
                          color={value.mode === mode ? (isDark ? '#26896F' : '#1B6350') : colors.textMuted}
                        />
                        <Txt
                          color={value.mode === mode ? colors.text : colors.textMuted}
                          size={13}
                          weight={value.mode === mode ? '800' : '600'}
                        >
                          {mode === 'timer' ? 'Timer' : 'Pomodoro'}
                        </Txt>
                      </Pressable>
                    ))}
                  </View>

                  <View style={styles.sectionHead}>
                    <Txt color={colors.textMuted} size={11.5} weight="700">SUBJECT OR TASK</Txt>
                    <View style={[styles.sectionPill, { backgroundColor: surfaceAltBg }]}>
                      <Txt color={colors.textMuted} size={11} weight="700">Optional</Txt>
                    </View>
                  </View>
                  <View style={styles.twoColRow}>
                    <SchedulePriorityCard isActive={value.selection === 'schedule'} isDark={isDark} colors={colors} onPress={openSchedule} />
                    <Pressable onPress={openTagManually} style={styles.halfCardSlot}>
                      {({ pressed }) => (
                        <View style={[styles.taskCard, { backgroundColor: value.selection === 'manual' ? (isDark ? 'rgba(38,137,111,0.16)' : '#EBF5F1') : surfaceAltBg, borderColor: value.selection === 'manual' ? (isDark ? '#26896F' : '#1B6350') : colors.border, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
                          <View style={[styles.taskIconBox, { backgroundColor: isDark ? 'rgba(240,163,77,0.14)' : '#FEF5EB' }]}>
                            <Ionicons name="pricetag-outline" size={18} color={isDark ? '#F0A34D' : '#D9822B'} />
                          </View>
                          <View style={styles.taskCardTextWrap}>
                            <Text numberOfLines={1} style={[styles.taskCardTitle, { color: colors.text }]}>Tag Manually</Text>
                            <Text numberOfLines={1} style={[styles.taskCardSub, { color: colors.textMuted }]}>Subject / Activity ›</Text>
                          </View>
                        </View>
                      )}
                    </Pressable>
                  </View>

                  {value.selection === 'schedule' && value.task ? (
                    <View style={[styles.selectedScheduleCard, { backgroundColor: surfaceAltBg, borderColor: colors.border }]}>
                      <View style={{ flex: 1 }}>
                        <Txt color={colors.text} size={13} weight="800" numberOfLines={1}>
                          {getSetupTaskTitle(value.task)}
                        </Txt>
                        <Txt color={colors.textMuted} size={11} style={{ marginTop: 3 }} numberOfLines={1}>
                          {getSetupTaskMeta(value.task)}
                        </Txt>
                        {selectedScheduleSummary ? (
                          <Txt color={colors.textMuted} size={11} style={{ marginTop: 3 }} numberOfLines={2}>
                            {[
                              selectedScheduleSummary.plannedSeconds !== null
                                ? `Planned ${formatPlanDuration(selectedScheduleSummary.plannedSeconds)}`
                                : 'No planned duration set',
                              `Focused ${formatPlanDuration(selectedScheduleSummary.actualFocusedSeconds)}`,
                              selectedScheduleSummary.remainingSeconds !== null
                                ? selectedScheduleSummary.remainingSeconds === 0
                                  ? '0m remaining (Complete)'
                                  : `${formatPlanDuration(selectedScheduleSummary.remainingSeconds)} remaining`
                                : null,
                            ].filter(Boolean).join(' · ')}
                          </Txt>
                        ) : null}
                      </View>
                      <Pressable
                        onPress={openSchedule}
                        accessibilityRole="button"
                        accessibilityLabel="Change scheduled plan"
                      >
                        <Txt color={colors.blue} size={12} weight="800">Change</Txt>
                      </Pressable>
                      <Pressable
                        onPress={() => update({
                          selection: null,
                          tag: '',
                          tagType: undefined,
                          task: null,
                          scheduleOccurrenceId: undefined,
                        })}
                        accessibilityRole="button"
                        accessibilityLabel="Remove scheduled plan"
                        style={{ marginLeft: 10 }}
                      >
                        <Ionicons name="close-circle-outline" size={20} color={colors.textMuted} />
                      </Pressable>
                    </View>
                  ) : null}

                  {value.selection === 'manual' && value.tag ? (
                    <View style={[styles.selectedScheduleCard, { backgroundColor: surfaceAltBg, borderColor: colors.border }]}>
                      <View style={{ flex: 1 }}>
                        <Txt color={colors.text} size={13} weight="800" numberOfLines={1}>
                          {value.tagType === 'activity' ? `Activity: ${value.tag}` : `Subject: ${value.tag}`}
                        </Txt>
                      </View>
                      <Pressable
                        onPress={openTagManually}
                        accessibilityRole="button"
                        accessibilityLabel="Change selected tag"
                      >
                        <Txt color={colors.blue} size={12} weight="800">Change</Txt>
                      </Pressable>
                      <Pressable
                        onPress={() => update({ selection: null, tag: '', tagType: undefined, task: null, scheduleOccurrenceId: undefined })}
                        accessibilityRole="button"
                        accessibilityLabel="Remove selected tag"
                        style={{ marginLeft: 10 }}
                      >
                        <Ionicons name="close-circle-outline" size={20} color={colors.textMuted} />
                      </Pressable>
                    </View>
                  ) : null}

                  {value.mode === 'timer' ? (
                    <View>
                      <View style={styles.sectionHead}>
                        <Txt color={colors.textMuted} size={11.5} weight="700">DURATION</Txt>
                        <View style={[styles.sectionPill, { backgroundColor: isDark ? 'rgba(38,137,111,0.16)' : '#EBF5F1' }]}>
                          <Txt color={isDark ? '#26896F' : '#1B6350'} size={11} weight="700">{value.durationMinutes} min • {customActive ? 'Custom' : 'Preset'}</Txt>
                        </View>
                      </View>
                      <View style={styles.durationGrid}>
                        {([
                          { min: 15, sub: 'Quick' },
                          { min: 25, sub: 'Classic' },
                          { min: 40, sub: 'Deep' },
                        ] as const).map((item) => {
                          const selected = !customActive && value.durationMinutes === item.min;
                          return (
                            <Pressable key={item.min} onPress={() => handleSelectPreset(item.min)} style={[styles.durCard, { backgroundColor: selected ? (isDark ? '#26896F' : '#1B6350') : surfaceAltBg, borderColor: selected ? (isDark ? '#26896F' : '#1B6350') : colors.border }, selected && styles.durCardActiveShadow]}>
                              <Text style={[styles.durVal, { color: selected ? '#FFFFFF' : colors.text }]}>{item.min}m</Text>
                              <Text style={[styles.durSub, { color: selected ? 'rgba(255,255,255,0.82)' : colors.textMuted }]}>{item.sub}</Text>
                            </Pressable>
                          );
                        })}
                        <Pressable accessibilityRole="button" accessibilityLabel="Custom duration" onPress={handlePressCustom} style={[styles.durCard, { backgroundColor: customActive ? (isDark ? '#26896F' : '#1B6350') : surfaceAltBg, borderColor: customActive ? (isDark ? '#26896F' : '#1B6350') : colors.border }, customActive && styles.durCardActiveShadow]}>
                          <Text style={[styles.durVal, { color: customActive ? '#FFFFFF' : colors.text }]}>{customActive ? `${value.durationMinutes}m` : 'Custom'}</Text>
                          <Text style={[styles.durSub, { color: customActive ? 'rgba(255,255,255,0.82)' : colors.textMuted }]}>Type</Text>
                        </Pressable>
                      </View>
                      {customActive ? (
                        <View style={[styles.customInputBox, { backgroundColor: surfaceAltBg, borderColor: isDark ? 'rgba(38,137,111,0.35)' : '#C5E2D7' }]}>
                          <View style={styles.customInputTop}>
                            <Text style={[styles.customInputLabel, { color: colors.textMuted }]}>Enter duration manually</Text>
                            <View style={[styles.sectionPill, { backgroundColor: isDark ? 'rgba(38,137,111,0.16)' : '#EBF5F1' }]}>
                              <Text style={[styles.sectionPillText, { color: isDark ? '#26896F' : '#1B6350' }]}>{customDurationText === '' ? 'Type mins' : `${customDurationText} min`}</Text>
                            </View>
                          </View>
                          <View style={styles.customInputRow}>
                            <Pressable onPress={() => handleChangeCustomDuration(String(Math.max(1, (customValidation.valid ? customValidation.minutes : value.durationMinutes) - 5)))} style={[styles.stepBtn, { backgroundColor: surfaceBg, borderColor: colors.border }]}>
                              <Text style={[styles.stepBtnText, { color: colors.text }]}>−</Text>
                            </Pressable>
                            <View style={[styles.manualInputWrap, { backgroundColor: surfaceBg, borderColor: !customValidation.valid ? dangerColor : (isDark ? 'rgba(38,137,111,0.35)' : '#C5E2D7') }]}>
                              <TextInput ref={customInputRef} accessibilityLabel="Custom duration minutes" value={customDurationText} onChangeText={handleChangeCustomDuration} keyboardType="number-pad" placeholder="e.g. 45" placeholderTextColor={colors.textMuted} selectTextOnFocus style={[styles.manualMinInput, { color: colors.text }]} />
                              <Text style={[styles.manualUnit, { color: colors.textMuted }]}>min</Text>
                            </View>
                            <Pressable
                              onPress={() => handleChangeCustomDuration(String((customValidation.valid ? customValidation.minutes : Math.max(1, value.durationMinutes)) + 5))}
                              style={[styles.stepBtn, { backgroundColor: surfaceBg, borderColor: colors.border }]}
                            >
                              <Text style={[styles.stepBtnText, { color: colors.text }]}>+</Text>
                            </Pressable>
                          </View>
                          {!customValidation.valid && customDurationText ? <Text style={[styles.customInputHint, { color: dangerColor }]}>{customValidation.error}</Text> : null}
                          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.customQuickRow}>
                            {[30, 45, 60, 90, 120].map((minutes) => (
                              <Pressable key={minutes} onPress={() => handleChangeCustomDuration(String(minutes))} style={[styles.quickMinChip, { backgroundColor: customValidation.valid && customValidation.minutes === minutes ? (isDark ? '#26896F' : '#1B6350') : surfaceBg, borderColor: customValidation.valid && customValidation.minutes === minutes ? (isDark ? '#26896F' : '#1B6350') : colors.border }]}>
                                <Text style={[styles.quickMinChipText, { color: customValidation.valid && customValidation.minutes === minutes ? '#FFFFFF' : colors.textMuted }]}>{minutes === 120 ? '2h' : `${minutes}m`}</Text>
                              </Pressable>
                            ))}
                          </ScrollView>
                        </View>
                      ) : null}
                    </View>
                  ) : (
                    <View>
                      <View style={styles.sectionHead}>
                        <Txt color={colors.textMuted} size={11.5} weight="700">FOCUS & BREAK RHYTHM</Txt>
                        <View style={[styles.sectionPill, { backgroundColor: isDark ? 'rgba(38,137,111,0.16)' : '#EBF5F1' }]}>
                          <Txt color={isDark ? '#26896F' : '#1B6350'} size={11} weight="700">{pomoRounds} Rounds • {totalPomoSession >= 60 ? `${Math.floor(totalPomoSession / 60)}h ${totalPomoSession % 60 ? `${totalPomoSession % 60}m` : ''}`.trim() : `${totalPomoSession}m`}</Txt>
                        </View>
                      </View>
                      <View style={styles.pomoBuilder}>
                        <View style={styles.pomoPresetsRow}>
                          {([
                            { key: 'classic', main: '25 / 5', sub: 'Classic' },
                            { key: 'deep', main: '50 / 10', sub: 'Deep Study' },
                            { key: 'custom', main: activePomoPreset === 'custom' ? `${pomoFocus} / ${pomoBreak}` : 'Custom ✦', sub: 'Your Pace' },
                          ] as const).map((preset) => {
                            const active = activePomoPreset === preset.key;
                            return (
                              <Pressable key={preset.key} onPress={() => {
                                if (preset.key === 'classic') { setPomoFocus(25); setPomoBreak(5); setPomoFocusText('25'); setPomoBreakText('5'); setPomoRounds(4); }
                                else if (preset.key === 'deep') { setPomoFocus(50); setPomoBreak(10); setPomoFocusText('50'); setPomoBreakText('10'); setPomoRounds(3); }
                                else setTimeout(() => pomoFocusInputRef.current?.focus(), 20);
                              }} style={[styles.pomoPresetPill, { backgroundColor: active ? (isDark ? 'rgba(38,137,111,0.16)' : '#EBF5F1') : surfaceAltBg, borderColor: active ? (isDark ? '#26896F' : '#1B6350') : colors.border }]}>
                                <Text style={[styles.pomoPillMain, { color: active ? (isDark ? '#26896F' : '#1B6350') : colors.text }]}>{preset.main}</Text>
                                <Text style={[styles.pomoPillSub, { color: colors.textMuted }]}>{preset.sub}</Text>
                              </Pressable>
                            );
                          })}
                        </View>
                        <View style={styles.twoColRow}>
                          {([
                            { field: 'focus' as const, label: 'FOCUS', hint: 'Before break', value: pomoFocusText, setText: setPomoFocusText, setValue: setPomoFocus, min: 5, max: 120, step: 5, dot: isDark ? '#26896F' : '#1B6350' },
                            { field: 'break' as const, label: 'BREAK', hint: 'Rest time', value: pomoBreakText, setText: setPomoBreakText, setValue: setPomoBreak, min: 1, max: 45, step: 1, dot: isDark ? '#F0A34D' : '#D9822B' },
                          ]).map((dial) => (
                            <View key={dial.field} style={[styles.pomoDialCard, { backgroundColor: surfaceAltBg, borderColor: colors.border }]}>
                              <View style={styles.pomoDialHead}>
                                <View style={styles.pomoDialTag}><View style={[styles.pomoDot, { backgroundColor: dial.dot }]} /><Text style={[styles.pomoDialTagText, { color: colors.textMuted }]}>{dial.label}</Text></View>
                                <Text style={[styles.pomoDialHint, { color: colors.textMuted }]}>{dial.hint}</Text>
                              </View>
                              <View style={styles.pomoStepperRow}>
                                <Pressable onPress={() => { const parsed = parseInt(dial.value, 10); const base = Number.isFinite(parsed) ? parsed : dial.field === 'focus' ? pomoFocus : pomoBreak; const next = Math.max(dial.min, Math.min(dial.max, base - dial.step)); dial.setValue(next); dial.setText(String(next)); }} style={[styles.pomoStepBtn, { backgroundColor: surfaceBg, borderColor: colors.border }]}><Text style={[styles.pomoStepText, { color: colors.text }]}>−</Text></Pressable>
                                <View style={[styles.pomoNumBox, { backgroundColor: surfaceBg, borderColor: colors.border }]}>
                                  <TextInput ref={dial.field === 'focus' ? pomoFocusInputRef : undefined} value={dial.value} onChangeText={(raw) => { const cleaned = raw.replace(/[^0-9]/g, ''); dial.setText(cleaned); const parsed = parseInt(cleaned, 10); if (Number.isFinite(parsed) && parsed >= dial.min && parsed <= dial.max) dial.setValue(parsed); }} onBlur={() => { const parsed = parseInt(dial.value, 10); const next = Number.isFinite(parsed) ? Math.max(dial.min, Math.min(dial.max, parsed)) : dial.field === 'focus' ? pomoFocus : pomoBreak; dial.setValue(next); dial.setText(String(next)); }} keyboardType="number-pad" maxLength={3} selectTextOnFocus style={[styles.pomoNumInput, { color: colors.text }]} />
                                  <Text style={[styles.pomoNumUnit, { color: colors.textMuted }]}>m</Text>
                                </View>
                                <Pressable onPress={() => { const parsed = parseInt(dial.value, 10); const base = Number.isFinite(parsed) ? parsed : dial.field === 'focus' ? pomoFocus : pomoBreak; const next = Math.max(dial.min, Math.min(dial.max, base + dial.step)); dial.setValue(next); dial.setText(String(next)); }} style={[styles.pomoStepBtn, { backgroundColor: surfaceBg, borderColor: colors.border }]}><Text style={[styles.pomoStepText, { color: colors.text }]}>+</Text></Pressable>
                              </View>
                            </View>
                          ))}
                        </View>
                        <View style={[styles.pomoTimelineCard, { backgroundColor: isDark ? '#131B18' : '#FFFFFF', borderColor: colors.border }]}>
                          <View style={styles.pomoTimelineTop}>
                            <Text style={[styles.pomoFlowBadge, { color: isDark ? '#26896F' : '#1B6350' }]}>✦ {pomoRatio.toFixed(pomoRatio >= 10 ? 0 : 1)}:1 {paceLabel}</Text>
                            <View style={[styles.pomoRoundsGroup, { borderColor: colors.border, backgroundColor: surfaceAltBg }]}>
                              {[2, 3, 4, 6].map((rounds) => (
                                <Pressable key={rounds} onPress={() => setPomoRounds(rounds)} style={[styles.pomoRoundBtn, pomoRounds === rounds && { backgroundColor: isDark ? 'rgba(38,137,111,0.16)' : '#EBF5F1' }]}>
                                  <Text style={[styles.pomoRoundText, { color: pomoRounds === rounds ? (isDark ? '#26896F' : '#1B6350') : colors.textMuted }]}>{rounds}×</Text>
                                </Pressable>
                              ))}
                            </View>
                          </View>
                          <View style={styles.pomoTimelineBar}>
                            {Array.from({ length: pomoRounds }).map((_, index) => (
                              <React.Fragment key={index}>
                                <View style={[styles.pomoSeg, { flex: pomoFocus, backgroundColor: isDark ? '#26896F' : '#1B6350' }]} />
                                {index < pomoRounds - 1 ? <View style={[styles.pomoSeg, { flex: pomoBreak, backgroundColor: isDark ? '#F0A34D' : '#D9822B' }]} /> : null}
                              </React.Fragment>
                            ))}
                          </View>
                          <View style={styles.pomoTimelineMeta}>
                            <Text style={[styles.pomoMetaText, { color: colors.textMuted }]}>Break every {pomoFocus}m • {pomoBreak}m rest</Text>
                            <Text style={[styles.pomoMetaText, { color: colors.textMuted }]}>{totalPomoStudy >= 60 ? `${Math.floor(totalPomoStudy / 60)}h ${totalPomoStudy % 60 ? `${totalPomoStudy % 60}m` : ''}`.trim() : `${totalPomoStudy}m`} study</Text>
                          </View>
                        </View>
                      </View>
                    </View>
                  )}
                </ScrollView>

                <View style={styles.setupFooter}>
                  <Pressable
                    disabled={!isDurationValid}
                    onPress={handleContinuePress}
                    style={({ pressed }) => [
                      styles.ctaBtn,
                      !isDurationValid && { opacity: 0.55 },
                      { transform: [{ scale: pressed ? 0.985 : 1 }] },
                    ]}
                  >
                    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} preserveAspectRatio="none">
                      <Defs>
                        <LinearGradient id="focusCtaGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                          <Stop offset="0%" stopColor={isDark ? '#2A9679' : '#1E6D58'} />
                          <Stop offset="100%" stopColor={isDark ? '#1B6B55' : '#134B3D'} />
                        </LinearGradient>
                      </Defs>
                      <Rect width="100%" height="100%" rx={17} ry={17} fill="url(#focusCtaGradient)" />
                    </Svg>
                    <Text style={styles.ctaText}>Continue to Full Focus</Text>
                    <View style={styles.ctaPill}>
                      <Text style={styles.ctaPillText}>
                        {value.mode === 'timer' ? `${value.durationMinutes}m` : `${pomoFocus}/${pomoBreak} ×${pomoRounds}`}
                      </Text>
                      <Ionicons name="arrow-forward" size={14} color="#FFFFFF" />
                    </View>
                  </Pressable>
                </View>
              </>
            ) : subView === 'schedule' ? (
              <>
                <View style={styles.sheetHeaderRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Pressable
                      onPress={() => navigateSubView('setup')}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="Back to focus setup"
                    >
                      <Ionicons name="arrow-back" size={20} color={colors.text} />
                    </Pressable>
                    <Txt color={colors.text} size={18} weight="800">Add from Schedule</Txt>
                  </View>
                  <Pressable
                    onPress={() => navigateSubView('setup')}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Close scheduled task list"
                  >
                    <Ionicons name="close" size={20} color={colors.textMuted} />
                  </Pressable>
                </View>
                <View style={[styles.searchField, { backgroundColor: surfaceAltBg, borderColor: colors.border }]}>
                  <Ionicons name="search" size={16} color={colors.textMuted} />
                  <TextInput
                    value={scheduleSearch}
                    onChangeText={setScheduleSearch}
                    placeholder="Search subject, topic or time..."
                    placeholderTextColor={colors.textMuted}
                    style={[styles.searchInput, { color: colors.text }]}
                  />
                  {scheduleSearch.length > 0 ? (
                    <Pressable onPress={() => setScheduleSearch('')} style={[styles.searchClear, { backgroundColor: colors.border }]}>
                      <Text style={[styles.searchClearText, { color: colors.textMuted }]}>×</Text>
                    </Pressable>
                  ) : null}
                </View>
                <View style={[styles.subSegmented, { backgroundColor: surfaceAltBg, borderColor: colors.border }]}>
                  {([
                    { id: 'upcoming', label: 'Upcoming', count: scheduleCounts.upcoming },
                    { id: 'missed', label: 'Missed', count: scheduleCounts.missed },
                    { id: 'completed', label: 'Done', count: scheduleCounts.completed },
                  ] as const).map((tab) => {
                    const selected = scheduleStatusTab === tab.id;
                    return (
                      <Pressable
                        key={tab.id}
                        accessibilityRole="tab"
                        accessibilityState={{ selected }}
                        onPress={() => setScheduleStatusTab(tab.id)}
                        style={[styles.subTabBtn, selected && { backgroundColor: surfaceBg }]}
                      >
                        <Txt color={selected ? colors.text : colors.textMuted} size={12.5} weight={selected ? '800' : '600'}>
                          {tab.label}
                        </Txt>
                        <View style={[styles.tabCountBadge, { backgroundColor: selected ? (tab.id === 'missed' ? (isDark ? 'rgba(248,113,113,0.15)' : '#FDF2F2') : (isDark ? 'rgba(38,137,111,0.16)' : '#EBF5F1')) : colors.border }]}>
                          <Text style={[styles.tabCountText, { color: selected ? (tab.id === 'missed' ? (isDark ? '#F87171' : '#C94A4A') : (isDark ? '#26896F' : '#1B6350')) : colors.textMuted }]}>{tab.count}</Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
                {!state.storageReady ? (
                  <Txt color={colors.textMuted} size={13}>Loading scheduled plans...</Txt>
                ) : (
                  <SchedulePlanList
                    occurrences={allScheduleOccurrences}
                    search={scheduleSearch}
                    status={scheduleStatusTab}
                    selectedOccurrenceId={value.scheduleOccurrenceId ?? null}
                    surfaceBg={surfaceAltBg}
                    colors={colors}
                    isDark={isDark}
                    onSelect={handleSelectOccurrence}
                    onLaunch={handleLaunchOccurrence}
                  />
                )}
              </>
            ) : (
              <>
                <View style={styles.sheetHeaderRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Pressable
                      onPress={() => {
                        Keyboard.dismiss();
                        setSubView('setup');
                      }}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="Back to focus setup"
                    >
                      <Ionicons name="arrow-back" size={20} color={colors.text} />
                    </Pressable>
                    <View>
                      <Txt color={colors.text} size={16.5} weight="800">Tag Manually</Txt>
                      <Txt color={colors.textMuted} size={11.5}>Organize your study analytics</Txt>
                    </View>
                  </View>
                  <Pressable
                    onPress={() => {
                      Keyboard.dismiss();
                      setSubView('setup');
                    }}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Close tag manually"
                  >
                    <Ionicons name="close" size={20} color={colors.textMuted} />
                  </Pressable>
                </View>

                <View style={[styles.tagTabBar, { backgroundColor: surfaceAltBg }]}>
                  {([
                    { id: 'subject', label: '📚 Subject' },
                    { id: 'activity', label: '⚡ Activity' },
                  ] as const).map((tab) => {
                    const active = tagTab === tab.id;
                    return (
                      <Pressable
                        key={tab.id}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: active }}
                        onPress={() => setTagTab(tab.id)}
                        style={[
                          styles.tagTabButton,
                          active && { backgroundColor: surfaceBg },
                        ]}
                      >
                        <Txt
                          color={active ? colors.text : colors.textMuted}
                          size={13}
                          weight={active ? '800' : '600'}
                        >
                          {tab.label}
                        </Txt>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={[styles.searchField, { backgroundColor: surfaceAltBg, borderColor: colors.border }]}>
                  <Ionicons name="search" size={16} color={colors.textMuted} />
                  <TextInput
                    value={tagSearch}
                    onChangeText={setTagSearch}
                    placeholder={tagTab === 'subject' ? 'Filter subjects...' : 'Filter activities...'}
                    placeholderTextColor={colors.textMuted}
                    style={[styles.searchInput, { color: colors.text }]}
                  />
                  {tagSearch.length > 0 ? (
                    <Pressable onPress={() => setTagSearch('')} style={[styles.searchClear, { backgroundColor: colors.border }]}>
                      <Text style={[styles.searchClearText, { color: colors.textMuted }]}>×</Text>
                    </Pressable>
                  ) : null}
                </View>

                <ScrollView
                  style={{ flexShrink: 1 }}
                  contentContainerStyle={{ paddingBottom: 8 }}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  {tagTab === 'subject' ? (
                    preferredSubjectOptions.length === 0 ? (
                      <View style={[styles.scheduleEmptyState, { backgroundColor: surfaceAltBg, borderRadius: 14, borderWidth: 1, borderColor: colors.border }]}>
                        <Ionicons name="book-outline" size={26} color={colors.textMuted} />
                        <Txt color={colors.text} size={14} weight="700" style={{ textAlign: 'center' }}>
                          No subjects selected in Subject Preferences
                        </Txt>
                        <Txt color={colors.textMuted} size={12} style={{ textAlign: 'center' }}>
                          Select your subjects in Subject Preferences to tag focus sessions by subject.
                        </Txt>
                        <Pressable
                          accessibilityRole="button"
                          onPress={handleOpenSubjectPreferences}
                          style={[styles.openPrefsBtn, { backgroundColor: colors.blue }]}
                        >
                          <Txt color="#FFFFFF" size={12.5} weight="700">Open Subject Preferences</Txt>
                        </Pressable>
                      </View>
                    ) : (
                      <View style={styles.activityGrid}>
                      {preferredSubjectOptions.filter((name) => name.toLowerCase().includes(tagSearch.trim().toLowerCase())).map((subjectName) => {
                        const selected = draftSubject === subjectName && !draftActivity;
                        return (
                          <Pressable
                            key={subjectName}
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                            onPress={() => {
                              setDraftSubject(subjectName);
                              setDraftActivity('');
                            }}
                            style={[
                              styles.activityChip,
                              {
                                backgroundColor: selected ? (isDark ? 'rgba(38,137,111,0.16)' : '#EBF5F1') : surfaceAltBg,
                                borderWidth: selected ? 1.5 : 1,
                                borderColor: selected ? (isDark ? '#26896F' : '#1B6350') : colors.border,
                              },
                            ]}
                          >
                              <Txt color={selected ? (isDark ? '#26896F' : '#1B6350') : colors.text} size={13} weight="700" numberOfLines={2}>
                              {subjectName}
                            </Txt>
                              {selected ? <Ionicons name="checkmark-circle" size={18} color={isDark ? '#26896F' : '#1B6350'} /> : null}
                          </Pressable>
                        );
                      })}</View>
                    )
                  ) : (
                    <>
                      <View style={styles.activityGrid}>
                        {activityOptions.filter((name) => name.toLowerCase().includes(tagSearch.trim().toLowerCase())).map((activityName) => {
                          const selected = draftActivity === activityName && !draftSubject;
                          return (
                            <Pressable
                              key={activityName}
                              accessibilityRole="button"
                              accessibilityState={{ selected }}
                              onPress={() => {
                                setDraftActivity(activityName);
                                setDraftSubject('');
                              }}
                              style={[
                                styles.activityChip,
                                {
                                  backgroundColor: selected ? `${colors.blue}16` : surfaceAltBg,
                                  borderWidth: selected ? 1.5 : 1,
                                  borderColor: selected ? colors.blue : colors.border,
                                },
                              ]}
                            >
                              <Txt
                                color={selected ? colors.blue : colors.text}
                                size={13}
                                weight="700"
                                numberOfLines={1}
                              >
                                {activityName}
                              </Txt>
                              {selected ? <Ionicons name="checkmark-circle" size={16} color={colors.blue} /> : null}
                            </Pressable>
                          );
                        })}
                      </View>
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                        <TextInput
                          style={[styles.modalInput, { backgroundColor: surfaceAltBg, borderColor: colors.border, color: colors.text }]}
                          placeholder="Add custom activity..."
                          placeholderTextColor={colors.textMuted}
                          value={customTagInput}
                          onChangeText={setCustomTagInput}
                          onSubmitEditing={handleAddCustomActivity}
                          returnKeyType="done"
                        />
                        <Pressable
                          accessibilityRole="button"
                          onPress={handleAddCustomActivity}
                          style={[styles.addTagBtn, { backgroundColor: colors.blue }]}
                        >
                          <Txt color="#FFFFFF" size={13} weight="700">Add</Txt>
                        </Pressable>
                      </View>
                    </>
                  )}
                </ScrollView>

                <View style={[styles.setupFooter, { flexDirection: 'row', gap: 10 }]}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      Keyboard.dismiss();
                      setSubView('setup');
                    }}
                    style={[styles.cancelTagBtn, { backgroundColor: surfaceAltBg, borderColor: colors.border }]}
                  >
                    <Txt color={colors.text} size={13.5} weight="700">Cancel</Txt>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={!draftSubject && !draftActivity}
                    onPress={handleConfirmTag}
                    style={[styles.footerConfirmBtn, { opacity: (!draftSubject && !draftActivity) ? 0.55 : 1 }]}
                  >
                    <Text numberOfLines={1} style={styles.footerConfirmText}>
                      {draftSubject || draftActivity ? `Confirm "${draftSubject || draftActivity}"` : 'Select a tag'}
                    </Text>
                  </Pressable>
                </View>
              </>
            )}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  bottomSheetBackdrop: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  keyboardRoot: { flex: 1 },
  bottomSheetCard: {
    width: '100%',
    maxWidth: 620,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: 22,
    paddingTop: 14,
    borderWidth: 1,
    borderBottomWidth: 0,
    flexShrink: 1,
    overflow: 'hidden',
  },
  sheetHandleBar: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#CBD5E1', alignSelf: 'center', marginBottom: 14 },
  sheetHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  setupScroll: { flexGrow: 0, flexShrink: 1 },
  setupScrollContent: { paddingBottom: 8 },
  setupFooter: { paddingTop: 12 },
  scheduleTabs: { flexDirection: 'row', borderRadius: 12, padding: 4, marginBottom: 10 },
  scheduleTab: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  scheduleEmptyState: { minHeight: 160, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 20 },
  studySourceButton: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderRadius: 12, paddingHorizontal: 8 },
  selectedScheduleCard: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, marginTop: spacing?.sm ?? 12, marginBottom: 14 },
  durationRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  durationPill: { flex: 1, minHeight: 42, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  inlineCustomPill: { flexDirection: 'row', paddingHorizontal: 6, gap: 2 },
  inlineCustomInput: { minWidth: 26, flexShrink: 1, fontSize: 13.5, fontWeight: '800', textAlign: 'center', paddingVertical: 4, paddingHorizontal: 0 },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  modalTagItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 14, borderRadius: 12, marginBottom: 8 },
  modalInput: { flex: 1, minHeight: 42, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 13.5 },
  addTagBtn: { paddingHorizontal: 16, minHeight: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tagTabBar: { flexDirection: 'row', borderRadius: 12, padding: 4, marginBottom: 12 },
  tagTabButton: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  activityGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  activityChip: {
    width: '48.5%',
    minHeight: 46,
    borderRadius: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  openPrefsBtn: { marginTop: 6, paddingHorizontal: 16, minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  cancelTagBtn: { minHeight: 48, paddingHorizontal: 18, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  headerIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  segmentSlider: { position: 'absolute', left: 4, top: 4, bottom: 4, borderRadius: 10, ...Platform.select({ ios: { shadowColor: '#0F241D', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 6 }, android: { elevation: 2 } }) },
  modeTabsRow: { height: 46, flexDirection: 'row', borderRadius: 12, padding: 4, position: 'relative' },
  modeTabItem: { flex: 1, zIndex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  sectionPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  sectionPillText: { fontSize: 11, fontWeight: '700' },
  durationGrid: { flexDirection: 'row', gap: 7 },
  durCard: { flex: 1, minHeight: 58, borderWidth: 1.5, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 2 },
  durCardActiveShadow: Platform.select({ ios: { shadowColor: '#1B6350', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.22, shadowRadius: 9 }, android: { elevation: 5 }, default: {} }),
  durVal: { fontSize: 15, fontWeight: '800' },
  durSub: { fontSize: 10, fontWeight: '600' },
  customInputBox: { borderWidth: 1, borderRadius: 14, padding: 10, marginTop: 9 },
  customInputTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  customInputLabel: { fontSize: 11.5, fontWeight: '600' },
  customInputRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 8 },
  stepBtn: { width: 42, height: 38, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepBtnText: { fontSize: 17, fontWeight: '700' },
  manualInputWrap: { flex: 1, height: 38, borderRadius: 11, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  manualMinInput: { fontSize: 16, fontWeight: '800', textAlign: 'right', minWidth: 44, paddingVertical: 0 },
  manualUnit: { fontSize: 11, fontWeight: '700', marginLeft: 3 },
  customInputHint: { fontSize: 11, fontWeight: '600', marginTop: 6 },
  customQuickRow: { gap: 6, marginTop: 9 },
  quickMinChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  quickMinChipText: { fontSize: 11, fontWeight: '700' },
  pomoBuilder: { gap: 10 },
  pomoPresetsRow: { flexDirection: 'row', gap: 7 },
  pomoPresetPill: { flex: 1, borderWidth: 1.5, borderRadius: 13, paddingVertical: 7, paddingHorizontal: 6, alignItems: 'center', gap: 1 },
  pomoPillMain: { fontSize: 12.5, fontWeight: '800' },
  pomoPillSub: { fontSize: 10, fontWeight: '600' },
  twoColRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 9 },
  halfCardSlot: { flex: 1 },
  pomoDialCard: { flex: 1, borderWidth: 1.5, borderRadius: 15, padding: 9, gap: 7 },
  pomoDialHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pomoDialTag: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  pomoDot: { width: 7, height: 7, borderRadius: 3.5 },
  pomoDialTagText: { fontSize: 10.5, fontWeight: '700', letterSpacing: 0.4 },
  pomoDialHint: { fontSize: 9.5, fontWeight: '600' },
  pomoStepperRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  pomoStepBtn: { width: 28, height: 32, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pomoStepText: { fontSize: 15, fontWeight: '700' },
  pomoNumBox: { flex: 1, height: 32, borderRadius: 9, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  pomoNumInput: { fontSize: 15, fontWeight: '800', textAlign: 'right', minWidth: 26, paddingVertical: 0 },
  pomoNumUnit: { fontSize: 10.5, fontWeight: '700', marginLeft: 2 },
  pomoTimelineCard: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 11, paddingVertical: 9, gap: 7 },
  pomoTimelineTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  pomoFlowBadge: { fontSize: 10.5, fontWeight: '700' },
  pomoRoundsGroup: { flexDirection: 'row', alignItems: 'center', gap: 3, padding: 2, borderRadius: 8, borderWidth: 1 },
  pomoRoundBtn: { paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6 },
  pomoRoundText: { fontSize: 10, fontWeight: '700' },
  pomoTimelineBar: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 8, width: '100%' },
  pomoSeg: { height: '100%', borderRadius: 999, minWidth: 5 },
  pomoTimelineMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pomoMetaText: { fontSize: 10.5, fontWeight: '600' },
  taskCard: { borderWidth: 1.5, borderRadius: 16, minHeight: 58, paddingHorizontal: 11, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 9, position: 'relative', overflow: 'hidden' },
  sheenClipLayer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 14.5, overflow: 'hidden' },
  sheenBeam: { position: 'absolute', top: -10, bottom: -10, width: 56 },
  orbitOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 3 },
  scheduleDotWrap: { position: 'absolute', top: 7, right: 7, width: 9, height: 9, alignItems: 'center', justifyContent: 'center', zIndex: 4 },
  scheduleDotPing: { position: 'absolute', width: 9, height: 9, borderRadius: 4.5, borderWidth: 1.5 },
  scheduleDotCore: { width: 6.5, height: 6.5, borderRadius: 3.25 },
  taskIconBox: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  taskCardTextWrap: { flex: 1 },
  taskCardTitle: { fontSize: 12.5, fontWeight: '700' },
  taskCardSub: { fontSize: 10.5, fontWeight: '500', marginTop: 2 },
  ctaBtn: { width: '100%', height: 54, borderRadius: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 20, paddingRight: 16, overflow: 'hidden', ...Platform.select({ ios: { shadowColor: '#1B6350', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.36, shadowRadius: 16 }, android: { elevation: 8 } }) },
  ctaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700', zIndex: 2 },
  ctaPill: { backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 5, zIndex: 2 },
  ctaPillText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  searchField: { height: 42, borderRadius: 14, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 8, marginBottom: 12 },
  searchInput: { flex: 1, fontSize: 13, fontWeight: '500', paddingVertical: 0 },
  searchClear: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  searchClearText: { fontSize: 14, fontWeight: '700', lineHeight: 16 },
  subSegmented: { flexDirection: 'row', padding: 4, borderRadius: 14, borderWidth: 1, marginBottom: 14, gap: 4 },
  subTabBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  tabCountBadge: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999 },
  tabCountText: { fontSize: 10, fontWeight: '700' },
  subScrollArea: { flex: 1 },
  planListContent: { gap: 10, paddingBottom: 6 },
  planCard: { borderWidth: 1.5, borderRadius: 18, padding: 13 },
  planTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 7 },
  subjectBadge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  subjectBadgeText: { fontSize: 11, fontWeight: '700' },
  planTimeChip: { fontSize: 11, fontWeight: '600' },
  planMainRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 },
  planTopic: { fontSize: 15, fontWeight: '800' },
  planDateSub: { fontSize: 11, fontWeight: '500', marginTop: 2 },
  planStartBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  planStartBtnText: { fontSize: 12, fontWeight: '700' },
  planProgressWrap: { gap: 5 },
  progressTrack: { width: '100%', height: 5, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  planStatsMeta: { flexDirection: 'row', justifyContent: 'space-between' },
  planMetaText: { fontSize: 11, fontWeight: '600' },
  footerConfirmBtn: { flex: 1, minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1B6350', paddingHorizontal: 10 },
  footerConfirmText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
});
