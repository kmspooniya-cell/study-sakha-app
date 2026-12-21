import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  AppStateStatus,
  BackHandler,
  Platform,
  ScrollView,
  StyleSheet,
  ToastAndroid,
  View,
} from 'react-native';

import { FocusSessionSetupModal } from '../components/FocusSessionSetupModal';
import type { FocusSessionSetup } from '../components/FocusSessionSetupModal';
import {
  HOMEPAGE_THEMES,
  StudyPlannerOrbit,
  type OrbitActionId,
  type OwlMood,
} from '../components/HomepageStudyOrbit';
import { MaterialDatePickerModal } from '../components/MaterialSchedulePickers';
import {
  PrimaryExamBottomSheet,
  type ExamBottomSheetColors,
  type PrimaryExamPayload,
} from '../components/home/PrimaryExamBottomSheet';
import {
  PrimaryExamHeroCard,
  type HomeThemeColors,
} from '../components/home/PrimaryExamHeroCard';
import { StudyStatsHairlineRow } from '../components/home/StudyStatsHairlineRow';
import { Shell } from '../components/Shell';
import { useOptionalFocusSession } from '../lib/focusSession';
import type { AppNavigation } from '../lib/navigation';
import { dayKey, getDisplayName, useStore } from '../lib/store';
import { useTheme } from '../lib/theme';
import { SSDSText } from '../lib/ssds';

