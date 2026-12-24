/* eslint-disable react-hooks/refs, react-hooks/set-state-in-effect -- Preserves Animated/SVG animation values and resets chart selections when their source data changes. */
// ============================================================================
// Study Sakha — Learning Intelligence Dashboard (Single-File Native Module)
// Target Stack: Expo SDK 57 · React Native 0.86 · TypeScript · React Navigation
// Dependencies: react-native, react-native-svg
//
// Table of Contents:
//   SECTION 1: Types, Theme Palette Tokens, Date/Duration Helpers & Dataset
//   SECTION 2: Pure TypeScript Analytics Engine (computeDashboardAnalytics)
//   SECTION 3: Native SVG Icons, Motion Primitives & Interactive Smart Charts
//   SECTION 4: Main StatisticsScreen Component, Modals & Styles
// ============================================================================

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutAnimation,
  LayoutChangeEvent,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  PanResponder,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  UIManager,
  Vibration,
  View,
} from 'react-native';
import { MaterialDatePickerModal } from '../components/MaterialSchedulePickers';
import { ResponsiveContainer, ResponsiveGrid } from '../components/layout';
import { useResponsiveLayout } from '../study-sakha-design-system-native/src/theme/tokens/dimensions';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient,
  Path,
  Polyline,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { Shell } from '../components/Shell';
import {
  deriveStatistics,
  localDateKey,
  normalizeFocusSessions,
  type NormalizedFocusSession,
} from '../lib/statistics';
import { getUserScopedStorageKey, useStore, type State } from '../lib/store';
import { useTheme } from '../lib/theme';


// ============================================================================
// SECTION 1: TYPES, THEME TOKENS, FORMATTERS & INITIAL DATASET
// ============================================================================

export type RangePreset = 'TODAY' | '7D' | '30D' | 'CUSTOM';
export type RingFocusMode = 'all' | 'goal' | 'tasks';
export type DistributionTab = 'subjects' | 'activities';
export type ActivityViewMode = 'daily' | 'weekly' | 'monthly';
export type ActivityBarMode = 'solid' | 'stacked';
export type AcademicTab = 'trend' | 'subjects';
export type TaskFilterMode = 'all' | 'pending' | 'overdue' | 'completed';
export type CircadianSlotId = 'morning' | 'afternoon' | 'evening' | 'night';

export interface StudySession {
  id: string;
  date: string; // YYYY-MM-DD
  startHour: number; // 0..23.99
  durationSeconds: number;
  subject: string;
  activity: string;
  taskId?: string;
}

export interface PlannedBlock {
  id: string;
  date: string;
  subject: string;
  plannedMinutes: number;
}

export interface StudyTask {
  id: string;
  title: string;
  subject: string;
  dueDate: string; // YYYY-MM-DD
  plannedMinutes: number;
  actualMinutes: number;
  status: 'completed' | 'pending';
}

export interface MockTestRecord {
  id: string;
  title: string;
  subject: string;
  date: string; // YYYY-MM-DD
  scorePct: number;
  accuracyPct: number;
  attemptedPct: number;
}

export interface StudyDataset {
  dailyTargetMinutes: number;
  sessions: StudySession[];
  plannedBlocks: PlannedBlock[];
  tasks: StudyTask[];
  tests: MockTestRecord[];
}

export interface ThemePalette {
  isDark: boolean;
  canvas: string;
  card: string;
  cardBorder: string;
  subtleBg: string;
  subtleBorder: string;
  headerBg: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  trackOuter: string;
  trackInner: string;
  barEmpty: string;
  divider: string;
  segBg: string;
  segIndicator: string;
  rangeIndicator: string;
  rangeActiveText: string;
  accentTeal: string;
  accentTealSoft: string;
  accentSky: string;
  accentSkySoft: string;
  accentViolet: string;
  accentVioletSoft: string;
  accentEmerald: string;
  accentEmeraldSoft: string;
  accentAmber: string;
  accentAmberSoft: string;
  accentRose: string;
  accentRoseSoft: string;
  shadowColor: string;
}

export const LIGHT_THEME: ThemePalette = {
  isDark: false,
  canvas: '#F6F8FB',
  card: '#FFFFFF',
  cardBorder: 'rgba(15, 23, 42, 0.08)',
  subtleBg: '#F8FAFC',
  subtleBorder: 'rgba(15, 23, 42, 0.07)',
  headerBg: 'rgba(255, 255, 255, 0.94)',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  trackOuter: 'rgba(15, 23, 42, 0.065)',
  trackInner: 'rgba(15, 23, 42, 0.055)',
  barEmpty: '#E2E8F0',
  divider: 'rgba(148, 163, 184, 0.18)',
  segBg: '#F1F5F9',
  segIndicator: '#FFFFFF',
  rangeIndicator: '#0F172A',
  rangeActiveText: '#FFFFFF',
  accentTeal: '#0D9488',
  accentTealSoft: 'rgba(13, 148, 136, 0.11)',
  accentSky: '#0284C7',
  accentSkySoft: 'rgba(2, 132, 199, 0.11)',
  accentViolet: '#7C3AED',
  accentVioletSoft: 'rgba(124, 58, 237, 0.11)',
  accentEmerald: '#10B981',
  accentEmeraldSoft: 'rgba(16, 185, 129, 0.13)',
  accentAmber: '#F59E0B',
  accentAmberSoft: 'rgba(245, 158, 11, 0.14)',
  accentRose: '#F43F5E',
  accentRoseSoft: 'rgba(244, 63, 94, 0.13)',
  shadowColor: '#0F172A',
};

export const DARK_THEME: ThemePalette = {
  isDark: true,
  canvas: '#070B14',
  card: '#0D1424',
  cardBorder: 'rgba(148, 163, 184, 0.14)',
  subtleBg: 'rgba(15, 23, 42, 0.65)',
  subtleBorder: 'rgba(148, 163, 184, 0.13)',
  headerBg: 'rgba(7, 11, 20, 0.92)',
  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  trackOuter: 'rgba(148, 163, 184, 0.14)',
  trackInner: 'rgba(148, 163, 184, 0.11)',
  barEmpty: '#1E293B',
  divider: 'rgba(148, 163, 184, 0.14)',
  segBg: '#020617',
  segIndicator: '#1E293B',
  rangeIndicator: '#14B8A6',
  rangeActiveText: '#020617',
  accentTeal: '#14B8A6',
  accentTealSoft: 'rgba(20, 184, 166, 0.16)',
  accentSky: '#38BDF8',
  accentSkySoft: 'rgba(56, 189, 248, 0.16)',
  accentViolet: '#A78BFA',
  accentVioletSoft: 'rgba(167, 139, 250, 0.16)',
  accentEmerald: '#34D399',
  accentEmeraldSoft: 'rgba(52, 211, 153, 0.16)',
  accentAmber: '#FBBF24',
  accentAmberSoft: 'rgba(251, 191, 36, 0.16)',
  accentRose: '#FB7185',
  accentRoseSoft: 'rgba(251, 113, 133, 0.16)',
  shadowColor: '#000000',
};

export const SUBJECT_COLORS: Record<string, string> = {
  Mathematics: '#0EA5E9',
  Physics: '#14B8A6',
  Chemistry: '#8B5CF6',
  'Computer Science': '#F59E0B',
  English: '#EC4899',
  Aptitude: '#6366F1',
};

export const ACTIVITY_COLORS: Record<string, string> = {
  'Deep Practice': '#0D9488',
  'Concept Study': '#0284C7',
  Revision: '#8B5CF6',
  'Mock Analysis': '#F59E0B',
  'PYQ Solving': '#EC4899',
};

export const REFERENCE_DATE_STR = toISO(new Date());
const HISTORY_KEY = 'study-sakha-focus-history-v1';

export function getSubjectColor(name: string): string {
  return SUBJECT_COLORS[name] || ACTIVITY_COLORS[name] || '#0EA5E9';
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function toISO(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function shiftISO(iso: string, deltaDays: number): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() + deltaDays);
  return toISO(d);
}

