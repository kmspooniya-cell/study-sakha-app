import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  AppStateStatus,
  Animated,
  BackHandler,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  ToastAndroid,
  View,
} from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { Clock, Flame } from 'lucide-react-native';

import { FocusSessionSetupModal } from '../components/FocusSessionSetupModal';
import {
  HOMEPAGE_THEMES,
  StudyPlannerOrbit,
  type OrbitActionId,
  type OwlMood,
} from '../components/HomepageStudyOrbit';
import type { FocusSessionSetup } from '../components/FocusSessionSetupModal';
import { Shell } from '../components/Shell';
import { useOptionalFocusSession } from '../lib/focusSession';
import { translateLabel } from '../lib/i18n';
import type { AppNavigation } from '../lib/navigation';
import { dayKey, getDisplayName, useStore } from '../lib/store';
import { useTheme } from '../lib/theme';
import { SSDSText } from '../lib/ssds';

const DIAL_SIZE = 66;
const DIAL_STROKE = 5;
const DIAL_RADIUS = (DIAL_SIZE - DIAL_STROKE) / 2;
const DIAL_CIRCUMFERENCE = 2 * Math.PI * DIAL_RADIUS;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function getTimeBasedGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning,';
  if (hour < 17) return 'Good afternoon,';
  return 'Good evening,';
}

function formatStudiedDuration(totalMinutes: number): string {
  const safeMinutes = Math.max(0, Math.floor(totalMinutes));
  if (safeMinutes < 60) return `${safeMinutes} min`;
  const hours = Math.floor(safeMinutes / 60);
  const remMinutes = safeMinutes % 60;
  return remMinutes === 0 ? `${hours} hr` : `${hours}h ${remMinutes}m`;
}

function formatStreakLabel(days: number): string {
  const safeDays = Math.max(0, Math.floor(days));
  return `${safeDays} ${safeDays === 1 ? 'day' : 'days'}`;
}

interface GoalDialProps {
  percent: number;
  isLive: boolean;
  theme: (typeof HOMEPAGE_THEMES)['light'];
  onPress: () => void;
}