function parseIsoDateForPicker(iso: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const parsed = new Date(`${iso}T09:00:00`);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const fallback = new Date();
  fallback.setDate(fallback.getDate() + 90);
  return fallback;
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function DashboardScreen() {
  const { scheme } = useTheme();
  const nav = useNavigation<AppNavigation>();
  const { state, streak, todayMinutes, dispatch } = useStore();
  const focusSession = useOptionalFocusSession();
  const theme = HOMEPAGE_THEMES[scheme === 'dark' ? 'dark' : 'light'];
  const lastBackPress = useRef(0);

  const [focusSetupVisible, setFocusSetupVisible] = useState(false);
  const [examDateModalVisible, setExamDateModalVisible] = useState(false);
  const [datePickerState, setDatePickerState] = useState<{
    visible: boolean;
    field: 'targetDate' | 'prepStartDate';
    value: Date;
    onSelect: ((isoDate: string) => void) | null;
  }>({
    visible: false,
    field: 'targetDate',
    value: new Date(),
    onSelect: null,
  });
  const [focusSetup, setFocusSetup] = useState<FocusSessionSetup>({
    mode: 'timer',
    durationMinutes: state.settings.focusDurationMinutes,
    selection: null,
    tag: '',
    task: null,
  });
  const [owlMood, setOwlMood] = useState<OwlMood>('IDLE');
  const [owlSpeech, setOwlSpeech] = useState<string | null>(null);
  const [isAppActive, setIsAppActive] = useState(AppState.currentState === 'active');
  const moodTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mappedHomeThemeColors = useMemo<HomeThemeColors>(
    () => ({
      surfaceCard: theme.surface,
      surfaceCardBorder: theme.border,
      surfaceSubtle: theme.surfaceSubtle,
      ink: theme.textPrimary,
      muted: theme.textSecondary,
      subtleMuted: theme.textMuted,
      primaryTeal: theme.secondary,
      primaryTealLight: theme.mode === 'dark' ? '#6FD1CC' : '#3B8D88',
      accentBlue: theme.primary,
      accentAmber: theme.accent,
      accentAmberSoft: theme.accentLight,
      ringTrack: theme.surfaceSubtle,
      ringDash: theme.border,
      divider: theme.border,
    }),
    [theme],
  );

  const examBottomSheetColors = useMemo<ExamBottomSheetColors>(
    () => ({
      sheetBg: theme.surface,
      sheetBorder: theme.border,
      dragHandle: theme.mode === 'dark' ? '#475569' : '#CBD5E1',
      ink: theme.textPrimary,
      muted: theme.textSecondary,
      inputBg: theme.surfaceSubtle,
      inputBorder: theme.border,
      chipBorder: theme.border,
      closeBtnBg: theme.surfaceSubtle,
      primaryTeal: theme.secondary,
      primaryTealSoftBg: theme.secondaryLight,
      primaryTealSoftBorder:
        theme.mode === 'dark'
          ? 'rgba(79, 179, 174, 0.32)'
          : 'rgba(46, 111, 107, 0.22)',
    }),
    [theme],
  );

  const openFocusSetup = useCallback(() => {
    setFocusSetup((current) => ({
      ...current,
      durationMinutes: state.settings.focusDurationMinutes,
    }));
    setFocusSetupVisible(true);
  }, [state.settings.focusDurationMinutes]);

  const dailyGoalMinutes = Math.max(1, Number(state.settings.dailyGoalMin) || 1);
  const safeTodayMinutes = Math.max(0, Number(todayMinutes) || 0);
  const safeStreakDays = Math.max(0, Math.floor(Number(streak) || 0));
  const firstName = getDisplayName(state.user).split(/\s+/)[0] || 'Learner';
  const isFocusSessionActive = Boolean(focusSession?.session);
  const primaryExamName = state.settings.primaryExamName || 'NEET UG 2027';
  const primaryExamDate = state.settings.primaryExamDate || '2027-05-02';
  const prepStartDate = state.settings.primaryExamPrepStartDate ?? null;

  const pendingTaskCount = useMemo(
    () =>
      state.plannerTasks.filter(
        (task) => task.targetDate === dayKey(new Date()) && !task.completed,
      ).length,
    [state.plannerTasks],
  );

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return undefined;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        const now = Date.now();
        if (now - lastBackPress.current < 2000) return false;
        lastBackPress.current = now;
        ToastAndroid.show('Press back again to exit', ToastAndroid.SHORT);
        return true;
      });
      return () => subscription.remove();
    }, []),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      setIsAppActive(nextState === 'active');
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!owlSpeech) setOwlMood(isFocusSessionActive ? 'FOCUS' : 'IDLE');
  }, [isFocusSessionActive, owlSpeech]);

  useEffect(
    () => () => {
      if (moodTimeoutRef.current) clearTimeout(moodTimeoutRef.current);
    },
    [],
  );

  const handleOwlTap = useCallback(() => {
    if (moodTimeoutRef.current) clearTimeout(moodTimeoutRef.current);
    setOwlMood('CURIOUS');
    setOwlSpeech('Tap any orb around me to begin!');
    moodTimeoutRef.current = setTimeout(() => {
      setOwlMood(isFocusSessionActive ? 'FOCUS' : 'IDLE');
      setOwlSpeech(null);
    }, 2400);
  }, [isFocusSessionActive]);

  const handleOpenTasks = useCallback(() => {
    nav.navigate('StudyPlanner');
  }, [nav]);

  const handleOpenPrimaryExamEditor = useCallback(() => {
    setExamDateModalVisible(true);
  }, []);

  const handleSavePrimaryExam = useCallback(
    (payload: PrimaryExamPayload) => {
      dispatch({
        type: 'settings',
        patch: {
          primaryExamName: payload.examName,
          primaryExamDate: payload.targetDate,
          primaryExamPrepStartDate: payload.prepStartDate,
        },
      });
    },
    [dispatch],
  );

  const handleOpenNativeDatePicker = useCallback(
    (
      field: 'targetDate' | 'prepStartDate',
      currentValue: string,
      onSelect: (isoDate: string) => void,
    ) => {
      setDatePickerState({
        visible: true,
        field,
        value: parseIsoDateForPicker(currentValue),
        onSelect,
      });
    },
    [],
  );

  const handleOpenDailyGoalModal = useCallback(() => {
    if (focusSession?.session) {
      nav.navigate('FocusCenter');
      return;
    }
    openFocusSetup();
  }, [focusSession?.session, nav, openFocusSetup]);

  const handleOpenStreakDetails = useCallback(() => {
    nav.navigate('Statistics');
  }, [nav]);

  const handleSelectAction = useCallback(
    (id: OrbitActionId) => {
      switch (id) {
        case 'alarm':
          nav.navigate('Alarm');
          break;
        case 'add-task':
          nav.navigate('StudyPlanner');
          break;
        case 'focus-lock':
          nav.navigate('FocusLock');
          break;
        case 'focus-timer':
          openFocusSetup();
          break;
        case 'boost':
          nav.navigate('Boost');
          break;
        case 'journal':
          nav.navigate('StudyJournal');
          break;
      }
    },
    [nav, openFocusSetup],
  );

  return (
    <Shell active="Dashboard" title="" subtitle="" scroll={false} contentPadding={0}>
      <ScrollView
        style={[styles.scrollContainer, { backgroundColor: theme.bg }]}
        contentContainerStyle={styles.homeScrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={styles.contentWidth}>
          {/* TOP SECTION: Hero Card + Flat Hairline Stats Row */}
          <View style={styles.upperSection}>
            <PrimaryExamHeroCard
              studentName={firstName}
              pendingTasksCount={pendingTaskCount}
              primaryExamDate={primaryExamDate}
              prepStartDate={prepStartDate}
              colors={mappedHomeThemeColors}
              onPressTasks={handleOpenTasks}
              onPressCountdown={handleOpenPrimaryExamEditor}
            />

            <StudyStatsHairlineRow
              studiedMinutes={safeTodayMinutes}
              dailyGoalMinutes={dailyGoalMinutes}
              streakDays={safeStreakDays}
              colors={mappedHomeThemeColors}
              onPressStudiedToday={handleOpenDailyGoalModal}
              onPressStreak={handleOpenStreakDetails}
            />
          </View>

          {/* LOWER HUB: Existing Owl & Surrounding 6 Orbs Component (UNCHANGED DESIGN & COLORS) */}
          <View style={styles.owlHubLowerContainer}>
            {owlSpeech ? (
              <View style={[styles.owlSpeechWrap, { backgroundColor: theme.secondaryLight }]}>
                <SSDSText
                  numberOfLines={1}
                  style={[styles.owlSpeech, { color: theme.secondary }]}
                >
                  {owlSpeech}
                </SSDSText>
              </View>
            ) : null}

            <StudyPlannerOrbit
              theme={theme}
              owlMood={owlMood}
              onOwlTap={handleOwlTap}
              onSelectAction={handleSelectAction}
              boostPercent={0}
              focusTimerRunning={isFocusSessionActive}
              focusLockActive={false}
              pendingTaskCount={pendingTaskCount}
              isAppActive={isAppActive}
            />
          </View>
        </View>
      </ScrollView>

      <FocusSessionSetupModal
        visible={focusSetupVisible}
        value={focusSetup}
        onChange={setFocusSetup}
        onClose={() => setFocusSetupVisible(false)}
        onContinue={(setup) => {
          setFocusSetupVisible(false);
          nav.navigate('FocusCenter', { focusSession: setup });
        }}
      />

      <PrimaryExamBottomSheet
        visible={examDateModalVisible}
        initialExamName={primaryExamName}
        initialTargetDate={primaryExamDate}
        initialPrepStartDate={prepStartDate}
        colors={examBottomSheetColors}
        onClose={() => setExamDateModalVisible(false)}
        onSave={handleSavePrimaryExam}
        onOpenNativeDatePicker={handleOpenNativeDatePicker}
      />

      <MaterialDatePickerModal
        visible={datePickerState.visible}
        target={datePickerState.field === 'prepStartDate' ? 'start' : 'end'}
        value={datePickerState.value}
        onCancel={() =>
          setDatePickerState((prev) => ({ ...prev, visible: false, onSelect: null }))
        }
        onConfirm={(picked) => {
          datePickerState.onSelect?.(toIsoDate(picked));
          setDatePickerState((prev) => ({ ...prev, visible: false, onSelect: null }));
        }}
      />
    </Shell>
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    flex: 1,
  },
  homeScrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
  },
  contentWidth: {
    width: '100%',
    maxWidth: 430,
    alignSelf: 'center',
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  upperSection: {
    flexShrink: 0,
  },
  owlHubLowerContainer: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 4,
    width: '100%',
  },
  owlSpeechWrap: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    maxWidth: 220,
    marginBottom: 4,
  },
  owlSpeech: {
    fontSize: 10.5,
    fontWeight: '600',
  },
});