export function listDatesBetween(startISO: string, endISO: string): string[] {
  const out: string[] = [];
  let cur = startISO;
  let guard = 0;
  while (cur <= endISO && guard < 180) {
    out.push(cur);
    cur = shiftISO(cur, 1);
    guard += 1;
  }
  return out;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatCompactDate(iso: string): string {
  const d = parseISO(iso);
  return `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}`;
}

export function formatReadableDate(iso: string): string {
  const d = parseISO(iso);
  return `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function getWeekdayShort(iso: string): string {
  return DAYS_SHORT[parseISO(iso).getDay()];
}

export function formatDurationSeconds(totalSec: number): string {
  const safe = Math.max(0, Math.round(totalSec));
  const totalMin = Math.round(safe / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatMinutes(min: number): string {
  return formatDurationSeconds(min * 60);
}

export function formatHourLabel(hour: number): string {
  const h = Math.floor(hour) % 24;
  if (h === 0) return '12 AM';
  if (h < 12) return `${h} AM`;
  if (h === 12) return '12 PM';
  return `${h - 12} PM`;
}

/** Deterministic 35-day dataset matching the exact prototype figures */
export function createInitialStudyDataset(): StudyDataset {
  const sessions: StudySession[] = [];
  const plannedBlocks: PlannedBlock[] = [];
  let sId = 1;
  let pId = 1;

  // Last 7 days tuned to exact prototype telemetry (21h 9m total, 10d streak, 5 tracked subjects)
  const recent7Plan: Record<
    string,
    Array<{ startHour: number; minutes: number; subject: string; activity: string; taskId?: string }>
  > = {
    [shiftISO(REFERENCE_DATE_STR, -6)]: [
      { startHour: 7.5, minutes: 74, subject: 'Mathematics', activity: 'PYQ Solving', taskId: 't2' },
      { startHour: 13.0, minutes: 62, subject: 'Physics', activity: 'Concept Study', taskId: 't1' },
      { startHour: 18.5, minutes: 44, subject: 'Chemistry', activity: 'Revision' },
    ],
    [shiftISO(REFERENCE_DATE_STR, -5)]: [
      { startHour: 8.0, minutes: 72, subject: 'Physics', activity: 'Deep Practice', taskId: 't1' },
      { startHour: 15.0, minutes: 58, subject: 'English', activity: 'Revision' },
    ],
    [shiftISO(REFERENCE_DATE_STR, -4)]: [
      { startHour: 7.0, minutes: 88, subject: 'Physics', activity: 'Deep Practice' },
      { startHour: 12.5, minutes: 64, subject: 'Mathematics', activity: 'Concept Study', taskId: 't2' },
      { startHour: 19.0, minutes: 60, subject: 'Computer Science', activity: 'Deep Practice' },
    ],
    [shiftISO(REFERENCE_DATE_STR, -3)]: [
      { startHour: 8.5, minutes: 70, subject: 'Chemistry', activity: 'Concept Study', taskId: 't3' },
      { startHour: 14.0, minutes: 56, subject: 'Physics', activity: 'Revision' },
      { startHour: 20.5, minutes: 22, subject: 'Mathematics', activity: 'PYQ Solving' },
      { startHour: 22.0, minutes: 12, subject: 'English', activity: 'Revision' },
    ],
    [shiftISO(REFERENCE_DATE_STR, -2)]: [
      { startHour: 7.5, minutes: 80, subject: 'Mathematics', activity: 'PYQ Solving', taskId: 't2' },
      { startHour: 14.5, minutes: 62, subject: 'Computer Science', activity: 'Deep Practice' },
      { startHour: 19.5, minutes: 44, subject: 'English', activity: 'Mock Analysis' },
    ],
    [shiftISO(REFERENCE_DATE_STR, -1)]: [
      { startHour: 7.0, minutes: 68, subject: 'Chemistry', activity: 'Deep Practice', taskId: 't3' },
      { startHour: 13.5, minutes: 71, subject: 'Mathematics', activity: 'Deep Practice' },
      { startHour: 18.0, minutes: 53, subject: 'Physics', activity: 'Concept Study' },
    ],
    [REFERENCE_DATE_STR]: [
      { startHour: 6.8, minutes: 68, subject: 'Mathematics', activity: 'PYQ Solving', taskId: 't2' },
      { startHour: 11.2, minutes: 73, subject: 'Chemistry', activity: 'Revision', taskId: 't3' },
      { startHour: 16.0, minutes: 40, subject: 'Physics', activity: 'Mock Analysis', taskId: 't1' },
      { startHour: 20.2, minutes: 22, subject: 'Computer Science', activity: 'Concept Study' },
      { startHour: 21.5, minutes: 10, subject: 'English', activity: 'Revision' },
    ],
  };

  // Seed prior 28 days (Nov 17 – Dec 14) with realistic deterministic study patterns
  const subjectsCycle = ['Mathematics', 'Physics', 'Chemistry', 'Computer Science', 'English'];
  const actsCycle = ['Deep Practice', 'Concept Study', 'Revision', 'PYQ Solving', 'Mock Analysis'];

  for (let offset = -34; offset <= 0; offset += 1) {
    const date = shiftISO(REFERENCE_DATE_STR, offset);
    if (recent7Plan[date]) {
      for (const item of recent7Plan[date]) {
        sessions.push({
          id: `s-${sId++}`,
          date,
          startHour: item.startHour,
          durationSeconds: item.minutes * 60,
          subject: item.subject,
          activity: item.activity,
          taskId: item.taskId,
        });
      }
    } else {
      const idx = offset + 35;
      // Keep Dec 12–14 active so current streak is 10d; sprinkle light/rest days earlier
      const isRestDay = offset < -9 && (idx % 7 === 0 || idx % 11 === 0);
      if (!isRestDay) {
        const blocks = idx % 3 === 0 ? 3 : 2;
        for (let b = 0; b < blocks; b += 1) {
          const subj = subjectsCycle[(idx + b * 2) % subjectsCycle.length];
          const act = actsCycle[(idx + b) % actsCycle.length];
          const mins = 42 + ((idx * 13 + b * 17) % 44);
          const startH = b === 0 ? 7.5 : b === 1 ? 14.0 : 19.0;
          sessions.push({
            id: `s-${sId++}`,
            date,
            startHour: startH,
            durationSeconds: mins * 60,
            subject: subj,
            activity: act,
          });
        }
      }
    }

    // Planned blocks per day
    const dayIdx = offset + 35;
    const pSub1 = subjectsCycle[dayIdx % 3];
    const pSub2 = subjectsCycle[(dayIdx + 1) % 5];
    plannedBlocks.push({
      id: `p-${pId++}`,
      date,
      subject: pSub1,
      plannedMinutes: 90,
    });
    plannedBlocks.push({
      id: `p-${pId++}`,
      date,
      subject: pSub2,
      plannedMinutes: 75,
    });
    // Include an unlogged planned Aptitude block in last 7D for Neglected Subject alert
    if (date === shiftISO(REFERENCE_DATE_STR, -2)) {
      plannedBlocks.push({
        id: `p-${pId++}`,
        date,
        subject: 'Aptitude',
        plannedMinutes: 60,
      });
    }
  }

  const tasks: StudyTask[] = [
    {
      id: 't1',
      title: 'Revise Electromagnetic Induction Derivations',
      subject: 'Physics',
      dueDate: shiftISO(REFERENCE_DATE_STR, -1),
      plannedMinutes: 75,
      actualMinutes: 45,
      status: 'pending',
    },
    {
      id: 't2',
      title: 'Solve 35 Definite Integration JEE PYQs',
      subject: 'Mathematics',
      dueDate: REFERENCE_DATE_STR,
      plannedMinutes: 90,
      actualMinutes: 68,
      status: 'pending',
    },
    {
      id: 't3',
      title: 'Organic Reaction Mechanisms Summary Sheet',
      subject: 'Chemistry',
      dueDate: REFERENCE_DATE_STR,
      plannedMinutes: 60,
      actualMinutes: 65,
      status: 'completed',
    },
    {
      id: 't4',
      title: 'Dynamic Programming 10 Pattern Drills',
      subject: 'Computer Science',
      dueDate: shiftISO(REFERENCE_DATE_STR, -2),
      plannedMinutes: 80,
      actualMinutes: 84,
      status: 'completed',
    },
    {
      id: 't5',
      title: 'Comprehension & Precision Essay Practice',
      subject: 'English',
      dueDate: shiftISO(REFERENCE_DATE_STR, -3),
      plannedMinutes: 50,
      actualMinutes: 48,
      status: 'completed',
    },
    {
      id: 't6',
      title: 'Wave Optics Numericals Set B',
      subject: 'Physics',
      dueDate: shiftISO(REFERENCE_DATE_STR, 1),
      plannedMinutes: 65,
      actualMinutes: 30,
      status: 'pending',
    },
  ];

  const tests: MockTestRecord[] = [
    {
      id: 'm1',
      title: 'Sectional Test #05',
      subject: 'Chemistry',
      date: shiftISO(REFERENCE_DATE_STR, -18),
      scorePct: 68,
      accuracyPct: 79,
      attemptedPct: 78,
    },
    {
      id: 'm2',
      title: 'Physics Mechanics Drill',
      subject: 'Physics',
      date: shiftISO(REFERENCE_DATE_STR, -12),
      scorePct: 72,
      accuracyPct: 82,
      attemptedPct: 81,
    },
    {
      id: 'm3',
      title: 'Full Syllabus Mock #07',
      subject: 'Physics',
      date: shiftISO(REFERENCE_DATE_STR, -6),
      scorePct: 75,
      accuracyPct: 82,
      attemptedPct: 84,
    },
    {
      id: 'm4',
      title: 'Calculus Speed Test',
      subject: 'Mathematics',
      date: shiftISO(REFERENCE_DATE_STR, -4),
      scorePct: 82,
      accuracyPct: 87,
      attemptedPct: 86,
    },
    {
      id: 'm5',
      title: 'Organic & Inorganic Mix',
      subject: 'Chemistry',
      date: shiftISO(REFERENCE_DATE_STR, -2),
      scorePct: 79,
      accuracyPct: 84,
      attemptedPct: 85,
    },
    {
      id: 'm6',
      title: 'Grand Mock #09',
      subject: 'Mathematics',
      date: REFERENCE_DATE_STR,
      scorePct: 86,
      accuracyPct: 91,
      attemptedPct: 88,
    },
  ];

  return {
    dailyTargetMinutes: 180,
    sessions,
    plannedBlocks,
    tasks,
    tests,
  };
}

/**
 * Isolated adapter mapping live Study Sakha StoreProvider + FocusHistory records
 * into the StudyDataset interface expected by StatisticsScreen.
 * Falls back safely to createInitialStudyDataset() when no live records exist yet.
 */
export function mapStoreToStudyDataset(
  state: State,
  sessions: NormalizedFocusSession[]
): StudyDataset {
  const dailyTargetMinutes =
    state.settings?.dailyGoalMin > 0 ? state.settings.dailyGoalMin : 180;

  const mappedSessions: StudySession[] = sessions
    .filter((s) => s && s.dateKey && s.actualSeconds > 0)
    .map((session) => {
      const startDate = session.startedAt ? new Date(session.startedAt) : null;
      const endDate = session.completedAt ? new Date(session.completedAt) : null;
      let startHour = 9;
      if (startDate && !Number.isNaN(startDate.getTime())) {
        startHour = startDate.getHours() + startDate.getMinutes() / 60;
      } else if (endDate && !Number.isNaN(endDate.getTime())) {
        const approxStart = new Date(endDate.getTime() - session.actualSeconds * 1000);
        startHour = approxStart.getHours() + approxStart.getMinutes() / 60;
      }
      startHour = Math.max(0, Math.min(23.99, startHour));
      const isActivity =
        session.tagType === 'activity' ||
        Boolean(session.activity?.trim()) ||
        session.sessionType === 'meditation' ||
        session.sessionType === 'break' ||
        session.sessionType === 'ambient';
      return {
        id: session.id,
        date: session.dateKey,
        startHour,
        durationSeconds: session.actualSeconds,
        subject: isActivity
          ? (session.subject?.trim() || session.activity?.trim() || 'General Study')
          : (session.subject?.trim() || 'General Study'),
        activity:
          session.activity?.trim() ||
          (session.sessionType === 'meditation'
            ? 'Meditation'
            : session.sessionType === 'break'
            ? 'Break'
            : session.sessionType === 'ambient'
            ? 'Ambient Focus'
            : 'Deep Practice'),
        taskId: session.taskId || undefined,
      };
    });

  const taskStatistics = deriveStatistics(state, sessions, {
    startDate: shiftISO(REFERENCE_DATE_STR, -179),
    endDate: REFERENCE_DATE_STR,
  });

  const mappedTasks: StudyTask[] = taskStatistics.tasks
    .filter((t) => !t.historical)
    .map((t) => ({
      id: `${t.taskId}-${t.scheduledDate}`,
      title: t.title,
      subject: t.category || 'General Study',
      dueDate: t.scheduledDate,
      plannedMinutes: t.plannedMinutes ?? 0,
      actualMinutes: t.actualMinutes,
      status: t.completed ? 'completed' : 'pending',
    }));

  const mappedPlannedBlocks: PlannedBlock[] = taskStatistics.tasks
    .filter((t) => !t.historical && (t.plannedMinutes ?? 0) > 0)
    .map((t) => ({
      id: `pb-${t.taskId}-${t.scheduledDate}`,
      date: t.scheduledDate,
      subject: t.category || 'General Study',
      plannedMinutes: t.plannedMinutes ?? 0,
    }));

  const mappedTests: MockTestRecord[] = (state.results ?? []).map((result) => {
    const totalQuestions = result.correct + result.wrong + result.skipped;
    const attempted = result.correct + result.wrong;
    return {
      id: result.id,
      title: result.title,
      subject: result.bySubject?.length === 1 ? result.bySubject[0].subject : 'General Study',
      date: localDateKey(new Date(result.takenAt)),
      scorePct:
        result.maxScore > 0
          ? Math.max(0, Math.min(100, Math.round((result.score / result.maxScore) * 100)))
          : 0,
      accuracyPct: Math.max(0, Math.min(100, Math.round(result.accuracy))),
      attemptedPct:
        totalQuestions > 0
          ? Math.max(0, Math.min(100, Math.round((attempted / totalQuestions) * 100)))
          : 0,
    };
  });

  const hasLiveData =
    mappedSessions.length > 0 ||
    mappedTasks.length > 0 ||
    mappedPlannedBlocks.length > 0 ||
    mappedTests.length > 0;

  if (!hasLiveData) {
    return createInitialStudyDataset();
  }

  return {
    dailyTargetMinutes,
    sessions: mappedSessions,
    plannedBlocks: mappedPlannedBlocks,
    tasks: mappedTasks,
    tests: mappedTests,
  };
}

// ============================================================================
// SECTION 2: LEARNING INTELLIGENCE ANALYTICS ENGINE
// ============================================================================

export interface DistributionItem {
  name: string;
  actualSeconds: number;
  sharePercent: number;
  deltaPercent: number | null;
  plannedSeconds: number;
  varianceSeconds: number;
  sessionCount: number;
  color: string;
}

export interface ActivityBucket {
  key: string;
  date: string;
  label: string;
  fullLabel: string;
  seconds: number;
  goalMet: boolean;
  sessionCount: number;
  bySubject: Record<string, number>;
  subjectsList: string[];
  rollingAvgSeconds: number;
}

export interface HourlyStripBlock {
  id: string;
  startPct: number;
  widthPct: number;
  subject: string;
  color: string;
  durationSeconds: number;
  startLabel: string;
}

export interface CalendarMatrixCell {
  date: string | null;
  dayNum: number | null;
  seconds: number;
  level: 0 | 1 | 2 | 3 | 4;
  inRange: boolean;
  isToday: boolean;
}

export interface CircadianSlotStats {
  id: CircadianSlotId;
  label: string;
  windowLabel: string;
  seconds: number;
  sharePct: number;
  sessionCount: number;
  avgSessionSeconds: number;
  topSubject: string;
  color: string;
}

export interface SubjectRoiItem {
  subject: string;
  color: string;
  avgScorePct: number;
  avgAccuracyPct: number;
  testCount: number;
  focusSeconds: number;
}

export interface SmartInsight {
  id: string;
  tone: 'emerald' | 'amber' | 'sky' | 'rose' | 'teal';
  title: string;
  body: string;
  impactChip: string;
  ctaLabel: string;
  actionType: 'scroll_activity' | 'scroll_tasks' | 'open_tasks_modal' | 'switch_30d' | 'inspect_subject';
  actionPayload?: string;
}

export interface DashboardAnalytics {
  meta: {
    startISO: string;
    endISO: string;
    periodDays: number;
    prevStartISO: string;
    prevEndISO: string;
  };
  hero: {
    totalActualSeconds: number;
    prevActualSeconds: number;
    actualDeltaPercent: number | null;
    actualDeltaSeconds: number;
    dailyGoalAvgPct: number;
    totalSessions: number;
    avgSessionSeconds: number;
    longestSessionSeconds: number;
    dailyAvgSeconds: number;
    dailySessionSpark: number[];
    dailyAvgSessionSpark: number[];
    dailyMinutesSpark: number[];
    streakDots: boolean[];
  };
  distribution: {
    subjects: DistributionItem[];
    activities: DistributionItem[];
    neglectedSubjects: Array<{ subject: string; plannedMinutes: number; color: string }>;
  };
  plannedVsActual: {
    totalPlannedSeconds: number;
    totalActualSeconds: number;
    adherencePct: number;
    varianceSeconds: number;
    subjectComparison: Array<{
      subject: string;
      plannedSec: number;
      actualSec: number;
      color: string;
    }>;
  };
  activity: {
    dailySeries: ActivityBucket[];
    hourlySeries: ActivityBucket[];
    weeklySeries: ActivityBucket[];
    monthlySeries: ActivityBucket[];
    trailing7Series: ActivityBucket[];
    dayStripBlocks: HourlyStripBlock[];
  };
  consistency: {
    currentStreak: number;
    bestStreak: number;
    activeDaysCount: number;
    consistencyPct: number;
    dailyTargetMinutes: number;
    todaySeconds: number;
    todayRemainingSeconds: number;
    weeklyActualSeconds: number;
    weeklyTargetSeconds: number;
    weeklyPct: number;
    weeklyExpectedPacePct: number;
    calendarMatrix: CalendarMatrixCell[];
  };
  focusRhythm: {
    deepWorkPct: number;
    deepWorkSeconds: number;
    durationBuckets: Array<{
      id: string;
      label: string;
      count: number;
      isOptimal: boolean;
      color: string;
    }>;
    circadian: CircadianSlotStats[];
  };
  academic: {
    attempted: number;
    avgScorePct: number;
    avgAccuracyPct: number;
    bestScorePct: number;
    gapDiagnostic: string;
    trendSeries: MockTestRecord[];
    subjectRoi: SubjectRoiItem[];
  };
  tasks: {
    total: number;
    completed: number;
    pending: number;
    overdue: number;
    completionPct: number;
    estimationRatio: number | null;
    estimationCaption: string;
    prioritized: StudyTask[];
    linkedSessionsByTask: Record<string, StudySession[]>;
  };
  insights: SmartInsight[];
}

function calcDeltaPct(curr: number, prev: number): number | null {
  if (prev <= 0 && curr <= 0) return null;
  if (prev <= 0) return 100;
  return Math.round(((curr - prev) / prev) * 100);
}

function getCircadianSlot(startHour: number): CircadianSlotId {
  if (startHour >= 5 && startHour < 12) return 'morning';
  if (startHour >= 12 && startHour < 17) return 'afternoon';
  if (startHour >= 17 && startHour < 21) return 'evening';
  return 'night';
}

export function computeDashboardAnalytics(
  dataset: StudyDataset,
  startISO: string,
  endISO: string
): DashboardAnalytics {
  const dates = listDatesBetween(startISO, endISO);
  const periodDays = Math.max(1, dates.length);
  const prevEndISO = shiftISO(startISO, -1);
  const prevStartISO = shiftISO(prevEndISO, -(periodDays - 1));
  const dailyTargetSec = dataset.dailyTargetMinutes * 60;

  const periodSessions = dataset.sessions.filter((s) => s.date >= startISO && s.date <= endISO);
  const prevSessions = dataset.sessions.filter((s) => s.date >= prevStartISO && s.date <= prevEndISO);
  const periodPlanned = dataset.plannedBlocks.filter((p) => p.date >= startISO && p.date <= endISO);

  const totalActualSeconds = periodSessions.reduce((acc, s) => acc + s.durationSeconds, 0);
  const prevActualSeconds = prevSessions.reduce((acc, s) => acc + s.durationSeconds, 0);
  const actualDeltaPercent = calcDeltaPct(totalActualSeconds, prevActualSeconds);
  const actualDeltaSeconds = totalActualSeconds - prevActualSeconds;
  const totalSessions = periodSessions.length;
  const avgSessionSeconds = totalSessions > 0 ? Math.round(totalActualSeconds / totalSessions) : 0;
  const longestSessionSeconds = periodSessions.reduce((m, s) => Math.max(m, s.durationSeconds), 0);
  const dailyAvgSeconds = Math.round(totalActualSeconds / periodDays);
  const totalGoalSec = periodDays * dailyTargetSec;
  const dailyGoalAvgPct = totalGoalSec > 0 ? Math.round((totalActualSeconds / totalGoalSec) * 100) : 0;

  // Group sessions by date for sparklines & series
  const byDateAll: Record<string, StudySession[]> = {};
  for (const s of dataset.sessions) {
    if (!byDateAll[s.date]) byDateAll[s.date] = [];
    byDateAll[s.date].push(s);
  }

  // Daily series across active range
  const rawDaily = dates.map((d) => {
    const list = byDateAll[d] || [];
    const seconds = list.reduce((a, s) => a + s.durationSeconds, 0);
    const bySubject: Record<string, number> = {};
    for (const s of list) {
      bySubject[s.subject] = (bySubject[s.subject] || 0) + s.durationSeconds;
    }
    const subjectsList = Object.entries(bySubject)
      .sort((a, b) => b[1] - a[1])
      .map(([k]) => k);
    return {
      key: d,
      date: d,
      label: periodDays <= 7 ? getWeekdayShort(d) : String(parseISO(d).getDate()),
      fullLabel: formatCompactDate(d),
      seconds,
      goalMet: seconds >= dailyTargetSec,
      sessionCount: list.length,
      bySubject,
      subjectsList,
      rollingAvgSeconds: seconds,
    };
  });

  // Compute 3-day or 7-day rolling average
  const rollWindow = periodDays >= 14 ? 7 : 3;
  const dailySeries: ActivityBucket[] = rawDaily.map((item, idx) => {
    const startIdx = Math.max(0, idx - rollWindow + 1);
    const slice = rawDaily.slice(startIdx, idx + 1);
    const avg = Math.round(slice.reduce((a, b) => a + b.seconds, 0) / slice.length);
    return { ...item, rollingAvgSeconds: avg };
  });

  // Trailing 7 days (used for streak dots & share card mini strip)
  const trailing7Dates = listDatesBetween(shiftISO(endISO, -6), endISO);
  const trailing7Series: ActivityBucket[] = trailing7Dates.map((d) => {
    const list = byDateAll[d] || [];
    const seconds = list.reduce((a, s) => a + s.durationSeconds, 0);
    const bySubject: Record<string, number> = {};
    for (const s of list) bySubject[s.subject] = (bySubject[s.subject] || 0) + s.durationSeconds;
    return {
      key: d,
      date: d,
      label: getWeekdayShort(d),
      fullLabel: formatCompactDate(d),
      seconds,
      goalMet: seconds >= dailyTargetSec,
      sessionCount: list.length,
      bySubject,
      subjectsList: Object.keys(bySubject),
      rollingAvgSeconds: seconds,
    };
  });

  // Hourly series (6 AM to 11 PM) + 24h color strip for 1-day native view
  const singleDaySessions = byDateAll[endISO] || [];
  const hourlyHours = Array.from({ length: 18 }, (_, i) => i + 6); // 6..23
  const hourlySeries: ActivityBucket[] = hourlyHours.map((h) => {
    const matches = singleDaySessions.filter((s) => Math.floor(s.startHour) === h);
    const seconds = matches.reduce((a, s) => a + s.durationSeconds, 0);
    const bySubject: Record<string, number> = {};
    for (const s of matches) bySubject[s.subject] = (bySubject[s.subject] || 0) + s.durationSeconds;
    return {
      key: `${endISO}-h${h}`,
      date: endISO,
      label: h % 3 === 0 ? formatHourLabel(h).replace(' ', '') : '',
      fullLabel: `${formatCompactDate(endISO)} · ${formatHourLabel(h)}`,
      seconds,
      goalMet: seconds >= 2700,
      sessionCount: matches.length,
      bySubject,
      subjectsList: Object.keys(bySubject),
      rollingAvgSeconds: seconds,
    };
  });

  const dayStripBlocks: HourlyStripBlock[] = singleDaySessions.map((s) => {
    const startPct = Math.max(0, Math.min(98, (s.startHour / 24) * 100));
    const widthPct = Math.max(2.2, Math.min(100 - startPct, (s.durationSeconds / 86400) * 100));
    return {
      id: s.id,
      startPct,
      widthPct,
      subject: s.subject,
      color: getSubjectColor(s.subject),
      durationSeconds: s.durationSeconds,
      startLabel: formatHourLabel(s.startHour),
    };
  });

  // Weekly series (last 4 weeks)
  const weeklySeries: ActivityBucket[] = [];
  for (let w = 3; w >= 0; w -= 1) {
    const wEnd = shiftISO(endISO, -w * 7);
    const wStart = shiftISO(wEnd, -6);
    const wSessions = dataset.sessions.filter((s) => s.date >= wStart && s.date <= wEnd);
    const seconds = wSessions.reduce((a, s) => a + s.durationSeconds, 0);
    const bySubject: Record<string, number> = {};
    for (const s of wSessions) bySubject[s.subject] = (bySubject[s.subject] || 0) + s.durationSeconds;
    weeklySeries.push({
      key: `w-${w}`,
      date: wEnd,
      label: `W${4 - w}`,
      fullLabel: `${formatCompactDate(wStart)}–${formatCompactDate(wEnd)}`,
      seconds,
      goalMet: seconds >= dailyTargetSec * 7 * 0.85,
      sessionCount: wSessions.length,
      bySubject,
      subjectsList: Object.keys(bySubject),
      rollingAvgSeconds: seconds,
    });
  }

  // Monthly series (Nov & Dec)
  const monthDefs = [
    { key: '2026-11', label: 'Nov', start: '2026-11-01', end: '2026-11-30' },
    { key: '2026-12', label: 'Dec', start: '2026-12-01', end: '2026-12-31' },
  ];
  const monthlySeries: ActivityBucket[] = monthDefs.map((m) => {
    const mSessions = dataset.sessions.filter((s) => s.date >= m.start && s.date <= m.end);
    const seconds = mSessions.reduce((a, s) => a + s.durationSeconds, 0);
    const bySubject: Record<string, number> = {};
    for (const s of mSessions) bySubject[s.subject] = (bySubject[s.subject] || 0) + s.durationSeconds;
    return {
      key: m.key,
      date: m.end,
      label: m.label,
      fullLabel: `${m.label} 2026`,
      seconds,
      goalMet: seconds >= dailyTargetSec * 14,
      sessionCount: mSessions.length,
      bySubject,
      subjectsList: Object.keys(bySubject),
      rollingAvgSeconds: seconds,
    };
  });

  // Sparkline arrays for Hero KPI tiles
  const sparkSource = periodDays === 1 ? trailing7Series : dailySeries.slice(-7);
  const dailySessionSpark = sparkSource.map((d) => d.sessionCount);
  const dailyMinutesSpark = sparkSource.map((d) => Math.round(d.seconds / 60));
  const dailyAvgSessionSpark = sparkSource.map((d) =>
    d.sessionCount > 0 ? Math.round(d.seconds / 60 / d.sessionCount) : 0
  );
  const streakDots = trailing7Series.map((d) => d.seconds > 0);

  // Distribution (Subjects & Activities) + Period Deltas + Planned Mini-Gap
  const plannedBySubject: Record<string, number> = {};
  for (const p of periodPlanned) {
    plannedBySubject[p.subject] = (plannedBySubject[p.subject] || 0) + p.plannedMinutes * 60;
  }

  const prevBySubject: Record<string, number> = {};
  const prevByActivity: Record<string, number> = {};
  for (const s of prevSessions) {
    prevBySubject[s.subject] = (prevBySubject[s.subject] || 0) + s.durationSeconds;
    prevByActivity[s.activity] = (prevByActivity[s.activity] || 0) + s.durationSeconds;
  }

  const buildDist = (keyField: 'subject' | 'activity'): DistributionItem[] => {
    const map: Record<string, { sec: number; count: number }> = {};
    for (const s of periodSessions) {
      const k = s[keyField];
      if (!map[k]) map[k] = { sec: 0, count: 0 };
      map[k].sec += s.durationSeconds;
      map[k].count += 1;
    }
    return Object.entries(map)
      .sort((a, b) => b[1].sec - a[1].sec)
      .map(([name, info]) => {
        const plannedSec = keyField === 'subject' ? plannedBySubject[name] || 0 : 0;
        const prevSec = keyField === 'subject' ? prevBySubject[name] || 0 : prevByActivity[name] || 0;
        return {
          name,
          actualSeconds: info.sec,
          sharePercent: totalActualSeconds > 0 ? Math.round((info.sec / totalActualSeconds) * 100) : 0,
          deltaPercent: calcDeltaPct(info.sec, prevSec),
          plannedSeconds: plannedSec,
          varianceSeconds: info.sec - plannedSec,
          sessionCount: info.count,
          color: keyField === 'subject' ? getSubjectColor(name) : ACTIVITY_COLORS[name] || '#0D9488',
        };
      });
  };

  const subjectsDist = buildDist('subject');
  const activitiesDist = buildDist('activity');

  const loggedSubjectsSet = new Set(subjectsDist.map((s) => s.name));
  const neglectedSubjects = Object.entries(plannedBySubject)
    .filter(([subj, sec]) => sec > 0 && !loggedSubjectsSet.has(subj))
    .map(([subject, sec]) => ({
      subject,
      plannedMinutes: Math.round(sec / 60),
      color: getSubjectColor(subject),
    }));

  // Planned vs Actual
  const totalPlannedSeconds = periodPlanned.reduce((a, p) => a + p.plannedMinutes * 60, 0);
  const adherencePct =
    totalPlannedSeconds > 0 ? Math.round((totalActualSeconds / totalPlannedSeconds) * 100) : 0;
  const varianceSeconds = totalActualSeconds - totalPlannedSeconds;

  const allSubjKeys = Array.from(
    new Set([...Object.keys(plannedBySubject), ...subjectsDist.map((s) => s.name)])
  );
  const subjectComparison = allSubjKeys
    .map((subject) => {
      const actualSec = subjectsDist.find((s) => s.name === subject)?.actualSeconds || 0;
      const plannedSec = plannedBySubject[subject] || 0;
      return { subject, plannedSec, actualSec, color: getSubjectColor(subject) };
    })
    .sort((a, b) => Math.max(b.actualSec, b.plannedSec) - Math.max(a.actualSec, a.plannedSec));

  // Consistency & Habits (Streaks + Mon–Sun Calendar Matrix + Expected Pace)
  let currentStreak = 0;
  let cursor = REFERENCE_DATE_STR;
  for (let i = 0; i < 60; i += 1) {
    const daySec = (byDateAll[cursor] || []).reduce((a, s) => a + s.durationSeconds, 0);
    if (daySec > 0) {
      currentStreak += 1;
      cursor = shiftISO(cursor, -1);
    } else {
      break;
    }
  }

  let bestStreak = currentStreak;
  let run = 0;
  const all35Dates = listDatesBetween(shiftISO(REFERENCE_DATE_STR, -34), REFERENCE_DATE_STR);
  for (const d of all35Dates) {
    const daySec = (byDateAll[d] || []).reduce((a, s) => a + s.durationSeconds, 0);
    if (daySec > 0) {
      run += 1;
      if (run > bestStreak) bestStreak = run;
    } else {
      run = 0;
    }
  }

  const activeDaysCount = dailySeries.filter((d) => d.seconds > 0).length;
  const consistencyPct = Math.round((activeDaysCount / periodDays) * 100);
  const todaySeconds = (byDateAll[endISO] || []).reduce((a, s) => a + s.durationSeconds, 0);
  const todayRemainingSeconds = Math.max(0, dailyTargetSec - todaySeconds);

  const weeklyActualSeconds = trailing7Series.reduce((a, d) => a + d.seconds, 0);
  const weeklyTargetSeconds = dailyTargetSec * 7;
  const weeklyPct = Math.min(130, Math.round((weeklyActualSeconds / weeklyTargetSeconds) * 100));
  const endDayOfWeek = parseISO(endISO).getDay(); // 0=Sun..6=Sat
  const monIndex = endDayOfWeek === 0 ? 7 : endDayOfWeek; // Mon=1..Sun=7
  const weeklyExpectedPacePct = Math.round((monIndex / 7) * 100);

  // Weekday-Aligned (Mon–Sun) Calendar Matrix for range (at least 14 days for 7D, full 30D for 30D)
  const matrixStart = periodDays >= 14 ? startISO : shiftISO(endISO, -13);
  const matrixDates = listDatesBetween(matrixStart, endISO);
  const firstDow = parseISO(matrixDates[0]).getDay(); // 0=Sun, 1=Mon..6=Sat
  const leadingBlanks = firstDow === 0 ? 6 : firstDow - 1;
  const calendarMatrix: CalendarMatrixCell[] = [];
  for (let i = 0; i < leadingBlanks; i += 1) {
    calendarMatrix.push({
      date: null,
      dayNum: null,
      seconds: 0,
      level: 0,
      inRange: false,
      isToday: false,
    });
  }
  for (const d of matrixDates) {
    const sec = (byDateAll[d] || []).reduce((a, s) => a + s.durationSeconds, 0);
    const ratio = sec / dailyTargetSec;
    const level: 0 | 1 | 2 | 3 | 4 =
      sec === 0 ? 0 : ratio < 0.45 ? 1 : ratio < 0.85 ? 2 : ratio < 1.1 ? 3 : 4;
    calendarMatrix.push({
      date: d,
      dayNum: parseISO(d).getDate(),
      seconds: sec,
      level,
      inRange: d >= startISO && d <= endISO,
      isToday: d === endISO,
    });
  }

  // Focus Rhythm & Depth
  const deepSessions = periodSessions.filter((s) => s.durationSeconds >= 25 * 60);
  const deepWorkSeconds = deepSessions.reduce((a, s) => a + s.durationSeconds, 0);
  const deepWorkPct =
    totalActualSeconds > 0 ? Math.round((deepWorkSeconds / totalActualSeconds) * 100) : 0;

  const durationBuckets = [
    {
      id: 'b1',
      label: '<15m',
      count: periodSessions.filter((s) => s.durationSeconds < 15 * 60).length,
      isOptimal: false,
      color: '#94A3B8',
    },
    {
      id: 'b2',
      label: '15–30m',
      count: periodSessions.filter((s) => s.durationSeconds >= 15 * 60 && s.durationSeconds < 30 * 60).length,
      isOptimal: true,
      color: '#14B8A6',
    },
    {
      id: 'b3',
      label: '30–60m',
      count: periodSessions.filter((s) => s.durationSeconds >= 30 * 60 && s.durationSeconds < 60 * 60).length,
      isOptimal: true,
      color: '#0D9488',
    },
    {
      id: 'b4',
      label: '60m+',
      count: periodSessions.filter((s) => s.durationSeconds >= 60 * 60).length,
      isOptimal: false,
      color: '#0284C7',
    },
  ];

  const slotMeta: Array<{ id: CircadianSlotId; label: string; windowLabel: string; color: string }> = [
    { id: 'morning', label: 'Morning', windowLabel: '5 AM – 12 PM', color: '#14B8A6' },
    { id: 'afternoon', label: 'Afternoon', windowLabel: '12 PM – 5 PM', color: '#0EA5E9' },
    { id: 'evening', label: 'Evening', windowLabel: '5 PM – 9 PM', color: '#8B5CF6' },
    { id: 'night', label: 'Night', windowLabel: '9 PM – 5 AM', color: '#64748B' },
  ];

  const circadian: CircadianSlotStats[] = slotMeta.map((slot) => {
    const slotSessions = periodSessions.filter((s) => getCircadianSlot(s.startHour) === slot.id);
    const seconds = slotSessions.reduce((a, s) => a + s.durationSeconds, 0);
    const subjMap: Record<string, number> = {};
    for (const s of slotSessions) subjMap[s.subject] = (subjMap[s.subject] || 0) + s.durationSeconds;
    const topSubjEntry = Object.entries(subjMap).sort((a, b) => b[1] - a[1])[0];
    return {
      ...slot,
      seconds,
      sharePct: totalActualSeconds > 0 ? Math.round((seconds / totalActualSeconds) * 100) : 0,
      sessionCount: slotSessions.length,
      avgSessionSeconds: slotSessions.length > 0 ? Math.round(seconds / slotSessions.length) : 0,
      topSubject: topSubjEntry ? topSubjEntry[0] : 'None logged',
    };
  });

  // Academic Performance
  const periodTests = dataset.tests
    .filter((t) => (periodDays === 1 ? t.date <= endISO : t.date >= startISO && t.date <= endISO))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const attempted = periodTests.length;
  const avgScorePct =
    attempted > 0 ? Math.round(periodTests.reduce((a, t) => a + t.scorePct, 0) / attempted) : 0;
  const avgAccuracyPct =
    attempted > 0 ? Math.round(periodTests.reduce((a, t) => a + t.accuracyPct, 0) / attempted) : 0;
  const bestScorePct = periodTests.reduce((m, t) => Math.max(m, t.scorePct), 0);

  const scoreGap = avgAccuracyPct - avgScorePct;
  const gapDiagnostic =
    attempted === 0
      ? 'Log a mock test to unlock score vs. accuracy diagnostics.'
      : scoreGap >= 4
        ? `High accuracy (${avgAccuracyPct}%) with ${scoreGap}pt score gap — safely increasing attempts can lift your score.`
        : avgAccuracyPct < 75
          ? `Accuracy (${avgAccuracyPct}%) is trailing — focus on reducing negative-marking risk before raising attempts.`
          : `Strong balance between score (${avgScorePct}%) and accuracy (${avgAccuracyPct}%) — maintain current exam pacing.`;

  const testSubjMap: Record<string, { scoreSum: number; accSum: number; count: number }> = {};
  for (const t of periodTests) {
    if (!testSubjMap[t.subject]) testSubjMap[t.subject] = { scoreSum: 0, accSum: 0, count: 0 };
    testSubjMap[t.subject].scoreSum += t.scorePct;
    testSubjMap[t.subject].accSum += t.accuracyPct;
    testSubjMap[t.subject].count += 1;
  }
  const subjectRoi: SubjectRoiItem[] = Object.entries(testSubjMap)
    .map(([subject, info]) => ({
      subject,
      color: getSubjectColor(subject),
      avgScorePct: Math.round(info.scoreSum / info.count),
      avgAccuracyPct: Math.round(info.accSum / info.count),
      testCount: info.count,
      focusSeconds: subjectsDist.find((s) => s.name === subject)?.actualSeconds || 0,
    }))
    .sort((a, b) => b.avgScorePct - a.avgScorePct);

  // Planner Execution (Tasks)
  const completedTasks = dataset.tasks.filter((t) => t.status === 'completed');
  const overdueTasks = dataset.tasks.filter(
    (t) => t.status !== 'completed' && t.dueDate < REFERENCE_DATE_STR
  );
  const pendingTasks = dataset.tasks.filter((t) => t.status !== 'completed');
  const completionPct =
    dataset.tasks.length > 0 ? Math.round((completedTasks.length / dataset.tasks.length) * 100) : 0;

  const estPlanned = completedTasks.reduce((a, t) => a + t.plannedMinutes, 0);
  const estActual = completedTasks.reduce((a, t) => a + t.actualMinutes, 0);
  const estimationRatio = estPlanned > 0 ? Number((estActual / estPlanned).toFixed(2)) : null;
  const estimationCaption =
    estimationRatio === null
      ? 'Complete tasks to measure schedule realism'
      : `Tasks take ~${estimationRatio}× planned time`;

  const prioritized = [...dataset.tasks].sort((a, b) => {
    const rank = (t: StudyTask) => {
      if (t.status !== 'completed' && t.dueDate < REFERENCE_DATE_STR) return 0;
      if (t.status !== 'completed') return 1;
      return 2;
    };
    return rank(a) - rank(b) || (a.dueDate < b.dueDate ? -1 : 1);
  });

  const linkedSessionsByTask: Record<string, StudySession[]> = {};
  for (const s of dataset.sessions) {
    if (s.taskId) {
      if (!linkedSessionsByTask[s.taskId]) linkedSessionsByTask[s.taskId] = [];
      linkedSessionsByTask[s.taskId].push(s);
    }
  }

  // Smart Study Signals (Closed-Loop Actionable Insights)
  const topSubj = subjectsDist[0];
  const peakSlot = [...circadian].sort((a, b) => b.seconds - a.seconds)[0];
  const insights: SmartInsight[] = [];

  if (topSubj) {
    insights.push({
      id: 'ins-top',
      tone: 'teal',
      title: `${topSubj.name} leads your focus`,
      body: `${formatDurationSeconds(topSubj.actualSeconds)} logged (${topSubj.sharePercent}% share)${
        topSubj.deltaPercent !== null ? `, ${topSubj.deltaPercent >= 0 ? 'up' : 'down'} ${Math.abs(topSubj.deltaPercent)}% vs prior period` : ''
      }.`,
      impactChip: `${topSubj.sharePercent}% share`,
      ctaLabel: `Inspect ${topSubj.name} →`,
      actionType: 'inspect_subject',
      actionPayload: topSubj.name,
    });
  }

  if (neglectedSubjects.length > 0) {
    const neg = neglectedSubjects[0];
    insights.push({
      id: 'ins-neglected',
      tone: 'amber',
      title: `${neg.subject} planned but unlogged`,
      body: `${formatMinutes(neg.plannedMinutes)} scheduled in this range with 0m recorded. Add a short 25m starter block.`,
      impactChip: '0m logged',
      ctaLabel: 'Review Activity →',
      actionType: 'scroll_activity',
    });
  }

  if (overdueTasks.length > 0) {
    insights.push({
      id: 'ins-overdue',
      tone: 'rose',
      title: `${overdueTasks.length} overdue planner task${overdueTasks.length > 1 ? 's' : ''}`,
      body: `"${overdueTasks[0].title}" has ${formatMinutes(
        Math.max(0, overdueTasks[0].plannedMinutes - overdueTasks[0].actualMinutes)
      )} remaining.`,
      impactChip: `${overdueTasks.length} overdue`,
      ctaLabel: 'View Overdue Tasks →',
      actionType: 'open_tasks_modal',
    });
  }

  if (peakSlot && peakSlot.seconds > 0) {
    insights.push({
      id: 'ins-peak',
      tone: 'sky',
      title: `Peak deep work in ${peakSlot.label}`,
      body: `${peakSlot.sharePct}% of focus happens during ${peakSlot.windowLabel} with ${formatDurationSeconds(
        peakSlot.avgSessionSeconds
      )} average block length.`,
      impactChip: `${formatDurationSeconds(peakSlot.avgSessionSeconds)} avg`,
      ctaLabel: 'Switch to 30D →',
      actionType: 'switch_30d',
    });
  }

  return {
    meta: { startISO, endISO, periodDays, prevStartISO, prevEndISO },
    hero: {
      totalActualSeconds,
      prevActualSeconds,
      actualDeltaPercent,
      actualDeltaSeconds,
      dailyGoalAvgPct,
      totalSessions,
      avgSessionSeconds,
      longestSessionSeconds,
      dailyAvgSeconds,
      dailySessionSpark,
      dailyAvgSessionSpark,
      dailyMinutesSpark,
      streakDots,
    },
    distribution: {
      subjects: subjectsDist,
      activities: activitiesDist,
      neglectedSubjects,
    },
    plannedVsActual: {
      totalPlannedSeconds,
      totalActualSeconds,
      adherencePct,
      varianceSeconds,
      subjectComparison,
    },
    activity: {
      dailySeries,
      hourlySeries,
      weeklySeries,
      monthlySeries,
      trailing7Series,
      dayStripBlocks,
    },
    consistency: {
      currentStreak,
      bestStreak,
      activeDaysCount,
      consistencyPct,
      dailyTargetMinutes: dataset.dailyTargetMinutes,
      todaySeconds,
      todayRemainingSeconds,
      weeklyActualSeconds,
      weeklyTargetSeconds,
      weeklyPct,
      weeklyExpectedPacePct,
      calendarMatrix,
    },
    focusRhythm: {
      deepWorkPct,
      deepWorkSeconds,
      durationBuckets,
      circadian,
    },
    academic: {
      attempted,
      avgScorePct,
      avgAccuracyPct,
      bestScorePct,
      gapDiagnostic,
      trendSeries: periodTests,
      subjectRoi,
    },
    tasks: {
      total: dataset.tasks.length,
      completed: completedTasks.length,
      pending: pendingTasks.length,
      overdue: overdueTasks.length,
      completionPct,
      estimationRatio,
      estimationCaption,
      prioritized,
      linkedSessionsByTask,
    },
    insights,
  };
}

// ============================================================================
// SECTION 3: SVG ICONS, MOTION PRIMITIVES & INTERACTIVE SMART CHARTS
// ============================================================================

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

/* ============================================================================
 * 1. CRISP INLINE SVG ICON SYSTEM (1:1 MATCH WITH PROTOTYPE)
 * ========================================================================== */
export type IconName =
  | 'share'
  | 'copy'
  | 'sun'
  | 'moon'
  | 'refresh'
  | 'calendar'
  | 'zap'
  | 'timer'
  | 'clock'
  | 'flame'
  | 'pie'
  | 'target'
  | 'barChart'
  | 'layers'
  | 'compass'
  | 'award'
  | 'listTodo'
  | 'sparkles'
  | 'home'
  | 'chevronUp'
  | 'chevronDown'
  | 'chevronLeft'
  | 'chevronRight'
  | 'check'
  | 'x'
  | 'search';

export const SvgIcon: React.FC<{ name: IconName; size?: number; color?: string }> = ({
  name,
  size = 16,
  color = '#0F172A',
}) => {
  const common = {
    stroke: color,
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'share' && (
        <>
          <Circle cx="18" cy="5" r="3" {...common} />
          <Circle cx="6" cy="12" r="3" {...common} />
          <Circle cx="18" cy="19" r="3" {...common} />
          <Line x1="8.59" y1="13.51" x2="15.42" y2="17.49" {...common} />
          <Line x1="15.41" y1="6.51" x2="8.59" y2="10.49" {...common} />
        </>
      )}
      {name === 'copy' && (
        <>
          <Rect x="8" y="8" width="14" height="14" rx="2" {...common} />
          <Path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" {...common} />
        </>
      )}
      {name === 'sun' && (
        <>
          <Circle cx="12" cy="12" r="4" {...common} />
          <Path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" {...common} />
        </>
      )}
      {name === 'moon' && (
        <Path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" {...common} />
      )}
      {name === 'refresh' && (
        <>
          <Path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" {...common} />
          <Path d="M3 3v5h5" {...common} />
          <Path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" {...common} />
          <Path d="M16 16h5v5" {...common} />
        </>
      )}
      {name === 'calendar' && (
        <>
          <Rect x="3" y="4" width="18" height="18" rx="2" {...common} />
          <Line x1="16" y1="2" x2="16" y2="6" {...common} />
          <Line x1="8" y1="2" x2="8" y2="6" {...common} />
          <Line x1="3" y1="10" x2="21" y2="10" {...common} />
        </>
      )}
      {name === 'zap' && (
        <Path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" {...common} />
      )}
      {name === 'timer' && (
        <>
          <Line x1="10" y1="2" x2="14" y2="2" {...common} />
          <Line x1="12" y1="14" x2="15" y2="11" {...common} />
          <Circle cx="12" cy="14" r="8" {...common} />
        </>
      )}
      {name === 'clock' && (
        <>
          <Circle cx="12" cy="12" r="10" {...common} />
          <Polyline points="12 6 12 12 16 14" {...common} />
        </>
      )}
      {name === 'flame' && (
        <Path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" {...common} />
      )}
      {name === 'pie' && (
        <>
          <Path d="M21.21 15.89A10 10 0 1 1 8 2.83" {...common} />
          <Path d="M22 12A10 10 0 0 0 12 2v10z" {...common} />
        </>
      )}
      {name === 'target' && (
        <>
          <Circle cx="12" cy="12" r="10" {...common} />
          <Circle cx="12" cy="12" r="6" {...common} />
          <Circle cx="12" cy="12" r="2" {...common} />
        </>
      )}
      {name === 'barChart' && (
        <>
          <Line x1="18" y1="20" x2="18" y2="10" {...common} />
          <Line x1="12" y1="20" x2="12" y2="4" {...common} />
          <Line x1="6" y1="20" x2="6" y2="14" {...common} />
        </>
      )}
      {name === 'layers' && (
        <>
          <Path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z" {...common} />
          <Path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65" {...common} />
          <Path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65" {...common} />
        </>
      )}
      {name === 'compass' && (
        <>
          <Circle cx="12" cy="12" r="10" {...common} />
          <Path d="m16.24 7.76-2.12 6.36-6.36 2.12 2.12-6.36 6.36-2.12z" {...common} />
        </>
      )}
      {name === 'award' && (
        <>
          <Circle cx="12" cy="8" r="6" {...common} />
          <Path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11" {...common} />
        </>
      )}
      {name === 'listTodo' && (
        <>
          <Rect x="3" y="5" width="6" height="6" rx="1" {...common} />
          <Path d="m3 17 2 2 4-4" {...common} />
          <Line x1="13" y1="6" x2="21" y2="6" {...common} />
          <Line x1="13" y1="12" x2="21" y2="12" {...common} />
          <Line x1="13" y1="18" x2="21" y2="18" {...common} />
        </>
      )}
      {name === 'sparkles' && (
        <Path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" {...common} />
      )}
      {name === 'home' && (
        <>
          <Path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" {...common} />
          <Polyline points="9 22 9 12 15 12 15 22" {...common} />
        </>
      )}
      {name === 'chevronUp' && <Polyline points="18 15 12 9 6 15" {...common} />}
      {name === 'chevronDown' && <Polyline points="6 9 12 15 18 9" {...common} />}
      {name === 'chevronLeft' && <Polyline points="15 18 9 12 15 6" {...common} />}
      {name === 'chevronRight' && <Polyline points="9 6 15 12 9 18" {...common} />}
      {name === 'check' && <Polyline points="20 6 9 17 4 12" {...common} />}
      {name === 'x' && (
        <>
          <Line x1="18" y1="6" x2="6" y2="18" {...common} />
          <Line x1="6" y1="6" x2="18" y2="18" {...common} />
        </>
      )}
      {name === 'search' && (
        <>
          <Circle cx="11" cy="11" r="8" {...common} />
          <Line x1="21" y1="21" x2="16.65" y2="16.65" {...common} />
        </>
      )}
    </Svg>
  );
};

/* ============================================================================
 * 2. GLIDING SEGMENTED CONTROL (SPRING INDICATOR, ZERO BLINK)
 * ========================================================================== */
export interface SegmentOption<T extends string> {
  id: T;
  label: string;
  icon?: IconName;
}

export function GlidingSegmentedControl<T extends string>({
  options,
  activeId,
  onSelect,
  theme,
  variant = 'compact',
  fullWidth = false,
}: {
  options: Array<SegmentOption<T>>;
  activeId: T;
  onSelect: (id: T) => void;
  theme: ThemePalette;
  variant?: 'range' | 'compact';
  fullWidth?: boolean;
}) {
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});
  const translateX = useRef(new Animated.Value(0)).current;
  const pillWidth = useRef(new Animated.Value(0)).current;
  const hasInitialized = useRef(false);

  const activeLayout = layouts[activeId];

  useEffect(() => {
    if (!activeLayout) return;
    if (!hasInitialized.current) {
      translateX.setValue(activeLayout.x);
      pillWidth.setValue(activeLayout.width);
      hasInitialized.current = true;
      return;
    }
    Animated.parallel([
      Animated.timing(translateX, {
        toValue: activeLayout.x,
        duration: 240,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: false,
      }),
      Animated.timing(pillWidth, {
        toValue: activeLayout.width,
        duration: 240,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: false,
      }),
    ]).start();
  }, [activeLayout?.x, activeLayout?.width, translateX, pillWidth]);

  const isRange = variant === 'range';

  return (
    <View
      style={[
        chartStyles.segContainer,
        {
          backgroundColor: isRange ? theme.card : theme.segBg,
          borderColor: theme.cardBorder,
          borderRadius: isRange ? 16 : 11,
          padding: isRange ? 4 : 2,
          width: fullWidth ? '100%' : undefined,
        },
      ]}
    >
      <View style={chartStyles.segInnerRow}>
        {activeLayout && (
          <Animated.View
            pointerEvents="none"
            style={[
              chartStyles.segIndicator,
              {
                backgroundColor: isRange ? theme.rangeIndicator : theme.segIndicator,
                borderRadius: isRange ? 12 : 8,
                transform: [{ translateX }],
                width: pillWidth,
              },
            ]}
          />
        )}
        {options.map((opt) => {
          const isActive = opt.id === activeId;
          const textColor = isRange
            ? isActive
              ? theme.rangeActiveText
              : theme.textMuted
            : isActive
              ? theme.textPrimary
              : theme.textMuted;

          return (
            <TouchableOpacity
              key={opt.id}
              activeOpacity={0.8}
              onPress={() => onSelect(opt.id)}
              onLayout={(e: LayoutChangeEvent) => {
                const { x, width } = e.nativeEvent.layout;
                setLayouts((prev) => {
                  const existing = prev[opt.id];
                  if (existing && Math.abs(existing.x - x) < 0.5 && Math.abs(existing.width - width) < 0.5) {
                    return prev;
                  }
                  return { ...prev, [opt.id]: { x, width } };
                });
              }}
              style={[
                chartStyles.segButton,
                fullWidth && { flex: 1 },
                {
                  paddingVertical: isRange ? 8 : 4,
                  paddingHorizontal: isRange ? 8 : 8,
                },
              ]}
            >
              {opt.icon && <SvgIcon name={opt.icon} size={12} color={textColor} />}
              <Text
                numberOfLines={1}
                style={{
                  fontSize: isRange ? 12 : 10.5,
                  fontWeight: '600',
                  color: textColor,
                }}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

/* ============================================================================
 * 3. ROLLING NUMBER (SMOOTH TABULAR INTERPOLATION ON PERIOD SWITCH)
 * ========================================================================== */
export const RollingNumber: React.FC<{
  value: number;
  type: 'duration' | 'percent' | 'days' | 'number';
  animateKey: number;
  style?: object;
}> = ({ value, type, animateKey, style }) => {
  const [displayVal, setDisplayVal] = useState(value);
  const prevValRef = useRef(value);
  const lastAnimKeyRef = useRef(animateKey);

  useEffect(() => {
    const from = prevValRef.current;
    const to = value;
    prevValRef.current = to;

    if (lastAnimKeyRef.current === animateKey || from === to) {
      setDisplayVal(to);
      return;
    }
    lastAnimKeyRef.current = animateKey;

    const duration = 340;
    const start = Date.now();
    let rafId = 0;

    const tick = () => {
      const elapsed = Date.now() - start;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const cur = from + (to - from) * eased;
      setDisplayVal(t >= 1 ? to : cur);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, animateKey]);

  const formatted = useMemo(() => {
    if (type === 'duration') return formatDurationSeconds(displayVal);
    if (type === 'percent') return `${Math.round(displayVal)}%`;
    if (type === 'days') return `${Math.round(displayVal)}d`;
    return String(Math.round(displayVal));
  }, [displayVal, type]);

  return (
    <Text numberOfLines={1} style={[{ fontVariant: ['tabular-nums'] }, style]}>
      {formatted}
    </Text>
  );
};

/* ============================================================================
 * 4. SMOOTH ACCORDION WRAPPER
 * ========================================================================== */
export const triggerSmoothLayout = () => {
  LayoutAnimation.configureNext({
    duration: 240,
    create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
    update: { type: LayoutAnimation.Types.easeInEaseOut },
    delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
  });
};

/* ============================================================================
 * 5. SMART DUAL CONCENTRIC ACTIVITY RINGS (192PX, >100% LAP GLOW, IN-PLACE FOCUS)
 * ========================================================================== */
export const SmartActivityRings: React.FC<{
  goalPct: number;
  taskPct: number;
  totalActualSeconds: number;
  ringFocus: RingFocusMode;
  onChangeFocus: (mode: RingFocusMode) => void;
  periodAnimKey: number;
  taskAnimKey: number;
  theme: ThemePalette;
}> = ({
  goalPct,
  taskPct,
  totalActualSeconds,
  ringFocus,
  onChangeFocus,
  periodAnimKey,
  taskAnimKey,
  theme,
}) => {
  const size = 192;
  const center = size / 2;
  const outerR = 80;
  const outerStroke = 12;
  const outerCirc = 2 * Math.PI * outerR;

  const innerR = 62;
  const innerStroke = 10;
  const innerCirc = 2 * Math.PI * innerR;

  const outerTarget = outerCirc - (Math.min(100, Math.max(0, goalPct)) / 100) * outerCirc;
  const hasOverLap = goalPct > 100;
  const lapPct = hasOverLap ? Math.min(100, Math.max(8, goalPct - 100)) : 0;
  const lapTarget = outerCirc - (lapPct / 100) * outerCirc;
  const innerTarget = innerCirc - (Math.min(100, Math.max(0, taskPct)) / 100) * innerCirc;

  const outerOffsetAnim = useRef(new Animated.Value(outerTarget)).current;
  const lapOffsetAnim = useRef(new Animated.Value(lapTarget)).current;
  const innerOffsetAnim = useRef(new Animated.Value(innerTarget)).current;

  const prevPeriodKey = useRef(periodAnimKey);
  const prevTaskKey = useRef(taskAnimKey);

  // Period change sweeps outer, lap, and inner rings from 0%
  useEffect(() => {
    if (prevPeriodKey.current === periodAnimKey) {
      outerOffsetAnim.setValue(outerTarget);
      lapOffsetAnim.setValue(lapTarget);
      return;
    }
    prevPeriodKey.current = periodAnimKey;
    outerOffsetAnim.setValue(outerCirc);
    lapOffsetAnim.setValue(outerCirc);
    innerOffsetAnim.setValue(innerCirc);

    Animated.parallel([
      Animated.timing(outerOffsetAnim, {
        toValue: outerTarget,
        duration: 580,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: false,
      }),
      Animated.timing(lapOffsetAnim, {
        toValue: lapTarget,
        duration: 640,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: false,
      }),
      Animated.timing(innerOffsetAnim, {
        toValue: innerTarget,
        duration: 520,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: false,
      }),
    ]).start();
  }, [periodAnimKey, outerTarget, lapTarget, innerTarget, outerCirc, innerCirc]);

  // Inline task toggle smoothly sweeps ONLY the inner task ring without touching outer ring
  useEffect(() => {
    if (prevTaskKey.current === taskAnimKey) {
      innerOffsetAnim.setValue(innerTarget);
      return;
    }
    prevTaskKey.current = taskAnimKey;
    Animated.timing(innerOffsetAnim, {
      toValue: innerTarget,
      duration: 420,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: false,
    }).start();
  }, [taskAnimKey, innerTarget]);

  const outerOpacity = ringFocus === 'tasks' ? 0.28 : 1;
  const innerOpacity = ringFocus === 'goal' ? 0.28 : 1;

  let topLabel = 'RECORDED';
  let subLabel = `${goalPct}% goal`;
  let subColor = theme.accentTeal;
  if (ringFocus === 'goal') {
    topLabel = 'STUDY GOAL';
    subLabel = goalPct >= 100 ? 'Target met' : `${Math.max(0, 100 - goalPct)}% to goal`;
  } else if (ringFocus === 'tasks') {
    topLabel = 'TASKS DONE';
    subLabel = 'Planner rate';
    subColor = theme.accentViolet;
  }

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Defs>
          <LinearGradient id="sakhaGoalGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#0D9488" />
            <Stop offset="100%" stopColor="#0284C7" />
          </LinearGradient>
          <LinearGradient id="sakhaLapGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#34D399" />
            <Stop offset="100%" stopColor="#2DD4BF" />
          </LinearGradient>
          <LinearGradient id="sakhaTaskGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#7C3AED" />
            <Stop offset="100%" stopColor="#38BDF8" />
          </LinearGradient>
        </Defs>
        <G rotation={-90} origin={`${center}, ${center}`}>
          <Circle cx={center} cy={center} r={outerR} fill="none" stroke={theme.trackOuter} strokeWidth={outerStroke} />
          <AnimatedCircle
            cx={center}
            cy={center}
            r={outerR}
            fill="none"
            stroke="url(#sakhaGoalGrad)"
            strokeWidth={outerStroke}
            strokeLinecap="round"
            strokeDasharray={`${outerCirc} ${outerCirc}`}
            strokeDashoffset={outerOffsetAnim}
            opacity={outerOpacity}
            onPress={() => onChangeFocus(ringFocus === 'goal' ? 'all' : 'goal')}
          />
          {hasOverLap && (
            <>
              {/* Subtle glow halo under second-lap arc */}
              <AnimatedCircle
                cx={center}
                cy={center}
                r={outerR}
                fill="none"
                stroke="#0F766E"
                strokeWidth={outerStroke + 2}
                strokeLinecap="round"
                strokeDasharray={`${outerCirc} ${outerCirc}`}
                strokeDashoffset={lapOffsetAnim}
                opacity={outerOpacity * 0.25}
              />
              <AnimatedCircle
                cx={center}
                cy={center}
                r={outerR}
                fill="none"
                stroke="url(#sakhaLapGrad)"
                strokeWidth={outerStroke - 2}
                strokeLinecap="round"
                strokeDasharray={`${outerCirc} ${outerCirc}`}
                strokeDashoffset={lapOffsetAnim}
                opacity={outerOpacity}
                onPress={() => onChangeFocus(ringFocus === 'goal' ? 'all' : 'goal')}
              />
            </>
          )}
          <Circle cx={center} cy={center} r={innerR} fill="none" stroke={theme.trackInner} strokeWidth={innerStroke} />
          <AnimatedCircle
            cx={center}
            cy={center}
            r={innerR}
            fill="none"
            stroke="url(#sakhaTaskGrad)"
            strokeWidth={innerStroke}
            strokeLinecap="round"
            strokeDasharray={`${innerCirc} ${innerCirc}`}
            strokeDashoffset={innerOffsetAnim}
            opacity={innerOpacity}
            onPress={() => onChangeFocus(ringFocus === 'tasks' ? 'all' : 'tasks')}
          />
        </G>
      </Svg>

      {/* Center Tap-to-Reset Readout + Micro-Hint Dots */}
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => onChangeFocus('all')}
        style={chartStyles.ringCenterBtn}
      >
        <Text style={{ fontSize: 9, fontWeight: '700', letterSpacing: 0.9, color: theme.textMuted }}>
          {topLabel}
        </Text>
        <RollingNumber
          value={
            ringFocus === 'all' ? totalActualSeconds : ringFocus === 'goal' ? goalPct : taskPct
          }
          type={ringFocus === 'all' ? 'duration' : 'percent'}
          animateKey={periodAnimKey}
          style={{
            fontSize: 21,
            fontWeight: '800',
            color: theme.textPrimary,
            marginTop: 2,
          }}
        />
        <Text style={{ fontSize: 10.5, fontWeight: '600', color: subColor, marginTop: 1 }}>
          {subLabel}
        </Text>
        <View style={{ flexDirection: 'row', gap: 4, marginTop: 6 }}>
          <View
            style={{
              width: 4.5,
              height: 4.5,
              borderRadius: 3,
              backgroundColor: theme.accentTeal,
              opacity: ringFocus === 'goal' ? 1 : 0.45,
            }}
          />
          <View
            style={{
              width: 4.5,
              height: 4.5,
              borderRadius: 3,
              backgroundColor: theme.accentViolet,
              opacity: ringFocus === 'tasks' ? 1 : 0.45,
            }}
          />
        </View>
      </TouchableOpacity>
    </View>
  );
};

/* ============================================================================
 * 6. MINI SPARKLINE WITH DASHED AVERAGE BASELINE
 * ========================================================================== */
export const MiniSparkline: React.FC<{
  values: number[];
  color: string;
  showAvgLine?: boolean;
}> = ({ values, color, showAvgLine = false }) => {
  const w = 44;
  const h = 18;
  const safe = values.length >= 2 ? values : [0, 0];
  const max = Math.max(...safe, 1);
  const min = Math.min(...safe, 0);
  const span = Math.max(1, max - min);
  const avg = safe.reduce((a, b) => a + b, 0) / safe.length;
  const avgY = h - 2 - ((avg - min) / span) * (h - 4);

  const pts = safe
    .map((v, i) => {
      const x = (i / (safe.length - 1)) * (w - 2) + 1;
      const y = h - 2 - ((v - min) / span) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      {showAvgLine && (
        <Line
          x1={1}
          y1={avgY}
          x2={w - 1}
          y2={avgY}
          stroke={color}
          strokeOpacity={0.35}
          strokeWidth={1}
          strokeDasharray="2,2"
        />
      )}
      <Polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
};

/* ============================================================================
 * 7. INTERACTIVE FOCUS DONUT CHART (SLICE LIFT + HALO + CENTER RESET)
 * ========================================================================== */
function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function buildArcPath(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

export const FocusDonutChart: React.FC<{
  items: DistributionItem[];
  totalSeconds: number;
  selectedName: string | null;
  onSelect: (name: string | null) => void;
  theme: ThemePalette;
}> = ({ items, totalSeconds, selectedName, onSelect, theme }) => {
  const size = 188;
  const cx = size / 2;
  const cy = size / 2;
  const r = 68;
  const strokeW = 20;

  const selectedItem = items.find((i) => i.name === selectedName) || null;

  let cursorAngle = 0;
  const slices = items.map((item) => {
    const rawSweep = totalSeconds > 0 ? (item.actualSeconds / totalSeconds) * 360 : 0;
    const gap = items.length > 1 ? 3.5 : 0;
    const startAngle = cursorAngle + gap / 2;
    const endAngle = cursorAngle + Math.max(2, rawSweep - gap / 2);
    cursorAngle += rawSweep;
    return { item, startAngle, endAngle: Math.min(startAngle + 359.2, endAngle) };
  });

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {items.length === 0 ? (
          <Circle cx={cx} cy={cy} r={r} fill="none" stroke={theme.trackOuter} strokeWidth={strokeW} />
        ) : (
          slices.map(({ item, startAngle, endAngle }) => {
            const isActive = selectedName === item.name;
            const isDimmed = selectedName !== null && !isActive;
            const radius = isActive ? r + 3.5 : r;
            const d = buildArcPath(cx, cy, radius, startAngle, endAngle);

            return (
              <G key={item.name}>
                {isActive && (
                  <Path
                    d={d}
                    fill="none"
                    stroke={item.color}
                    strokeWidth={strokeW + 6}
                    strokeOpacity={0.22}
                  />
                )}
                <Path
                  d={d}
                  fill="none"
                  stroke={item.color}
                  strokeWidth={isActive ? strokeW + 2 : strokeW}
                  opacity={isDimmed ? 0.35 : 1}
                  onPress={() => onSelect(isActive ? null : item.name)}
                />
              </G>
            );
          })
        )}
      </Svg>

      {/* Center Tap-to-Reset Readout */}
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => onSelect(null)}
        style={chartStyles.donutCenter}
      >
        <Text
          numberOfLines={1}
          style={{ fontSize: 9.5, fontWeight: '700', letterSpacing: 0.8, color: theme.textMuted }}
        >
          {selectedItem ? selectedItem.name.toUpperCase() : 'TOTAL'}
        </Text>
        <Text
          numberOfLines={1}
          style={{
            fontSize: 20,
            fontWeight: '800',
            color: theme.textPrimary,
            fontVariant: ['tabular-nums'],
            marginTop: 2,
          }}
        >
          {formatDurationSeconds(selectedItem ? selectedItem.actualSeconds : totalSeconds)}
        </Text>
        <Text
          style={{
            fontSize: 10.5,
            fontWeight: '600',
            color: selectedItem ? selectedItem.color : theme.accentTeal,
            marginTop: 1,
          }}
        >
          {selectedItem ? `${selectedItem.sharePercent}% · Tap to reset` : `${items.length} tracked`}
        </Text>
      </TouchableOpacity>
    </View>
  );
};

/* ============================================================================
 * 8. PLANNED VS ACTUAL SEMI-CIRCULAR GAUGE (100% NOTCH + >100% SURPLUS ZONE)
 * ========================================================================== */
export const AdherenceSemiGauge: React.FC<{
  adherencePct: number;
  animateKey: number;
  theme: ThemePalette;
}> = ({ adherencePct, animateKey, theme }) => {
  const w = 180;
  const h = 104;
  const cx = w / 2;
  const cy = 90;
  const r = 70;
  const strokeW = 12;

  // Map 0..100% onto 0..72% of the semi-circle; 100..150% spills into the emerald Surplus Zone (72..100%)
  const semiLen = Math.PI * r;
  const primaryFrac = Math.min(100, Math.max(0, adherencePct)) / 100 * 0.72;
  const surplusFrac = adherencePct > 100 ? Math.min(0.28, ((adherencePct - 100) / 50) * 0.28) : 0;
  const totalFrac = primaryFrac + surplusFrac;

  const primaryOffsetTarget = semiLen * (1 - primaryFrac);
  const totalOffsetTarget = semiLen * (1 - totalFrac);

  const primaryAnim = useRef(new Animated.Value(primaryOffsetTarget)).current;
  const totalAnim = useRef(new Animated.Value(totalOffsetTarget)).current;
  const prevKey = useRef(animateKey);

  useEffect(() => {
    if (prevKey.current === animateKey) {
      primaryAnim.setValue(primaryOffsetTarget);
      totalAnim.setValue(totalOffsetTarget);
      return;
    }
    prevKey.current = animateKey;
    primaryAnim.setValue(semiLen);
    totalAnim.setValue(semiLen);
    Animated.parallel([
      Animated.timing(primaryAnim, {
        toValue: primaryOffsetTarget,
        duration: 560,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: false,
      }),
      Animated.timing(totalAnim, {
        toValue: totalOffsetTarget,
        duration: 640,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: false,
      }),
    ]).start();
  }, [animateKey, primaryOffsetTarget, totalOffsetTarget, semiLen]);

  // Semi-circle path from left (180 deg) to right (0 deg)
  const semiPath = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;

  // 100% Target Notch at 72% along the semi-circle
  const notchAngleRad = Math.PI * (1 - 0.72);
  const nx1 = cx + (r - 9) * Math.cos(notchAngleRad);
  const ny1 = cy - (r - 9) * Math.sin(notchAngleRad);
  const nx2 = cx + (r + 9) * Math.cos(notchAngleRad);
  const ny2 = cy - (r + 9) * Math.sin(notchAngleRad);

  return (
    <View style={{ width: w, height: h, alignItems: 'center', justifyContent: 'flex-end' }}>
      <Svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        <Defs>
          <LinearGradient id="gaugePrimary" x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#0284C7" />
            <Stop offset="100%" stopColor="#14B8A6" />
          </LinearGradient>
          <LinearGradient id="gaugeSurplus" x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#10B981" />
            <Stop offset="100%" stopColor="#34D399" />
          </LinearGradient>
        </Defs>

        {/* Background Track */}
        <Path d={semiPath} fill="none" stroke={theme.trackOuter} strokeWidth={strokeW} strokeLinecap="round" />

        {/* Surplus Zone Spill (>100%) */}
        {adherencePct > 100 && (
          <AnimatedPath
            d={semiPath}
            fill="none"
            stroke="url(#gaugeSurplus)"
            strokeWidth={strokeW}
            strokeLinecap="round"
            strokeDasharray={`${semiLen} ${semiLen}`}
            strokeDashoffset={totalAnim}
          />
        )}

        {/* Primary 0–100% Arc */}
        <AnimatedPath
          d={semiPath}
          fill="none"
          stroke="url(#gaugePrimary)"
          strokeWidth={strokeW}
          strokeLinecap="round"
          strokeDasharray={`${semiLen} ${semiLen}`}
          strokeDashoffset={primaryAnim}
        />

        {/* Crisp 100% Target Notch */}
        <Line
          x1={nx1}
          y1={ny1}
          x2={nx2}
          y2={ny2}
          stroke={theme.textPrimary}
          strokeWidth={2.2}
          strokeLinecap="round"
        />
        <SvgText
          x={nx2 + 4}
          y={ny2 + 3}
          fontSize="8.5"
          fontWeight="700"
          fill={theme.textMuted}
        >
          100%
        </SvgText>
      </Svg>

      <View style={chartStyles.gaugeCenter}>
        <Text
          style={{
            fontSize: 22,
            fontWeight: '800',
            color: adherencePct >= 100 ? theme.accentEmerald : theme.textPrimary,
            fontVariant: ['tabular-nums'],
          }}
        >
          {adherencePct}%
        </Text>
        <Text style={{ fontSize: 10, fontWeight: '600', color: theme.textMuted }}>
          {adherencePct >= 100 ? 'Surplus Zone' : 'Adherence'}
        </Text>
      </View>
    </View>
  );
};

/* ============================================================================
 * 9. 24-HOUR SUBJECT COLOR FOCUS STRIP (1-DAY NATIVE)
 * ========================================================================== */
export const DayFocusStrip: React.FC<{
  blocks: HourlyStripBlock[];
  theme: ThemePalette;
}> = ({ blocks, theme }) => {
  return (
    <View style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
        <Text style={{ fontSize: 10.5, fontWeight: '700', letterSpacing: 0.6, color: theme.textMuted }}>
          24H FOCUS TIMELINE
        </Text>
        <Text style={{ fontSize: 10.5, fontWeight: '600', color: theme.accentTeal }}>
          {blocks.length} study blocks
        </Text>
      </View>
      <View
        style={{
          height: 14,
          borderRadius: 7,
          backgroundColor: theme.trackOuter,
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        {blocks.map((b) => (
          <View
            key={b.id}
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: `${b.startPct}%`,
              width: `${b.widthPct}%`,
              backgroundColor: b.color,
              borderRadius: 4,
            }}
          />
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
        {['12a', '6a', '12p', '6p', '11p'].map((t) => (
          <Text key={t} style={{ fontSize: 9.5, color: theme.textMuted, fontVariant: ['tabular-nums'] }}>
            {t}
          </Text>
        ))}
      </View>
    </View>
  );
};

/* ============================================================================
 * 10. STUDY ACTIVITY BAR CHART (TOUCH SCRUBBING, STACKED, ROLLING AVG, CLAMPED TOOLTIP)
 * ========================================================================== */
export const StudyActivityBarChart: React.FC<{
  data: ActivityBucket[];
  selectedIndex: number;
  onSelectIndex: (idx: number) => void;
  dailyTargetMinutes: number;
  barMode: 'solid' | 'stacked';
  showGoalLine: boolean;
  showRollingAvg: boolean;
  animateKey: number;
  theme: ThemePalette;
}> = ({
  data,
  selectedIndex,
  onSelectIndex,
  dailyTargetMinutes,
  barMode,
  showGoalLine,
  showRollingAvg,
  animateKey,
  theme,
}) => {
  const [chartWidth, setChartWidth] = useState(320);
  const chartHeight = 166;
  const padLeft = 28;
  const padRight = 10;
  const padTop = 26;
  const padBottom = 22;
  const plotW = Math.max(120, chartWidth - padLeft - padRight);
  const plotH = chartHeight - padTop - padBottom;

  const targetSec = dailyTargetMinutes * 60;
  const maxDataSec = Math.max(...data.map((d) => d.seconds), showGoalLine ? targetSec : 3600, 3600);
  const maxYHours = Math.ceil(maxDataSec / 3600);
  const maxYSec = Math.max(1, maxYHours) * 3600;

  const waveAnim = useRef(new Animated.Value(1)).current;
  const prevKey = useRef(animateKey);

  useEffect(() => {
    if (prevKey.current === animateKey) return;
    prevKey.current = animateKey;
    waveAnim.setValue(0.15);
    Animated.timing(waveAnim, {
      toValue: 1,
      duration: 420,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  }, [animateKey]);

  const lastScrubIdx = useRef(selectedIndex);
  const updateFromX = (localX: number) => {
    if (!data.length) return;
    const rel = Math.max(0, Math.min(plotW - 1, localX - padLeft));
    const idx = Math.max(0, Math.min(data.length - 1, Math.floor((rel / plotW) * data.length)));
    if (idx !== lastScrubIdx.current) {
      lastScrubIdx.current = idx;
      Vibration.vibrate(6);
      onSelectIndex(idx);
    }
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderGrant: (evt) => updateFromX(evt.nativeEvent.locationX),
        onPanResponderMove: (evt) => updateFromX(evt.nativeEvent.locationX),
      }),
    [data.length, plotW]
  );

  const safeIdx = Math.max(0, Math.min(data.length - 1, selectedIndex));
  const selectedItem = data[safeIdx];
  const slotW = data.length > 0 ? plotW / data.length : plotW;
  const barW = Math.max(4, Math.min(24, slotW * 0.58));

  const goalY = padTop + plotH - (targetSec / maxYSec) * plotH;

  // Rolling average polyline points
  const rollingPts =
    showRollingAvg && data.length >= 3
      ? data
          .map((d, i) => {
            const cx = padLeft + i * slotW + slotW / 2;
            const cy = padTop + plotH - (d.rollingAvgSeconds / maxYSec) * plotH;
            return `${cx.toFixed(1)},${cy.toFixed(1)}`;
          })
          .join(' ')
      : '';

  // Clamped tooltip position so it never clips edges or collides with right-edge Goal pill
  const tooltipW = 112;
  const selCenterX = padLeft + safeIdx * slotW + slotW / 2;
  const clampedTooltipX = Math.max(
    padLeft,
    Math.min(chartWidth - padRight - tooltipW, selCenterX - tooltipW / 2)
  );

  // Legend subjects for stacked mode
  const stackedSubjects = useMemo(() => {
    if (barMode !== 'stacked') return [];
    const set = new Set<string>();
    data.forEach((d) => Object.keys(d.bySubject).forEach((s) => set.add(s)));
    return Array.from(set);
  }, [barMode, data]);

  return (
    <View>
      <View
        onLayout={(e) => setChartWidth(e.nativeEvent.layout.width)}
        {...panResponder.panHandlers}
        style={{ width: '100%', height: chartHeight, position: 'relative' }}
      >
        <Animated.View style={{ opacity: waveAnim, transform: [{ scaleY: waveAnim }] }}>
          <Svg width={chartWidth} height={chartHeight}>
            <Defs>
              <LinearGradient id="barNormalGrad" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor="#38BDF8" />
                <Stop offset="100%" stopColor="#0284C7" />
              </LinearGradient>
              <LinearGradient id="barGoalGrad" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor="#2DD4BF" />
                <Stop offset="100%" stopColor="#0D9488" />
              </LinearGradient>
              <LinearGradient id="barSelectedGrad" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor="#0D9488" />
                <Stop offset="100%" stopColor="#0F766E" />
              </LinearGradient>
            </Defs>

            {/* Horizontal Gridlines & Y Labels */}
            {[0, 0.5, 1].map((frac, idx) => {
              const y = padTop + plotH - frac * plotH;
              const labelHrs = Math.round(maxYHours * frac);
              return (
                <G key={idx}>
                  <Line
                    x1={padLeft}
                    y1={y}
                    x2={chartWidth - padRight}
                    y2={y}
                    stroke={theme.divider}
                    strokeWidth={1}
                  />
                  <SvgText
                    x={padLeft - 6}
                    y={y + 3}
                    fontSize="9.5"
                    fill={theme.textMuted}
                    textAnchor="end"
                  >
                    {labelHrs === 0 ? '0' : `${labelHrs}h`}
                  </SvgText>
                </G>
              );
            })}

            {/* Daily Goal Dashed Reference Line */}
            {showGoalLine && goalY >= padTop && goalY <= padTop + plotH && (
              <G>
                <Line
                  x1={padLeft}
                  y1={goalY}
                  x2={chartWidth - padRight}
                  y2={goalY}
                  stroke={theme.accentTeal}
                  strokeWidth={1.2}
                  strokeDasharray="3,3"
                  strokeOpacity={0.7}
                />
                <SvgText
                  x={chartWidth - padRight}
                  y={goalY - 4}
                  fontSize="8.5"
                  fontWeight="700"
                  fill={theme.accentTeal}
                  textAnchor="end"
                >
                  Goal {Math.round(dailyTargetMinutes / 60)}h
                </SvgText>
              </G>
            )}

            {/* Selected Vertical Scrub Highlight Band */}
            {selectedItem && (
              <Rect
                x={padLeft + safeIdx * slotW + (slotW - barW) / 2 - 3}
                y={padTop}
                width={barW + 6}
                height={plotH}
                rx={6}
                fill={theme.accentTeal}
                fillOpacity={0.08}
              />
            )}

            {/* Bars (Solid or Stacked by Subject) */}
            {data.map((entry, idx) => {
              const x = padLeft + idx * slotW + (slotW - barW) / 2;
              const barH = entry.seconds > 0 ? Math.max(4, (entry.seconds / maxYSec) * plotH) : 3;
              const y = padTop + plotH - barH;
              const isSelected = idx === safeIdx;

              if (barMode === 'stacked' && entry.seconds > 0) {
                const segs = Object.entries(entry.bySubject).sort((a, b) => b[1] - a[1]);
                let curBottom = padTop + plotH;
                return (
                  <G key={entry.key}>
                    {segs.map(([subj, sec], sIdx) => {
                      const segH = Math.max(2, (sec / entry.seconds) * barH);
                      const segY = curBottom - segH;
                      curBottom = segY;
                      return (
                        <Rect
                          key={subj}
                          x={x}
                          y={segY}
                          width={barW}
                          height={Math.max(1.5, segH - (segs.length > 1 ? 1 : 0))}
                          rx={sIdx === segs.length - 1 ? 4 : 1.5}
                          fill={getSubjectColor(subj)}
                          opacity={isSelected ? 1 : 0.88}
                        />
                      );
                    })}
                  </G>
                );
              }

              const fill = isSelected
                ? 'url(#barSelectedGrad)'
                : entry.goalMet
                  ? 'url(#barGoalGrad)'
                  : entry.seconds > 0
                    ? 'url(#barNormalGrad)'
                    : theme.barEmpty;

              return (
                <Rect
                  key={entry.key}
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  rx={Math.min(5, barW / 2)}
                  fill={fill}
                />
              );
            })}

            {/* Rolling Average Smooth Curve */}
            {rollingPts.length > 0 && (
              <Polyline
                points={rollingPts}
                fill="none"
                stroke={theme.isDark ? '#38BDF8' : '#0F172A'}
                strokeOpacity={0.45}
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* X-Axis Labels */}
            {data.map((entry, idx) => {
              const showLabel =
                data.length <= 10 || idx === 0 || idx === data.length - 1 || idx % 5 === 0 || idx === safeIdx;
              if (!showLabel || !entry.label) return null;
              const cx = padLeft + idx * slotW + slotW / 2;
              return (
                <SvgText
                  key={`xl-${entry.key}`}
                  x={cx}
                  y={chartHeight - 5}
                  fontSize="9.5"
                  fontWeight={idx === safeIdx ? '700' : '500'}
                  fill={idx === safeIdx ? theme.textPrimary : theme.textMuted}
                  textAnchor="middle"
                >
                  {entry.label}
                </SvgText>
              );
            })}
          </Svg>
        </Animated.View>

        {/* Floating Clamped Tooltip Pill */}
        {selectedItem && (
          <View
            pointerEvents="none"
            style={[
              chartStyles.chartTooltip,
              {
                left: clampedTooltipX,
                width: tooltipW,
                backgroundColor: theme.isDark ? '#F8FAFC' : '#0F172A',
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={{
                fontSize: 10,
                fontWeight: '700',
                color: theme.isDark ? '#0F172A' : '#FFFFFF',
                fontVariant: ['tabular-nums'],
                textAlign: 'center',
              }}
            >
              {selectedItem.fullLabel} · {formatDurationSeconds(selectedItem.seconds)}
            </Text>
          </View>
        )}
      </View>

      {/* Stacked Subject Legend */}
      {barMode === 'stacked' && stackedSubjects.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 }}>
          {stackedSubjects.map((s) => (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: getSubjectColor(s) }} />
              <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textSecondary }}>{s}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
};

/* ============================================================================
 * 11. ACADEMIC SCORE & ACCURACY AREA CHART (70% CUTOFF + DRAW-IN + NODES)
 * ========================================================================== */
export const TestTrendAreaChart: React.FC<{
  data: MockTestRecord[];
  selectedIdx: number;
  onSelectIdx: (idx: number) => void;
  animateKey: number;
  theme: ThemePalette;
}> = ({ data, selectedIdx, onSelectIdx, animateKey, theme }) => {
  const [w, setW] = useState(310);
  const h = 148;
  const padL = 32;
  const padR = 14;
  const padT = 14;
  const padB = 22;
  const plotW = Math.max(120, w - padL - padR);
  const plotH = h - padT - padB;

  const minY = 50;
  const maxY = 100;
  const yFor = (pct: number) => padT + plotH - ((Math.max(minY, Math.min(maxY, pct)) - minY) / (maxY - minY)) * plotH;
  const xFor = (idx: number) =>
    data.length <= 1 ? padL + plotW / 2 : padL + (idx / (data.length - 1)) * plotW;

  const buildSmoothPath = (vals: number[]) => {
    if (!vals.length) return '';
    return vals
      .map((v, i) => {
        const x = xFor(i);
        const y = yFor(v);
        if (i === 0) return `M ${x.toFixed(1)} ${y.toFixed(1)}`;
        const px = xFor(i - 1);
        const py = yFor(vals[i - 1]);
        const cx = (px + x) / 2;
        return `C ${cx.toFixed(1)} ${py.toFixed(1)}, ${cx.toFixed(1)} ${y.toFixed(1)}, ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const scorePath = buildSmoothPath(data.map((d) => d.scorePct));
  const accPath = buildSmoothPath(data.map((d) => d.accuracyPct));
  const areaPath =
    data.length >= 2
      ? `${scorePath} L ${xFor(data.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xFor(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const drawFade = useRef(new Animated.Value(1)).current;
  const prevKey = useRef(animateKey);
  useEffect(() => {
    if (prevKey.current === animateKey) return;
    prevKey.current = animateKey;
    drawFade.setValue(0.15);
    Animated.timing(drawFade, {
      toValue: 1,
      duration: 580,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  }, [animateKey]);

  const cutoffY = yFor(70);

  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 14, marginBottom: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <View style={{ width: 10, height: 2.5, borderRadius: 2, backgroundColor: '#0284C7' }} />
          <Text style={{ fontSize: 10.5, fontWeight: '600', color: theme.textMuted }}>Score %</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <View style={{ width: 10, height: 2.5, borderRadius: 2, backgroundColor: '#14B8A6' }} />
          <Text style={{ fontSize: 10.5, fontWeight: '600', color: theme.textMuted }}>Accuracy %</Text>
        </View>
      </View>

      <Animated.View style={{ opacity: drawFade }}>
        <Svg width={w} height={h}>
          <Defs>
            <LinearGradient id="scoreAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0%" stopColor="#0284C7" stopOpacity="0.22" />
              <Stop offset="100%" stopColor="#0284C7" stopOpacity="0.01" />
            </LinearGradient>
          </Defs>

          {[50, 75, 100].map((v) => {
            const y = yFor(v);
            return (
              <G key={v}>
                <Line x1={padL} y1={y} x2={w - padR} y2={y} stroke={theme.divider} strokeWidth={1} />
                <SvgText x={padL - 5} y={y + 3} fontSize="9.5" fill={theme.textMuted} textAnchor="end">
                  {v}%
                </SvgText>
              </G>
            );
          })}

          {/* 70% Target Cutoff Reference Line */}
          <Line
            x1={padL}
            y1={cutoffY}
            x2={w - padR}
            y2={cutoffY}
            stroke="#F59E0B"
            strokeWidth={1.3}
            strokeDasharray="3,3"
          />
          <SvgText x={w - padR} y={cutoffY - 4} fontSize="8.5" fontWeight="700" fill="#F59E0B" textAnchor="end">
            70% Target
          </SvgText>

          {areaPath.length > 0 && <Path d={areaPath} fill="url(#scoreAreaGrad)" />}
          <Path d={scorePath} fill="none" stroke="#0284C7" strokeWidth={2.25} strokeLinecap="round" />
          <Path
            d={accPath}
            fill="none"
            stroke="#14B8A6"
            strokeWidth={1.8}
            strokeDasharray="4,3"
            strokeLinecap="round"
          />

          {data.map((t, idx) => {
            const cx = xFor(idx);
            const cy = yFor(t.scorePct);
            const isSel = idx === selectedIdx;
            return (
              <G key={t.id}>
                <Circle
                  cx={cx}
                  cy={cy}
                  r={isSel ? 6 : 4}
                  fill={isSel ? '#0284C7' : theme.card}
                  stroke="#0284C7"
                  strokeWidth={2}
                  onPress={() => onSelectIdx(idx)}
                />
                <SvgText
                  x={cx}
                  y={h - 5}
                  fontSize="9.5"
                  fontWeight={isSel ? '700' : '500'}
                  fill={isSel ? theme.accentSky : theme.textMuted}
                  textAnchor="middle"
                >
                  {formatCompactDate(t.date)}
                </SvgText>
              </G>
            );
          })}
        </Svg>
      </Animated.View>
    </View>
  );
};

/* ============================================================================
 * 12. SHIMMER LOADING SKELETON (EXACT BENTO GEOMETRY)
 * ========================================================================== */
export const ShimmerSkeleton: React.FC<{ theme: ThemePalette }> = ({ theme }) => {
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.9, duration: 750, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 750, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const blockBg = theme.isDark ? '#1E293B' : '#E2E8F0';

  return (
    <Animated.View style={{ opacity: pulse, gap: 16 }}>
      {/* Hero Skeleton */}
      <View
        style={{
          backgroundColor: theme.card,
          borderRadius: 20,
          padding: 18,
          borderWidth: 1,
          borderColor: theme.cardBorder,
          alignItems: 'center',
          gap: 16,
        }}
      >
        <View style={{ width: 170, height: 170, borderRadius: 85, borderWidth: 16, borderColor: blockBg }} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, width: '100%' }}>
          {[1, 2, 3, 4].map((i) => (
            <View
              key={i}
              style={{
                width: '48%',
                height: 76,
                borderRadius: 14,
                backgroundColor: blockBg,
              }}
            />
          ))}
        </View>
      </View>

      {/* Secondary Card Skeletons */}
      {[1, 2, 3].map((k) => (
        <View
          key={k}
          style={{
            backgroundColor: theme.card,
            borderRadius: 20,
            padding: 18,
            borderWidth: 1,
            borderColor: theme.cardBorder,
            gap: 12,
          }}
        >
          <View style={{ width: 150, height: 18, borderRadius: 6, backgroundColor: blockBg }} />
          <View style={{ width: '100%', height: 120, borderRadius: 14, backgroundColor: blockBg }} />
        </View>
      ))}
    </Animated.View>
  );
};

const chartStyles = StyleSheet.create({
  segContainer: {
    borderWidth: 1,
  },
  segInnerRow: {
    flexDirection: 'row',
    position: 'relative',
    alignItems: 'center',
  },
  segIndicator: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
  },
  segButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    zIndex: 2,
  },
  ringCenterBtn: {
    position: 'absolute',
    width: 104,
    height: 104,
    borderRadius: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  donutCenter: {
    position: 'absolute',
    width: 108,
    height: 108,
    borderRadius: 54,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  gaugeCenter: {
    position: 'absolute',
    bottom: 8,
    alignItems: 'center',
  },
  chartTooltip: {
    position: 'absolute',
    top: 2,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    elevation: 3,
  },
});

// ============================================================================
// SECTION 4: MAIN STATISTICS SCREEN COMPONENT, MODALS & STYLES
// ============================================================================

interface StatisticsScreenProps {
  /** Optional external dataset from Supabase / StoreProvider; falls back to prototype dataset */
  initialDataset?: StudyDataset;
  /** Optional initial dark mode state from ThemeProvider */
  initialDark?: boolean;
}

const WEEKDAY_HEADERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const StatisticsScreen: React.FC<StatisticsScreenProps> = ({
  initialDataset,
  initialDark,
}) => {
  const { scheme } = useTheme();
  const { state } = useStore();
  const historyKey = getUserScopedStorageKey(HISTORY_KEY, state.user?.id);
  const historyRequestId = useRef(0);
  const [liveSessions, setLiveSessions] = useState<NormalizedFocusSession[]>([]);

  const loadHistory = useCallback(async () => {
    const requestId = ++historyRequestId.current;
    try {
      const raw = await AsyncStorage.getItem(historyKey);
      const storedRecords: unknown[] = raw ? JSON.parse(raw) : [];
      const mergedRecords = [
        ...(Array.isArray(state.focusHistory) ? state.focusHistory : []),
        ...(Array.isArray(storedRecords) ? storedRecords : []),
      ];
      const loaded = normalizeFocusSessions(mergedRecords);
      if (requestId === historyRequestId.current) {
        setLiveSessions(loaded);
      }
    } catch {
      // Fall back to in-memory focusHistory if AsyncStorage read fails
      const loaded = normalizeFocusSessions(
        Array.isArray(state.focusHistory) ? state.focusHistory : []
      );
      if (requestId === historyRequestId.current) {
        setLiveSessions(loaded);
      }
    }
  }, [historyKey, state.focusHistory]);

  useFocusEffect(
    useCallback(() => {
      void loadHistory();
      return () => {
        historyRequestId.current += 1;
      };
    }, [loadHistory])
  );

  const liveDataset = useMemo(
    () => mapStoreToStudyDataset(state, liveSessions),
    [state, liveSessions]
  );

  // Core Dataset & Theme
  const { isTabletOrLarger, isExpandedOrLarger, isShortViewport, height, gutter } = useResponsiveLayout();
  const [dataset, setDataset] = useState<StudyDataset>(() => initialDataset || liveDataset);
  const [isDark, setIsDark] = useState<boolean>(initialDark ?? scheme === 'dark');
  const theme: ThemePalette = isDark ? DARK_THEME : LIGHT_THEME;

  useEffect(() => {
    if (!initialDataset) {
      setDataset(liveDataset);
    }
  }, [initialDataset, liveDataset]);

  useEffect(() => {
    if (initialDark === undefined) {
      setIsDark(scheme === 'dark');
    }
  }, [initialDark, scheme]);

  // Temporal Range & Period Animation Key (ONLY increments on range change -> zero jitter)
  const [rangePreset, setRangePreset] = useState<RangePreset>('7D');
  const previousRangePresetRef = useRef<RangePreset>('7D');
  const [customStartISO, setCustomStartISO] = useState<string>(shiftISO(REFERENCE_DATE_STR, -6));
  const [customEndISO, setCustomEndISO] = useState<string>(REFERENCE_DATE_STR);
  const [draftStartISO, setDraftStartISO] = useState<string>(shiftISO(REFERENCE_DATE_STR, -6));
  const [draftEndISO, setDraftEndISO] = useState<string>(REFERENCE_DATE_STR);
  const [focusedCustomField, setFocusedCustomField] = useState<'from' | 'to'>('from');
  const [customDatePickerField, setCustomDatePickerField] = useState<'from' | 'to' | null>(null);
  const [showCustomPicker, setShowCustomPicker] = useState<boolean>(false);
  const [periodAnimKey, setPeriodAnimKey] = useState<number>(1);
  const [taskRingAnimKey, setTaskRingAnimKey] = useState<number>(1);

  // Local Interactive States (Update in-place without re-animating Hero rings or top bar)
  const [ringFocus, setRingFocus] = useState<RingFocusMode>('all');
  const [distributionTab, setDistributionTab] = useState<DistributionTab>('subjects');
  const [selectedSlice, setSelectedSlice] = useState<string | null>(null);
  const [showPlannedBySubject, setShowPlannedBySubject] = useState<boolean>(false);
  const [activityView, setActivityView] = useState<ActivityViewMode>('daily');
  const [activityBarMode, setActivityBarMode] = useState<ActivityBarMode>('stacked');
  const [selectedActivityIdx, setSelectedActivityIdx] = useState<number>(6);
  const [selectedCircadian, setSelectedCircadian] = useState<CircadianSlotId>('morning');
  const [academicTab, setAcademicTab] = useState<AcademicTab>('trend');
  const [selectedTestIdx, setSelectedTestIdx] = useState<number>(0);
  const [expandedTaskIds, setExpandedTaskIds] = useState<Record<string, boolean>>({});

  // Collapsible Sections
  const [openFocusRhythm, setOpenFocusRhythm] = useState<boolean>(true);
  const [openAcademic, setOpenAcademic] = useState<boolean>(true);
  const [openInsights, setOpenInsights] = useState<boolean>(true);

  // Modals & Toast
  const [showAllTasksModal, setShowAllTasksModal] = useState<boolean>(false);
  const [taskFilter, setTaskFilter] = useState<TaskFilterMode>('all');
  const [taskSearch, setTaskSearch] = useState<string>('');
  const [showShareModal, setShowShareModal] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sticky Scroll Context Pill & Section Anchors
  const scrollRef = useRef<ScrollView>(null);
  const [showScrollPill, setShowScrollPill] = useState<boolean>(false);
  const sectionYRef = useRef<Record<string, number>>({});
  const pillOpacity = useRef(new Animated.Value(0)).current;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 2600);
  }, []);

  // Resolve Active Date Range
  const { startISO, endISO } = useMemo(() => {
    if (rangePreset === 'TODAY') {
      return { startISO: REFERENCE_DATE_STR, endISO: REFERENCE_DATE_STR };
    }
    if (rangePreset === '7D') {
      return { startISO: shiftISO(REFERENCE_DATE_STR, -6), endISO: REFERENCE_DATE_STR };
    }
    if (rangePreset === '30D') {
      return { startISO: shiftISO(REFERENCE_DATE_STR, -29), endISO: REFERENCE_DATE_STR };
    }
    return customStartISO <= customEndISO
      ? { startISO: customStartISO, endISO: customEndISO }
      : { startISO: customEndISO, endISO: customStartISO };
  }, [rangePreset, customStartISO, customEndISO]);

  // Compute All Analytics
  const analytics = useMemo(
    () => computeDashboardAnalytics(dataset, startISO, endISO),
    [dataset, startISO, endISO]
  );

  // Active Activity Series based on 1-day native vs Daily/Weekly/Monthly
  const activeActivityData = useMemo(() => {
    if (activityView === 'weekly') return analytics.activity.weeklySeries;
    if (activityView === 'monthly') return analytics.activity.monthlySeries;
    return analytics.meta.periodDays === 1
      ? analytics.activity.hourlySeries
      : analytics.activity.dailySeries;
  }, [analytics, activityView]);

  const safeActivityIdx = Math.max(0, Math.min(activeActivityData.length - 1, selectedActivityIdx));
  const selectedDayBucket = activeActivityData[safeActivityIdx] || null;

  const safeTestIdx = Math.max(0, Math.min(analytics.academic.trendSeries.length - 1, selectedTestIdx));
  const selectedTestRecord = analytics.academic.trendSeries[safeTestIdx] || null;

  // Range Switcher Handler (triggers smooth period animations)
  const handleSelectRange = (next: RangePreset) => {
    if (next === 'CUSTOM') {
      triggerSmoothLayout();
      if (showCustomPicker) {
        setShowCustomPicker(false);
        if (previousRangePresetRef.current !== 'CUSTOM') {
          setRangePreset(previousRangePresetRef.current);
        }
        return;
      }
      if (rangePreset !== 'CUSTOM') {
        previousRangePresetRef.current = rangePreset;
      }
      setDraftStartISO(customStartISO);
      setDraftEndISO(customEndISO);
      setFocusedCustomField('from');
      setCustomDatePickerField(null);
      setRangePreset('CUSTOM');
      setShowCustomPicker(true);
      return;
    }
    previousRangePresetRef.current = next;
    setCustomDatePickerField(null);
    setShowCustomPicker(false);
    setRangePreset(next);
    setSelectedSlice(null);
    setPeriodAnimKey((k) => k + 1);
    if (next === 'TODAY') {
      setActivityView('daily');
      setSelectedActivityIdx(5); // ~11 AM peak
    } else if (next === '7D') {
      setSelectedActivityIdx(6);
    } else {
      setSelectedActivityIdx(29);
    }
    setSelectedTestIdx(Math.max(0, analytics.academic.trendSeries.length - 1));
  };

  // Custom Date Picker Helpers & Handlers
  const normalizedDraftRange = useMemo(() => {
    return draftStartISO <= draftEndISO
      ? { start: draftStartISO, end: draftEndISO }
      : { start: draftEndISO, end: draftStartISO };
  }, [draftStartISO, draftEndISO]);

  const maxCalendarDate = useMemo(() => parseISO(REFERENCE_DATE_STR), []);
  const selectedCustomDaysCount = useMemo(
    () => listDatesBetween(normalizedDraftRange.start, normalizedDraftRange.end).length,
    [normalizedDraftRange],
  );

  const handleOpenCustomFieldPicker = (field: 'from' | 'to') => {
    setFocusedCustomField(field);
    setCustomDatePickerField(field);
  };

  const handleConfirmCustomDate = (pickedDate: Date) => {
    const rawISO = toISO(pickedDate);
    const pickedISO = rawISO > REFERENCE_DATE_STR ? REFERENCE_DATE_STR : rawISO;
    if (customDatePickerField === 'from') {
      setDraftStartISO(pickedISO);
      if (pickedISO > draftEndISO) {
        setDraftEndISO(pickedISO);
      }
    } else if (customDatePickerField === 'to') {
      setDraftEndISO(pickedISO);
      if (pickedISO < draftStartISO) {
        setDraftStartISO(pickedISO);
      }
    }
    setCustomDatePickerField(null);
  };

  const handleCancelCustomPicker = () => {
    triggerSmoothLayout();
    setCustomDatePickerField(null);
    setShowCustomPicker(false);
    if (previousRangePresetRef.current !== 'CUSTOM') {
      setRangePreset(previousRangePresetRef.current);
    }
  };

  const handleApplyCustomPicker = () => {
    const { start, end } = normalizedDraftRange;
    const days = listDatesBetween(start, end).length;
    triggerSmoothLayout();
    setCustomStartISO(start);
    setCustomEndISO(end);
    previousRangePresetRef.current = 'CUSTOM';
    setRangePreset('CUSTOM');
    setCustomDatePickerField(null);
    setShowCustomPicker(false);
    setSelectedSlice(null);
    setPeriodAnimKey((k) => k + 1);
    if (days === 1) {
      setActivityView('daily');
      setSelectedActivityIdx(5);
    } else {
      if (days <= 7) setActivityView('daily');
      setSelectedActivityIdx(Math.max(0, days - 1));
    }
    setSelectedTestIdx(Math.max(0, analytics.academic.trendSeries.length - 1));
    showToast(
      start === end
        ? `Range: ${formatReadableDate(start)}`
        : `Range: ${formatCompactDate(start)} – ${formatCompactDate(end)}`
    );
  };

  // Live Inline Task Completion Toggle (Smoothly recalculates ONLY inner Task Ring)
  const handleToggleTaskLive = (taskId: string) => {
    setDataset((prev) => {
      const nextTasks = prev.tasks.map((t) =>
        t.id === taskId
          ? { ...t, status: (t.status === 'completed' ? 'pending' : 'completed') as 'completed' | 'pending' }
          : t
      );
      const toggled = nextTasks.find((t) => t.id === taskId);
      const doneCount = nextTasks.filter((t) => t.status === 'completed').length;
      const nextPct = Math.round((doneCount / nextTasks.length) * 100);
      if (toggled) {
        showToast(
          toggled.status === 'completed'
            ? `Completed "${toggled.title.slice(0, 26)}…" · ${nextPct}%`
            : `Reopened task · ${nextPct}% done`
        );
      }
      return { ...prev, tasks: nextTasks };
    });
    setTaskRingAnimKey((k) => k + 1);
  };

  // Share Summary Action
  const shareSummaryText = useMemo(() => {
    const topSubj = analytics.distribution.subjects[0];
    const dateLabel =
      startISO === endISO
        ? formatReadableDate(startISO)
        : `${formatCompactDate(startISO)} – ${formatCompactDate(endISO)}`;
    return [
      `Study Sakha · Learning Snapshot (${dateLabel})`,
      `Total Focus: ${formatDurationSeconds(analytics.hero.totalActualSeconds)} (${analytics.hero.dailyGoalAvgPct}% of goal)`,
      `Streak: ${analytics.consistency.currentStreak}d · Consistency: ${analytics.consistency.consistencyPct}%`,
      topSubj
        ? `Top Subject: ${topSubj.name} (${formatDurationSeconds(topSubj.actualSeconds)} · ${topSubj.sharePercent}%)`
        : '',
      `Tasks Completed: ${analytics.tasks.completed}/${analytics.tasks.total} (${analytics.tasks.completionPct}%)`,
    ]
      .filter(Boolean)
      .join('\n');
  }, [analytics, startISO, endISO]);

  const handleNativeShare = async () => {
    try {
      await Share.share({ message: shareSummaryText });
      showToast('Study summary ready to share');
    } catch {
      showToast('Unable to open share sheet');
    }
  };

  // Scroll Handler for Sticky Context Pill
  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    const shouldShow = y > 135;
    if (shouldShow !== showScrollPill) {
      setShowScrollPill(shouldShow);
      Animated.timing(pillOpacity, {
        toValue: shouldShow ? 1 : 0,
        duration: 200,
        useNativeDriver: true,
      }).start();
    }
  };

  const scrollToSection = (key: 'overview' | 'activity' | 'tasks' | 'tests' | 'distribution') => {
    const targetY = key === 'overview' ? 0 : Math.max(0, (sectionYRef.current[key] || 0) - 12);
    scrollRef.current?.scrollTo({ y: targetY, animated: true });
  };

  // Closed-Loop Smart Insight Micro-CTA Handler
  const handleInsightAction = (ins: SmartInsight) => {
    if (ins.actionType === 'inspect_subject' && ins.actionPayload) {
      setDistributionTab('subjects');
      setSelectedSlice(ins.actionPayload);
      scrollToSection('distribution');
      showToast(`Inspecting ${ins.actionPayload}`);
    } else if (ins.actionType === 'scroll_activity') {
      scrollToSection('activity');
    } else if (ins.actionType === 'open_tasks_modal') {
      setTaskFilter('overdue');
      setShowAllTasksModal(true);
    } else if (ins.actionType === 'switch_30d') {
      handleSelectRange('30D');
      scrollToSection('overview');
    } else {
      scrollToSection('tasks');
    }
  };

  // Filtered Tasks for All Tasks Modal
  const filteredModalTasks = useMemo(() => {
    return analytics.tasks.prioritized.filter((t) => {
      const isOverdue = t.status !== 'completed' && t.dueDate < REFERENCE_DATE_STR;
      if (taskFilter === 'completed' && t.status !== 'completed') return false;
      if (taskFilter === 'pending' && t.status !== 'pending') return false;
      if (taskFilter === 'overdue' && !isOverdue) return false;
      if (taskSearch.trim()) {
        const q = taskSearch.toLowerCase();
        return t.title.toLowerCase().includes(q) || t.subject.toLowerCase().includes(q);
      }
      return true;
    });
  }, [analytics.tasks.prioritized, taskFilter, taskSearch]);

  const rangeShortLabel =
    rangePreset === 'TODAY'
      ? 'Today'
      : rangePreset === '7D'
        ? '7D'
        : rangePreset === '30D'
          ? '30D'
          : startISO === endISO
            ? formatCompactDate(startISO)
            : `${analytics.meta.periodDays}D`;

  const rangeDateCaption =
    startISO === endISO
      ? formatReadableDate(startISO)
      : parseISO(startISO).getFullYear() === parseISO(endISO).getFullYear()
        ? `${formatCompactDate(startISO)} – ${formatReadableDate(endISO)}`
        : `${formatReadableDate(startISO)} – ${formatReadableDate(endISO)}`;

  const distItems =
    distributionTab === 'subjects' ? analytics.distribution.subjects : analytics.distribution.activities;
  const activeDistItem = distItems.find((i) => i.name === selectedSlice) || null;
  const activeCircadianObj =
    analytics.focusRhythm.circadian.find((c) => c.id === selectedCircadian) ||
    analytics.focusRhythm.circadian[0];

  /* --------------------------------------------------------------------------
   * REUSABLE SINGLE-ROW CARD SHELL (NEVER TRUNCATES HEADING, COMPACT RIGHT)
   * ------------------------------------------------------------------------ */
  const renderCardShell = ({
    sectionKey,
    title,
    icon,
    iconBg,
    iconColor,
    rightControls,
    collapsible,
    isOpen = true,
    onToggleOpen,
    children,
  }: {
    sectionKey?: string;
    title: string;
    icon: IconName;
    iconBg: string;
    iconColor: string;
    rightControls?: React.ReactNode;
    collapsible?: boolean;
    isOpen?: boolean;
    onToggleOpen?: () => void;
    children: React.ReactNode;
  }) => (
    <View
      onLayout={(e) => {
        if (sectionKey) sectionYRef.current[sectionKey] = e.nativeEvent.layout.y;
      }}
      style={[
        screenStyles.card,
        {
          backgroundColor: theme.card,
          borderColor: theme.cardBorder,
          shadowColor: theme.shadowColor,
        },
      ]}
    >
      {/* Strict Single-Row Header: Heading stays 15px Bold & never truncates */}
      <View style={screenStyles.cardHeader}>
        <View style={screenStyles.cardTitleGroup}>
          <View style={[screenStyles.cardIconBox, { backgroundColor: iconBg }]}>
            <SvgIcon name={icon} size={15} color={iconColor} />
          </View>
          <Text style={[screenStyles.cardTitle, { color: theme.textPrimary }]}>{title}</Text>
        </View>
        <View style={screenStyles.cardRightGroup}>
          {rightControls}
          {collapsible && onToggleOpen && (
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => {
                triggerSmoothLayout();
                onToggleOpen();
              }}
              style={screenStyles.collapseBtn}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            >
              <SvgIcon name={isOpen ? 'chevronUp' : 'chevronDown'} size={15} color={theme.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {(!collapsible || isOpen) && <View style={screenStyles.cardBody}>{children}</View>}
    </View>
  );

  return (
    <Shell active="Statistics" title="" scroll={false} preferCollapsedSidebar={isExpandedOrLarger}>
      <View style={[screenStyles.safeArea, { backgroundColor: theme.canvas }]}>
        {/* Floating Scroll Context Pill (Reveals past top range selector) */}
        <Animated.View
          pointerEvents={showScrollPill ? 'auto' : 'none'}
          style={[
            screenStyles.floatingPillWrap,
            {
              opacity: pillOpacity,
              transform: [
                {
                  translateY: pillOpacity.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-8, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => scrollToSection('overview')}
            style={[
              screenStyles.scrollPill,
              {
                backgroundColor: theme.headerBg,
                borderColor: theme.cardBorder,
                shadowColor: theme.shadowColor,
              },
            ]}
          >
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: theme.accentTeal }} />
            <Text
              numberOfLines={1}
              style={{
                fontSize: 11,
                fontWeight: '700',
                color: theme.textPrimary,
                fontVariant: ['tabular-nums'],
              }}
            >
              {rangeShortLabel} · {formatDurationSeconds(analytics.hero.totalActualSeconds)}
            </Text>
          </TouchableOpacity>
        </Animated.View>

        {/* ====================================================================
            MAIN SCROLLABLE BENTO DASHBOARD
           ==================================================================== */}
      <ScrollView
        ref={scrollRef}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        contentContainerStyle={screenStyles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <ResponsiveContainer variant="wide" maxWidth={1200} padded={false} contentStyle={{ gap: 16 }}>
        {/* TOP HORIZONTAL DATE RANGE BAR (100% STATIC ON HERO RING/GOAL TAPS) */}
        <View style={{ gap: 8 }}>
          <GlidingSegmentedControl<RangePreset>
            variant="range"
            fullWidth
            theme={theme}
            activeId={rangePreset}
            onSelect={handleSelectRange}
            options={[
              { id: 'TODAY', label: 'Today' },
              { id: '7D', label: '7D' },
              { id: '30D', label: '30D' },
              { id: 'CUSTOM', label: 'Custom', icon: 'calendar' },
            ]}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 }}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: theme.textSecondary }}>
              {rangeDateCaption}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 11, fontWeight: '600', color: theme.textMuted }}>
                {analytics.meta.periodDays} {analytics.meta.periodDays === 1 ? 'day' : 'days'} window
              </Text>
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => setShowShareModal(true)}
                accessibilityRole="button"
                accessibilityLabel="Share study snapshot"
                style={[
                  screenStyles.captionShareBtn,
                  { backgroundColor: theme.subtleBg, borderColor: theme.subtleBorder },
                ]}
              >
                <SvgIcon name="share" size={13} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Custom Date Range & Single-Date Picker */}
          {showCustomPicker && (
            <View
              style={[
                screenStyles.customPickerBox,
                { backgroundColor: theme.card, borderColor: theme.cardBorder },
              ]}
            >
              {/* Selectable From / To Fields */}
              <View style={screenStyles.customFieldRow}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel="Select from date"
                  onPress={() => handleOpenCustomFieldPicker('from')}
                  style={[
                    screenStyles.customFieldBox,
                    {
                      backgroundColor: theme.subtleBg,
                      borderColor:
                        customDatePickerField === 'from' || focusedCustomField === 'from'
                          ? theme.accentTeal
                          : theme.subtleBorder,
                    },
                  ]}
                >
                  <Text style={[screenStyles.microLabel, { color: theme.textMuted }]}>FROM</Text>
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.textPrimary, marginTop: 2 }}>
                    {formatReadableDate(normalizedDraftRange.start)}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel="Select to date"
                  onPress={() => handleOpenCustomFieldPicker('to')}
                  style={[
                    screenStyles.customFieldBox,
                    {
                      backgroundColor: theme.subtleBg,
                      borderColor:
                        customDatePickerField === 'to' || focusedCustomField === 'to'
                          ? theme.accentTeal
                          : theme.subtleBorder,
                    },
                  ]}
                >
                  <Text style={[screenStyles.microLabel, { color: theme.textMuted }]}>TO</Text>
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.textPrimary, marginTop: 2 }}>
                    {formatReadableDate(normalizedDraftRange.end)}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Action Footer */}
              <View style={[screenStyles.calendarFooter, { borderTopColor: theme.divider }]}>
                <Text style={{ fontSize: 11, fontWeight: '600', color: theme.textMuted, flex: 1 }}>
                  {selectedCustomDaysCount === 1
                    ? '1 day selected'
                    : `${selectedCustomDaysCount} days selected`}
                </Text>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={handleCancelCustomPicker}
                  style={[
                    screenStyles.calendarActionBtn,
                    { backgroundColor: theme.subtleBg, borderColor: theme.subtleBorder },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary }}>
                    Cancel
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={handleApplyCustomPicker}
                  style={[
                    screenStyles.calendarActionBtn,
                    { backgroundColor: theme.accentTeal, borderColor: theme.accentTeal },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>Apply</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>

        <>
          {/* ==============================================================
              1. EXECUTIVE HERO CARD (ACTIVITY RINGS & 4 ZERO-TRUNCATION KPIs)
             ============================================================== */}
            <View
              style={[
                screenStyles.card,
                {
                  backgroundColor: theme.card,
                  borderColor: theme.cardBorder,
                  shadowColor: theme.shadowColor,
                  padding: 16,
                  gap: 16,
                },
              ]}
            >
              {/* Rings + Focus Mode Pills */}
              <View style={{ alignItems: 'center' }}>
                <SmartActivityRings
                  goalPct={analytics.hero.dailyGoalAvgPct}
                  taskPct={analytics.tasks.completionPct}
                  totalActualSeconds={analytics.hero.totalActualSeconds}
                  ringFocus={ringFocus}
                  onChangeFocus={setRingFocus}
                  periodAnimKey={periodAnimKey}
                  taskAnimKey={taskRingAnimKey}
                  theme={theme}
                />

                {/* Goal / Tasks Focus Pills (In-place update -> Zero blink on top bar) */}
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => setRingFocus(ringFocus === 'goal' ? 'all' : 'goal')}
                    style={[
                      screenStyles.ringPill,
                      {
                        backgroundColor:
                          ringFocus === 'goal' ? theme.accentTealSoft : theme.subtleBg,
                        borderColor: ringFocus === 'goal' ? theme.accentTeal : theme.subtleBorder,
                      },
                    ]}
                  >
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: theme.accentTeal }} />
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.textPrimary }}>
                      Goal {analytics.hero.dailyGoalAvgPct}%
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => setRingFocus(ringFocus === 'tasks' ? 'all' : 'tasks')}
                    style={[
                      screenStyles.ringPill,
                      {
                        backgroundColor:
                          ringFocus === 'tasks' ? theme.accentVioletSoft : theme.subtleBg,
                        borderColor:
                          ringFocus === 'tasks' ? theme.accentViolet : theme.subtleBorder,
                      },
                    ]}
                  >
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: theme.accentViolet }} />
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.textPrimary }}>
                      Tasks {analytics.tasks.completionPct}%
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Period Total & Planned Comparison */}
              <View style={{ borderTopWidth: 1, borderTopColor: theme.divider, paddingTop: 12 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[screenStyles.microLabel, { color: theme.textMuted }]}>PERIOD TOTAL</Text>
                  {analytics.hero.actualDeltaPercent !== null && (
                    <View
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 2.5,
                        borderRadius: 99,
                        backgroundColor:
                          analytics.hero.actualDeltaPercent >= 0
                            ? theme.accentEmeraldSoft
                            : theme.accentAmberSoft,
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 10.5,
                          fontWeight: '700',
                          fontVariant: ['tabular-nums'],
                          color:
                            analytics.hero.actualDeltaPercent >= 0
                              ? theme.accentEmerald
                              : theme.accentAmber,
                        }}
                      >
                        {analytics.hero.actualDeltaPercent >= 0 ? '↑ +' : '↓ '}
                        {Math.abs(analytics.hero.actualDeltaPercent)}% vs prior
                      </Text>
                    </View>
                  )}
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
                  <RollingNumber
                    value={analytics.hero.totalActualSeconds}
                    type="duration"
                    animateKey={periodAnimKey}
                    style={{ fontSize: 30, fontWeight: '800', color: theme.textPrimary }}
                  />
                  <Text style={{ fontSize: 12, fontWeight: '500', color: theme.textMuted }}>
                    against {formatDurationSeconds(analytics.plannedVsActual.totalPlannedSeconds)} planned
                  </Text>
                </View>

                {/* 1-Day Native Pace-Aware Comparison Bar */}
                {analytics.meta.periodDays === 1 && (
                  <View
                    style={{
                      marginTop: 10,
                      padding: 10,
                      borderRadius: 12,
                      backgroundColor: theme.subtleBg,
                      borderWidth: 1,
                      borderColor: theme.subtleBorder,
                      gap: 6,
                    }}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ fontSize: 11, fontWeight: '600', color: theme.textSecondary }}>
                        Pace vs {formatCompactDate(analytics.meta.prevEndISO)}
                      </Text>
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '700',
                          color:
                            analytics.hero.actualDeltaSeconds >= 0
                              ? theme.accentEmerald
                              : theme.accentAmber,
                        }}
                      >
                        {analytics.hero.actualDeltaSeconds >= 0 ? '+' : '-'}
                        {formatDurationSeconds(Math.abs(analytics.hero.actualDeltaSeconds))}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                      <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: theme.trackOuter, overflow: 'hidden' }}>
                        <View
                          style={{
                            height: '100%',
                            width: `${Math.min(100, analytics.hero.dailyGoalAvgPct)}%`,
                            backgroundColor: theme.accentTeal,
                            borderRadius: 3,
                          }}
                        />
                      </View>
                      <Text style={{ fontSize: 10, fontWeight: '700', color: theme.textMuted }}>
                        {formatDurationSeconds(analytics.hero.prevActualSeconds)} prev
                      </Text>
                    </View>
                  </View>
                )}
              </View>

              {/* 4 Compact Metric Tiles (Zero Truncation Layout: Sparkline beside big value, full-width subtitle) */}
              <ResponsiveGrid
                testID="statistics-kpi-grid"
                columns={{ compact: 2, medium: 2, expanded: 4, large: 4 }}
                gap={10}
                keyExtractor={(tile) => tile.label}
                items={[
                  {
                    label: 'Focus Sessions',
                    val: analytics.hero.totalSessions,
                    type: 'number' as const,
                    sub:
                      analytics.meta.periodDays === 1
                        ? `${analytics.distribution.subjects.length} subjects logged`
                        : `${analytics.consistency.activeDaysCount} active days`,
                    icon: 'zap' as IconName,
                    color: '#0EA5E9',
                    spark: <MiniSparkline values={analytics.hero.dailySessionSpark} color="#0EA5E9" />,
                  },
                  {
                    label: 'Avg. Session',
                    val: analytics.hero.avgSessionSeconds,
                    type: 'duration' as const,
                    sub: `Best ${formatDurationSeconds(analytics.hero.longestSessionSeconds)}`,
                    icon: 'timer' as IconName,
                    color: '#14B8A6',
                    spark: <MiniSparkline values={analytics.hero.dailyAvgSessionSpark} color="#14B8A6" />,
                  },
                  {
                    label: analytics.meta.periodDays === 1 ? 'Daily Goal' : 'Daily Average',
                    val:
                      analytics.meta.periodDays === 1
                        ? analytics.hero.dailyGoalAvgPct
                        : analytics.hero.dailyAvgSeconds,
                    type: (analytics.meta.periodDays === 1 ? 'percent' : 'duration') as
                      | 'percent'
                      | 'duration',
                    sub: `Goal ${formatMinutes(analytics.consistency.dailyTargetMinutes)}/d`,
                    icon: 'clock' as IconName,
                    color: '#06B6D4',
                    spark: (
                      <MiniSparkline
                        values={analytics.hero.dailyMinutesSpark}
                        color="#06B6D4"
                        showAvgLine
                      />
                    ),
                  },
                  {
                    label: 'Study Streak',
                    val: analytics.consistency.currentStreak,
                    type: 'days' as const,
                    sub: `Best ${analytics.consistency.bestStreak}d`,
                    icon: 'flame' as IconName,
                    color: analytics.consistency.currentStreak > 0 ? '#F59E0B' : '#94A3B8',
                    spark: (
                      <View style={{ flexDirection: 'row', gap: 2.5, alignItems: 'center' }}>
                        {analytics.hero.streakDots.map((hit, idx) => (
                          <View
                            key={idx}
                            style={{
                              width: 4.5,
                              height: 14,
                              borderRadius: 2.5,
                              backgroundColor: hit ? '#F59E0B' : theme.barEmpty,
                            }}
                          />
                        ))}
                      </View>
                    ),
                  },
                ]}
                renderItem={(tile) => (
                  <View
                    style={{
                      padding: 11,
                      borderRadius: 14,
                      borderWidth: 1,
                      backgroundColor: theme.subtleBg,
                      borderColor: theme.subtleBorder,
                    }}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '600', color: theme.textMuted }}>
                        {tile.label}
                      </Text>
                      <SvgIcon name={tile.icon} size={14} color={tile.color} />
                    </View>

                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginVertical: 4,
                      }}
                    >
                      <RollingNumber
                        value={tile.val}
                        type={tile.type}
                        animateKey={periodAnimKey}
                        style={{ fontSize: 19, fontWeight: '800', color: theme.textPrimary }}
                      />
                      {tile.spark}
                    </View>

                    <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '500', color: theme.textMuted }}>
                      {tile.sub}
                    </Text>
                  </View>
                )}
              />
            </View>

            <View
              testID="statistics-bento-grid"
              style={{
                flexDirection: isExpandedOrLarger ? 'row' : 'column',
                gap: isExpandedOrLarger ? gutter : 16,
                alignItems: isExpandedOrLarger ? 'stretch' : undefined,
              }}
            >
            <View style={isExpandedOrLarger ? { flex: 1, minWidth: 0 } : undefined}>
            {/* ==============================================================
                2. TIME DISTRIBUTION (SUBJECTS & ACTIVITIES + PERIOD DELTAS + DRILLDOWN)
               ============================================================== */}
            {renderCardShell({
              sectionKey: 'distribution',
              title: 'Time Distribution',
              icon: 'pie',
              iconBg: theme.accentTealSoft,
              iconColor: theme.accentTeal,
              rightControls: (
                <GlidingSegmentedControl<DistributionTab>
                  theme={theme}
                  activeId={distributionTab}
                  onSelect={(tab) => {
                    setDistributionTab(tab);
                    setSelectedSlice(null);
                  }}
                  options={[
                    { id: 'subjects', label: 'Subjects' },
                    { id: 'activities', label: 'Activities' },
                  ]}
                />
              ),
              children: (
                <View style={{ gap: 14 }}>
                  <View style={{ alignItems: 'center' }}>
                    <FocusDonutChart
                      items={distItems}
                      totalSeconds={analytics.hero.totalActualSeconds}
                      selectedName={selectedSlice}
                      onSelect={setSelectedSlice}
                      theme={theme}
                    />
                  </View>

                  {/* Active Slice Drilldown Bar (Planned vs Actual Mini-Gap) */}
                  {activeDistItem && (
                    <View
                      style={{
                        padding: 11,
                        borderRadius: 12,
                        backgroundColor: theme.subtleBg,
                        borderWidth: 1,
                        borderColor: activeDistItem.color,
                        gap: 4,
                      }}
                    >
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.textPrimary }}>
                          {activeDistItem.name} · {activeDistItem.sessionCount} sessions
                        </Text>
                        <TouchableOpacity onPress={() => setSelectedSlice(null)}>
                          <Text style={{ fontSize: 11, fontWeight: '700', color: theme.accentTeal }}>Reset</Text>
                        </TouchableOpacity>
                      </View>
                      {distributionTab === 'subjects' && activeDistItem.plannedSeconds > 0 && (
                        <Text style={{ fontSize: 11.5, color: theme.textSecondary, fontVariant: ['tabular-nums'] }}>
                          {formatDurationSeconds(activeDistItem.actualSeconds)} /{' '}
                          {formatDurationSeconds(activeDistItem.plannedSeconds)} planned ·{' '}
                          <Text
                            style={{
                              fontWeight: '700',
                              color:
                                activeDistItem.varianceSeconds >= 0
                                  ? theme.accentEmerald
                                  : theme.accentAmber,
                            }}
                          >
                            {activeDistItem.varianceSeconds >= 0 ? '+' : '-'}
                            {formatDurationSeconds(Math.abs(activeDistItem.varianceSeconds))}
                          </Text>
                        </Text>
                      )}
                    </View>
                  )}

                  {/* Subject / Activity Breakdown Rows with Period Deltas */}
                  <View style={{ gap: 11 }}>
                    {distItems.map((item) => {
                      const isSel = selectedSlice === item.name;
                      return (
                        <TouchableOpacity
                          key={item.name}
                          activeOpacity={0.75}
                          onPress={() => setSelectedSlice(isSel ? null : item.name)}
                          style={{ gap: 5, opacity: selectedSlice && !isSel ? 0.5 : 1 }}
                        >
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
                              <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: item.color }} />
                              <Text
                                numberOfLines={1}
                                style={{ fontSize: 13, fontWeight: '600', color: theme.textPrimary }}
                              >
                                {item.name}
                              </Text>
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                              {item.deltaPercent !== null && (
                                <Text
                                  style={{
                                    fontSize: 11,
                                    fontWeight: '700',
                                    fontVariant: ['tabular-nums'],
                                    color:
                                      item.deltaPercent >= 0
                                        ? theme.accentEmerald
                                        : theme.accentAmber,
                                  }}
                                >
                                  {item.deltaPercent >= 0 ? '↑' : '↓'}
                                  {Math.abs(item.deltaPercent)}%
                                </Text>
                              )}
                              <Text
                                style={{
                                  fontSize: 13,
                                  fontWeight: '700',
                                  color: theme.textPrimary,
                                  fontVariant: ['tabular-nums'],
                                }}
                              >
                                {formatDurationSeconds(item.actualSeconds)}
                              </Text>
                              <Text
                                style={{
                                  width: 30,
                                  textAlign: 'right',
                                  fontSize: 12,
                                  fontWeight: '600',
                                  color: theme.textMuted,
                                  fontVariant: ['tabular-nums'],
                                }}
                              >
                                {item.sharePercent}%
                              </Text>
                            </View>
                          </View>
                          <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.trackOuter, overflow: 'hidden' }}>
                            <View
                              style={{
                                height: '100%',
                                width: `${Math.max(4, item.sharePercent)}%`,
                                backgroundColor: item.color,
                                borderRadius: 3,
                              }}
                            />
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {/* Neglected Subjects Interactive Quick Action Chip */}
                  {distributionTab === 'subjects' && analytics.distribution.neglectedSubjects.length > 0 && (
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() =>
                        showToast(
                          `Quick 25m focus starter ready for ${analytics.distribution.neglectedSubjects[0].subject}`
                        )
                      }
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        borderRadius: 12,
                        backgroundColor: theme.accentAmberSoft,
                        borderWidth: 1,
                        borderColor: 'rgba(245, 158, 11, 0.28)',
                      }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '600', color: theme.accentAmber, flex: 1 }}>
                        0m logged for planned:{' '}
                        {analytics.distribution.neglectedSubjects
                          .map((n) => `${n.subject} (${formatMinutes(n.plannedMinutes)})`)
                          .join(', ')}
                      </Text>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: theme.accentAmber }}>
                        + 25m →
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              ),
            })}
            </View>

            <View style={isExpandedOrLarger ? { flex: 1, minWidth: 0 } : undefined}>
            {/* ==============================================================
                3. PLANNED VS ACTUAL (SEMI-CIRCULAR GAUGE + STEPHEN FEW BULLET CHART)
               ============================================================== */}
            {renderCardShell({
              title: 'Planned vs Actual',
              icon: 'target',
              iconBg: theme.accentSkySoft,
              iconColor: theme.accentSky,
              children: (
                <View style={{ gap: 14 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                    <AdherenceSemiGauge
                      adherencePct={analytics.plannedVsActual.adherencePct}
                      animateKey={periodAnimKey}
                      theme={theme}
                    />
                    <View style={{ flex: 1, gap: 8 }}>
                      <View
                        style={{
                          padding: 9,
                          borderRadius: 11,
                          backgroundColor: theme.subtleBg,
                          borderWidth: 1,
                          borderColor: theme.subtleBorder,
                        }}
                      >
                        <Text style={[screenStyles.microLabel, { color: theme.textMuted }]}>PLANNED</Text>
                        <Text
                          style={{
                            fontSize: 15,
                            fontWeight: '800',
                            color: theme.textPrimary,
                            fontVariant: ['tabular-nums'],
                            marginTop: 2,
                          }}
                        >
                          {formatDurationSeconds(analytics.plannedVsActual.totalPlannedSeconds)}
                        </Text>
                      </View>
                      <View
                        style={{
                          padding: 9,
                          borderRadius: 11,
                          backgroundColor: theme.subtleBg,
                          borderWidth: 1,
                          borderColor: theme.subtleBorder,
                        }}
                      >
                        <Text style={[screenStyles.microLabel, { color: theme.textMuted }]}>NET VARIANCE</Text>
                        <Text
                          style={{
                            fontSize: 15,
                            fontWeight: '800',
                            fontVariant: ['tabular-nums'],
                            marginTop: 2,
                            color:
                              analytics.plannedVsActual.varianceSeconds >= 0
                                ? theme.accentEmerald
                                : theme.accentAmber,
                          }}
                        >
                          {analytics.plannedVsActual.varianceSeconds >= 0 ? '+' : '-'}
                          {formatDurationSeconds(Math.abs(analytics.plannedVsActual.varianceSeconds))}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Expandable Stephen Few Subject-Wise Bullet Chart */}
                  {analytics.plannedVsActual.subjectComparison.length > 0 && (
                    <View style={{ borderTopWidth: 1, borderTopColor: theme.divider, paddingTop: 10 }}>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={() => {
                          triggerSmoothLayout();
                          setShowPlannedBySubject((v) => !v);
                        }}
                        style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: theme.accentTeal }}>
                          Subject-wise bullet chart ({analytics.plannedVsActual.subjectComparison.length})
                        </Text>
                        <SvgIcon
                          name={showPlannedBySubject ? 'chevronUp' : 'chevronDown'}
                          size={15}
                          color={theme.accentTeal}
                        />
                      </TouchableOpacity>

                      {showPlannedBySubject && (
                        <View style={{ marginTop: 10, gap: 10 }}>
                          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                              <View style={{ width: 9, height: 5, borderRadius: 2, backgroundColor: '#10B981' }} />
                              <Text style={{ fontSize: 9.5, color: theme.textMuted }}>Met</Text>
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                              <View style={{ width: 9, height: 5, borderRadius: 2, backgroundColor: '#F59E0B' }} />
                              <Text style={{ fontSize: 9.5, color: theme.textMuted }}>Shortfall</Text>
                            </View>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                              <View style={{ width: 2, height: 9, backgroundColor: theme.textPrimary }} />
                              <Text style={{ fontSize: 9.5, color: theme.textMuted }}>Target</Text>
                            </View>
                          </View>

                          {(() => {
                            const globalMax = Math.max(
                              ...analytics.plannedVsActual.subjectComparison.map((r) =>
                                Math.max(r.plannedSec, r.actualSec)
                              ),
                              1
                            );
                            return analytics.plannedVsActual.subjectComparison.map((row) => {
                              const planPct = Math.min(100, Math.round((row.plannedSec / globalMax) * 100));
                              const actPct = Math.min(100, Math.round((row.actualSec / globalMax) * 100));
                              const ratio = row.plannedSec > 0 ? row.actualSec / row.plannedSec : 1;
                              const barCol =
                                row.plannedSec === 0
                                  ? row.color
                                  : ratio >= 0.95
                                    ? '#10B981'
                                    : ratio >= 0.65
                                      ? '#14B8A6'
                                      : '#F59E0B';
                              return (
                                <View key={row.subject} style={{ gap: 4 }}>
                                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                      <View
                                        style={{
                                          width: 7,
                                          height: 7,
                                          borderRadius: 4,
                                          backgroundColor: row.color,
                                        }}
                                      />
                                      <Text style={{ fontSize: 11.5, fontWeight: '600', color: theme.textPrimary }}>
                                        {row.subject}
                                      </Text>
                                    </View>
                                    <Text
                                      style={{
                                        fontSize: 11,
                                        color: theme.textMuted,
                                        fontVariant: ['tabular-nums'],
                                      }}
                                    >
                                      <Text style={{ fontWeight: '700', color: theme.textPrimary }}>
                                        {formatDurationSeconds(row.actualSec)}
                                      </Text>{' '}
                                      / {formatDurationSeconds(row.plannedSec)}
                                    </Text>
                                  </View>
                                  {/* Bullet Track */}
                                  <View
                                    style={{
                                      height: 12,
                                      borderRadius: 6,
                                      backgroundColor: theme.trackOuter,
                                      justifyContent: 'center',
                                      position: 'relative',
                                    }}
                                  >
                                    {row.plannedSec > 0 && (
                                      <View
                                        style={{
                                          position: 'absolute',
                                          left: 0,
                                          top: 0,
                                          bottom: 0,
                                          width: `${planPct}%`,
                                          borderRadius: 6,
                                          backgroundColor: theme.accentSkySoft,
                                        }}
                                      />
                                    )}
                                    <View
                                      style={{
                                        height: 6,
                                        width: `${Math.max(row.actualSec > 0 ? 3 : 0, actPct)}%`,
                                        borderRadius: 3,
                                        backgroundColor: barCol,
                                      }}
                                    />
                                    {row.plannedSec > 0 && (
                                      <View
                                        style={{
                                          position: 'absolute',
                                          top: 0,
                                          bottom: 0,
                                          left: `${planPct}%`,
                                          width: 2,
                                          backgroundColor: theme.textPrimary,
                                        }}
                                      />
                                    )}
                                  </View>
                                </View>
                              );
                            });
                          })()}
                        </View>
                      )}
                    </View>
                  )}
                </View>
              ),
            })}

            {/* ==============================================================
                4. STUDY ACTIVITY (TOUCH-SCRUB, STACKED/SOLID, 24H STRIP, ROLLING AVG)
               ============================================================== */}
            {renderCardShell({
              sectionKey: 'activity',
              title: 'Study Activity',
              icon: 'barChart',
              iconBg: theme.accentTealSoft,
              iconColor: theme.accentTeal,
              rightControls: (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => setActivityBarMode((m) => (m === 'stacked' ? 'solid' : 'stacked'))}
                    style={[
                      screenStyles.stackToggleBtn,
                      {
                        backgroundColor:
                          activityBarMode === 'stacked' ? theme.accentTealSoft : theme.subtleBg,
                        borderColor:
                          activityBarMode === 'stacked' ? theme.accentTeal : theme.cardBorder,
                      },
                    ]}
                  >
                    <SvgIcon
                      name="layers"
                      size={13}
                      color={activityBarMode === 'stacked' ? theme.accentTeal : theme.textMuted}
                    />
                  </TouchableOpacity>
                  <GlidingSegmentedControl<ActivityViewMode>
                    theme={theme}
                    activeId={activityView}
                    onSelect={(v) => {
                      setActivityView(v);
                      setSelectedActivityIdx(0);
                    }}
                    options={[
                      { id: 'daily', label: analytics.meta.periodDays === 1 ? 'Hourly' : 'Daily' },
                      { id: 'weekly', label: 'Weekly' },
                      { id: 'monthly', label: 'Monthly' },
                    ]}
                  />
                </View>
              ),
              children: (
                <View style={{ gap: 10 }}>
                  {/* 1-Day Native 24H Focus Color Timeline */}
                  {analytics.meta.periodDays === 1 && activityView === 'daily' && (
                    <DayFocusStrip blocks={analytics.activity.dayStripBlocks} theme={theme} />
                  )}

                  <StudyActivityBarChart
                    data={activeActivityData}
                    selectedIndex={safeActivityIdx}
                    onSelectIndex={setSelectedActivityIdx}
                    dailyTargetMinutes={analytics.consistency.dailyTargetMinutes}
                    barMode={activityBarMode}
                    showGoalLine={activityView === 'daily' && analytics.meta.periodDays > 1}
                    showRollingAvg={activityView === 'daily' && analytics.meta.periodDays >= 7}
                    animateKey={periodAnimKey}
                    theme={theme}
                  />

                  {/* Live Scrubbed / Selected Day Breakdown Pill */}
                  {selectedDayBucket && (
                    <View
                      style={{
                        padding: 12,
                        borderRadius: 14,
                        backgroundColor: theme.subtleBg,
                        borderWidth: 1,
                        borderColor: theme.subtleBorder,
                        gap: 8,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Text style={{ fontSize: 13.5, fontWeight: '800', color: theme.textPrimary }}>
                          {activityView === 'daily' && analytics.meta.periodDays > 1
                            ? formatReadableDate(selectedDayBucket.date)
                            : selectedDayBucket.fullLabel}
                        </Text>
                        <View
                          style={{
                            paddingHorizontal: 8,
                            paddingVertical: 2.5,
                            borderRadius: 99,
                            backgroundColor: theme.accentTealSoft,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: '800',
                              color: theme.accentTeal,
                              fontVariant: ['tabular-nums'],
                            }}
                          >
                            {formatDurationSeconds(selectedDayBucket.seconds)}
                          </Text>
                        </View>
                      </View>
                      <Text style={{ fontSize: 11.5, color: theme.textMuted }}>
                        {selectedDayBucket.sessionCount} sessions ·{' '}
                        {selectedDayBucket.subjectsList.length > 0
                          ? selectedDayBucket.subjectsList.join(', ')
                          : 'No study logged'}
                      </Text>
                      {Object.keys(selectedDayBucket.bySubject).length > 0 && (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          {Object.entries(selectedDayBucket.bySubject)
                            .sort((a, b) => b[1] - a[1])
                            .map(([subj, sec]) => (
                              <View
                                key={subj}
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  gap: 5,
                                  paddingHorizontal: 9,
                                  paddingVertical: 4,
                                  borderRadius: 99,
                                  backgroundColor: theme.card,
                                  borderWidth: 1,
                                  borderColor: theme.cardBorder,
                                }}
                              >
                                <View
                                  style={{
                                    width: 6,
                                    height: 6,
                                    borderRadius: 3,
                                    backgroundColor: getSubjectColor(subj),
                                  }}
                                />
                                <Text
                                  style={{
                                    fontSize: 11,
                                    fontWeight: '600',
                                    color: theme.textPrimary,
                                    fontVariant: ['tabular-nums'],
                                  }}
                                >
                                  {subj} {formatDurationSeconds(sec)}
                                </Text>
                              </View>
                            ))}
                        </View>
                      )}
                    </View>
                  )}
                </View>
              ),
            })}
            </View>
            </View>

            {/* ==============================================================
                5. CONSISTENCY & HABITS (MON–SUN MATRIX + EXPECTED PACE MARKER)
               ============================================================== */}
            {renderCardShell({
              title: 'Consistency & Habits',
              icon: 'flame',
              iconBg: theme.accentAmberSoft,
              iconColor: theme.accentAmber,
              rightControls: (
                <View
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 99,
                    backgroundColor: theme.accentEmeraldSoft,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '700',
                      color: theme.accentEmerald,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {analytics.consistency.consistencyPct}% Active
                  </Text>
                </View>
              ),
              children: (
                <View style={{ gap: 14 }}>
                  {/* 1-Day Native Streak Guard / Goal Pacing Nudge */}
                  {analytics.meta.periodDays === 1 ? (
                    <View
                      style={{
                        padding: 12,
                        borderRadius: 12,
                        backgroundColor:
                          analytics.consistency.todayRemainingSeconds === 0
                            ? theme.accentEmeraldSoft
                            : theme.accentAmberSoft,
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color:
                            analytics.consistency.todayRemainingSeconds === 0
                              ? theme.accentEmerald
                              : theme.accentAmber,
                          flex: 1,
                        }}
                      >
                        {analytics.consistency.todayRemainingSeconds === 0
                          ? `Daily goal locked ✓ · Day ${analytics.consistency.currentStreak} streak secured`
                          : `${formatDurationSeconds(analytics.consistency.todayRemainingSeconds)} more today to hit your ${formatMinutes(analytics.consistency.dailyTargetMinutes)} goal`}
                      </Text>
                    </View>
                  ) : (
                    /* Weekday-Aligned Mon–Sun Calendar Matrix */
                    <View style={{ gap: 6 }}>
                      <View style={{ flexDirection: 'row' }}>
                        {WEEKDAY_HEADERS.map((d, i) => (
                          <Text
                            key={`${d}-${i}`}
                            style={{
                              flex: 1,
                              textAlign: 'center',
                              fontSize: 10,
                              fontWeight: '700',
                              color: theme.textMuted,
                            }}
                          >
                            {d}
                          </Text>
                        ))}
                      </View>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                        {analytics.consistency.calendarMatrix.map((cell, idx) => {
                          const heatColors = [
                            theme.barEmpty,
                            isDark ? 'rgba(20,184,166,0.28)' : '#CCFBF1',
                            isDark ? 'rgba(20,184,166,0.52)' : '#5EEAD4',
                            isDark ? '#14B8A6' : '#14B8A6',
                            isDark ? '#0D9488' : '#0F766E',
                          ];
                          return (
                            <View key={idx} style={{ width: '14.285%', padding: 2.5 }}>
                              {cell.date ? (
                                <TouchableOpacity
                                  activeOpacity={0.75}
                                  onPress={() =>
                                    showToast(
                                      `${formatCompactDate(cell.date!)}: ${formatDurationSeconds(cell.seconds)}`
                                    )
                                  }
                                  style={{
                                    height: 32,
                                    borderRadius: 8,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    backgroundColor: heatColors[cell.level],
                                    opacity: cell.inRange ? 1 : 0.45,
                                    borderWidth: cell.isToday ? 2 : 0,
                                    borderColor: theme.textPrimary,
                                  }}
                                >
                                  <Text
                                    style={{
                                      fontSize: 11,
                                      fontWeight: '700',
                                      color: cell.level >= 3 ? '#FFFFFF' : theme.textPrimary,
                                      fontVariant: ['tabular-nums'],
                                    }}
                                  >
                                    {cell.dayNum}
                                  </Text>
                                </TouchableOpacity>
                              ) : (
                                <View style={{ height: 32 }} />
                              )}
                            </View>
                          );
                        })}
                      </View>
                    </View>
                  )}

                  {/* Weekly Goal Bar with Expected Pace Vertical Marker */}
                  <View style={{ gap: 6 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ fontSize: 11.5, fontWeight: '600', color: theme.textSecondary }}>
                        Weekly Goal Pace ({analytics.consistency.weeklyPct}%)
                      </Text>
                      <Text
                        style={{
                          fontSize: 11.5,
                          fontWeight: '700',
                          color: theme.textPrimary,
                          fontVariant: ['tabular-nums'],
                        }}
                      >
                        {formatDurationSeconds(analytics.consistency.weeklyActualSeconds)} /{' '}
                        {formatDurationSeconds(analytics.consistency.weeklyTargetSeconds)}
                      </Text>
                    </View>
                    <View
                      style={{
                        height: 10,
                        borderRadius: 5,
                        backgroundColor: theme.trackOuter,
                        position: 'relative',
                        justifyContent: 'center',
                      }}
                    >
                      <View
                        style={{
                          height: '100%',
                          width: `${Math.min(100, analytics.consistency.weeklyPct)}%`,
                          borderRadius: 5,
                          backgroundColor: theme.accentTeal,
                        }}
                      />
                      {/* Expected Pace Vertical Marker */}
                      <View
                        style={{
                          position: 'absolute',
                          top: -3,
                          bottom: -3,
                          left: `${analytics.consistency.weeklyExpectedPacePct}%`,
                          width: 2.5,
                          borderRadius: 2,
                          backgroundColor: theme.textPrimary,
                        }}
                      />
                    </View>
                    <Text style={{ fontSize: 10, color: theme.textMuted }}>
                      Marker shows expected pace ({analytics.consistency.weeklyExpectedPacePct}%) by today
                    </Text>
                  </View>
                </View>
              ),
            })}

            {/* ==============================================================
                6. FOCUS RHYTHM & DEPTH (DEEP WORK RATIO + OPTIMAL ZONE + CIRCADIAN)
               ============================================================== */}
            {renderCardShell({
              title: 'Focus Rhythm & Depth',
              icon: 'compass',
              iconBg: theme.accentTealSoft,
              iconColor: theme.accentTeal,
              collapsible: true,
              isOpen: openFocusRhythm,
              onToggleOpen: () => setOpenFocusRhythm((v) => !v),
              rightControls: (
                <View
                  style={{
                    paddingHorizontal: 7,
                    paddingVertical: 3,
                    borderRadius: 99,
                    backgroundColor: theme.accentTealSoft,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 10.5,
                      fontWeight: '700',
                      color: theme.accentTeal,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {analytics.focusRhythm.deepWorkPct}% Deep
                  </Text>
                </View>
              ),
              children: (
                <View style={{ gap: 14 }}>
                  {/* Session Depth Duration Histogram with Optimal 25–60m Translucent Band */}
                  <View
                    style={{
                      padding: 12,
                      borderRadius: 14,
                      backgroundColor: theme.subtleBg,
                      borderWidth: 1,
                      borderColor: theme.subtleBorder,
                      gap: 10,
                    }}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View>
                        <Text style={[screenStyles.microLabel, { color: theme.textMuted }]}>SESSION DEPTH</Text>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textPrimary, marginTop: 2 }}>
                          Duration Distribution
                        </Text>
                      </View>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: theme.accentTeal }}>
                        Optimal 25–60m
                      </Text>
                    </View>

                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'flex-end',
                        height: 92,
                        paddingTop: 18,
                        position: 'relative',
                      }}
                    >
                      {/* Optimal Zone Translucent Band Behind Buckets 2 & 3 */}
                      <View
                        pointerEvents="none"
                        style={{
                          position: 'absolute',
                          left: '25%',
                          width: '50%',
                          top: 4,
                          bottom: 18,
                          borderRadius: 12,
                          backgroundColor: theme.accentTealSoft,
                          borderWidth: 1,
                          borderStyle: 'dashed',
                          borderColor: theme.accentTeal,
                        }}
                      />
                      {(() => {
                        const maxC = Math.max(...analytics.focusRhythm.durationBuckets.map((b) => b.count), 1);
                        return analytics.focusRhythm.durationBuckets.map((b) => {
                          const hPx = b.count > 0 ? Math.max(12, Math.round((b.count / maxC) * 48)) : 6;
                          return (
                            <View key={b.id} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                              <Text
                                style={{
                                  fontSize: 11,
                                  fontWeight: '700',
                                  color: theme.textPrimary,
                                  fontVariant: ['tabular-nums'],
                                }}
                              >
                                {b.count}
                              </Text>
                              <View
                                style={{
                                  width: 34,
                                  height: hPx,
                                  borderTopLeftRadius: 7,
                                  borderTopRightRadius: 7,
                                  borderBottomLeftRadius: 3,
                                  borderBottomRightRadius: 3,
                                  backgroundColor: b.color,
                                }}
                              />
                              <Text style={{ fontSize: 10, fontWeight: '600', color: theme.textMuted }}>
                                {b.label}
                              </Text>
                            </View>
                          );
                        });
                      })()}
                    </View>
                  </View>

                  {/* Interactive Circadian Rhythm Rows */}
                  <View
                    style={{
                      padding: 12,
                      borderRadius: 14,
                      backgroundColor: theme.subtleBg,
                      borderWidth: 1,
                      borderColor: theme.subtleBorder,
                      gap: 10,
                    }}
                  >
                    <View>
                      <Text style={[screenStyles.microLabel, { color: theme.textMuted }]}>CIRCADIAN RHYTHM</Text>
                      <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.textPrimary, marginTop: 2 }}>
                        Tap any slot to inspect subject & depth
                      </Text>
                    </View>

                    <View style={{ gap: 8 }}>
                      {analytics.focusRhythm.circadian.map((slot) => {
                        const isSel = selectedCircadian === slot.id;
                        return (
                          <TouchableOpacity
                            key={slot.id}
                            activeOpacity={0.75}
                            onPress={() => setSelectedCircadian(slot.id)}
                            style={{
                              padding: 9,
                              borderRadius: 12,
                              backgroundColor: isSel ? theme.card : 'transparent',
                              borderWidth: isSel ? 1 : 0,
                              borderColor: theme.accentTeal,
                              gap: 6,
                            }}
                          >
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.textPrimary }}>
                                {slot.label}{' '}
                                <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textMuted }}>
                                  {slot.windowLabel}
                                </Text>
                              </Text>
                              <Text
                                style={{
                                  fontSize: 12,
                                  fontWeight: '700',
                                  color: theme.textPrimary,
                                  fontVariant: ['tabular-nums'],
                                }}
                              >
                                {slot.sharePct}%{' '}
                                <Text style={{ fontWeight: '500', color: theme.textMuted }}>
                                  · {formatDurationSeconds(slot.seconds)}
                                </Text>
                              </Text>
                            </View>
                            <View style={{ height: 5, borderRadius: 3, backgroundColor: theme.trackOuter, overflow: 'hidden' }}>
                              <View
                                style={{
                                  height: '100%',
                                  width: `${Math.max(slot.seconds > 0 ? 4 : 0, slot.sharePct)}%`,
                                  backgroundColor: slot.color,
                                  borderRadius: 3,
                                }}
                              />
                            </View>
                            {isSel && (
                              <Text style={{ fontSize: 11, fontWeight: '600', color: theme.accentTeal }}>
                                Best for {slot.topSubject} · Avg {formatDurationSeconds(slot.avgSessionSeconds)} ({slot.sessionCount} sessions)
                              </Text>
                            )}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                </View>
              ),
            })}

            {/* ==============================================================
                7. ACADEMIC PERFORMANCE (70% CUTOFF + GAP DIAGNOSTIC + STUDY ROI)
               ============================================================== */}
            {renderCardShell({
              sectionKey: 'tests',
              title: 'Academic Performance',
              icon: 'award',
              iconBg: theme.accentAmberSoft,
              iconColor: theme.accentAmber,
              collapsible: true,
              isOpen: openAcademic,
              onToggleOpen: () => setOpenAcademic((v) => !v),
              rightControls:
                analytics.academic.attempted > 0 ? (
                  <GlidingSegmentedControl<AcademicTab>
                    theme={theme}
                    activeId={academicTab}
                    onSelect={setAcademicTab}
                    options={[
                      { id: 'trend', label: 'Trend' },
                      { id: 'subjects', label: 'Subjects' },
                    ]}
                  />
                ) : undefined,
              children: (
                <View style={{ gap: 12 }}>
                  {/* 3 Metric Pills */}
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {[
                      { label: 'Avg Score', val: `${analytics.academic.avgScorePct}%`, color: theme.accentSky },
                      { label: 'Accuracy', val: `${analytics.academic.avgAccuracyPct}%`, color: theme.accentTeal },
                      {
                        label: 'Best / Tests',
                        val: `${analytics.academic.bestScorePct}% · ${analytics.academic.attempted}`,
                        color: theme.textPrimary,
                      },
                    ].map((m) => (
                      <View
                        key={m.label}
                        style={{
                          flex: 1,
                          padding: 10,
                          borderRadius: 12,
                          backgroundColor: theme.subtleBg,
                          borderWidth: 1,
                          borderColor: theme.subtleBorder,
                        }}
                      >
                        <Text style={{ fontSize: 10.5, fontWeight: '600', color: theme.textMuted }}>{m.label}</Text>
                        <Text
                          style={{
                            fontSize: 16,
                            fontWeight: '800',
                            color: m.color,
                            fontVariant: ['tabular-nums'],
                            marginTop: 2,
                          }}
                        >
                          {m.val}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {/* Score vs. Accuracy Gap Diagnostic Banner */}
                  <View
                    style={{
                      padding: 11,
                      borderRadius: 12,
                      backgroundColor: theme.accentSkySoft,
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '600', color: theme.accentSky, lineHeight: 17 }}>
                      {analytics.academic.gapDiagnostic}
                    </Text>
                  </View>

                  {academicTab === 'trend' ? (
                    analytics.academic.trendSeries.length >= 2 ? (
                      <View style={{ gap: 10 }}>
                        <TestTrendAreaChart
                          data={analytics.academic.trendSeries}
                          selectedIdx={safeTestIdx}
                          onSelectIdx={setSelectedTestIdx}
                          animateKey={periodAnimKey}
                          theme={theme}
                        />
                        {selectedTestRecord && (
                          <View
                            style={{
                              padding: 11,
                              borderRadius: 12,
                              backgroundColor: theme.subtleBg,
                              borderWidth: 1,
                              borderColor: theme.subtleBorder,
                              gap: 4,
                            }}
                          >
                            <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.textPrimary }}>
                              {selectedTestRecord.title}{' '}
                              <Text style={{ fontWeight: '500', color: theme.textMuted }}>
                                · {selectedTestRecord.subject} · {formatCompactDate(selectedTestRecord.date)}
                              </Text>
                            </Text>
                            <View style={{ flexDirection: 'row', gap: 14 }}>
                              <Text style={{ fontSize: 12, fontWeight: '800', color: theme.accentSky }}>
                                Score {selectedTestRecord.scorePct}%
                              </Text>
                              <Text style={{ fontSize: 12, fontWeight: '800', color: theme.accentTeal }}>
                                Acc {selectedTestRecord.accuracyPct}%
                              </Text>
                            </View>
                          </View>
                        )}
                      </View>
                    ) : (
                      <Text style={{ fontSize: 12, color: theme.textMuted }}>
                        Complete at least 2 tests in this period to plot your score & accuracy trend curve.
                      </Text>
                    )
                  ) : (
                    /* Subject Readiness ROI Matrix */
                    <View style={{ gap: 8 }}>
                      {analytics.academic.subjectRoi.map((roi) => (
                        <View
                          key={roi.subject}
                          style={{
                            padding: 11,
                            borderRadius: 12,
                            backgroundColor: theme.subtleBg,
                            borderWidth: 1,
                            borderColor: theme.subtleBorder,
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <View style={{ gap: 2 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: roi.color }} />
                              <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textPrimary }}>
                                {roi.subject}
                              </Text>
                            </View>
                            <Text style={{ fontSize: 11, color: theme.textMuted }}>
                              {roi.testCount} tests · {formatDurationSeconds(roi.focusSeconds)} focus invested
                            </Text>
                          </View>
                          <View style={{ alignItems: 'flex-end' }}>
                            <Text style={{ fontSize: 14, fontWeight: '800', color: theme.accentSky }}>
                              {roi.avgScorePct}%
                            </Text>
                            <Text style={{ fontSize: 10.5, fontWeight: '600', color: theme.accentTeal }}>
                              Acc {roi.avgAccuracyPct}%
                            </Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              ),
            })}

            <View
              style={{
                flexDirection: isExpandedOrLarger ? 'row' : 'column',
                gap: isExpandedOrLarger ? gutter : 16,
                alignItems: isExpandedOrLarger ? 'stretch' : undefined,
              }}
            >
            <View style={isExpandedOrLarger ? { flex: 1, minWidth: 0 } : undefined}>
            {/* ==============================================================
                8. PLANNER EXECUTION (SECOND-LAST CARD! LIVE TASK TOGGLE + LINKED SESSIONS)
               ============================================================== */}
            {renderCardShell({
              sectionKey: 'tasks',
              title: 'Planner Execution',
              icon: 'listTodo',
              iconBg: theme.accentVioletSoft,
              iconColor: theme.accentViolet,
              rightControls: (
                <TouchableOpacity
                  activeOpacity={0.75}
                  onPress={() => {
                    setTaskFilter('all');
                    setShowAllTasksModal(true);
                  }}
                  style={{
                    paddingHorizontal: 9,
                    paddingVertical: 4,
                    borderRadius: 9,
                    backgroundColor: theme.subtleBg,
                    borderWidth: 1,
                    borderColor: theme.cardBorder,
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textPrimary }}>
                    View All ({analytics.tasks.total})
                  </Text>
                </TouchableOpacity>
              ),
              children: (
                <View style={{ gap: 12 }}>
                  {/* Completion Rate + Estimation Realism Banner */}
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: 10,
                      borderRadius: 12,
                      backgroundColor: theme.subtleBg,
                      borderWidth: 1,
                      borderColor: theme.subtleBorder,
                    }}
                  >
                    <View>
                      <Text style={[screenStyles.microLabel, { color: theme.textMuted }]}>COMPLETION RATE</Text>
                      <Text style={{ fontSize: 16, fontWeight: '800', color: theme.textPrimary, marginTop: 2 }}>
                        {analytics.tasks.completionPct}%{' '}
                        <Text style={{ fontSize: 11.5, fontWeight: '500', color: theme.textMuted }}>
                          ({analytics.tasks.completed}/{analytics.tasks.total} done)
                        </Text>
                      </Text>
                    </View>
                    <View
                      style={{
                        paddingHorizontal: 9,
                        paddingVertical: 4,
                        borderRadius: 99,
                        backgroundColor: theme.accentVioletSoft,
                      }}
                    >
                      <Text style={{ fontSize: 10.5, fontWeight: '700', color: theme.accentViolet }}>
                        {analytics.tasks.estimationCaption}
                      </Text>
                    </View>
                  </View>

                  {/* Top 3 Prioritized Task Cards */}
                  <View style={{ gap: 10 }}>
                    {analytics.tasks.prioritized.slice(0, 3).map((task) => {
                      const pct =
                        task.plannedMinutes > 0
                          ? Math.min(100, Math.round((task.actualMinutes / task.plannedMinutes) * 100))
                          : 0;
                      const isDone = task.status === 'completed';
                      const isOverdue = !isDone && task.dueDate < REFERENCE_DATE_STR;
                      const isExpanded = !!expandedTaskIds[task.id];
                      const linked = analytics.tasks.linkedSessionsByTask[task.id] || [];

                      return (
                        <View
                          key={task.id}
                          style={{
                            padding: 12,
                            borderRadius: 14,
                            backgroundColor: theme.subtleBg,
                            borderWidth: 1,
                            borderColor: theme.subtleBorder,
                            borderLeftWidth: isOverdue ? 3 : 1,
                            borderLeftColor: isOverdue ? theme.accentRose : theme.subtleBorder,
                            gap: 8,
                          }}
                        >
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <View
                                style={{
                                  width: 7,
                                  height: 7,
                                  borderRadius: 4,
                                  backgroundColor: getSubjectColor(task.subject),
                                }}
                              />
                              <Text
                                style={{
                                  fontSize: 11.5,
                                  fontWeight: '700',
                                  color: getSubjectColor(task.subject),
                                }}
                              >
                                {task.subject}
                              </Text>
                            </View>

                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                              <View
                                style={{
                                  paddingHorizontal: 8,
                                  paddingVertical: 2,
                                  borderRadius: 99,
                                  backgroundColor: isDone
                                    ? theme.accentEmeraldSoft
                                    : isOverdue
                                      ? theme.accentRoseSoft
                                      : theme.card,
                                }}
                              >
                                <Text
                                  style={{
                                    fontSize: 10,
                                    fontWeight: '700',
                                    color: isDone
                                      ? theme.accentEmerald
                                      : isOverdue
                                        ? theme.accentRose
                                        : theme.textMuted,
                                  }}
                                >
                                  {isDone ? 'Completed' : isOverdue ? 'Overdue' : 'Pending'}
                                </Text>
                              </View>

                              {/* Live Inline Completion Toggle */}
                              <TouchableOpacity
                                activeOpacity={0.75}
                                onPress={() => handleToggleTaskLive(task.id)}
                                style={{
                                  width: 22,
                                  height: 22,
                                  borderRadius: 6,
                                  borderWidth: 1.5,
                                  borderColor: isDone ? theme.accentEmerald : theme.textMuted,
                                  backgroundColor: isDone ? theme.accentEmerald : theme.card,
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                {isDone && <SvgIcon name="check" size={12} color="#FFFFFF" />}
                              </TouchableOpacity>
                            </View>
                          </View>

                          <TouchableOpacity
                            activeOpacity={0.8}
                            onPress={() => {
                              triggerSmoothLayout();
                              setExpandedTaskIds((p) => ({ ...p, [task.id]: !p[task.id] }));
                            }}
                            style={{ gap: 8 }}
                          >
                            <Text
                              style={{
                                fontSize: 13,
                                fontWeight: '700',
                                color: isDone ? theme.textMuted : theme.textPrimary,
                                textDecorationLine: isDone ? 'line-through' : 'none',
                              }}
                            >
                              {task.title}
                            </Text>
                            <View style={{ height: 5, borderRadius: 3, backgroundColor: theme.trackOuter, overflow: 'hidden' }}>
                              <View
                                style={{
                                  height: '100%',
                                  width: `${pct}%`,
                                  borderRadius: 3,
                                  backgroundColor: theme.accentTeal,
                                }}
                              />
                            </View>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Text style={{ fontSize: 11, color: theme.textMuted, fontVariant: ['tabular-nums'] }}>
                                {formatMinutes(task.actualMinutes)} / {formatMinutes(task.plannedMinutes)}
                              </Text>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                <Text style={{ fontSize: 11, color: theme.textMuted }}>
                                  Due {formatCompactDate(task.dueDate)}
                                </Text>
                                <SvgIcon
                                  name={isExpanded ? 'chevronUp' : 'chevronDown'}
                                  size={13}
                                  color={theme.textMuted}
                                />
                              </View>
                            </View>
                          </TouchableOpacity>

                          {/* Expandable Linked Sessions */}
                          {isExpanded && (
                            <View
                              style={{
                                borderTopWidth: 1,
                                borderTopColor: theme.divider,
                                paddingTop: 8,
                                gap: 5,
                              }}
                            >
                              <Text style={[screenStyles.microLabel, { color: theme.textMuted }]}>
                                LINKED FOCUS SESSIONS ({linked.length})
                              </Text>
                              {linked.length === 0 ? (
                                <Text style={{ fontSize: 11, color: theme.textMuted }}>
                                  No timer sessions linked yet.
                                </Text>
                              ) : (
                                linked.slice(0, 3).map((s) => (
                                  <View
                                    key={s.id}
                                    style={{ flexDirection: 'row', justifyContent: 'space-between' }}
                                  >
                                    <Text style={{ fontSize: 11, color: theme.textSecondary }}>
                                      {formatCompactDate(s.date)} · {formatHourLabel(s.startHour)} ({s.activity})
                                    </Text>
                                    <Text
                                      style={{
                                        fontSize: 11,
                                        fontWeight: '700',
                                        color: theme.textPrimary,
                                        fontVariant: ['tabular-nums'],
                                      }}
                                    >
                                      {formatDurationSeconds(s.durationSeconds)}
                                    </Text>
                                  </View>
                                ))
                              )}
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                </View>
              ),
            })}
            </View>

            <View style={isExpandedOrLarger ? { flex: 1, minWidth: 0 } : undefined}>
            {/* ==============================================================
                9. SMART STUDY SIGNALS (LAST CARD! VERIFIED DATA + MICRO-CTAs)
               ============================================================== */}
            {renderCardShell({
              title: 'Smart Study Signals',
              icon: 'sparkles',
              iconBg: theme.accentTealSoft,
              iconColor: theme.accentTeal,
              collapsible: true,
              isOpen: openInsights,
              onToggleOpen: () => setOpenInsights((v) => !v),
              rightControls: (
                <View
                  style={{
                    paddingHorizontal: 7,
                    paddingVertical: 3,
                    borderRadius: 99,
                    backgroundColor: theme.accentEmeraldSoft,
                  }}
                >
                  <Text style={{ fontSize: 10, fontWeight: '700', color: theme.accentEmerald }}>
                    Verified Data
                  </Text>
                </View>
              ),
              children: (
                <View style={{ gap: 10 }}>
                  {analytics.insights.map((ins) => {
                    const toneColor =
                      ins.tone === 'amber'
                        ? theme.accentAmber
                        : ins.tone === 'rose'
                          ? theme.accentRose
                          : ins.tone === 'sky'
                            ? theme.accentSky
                            : theme.accentTeal;
                    const toneBg =
                      ins.tone === 'amber'
                        ? theme.accentAmberSoft
                        : ins.tone === 'rose'
                          ? theme.accentRoseSoft
                          : ins.tone === 'sky'
                            ? theme.accentSkySoft
                            : theme.accentTealSoft;
                    return (
                      <View
                        key={ins.id}
                        style={{
                          padding: 12,
                          borderRadius: 14,
                          backgroundColor: theme.subtleBg,
                          borderWidth: 1,
                          borderColor: theme.subtleBorder,
                          gap: 6,
                        }}
                      >
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textPrimary, flex: 1 }}>
                            {ins.title}
                          </Text>
                          <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 99, backgroundColor: toneBg }}>
                            <Text style={{ fontSize: 10, fontWeight: '800', color: toneColor }}>
                              {ins.impactChip}
                            </Text>
                          </View>
                        </View>
                        <Text style={{ fontSize: 12, color: theme.textSecondary, lineHeight: 17 }}>
                          {ins.body}
                        </Text>
                        <TouchableOpacity
                          activeOpacity={0.75}
                          onPress={() => handleInsightAction(ins)}
                          style={{ alignSelf: 'flex-end', marginTop: 2 }}
                        >
                          <Text style={{ fontSize: 11.5, fontWeight: '800', color: toneColor }}>
                            {ins.ctaLabel}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              ),
            })}
            </View>
            </View>
          </>
        </ResponsiveContainer>
      </ScrollView>

      {/* ====================================================================
          ALL TASKS MODAL (FILTER PILLS + SEARCH + LIVE TOGGLE)
         ==================================================================== */}
      <Modal
        visible={showAllTasksModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAllTasksModal(false)}
      >
        <View style={screenStyles.modalBackdrop}>
          <View
            style={[
              screenStyles.modalCard,
              {
                backgroundColor: theme.card,
                borderColor: theme.cardBorder,
                maxWidth: isTabletOrLarger ? 540 : undefined,
                width: '100%',
                alignSelf: 'center',
                maxHeight: Math.round(height * (isShortViewport ? 0.92 : 0.85)),
              },
            ]}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: theme.textPrimary }}>
                Planner Tasks ({analytics.tasks.total})
              </Text>
              <TouchableOpacity onPress={() => setShowAllTasksModal(false)} style={screenStyles.iconBtn}>
                <SvgIcon name="x" size={16} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            {/* Search Input */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingHorizontal: 10,
                paddingVertical: 7,
                borderRadius: 12,
                backgroundColor: theme.subtleBg,
                borderWidth: 1,
                borderColor: theme.cardBorder,
              }}
            >
              <SvgIcon name="search" size={14} color={theme.textMuted} />
              <TextInput
                value={taskSearch}
                onChangeText={setTaskSearch}
                placeholder="Search tasks or subjects..."
                placeholderTextColor={theme.textMuted}
                style={{ flex: 1, fontSize: 12.5, color: theme.textPrimary, padding: 0 }}
              />
            </View>

            {/* Filter Chips */}
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {(['all', 'pending', 'overdue', 'completed'] as TaskFilterMode[]).map((f) => {
                const active = taskFilter === f;
                return (
                  <TouchableOpacity
                    key={f}
                    onPress={() => setTaskFilter(f)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 99,
                      backgroundColor: active ? theme.accentTeal : theme.subtleBg,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        textTransform: 'capitalize',
                        color: active ? '#FFFFFF' : theme.textSecondary,
                      }}
                    >
                      {f}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 8 }}>
              {filteredModalTasks.map((t) => {
                const isDone = t.status === 'completed';
                const isOverdue = !isDone && t.dueDate < REFERENCE_DATE_STR;
                return (
                  <View
                    key={t.id}
                    style={{
                      padding: 11,
                      borderRadius: 12,
                      backgroundColor: theme.subtleBg,
                      borderWidth: 1,
                      borderColor: theme.subtleBorder,
                      borderLeftWidth: isOverdue ? 3 : 1,
                      borderLeftColor: isOverdue ? theme.accentRose : theme.subtleBorder,
                      flexDirection: 'row',
                      alignItems: 'flex-start',
                      gap: 10,
                    }}
                  >
                    <TouchableOpacity
                      onPress={() => handleToggleTaskLive(t.id)}
                      style={{
                        marginTop: 2,
                        width: 20,
                        height: 20,
                        borderRadius: 6,
                        borderWidth: 1.5,
                        borderColor: isDone ? theme.accentEmerald : theme.textMuted,
                        backgroundColor: isDone ? theme.accentEmerald : theme.card,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {isDone && <SvgIcon name="check" size={11} color="#FFFFFF" />}
                    </TouchableOpacity>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        style={{
                          fontSize: 12.5,
                          fontWeight: '700',
                          color: isDone ? theme.textMuted : theme.textPrimary,
                          textDecorationLine: isDone ? 'line-through' : 'none',
                        }}
                      >
                        {t.title}
                      </Text>
                      <Text style={{ fontSize: 11, color: theme.textMuted }}>
                        {t.subject} · Due {formatCompactDate(t.dueDate)} · {formatMinutes(t.actualMinutes)}/
                        {formatMinutes(t.plannedMinutes)}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ====================================================================
          SHAREABLE STUDY SNAPSHOT MODAL (EXPORTABLE DARK SUMMARY CARD)
         ==================================================================== */}
      <Modal
        visible={showShareModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowShareModal(false)}
      >
        <View style={screenStyles.modalBackdrop}>
          <View
            style={[
              screenStyles.modalCard,
              {
                backgroundColor: theme.card,
                borderColor: theme.cardBorder,
                maxWidth: isTabletOrLarger ? 540 : undefined,
                width: '100%',
                alignSelf: 'center',
                maxHeight: Math.round(height * (isShortViewport ? 0.92 : 0.85)),
              },
            ]}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: theme.textPrimary }}>
                Share Study Snapshot
              </Text>
              <TouchableOpacity onPress={() => setShowShareModal(false)} style={screenStyles.iconBtn}>
                <SvgIcon name="x" size={16} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            {/* High-Contrast Exportable Card Preview */}
            <View style={screenStyles.shareCardPreview}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                  <View style={[screenStyles.brandBadge, { width: 24, height: 24 }]}>
                    <Text style={{ fontSize: 9.5, fontWeight: '800', color: '#FFFFFF' }}>SS</Text>
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF' }}>
                    Study <Text style={{ color: '#5EEAD4' }}>Sakha</Text>
                  </Text>
                </View>
                <View
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 99,
                    backgroundColor: 'rgba(255,255,255,0.12)',
                  }}
                >
                  <Text style={{ fontSize: 10, fontWeight: '700', color: '#99F6E4' }}>
                    {rangeShortLabel}
                  </Text>
                </View>
              </View>

              <View>
                <Text style={{ fontSize: 9.5, fontWeight: '700', letterSpacing: 1, color: '#5EEAD4' }}>
                  VERIFIED RECORDED FOCUS
                </Text>
                <Text
                  style={{
                    fontSize: 32,
                    fontWeight: '800',
                    color: '#FFFFFF',
                    fontVariant: ['tabular-nums'],
                    marginTop: 2,
                  }}
                >
                  {formatDurationSeconds(analytics.hero.totalActualSeconds)}
                </Text>
                <Text style={{ fontSize: 11, color: '#CBD5E1', marginTop: 2 }}>
                  {rangeDateCaption} · {analytics.hero.totalSessions} focus sessions
                </Text>
              </View>

              {/* Mini 7-Day Rhythm Strip */}
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: 38 }}>
                {(() => {
                  const maxSec = Math.max(
                    ...analytics.activity.trailing7Series.map((b) => b.seconds),
                    1
                  );
                  return analytics.activity.trailing7Series.map((b) => {
                    const pct = b.seconds > 0 ? Math.max(18, Math.round((b.seconds / maxSec) * 100)) : 10;
                    return (
                      <View
                        key={b.key}
                        style={{
                          flex: 1,
                          height: `${pct}%`,
                          borderTopLeftRadius: 4,
                          borderTopRightRadius: 4,
                          backgroundColor: b.seconds > 0 ? '#14B8A6' : 'rgba(255,255,255,0.12)',
                        }}
                      />
                    );
                  });
                })()}
              </View>

              <View style={{ flexDirection: 'row', gap: 8, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.12)', paddingTop: 10 }}>
                <View style={{ flex: 1, padding: 9, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.07)' }}>
                  <Text style={{ fontSize: 9, fontWeight: '700', color: '#94A3B8' }}>STREAK & GOAL</Text>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#FFFFFF', marginTop: 2 }}>
                    {analytics.consistency.currentStreak}d · {analytics.hero.dailyGoalAvgPct}% goal
                  </Text>
                </View>
                <View style={{ flex: 1, padding: 9, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.07)' }}>
                  <Text style={{ fontSize: 9, fontWeight: '700', color: '#94A3B8' }}>TOP SUBJECT</Text>
                  <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '800', color: '#FFFFFF', marginTop: 2 }}>
                    {analytics.distribution.subjects[0]
                      ? `${analytics.distribution.subjects[0].name} (${analytics.distribution.subjects[0].sharePercent}%)`
                      : '—'}
                  </Text>
                </View>
              </View>
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
              <TouchableOpacity
                onPress={() => setShowShareModal(false)}
                style={{
                  paddingHorizontal: 14,
                  paddingVertical: 9,
                  borderRadius: 11,
                  backgroundColor: theme.subtleBg,
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary }}>Close</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleNativeShare}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 15,
                  paddingVertical: 9,
                  borderRadius: 11,
                  backgroundColor: '#0D9488',
                }}
              >
                <SvgIcon name="share" size={13} color="#FFFFFF" />
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>Share Summary</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ====================================================================
          CUSTOM DATE RANGE CALENDAR MODAL (REUSED FROM STUDY PLANNER)
         ==================================================================== */}
      <MaterialDatePickerModal
        visible={customDatePickerField !== null}
        target={customDatePickerField === 'to' ? 'end' : 'start'}
        value={parseISO(customDatePickerField === 'to' ? draftEndISO : draftStartISO)}
        maxDate={maxCalendarDate}
        onCancel={() => setCustomDatePickerField(null)}
        onConfirm={handleConfirmCustomDate}
      />

      {/* ====================================================================
          TOAST FEEDBACK BANNER
         ==================================================================== */}
      {toastMessage && (
        <View pointerEvents="none" style={screenStyles.toastWrap}>
          <View
            style={[
              screenStyles.toastPill,
              { backgroundColor: isDark ? '#F8FAFC' : '#0F172A' },
            ]}
          >
            <Text style={{ fontSize: 12, fontWeight: '700', color: isDark ? '#0F172A' : '#FFFFFF' }}>
              {toastMessage}
            </Text>
          </View>
        </View>
      )}
      </View>
    </Shell>
  );
};

const screenStyles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  floatingPillWrap: {
    position: 'absolute',
    top: 10,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 25,
  },
  scrollPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  captionShareBtn: {
    width: 28,
    height: 28,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtn: {
    padding: 7,
    borderRadius: 10,
  },
  brandBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#0D9488',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 28,
    gap: 16,
  },
  customPickerBox: {
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
  },
  customFieldRow: {
    flexDirection: 'row',
    gap: 8,
  },
  customFieldBox: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 11,
    borderWidth: 1,
  },
  calendarFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  calendarActionBtn: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  cardHeader: {
    paddingHorizontal: 14,
    paddingVertical: 13,
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  cardIconBox: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  cardRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
  },
  collapseBtn: {
    padding: 4,
    borderRadius: 8,
  },
  cardBody: {
    paddingHorizontal: 14,
    paddingBottom: 15,
  },
  ringPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiTile: {
    width: '48.3%',
    padding: 11,
    borderRadius: 14,
    borderWidth: 1,
  },
  stackToggleBtn: {
    padding: 6,
    borderRadius: 9,
    borderWidth: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.65)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  shareCardPreview: {
    borderRadius: 18,
    padding: 18,
    backgroundColor: '#0B1B2B',
    borderWidth: 1,
    borderColor: 'rgba(20, 184, 166, 0.3)',
    gap: 14,
  },
  toastWrap: {
    position: 'absolute',
    bottom: 18,
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  toastPill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 99,
    elevation: 4,
  },
  microLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
});

export default StatisticsScreen;