function GoalDial({ percent, isLive, theme, onPress }: GoalDialProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const targetOffset = DIAL_CIRCUMFERENCE - (clamped / 100) * DIAL_CIRCUMFERENCE;
  const animatedOffset = useRef(new Animated.Value(targetOffset)).current;

  useEffect(() => {
    Animated.timing(animatedOffset, {
      toValue: targetOffset,
      duration: 500,
      easing: Easing.out(Easing.ease),
      useNativeDriver: false,
    }).start();
  }, [targetOffset, animatedOffset]);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Daily study goal ${clamped} percent${isLive ? ', session active' : ''}`}
      style={({ pressed }) => [styles.dialContainer, pressed && styles.pressedScaleSm]}
    >
      <Svg width={DIAL_SIZE} height={DIAL_SIZE}>
        <G rotation={-90} originX={DIAL_SIZE / 2} originY={DIAL_SIZE / 2}>
          <Circle
            cx={DIAL_SIZE / 2}
            cy={DIAL_SIZE / 2}
            r={DIAL_RADIUS + 1.5}
            fill="none"
            stroke={theme.border}
            strokeWidth={1}
            strokeDasharray={[2, 3]}
          />
          <Circle
            cx={DIAL_SIZE / 2}
            cy={DIAL_SIZE / 2}
            r={DIAL_RADIUS}
            fill="none"
            stroke={theme.surfaceSubtle}
            strokeWidth={DIAL_STROKE}
          />
          <AnimatedCircle
            cx={DIAL_SIZE / 2}
            cy={DIAL_SIZE / 2}
            r={DIAL_RADIUS}
            fill="none"
            stroke={clamped >= 100 ? theme.success : theme.secondary}
            strokeWidth={DIAL_STROKE}
            strokeLinecap="round"
            strokeDasharray={DIAL_CIRCUMFERENCE}
            strokeDashoffset={animatedOffset}
          />
        </G>
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.dialCenterOverlay]} pointerEvents="none">
        <SSDSText style={[styles.dialPercentText, { color: theme.textPrimary }]}>
          {clamped}%
        </SSDSText>
        <SSDSText style={[styles.dialSubLabel, { color: theme.textMuted }]}>
          {isLive ? 'LIVE' : 'GOAL'}
        </SSDSText>
      </View>
    </Pressable>
  );
}

export default function DashboardScreen() {
  const { scheme } = useTheme();
  const nav = useNavigation<AppNavigation>();
  const { state, streak, todayMinutes } = useStore();
  const focusSession = useOptionalFocusSession();
  const theme = HOMEPAGE_THEMES[scheme === 'dark' ? 'dark' : 'light'];
  const dashboardWidgets = state.settings.dashboardWidgets ?? { streakCard: true, dailyGoalRing: true };
  const language = state.settings.language;
  const lastBackPress = useRef(0);

  const [focusSetupVisible, setFocusSetupVisible] = useState(false);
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

  const openFocusSetup = useCallback(() => {
    setFocusSetup((current) => ({ ...current, durationMinutes: state.settings.focusDurationMinutes }));
    setFocusSetupVisible(true);
  }, [state.settings.focusDurationMinutes]);
  const dailyGoalMinutes = Math.max(1, Number(state.settings.dailyGoalMin) || 1);
  const safeTodayMinutes = Math.max(0, Number(todayMinutes) || 0);
  const goalPercent = useMemo(
    () => Math.min(100, Math.round((safeTodayMinutes / dailyGoalMinutes) * 100)),
    [safeTodayMinutes, dailyGoalMinutes],
  );
  const firstName = getDisplayName(state.user).split(/\s+/)[0] || 'Learner';
  const greetingPrefix = getTimeBasedGreeting();
  const studiedText = useMemo(() => formatStudiedDuration(safeTodayMinutes), [safeTodayMinutes]);
  const streakText = useMemo(() => formatStreakLabel(streak), [streak]);
  const isFocusSessionActive = Boolean(focusSession?.session);
  const pendingTaskCount = useMemo(
    () => state.plannerTasks.filter((task) => task.targetDate === dayKey(new Date()) && !task.completed).length,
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

  const handleOpenGoalDial = useCallback(() => {
    if (focusSession?.session) {
      nav.navigate('FocusCenter');
      return;
    }
    openFocusSetup();
  }, [focusSession?.session, nav, openFocusSetup]);

  const handleSelectAction = useCallback((id: OrbitActionId) => {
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
  }, [nav, openFocusSetup]);

  return (
    <Shell active="Dashboard" title="" subtitle="" scroll={false} contentPadding={0}>
      <ScrollView
        style={[styles.scrollContainer, { backgroundColor: theme.bg }]}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.contentWidth}>
          <View style={styles.greetingRow}>
            <View style={styles.greetingTextWrap}>
              <SSDSText style={[styles.greetingPrefix, { color: theme.textSecondary }]} numberOfLines={1}>
                {greetingPrefix}
              </SSDSText>
              <SSDSText
                style={[styles.greetingName, { color: theme.textPrimary }]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {firstName}
              </SSDSText>
            </View>
            {dashboardWidgets.dailyGoalRing ? (
              <GoalDial
                percent={goalPercent}
                isLive={isFocusSessionActive}
                theme={theme}
                onPress={handleOpenGoalDial}
              />
            ) : null}
          </View>

          <View
            style={[
              styles.statsStrip,
              { borderTopColor: theme.border, borderBottomColor: theme.border },
            ]}
          >
            <View style={[styles.statColumnLeft, { borderRightColor: theme.border }]}>
              <View style={[styles.statIconCircle, { backgroundColor: theme.surfaceSubtle }]}>
                <Clock size={17} strokeWidth={2} color={theme.textSecondary} />
              </View>
              <View style={styles.statTextGroup}>
                <SSDSText style={[styles.statValue, { color: theme.textPrimary }]} numberOfLines={1}>
                  {studiedText}
                </SSDSText>
                <SSDSText style={[styles.statLabel, { color: theme.textMuted }]} numberOfLines={1}>
                  {translateLabel('Studied today', language)}
                </SSDSText>
              </View>
            </View>

            {dashboardWidgets.streakCard ? (
              <View style={styles.statColumnRight}>
                <View style={[styles.statIconCircle, { backgroundColor: theme.accentLight }]}>
                  <Flame size={17} strokeWidth={2} color={theme.accent} />
                </View>
                <View style={styles.statTextGroup}>
                  <SSDSText style={[styles.statValue, { color: theme.textPrimary }]} numberOfLines={1}>
                    {streakText}
                  </SSDSText>
                  <SSDSText style={[styles.statLabel, { color: theme.textMuted }]} numberOfLines={1}>
                    {translateLabel('Study streak', language)}
                  </SSDSText>
                </View>
              </View>
            ) : null}
          </View>

          <View style={styles.plannerSection}>
            <View style={styles.sectionHeaderRow}>
              <View>
                <SSDSText style={[styles.sectionTitle, { color: theme.textPrimary }]}>
                  Study Planner
                </SSDSText>
                <SSDSText style={[styles.sectionSubtitle, { color: theme.textMuted }]}>
                  Your daily study companion
                </SSDSText>
              </View>
              {owlSpeech ? (
                <View style={[styles.owlSpeechWrap, { backgroundColor: theme.secondaryLight }]}>
                  <SSDSText
                    numberOfLines={1}
                    style={[styles.owlSpeech, { color: theme.secondary }]}
                  >
                    {owlSpeech}
                  </SSDSText>
                </View>
              ) : (
                <SSDSText style={[styles.owlHint, { color: theme.textMuted }]}>
                  Tap Owl or orb
                </SSDSText>
              )}
            </View>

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
    </Shell>
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
  },
  contentWidth: {
    width: '100%',
    maxWidth: 430,
    alignSelf: 'center',
    gap: 16,
  },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  greetingTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  greetingPrefix: {
    fontSize: 22,
    lineHeight: 27,
    fontWeight: '400',
    letterSpacing: -0.3,
  },
  greetingName: {
    fontSize: 26,
    lineHeight: 31,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  dialContainer: {
    width: DIAL_SIZE,
    height: DIAL_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialCenterOverlay: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialPercentText: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dialSubLabel: {
    fontSize: 8.5,
    fontWeight: '600',
    letterSpacing: 0.7,
    marginTop: 1,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  statColumnLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingRight: 12,
    borderRightWidth: 1,
  },
  statColumnRight: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 16,
  },
  statIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statTextGroup: {
    flex: 1,
    minWidth: 0,
  },
  statValue: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: 11,
    marginTop: 1,
  },
  plannerSection: {
    paddingTop: 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  sectionSubtitle: {
    fontSize: 11.5,
  },
  owlSpeechWrap: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    maxWidth: 175,
  },
  owlSpeech: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  owlHint: {
    fontSize: 11,
    fontWeight: '500',
  },
  pressedScaleSm: {
    transform: [{ scale: 0.96 }],
  },
});
