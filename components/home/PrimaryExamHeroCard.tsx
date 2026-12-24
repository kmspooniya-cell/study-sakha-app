import React, { useEffect, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { CheckSquare, ChevronRight } from 'lucide-react-native';

export interface HomeThemeColors {
  surfaceCard: string;
  surfaceCardBorder: string;
  surfaceSubtle: string;
  ink: string;
  muted: string;
  subtleMuted: string;
  primaryTeal: string;
  primaryTealLight: string;
  accentBlue: string;
  accentAmber: string;
  accentAmberSoft: string;
  ringTrack: string;
  ringDash: string;
  divider: string;
}

interface PrimaryExamHeroCardProps {
  studentName: string;
  pendingTasksCount: number;
  totalTasksCount?: number;
  /** ISO date string e.g. '2027-05-02' or Date */
  primaryExamDate?: string | Date | null;
  /** Optional prep start date for accurate progress arc calculation */
  prepStartDate?: string | Date | null;
  colors: HomeThemeColors;
  onPressTasks: () => void;
  onPressCountdown: () => void;
}

const CIRCLE_SIZE = 120;
const VIEWBOX_SIZE = 140;
const OUTER_RADIUS = 61;
const INNER_DASH_RADIUS = 51.5;
const CIRCUMFERENCE = 2 * Math.PI * OUTER_RADIUS;

function getGreetingByHour(date: Date): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning,';
  if (hour < 17) return 'Good afternoon,';
  return 'Good evening,';
}

function formatEyebrowDate(date: Date): string {
  const weekday = date
    .toLocaleDateString('en-IN', { weekday: 'short' })
    .toUpperCase();
  const dayMonth = date
    .toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
    .toUpperCase();
  return `${weekday}, ${dayMonth}`;
}

function parseTargetExamDate(input: string | Date): Date {
  if (input instanceof Date) return input;
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    return new Date(`${input}T09:00:00`);
  }
  const parsed = new Date(input);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export const PrimaryExamHeroCard: React.FC<PrimaryExamHeroCardProps> = ({
  studentName,
  pendingTasksCount,
  totalTasksCount,
  primaryExamDate,
  prepStartDate,
  colors,
  onPressTasks,
  onPressCountdown,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());

  // Live tick every 30s (sufficient for Days + HHh MMm without unnecessary re-renders)
  useEffect(() => {
    const interval = setInterval(() => {
      setNow(new Date());
    }, 30000);
    return () => clearInterval(interval);
  }, []);

  const countdown = useMemo(() => {
    const hasExam =
      primaryExamDate instanceof Date
        ? !Number.isNaN(primaryExamDate.getTime())
        : typeof primaryExamDate === 'string' && primaryExamDate.trim().length > 0;

    if (!hasExam || !primaryExamDate) {
      return {
        hasExam: false,
        days: '--' as string | number,
        hoursMinutes: 'Tap to add',
        strokeDashoffset: CIRCUMFERENCE * 0.88,
      };
    }

    const target = parseTargetExamDate(primaryExamDate);
    const diffMs = Math.max(0, target.getTime() - now.getTime());

    const days = Math.floor(diffMs / 86400000);
    const hours = Math.floor((diffMs % 86400000) / 3600000);
    const minutes = Math.floor((diffMs % 3600000) / 60000);

    const pad = (n: number) => String(n).padStart(2, '0');

    const defaultStart = new Date(target.getTime() - 180 * 86400000);
    const start = prepStartDate
      ? parseTargetExamDate(prepStartDate)
      : defaultStart;

    const totalSpan = Math.max(86400000, target.getTime() - start.getTime());
    const elapsed = Math.min(totalSpan, Math.max(0, now.getTime() - start.getTime()));
    const ratio = Math.max(0.12, Math.min(1, elapsed / totalSpan));
    const strokeDashoffset = CIRCUMFERENCE * (1 - ratio);

    return {
      hasExam: true,
      days,
      hoursMinutes: `${pad(hours)}h ${pad(minutes)}m`,
      strokeDashoffset,
    };
  }, [now, primaryExamDate, prepStartDate]);

  const greetingText = getGreetingByHour(now);
  const dateEyebrow = formatEyebrowDate(now);
  const tasksLabel =
    pendingTasksCount > 0
      ? `${pendingTasksCount} ${pendingTasksCount === 1 ? 'task' : 'tasks'} remaining today`
      : totalTasksCount === 0
        ? 'No tasks planned today'
        : 'All tasks completed!';

  return (
    <View
      style={[
        styles.heroCard,
        {
          backgroundColor: colors.surfaceCard,
          borderColor: colors.surfaceCardBorder,
        },
      ]}
    >
      {/* Left 3-Tier Balanced Column */}
      <View style={styles.leftColumn}>
        {/* 1. Top Date Eyebrow */}
        <View style={styles.eyebrowRow}>
          <View
            style={[styles.eyebrowDot, { backgroundColor: colors.primaryTeal }]}
          />
          <Text style={[styles.eyebrowText, { color: colors.subtleMuted }]}>
            {dateEyebrow}
          </Text>
        </View>

        {/* 2. Middle Crisp Greeting */}
        <View style={styles.greetingBlock}>
          <Text
            style={[styles.greetingSub, { color: colors.muted }]}
            numberOfLines={1}
          >
            {greetingText}
          </Text>
          <Text
            style={[styles.studentName, { color: colors.ink }]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {studentName}
          </Text>
        </View>

        {/* 3. Bottom Interactive Pending Tasks Pill */}
        <Pressable
          onPress={onPressTasks}
          testID="hero-tasks-pill"
          style={({ pressed }) => [
            styles.taskPill,
            {
              backgroundColor: colors.surfaceSubtle,
              borderColor: colors.surfaceCardBorder,
              transform: [{ scale: pressed ? 0.96 : 1 }],
              opacity: pressed ? 0.88 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={tasksLabel}
        >
          <CheckSquare size={14} color={colors.accentBlue} strokeWidth={2.2} />
          <Text
            style={[styles.taskPillText, { color: colors.muted }]}
            numberOfLines={1}
          >
            {tasksLabel}
          </Text>
          <ChevronRight size={13} color={colors.subtleMuted} strokeWidth={2.4} />
        </Pressable>
      </View>

      {/* Right Column: Primary Exam Countdown Circle + Caption Below */}
      <View style={styles.rightColumn}>
        <Pressable
          onPress={onPressCountdown}
          testID="primary-exam-countdown-circle"
          style={({ pressed }) => [
            styles.circleButton,
            {
              backgroundColor: colors.surfaceCard,
              transform: [{ scale: pressed ? 0.95 : 1 }],
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Edit primary exam countdown"
        >
          <Svg
            width={CIRCLE_SIZE}
            height={CIRCLE_SIZE}
            viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`}
            style={styles.svgRotated}
          >
            <Defs>
              <LinearGradient
                id="examRingGrad"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <Stop offset="0%" stopColor={colors.primaryTeal} />
                <Stop offset="100%" stopColor={colors.primaryTealLight} />
              </LinearGradient>
            </Defs>

            {/* Outer Track */}
            <Circle
              cx={70}
              cy={70}
              r={OUTER_RADIUS}
              fill="none"
              stroke={colors.ringTrack}
              strokeWidth={8.5}
            />
            {/* Inner Subtle Dashed Tick Ring */}
            <Circle
              cx={70}
              cy={70}
              r={INNER_DASH_RADIUS}
              fill="none"
              stroke={colors.ringDash}
              strokeWidth={1.2}
              strokeDasharray="2.5 5.5"
            />
            {/* Active Progress Arc */}
            <Circle
              cx={70}
              cy={70}
              r={OUTER_RADIUS}
              fill="none"
              stroke="url(#examRingGrad)"
              strokeWidth={8.5}
              strokeLinecap="round"
              strokeDasharray={`${CIRCUMFERENCE}`}
              strokeDashoffset={countdown.strokeDashoffset}
            />
          </Svg>

          {/* Center Readout: Strictly "EXAM IN" (no exam name inside circle) */}
          <View style={styles.circleCenterOverlay} pointerEvents="none">
            <Text style={[styles.examInLabel, { color: colors.primaryTeal }]}>
              {countdown.hasExam ? 'EXAM IN' : 'NO EXAM'}
            </Text>
            <Text style={[styles.daysValue, { color: colors.ink }]}>
              {countdown.days}
            </Text>
            <Text style={[styles.daysLabel, { color: colors.muted }]}>
              {countdown.hasExam ? 'DAYS' : 'SET'}
            </Text>
            <View
              style={[
                styles.liveTimePill,
                { backgroundColor: colors.surfaceSubtle },
              ]}
            >
              <Text style={[styles.liveTimeText, { color: colors.muted }]}>
                {countdown.hoursMinutes}
              </Text>
            </View>
          </View>
        </Pressable>

        {/* Caption directly below the countdown circle */}
        <Pressable onPress={onPressCountdown} hitSlop={6}>
          <Text style={[styles.captionText, { color: colors.subtleMuted }]}>
            {countdown.hasExam
              ? 'Primary exam countdown.\nTap circle to edit.'
              : 'No primary exam set.\nTap circle to add one.'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  heroCard: {
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.06,
        shadowRadius: 16,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  leftColumn: {
    flex: 1,
    alignSelf: 'stretch',
    justifyContent: 'space-between',
    paddingVertical: 2,
    minWidth: 0,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  eyebrowDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  eyebrowText: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  greetingBlock: {
    marginVertical: 4,
  },
  greetingSub: {
    fontSize: 16.5,
    fontWeight: '500',
    lineHeight: 21,
    letterSpacing: -0.2,
  },
  studentName: {
    fontSize: 27,
    fontWeight: '800',
    lineHeight: 30,
    letterSpacing: -0.5,
  },
  taskPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    maxWidth: '100%',
  },
  taskPillText: {
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },
  rightColumn: {
    alignItems: 'center',
    flexShrink: 0,
  },
  circleButton: {
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    borderRadius: CIRCLE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#1F7A6C',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.14,
        shadowRadius: 14,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  svgRotated: {
    transform: [{ rotate: '-90deg' }],
  },
  circleCenterOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  examInLabel: {
    fontSize: 8.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: 1,
  },
  daysValue: {
    fontSize: 28,
    fontWeight: '800',
    lineHeight: 30,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  daysLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginTop: 1,
  },
  liveTimePill: {
    marginTop: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  liveTimeText: {
    fontSize: 8.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  captionText: {
    marginTop: 4,
    fontSize: 9.5,
    lineHeight: 11.5,
    fontWeight: '500',
    textAlign: 'center',
  },
});
