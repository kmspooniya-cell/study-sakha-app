// @ts-nocheck - Generated Gemini UI: React Native/JSX types are intentionally retained at the integration boundary.
import React, { useState, useEffect, useRef, useMemo, useCallback, useContext } from 'react';
import {
  AppState,
  View,
  Text,
  TouchableOpacity,
  Pressable,
  ScrollView,
  TextInput,
  Modal,
  Animated,
  BackHandler,
  Easing,
  StyleSheet,
  Platform,
  Keyboard,
  KeyboardAvoidingView,
  UIManager,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Path, Circle, Rect, Ellipse } from 'react-native-svg';
import {
  BellIcon as ReminderBellIcon,
  ChevronsUpDownIcon,
  SettingsIcon,
} from '../src/features/planner/components/PlannerIcons';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { getUserScopedStorageKey, PlannerScheduleItem, useStore } from '../lib/store';
import { getPreferredSubjectOptions, normalizeSubjectList } from '../lib/subjectRegistry';
import {
  DEFAULT_TIMEFRAMES,
  SUBJECT_COLORS,
  isReminderOption,
  type PlannerSubject,
  type PlannerTimeframe,
  type ReminderOption,
} from '../src/features/planner/plannerSettings.types';
import {
  PlannerSettingsView,
  type PlannerSettingsSubScreen,
} from '../src/features/planner/components/PlannerSettingsView';
import { ReminderVerticalPopup } from '../src/features/planner/components/ReminderVerticalPopup';
import { submitStudyMemberActivityToJoinedGroups } from '../lib/groupRooms';
import { ResponsiveContainer, SplitView } from '../components/layout';
import { useResponsiveLayout } from '../study-sakha-design-system-native/src/theme/tokens/dimensions';
import { useAndroidKeyboardOverlap } from '../hooks/useAndroidKeyboardOverlap';
import { useTheme as useAppTheme } from '../lib/theme';
import { Shell } from '../components/Shell';
import GeminiPlannerSchedule from '../components/GeminiPlannerSchedule';
import type { ScheduleData } from '../components/GeminiPlannerSchedule';
import { FocusSessionSetupModal } from '../components/FocusSessionSetupModal';
import type { FocusSessionSetup } from '../components/FocusSessionSetupModal';
import type { AppNavigation, AppRoute } from '../lib/navigation';
import { getPlannerScheduleOccurrence, scheduleItemOccursOnDate } from '../lib/planner';
import { calculateScheduleFocusDuration } from '../lib/focusSetup';
import { useOptionalFocusSession } from '../lib/focusSession';
import { SSDSScreenHeader, SSDSSurface, SSDSText, useSSDSTheme } from '../lib/ssds';
import { SmartPdfStudioModal } from '../src/features/plannerPdf/SmartPdfStudioModal';
import { PlannerPdfButton } from '../src/features/plannerPdf/PlannerPdfButton';
import type {
  PdfStudioOpenOptions,
  PdfStudyPlan,
  PlannerActiveFilterContext,
} from '../src/features/plannerPdf/types';
import {
  isPlannerDate,
  migratePlannerScheduleItem,
  normalizePlannerCategory,
  normalizePlannerTime,
  stripInvalidTimeFromRecord,
  type PlannerRecurrenceRule,
  type PlannerRecoveryEntry,
} from '../lib/plannerSchedule';
import { buildFocusLockSchedules, focusLockNative } from '../lib/focusLockNative';
import { FOCUS_LOCK_STORAGE_KEY } from '../lib/focusLockSnapshot';

/* ========================================================================= */
/* DESIGN TOKENS & CATEGORY CONFIGURATION (1:1 FROM HTML TAILWIND THEME)     */
/* ========================================================================= */

const LIGHT_THEME = {
  isDark: false,
  bgBody: '#F8FAFC', // slate-50
  bgSurface: '#FFFFFF', // white
  bgSurfaceTranslucent: 'rgba(255, 255, 255, 0.95)',
  bgMuted: 'rgba(248, 250, 252, 0.8)', // slate-50/80
  bgSubtle: '#F1F5F9', // slate-100
  bgInput: 'rgba(241, 245, 249, 0.9)', // slate-100/90
  bgSwitcher: 'rgba(226, 232, 240, 0.75)', // slate-200/75
  bgSwitcherBorder: 'rgba(226, 232, 240, 0.6)',
  bgHover: '#F1F5F9',
  bgSelectedCell: 'rgba(239, 246, 255, 0.8)', // blue-50/80
  bgTodayCell: '#F8FAFC', // slate-50
  bgOtherMonthCell: 'rgba(248, 250, 252, 0.5)',
  bgDetailRows: 'rgba(248, 250, 252, 0.5)',
  bgNotesBox: 'rgba(241, 245, 249, 0.8)',
  bgToast: '#0F172A',
  textToast: '#FFFFFF',
  toastDot: '#2DD4BF',

  borderDefault: 'rgba(226, 232, 240, 0.8)', // slate-200/80
  borderStrong: '#E2E8F0', // slate-200
  borderSubtle: '#F1F5F9', // slate-100
  borderTodayCell: '#BFDBFE', // blue-200
  borderSelectedCell: '#3B82F6', // blue-500

  textPrimary: '#0F172A', // slate-900
  textSecondary: '#475569', // slate-600
  textBody: '#334155', // slate-700
  textMuted: '#64748B', // slate-500
  textFaint: '#94A3B8', // slate-400
  textSundayHeader: 'rgba(244, 63, 94, 0.8)', // rose-500/80
  textSundayNum: '#F43F5E', // rose-500

  blue600: '#2563EB',
  blue500: '#3B82F6',
  blue400: '#60A5FA',
  blue700: '#1D4ED8',
  blueSoftBg: '#EFF6FF', // blue-50
  blueSoftText: '#2563EB',
  blueSelectedNumBg: '#DBEAFE', // blue-100
  blueSelectedNumText: '#1D4ED8', // blue-700
  bluePillBorder: '#BFDBFE',
  blueActiveBorder: '#60A5FA',

  teal500: '#14B8A6',
  rose500: '#F43F5E',
  rose600: '#E11D48',
  roseSoftBg: '#FFF1F2',
  roseSoftBorder: '#FECDD3',
  roseSoftText: '#E11D48',
  amber400: '#FBBF24',
  amber600: '#D97706',

  backdrop: 'rgba(15, 23, 42, 0.45)',
  modalBackdrop: 'rgba(15, 23, 42, 0.5)',
  dragHandle: '#E2E8F0',

  outlinedPillBorder: '#334155',
  stepperMinusBg: '#0F172A',
  stepperMinusText: '#FFFFFF',
  chipActiveBg: '#0F172A',
  chipActiveText: '#FFFFFF',
};

const DARK_THEME = {
  isDark: true,
  bgBody: '#020617', // slate-950
  bgSurface: '#0F172A', // slate-900
  bgSurfaceTranslucent: 'rgba(15, 23, 42, 0.95)',
  bgMuted: 'rgba(15, 23, 42, 0.6)',
  bgSubtle: '#1E293B', // slate-800
  bgInput: 'rgba(30, 41, 59, 0.9)', // slate-800/90
  bgSwitcher: 'rgba(30, 41, 59, 0.9)',
  bgSwitcherBorder: 'rgba(51, 65, 85, 0.6)',
  bgHover: '#1E293B',
  bgSelectedCell: 'rgba(23, 37, 84, 0.4)', // blue-950/40
  bgTodayCell: 'rgba(30, 41, 59, 0.5)', // slate-800/50
  bgOtherMonthCell: 'rgba(15, 23, 42, 0.3)',
  bgDetailRows: 'rgba(30, 41, 59, 0.3)',
  bgNotesBox: 'rgba(30, 41, 59, 0.7)',
  bgToast: '#F1F5F9',
  textToast: '#0F172A',
  toastDot: '#0D9488',

  borderDefault: '#1E293B', // slate-800
  borderStrong: '#334155', // slate-700
  borderSubtle: 'rgba(30, 41, 59, 0.8)',
  borderTodayCell: 'rgba(30, 64, 175, 0.8)', // blue-800/80
  borderSelectedCell: '#60A5FA', // blue-400

  textPrimary: '#FFFFFF',
  textSecondary: '#CBD5E1', // slate-300
  textBody: '#E2E8F0', // slate-200
  textMuted: '#94A3B8', // slate-400
  textFaint: '#64748B', // slate-500
  textSundayHeader: 'rgba(251, 113, 133, 0.8)', // rose-400/80
  textSundayNum: '#FB7185', // rose-400

  blue600: '#2563EB',
  blue500: '#3B82F6',
  blue400: '#60A5FA',
  blue700: '#93C5FD',
  blueSoftBg: 'rgba(23, 37, 84, 0.7)', // blue-950/70
  blueSoftText: '#93C5FD', // blue-300
  blueSelectedNumBg: 'rgba(30, 58, 138, 0.8)', // blue-900/80
  blueSelectedNumText: '#BFDBFE', // blue-200
  bluePillBorder: '#334155',
  blueActiveBorder: '#3B82F6',

  teal500: '#14B8A6',
  rose500: '#F43F5E',
  rose600: '#E11D48',
  roseSoftBg: 'rgba(76, 5, 25, 0.6)',
  roseSoftBorder: '#9F1239',
  roseSoftText: '#FB7185',
  amber400: '#FBBF24',
  amber600: '#F59E0B',

  backdrop: 'rgba(0, 0, 0, 0.65)',
  modalBackdrop: 'rgba(0, 0, 0, 0.7)',
  dragHandle: '#334155',

  outlinedPillBorder: '#94A3B8',
  stepperMinusBg: '#F1F5F9',
  stepperMinusText: '#0F172A',
  chipActiveBg: '#FFFFFF',
  chipActiveText: '#0F172A',
};

/** Maps the planner's visual roles to the active app palette. The historical
 * constants above are retained only as documentation for category artwork;
 * no rendered planner surface is selected from them. */
export const getPlannerTheme = (colors, isDark) => ({
  isDark,
  bgBody: colors.background,
  bgSurface: colors.surface,
  bgSurfaceTranslucent: colors.surfaceElevated,
  bgMuted: colors.surfaceSecondary,
  bgSubtle: colors.surfaceTertiary,
  bgInput: colors.surfaceTertiary,
  bgSwitcher: colors.surfaceTertiary,
  bgSwitcherBorder: colors.borderSubtle,
  bgHover: colors.surfaceSelected,
  bgSelectedCell: colors.surfaceSelected,
  bgTodayCell: colors.backgroundSecondary,
  bgOtherMonthCell: colors.backgroundSecondary,
  bgDetailRows: colors.surfaceSecondary,
  bgNotesBox: colors.surfaceSecondary,
  bgToast: colors.surfaceElevated,
  textToast: colors.textPrimary,
  toastDot: colors.secondary,
  borderDefault: colors.border,
  borderStrong: colors.borderStrong,
  borderSubtle: colors.borderSubtle,
  borderTodayCell: colors.borderFocused,
  borderSelectedCell: colors.borderSelected,
  textPrimary: colors.textPrimary,
  textSecondary: colors.textSecondary,
  textBody: colors.textSecondary,
  textMuted: colors.textTertiary,
  textFaint: colors.textMuted,
  textSundayHeader: colors.danger,
  textSundayNum: colors.danger,
  blue600: colors.primary,
  blue500: colors.primary,
  blue400: colors.primaryDark,
  blue700: colors.primaryDark,
  blueSoftBg: colors.primaryLight,
  blueSoftText: colors.primary,
  blueSelectedNumBg: colors.surfaceSelected,
  blueSelectedNumText: colors.primaryDark,
  bluePillBorder: colors.borderSelected,
  blueActiveBorder: colors.borderFocused,
  teal500: colors.secondary,
  rose500: colors.danger,
  rose600: colors.danger,
  roseSoftBg: colors.dangerBackground,
  roseSoftBorder: colors.danger,
  roseSoftText: colors.danger,
  amber400: colors.warning,
  amber600: colors.warning,
  backdrop: isDark ? 'rgba(0,0,0,0.65)' : 'rgba(0,0,0,0.42)',
  modalBackdrop: colors.overlay,
  dragHandle: colors.borderStrong,
  outlinedPillBorder: colors.borderStrong,
  stepperMinusBg: colors.textPrimary,
  stepperMinusText: colors.textInverse,
  chipActiveBg: colors.textPrimary,
  chipActiveText: colors.textInverse,
});

const CATEGORIES = {
  task: {
    id: 'task',
    label: 'Tasks',
    singular: 'Task',
    dotBg: '#3B82F6',
    bar: '#3B82F6',
    pillBgLight: '#EFF6FF',
    pillBgDark: 'rgba(23, 37, 84, 0.7)',
    pillTextLight: '#1D4ED8',
    pillTextDark: '#93C5FD',
  },
  class: {
    id: 'class',
    label: 'Classes',
    singular: 'Class',
    dotBg: '#10B981',
    bar: '#10B981',
    pillBgLight: '#ECFDF5',
    pillBgDark: 'rgba(2, 44, 34, 0.7)',
    pillTextLight: '#047857',
    pillTextDark: '#6EE7B7',
  },
  exam: {
    id: 'exam',
    label: 'Exams',
    singular: 'Exam',
    dotBg: '#F97316',
    bar: '#F97316',
    pillBgLight: '#FFF7ED',
    pillBgDark: 'rgba(67, 20, 7, 0.7)',
    pillTextLight: '#C2410C',
    pillTextDark: '#FDBA74',
  },
  vacation: {
    id: 'vacation',
    label: 'Vacations',
    singular: 'Vacation',
    dotBg: '#A855F7',
    bar: '#A855F7',
    pillBgLight: '#FAF5FF',
    pillBgDark: 'rgba(59, 7, 100, 0.7)',
    pillTextLight: '#7E22CE',
    pillTextDark: '#D8B4FE',
  },
  activity: {
    id: 'activity',
    label: 'Activities',
    singular: 'Activity',
    dotBg: '#14B8A6',
    bar: '#14B8A6',
    pillBgLight: '#F0FDFA',
    pillBgDark: 'rgba(4, 47, 46, 0.7)',
    pillTextLight: '#0F766E',
    pillTextDark: '#5EEAD4',
  },
};

const CATEGORY_ORDER = ['task', 'class', 'exam', 'vacation', 'activity'];

const TASK_TYPES = ['Assignment', 'Revision', 'Practice Set', 'Reading', 'Project', 'Lab Work'];
const EXAM_TYPES = ['Exam', 'Quiz', 'Unit Test', 'Midterm Exam', 'Final Exam', 'Practical', 'Mock Test'];
const ACTIVITY_TYPES = [
  'Sports & Fitness',
  'Study Group',
  'Club',
  'Workshop',
  'Competition',
  'Music & Arts',
  'Wellness & Break',
];
const TERM_OPTIONS = ['Term 1 (2026)', 'Term 2 (2026)', 'Semester 1', 'Semester 2', 'Annual Session'];

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const STORAGE_KEY = 'study_sakha_planner_plans_v2';

type PlanCategory = 'task' | 'class' | 'exam' | 'vacation' | 'activity';
type Recurrence = 'none' | 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'yearly' | 'custom';
type DateRangeMode = 'none' | 'term' | 'manual';

interface StudyPlan {
  id: string;
  category: PlanCategory;
  title: string;
  subject?: string;
  taskType?: string;
  teacher?: string;
  instructor?: string;
  whereMode?: 'in_person' | 'online';
  room?: string;
  building?: string;
  seatNumber?: string;
  onlineLink?: string;
  location?: string;
  examType?: string;
  durationMinutes?: number | null;
  duration?: string;
  vacationPreset?: string;
  coverPhotoName?: string;
  dateRangeMode?: DateRangeMode;
  termName?: string;
  rangeFrom?: string;
  rangeUntil?: string;
  endDate?: string;
  activityType?: string;
  date: string;
  time?: string;
  startTime?: string;
  endTime?: string;
  recurrence?: Recurrence;
  recurrenceRule?: PlannerRecurrenceRule;
  allDay?: boolean;
  repeatDays?: number[];
  repeatUntil?: string;
  notes?: string;
  reminder?: string;
  completed?: boolean;
}

function categoryToStore(category: PlanCategory): PlannerScheduleItem['category'] {
  const categories: Record<PlanCategory, PlannerScheduleItem['category']> = {
    task: 'Tasks', class: 'Classes', exam: 'Exams', vacation: 'Vacations', activity: 'Activities',
  };
  return categories[category];
}

function categoryFromStore(category: PlannerScheduleItem['category']): PlanCategory {
  const categories: Record<PlannerScheduleItem['category'], PlanCategory> = {
    Tasks: 'task', Classes: 'class', Exams: 'exam', Vacations: 'vacation', Activities: 'activity',
  };
  return categories[category];
}

export function scheduleItemToPlan(item: PlannerScheduleItem): StudyPlan {
  return {
    id: item.id,
    category: categoryFromStore(item.category),
    title: item.title,
    subject: item.subject,
    taskType: item.taskType,
    teacher: item.teacher,
    instructor: item.instructor,
    whereMode: item.whereMode,
    room: item.room,
    building: item.building,
    seatNumber: item.seatNumber,
    onlineLink: item.onlineLink,
    location: item.location,
    examType: item.examType,
    durationMinutes: item.durationMinutes ?? (typeof item.duration === 'number' ? item.duration : undefined),
    duration: item.durationLabel ?? (typeof item.duration === 'number' ? `${item.duration} min` : undefined),
    vacationPreset: item.vacationPreset,
    coverPhotoName: item.coverPhotoName,
    dateRangeMode: item.dateRangeMode,
    termName: item.termName,
    rangeFrom: item.rangeFrom || item.fromDate,
    rangeUntil: item.rangeUntil || item.untilDate,
    endDate: item.endDate,
    activityType: item.activityType,
    date: item.date || item.fromDate || '',
    time: item.time,
    startTime: item.startTime,
    endTime: item.endTime,
    recurrence: item.recurrence,
    recurrenceRule: item.recurrenceRule,
    allDay: item.allDay,
    repeatDays: item.repeatDays,
    repeatUntil: item.repeatUntil,
    notes: item.notes,
    reminder: item.reminder,
    completed: item.completed,
  };
}

export function planToScheduleItem(plan: StudyPlan): PlannerScheduleItem {
  const occurrence = plan.recurrence && plan.recurrence !== 'none' ? 'Repeating' : 'Once';
  const nonEmpty = (val?: string) => (typeof val === 'string' && val.trim() ? val.trim() : undefined);
  const normalizedDate = nonEmpty(plan.date);
  const normalizedTime = nonEmpty(plan.time);
  const normalizedStart = nonEmpty(plan.startTime);
  const normalizedEnd = nonEmpty(plan.endTime);
  const normalizedFrom = nonEmpty(plan.rangeFrom);
  const normalizedUntil = nonEmpty(plan.repeatUntil) || nonEmpty(plan.rangeUntil);
  const normalizedEndDate = nonEmpty(plan.endDate);
  const normalizedRepeatUntil = nonEmpty(plan.repeatUntil);
  const normalizedRangeFrom = nonEmpty(plan.rangeFrom);
  const normalizedRangeUntil = nonEmpty(plan.rangeUntil);
  const rawItem: PlannerScheduleItem = {
    id: plan.id,
    category: categoryToStore(plan.category),
    title: plan.title,
    subject: nonEmpty(plan.subject),
    taskType: nonEmpty(plan.taskType),
    type: nonEmpty(plan.examType) || nonEmpty(plan.taskType) || nonEmpty(plan.activityType),
    teacher: nonEmpty(plan.teacher) || nonEmpty(plan.instructor),
    date: normalizedDate,
    time: normalizedTime,
    endDate: normalizedEndDate,
    startTime: normalizedStart,
    endTime: normalizedEnd,
    duration: typeof plan.durationMinutes === 'number' && plan.durationMinutes > 0 ? plan.durationMinutes : undefined,
    occurs: occurrence,
    days: plan.repeatDays?.length ? plan.repeatDays.map((day) => WEEKDAY_SHORT[day]).filter(Boolean) : undefined,
    dateRange: plan.dateRangeMode === 'manual' ? 'Manual' : plan.dateRangeMode === 'term' ? 'Term' : 'None',
    whereType: plan.whereMode === 'online' ? 'Online' : plan.whereMode === 'in_person' ? 'In Person' : undefined,
    room: nonEmpty(plan.room),
    building: nonEmpty(plan.building),
    seat: nonEmpty(plan.seatNumber),
    notes: nonEmpty(plan.notes),
    reminder: nonEmpty(plan.reminder),
    hasCoverPhoto: Boolean(nonEmpty(plan.coverPhotoName)),
    completed: plan.completed,
    fromDate: normalizedFrom,
    untilDate: normalizedUntil,
    instructor: nonEmpty(plan.instructor),
    whereMode: plan.whereMode === 'online' || plan.whereMode === 'in_person' ? plan.whereMode : undefined,
    seatNumber: nonEmpty(plan.seatNumber),
    onlineLink: nonEmpty(plan.onlineLink),
    location: nonEmpty(plan.location),
    examType: nonEmpty(plan.examType),
    durationMinutes: typeof plan.durationMinutes === 'number' && plan.durationMinutes >= 0 ? plan.durationMinutes : undefined,
    durationLabel: nonEmpty(plan.duration),
    vacationPreset: nonEmpty(plan.vacationPreset),
    coverPhotoName: nonEmpty(plan.coverPhotoName),
    dateRangeMode: plan.dateRangeMode,
    termName: nonEmpty(plan.termName),
    rangeFrom: normalizedRangeFrom,
    rangeUntil: normalizedRangeUntil,
    activityType: nonEmpty(plan.activityType),
    recurrence: plan.recurrence,
    recurrenceRule: plan.recurrenceRule,
    allDay: plan.allDay,
    repeatDays: plan.repeatDays,
    repeatUntil: normalizedRepeatUntil,
  };
  return migratePlannerScheduleItem(rawItem) ?? rawItem;
}

/* ========================================================================= */
/* DATE, TIME, RECURRENCE & SEED DATA UTILITIES (EXACT 1:1 PORT)             */
/* ========================================================================= */

function toISODate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseISODate(iso) {
  if (!iso || typeof iso !== 'string') return new Date();
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return new Date();
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function addDaysISO(iso, deltaDays) {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + deltaDays);
  return toISODate(d);
}

function formatFullDate(iso) {
  const d = parseISODate(iso);
  return `${WEEKDAY_NAMES[d.getDay()]}, ${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function formatCompactDate(iso) {
  const d = parseISODate(iso);
  return `${WEEKDAY_SHORT[d.getDay()]}, ${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}`;
}

function formatPillDate(iso) {
  const d = parseISODate(iso);
  return `${WEEKDAY_SHORT[d.getDay()]} ${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}`;
}

function getDaySpanLabel(fromISO, untilISO) {
  if (!fromISO || !untilISO) return '1 day';
  const a = parseISODate(fromISO);
  const b = parseISODate(untilISO);
  const diff = Math.round((b - a) / 86400000) + 1;
  const days = Math.max(1, diff);
  return days === 1 ? '1 day' : `${days} days`;
}

function formatTime12h(timeStr) {
  if (!timeStr) return '';
  const normalized = normalizePlannerTime(timeStr);
  const canonical = normalized.ok && normalized.value ? normalized.value : timeStr;
  const parts = canonical.split(':');
  if (parts.length < 2) return timeStr;
  let h = parseInt(parts[0], 10);
  const m = parts[1];
  if (isNaN(h)) return timeStr;
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12;
  if (h === 0) h = 12;
  return `${h}:${m} ${ampm}`;
}

function formatFocusedTime(seconds: number) {
  const minutes = Math.floor(Math.max(0, seconds) / 60);
  return minutes >= 60
    ? `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ''}`
    : `${minutes}m`;
}

function computeMinutesBetween(startTime?: string, endTime?: string): number | null {
  if (!startTime || !endTime) return null;
  const s = normalizePlannerTime(startTime);
  const e = normalizePlannerTime(endTime);
  if (!s.ok || !s.value || !e.ok || !e.value) return null;
  const [sh, sm] = s.value.split(':').map(Number);
  const [eh, em] = e.value.split(':').map(Number);
  const diff = (eh * 60 + em - (sh * 60 + sm) + 1440) % 1440;
  return diff > 0 ? diff : null;
}

type PlannerFormDraft = {
  title: string;
  subject: string;
  taskType: string;
  teacher: string;
  room: string;
  building: string;
  seatNumber: string;
  onlineLink: string;
  examType: string;
  activityType: string;
  date: string;
  endDate: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  termName: string;
  rangeFrom: string;
  rangeUntil: string;
  notes: string;
  reminder: ReminderOption;
};

type CategoryFormState = {
  recurrenceMode: string;
  recurrence: string;
  recurrenceRule: PlannerRecurrenceRule | null;
  repeatDays: number[];
  dateRangeMode: string;
  whereMode: string;
  examDuration: number;
  plannedDuration: number | null;
  durationText: string;
  durationTouched: boolean;
  vacationPreset: string;
  coverPhotoName: string;
  showActivityTimeEditor: boolean;
  draft: PlannerFormDraft;
};

function createInitialCategoryFormState(
  category: string,
  isoDate: string,
  defaultReminder: ReminderOption = 'Not set'
): CategoryFormState {
  const defaultStart = '09:00';
  const defaultEnd = '10:00';
  const initialDuration = category === 'vacation'
    ? null
    : computeMinutesBetween(defaultStart, defaultEnd) ?? 60;

  return {
    recurrenceMode: 'once',
    recurrence: 'none',
    recurrenceRule: null,
    repeatDays: [parseISODate(isoDate).getDay()],
    dateRangeMode: 'none',
    whereMode: 'in_person',
    examDuration: 60,
    plannedDuration: initialDuration,
    durationText: initialDuration !== null ? String(initialDuration) : '',
    durationTouched: false,
    vacationPreset: '1d',
    coverPhotoName: '',
    showActivityTimeEditor: false,
    draft: {
      title: '',
      subject: '',
      taskType: '',
      teacher: '',
      room: '',
      building: '',
      seatNumber: '',
      onlineLink: '',
      examType: 'Exam',
      activityType: 'Sports & Fitness',
      date: isoDate,
      endDate: isoDate,
      startTime: defaultStart,
      endTime: defaultEnd,
      allDay: false,
      termName: TERM_OPTIONS[0],
      rangeFrom: isoDate,
      rangeUntil: isoDate,
      notes: '',
      reminder: defaultReminder,
    },
  };
}

function createAllCategoryFormStates(
  isoDate: string,
  defaultReminder: ReminderOption = 'Not set'
): Record<string, CategoryFormState> {
  return {
    task: createInitialCategoryFormState('task', isoDate, defaultReminder),
    class: createInitialCategoryFormState('class', isoDate, defaultReminder),
    exam: createInitialCategoryFormState('exam', isoDate, defaultReminder),
    vacation: createInitialCategoryFormState('vacation', isoDate, defaultReminder),
    activity: createInitialCategoryFormState('activity', isoDate, defaultReminder),
  };
}

function resolveSubjectsFromStore(
  plannerSubjects?: PlannerSubject[],
  preferredSubjects?: string[]
): PlannerSubject[] {
  const preferredNames = getPreferredSubjectOptions(preferredSubjects ?? []);
  if (Array.isArray(plannerSubjects)) {
    const merged: PlannerSubject[] = [...plannerSubjects];
    const seen = new Set(merged.map((s) => s.name.trim().toLowerCase()));
    preferredNames.forEach((name, idx) => {
      const key = name.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push({
          id: `sub_pref_${idx}_${key.replace(/[^a-z0-9]+/g, '_')}`,
          name,
          color: SUBJECT_COLORS[merged.length % SUBJECT_COLORS.length].hex,
        });
      }
    });
    return merged;
  }
  return preferredNames.map((name, idx) => ({
    id: `sub_init_${idx}_${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
    name,
    color: SUBJECT_COLORS[idx % SUBJECT_COLORS.length].hex,
  }));
}

function getTimeRangeDisplay(plan) {
  if (plan.allDay) return 'All day';
  if (plan.startTime && plan.endTime) {
    return `${formatTime12h(plan.startTime)} – ${formatTime12h(plan.endTime)}`;
  }
  if (plan.startTime) {
    if (plan.category === 'exam' && plan.duration) {
      return `${formatTime12h(plan.startTime)} (${plan.duration})`;
    }
    return formatTime12h(plan.startTime);
  }
  if (plan.time) {
    return formatTime12h(plan.time);
  }
  return 'All day';
}

function getRecurrenceSummary(plan) {
  if (!plan.recurrence || plan.recurrence === 'none') {
    if (plan.category === 'vacation' && plan.endDate && plan.endDate !== plan.date) {
      return `${getDaySpanLabel(plan.date, plan.endDate)} (${formatCompactDate(plan.date)} – ${formatCompactDate(plan.endDate)})`;
    }
    return 'One-time';
  }
  if (plan.recurrence === 'daily') return 'Repeats Daily';
  if (plan.recurrence === 'weekly' || plan.recurrence === 'biweekly') {
    const days =
      plan.repeatDays && plan.repeatDays.length
        ? plan.repeatDays
            .slice()
            .sort((a, b) => a - b)
            .map((i) => WEEKDAY_SHORT[i])
            .join(', ')
        : WEEKDAY_SHORT[parseISODate(plan.date).getDay()];
    return plan.recurrence === 'biweekly' ? `Every 2 weeks (${days})` : `Weekly (${days})`;
  }
  if (plan.recurrence === 'monthly') {
    return `Monthly (Day ${parseISODate(plan.date).getDate()})`;
  }
  if (plan.recurrence === 'yearly') {
    const d = parseISODate(plan.date);
    return `Yearly (${SHORT_MONTHS[d.getMonth()]} ${d.getDate()})`;
  }
  if (plan.recurrence === 'custom' && plan.recurrenceRule) {
    const { interval, customUnit } = plan.recurrenceRule;
    const unit = customUnit || 'week';
    return `Every ${interval} ${unit}${interval === 1 ? '' : 's'}`;
  }
  return 'One-time';
}

function occursOnDate(plan, targetISO) {
  if (!plan || !plan.date || !targetISO) return false;
  return scheduleItemOccursOnDate(planToScheduleItem(plan), targetISO);
}

/* ========================================================================= */
/* SAFE ASYNC STORAGE HELPERS                                                */
/* ========================================================================= */

async function safeGetStorage(key: string) {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

/* ========================================================================= */
/* SVG ICONS (EXACT 1:1 PATHS FROM HTML VERSION)                             */
/* ========================================================================= */

const MascotSvg = () => (
  <Svg width={32} height={32} viewBox="0 0 40 40">
    <Circle cx="9" cy="18" r="5" fill="#92400E" />
    <Circle cx="31" cy="18" r="5" fill="#92400E" />
    <Circle cx="9" cy="18" r="3" fill="#FDE68A" />
    <Circle cx="31" cy="18" r="3" fill="#FDE68A" />
    <Ellipse cx="20" cy="18" rx="11" ry="10" fill="#78350F" />
    <Ellipse cx="20" cy="20" rx="8.5" ry="7" fill="#FDE68A" />
    <Circle cx="16.5" cy="17.5" r="1.6" fill="#1E293B" />
    <Circle cx="23.5" cy="17.5" r="1.6" fill="#1E293B" />
    <Circle cx="17" cy="17" r="0.5" fill="#FFFFFF" />
    <Circle cx="24" cy="17" r="0.5" fill="#FFFFFF" />
    <Path d="M17.5 22.5 Q20 25 22.5 22.5" stroke="#78350F" strokeWidth="1.5" fill="none" strokeLinecap="round" />
    <Path d="M9 36 C10 28 30 28 31 36 Z" fill="#1D4ED8" />
    <Path d="M16 29 L20 34 L24 29" fill="#93C5FD" />
  </Svg>
);

const MenuIcon = ({ color }) => (
  <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
    <Path d="M4 6h16M4 12h16M4 18h16" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const MoonIcon = ({ color }) => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const SunIcon = ({ color }) => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="4" stroke={color} strokeWidth={1.9} />
    <Path
      d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"
      stroke={color}
      strokeWidth={1.9}
      strokeLinecap="round"
    />
  </Svg>
);

const BellIcon = ({ color }) => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Path
      d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
      stroke={color}
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const HelpIcon = ({ color }) => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth={1.9} />
    <Path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3m.08 4h.01" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const CalendarIcon = ({ color, size = 16, strokeWidth = 2 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x="3" y="4" width="18" height="18" rx="3" stroke={color} strokeWidth={strokeWidth} />
    <Path d="M16 2v4M8 2v4M3 10h18" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </Svg>
);

const ListIcon = ({ color, size = 16 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" stroke={color} strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

const ChevronDownIcon = ({ color, size = 16 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M19 9l-7 7-7-7" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const ChevronLeftIcon = ({ color, size = 20 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M15 19l-7-7 7-7" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const ChevronRightIcon = ({ color, size = 20 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M9 5l7 7-7 7" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const PlusIcon = ({ color, size = 16, strokeWidth = 2.4 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M12 5v14M5 12h14" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
  </Svg>
);

const CloseIcon = ({ color, size = 20 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M6 18L18 6M6 6l12 12" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const EyeIcon = ({ color, size = 16 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    <Path
      d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const EditIcon = ({ color, size = 16 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const TrashIcon = ({ color, size = 16 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const CrownIcon = ({ color = '#3B82F6', size = 14 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
    <Path d="M5 16L3 6l5.5 4L12 4l3.5 6L21 6l-2 10H5zm0 2h14v2H5v-2z" />
  </Svg>
);

const ClockIcon = ({ color, size = 16 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth={2} />
    <Path d="M12 7v5l3 2" stroke={color} strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

const PhotoIcon = ({ color, size = 20 }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x="3" y="5" width="18" height="14" rx="2" stroke={color} strokeWidth={1.8} />
    <Circle cx="8.5" cy="10" r="1.5" stroke={color} strokeWidth={1.8} />
    <Path d="M21 15l-5-5L5 19" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const HomeNavIcon = ({ color }) => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Path d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const LibraryNavIcon = ({ color }) => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Path d="M4 19.5A2.5 2.5 0 016.5 17H20M4 4h16v16H4V4zm4 0v13m4-13v13" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const GroupsNavIcon = ({ color }) => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Path
      d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const SparkleNavIcon = ({ color }) => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const ProfileNavIcon = ({ color }) => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Path d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

/* ========================================================================= */
/* NATIVE PICKER MODALS (TRANSLATING HTML <select>, date, time, file)        */
/* ========================================================================= */

function SelectPickerModal({ visible, title, options, selectedValue, onSelect, onClose, theme }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[styles.centerModalBackdrop, { backgroundColor: theme.modalBackdrop }]} onPress={onClose}>
        <Pressable
          style={[
            styles.pickerModalCard,
            { backgroundColor: theme.bgSurface, borderColor: theme.borderDefault },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={[styles.pickerHeader, { borderBottomColor: theme.borderSubtle }]}>
            <Text style={[styles.pickerTitle, { color: theme.textPrimary }]}>{title}</Text>
            <TouchableOpacity onPress={onClose} style={[styles.iconBtnSmall, { backgroundColor: theme.bgSubtle }]}>
              <CloseIcon color={theme.textMuted} size={18} />
            </TouchableOpacity>
          </View>
          <ScrollView style={{ maxHeight: 320 }}>
            {options.map((opt) => {
              const value = typeof opt === 'string' ? opt : opt.value;
              const label = typeof opt === 'string' ? opt : opt.label;
              const dotColor = typeof opt === 'string' ? undefined : opt.color;
              const active = selectedValue === value;
              return (
                <TouchableOpacity
                  key={label}
                  activeOpacity={0.75}
                  onPress={() => {
                    onSelect(value);
                    onClose();
                  }}
                  style={[
                    styles.selectOptionRow,
                    {
                      backgroundColor: active ? theme.blueSoftBg : 'transparent',
                      borderBottomColor: theme.borderSubtle,
                    },
                  ]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    {dotColor ? (
                      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dotColor }} />
                    ) : null}
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: active ? '700' : '500',
                        color: active ? theme.blue600 : theme.textPrimary,
                      }}
                    >
                      {label}
                    </Text>
                  </View>
                  {active && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.blue600 }} />}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function CoverPhotoModal({ visible, currentName, onSelect, onClose, theme }) {
  const [customName, setCustomName] = useState(currentName || '');
  const presets = ['autumn_break_cover.jpg', 'mountain_retreat.jpg', 'beach_holiday.png', 'study_break_banner.jpg'];

  useEffect(() => {
    if (visible) setCustomName(currentName || '');
  }, [visible, currentName]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[styles.centerModalBackdrop, { backgroundColor: theme.modalBackdrop }]} onPress={onClose}>
        <Pressable
          style={[
            styles.pickerModalCard,
            { backgroundColor: theme.bgSurface, borderColor: theme.borderDefault, padding: 16 },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={[styles.pickerHeader, { borderBottomColor: theme.borderSubtle, paddingHorizontal: 0, paddingTop: 0 }]}>
            <Text style={[styles.pickerTitle, { color: theme.textPrimary }]}>Select Cover Photo</Text>
            <TouchableOpacity onPress={onClose} style={[styles.iconBtnSmall, { backgroundColor: theme.bgSubtle }]}>
              <CloseIcon color={theme.textMuted} size={18} />
            </TouchableOpacity>
          </View>

          <Text style={[styles.formLabel, { color: theme.textMuted, marginTop: 12 }]}>PHOTO FILENAME</Text>
          <TextInput
            value={customName}
            onChangeText={setCustomName}
            placeholder="e.g. vacation_cover.jpg"
            placeholderTextColor={theme.textFaint}
            style={[styles.inputField, { backgroundColor: theme.bgInput, color: theme.textPrimary, marginBottom: 12 }]}
          />

          <Text style={[styles.formLabel, { color: theme.textMuted }]}>QUICK SELECT</Text>
          <View style={{ gap: 6, marginBottom: 14 }}>
            {presets.map((p) => (
              <TouchableOpacity
                key={p}
                onPress={() => {
                  onSelect(p);
                  onClose();
                }}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  borderRadius: 12,
                  backgroundColor: theme.bgSubtle,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <PhotoIcon color={theme.textMuted} size={16} />
                <Text style={{ fontSize: 13, fontWeight: '500', color: theme.textPrimary }}>{p}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity
              onPress={onClose}
              style={{ flex: 1, paddingVertical: 11, borderRadius: 14, alignItems: 'center', backgroundColor: theme.bgSubtle }}
            >
              <Text style={{ fontSize: 13, fontWeight: '600', color: theme.textBody }}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                if (customName.trim()) onSelect(customName.trim());
                onClose();
              }}
              style={{ flex: 1, paddingVertical: 11, borderRadius: 14, alignItems: 'center', backgroundColor: theme.blue600 }}
            >
              <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>Use Photo</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/* ========================================================================= */
/* MAIN REACT NATIVE APPLICATION COMPONENT                                   */
/* ========================================================================= */

const WEB_FORM_SCROLL_STYLE: any = Platform.OS === 'web'
  ? {
      overflowY: 'auto',
      WebkitOverflowScrolling: 'touch',
      overscrollBehavior: 'contain',
      scrollBehavior: 'smooth',
    }
  : undefined;

const WEB_SHEET_PANEL_TRANSITION: any = Platform.OS === 'web'
  ? {
      transition: 'height 280ms cubic-bezier(0.22, 1, 0.36, 1), max-height 280ms cubic-bezier(0.22, 1, 0.36, 1), transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
    }
  : undefined;

const WEB_KEYBOARD_WRAPPER_TRANSITION: any = Platform.OS === 'web'
  ? {
      transition: 'padding-bottom 280ms cubic-bezier(0.22, 1, 0.36, 1)',
    }
  : undefined;

export default function StudyPlannerScreen({ route }: { route?: AppRoute<'StudyPlanner'> } = {}) {
  const {
    state,
    dispatch,
    plannerRecoveryCount = 0,
    plannerRecoveredCount = 0,
    plannerRecoveryEntries = [],
    retryPlannerRecovery,
    dismissPlannerRecoveredNotice,
    resolvePlannerRecoveryEntry,
    discardPlannerRecoveryEntry,
  } = useStore();
  const { scheme: appScheme } = useAppTheme();
  const { tokens } = useSSDSTheme();
  const activeFocus = useOptionalFocusSession();
  const isDark = appScheme === 'dark';
  const theme = useMemo(
    () => getPlannerTheme(tokens.colors, isDark),
    [isDark, tokens.colors],
  );

  // Planner Settings state (subjects, timeframes, defaultReminder) synced with Store
  const storeSubjects = useMemo<PlannerSubject[]>(
    () => resolveSubjectsFromStore(state.plannerSettings?.subjects, state.settings?.preferredSubjects),
    [state.plannerSettings?.subjects, state.settings?.preferredSubjects]
  );
  const [subjectOverride, setSubjectOverride] = useState<{
    base: PlannerSubject[];
    value: PlannerSubject[];
  } | null>(null);
  const plannerSubjects = subjectOverride && subjectOverride.base === storeSubjects
    ? subjectOverride.value
    : storeSubjects;
  const setPlannerSubjects = useCallback(
    (next: PlannerSubject[]) => setSubjectOverride({ base: storeSubjects, value: next }),
    [storeSubjects]
  );

  const storeTimeframes = useMemo<PlannerTimeframe[]>(
    () => (Array.isArray(state.plannerSettings?.timeframes)
      ? state.plannerSettings.timeframes
      : DEFAULT_TIMEFRAMES),
    [state.plannerSettings?.timeframes]
  );
  const [timeframeOverride, setTimeframeOverride] = useState<{
    base: PlannerTimeframe[];
    value: PlannerTimeframe[];
  } | null>(null);
  const plannerTimeframes = timeframeOverride && timeframeOverride.base === storeTimeframes
    ? timeframeOverride.value
    : storeTimeframes;
  const setPlannerTimeframes = useCallback(
    (next: PlannerTimeframe[]) => setTimeframeOverride({ base: storeTimeframes, value: next }),
    [storeTimeframes]
  );

  const storeDefaultReminder: ReminderOption = isReminderOption(state.plannerSettings?.defaultReminder)
    ? state.plannerSettings.defaultReminder
    : 'Not set';
  const [reminderOverride, setReminderOverride] = useState<{
    base: ReminderOption;
    value: ReminderOption;
  } | null>(null);
  const defaultReminder = reminderOverride && reminderOverride.base === storeDefaultReminder
    ? reminderOverride.value
    : storeDefaultReminder;
  const setDefaultReminder = useCallback(
    (next: ReminderOption) => setReminderOverride({ base: storeDefaultReminder, value: next }),
    [storeDefaultReminder]
  );

  const [plannerSettingsOpen, setPlannerSettingsOpen] = useState(false);
  const [plannerSettingsSubScreen, setPlannerSettingsSubScreen] = useState<PlannerSettingsSubScreen>('menu');
  const [plannerSettingsFromPopup, setPlannerSettingsFromPopup] = useState(false);
  const [reminderPopupVisible, setReminderPopupVisible] = useState(false);

  const openPlannerSettings = useCallback(
    ({
      initialSubScreen = 'menu',
      fromPopup = false,
    }: {
      initialSubScreen?: PlannerSettingsSubScreen;
      fromPopup?: boolean;
    } = {}) => {
      Keyboard.dismiss();
      setPlannerSettingsSubScreen(initialSubScreen);
      setPlannerSettingsFromPopup(fromPopup);
      setPlannerSettingsOpen(true);
    },
    []
  );

  const closePlannerSettings = useCallback(() => {
    setPlannerSettingsOpen(false);
    setPlannerSettingsSubScreen('menu');
    setPlannerSettingsFromPopup(false);
  }, []);

  useEffect(() => {
    if (!plannerSettingsOpen) return;

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (plannerSettingsSubScreen !== 'menu') {
        if (plannerSettingsFromPopup) {
          closePlannerSettings();
        } else {
          setPlannerSettingsSubScreen('menu');
        }
        return true;
      }

      if (plannerSettingsFromPopup) {
        closePlannerSettings();
        return true;
      }

      return false;
    });

    return () => subscription.remove();
  }, [closePlannerSettings, plannerSettingsFromPopup, plannerSettingsOpen, plannerSettingsSubScreen]);

  const subjectPickerOptions = useMemo(() => {
    const colorByName = new Map(
      plannerSubjects.map((s) => [s.name.trim().toLowerCase(), s.color])
    );
    const names = normalizeSubjectList([
      ...plannerSubjects.map((s) => s.name),
      ...getPreferredSubjectOptions(state.settings?.preferredSubjects ?? []),
    ]);
    return [
      { value: '', label: 'Select subject' },
      ...names.map((name) => ({
        value: name,
        label: name,
        color: colorByName.get(name.trim().toLowerCase()),
      })),
    ];
  }, [plannerSubjects, state.settings?.preferredSubjects]);

  const navigation = useNavigation<AppNavigation>();
  const {
    width,
    height,
    isTabletOrLarger: isSm,
    isExpandedOrLarger: isMd,
    isLarge,
    isShortViewport,
    gutter,
  } = useResponsiveLayout();
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0, bottom: 0 };
  const handleHeaderBack = useCallback(() => {
    if (navigation.canGoBack?.()) {
      navigation.goBack();
      return;
    }
    navigation.navigate('DashboardRoot');
  }, [navigation]);
  const [pdfStudioOpen, setPdfStudioOpen] = useState(false);
  const [pdfStudioInitialOptions, setPdfStudioInitialOptions] = useState<PdfStudioOpenOptions | null>(null);

  const openExportStudio = useCallback((options?: PdfStudioOpenOptions) => {
    setPdfStudioInitialOptions(options ?? null);
    setPdfStudioOpen(true);
  }, []);

  const studyPlannerHeader = useMemo(
    () => (
      <SSDSScreenHeader
        title="Study Planner"
        subtitle="Plan tasks, classes, exams and activities"
        onBackPress={handleHeaderBack}
        safeTop
        rightActions={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <PlannerPdfButton
              isDarkTheme={isDark}
              onPress={() => openExportStudio({ scope: 'dateRange', template: 'schedule' })}
            />
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => openPlannerSettings({ initialSubScreen: 'menu', fromPopup: false })}
              accessibilityRole="button"
              accessibilityLabel="Planner Settings"
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                backgroundColor: isDark ? theme.bgSubtle : '#F1F5F9',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <SettingsIcon size={20} color={isDark ? theme.textPrimary : '#1E293B'} strokeWidth={2} />
            </TouchableOpacity>
          </View>
        }
        style={{
          paddingTop: insets.top + 7,
          paddingBottom: 8,
        }}
      />
    ),
    [handleHeaderBack, insets.top, isDark, openExportStudio, openPlannerSettings, theme.bgSubtle, theme.textPrimary],
  );
  const [TODAY_ISO, setTodayIso] = useState(() => toISODate(new Date()));
  const todayObj = useMemo(() => parseISODate(TODAY_ISO), [TODAY_ISO]);
  useEffect(() => {
    const refreshToday = () => {
      const next = toISODate(new Date());
      setTodayIso((prev) => (prev === next ? prev : next));
    };
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') refreshToday();
    });
    const timer = setInterval(refreshToday, 60000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, []);

  const [viewMode, setViewMode] = useState('calendar'); // 'calendar' | 'list'
  const [currentYear, setCurrentYear] = useState(todayObj.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(todayObj.getMonth());
  const [pickerYear, setPickerYear] = useState(todayObj.getFullYear());
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState(TODAY_ISO);
  const [listFilter, setListFilter] = useState('all');
  const [scheduleStatusFilter, setScheduleStatusFilter] = useState('upcoming');

  const plans = useMemo<StudyPlan[]>(
    () => state.plannerScheduleItems.map(scheduleItemToPlan),
    [state.plannerScheduleItems]
  );
  const plannerMigrationChecked = useRef(false);
  const plannerFormScrollRef = useRef<ScrollView>(null);
  const plannerFormScrollContainerRef = useRef<View>(null);
  const plannerScrollOffsetRef = useRef(0);
  const plannerKeyboardTopRef = useRef<number | null>(null);
  const plannerFocusedInputRef = useRef<number | null>(null);
  const webFocusedInputRef = useRef<any>(null);
  const plannerScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const webViewportBaselineHeightRef = useRef<number | null>(null);
  const webViewportWidthRef = useRef<number | null>(null);
  const [plannerKeyboardVisible, setPlannerKeyboardVisible] = useState(false);
  const [webKeyboardInset, setWebKeyboardInset] = useState(0);
  const [webViewportHeight, setWebViewportHeight] = useState<number | null>(null);

  const scrollFocusedPlannerInputIntoView = useCallback(() => {
    if (Platform.OS === 'web') {
      const targetEl = webFocusedInputRef.current;
      if (targetEl && typeof targetEl.scrollIntoView === 'function') {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    const inputHandle = plannerFocusedInputRef.current;
    if (inputHandle == null) return;

    const containerNode = plannerFormScrollContainerRef.current as any;
    if (
      containerNode &&
      typeof containerNode.measureInWindow === 'function' &&
      typeof UIManager?.measureInWindow === 'function'
    ) {
      containerNode.measureInWindow((_sx: number, scrollY: number, _sw: number, scrollHeight: number) => {
        if (!scrollHeight) return;
        UIManager.measureInWindow(inputHandle, (_ix: number, inputY: number, _iw: number, inputHeight: number) => {
          if (!inputHeight) return;
          const inputCenter = inputY + inputHeight / 2;
          const visibleCenter = scrollY + scrollHeight / 2;
          const delta = inputCenter - visibleCenter;
          if (Math.abs(delta) > 10) {
            plannerFormScrollRef.current?.scrollTo({
              y: Math.max(0, plannerScrollOffsetRef.current + delta),
              animated: true,
            });
          }
        });
      });
      return;
    }

    const keyboardTop = plannerKeyboardTopRef.current;
    if (keyboardTop == null || typeof UIManager?.measureInWindow !== 'function') return;
    UIManager.measureInWindow(inputHandle, (_x, y, _width, inputHeight) => {
      const bottom = y + inputHeight;
      const clearance = 96;
      if (bottom > keyboardTop - clearance) {
        plannerFormScrollRef.current?.scrollTo({
          y: Math.max(0, plannerScrollOffsetRef.current + bottom - keyboardTop + clearance),
          animated: true,
        });
      }
    });
  }, []);

  const handlePlannerInputFocus = useCallback((event: any) => {
    if (Platform.OS === 'web') {
      webFocusedInputRef.current = event?.target ?? null;
    }
    const nativeTarget = event?.nativeEvent?.target;
    plannerFocusedInputRef.current = typeof nativeTarget === 'number' ? nativeTarget : null;
    if (plannerScrollTimerRef.current) clearTimeout(plannerScrollTimerRef.current);
    requestAnimationFrame(scrollFocusedPlannerInputIntoView);
    plannerScrollTimerRef.current = setTimeout(() => {
      scrollFocusedPlannerInputIntoView();
    }, Platform.OS === 'web' ? 180 : 140);
  }, [scrollFocusedPlannerInputIntoView]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const handleShow = (event: any) => {
      setPlannerKeyboardVisible(true);
      plannerKeyboardTopRef.current = event?.endCoordinates?.screenY ?? null;
      if (plannerScrollTimerRef.current) clearTimeout(plannerScrollTimerRef.current);
      requestAnimationFrame(scrollFocusedPlannerInputIntoView);
      plannerScrollTimerRef.current = setTimeout(scrollFocusedPlannerInputIntoView, 120);
    };
    const handleHide = () => {
      setPlannerKeyboardVisible(false);
      plannerKeyboardTopRef.current = null;
    };
    const subscriptions = [
      Keyboard.addListener('keyboardWillShow', handleShow),
      Keyboard.addListener('keyboardDidShow', handleShow),
      Keyboard.addListener('keyboardWillHide', handleHide),
      Keyboard.addListener('keyboardDidHide', handleHide),
    ];
    return () => {
      subscriptions.forEach((sub) => sub.remove());
      if (plannerScrollTimerRef.current) clearTimeout(plannerScrollTimerRef.current);
    };
  }, [scrollFocusedPlannerInputIntoView]);

  // Bottom sheet state
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetMounted, setSheetMounted] = useState(false);
  const { containerRef: sheetContainerRef, keyboardOverlap: androidSheetKeyboardOverlap } = useAndroidKeyboardOverlap(sheetMounted);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }
    if (!sheetMounted) {
      webViewportBaselineHeightRef.current = null;
      webViewportWidthRef.current = null;
      return;
    }

    const docEl = document.documentElement;
    const body = document.body;
    const prevDocOverflow = docEl.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyOverscroll = body.style.overscrollBehavior;
    docEl.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';

    const viewportMeta = document.querySelector('meta[name="viewport"]');
    const prevViewportContent = viewportMeta?.getAttribute('content') ?? null;
    if (viewportMeta && prevViewportContent && !prevViewportContent.includes('interactive-widget')) {
      viewportMeta.setAttribute('content', `${prevViewportContent}, interactive-widget=resizes-content`);
    }

    const vv = window.visualViewport;
    webViewportBaselineHeightRef.current = vv ? vv.height : window.innerHeight;
    webViewportWidthRef.current = window.innerWidth;

    const updateViewportMetrics = () => {
      const currentVv = window.visualViewport;
      const layoutW = window.innerWidth;
      const layoutH = window.innerHeight;
      const visibleH = currentVv ? currentVv.height : layoutH;
      const offsetTop = currentVv ? currentVv.offsetTop : 0;
      const scale = currentVv?.scale ?? 1;
      if (Math.abs(scale - 1) > 0.05) return;

      if (webViewportWidthRef.current !== layoutW) {
        webViewportWidthRef.current = layoutW;
        webViewportBaselineHeightRef.current = visibleH;
      } else if (webViewportBaselineHeightRef.current == null || visibleH > webViewportBaselineHeightRef.current) {
        webViewportBaselineHeightRef.current = visibleH;
      }

      const inset = currentVv ? Math.max(0, Math.round(layoutH - visibleH - offsetTop)) : 0;
      const heightDrop = webViewportBaselineHeightRef.current
        ? Math.max(0, Math.round(webViewportBaselineHeightRef.current - visibleH))
        : 0;
      const keyboardOpen = inset > 80 || heightDrop > 100;

      setWebKeyboardInset(inset);
      setWebViewportHeight(Math.round(visibleH));
      setPlannerKeyboardVisible(keyboardOpen);

      if (keyboardOpen && webFocusedInputRef.current) {
        if (plannerScrollTimerRef.current) clearTimeout(plannerScrollTimerRef.current);
        plannerScrollTimerRef.current = setTimeout(() => {
          scrollFocusedPlannerInputIntoView();
        }, 90);
      }
    };

    const handleWebFocusIn = (event: any) => {
      const target = event?.target;
      if (target && typeof target.scrollIntoView === 'function') {
        const tag = typeof target.tagName === 'string' ? target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA') {
          webFocusedInputRef.current = target;
          if (plannerScrollTimerRef.current) clearTimeout(plannerScrollTimerRef.current);
          plannerScrollTimerRef.current = setTimeout(() => {
            scrollFocusedPlannerInputIntoView();
          }, 160);
        }
      }
    };

    updateViewportMetrics();
    vv?.addEventListener?.('resize', updateViewportMetrics);
    vv?.addEventListener?.('scroll', updateViewportMetrics);
    window.addEventListener?.('resize', updateViewportMetrics);
    document.addEventListener?.('focusin', handleWebFocusIn);

    return () => {
      vv?.removeEventListener?.('resize', updateViewportMetrics);
      vv?.removeEventListener?.('scroll', updateViewportMetrics);
      if (typeof window !== 'undefined') {
        window.removeEventListener?.('resize', updateViewportMetrics);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener?.('focusin', handleWebFocusIn);
      }
      docEl.style.overflow = prevDocOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevBodyOverscroll;
      if (viewportMeta && prevViewportContent !== null) {
        viewportMeta.setAttribute('content', prevViewportContent);
      }
      setWebKeyboardInset(0);
      setWebViewportHeight(null);
      setPlannerKeyboardVisible(false);
    };
  }, [scrollFocusedPlannerInputIntoView, sheetMounted]);
  const [sheetMode, setSheetMode] = useState('plans'); // 'plans' | 'form' | 'detail'
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [formOpenSeq, setFormOpenSeq] = useState(0);
  const [viewingPlanId, setViewingPlanId] = useState(null);
  const [viewingPlanDate, setViewingPlanDate] = useState(TODAY_ISO);
  const [focusSetupVisible, setFocusSetupVisible] = useState(false);
  const [focusSetup, setFocusSetup] = useState<FocusSessionSetup>({
    mode: 'timer',
    durationMinutes: state.settings?.focusDurationMinutes ?? 25,
    selection: null,
    tag: '',
    task: null,
  });

  // Form interactive state (independent per category)
  const [formCategory, setFormCategory] = useState('task');
  const formCategoryRef = useRef(formCategory);
  useEffect(() => {
    formCategoryRef.current = formCategory;
  }, [formCategory]);
  const [formStatesByCategory, setFormStatesByCategory] = useState<Record<string, CategoryFormState>>(
    () => createAllCategoryFormStates(TODAY_ISO)
  );
  const [formError, setFormError] = useState('');

  const activeFormState = formStatesByCategory[formCategory] ?? createInitialCategoryFormState(formCategory, TODAY_ISO);
  const formRecurrenceMode = activeFormState.recurrenceMode;
  const formRecurrence = activeFormState.recurrence;
  const formRecurrenceRule = activeFormState.recurrenceRule;
  const formRepeatDays = activeFormState.repeatDays;
  const formDateRangeMode = activeFormState.dateRangeMode;
  const formWhereMode = activeFormState.whereMode;
  const formExamDuration = activeFormState.examDuration;
  const formPlannedDuration = activeFormState.plannedDuration;
  const formDurationText = activeFormState.durationText;
  const formDurationTouched = activeFormState.durationTouched;
  const formVacationPreset = activeFormState.vacationPreset;
  const formCoverPhotoName = activeFormState.coverPhotoName;
  const formDraft = activeFormState.draft;

  const scheduleInitialValues = useMemo(() => {
    const initialRepeat = formRecurrence === 'daily'
      ? 'Every day'
      : formRecurrence === 'weekly'
        ? 'Every week'
        : formRecurrence === 'biweekly'
          ? 'Every 2 weeks'
          : formRecurrence === 'monthly'
            ? 'Every month'
            : formRecurrence === 'yearly'
              ? 'Every year'
              : formRecurrence === 'custom'
                ? 'Custom'
                : 'Not set';
    const rule = formRecurrenceRule;
    const parseDate = (value: string) => {
      const parts = value?.split('-').map(Number);
      return parts?.length === 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : parseISODate(formDraft.date);
    };
    return {
      startDate: parseDate(formDraft.date),
      startTime: formDraft.startTime,
      endDate: parseDate(formDraft.endDate || formDraft.date),
      endTime: formDraft.endTime,
      allDay: formDraft.allDay,
      repeat: initialRepeat as ScheduleData['repeat'],
      repeatEndType: rule?.endType ?? 'never',
      repeatEndDate: rule?.endDate ? parseDate(rule.endDate) : new Date(2034, 0, 1),
      customRepeat: rule?.frequency === 'custom'
        ? {
            every: rule.interval,
            unit: rule.customUnit ?? 'week',
            weekdays: rule.weekdays.length ? rule.weekdays : formRepeatDays,
          }
        : rule?.frequency === 'weekly' || rule?.frequency === 'biweekly'
          ? {
              every: rule.frequency === 'biweekly' ? 2 : rule.interval,
              unit: 'week' as const,
              weekdays: rule.weekdays.length ? rule.weekdays : formRepeatDays,
            }
          : undefined,
    };
  }, [formDraft.allDay, formDraft.date, formDraft.endDate, formDraft.endTime, formDraft.startTime, formRecurrence, formRecurrenceRule, formRepeatDays]);

  const updateActiveFormField = useCallback(<K extends keyof CategoryFormState>(
    key: K,
    valueOrUpdater: CategoryFormState[K] | ((prev: CategoryFormState[K]) => CategoryFormState[K])
  ) => {
    const cat = formCategoryRef.current;
    setFormStatesByCategory((prev) => {
      const current = prev[cat] ?? createInitialCategoryFormState(cat, TODAY_ISO);
      const nextVal = typeof valueOrUpdater === 'function'
        ? (valueOrUpdater as (p: CategoryFormState[K]) => CategoryFormState[K])(current[key])
        : valueOrUpdater;
      return { ...prev, [cat]: { ...current, [key]: nextVal } };
    });
  }, [TODAY_ISO]);

  const setFormRecurrenceMode = useCallback((v: string | ((p: string) => string)) => updateActiveFormField('recurrenceMode', v), [updateActiveFormField]);
  const setFormRecurrence = useCallback((v: string | ((p: string) => string)) => updateActiveFormField('recurrence', v), [updateActiveFormField]);
  const setFormRecurrenceRule = useCallback((v: PlannerRecurrenceRule | null | ((p: PlannerRecurrenceRule | null) => PlannerRecurrenceRule | null)) => updateActiveFormField('recurrenceRule', v), [updateActiveFormField]);
  const setFormRepeatDays = useCallback((v: number[] | ((p: number[]) => number[])) => updateActiveFormField('repeatDays', v), [updateActiveFormField]);
  const setFormDateRangeMode = useCallback((v: string | ((p: string) => string)) => updateActiveFormField('dateRangeMode', v), [updateActiveFormField]);
  const setFormWhereMode = useCallback((v: string | ((p: string) => string)) => updateActiveFormField('whereMode', v), [updateActiveFormField]);
  const setFormExamDuration = useCallback((v: number | ((p: number) => number)) => updateActiveFormField('examDuration', v), [updateActiveFormField]);
  const setFormPlannedDuration = useCallback((v: number | null | ((p: number | null) => number | null)) => updateActiveFormField('plannedDuration', v), [updateActiveFormField]);
  const setFormDurationText = useCallback((v: string | ((p: string) => string)) => updateActiveFormField('durationText', v), [updateActiveFormField]);
  const setFormDurationTouched = useCallback((v: boolean | ((p: boolean) => boolean)) => updateActiveFormField('durationTouched', v), [updateActiveFormField]);
  const setFormVacationPreset = useCallback((v: string | ((p: string) => string)) => updateActiveFormField('vacationPreset', v), [updateActiveFormField]);
  const setFormCoverPhotoName = useCallback((v: string | ((p: string) => string)) => updateActiveFormField('coverPhotoName', v), [updateActiveFormField]);
  const setFormDraft = useCallback((v: PlannerFormDraft | ((p: PlannerFormDraft) => PlannerFormDraft)) => updateActiveFormField('draft', v), [updateActiveFormField]);

  // Modals & native picker overlays
  const [pendingDeleteId, setPendingDeleteId] = useState(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [selectPicker, setSelectPicker] = useState(null); // { title, options, field }
  const [coverPhotoModalOpen, setCoverPhotoModalOpen] = useState(false);
  const [recoveryModalOpen, setRecoveryModalOpen] = useState(false);
  const [editingRecoveryEntry, setEditingRecoveryEntry] = useState<PlannerRecoveryEntry | null>(null);
  const [recoveryDraft, setRecoveryDraft] = useState({
    title: '',
    category: 'Tasks',
    date: TODAY_ISO,
    startTime: '',
    endTime: '',
    notes: '',
  });
  const [recoveryDraftError, setRecoveryDraftError] = useState('');
  const [recoveryBusy, setRecoveryBusy] = useState(false);

  useEffect(() => {
    if (selectPicker || coverPhotoModalOpen) {
      Keyboard.dismiss();
    }
  }, [coverPhotoModalOpen, selectPicker]);
  // Toast state & animations
  const [toastMessage, setToastMessage] = useState('');
  const toastTimerRef = useRef(null);
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const toastTranslateY = useRef(new Animated.Value(16)).current;
  const toastScale = useRef(new Animated.Value(0.96)).current;

  // Bottom sheet animations (exact 240ms backdrop / 300ms sheet cubic-bezier(0.22, 1, 0.36, 1))
  const sheetBackdropOpacity = useRef(new Animated.Value(0)).current;
  const sheetTranslateY = useRef(new Animated.Value(height)).current;

  /* ----------------------------------------------------------------------- */
  /* HYDRATE LEGACY V2 PLANS FROM ASYNC STORAGE (NO AUTOMATIC DEMO SEEDING)  */
  /* ----------------------------------------------------------------------- */
  useEffect(() => {
    if (!state.storageReady || plannerMigrationChecked.current) return;
    plannerMigrationChecked.current = true;

    (async () => {
      const rawPlans = await safeGetStorage(STORAGE_KEY);
      if (!rawPlans) return;
      try {
        const parsed: unknown = JSON.parse(rawPlans);
        if (Array.isArray(parsed)) {
          const existingIds = new Set(state.plannerScheduleItems.map((item) => item.id));
          parsed.forEach((value) => {
            if (!value || typeof value !== 'object') return;
            const plan = value as StudyPlan;
            if (!plan.id || !plan.title || !plan.date) return;
            if (!existingIds.has(plan.id)) {
              const candidate = migratePlannerScheduleItem(planToScheduleItem(plan));
              if (candidate) {
                dispatch({ type: 'addPlannerScheduleItem', item: candidate });
                existingIds.add(candidate.id);
              }
            }
          });
          await AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
        }
      } catch {
        // Ignore malformed legacy storage and preserve existing empty/user planner state.
      }
    })();
  }, [dispatch, state.plannerScheduleItems, state.storageReady]);

  /* ----------------------------------------------------------------------- */
  /* TOAST NOTIFICATION                                                      */
  /* ----------------------------------------------------------------------- */
  const showToast = useCallback(
    (msg) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToastMessage(msg);
      toastOpacity.setValue(0);
      toastTranslateY.setValue(16);
      toastScale.setValue(0.96);

      Animated.parallel([
        Animated.timing(toastOpacity, {
          toValue: 1,
          duration: 220,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: true,
        }),
        Animated.timing(toastTranslateY, {
          toValue: 0,
          duration: 220,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: true,
        }),
        Animated.timing(toastScale, {
          toValue: 1,
          duration: 220,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: true,
        }),
      ]).start();

      toastTimerRef.current = setTimeout(() => {
        setToastMessage('');
      }, 2600);
    },
    [toastOpacity, toastScale, toastTranslateY]
  );

  useEffect(() => {
    const userId = state.user?.id;
    if (
      Platform.OS !== 'android' ||
      !state.storageReady ||
      !userId ||
      !focusLockNative?.setScheduledProtection
    ) return;
    let active = true;
    void (async () => {
      const raw = await AsyncStorage.getItem(getUserScopedStorageKey(FOCUS_LOCK_STORAGE_KEY, userId));
      if (!active || !raw) return;
      const config: unknown = JSON.parse(raw);
      if (!config || typeof config !== 'object') return;
      const saved = config as Record<string, unknown>;
      if (typeof saved.scheduledProtectionEnabled !== 'boolean') return;
      const selectedAppIds = Array.isArray(saved.selectedAppIds)
        ? saved.selectedAppIds.filter((id): id is string => typeof id === 'string')
        : [];
      const strategy = saved.appStrategy === 'allow' ? 'allow' : 'block';
      await focusLockNative.setActiveUser?.(userId);
      await focusLockNative.setScheduledProtection({
        userId,
        enabled: saved.scheduledProtectionEnabled,
        schedules: buildFocusLockSchedules(state.plannerScheduleItems ?? [], selectedAppIds, strategy),
      });
    })().catch((error) => {
      if (!active) return;
      console.error('[StudyPlanner] Scheduled protection could not be synchronized.', error);
      showToast('Scheduled protection could not be synchronized.');
    });
    return () => { active = false; };
  }, [showToast, state.plannerScheduleItems, state.storageReady, state.user?.id]);

  /* ----------------------------------------------------------------------- */
  /* BOTTOM SHEET OPEN / CLOSE ANIMATION                                     */
  /* ----------------------------------------------------------------------- */
  const openBottomSheet = useCallback(() => {
    setSheetMounted(true);
    setSheetOpen(true);
    sheetBackdropOpacity.setValue(0);
    sheetTranslateY.setValue(height);

    requestAnimationFrame(() => {
      Animated.parallel([
        Animated.timing(sheetBackdropOpacity, {
          toValue: 1,
          duration: 240,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: true,
        }),
        Animated.timing(sheetTranslateY, {
          toValue: 0,
          duration: 300,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: true,
        }),
      ]).start();
    });
  }, [height, sheetBackdropOpacity, sheetTranslateY]);

  const closeBottomSheet = useCallback(() => {
    setSheetOpen(false);
    setSelectPicker(null);
    setCoverPhotoModalOpen(false);
    setReminderPopupVisible(false);
    setFormError('');
    plannerFocusedInputRef.current = null;
    webFocusedInputRef.current = null;
    if (plannerScrollTimerRef.current) {
      clearTimeout(plannerScrollTimerRef.current);
      plannerScrollTimerRef.current = null;
    }
    Keyboard.dismiss();
    Animated.parallel([
      Animated.timing(sheetBackdropOpacity, {
        toValue: 0,
        duration: 220,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }),
      Animated.timing(sheetTranslateY, {
        toValue: height,
        duration: 260,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) setSheetMounted(false);
    });
  }, [height, sheetBackdropOpacity, sheetTranslateY]);

  /* ----------------------------------------------------------------------- */
  /* PLAN QUERY HELPERS                                                      */
  /* ----------------------------------------------------------------------- */
  const getAllPlansForDate = useCallback(
    (isoDate) => plans
      .filter((plan) => occursOnDate(plan, isoDate))
      .sort((a, b) => {
        const timeA = a.startTime || a.time || '23:59';
        const timeB = b.startTime || b.time || '23:59';
        return timeA.localeCompare(timeB);
      }),
    [plans]
  );

  const getPlansForDate = useCallback(
    (isoDate) => getAllPlansForDate(isoDate),
    [getAllPlansForDate]
  );

  /* ----------------------------------------------------------------------- */
  /* NAVIGATION & SHEET FLOW HANDLERS (1:1 WITH HTML)                        */
  /* ----------------------------------------------------------------------- */
  const stepMonth = useCallback(
    (delta) => {
      const next = new Date(currentYear, currentMonth + delta, 1);
      setCurrentYear(next.getFullYear());
      setCurrentMonth(next.getMonth());
    },
    [currentYear, currentMonth]
  );

  const openNewPlanFormForDate = useCallback(
    (isoDate, category = 'task') => {
      setSelectedDate(isoDate);
      setSheetMode('form');
      setEditingPlanId(null);
      setFormOpenSeq((s) => s + 1);
      setViewingPlanId(null);
      formCategoryRef.current = category;
      setFormCategory(category);
      setFormStatesByCategory(createAllCategoryFormStates(isoDate, defaultReminder));
      setFormError('');
      openBottomSheet();
    },
    [defaultReminder, openBottomSheet]
  );

  const handleDateSelected = useCallback(
    (isoDate) => {
      setMonthPickerOpen(false);
      setSelectedDate(isoDate);
      const dObj = parseISODate(isoDate);
      if (dObj.getFullYear() !== currentYear || dObj.getMonth() !== currentMonth) {
        setCurrentYear(dObj.getFullYear());
        setCurrentMonth(dObj.getMonth());
      }

      const dayPlans = getAllPlansForDate(isoDate);
      if (dayPlans.length > 0) {
        setSheetMode('plans');
        setEditingPlanId(null);
        setViewingPlanId(null);
        openBottomSheet();
      } else {
        openNewPlanFormForDate(isoDate, 'task');
      }
    },
    [currentMonth, currentYear, getAllPlansForDate, openBottomSheet, openNewPlanFormForDate]
  );

  const openEditPlanForm = useCallback(
    (planId, occurrenceDate = selectedDate) => {
      const plan = plans.find((p) => p.id === planId);
      if (!plan) return;
      const defaultStart = '09:00';
      const defaultEnd = '10:00';
      const isRep = Boolean(plan.recurrence && plan.recurrence !== 'none');
      const resolvedStartDate = plan.date || plan.rangeFrom || occurrenceDate;
      let resolvedEndDate = plan.category === 'vacation'
        ? (plan.endDate || plan.rangeUntil || resolvedStartDate)
        : (plan.endDate || resolvedStartDate);
      const rawStartTime = plan.startTime || plan.time || defaultStart;
      let resolvedEndTime = plan.endTime;

      const parsedInitStart = !plan.allDay && (plan.startTime || plan.time) ? normalizePlannerTime(rawStartTime) : null;
      const parsedInitEnd = !plan.allDay && resolvedEndTime ? normalizePlannerTime(resolvedEndTime) : null;
      if (
        plan.category !== 'vacation' &&
        parsedInitStart?.ok && parsedInitStart.value &&
        parsedInitEnd?.ok && parsedInitEnd.value &&
        resolvedEndDate > resolvedStartDate
      ) {
        const [sh, sm] = parsedInitStart.value.split(':').map(Number);
        const [eh, em] = parsedInitEnd.value.split(':').map(Number);
        const startM = sh * 60 + sm;
        const endM = eh * 60 + em;
        if (startM < endM) {
          const [sy, smon, sd] = resolvedStartDate.split('-').map(Number);
          const [ey, emon, ed] = resolvedEndDate.split('-').map(Number);
          const dayDiff = Math.round((Date.UTC(ey, emon - 1, ed) - Date.UTC(sy, smon - 1, sd)) / 86400000);
          if (isRep || plan.durationMinutes === dayDiff * 1440 + (endM - startM)) {
            resolvedEndDate = resolvedStartDate;
          }
        }
      }

      const computedWindowDuration = !plan.allDay && (plan.startTime || plan.time) && plan.endTime
        ? computeMinutesBetween(plan.startTime || plan.time, plan.endTime)
        : null;
      const existingDuration = computedWindowDuration !== null
        ? computedWindowDuration
        : typeof plan.durationMinutes === 'number' && Number.isFinite(plan.durationMinutes)
          ? plan.durationMinutes
          : null;
      if (!resolvedEndTime) {
        if (plan.startTime || plan.time) {
          const parsedStart = normalizePlannerTime(rawStartTime);
          const startMins = parsedStart.ok && parsedStart.value
            ? Number(parsedStart.value.split(':')[0]) * 60 + Number(parsedStart.value.split(':')[1])
            : 9 * 60;
          const span = existingDuration && existingDuration > 0 ? existingDuration : 60;
          const totalEnd = startMins + span;
          if (totalEnd >= 1440 && resolvedEndDate === resolvedStartDate) {
            resolvedEndDate = addDaysISO(resolvedStartDate, Math.floor(totalEnd / 1440));
          }
          const wrapped = totalEnd % 1440;
          resolvedEndTime = `${String(Math.floor(wrapped / 60)).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`;
        } else {
          resolvedEndTime = defaultEnd;
        }
      }
      const loadedRepeatDays = plan.repeatDays && plan.repeatDays.length
        ? [...plan.repeatDays]
        : [parseISODate(resolvedStartDate).getDay()];
      const loadedRecurrenceRule: PlannerRecurrenceRule | null = plan.recurrenceRule
        ? plan.recurrenceRule
        : isRep
          ? {
              frequency: plan.recurrence as PlannerRecurrenceRule['frequency'],
              interval: plan.recurrence === 'biweekly' ? 2 : 1,
              weekdays: loadedRepeatDays,
              endType: plan.repeatUntil ? 'date' : 'never',
              ...(plan.repeatUntil ? { endDate: plan.repeatUntil } : {}),
            }
          : null;

      setEditingPlanId(plan.id);
      setFormOpenSeq((s) => s + 1);
      setViewingPlanId(null);
      setSheetMode('form');
      formCategoryRef.current = plan.category;
      setFormCategory(plan.category);
      const nextStates = createAllCategoryFormStates(resolvedStartDate, defaultReminder);
      nextStates[plan.category] = {
        recurrenceMode: isRep ? 'repeating' : 'once',
        recurrence: isRep ? plan.recurrence : 'none',
        recurrenceRule: loadedRecurrenceRule,
        repeatDays: loadedRepeatDays,
        dateRangeMode: plan.dateRangeMode || 'none',
        whereMode: plan.whereMode || 'in_person',
        examDuration: existingDuration || plan.durationMinutes || 60,
        plannedDuration: plan.category === 'vacation' || plan.allDay ? null : (existingDuration ?? null),
        durationText: plan.category === 'vacation' || plan.allDay || existingDuration == null ? '' : String(existingDuration),
        durationTouched: false,
        vacationPreset: plan.vacationPreset || (resolvedEndDate !== resolvedStartDate ? 'custom' : '1d'),
        coverPhotoName: plan.coverPhotoName || '',
        showActivityTimeEditor: false,
        draft: {
          title: plan.title || '',
          subject: plan.subject || '',
          taskType: plan.taskType || '',
          teacher: plan.teacher || plan.instructor || '',
          room: plan.room || plan.location || '',
          building: plan.building || '',
          seatNumber: plan.seatNumber || '',
          onlineLink: plan.onlineLink || '',
          examType: plan.examType || 'Exam',
          activityType: plan.activityType || 'Sports & Fitness',
          date: resolvedStartDate,
          endDate: resolvedEndDate,
          startTime: rawStartTime,
          endTime: resolvedEndTime,
          allDay: plan.allDay ?? false,
          termName: plan.termName || TERM_OPTIONS[0],
          rangeFrom: plan.rangeFrom || resolvedStartDate,
          rangeUntil: plan.rangeUntil || resolvedEndDate || plan.repeatUntil || resolvedStartDate,
          notes: plan.notes || '',
          reminder: isReminderOption(plan.reminder) ? plan.reminder : 'Not set',
        },
      };
      setFormStatesByCategory(nextStates);
      setFormError('');
      if (!sheetOpen) {
        openBottomSheet();
      }
    },
    [defaultReminder, openBottomSheet, plans, selectedDate, sheetOpen]
  );

  const openPlanDetail = useCallback(
    (planId, contextDate) => {
      if (contextDate) {
        setSelectedDate(contextDate);
        setViewingPlanDate(contextDate);
      }
      setViewingPlanId(planId);
      setEditingPlanId(null);
      setSheetMode('detail');
      if (!sheetOpen) {
        openBottomSheet();
      }
    },
    [openBottomSheet, sheetOpen]
  );

  useEffect(() => {
    const targetPlanId = route?.params?.openPlanId;
    if (!targetPlanId || !state.storageReady) return;
    const matched = plans.find((plan) => plan.id === targetPlanId);
    if (!matched) return;
    openPlanDetail(matched.id, route.params?.openDate || matched.date);
    navigation.setParams?.({ openPlanId: undefined, openDate: undefined });
  }, [navigation, openPlanDetail, plans, route?.params?.openDate, route?.params?.openPlanId, state.storageReady]);

  const handleSwitchFormTab = useCallback(
    (nextCat) => {
      formCategoryRef.current = nextCat;
      setFormCategory(nextCat);
      setFormError('');
    },
    []
  );

  const handleFormSubmit = useCallback(() => {
    const v = formDraft;
    if (!v.title.trim()) {
      setFormError('Please enter a title before saving.');
      return;
    }
    if (!v.date || !isPlannerDate(v.date)) {
      setFormError('Please select a valid date.');
      return;
    }
    let effectiveEndDate = v.endDate && isPlannerDate(v.endDate) ? v.endDate : v.date;
    if (effectiveEndDate < v.date) {
      setFormError('End date cannot be earlier than start date.');
      return;
    }

    const normalizedStart = v.allDay
      ? { ok: true as const, value: undefined }
      : normalizePlannerTime(v.startTime);
    if (!normalizedStart.ok) {
      setFormError('Please select a valid start time.');
      return;
    }
    const normalizedEnd = v.allDay
      ? { ok: true as const, value: undefined }
      : normalizePlannerTime(v.endTime);
    if (!normalizedEnd.ok) {
      setFormError('Please select a valid end time.');
      return;
    }
    if (
      !v.allDay &&
      normalizedStart.value &&
      normalizedEnd.value &&
      `${effectiveEndDate}T${normalizedEnd.value}` <= `${v.date}T${normalizedStart.value}`
    ) {
      setFormError('End date and time must be after start date and time.');
      return;
    }

    const supportsRepeat = state.plannerSettings?.recurringTasksEnabled ?? true;
    const finalRecurrence = supportsRepeat && formRecurrenceMode === 'repeating' ? formRecurrence : 'none';
    if (
      finalRecurrence !== 'none' &&
      formCategory !== 'vacation' &&
      !v.allDay &&
      normalizedStart.value &&
      normalizedEnd.value
    ) {
      const [sh, sm] = normalizedStart.value.split(':').map(Number);
      const [eh, em] = normalizedEnd.value.split(':').map(Number);
      effectiveEndDate = (eh * 60 + em) > (sh * 60 + sm) ? v.date : addDaysISO(v.date, 1);
    }
    const isManualRange = formDateRangeMode === 'manual';
    const effectiveFrom = isManualRange ? v.date : v.date;
    const effectiveUntil = isManualRange ? (v.rangeUntil && isPlannerDate(v.rangeUntil) ? v.rangeUntil : effectiveEndDate) : '';
    let finalRepeatDays = [];
    if (finalRecurrence === 'weekly' || finalRecurrence === 'biweekly' || finalRecurrence === 'custom') {
      finalRepeatDays = formRepeatDays.length > 0 ? [...formRepeatDays] : [parseISODate(v.date).getDay()];
    }

    let composedLocation = '';
    if (formCategory === 'class' || formCategory === 'exam') {
      if (formWhereMode === 'online') {
        composedLocation = v.onlineLink.trim() || 'Online';
      } else {
        const locParts = [v.room.trim(), v.building.trim()].filter(Boolean);
        if (formCategory === 'exam' && v.seatNumber.trim()) {
          locParts.push(`Seat ${v.seatNumber.trim()}`);
        }
        composedLocation = locParts.join(', ');
      }
    }

    const parsedDurationInput = formDurationText.trim()
      ? Number(formDurationText.trim())
      : null;
    if (
      !v.allDay &&
      formCategory !== 'vacation' &&
      parsedDurationInput !== null &&
      (!Number.isFinite(parsedDurationInput) || parsedDurationInput < 0)
    ) {
      setFormError('Please enter a valid planned duration.');
      return;
    }

    const computedFromRange = (() => {
      if (v.allDay || !normalizedStart.value || !normalizedEnd.value) return null;
      const [sy, smon, sd] = v.date.split('-').map(Number);
      const [ey, emon, ed] = effectiveEndDate.split('-').map(Number);
      const [sh, sm] = normalizedStart.value.split(':').map(Number);
      const [eh, em] = normalizedEnd.value.split(':').map(Number);
      const dayDiff = Math.round((Date.UTC(ey, emon - 1, ed) - Date.UTC(sy, smon - 1, sd)) / 86400000);
      const diff = dayDiff * 1440 + (eh * 60 + em - (sh * 60 + sm));
      return diff > 0 ? diff : null;
    })();
    const resolvedDurationMinutes = formCategory === 'vacation' || v.allDay
      ? null
      : computedFromRange !== null
        ? computedFromRange
        : parsedDurationInput !== null
          ? Math.round(parsedDurationInput)
          : formPlannedDuration !== null
            ? Math.round(formPlannedDuration)
            : null;
    const plannedDurationLabel = resolvedDurationMinutes !== null && resolvedDurationMinutes >= 0
      ? `${resolvedDurationMinutes} min`
      : undefined;
    const planPayload = {
      id: editingPlanId || `plan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      category: formCategory,
      title: v.title.trim(),
      subject: v.subject || undefined,
      taskType: v.taskType || undefined,
      teacher: v.teacher.trim() || undefined,
      instructor: v.teacher.trim() || undefined,
      whereMode: formCategory === 'class' || formCategory === 'exam' ? formWhereMode : undefined,
      room: v.room.trim() || undefined,
      building: v.building.trim() || undefined,
      seatNumber: v.seatNumber.trim() || undefined,
      onlineLink: v.onlineLink.trim() || undefined,
      location: composedLocation || undefined,
      examType: formCategory === 'exam' ? v.examType : undefined,
      durationMinutes: resolvedDurationMinutes,
      duration: formCategory === 'vacation' ? undefined : plannedDurationLabel,
      vacationPreset: formCategory === 'vacation' ? formVacationPreset : undefined,
      coverPhotoName: formCategory === 'vacation' && formCoverPhotoName ? formCoverPhotoName : undefined,
      allDay: v.allDay,
      dateRangeMode: supportsRepeat ? formDateRangeMode : 'none',
      termName: supportsRepeat && formDateRangeMode === 'term' ? v.termName : undefined,
      rangeFrom: isManualRange ? effectiveFrom : undefined,
      rangeUntil: isManualRange ? effectiveUntil : undefined,
      endDate: effectiveEndDate !== v.date ? effectiveEndDate : undefined,
      activityType: formCategory === 'activity' ? v.activityType : undefined,
      date: v.date,
      time: undefined,
      startTime: normalizedStart.value,
      endTime: normalizedEnd.value,
      recurrence: finalRecurrence,
      recurrenceRule: finalRecurrence === 'none' ? null : formRecurrenceRule,
      repeatDays: finalRepeatDays,
      repeatUntil: finalRecurrence !== 'none' && formRecurrenceRule?.endType === 'date'
        ? formRecurrenceRule.endDate
        : finalRecurrence !== 'none' && isManualRange
          ? effectiveUntil
          : undefined,
      notes: v.notes.trim() || undefined,
      reminder: v.reminder && v.reminder !== 'Not set' ? v.reminder : undefined,
    };

    const wasEditing = Boolean(editingPlanId);
    const scheduleItem = migratePlannerScheduleItem({
      ...planToScheduleItem(planPayload as StudyPlan),
      updatedAt: new Date().toISOString(),
    });
    if (!scheduleItem) {
      setFormError('Please check the date and time fields before saving.');
      return;
    }
    dispatch({
      type: wasEditing ? 'updatePlannerScheduleItem' : 'addPlannerScheduleItem',
      item: scheduleItem,
    });

    setSelectedDate(planPayload.date);
    const savedDateObj = parseISODate(planPayload.date);
    setCurrentYear(savedDateObj.getFullYear());
    setCurrentMonth(savedDateObj.getMonth());

    setFormError('');
    closeBottomSheet();

    const catName = (CATEGORIES[planPayload.category] || CATEGORIES.task).singular;
    showToast(wasEditing ? `${catName} updated` : `${catName} saved to calendar`);
  }, [
    closeBottomSheet,
    editingPlanId,
    formCategory,
    formCoverPhotoName,
    formDateRangeMode,
    formDraft,
    formDurationText,
    formExamDuration,
    formPlannedDuration,
    formRecurrence,
    formRecurrenceMode,
    formRecurrenceRule,
    formRepeatDays,
    formVacationPreset,
    formWhereMode,
    showToast,
  ]);

  const confirmDeletePlan = useCallback(() => {
    if (!pendingDeleteId) return;
    const targetId = pendingDeleteId;
    dispatch({ type: 'deletePlannerScheduleItem', id: targetId });
    const nextPlans = plans.filter((p) => p.id !== targetId);
    setPendingDeleteId(null);

    if (sheetOpen) {
      const remaining = nextPlans.filter((p) => occursOnDate(p, selectedDate));
      if (remaining.length > 0) {
        setSheetMode('plans');
        setViewingPlanId(null);
      } else {
        closeBottomSheet();
      }
    }
    showToast('Plan deleted');
  }, [closeBottomSheet, pendingDeleteId, plans, selectedDate, sheetOpen, showToast]);

  /* ----------------------------------------------------------------------- */
  /* COMPUTED CALENDAR CELLS & LIST VIEW GROUPS                              */
  /* ----------------------------------------------------------------------- */
  const calendarCells = useMemo(() => {
    const y = currentYear;
    const m = currentMonth;
    const firstDayWeekday = new Date(y, m, 1).getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const prevMonthDays = new Date(y, m, 0).getDate();
    const totalCells = Math.ceil((firstDayWeekday + daysInMonth) / 7) * 7;

    const list = [];
    for (let i = 0; i < totalCells; i++) {
      let cellDateObj;
      let isCurrentMonth = true;
      if (i < firstDayWeekday) {
        cellDateObj = new Date(y, m - 1, prevMonthDays - firstDayWeekday + 1 + i);
        isCurrentMonth = false;
      } else if (i >= firstDayWeekday + daysInMonth) {
        cellDateObj = new Date(y, m + 1, i - (firstDayWeekday + daysInMonth) + 1);
        isCurrentMonth = false;
      } else {
        cellDateObj = new Date(y, m, i - firstDayWeekday + 1);
      }
      const iso = toISODate(cellDateObj);
      list.push({
        iso,
        dayNumber: cellDateObj.getDate(),
        isCurrentMonth,
        isToday: iso === TODAY_ISO,
        isSelected: iso === selectedDate,
        isSunday: cellDateObj.getDay() === 0,
        dayPlans: getPlansForDate(iso),
      });
    }
    return list;
  }, [TODAY_ISO, currentMonth, currentYear, getPlansForDate, selectedDate]);

  const listMonthData = useMemo(() => {
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const groupedDays = [];
    let totalOccurrences = 0;

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = toISODate(new Date(currentYear, currentMonth, day));
      let dayPlans = getPlansForDate(iso).filter((plan) =>
        getPlannerScheduleOccurrence(state, planToScheduleItem(plan), iso, TODAY_ISO).status === scheduleStatusFilter
      );
      if (listFilter !== 'all') {
        dayPlans = dayPlans.filter((p) => p.category === listFilter);
      }
      if (dayPlans.length > 0) {
        groupedDays.push({ iso, plans: dayPlans });
        totalOccurrences += dayPlans.length;
      }
    }
    return { groupedDays, totalOccurrences };
  }, [currentMonth, currentYear, getPlansForDate, listFilter, scheduleStatusFilter, state, TODAY_ISO]);

  const mapExistingPlanToPdfPlan = useCallback(
    (plan: StudyPlan, dateIso: string): PdfStudyPlan => {
      const occurrence = getPlannerScheduleOccurrence(
        state,
        planToScheduleItem(plan),
        dateIso,
        TODAY_ISO
      );
      const plannedMin =
        occurrence.plannedSeconds !== null
          ? Math.round(occurrence.plannedSeconds / 60)
          : typeof plan.durationMinutes === 'number' && Number.isFinite(plan.durationMinutes)
            ? Math.round(plan.durationMinutes)
            : 0;
      const focusedMin = Math.round(Math.max(0, occurrence.actualSeconds) / 60);
      const hasStart = Boolean(plan.startTime || plan.time);
      const startTime =
        plan.allDay || !hasStart
          ? 'All day'
          : formatTime12h(plan.startTime || plan.time);
      const endTime =
        plan.allDay || !hasStart
          ? 'All day'
          : plan.endTime
            ? formatTime12h(plan.endTime)
            : startTime;

      return {
        id: occurrence.id,
        date: dateIso,
        category: plan.category,
        title: plan.title,
        subject: plan.subject || CATEGORIES[plan.category]?.singular || 'General',
        schedule: getRecurrenceSummary(plan),
        taskType:
          plan.taskType ||
          plan.examType ||
          plan.activityType ||
          CATEGORIES[plan.category]?.singular ||
          'Study',
        startTime,
        endTime,
        plannedMin,
        focusedMin,
        status: occurrence.status,
      };
    },
    [TODAY_ISO, state]
  );

  const allPdfPlans = useMemo<PdfStudyPlan[]>(() => {
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const dateSet = new Set<string>([TODAY_ISO, selectedDate]);
    for (let day = 1; day <= daysInMonth; day++) {
      dateSet.add(toISODate(new Date(currentYear, currentMonth, day)));
    }
    for (let offset = -7; offset <= 31; offset++) {
      dateSet.add(addDaysISO(TODAY_ISO, offset));
    }

    const mapped: PdfStudyPlan[] = [];
    const seenIds = new Set<string>();

    dateSet.forEach((iso) => {
      getPlansForDate(iso).forEach((plan) => {
        const pdfPlan = mapExistingPlanToPdfPlan(plan, iso);
        const key = String(pdfPlan.id);
        if (!seenIds.has(key)) {
          seenIds.add(key);
          mapped.push(pdfPlan);
        }
      });
    });

    plans.forEach((plan) => {
      if (plan.date && (!plan.recurrence || plan.recurrence === 'none') && !dateSet.has(plan.date)) {
        const pdfPlan = mapExistingPlanToPdfPlan(plan, plan.date);
        const key = String(pdfPlan.id);
        if (!seenIds.has(key)) {
          seenIds.add(key);
          mapped.push(pdfPlan);
        }
      }
    });

    return mapped;
  }, [TODAY_ISO, currentMonth, currentYear, getPlansForDate, mapExistingPlanToPdfPlan, plans, selectedDate]);

  const pdfActiveContext = useMemo<PlannerActiveFilterContext>(() => {
    const listStatus =
      scheduleStatusFilter === 'completed' || scheduleStatusFilter === 'missed'
        ? scheduleStatusFilter
        : 'upcoming';
    const listCategory =
      listFilter === 'task' ||
      listFilter === 'class' ||
      listFilter === 'exam' ||
      listFilter === 'vacation' ||
      listFilter === 'activity'
        ? listFilter
        : 'all';

    return {
      mainView: viewMode === 'list' ? 'list' : 'calendar',
      selectedDate,
      listStatus,
      listCategory,
      displayYear: currentYear,
      displayMonth: currentMonth + 1,
    };
  }, [currentMonth, currentYear, listFilter, scheduleStatusFilter, selectedDate, viewMode]);

  const openFocusForPlan = useCallback((plan, date) => {
    const item = planToScheduleItem(plan);
    const occurrence = getPlannerScheduleOccurrence(state, item, date, TODAY_ISO);
    if (occurrence.status === 'completed') return;
    if (
      activeFocus?.session &&
      !activeFocus.session.pendingRecord &&
      (activeFocus.session.scheduleOccurrenceId === occurrence.id ||
        activeFocus.session.scheduleId === plan.id ||
        activeFocus.session.taskId === plan.id)
    ) {
      navigation.navigate('FocusCenter');
      return;
    }
    const summary = calculateScheduleFocusDuration(occurrence);
    const resolvedMinutes = summary.remainingMinutes ?? 0;
    setFocusSetup({
      mode: 'timer',
      durationMinutes: resolvedMinutes,
      selection: 'schedule',
      tag: item.subject || item.category || 'Study',
      task: item,
      scheduleOccurrenceId: occurrence.id,
    });
    setFocusSetupVisible(true);
  }, [activeFocus?.session, navigation, state, TODAY_ISO]);

  const markPlanCompleted = useCallback(async (plan, date) => {
    const occurrence = getPlannerScheduleOccurrence(state, planToScheduleItem(plan), date, TODAY_ISO);
    if (occurrence.status !== 'completed') {
      dispatch({
        type: 'setPlannerScheduleCompletion',
        occurrenceId: occurrence.id,
        date,
        completed: true,
      });
    }
    showToast('Plan marked as completed');

    const userId = state.user?.id;
    if (userId) {
      void submitStudyMemberActivityToJoinedGroups({
        userId,
        eventId: `planner-task-completed:${occurrence.id}`,
        activityType: 'planner_task_completed',
        taskId: occurrence.id,
        subject: plan.subject || plan.category || 'Study',
        actualSeconds: 0,
        status: 'completed',
        occurredAt: new Date().toISOString(),
        scheduleId: plan.id,
        scheduleOccurrenceId: occurrence.id,
      }).catch((error) => {
        console.warn('Planner completion could not be synchronized to study groups:', error);
      });
    }
  }, [dispatch, showToast, state, TODAY_ISO]);

  /* ----------------------------------------------------------------------- */
  /* REUSABLE PLAN CARD RENDERER (IDENTICAL IN SHEET & LIST VIEW)            */
  /* ----------------------------------------------------------------------- */
  const renderPlanCard = (plan, contextDate) => {
    const cat = CATEGORIES[plan.category] || CATEGORIES.task;
    const occurrenceDate = contextDate || plan.date;
    const occurrence = getPlannerScheduleOccurrence(state, planToScheduleItem(plan), occurrenceDate, TODAY_ISO);
    const pillBg = isDark ? cat.pillBgDark : cat.pillBgLight;
    const pillText = isDark ? cat.pillTextDark : cat.pillTextLight;
    const timeText = getTimeRangeDisplay(plan);
    const recText = plan.recurrence && plan.recurrence !== 'none' ? getRecurrenceSummary(plan) : '';
    const metaParts = [];
    if (plan.subject) metaParts.push(plan.subject);
    if (plan.activityType) metaParts.push(plan.activityType);
    if (plan.location) metaParts.push(plan.location);

    return (
      <View
        key={`${plan.id}_${contextDate || plan.date}`}
        style={[
          styles.planCard,
          {
            backgroundColor: theme.bgSurface,
            borderColor: theme.borderDefault,
          },
        ]}
      >
        <View style={{ width: 6, backgroundColor: cat.bar }} />
        <View style={{ flex: 1, padding: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => openPlanDetail(plan.id, contextDate || plan.date)}
              style={{ flex: 1 }}
            >
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <View style={[styles.catBadgePill, { backgroundColor: pillBg }]}>
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: cat.dotBg }} />
                  <Text style={{ fontSize: 10, fontWeight: '700', color: pillText }}>{cat.singular}</Text>
                </View>
                <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textMuted }}>{timeText}</Text>
                {!!recText && (
                  <View
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 2,
                      borderRadius: 999,
                      backgroundColor: theme.bgSubtle,
                    }}
                  >
                    <Text style={{ fontSize: 10, fontWeight: '600', color: theme.textMuted }}>{recText}</Text>
                  </View>
                )}
              </View>
              <Text
                numberOfLines={1}
                style={{ fontSize: isSm ? 16 : 14, fontWeight: '700', color: theme.textPrimary }}
              >
                {plan.title}
              </Text>
              {metaParts.length > 0 && (
                <Text
                  numberOfLines={1}
                  style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}
                >
                  {metaParts.join(' • ')}
                </Text>
              )}
              {occurrence.plannedSeconds !== null && (
                <Text style={{ fontSize: 11, color: theme.textMuted, marginTop: 4 }}>
                  Focused {formatFocusedTime(occurrence.actualSeconds)} / planned {formatFocusedTime(occurrence.plannedSeconds)} · {occurrence.progressPercent}%
                </Text>
              )}
            </TouchableOpacity>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <TouchableOpacity
                onPress={() => openPlanDetail(plan.id, contextDate || plan.date)}
                accessibilityLabel="View details"
                style={styles.cardActionBtn}
              >
                <EyeIcon color={theme.textFaint} size={16} />
              </TouchableOpacity>
              {occurrence.status !== 'completed' && (
                <TouchableOpacity
                  onPress={() => openEditPlanForm(plan.id, occurrenceDate)}
                  accessibilityLabel="Edit plan"
                  style={styles.cardActionBtn}
                >
                  <EditIcon color={theme.textFaint} size={16} />
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={() => setPendingDeleteId(plan.id)}
                accessibilityLabel="Delete plan"
                style={styles.cardActionBtn}
              >
                <TrashIcon color={theme.textFaint} size={16} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    );
  };

  /* ----------------------------------------------------------------------- */
  /* BOTTOM SHEET FORM SUB-BUILDERS (EXACT 5 STUDY SAKHA FORMS)              */
  /* ----------------------------------------------------------------------- */
  const renderRecurrenceSubBlock = () => {
    if (formRecurrenceMode !== 'repeating') return null;

    const recOptions = [
      { id: 'none', label: 'No Repeat' },
      { id: 'daily', label: 'Daily' },
      { id: 'weekly', label: 'Weekly' },
      { id: 'monthly', label: 'Monthly' },
      { id: 'yearly', label: 'Yearly' },
    ];

    const dObj = parseISODate(formDraft.date);

    return (
      <View style={{ paddingTop: 10, borderTopWidth: 1, borderTopColor: theme.borderSubtle }}>
        <Text style={[styles.formLabel, { color: theme.textMuted }]}>REPEAT FREQUENCY</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {recOptions.map((opt) => {
            const active = formRecurrence === opt.id;
            return (
              <TouchableOpacity
                key={opt.id}
                activeOpacity={0.8}
                onPress={() => {
                  setFormRecurrence(opt.id);
                  if (opt.id === 'weekly' && formRepeatDays.length === 0) {
                    setFormRepeatDays([parseISODate(formDraft.date).getDay()]);
                  }
                }}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                  borderRadius: 12,
                  borderWidth: 1,
                  backgroundColor: active ? theme.blue600 : theme.bgSubtle,
                  borderColor: active ? theme.blue600 : 'transparent',
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: active ? '#FFFFFF' : theme.textSecondary }}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {formRecurrence === 'weekly' && (
          <View style={{ marginTop: 10 }}>
            <Text style={[styles.formLabel, { color: theme.textMuted }]}>REPEAT ON WEEKDAYS</Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {WEEKDAY_INITIALS.map((letter, idx) => {
                const checked = formRepeatDays.includes(idx);
                return (
                  <TouchableOpacity
                    key={idx}
                    activeOpacity={0.8}
                    onPress={() => {
                      setFormRepeatDays((prev) => {
                        if (prev.includes(idx)) {
                          return prev.length > 1 ? prev.filter((d) => d !== idx) : prev;
                        }
                        return [...prev, idx];
                      });
                    }}
                    style={{
                      flex: 1,
                      height: 36,
                      borderRadius: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderWidth: 1,
                      backgroundColor: checked ? theme.blue600 : theme.bgSubtle,
                      borderColor: checked ? theme.blue600 : 'transparent',
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', color: checked ? '#FFFFFF' : theme.textSecondary }}>
                      {letter}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {formRecurrence === 'monthly' && (
          <View style={[styles.recHintBox, { backgroundColor: theme.blueSoftBg }]}>
            <Text style={{ fontSize: 12, fontWeight: '500', color: theme.blueSoftText }}>
              Repeats every month on day {dObj.getDate()}.
            </Text>
          </View>
        )}

        {formRecurrence === 'yearly' && (
          <View style={[styles.recHintBox, { backgroundColor: theme.blueSoftBg }]}>
            <Text style={{ fontSize: 12, fontWeight: '500', color: theme.blueSoftText }}>
              Repeats every year on {MONTH_NAMES[dObj.getMonth()]} {dObj.getDate()}.
            </Text>
          </View>
        )}

        {formRecurrence === 'daily' && (
          <View style={[styles.recHintBox, { backgroundColor: theme.blueSoftBg }]}>
            <Text style={{ fontSize: 12, fontWeight: '500', color: theme.blueSoftText }}>
              Repeats every day starting from the selected date.
            </Text>
          </View>
        )}
      </View>
    );
  };

  const handleAddSubject = useCallback(
    (name: string, color: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const newSub: PlannerSubject = {
        id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: trimmed,
        color,
      };
      const nextSubjects = [...plannerSubjects, newSub];
      const nextPreferred = normalizeSubjectList([
        ...(state.settings?.preferredSubjects ?? []),
        ...nextSubjects.map((s) => s.name),
      ]);
      setPlannerSubjects(nextSubjects);
      dispatch({ type: 'plannerSettings', patch: { subjects: nextSubjects } });
      dispatch({ type: 'settings', patch: { preferredSubjects: nextPreferred } });
    },
    [dispatch, plannerSubjects, state.settings?.preferredSubjects]
  );

  const handleDeleteSubject = useCallback(
    (subject: PlannerSubject) => {
      const targetKey = subject.name.trim().toLowerCase();
      const nextSubjects = plannerSubjects.filter(
        (s) => s.id !== subject.id && s.name.trim().toLowerCase() !== targetKey
      );
      const nextPreferred = (state.settings?.preferredSubjects ?? []).filter(
        (s) => s.trim().toLowerCase() !== targetKey
      );
      setPlannerSubjects(nextSubjects);
      dispatch({ type: 'plannerSettings', patch: { subjects: nextSubjects } });
      dispatch({ type: 'settings', patch: { preferredSubjects: nextPreferred } });
      setFormStatesByCategory((prev) => {
        let changed = false;
        const updated: Record<string, CategoryFormState> = { ...prev };
        for (const [catKey, catState] of Object.entries(prev)) {
          if (catState.draft.subject.trim().toLowerCase() === targetKey) {
            changed = true;
            updated[catKey] = {
              ...catState,
              draft: { ...catState.draft, subject: '' },
            };
          }
        }
        return changed ? updated : prev;
      });
    },
    [dispatch, plannerSubjects, state.settings?.preferredSubjects]
  );

  const handleCreateTimeframe = useCallback(
    (tf: Omit<PlannerTimeframe, 'id'>) => {
      const created: PlannerTimeframe = {
        ...tf,
        id: `tf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      };
      const nextTimeframes = [...plannerTimeframes, created];
      setPlannerTimeframes(nextTimeframes);
      dispatch({ type: 'plannerSettings', patch: { timeframes: nextTimeframes } });
    },
    [dispatch, plannerTimeframes]
  );

  const handleUpdateTimeframe = useCallback(
    (updatedTf: PlannerTimeframe) => {
      const nextTimeframes = plannerTimeframes.map((tf) =>
        tf.id === updatedTf.id ? updatedTf : tf
      );
      setPlannerTimeframes(nextTimeframes);
      dispatch({ type: 'plannerSettings', patch: { timeframes: nextTimeframes } });
    },
    [dispatch, plannerTimeframes]
  );

  const handleDeleteTimeframe = useCallback(
    (id: string) => {
      const nextTimeframes = plannerTimeframes.filter((tf) => tf.id !== id);
      setPlannerTimeframes(nextTimeframes);
      dispatch({ type: 'plannerSettings', patch: { timeframes: nextTimeframes } });
    },
    [dispatch, plannerTimeframes]
  );

  const handleChangeDefaultReminder = useCallback(
    (nextReminder: ReminderOption) => {
      setDefaultReminder(nextReminder);
      dispatch({ type: 'plannerSettings', patch: { defaultReminder: nextReminder } });
    },
    [dispatch]
  );

  const renderStandardWhenSection = () => {
    const scheduleCardSurfaceStyle = {
      backgroundColor: isDark ? theme.bgSurface : '#FFFFFF',
      borderColor: isDark ? theme.borderDefault : '#E2E8F0',
    };

    return (
      <View style={[styles.formCard, scheduleCardSurfaceStyle]}>
        <GeminiPlannerSchedule
          initialDate={parseISODate(formDraft.date)}
          initialValues={scheduleInitialValues}
          availableContentWidth={Math.max(0, Math.min(width, 672) - (isSm ? 48 : 40))}
          syncKey={`${formCategory}:${editingPlanId ?? 'new'}:${formOpenSeq}`}
          timeframes={plannerTimeframes}
          onPressManageTimeframes={() =>
            openPlannerSettings({ initialSubScreen: 'timeframes', fromPopup: true })
          }
          onChange={(data: ScheduleData) => {
            const startTime = `${String(Math.floor(data.startMin / 60)).padStart(2, '0')}:${String(data.startMin % 60).padStart(2, '0')}`;
            const endTime = `${String(Math.floor(data.endMin / 60)).padStart(2, '0')}:${String(data.endMin % 60).padStart(2, '0')}`;
            const recurrence = data.repeat === 'Every day'
              ? 'daily'
              : data.repeat === 'Every week'
                ? 'weekly'
                : data.repeat === 'Every 2 weeks'
                  ? 'biweekly'
                  : data.repeat === 'Every month'
                    ? 'monthly'
                    : data.repeat === 'Every year'
                      ? 'yearly'
                      : data.repeat === 'Custom'
                        ? 'custom'
                        : 'none';
            const rule: PlannerRecurrenceRule = {
              frequency: recurrence,
              interval: recurrence === 'biweekly'
                ? 2
                : recurrence === 'custom'
                  ? data.customRepeat.every
                  : 1,
              weekdays: data.repeat === 'Custom' || recurrence === 'weekly' || recurrence === 'biweekly'
                ? [...data.customRepeat.weekdays]
                : [],
              customUnit: recurrence === 'custom' ? data.customRepeat.unit : undefined,
              endType: data.repeatEndType,
              endDate: data.repeatEndType === 'date' ? toISODate(data.repeatEndDate) : undefined,
            };

            setFormDraft((prev) => ({
              ...prev,
              date: data.startDateKey,
              endDate: data.endDateKey,
              ...(formCategory === 'vacation' || formDateRangeMode !== 'manual'
                ? { rangeFrom: data.startDateKey, rangeUntil: data.endDateKey }
                : {}),
              startTime,
              endTime,
              allDay: data.allDay,
            }));
            setFormRecurrenceMode(recurrence === 'none' ? 'once' : 'repeating');
            setFormRecurrence(recurrence);
            setFormRecurrenceRule(recurrence === 'none' ? null : rule);
            if (rule.weekdays.length) setFormRepeatDays(rule.weekdays);
            if (data.allDay) {
              setFormDurationTouched(true);
              setFormDurationText('');
              setFormPlannedDuration(null);
              setFormExamDuration(0);
            } else {
              setFormDurationTouched(true);
              setFormDurationText(String(data.durationMin));
              setFormPlannedDuration(data.durationMin);
              setFormExamDuration(data.durationMin);
            }
          }}
        />
      </View>
    );
  };

  const renderReminderSection = () => {
    const popupReminder = formDraft.reminder || 'Not set';
    const isActive = popupReminder !== 'Not set';
    return (
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => setReminderPopupVisible(true)}
        accessibilityRole="button"
        accessibilityLabel="Reminder"
        style={[
          styles.reminderCard,
          {
            backgroundColor: isDark ? theme.bgSurface : '#FFFFFF',
            borderColor: isDark ? theme.borderDefault : '#E5E7EB',
          },
        ]}
      >
        <View style={styles.reminderLeft}>
          <ReminderBellIcon
            size={20}
            color={isActive ? (isDark ? theme.textPrimary : '#1E293B') : '#94A3B8'}
            strokeWidth={1.8}
          />
          <Text style={[styles.reminderTitle, { color: isDark ? theme.textPrimary : '#111827' }]}>
            Reminder
          </Text>
        </View>
        <View style={styles.reminderRight}>
          <Text
            numberOfLines={1}
            style={[
              styles.reminderValue,
              { color: isDark ? theme.textMuted : '#64748B' },
              isActive && {
                fontWeight: '700',
                color: isDark ? theme.textPrimary : '#111827',
              },
            ]}
          >
            {popupReminder}
          </Text>
          <ChevronsUpDownIcon size={16} color="#94A3B8" />
        </View>
      </TouchableOpacity>
    );
  };

  const renderWhereSection = (mode) => {
    const isInPerson = formWhereMode === 'in_person';
    const scheduleCardSurfaceStyle = {
      backgroundColor: isDark ? theme.bgSurface : '#FFFFFF',
      borderColor: isDark ? theme.borderDefault : '#E2E8F0',
    };

    return (
      <View style={[styles.formCard, scheduleCardSurfaceStyle]}>
        <View>
          <Text style={[styles.formLabel, { color: theme.textMuted }]}>WHERE</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[
              { id: 'in_person', label: 'In Person', active: isInPerson },
              { id: 'online', label: 'Online', active: !isInPerson },
            ].map((w) => (
              <TouchableOpacity
                key={w.id}
                activeOpacity={0.8}
                onPress={() => setFormWhereMode(w.id)}
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 7,
                  borderRadius: 999,
                  borderWidth: 1,
                  backgroundColor: w.active ? theme.blueSoftBg : theme.bgSurface,
                  borderColor: w.active ? theme.blue500 : theme.bluePillBorder,
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: w.active ? '700' : '600',
                    color: w.active ? theme.blueSoftText : isDark ? theme.textSecondary : 'rgba(37, 99, 235, 0.8)',
                  }}
                >
                  {w.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {isInPerson ? (
          mode === 'class' ? (
            <>
              <View>
                <Text style={[styles.formLabel, { color: theme.textMuted }]}>ROOM</Text>
                <TextInput
                  value={formDraft.room}
                  onChangeText={(txt) => setFormDraft((p) => ({ ...p, room: txt }))}
                  placeholder="Room 204, Building A"
                  placeholderTextColor={theme.textFaint}
                  style={[styles.inputField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
                />
              </View>
              <View>
                <Text style={[styles.formLabel, { color: theme.textMuted }]}>BUILDING</Text>
                <TextInput
                  value={formDraft.building}
                  onChangeText={(txt) => setFormDraft((p) => ({ ...p, building: txt }))}
                  placeholder="Building"
                  placeholderTextColor={theme.textFaint}
                  style={[styles.inputField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
                />
              </View>
            </>
          ) : (
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.formLabel, { color: theme.textMuted }]}>ROOM</Text>
                <TextInput
                  value={formDraft.room}
                  onChangeText={(txt) => setFormDraft((p) => ({ ...p, room: txt }))}
                  placeholder="Room"
                  placeholderTextColor={theme.textFaint}
                  style={[styles.inputField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.formLabel, { color: theme.textMuted }]}>SEAT #</Text>
                <TextInput
                  value={formDraft.seatNumber}
                  onChangeText={(txt) => setFormDraft((p) => ({ ...p, seatNumber: txt }))}
                  placeholder="Seat #"
                  placeholderTextColor={theme.textFaint}
                  style={[styles.inputField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
                />
              </View>
            </View>
          )
        ) : (
          <View>
            <Text style={[styles.formLabel, { color: theme.textMuted }]}>MEETING / EXAM LINK</Text>
            <TextInput
              value={formDraft.onlineLink}
              onChangeText={(txt) => setFormDraft((p) => ({ ...p, onlineLink: txt }))}
              placeholder="Paste meeting or portal link..."
              placeholderTextColor={theme.textFaint}
              autoCapitalize="none"
              style={[styles.inputField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
            />
          </View>
        )}
      </View>
    );
  };

  /* ----------------------------------------------------------------------- */
  /* RENDER BOTTOM SHEET BODY BY MODE ('plans' | 'form' | 'detail')          */
  /* ----------------------------------------------------------------------- */
  const renderBottomSheetContent = () => {
    // MODE 1: SAVED PLANS FOR SELECTED DATE
    if (sheetMode === 'plans') {
      const dayPlans = getAllPlansForDate(selectedDate);
      const isToday = selectedDate === TODAY_ISO;

      return (
        <>
          <View style={[styles.sheetHeader, { borderBottomColor: theme.borderSubtle, flexShrink: 0 }]}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Text style={{ fontSize: isSm ? 20 : 18, fontWeight: '800', color: theme.textPrimary }}>
                  {formatFullDate(selectedDate)}
                </Text>
                {isToday && (
                  <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: theme.blue600 }}>
                    <Text style={{ fontSize: 10, fontWeight: '700', color: '#FFFFFF' }}>Today</Text>
                  </View>
                )}
              </View>
              <Text style={{ fontSize: isSm ? 14 : 12, color: theme.textMuted, marginTop: 2 }}>
                {dayPlans.length} {dayPlans.length === 1 ? 'plan' : 'plans'} scheduled for this day
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => openExportStudio({ scope: 'day', singleDay: selectedDate, template: 'schedule' })}
                accessibilityRole="button"
                accessibilityLabel="Day PDF"
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 10,
                  backgroundColor: theme.blueSoftBg,
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.blueSoftText }}>Day PDF</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={closeBottomSheet}
                accessibilityLabel="Close"
                style={[styles.iconBtnSmall, { backgroundColor: theme.bgSubtle }]}
              >
                <CloseIcon color={theme.textMuted} size={20} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView style={[{ flex: 1, minHeight: 0 }, WEB_FORM_SCROLL_STYLE]} contentContainerStyle={{ paddingHorizontal: isSm ? 24 : 20, paddingVertical: 16, gap: 12 }}>
            {dayPlans.length > 0 ? (
              dayPlans.map((p) => renderPlanCard(p, selectedDate))
            ) : (
              <Text style={{ textAlign: 'center', fontSize: 14, color: theme.textFaint, paddingVertical: 32 }}>
                No plans scheduled for this day yet.
              </Text>
            )}
          </ScrollView>

          <View style={[styles.sheetFooter, { borderTopColor: theme.borderSubtle, backgroundColor: theme.bgSurface, flexShrink: 0, paddingBottom: Math.max(14, insets.bottom) }]}>
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => openNewPlanFormForDate(selectedDate, 'task')}
              style={[styles.primarySaveBtn, { backgroundColor: theme.blue600, flexDirection: 'row', gap: 8 }]}
            >
              <PlusIcon color="#FFFFFF" size={16} strokeWidth={2.6} />
              <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>+ Add a plan for this day</Text>
            </TouchableOpacity>
          </View>
        </>
      );
    }

    // MODE 2: NEW / EDIT PLAN FORM
    if (sheetMode === 'form') {
      const isEditing = Boolean(editingPlanId);
      const cat = CATEGORIES[formCategory] || CATEGORIES.task;
      const hasPlansOnDate = getAllPlansForDate(selectedDate).length > 0;

      let saveButtonLabel = isEditing ? `Update ${cat.singular}` : `Save ${cat.singular}`;
      if (formCategory === 'task' && !isEditing) {
        const taskCount = plans.filter((p) => p.category === 'task').length;
        const remaining = Math.max(0, 10 - taskCount);
        saveButtonLabel = `Save (${remaining} free tasks remaining)`;
      }

      return (
        <>
          {/* Pinned Header + 5 Category Tabs */}
          <View style={[styles.formSheetHeader, { borderBottomColor: theme.borderSubtle, flexShrink: 0 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                {!isEditing && hasPlansOnDate && (
                  <TouchableOpacity
                    onPress={() => {
                      setSheetMode('plans');
                      setEditingPlanId(null);
                      setViewingPlanId(null);
                    }}
                    accessibilityLabel="Back to saved plans"
                    style={{ padding: 6, marginLeft: -4, borderRadius: 12 }}
                  >
                    <ChevronLeftIcon color={theme.textMuted} size={20} />
                  </TouchableOpacity>
                )}
                <View style={[styles.dateHeaderPill, { backgroundColor: theme.blueSoftBg }]}>
                  <CalendarIcon color={theme.blueSoftText} size={14} />
                  <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: theme.blueSoftText }}>
                    {formatFullDate(formDraft.date)}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={closeBottomSheet}
                accessibilityLabel="Close"
                style={[styles.iconBtnSmall, { backgroundColor: theme.bgSubtle }]}
              >
                <CloseIcon color={theme.textMuted} size={20} />
              </TouchableOpacity>
            </View>

            {/* 5 Category Pill Tabs */}
            <View style={[styles.catTabBar, { backgroundColor: theme.bgSubtle }]}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4, alignItems: 'center' }}>
                {CATEGORY_ORDER.map((catId) => {
                  const c = CATEGORIES[catId];
                  const active = catId === formCategory;
                  return (
                    <TouchableOpacity
                      key={catId}
                      activeOpacity={0.85}
                      onPress={() => handleSwitchFormTab(catId)}
                      style={[
                        styles.catTabBtn,
                        active && {
                          backgroundColor: theme.bgSurface,
                          borderWidth: 1,
                          borderColor: theme.borderDefault,
                          shadowColor: '#0F172A',
                          shadowOpacity: 0.06,
                          shadowRadius: 4,
                          shadowOffset: { width: 0, height: 1 },
                          elevation: 1,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: isSm ? 14 : 12,
                          fontWeight: '600',
                          color: active ? theme.textPrimary : theme.textMuted,
                        }}
                      >
                        {c.label}
                      </Text>
                      {catId === 'activity' && <CrownIcon color={theme.blue500} size={14} />}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          </View>

          {/* Scrollable Form Fields */}
          <View
            ref={plannerFormScrollContainerRef}
            style={styles.formScrollContainer}
            onFocus={Platform.OS === 'web' ? handlePlannerInputFocus : undefined}
          >
            <ScrollView
              ref={plannerFormScrollRef}
              testID="planner-form-scroll-view"
              style={[styles.formScrollView, WEB_FORM_SCROLL_STYLE]}
              keyboardShouldPersistTaps="handled"
              onFocus={handlePlannerInputFocus}
              onFocusCapture={handlePlannerInputFocus}
              onScroll={(event) => {
                plannerScrollOffsetRef.current = event.nativeEvent.contentOffset.y;
              }}
              scrollEventThrottle={16}
              contentContainerStyle={{
                paddingHorizontal: isSm ? 24 : 20,
                paddingTop: 16,
                paddingBottom: plannerKeyboardVisible ? 28 : Math.max(24, insets.bottom + 16),
                gap: 16,
              }}
            >
            <Text style={{ textAlign: 'center', fontSize: isSm ? 24 : 20, fontWeight: '800', color: theme.textPrimary }}>
              {isEditing ? `Edit ${cat.singular}` : `New ${cat.singular}`}
            </Text>

            {!!formError && (
              <View
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  borderRadius: 16,
                  backgroundColor: theme.roseSoftBg,
                  borderWidth: 1,
                  borderColor: theme.roseSoftBorder,
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: theme.roseSoftText }}>{formError}</Text>
              </View>
            )}

            {/* TASK FORM */}
            {formCategory === 'task' && (
              <>
                <TextInput
                  value={formDraft.title}
                  onChangeText={(txt) => setFormDraft((p) => ({ ...p, title: txt }))}
                  placeholder="Task Title"
                  placeholderTextColor={theme.textFaint}
                  style={[styles.inputField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
                />

                <View>
                  <View style={styles.fieldLabelRow}>
                    <Text style={[styles.formLabel, { color: theme.textMuted, marginBottom: 0 }]}>SUBJECT</Text>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() => openPlannerSettings({ initialSubScreen: 'subjects', fromPopup: true })}
                    >
                      <Text style={[styles.customizeLink, { color: isDark ? theme.textMuted : '#64748B' }]}>Customize</Text>
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() =>
                      setSelectPicker({
                        title: 'Subject',
                        options: subjectPickerOptions,
                        field: 'subject',
                      })
                    }
                    style={[styles.selectBtn, { backgroundColor: theme.bgInput }]}
                  >
                    <Text style={{ fontSize: 14, fontWeight: '500', color: formDraft.subject ? theme.textPrimary : theme.textFaint }}>
                      {formDraft.subject || 'Select subject'}
                    </Text>
                    <ChevronDownIcon color={theme.textFaint} size={16} />
                  </TouchableOpacity>
                </View>

                <View>
                  <Text style={[styles.formLabel, { color: theme.textMuted }]}>TYPE (OPTIONAL)</Text>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() =>
                      setSelectPicker({
                        title: 'Task Type',
                        options: [{ value: '', label: 'Task type' }, ...TASK_TYPES.map((t) => ({ value: t, label: t }))],
                        field: 'taskType',
                      })
                    }
                    style={[styles.selectBtn, { backgroundColor: theme.bgInput }]}
                  >
                    <Text style={{ fontSize: 14, fontWeight: '500', color: formDraft.taskType ? theme.textPrimary : theme.textFaint }}>
                      {formDraft.taskType || 'Task type'}
                    </Text>
                    <ChevronDownIcon color={theme.textFaint} size={16} />
                  </TouchableOpacity>
                </View>

                {renderStandardWhenSection()}

                {renderReminderSection()}

                <View>
                  <Text style={[styles.formLabel, { color: theme.textMuted }]}>DETAILS</Text>
                  <TextInput
                    value={formDraft.notes}
                    onChangeText={(txt) => setFormDraft((p) => ({ ...p, notes: txt }))}
                    placeholder="Add notes..."
                    placeholderTextColor={theme.textFaint}
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                    style={[styles.textareaField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
                  />
                </View>
              </>
            )}

            {/* CLASS FORM */}
            {formCategory === 'class' && (
              <>
                <View>
                  <Text style={[styles.formLabel, { color: theme.textMuted }]}>CLASS NAME</Text>
                  <TextInput
                    value={formDraft.title}
                    onChangeText={(txt) => setFormDraft((p) => ({ ...p, title: txt }))}
                    placeholder="Class Name"
                    placeholderTextColor={theme.textFaint}
                    style={[styles.inputField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
                  />
                </View>

                <View style={{ flexDirection: isSm ? 'row' : 'column', gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.fieldLabelRow}>
                      <Text style={[styles.formLabel, { color: theme.textMuted, marginBottom: 0 }]}>SUBJECT</Text>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={() => openPlannerSettings({ initialSubScreen: 'subjects', fromPopup: true })}
                      >
                        <Text style={[styles.customizeLink, { color: isDark ? theme.textMuted : '#64748B' }]}>Customize</Text>
                      </TouchableOpacity>
                    </View>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() =>
                        setSelectPicker({
                          title: 'Subject',
                          options: subjectPickerOptions,
                          field: 'subject',
                        })
                      }
                      style={[styles.selectBtn, { backgroundColor: theme.bgInput }]}
                    >
                      <Text style={{ fontSize: 14, fontWeight: '500', color: formDraft.subject ? theme.textPrimary : theme.textFaint }}>
                        {formDraft.subject || 'Select subject'}
                      </Text>
                      <ChevronDownIcon color={theme.textFaint} size={16} />
                    </TouchableOpacity>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.formLabel, { color: theme.textMuted }]}>TEACHER</Text>
                    <TextInput
                      value={formDraft.teacher}
                      onChangeText={(txt) => setFormDraft((p) => ({ ...p, teacher: txt }))}
                      placeholder="Teacher"
                      placeholderTextColor={theme.textFaint}
                      style={[styles.inputField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
                    />
                  </View>
                </View>

                {renderStandardWhenSection()}

                {renderReminderSection()}

                {renderWhereSection('class')}

                <View>
                  <Text style={[styles.formLabel, { color: theme.textMuted }]}>NOTES</Text>
                  <TextInput
                    value={formDraft.notes}
                    onChangeText={(txt) => setFormDraft((p) => ({ ...p, notes: txt }))}
                    placeholder="Add a reminder..."
                    placeholderTextColor={theme.textFaint}
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                    style={[styles.textareaField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
                  />
                </View>
              </>
            )}

            {/* EXAM FORM */}
            {formCategory === 'exam' && (
              <>
                <View>
                  <Text style={[styles.formLabel, { color: theme.textMuted }]}>EXAM NAME</Text>
                  <TextInput
                    value={formDraft.title}
                    onChangeText={(txt) => setFormDraft((p) => ({ ...p, title: txt }))}
                    placeholder="Exam Name"
                    placeholderTextColor={theme.textFaint}
                    style={[styles.inputField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
                  />
                </View>

                <View style={{ flexDirection: isSm ? 'row' : 'column', gap: 12 }}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.fieldLabelRow}>
                      <Text style={[styles.formLabel, { color: theme.textMuted, marginBottom: 0 }]}>SUBJECT</Text>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={() => openPlannerSettings({ initialSubScreen: 'subjects', fromPopup: true })}
                      >
                        <Text style={[styles.customizeLink, { color: isDark ? theme.textMuted : '#64748B' }]}>Customize</Text>
                      </TouchableOpacity>
                    </View>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() =>
                        setSelectPicker({
                          title: 'Subject',
                          options: subjectPickerOptions,
                          field: 'subject',
                        })
                      }
                      style={[styles.selectBtn, { backgroundColor: theme.bgInput }]}
                    >
                      <Text style={{ fontSize: 14, fontWeight: '500', color: formDraft.subject ? theme.textPrimary : theme.textFaint }}>
                        {formDraft.subject || 'Select subject'}
                      </Text>
                      <ChevronDownIcon color={theme.textFaint} size={16} />
                    </TouchableOpacity>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.formLabel, { color: theme.textMuted }]}>TYPE</Text>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      onPress={() =>
                        setSelectPicker({
                          title: 'Exam Type',
                          options: EXAM_TYPES,
                          field: 'examType',
                        })
                      }
                      style={[styles.selectBtn, { backgroundColor: theme.bgInput }]}
                    >
                      <Text style={{ fontSize: 14, fontWeight: '500', color: theme.textPrimary }}>
                        {formDraft.examType || 'Exam'}
                      </Text>
                      <ChevronDownIcon color={theme.textFaint} size={16} />
                    </TouchableOpacity>
                  </View>
                </View>

                {renderStandardWhenSection()}

                {renderReminderSection()}

                {renderWhereSection('exam')}

                <View>
                  <Text style={[styles.formLabel, { color: theme.textMuted }]}>NOTES</Text>
                  <TextInput
                    value={formDraft.notes}
                    onChangeText={(txt) => setFormDraft((p) => ({ ...p, notes: txt }))}
                    placeholder="Add notes..."
                    placeholderTextColor={theme.textFaint}
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                    style={[styles.textareaField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
                  />
                </View>
              </>
            )}

            {/* VACATION FORM */}
            {formCategory === 'vacation' && (
              <>
                <View>
                  <Text style={[styles.formLabel, { color: theme.textMuted }]}>NAME</Text>
                  <TextInput
                    value={formDraft.title}
                    onChangeText={(txt) => setFormDraft((p) => ({ ...p, title: txt }))}
                    placeholder="Vacation Name"
                    placeholderTextColor={theme.textFaint}
                    style={[styles.inputField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
                  />
                </View>

                {renderStandardWhenSection()}

                {renderReminderSection()}

                <View>
                  <Text style={[styles.formLabel, { color: theme.textMuted }]}>NOTES</Text>
                  <TextInput
                    value={formDraft.notes}
                    onChangeText={(txt) => setFormDraft((p) => ({ ...p, notes: txt }))}
                    placeholder="Vacation notes"
                    placeholderTextColor={theme.textFaint}
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                    style={[styles.textareaField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
                  />
                </View>

                <View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                    <Text style={[styles.formLabel, { color: theme.textMuted, marginBottom: 0 }]}>COVER PHOTO</Text>
                    <CrownIcon color={theme.blue500} size={14} />
                  </View>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => setCoverPhotoModalOpen(true)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      paddingHorizontal: 14,
                      paddingVertical: 12,
                      borderRadius: 12,
                      backgroundColor: theme.bgInput,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                      <View
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 8,
                          backgroundColor: theme.bgSurface,
                          borderWidth: 1,
                          borderColor: theme.borderDefault,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <PhotoIcon color={theme.textMuted} size={20} />
                      </View>
                      <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '500', color: theme.textMuted, flex: 1 }}>
                        {formCoverPhotoName || 'Add a photo'}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: theme.blueSoftText }}>Upload</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {/* ACTIVITY FORM */}
            {formCategory === 'activity' && (
              <>
                <View>
                  <Text style={[styles.formLabel, { color: theme.textMuted }]}>ACTIVITY NAME</Text>
                  <TextInput
                    value={formDraft.title}
                    onChangeText={(txt) => setFormDraft((p) => ({ ...p, title: txt }))}
                    placeholder="Activity Name"
                    placeholderTextColor={theme.textFaint}
                    style={[styles.inputField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
                  />
                </View>

                <View>
                  <Text style={[styles.formLabel, { color: theme.textMuted }]}>CATEGORY</Text>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() =>
                      setSelectPicker({
                        title: 'Activity Category',
                        options: ACTIVITY_TYPES,
                        field: 'activityType',
                      })
                    }
                    style={[styles.selectBtn, { backgroundColor: theme.bgInput }]}
                  >
                    <Text style={{ fontSize: 14, fontWeight: '500', color: theme.textPrimary }}>
                      {formDraft.activityType || 'Sports & Fitness'}
                    </Text>
                    <ChevronDownIcon color={theme.textFaint} size={16} />
                  </TouchableOpacity>
                </View>

                {renderStandardWhenSection()}

                {renderReminderSection()}

                <View>
                  <Text style={[styles.formLabel, { color: theme.textMuted }]}>NOTES</Text>
                  <TextInput
                    value={formDraft.notes}
                    onChangeText={(txt) => setFormDraft((p) => ({ ...p, notes: txt }))}
                    placeholder="Add notes..."
                    placeholderTextColor={theme.textFaint}
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                    style={[styles.textareaField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
                  />
                </View>
              </>
            )}
            {/* Final Action Section */}
            <View
              testID="planner-form-actions"
              style={{
                flexDirection: 'row',
                gap: 10,
                paddingTop: 14,
                marginTop: 4,
                borderTopWidth: 1,
                borderTopColor: theme.borderSubtle,
              }}
            >
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={handleFormSubmit}
                style={[styles.primarySaveBtn, { backgroundColor: theme.blue600, flex: 1, minWidth: 0, width: undefined, flexBasis: 0, paddingVertical: 14 }]}
              >
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>{saveButtonLabel}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={closeBottomSheet}
                style={[
                  styles.cancelOutlineBtn,
                  { flex: 1, minWidth: 0, width: undefined, flexBasis: 0, paddingVertical: 14 },
                  {
                    borderColor: theme.blue500,
                    backgroundColor: theme.bgSurface,
                  },
                ]}
              >
                <Text style={{ fontSize: 14, fontWeight: '700', color: theme.blueSoftText }}>Cancel</Text>
              </TouchableOpacity>
            </View>
            </ScrollView>
          </View>
        </>
      );
    }

    // MODE 3: PLAN DETAILS VIEW
    const plan = plans.find((p) => p.id === viewingPlanId);
    if (!plan) return null;
    const cat = CATEGORIES[plan.category] || CATEGORIES.task;
    const occurrence = getPlannerScheduleOccurrence(
      state,
      planToScheduleItem(plan),
      viewingPlanDate || selectedDate,
      TODAY_ISO
    );
    const pillBg = isDark ? cat.pillBgDark : cat.pillBgLight;
    const pillText = isDark ? cat.pillTextDark : cat.pillTextLight;

    const plannedMinutes = occurrence.plannedSeconds !== null
      ? Math.round(occurrence.plannedSeconds / 60)
      : typeof plan.durationMinutes === 'number' && Number.isFinite(plan.durationMinutes)
        ? Math.round(plan.durationMinutes)
        : null;
    const durationValue = plannedMinutes !== null ? `${plannedMinutes} min` : (plan.duration || 'Not set');
    const actualFocusedDisplay = formatFocusedTime(occurrence.actualSeconds);
    const plannedDisplay = occurrence.plannedSeconds !== null && occurrence.plannedSeconds > 0
      ? formatFocusedTime(occurrence.plannedSeconds)
      : plannedMinutes !== null && plannedMinutes > 0
        ? `${plannedMinutes}m`
        : null;
    const focusedPercentage = occurrence.progressPercent;
    const focusProgressValue = plannedDisplay
      ? `${actualFocusedDisplay} focused / ${plannedDisplay} planned · ${focusedPercentage}%`
      : `${actualFocusedDisplay} focused / Not set planned · 0%`;

    const rows = [];
    rows.push({ label: 'Date', value: formatFullDate(occurrence.date) });
    if (plan.category === 'vacation' && plan.endDate && plan.endDate !== plan.date) {
      rows.push({ label: 'End Date', value: formatFullDate(plan.endDate) });
    }
    rows.push({ label: 'Time', value: getTimeRangeDisplay(plan) });
    rows.push({ label: 'Schedule', value: getRecurrenceSummary(plan) });
    if (plan.dateRangeMode === 'term' && plan.termName) rows.push({ label: 'Date Range', value: plan.termName });
    if (plan.dateRangeMode === 'manual' && plan.rangeFrom && plan.rangeUntil) {
      rows.push({
        label: 'Date Range',
        value: `${formatCompactDate(plan.rangeFrom)} – ${formatCompactDate(plan.rangeUntil)}`,
      });
    }
    if (plan.subject) rows.push({ label: 'Subject', value: plan.subject });
    if (plan.taskType) rows.push({ label: 'Task Type', value: plan.taskType });
    if (plan.examType) rows.push({ label: 'Exam Type', value: plan.examType });
    if (plan.category !== 'vacation') {
      rows.push({ label: 'Duration', value: durationValue });
    }
    if (plan.activityType) rows.push({ label: 'Category', value: plan.activityType });
    if (plan.teacher || plan.instructor) rows.push({ label: 'Teacher', value: plan.teacher || plan.instructor });
    if (plan.whereMode) rows.push({ label: 'Mode', value: plan.whereMode === 'online' ? 'Online' : 'In Person' });
    if (plan.location) rows.push({ label: 'Location', value: plan.location });
    if (plan.seatNumber) rows.push({ label: 'Seat #', value: plan.seatNumber });
    if (plan.coverPhotoName) rows.push({ label: 'Cover Photo', value: plan.coverPhotoName });
    if (plan.reminder && plan.reminder !== 'Not set') rows.push({ label: 'Reminder', value: plan.reminder });

    return (
      <>
        <View style={[styles.sheetHeader, { borderBottomColor: theme.borderSubtle, alignItems: 'center', flexShrink: 0 }]}>
          <TouchableOpacity
            onPress={() => {
              setSheetMode('plans');
              setEditingPlanId(null);
              setViewingPlanId(null);
            }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
          >
            <ChevronLeftIcon color={theme.textSecondary} size={18} />
            <Text style={{ fontSize: 14, fontWeight: '600', color: theme.textSecondary }}>Back</Text>
          </TouchableOpacity>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() =>
                openExportStudio({
                  scope: 'day',
                  singleDay: viewingPlanDate || plan.date,
                  template: 'cards',
                })
              }
              accessibilityRole="button"
              accessibilityLabel="Detail Card PDF"
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 10,
                backgroundColor: theme.blueSoftBg,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: theme.blueSoftText }}>Detail Card PDF</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={closeBottomSheet}
              accessibilityLabel="Close"
              style={[styles.iconBtnSmall, { backgroundColor: theme.bgSubtle }]}
            >
              <CloseIcon color={theme.textMuted} size={20} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView style={[{ flex: 1, minHeight: 0 }, WEB_FORM_SCROLL_STYLE]} contentContainerStyle={{ paddingHorizontal: isSm ? 24 : 20, paddingVertical: 20, gap: 20 }}>
          <View>
            <View style={[styles.detailCatPill, { backgroundColor: pillBg }]}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: cat.dotBg }} />
              <Text style={{ fontSize: 12, fontWeight: '700', color: pillText }}>{cat.singular}</Text>
            </View>
            <Text style={{ fontSize: isSm ? 24 : 20, fontWeight: '800', color: theme.textPrimary, marginTop: 10 }}>
              {plan.title}
            </Text>
          </View>

          <View
            style={{
              borderRadius: 16,
              borderWidth: 1,
              borderColor: theme.borderDefault,
              backgroundColor: theme.bgDetailRows,
              overflow: 'hidden',
            }}
          >
            {rows.map((r, idx) => (
              <View
                key={`${r.label}_${idx}`}
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                  borderTopWidth: idx === 0 ? 0 : 1,
                  borderTopColor: theme.borderSubtle,
                }}
              >
                <Text style={{ fontSize: 14, fontWeight: '500', color: theme.textMuted }}>{r.label}</Text>
                <Text style={{ fontSize: 14, fontWeight: '600', color: theme.textPrimary, textAlign: 'right', flexShrink: 1 }}>
                  {r.value}
                </Text>
              </View>
            ))}
          </View>

          {plan.category !== 'vacation' && (
            <View
              style={{
                borderRadius: 16,
                borderWidth: 1,
                borderColor: theme.borderDefault,
                backgroundColor: theme.bgDetailRows,
                padding: 16,
                gap: 10,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textMuted, letterSpacing: 0.5 }}>
                  Progress
                </Text>
                <Text style={{ fontSize: 13, fontWeight: '700', color: focusedPercentage >= 100 ? theme.emerald600 : theme.blueSoftText }}>
                  {focusedPercentage}%
                </Text>
              </View>
              <View style={{ height: 8, borderRadius: 999, backgroundColor: theme.bgSubtle, overflow: 'hidden' }}>
                <View
                  style={{
                    height: '100%',
                    width: `${Math.min(100, Math.max(0, focusedPercentage))}%`,
                    borderRadius: 999,
                    backgroundColor: focusedPercentage >= 100 ? theme.emerald500 : theme.blue600,
                  }}
                />
              </View>
              <Text style={{ fontSize: 13, fontWeight: '600', color: theme.textSecondary }}>
                {focusProgressValue}
              </Text>
            </View>
          )}

          {!!plan.notes && (
            <View>
              <Text style={[styles.formLabel, { color: theme.textFaint }]}>NOTES</Text>
              <View style={{ padding: 16, borderRadius: 16, backgroundColor: theme.bgNotesBox }}>
                <Text style={{ fontSize: 14, color: theme.textBody, lineHeight: 22 }}>{plan.notes}</Text>
              </View>
            </View>
          )}
          {occurrence.status !== 'completed' && (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={() => openFocusForPlan(plan, occurrence.date)}
                style={[styles.primarySaveBtn, { flex: 1, minWidth: 0, minHeight: 50, backgroundColor: theme.blue600 }]}
              >
                <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>
                  {occurrence.status === 'missed' ? 'Complete This' : occurrence.actualSeconds > 0 ? 'Continue' : 'Start Focus'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => markPlanCompleted(plan, occurrence.date)}
                style={[styles.primarySaveBtn, { flex: 1, minWidth: 0, minHeight: 50, backgroundColor: theme.bgSubtle }]}
              >
                <Text style={{ fontSize: 14, fontWeight: '700', color: theme.textSecondary }}>Mark as Completed</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>

        <View style={[styles.sheetFooter, { borderTopColor: theme.borderSubtle, backgroundColor: theme.bgSurface, flexShrink: 0, flexDirection: 'row', gap: 12, paddingBottom: Math.max(14, insets.bottom) }]}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setPendingDeleteId(plan.id)}
            style={{
              flex: 1,
              paddingVertical: 12,
              borderRadius: 16,
              alignItems: 'center',
              backgroundColor: theme.roseSoftBg,
            }}
          >
            <Text style={{ fontSize: 14, fontWeight: '600', color: theme.roseSoftText }}>Delete</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => openEditPlanForm(plan.id, occurrence.date)}
            style={{
              flex: 1,
              paddingVertical: 12,
              borderRadius: 16,
              alignItems: 'center',
              backgroundColor: theme.blue600,
            }}
          >
            <Text style={{ fontSize: 14, fontWeight: '600', color: '#FFFFFF' }}>Edit Plan</Text>
          </TouchableOpacity>
        </View>
      </>
    );
  };

  /* ----------------------------------------------------------------------- */
  /* DELETE TARGET PLAN REFERENCE                                            */
  /* ----------------------------------------------------------------------- */
  const pendingDeletePlan = pendingDeleteId ? plans.find((p) => p.id === pendingDeleteId) : null;

  /* ----------------------------------------------------------------------- */
  /* MAIN RENDER                                                             */
  /* ----------------------------------------------------------------------- */
  return (
    <Shell
      active="StudyPlanner"
      title=""
      scroll={false}
      contentPadding={0}
      preferCollapsedSidebar={isMd}
      customHeader={studyPlannerHeader}
      hideBottomNav
    >
      <View style={[styles.root, { backgroundColor: theme.bgBody }]}>
      {plannerRecoveredCount > 0 && plannerRecoveryCount === 0 && (
        <SSDSSurface
          variant="outlined"
          accessibilityRole="alert"
          style={{
            marginHorizontal: 12,
            marginTop: 10,
            padding: 14,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: theme.bluePillBorder,
            backgroundColor: theme.blueSoftBg,
          }}
        >
          <SSDSText variant="CardTitle" style={{ color: theme.textPrimary, fontWeight: '700' }}>Planner entries recovered</SSDSText>
          <SSDSText variant="BodySecondary" style={{ color: theme.textBody, marginTop: 4 }}>
            {plannerRecoveredCount} saved {plannerRecoveredCount === 1 ? 'entry was' : 'entries were'} automatically restored to your schedule. 0 entries need manual review.
          </SSDSText>
          {dismissPlannerRecoveredNotice ? (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={dismissPlannerRecoveredNotice}
              style={{ alignSelf: 'flex-start', marginTop: 8 }}
            >
              <Text style={{ color: theme.blue600, fontWeight: '700' }}>Dismiss</Text>
            </TouchableOpacity>
          ) : null}
        </SSDSSurface>
      )}
      {plannerRecoveryCount > 0 && (
        <View
          accessibilityRole="alert"
          style={{
            marginHorizontal: 12,
            marginTop: 10,
            padding: 14,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: isDark ? '#92400E' : '#FDE68A',
            backgroundColor: isDark ? '#422006' : '#FEF3C7',
          }}
        >
          <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>Some planner entries need review</Text>
          <Text style={{ color: theme.textBody, marginTop: 4 }}>
            {plannerRecoveredCount > 0
              ? `${plannerRecoveredCount} ${plannerRecoveredCount === 1 ? 'entry was' : 'entries were'} automatically recovered. `
              : ''}
            {plannerRecoveryCount} saved {plannerRecoveryCount === 1 ? 'entry needs' : 'entries need'} manual review and {plannerRecoveryCount === 1 ? 'is' : 'are'} safely preserved in recovery storage.
          </Text>
          <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 4 }}>
            Your valid entries are available below. Inspect any preserved entry to fix missing or unreadable details without losing your original data.
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 10 }}>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => {
                setEditingRecoveryEntry(null);
                setRecoveryDraftError('');
                setRecoveryModalOpen(true);
              }}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: 10,
                backgroundColor: theme.blue600,
              }}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>
                Review entries ({plannerRecoveryCount})
              </Text>
            </TouchableOpacity>
            {retryPlannerRecovery ? (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={retryPlannerRecovery}
                style={{ paddingVertical: 7 }}
              >
                <Text style={{ color: theme.blue600, fontWeight: '700', fontSize: 12 }}>
                  Retry auto-recovery
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      )}
      {/* =================================================================== */}
      {/* MAIN SCROLLABLE PLANNER CONTENT                                     */}
      {/* =================================================================== */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.mainScrollContent,
          {
            paddingTop: isSm ? 16 : 12,
            paddingHorizontal: isSm ? 24 : 12,
            paddingBottom: isMd ? 40 : 28,
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ width: '100%', maxWidth: isMd ? 1200 : 780, alignSelf: 'center' }}>
          {/* Centered Calendar / List View Selector (hidden on 840dp+ where both show side-by-side) */}
          {!isMd ? (
          <View
            testID="planner-view-switcher-container"
            style={{
              marginBottom: isSm ? 16 : 12,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              testID="planner-view-switcher"
              style={[
                styles.viewSwitcherTrack,
                {
                  width: '100%',
                  maxWidth: isMd ? 340 : 300,
                  alignSelf: 'center',
                  backgroundColor: theme.bgSwitcher,
                  borderColor: theme.bgSwitcherBorder,
                },
              ]}
            >
              <TouchableOpacity
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityState={{ selected: viewMode === 'calendar' }}
                onPress={() => setViewMode('calendar')}
                style={[
                  styles.viewSwitchBtn,
                  viewMode === 'calendar' && {
                    backgroundColor: theme.bgSurface,
                    shadowColor: '#0F172A',
                    shadowOpacity: 0.06,
                    shadowRadius: 4,
                    shadowOffset: { width: 0, height: 1 },
                    elevation: 1,
                  },
                ]}
              >
                <CalendarIcon color={viewMode === 'calendar' ? theme.blueSoftText : theme.textSecondary} size={16} />
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: '600',
                    color: viewMode === 'calendar' ? theme.blueSoftText : theme.textSecondary,
                  }}
                >
                  Calendar
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityState={{ selected: viewMode === 'list' }}
                onPress={() => setViewMode('list')}
                style={[
                  styles.viewSwitchBtn,
                  viewMode === 'list' && {
                    backgroundColor: theme.bgSurface,
                    shadowColor: '#0F172A',
                    shadowOpacity: 0.06,
                    shadowRadius: 4,
                    shadowOffset: { width: 0, height: 1 },
                    elevation: 1,
                  },
                ]}
              >
                <ListIcon color={viewMode === 'list' ? theme.blueSoftText : theme.textSecondary} size={16} />
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: '600',
                    color: viewMode === 'list' ? theme.blueSoftText : theme.textSecondary,
                  }}
                >
                  List
                </Text>
              </TouchableOpacity>
            </View>
          </View>
          ) : null}

          {(() => {
            const calendarNode = (
            <View
              style={[
                styles.calendarCard,
                {
                  backgroundColor: theme.bgSurface,
                  borderColor: theme.borderDefault,
                },
              ]}
            >
              {/* Calendar Toolbar */}
              <View
                style={[
                  styles.calendarToolbar,
                  {
                    paddingHorizontal: isSm ? 24 : 16,
                    borderBottomColor: theme.borderSubtle,
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: isSm ? 8 : 6, flexShrink: 1 }}>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => {
                      if (!monthPickerOpen) setPickerYear(currentYear);
                      setMonthPickerOpen((v) => !v);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      paddingHorizontal: isSm ? 12 : 10,
                      paddingVertical: 6,
                      marginLeft: -8,
                      borderRadius: 16,
                    }}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: isSm ? 24 : 16,
                        fontWeight: '700',
                        letterSpacing: -0.3,
                        color: theme.textPrimary,
                      }}
                    >
                      {MONTH_NAMES[currentMonth]} {currentYear}
                    </Text>
                    <ChevronDownIcon color={theme.textFaint} size={16} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => {
                      const now = new Date();
                      setCurrentYear(now.getFullYear());
                      setCurrentMonth(now.getMonth());
                      setSelectedDate(TODAY_ISO);
                      setMonthPickerOpen(false);
                      showToast('Jumped to Today');
                    }}
                    style={{
                      paddingHorizontal: isSm ? 12 : 10,
                      paddingVertical: 6,
                      borderRadius: 12,
                      backgroundColor: theme.blueSoftBg,
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '600', color: theme.blueSoftText }}>Today</Text>
                  </TouchableOpacity>
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: isSm ? 8 : 6 }}>
                  {isSm && (
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => openNewPlanFormForDate(selectedDate, 'task')}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                        borderRadius: 12,
                        backgroundColor: theme.blue600,
                        marginRight: 4,
                      }}
                    >
                      <PlusIcon color="#FFFFFF" size={16} />
                      <Text style={{ fontSize: 12, fontWeight: '600', color: '#FFFFFF' }}>Add Plan</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => stepMonth(-1)}
                    accessibilityLabel="Previous month"
                    style={[
                      styles.navSquareBtn,
                      {
                        width: isSm ? 40 : 36,
                        height: isSm ? 40 : 36,
                        borderColor: theme.borderDefault,
                      },
                    ]}
                  >
                    <ChevronLeftIcon color={theme.textSecondary} size={20} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => stepMonth(1)}
                    accessibilityLabel="Next month"
                    style={[
                      styles.navSquareBtn,
                      {
                        width: isSm ? 40 : 36,
                        height: isSm ? 40 : 36,
                        borderColor: theme.borderDefault,
                      },
                    ]}
                  >
                    <ChevronRightIcon color={theme.textSecondary} size={20} />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Inline Month / Year Picker Popover */}
              {monthPickerOpen && (
                <View
                  style={[
                    styles.monthPopover,
                    {
                      width: isSm ? 320 : 288,
                      backgroundColor: theme.bgSurface,
                      borderColor: theme.borderStrong,
                    },
                  ]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                    <TouchableOpacity
                      onPress={() => setPickerYear((y) => y - 1)}
                      style={{ padding: 6, borderRadius: 8 }}
                    >
                      <ChevronLeftIcon color={theme.textSecondary} size={16} />
                    </TouchableOpacity>
                    <Text style={{ fontSize: 16, fontWeight: '700', color: theme.textPrimary }}>{pickerYear}</Text>
                    <TouchableOpacity
                      onPress={() => setPickerYear((y) => y + 1)}
                      style={{ padding: 6, borderRadius: 8 }}
                    >
                      <ChevronRightIcon color={theme.textSecondary} size={16} />
                    </TouchableOpacity>
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {SHORT_MONTHS.map((label, idx) => {
                      const isCurrent = pickerYear === currentYear && idx === currentMonth;
                      return (
                        <TouchableOpacity
                          key={label}
                          activeOpacity={0.8}
                          onPress={() => {
                            setCurrentYear(pickerYear);
                            setCurrentMonth(idx);
                            setMonthPickerOpen(false);
                          }}
                          style={{
                            width: '31%',
                            paddingVertical: 8,
                            borderRadius: 12,
                            alignItems: 'center',
                            backgroundColor: isCurrent ? theme.blue600 : 'transparent',
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: '600',
                              color: isCurrent ? '#FFFFFF' : theme.textBody,
                            }}
                          >
                            {label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Weekday Headers (Sunday to Saturday) */}
              <View
                style={[
                  styles.weekdayHeaderBar,
                  {
                    paddingHorizontal: isSm ? 16 : 8,
                    borderBottomColor: theme.borderSubtle,
                  },
                ]}
              >
                {WEEKDAY_SHORT.map((dayLabel, idx) => (
                  <Text
                    key={dayLabel}
                    style={{
                      width: '14.285%',
                      textAlign: 'center',
                      fontSize: isSm ? 12 : 11,
                      fontWeight: '700',
                      letterSpacing: 0.6,
                      textTransform: 'uppercase',
                      color: idx === 0 ? theme.textSundayHeader : theme.textFaint,
                    }}
                  >
                    {dayLabel}
                  </Text>
                ))}
              </View>

              {/* Monthly Date Grid */}
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  padding: isSm ? 12 : 6,
                }}
              >
                {calendarCells.map((cell) => {
                  const cellGap = isSm ? 4 : 2;
                  let cellBg = theme.bgSurface;
                  let cellBorder = theme.borderSubtle;
                  if (!cell.isCurrentMonth) {
                    cellBg = theme.bgOtherMonthCell;
                    cellBorder = 'transparent';
                  } else if (cell.isSelected) {
                    cellBg = theme.bgSelectedCell;
                    cellBorder = theme.borderSelectedCell;
                  } else if (cell.isToday) {
                    cellBg = theme.bgTodayCell;
                    cellBorder = theme.borderTodayCell;
                  }

                  let numBg = 'transparent';
                  let numColor = theme.textBody;
                  if (cell.isToday) {
                    numBg = theme.blue600;
                    numColor = '#FFFFFF';
                  } else if (cell.isSelected) {
                    numBg = theme.blueSelectedNumBg;
                    numColor = theme.blueSelectedNumText;
                  } else if (cell.isSunday && cell.isCurrentMonth) {
                    numColor = theme.textSundayNum;
                  }

                  const mobileVisible = cell.dayPlans.slice(0, 3);
                  const mobileExtra = cell.dayPlans.length - 3;
                  const desktopVisible = cell.dayPlans.slice(0, 2);
                  const desktopExtra = cell.dayPlans.length - 2;

                  return (
                    <View key={cell.iso} style={{ width: '14.2857%', padding: cellGap }}>
                      <TouchableOpacity
                        activeOpacity={0.78}
                        onPress={() => handleDateSelected(cell.iso)}
                        accessibilityLabel={`${formatFullDate(cell.iso)}, ${cell.dayPlans.length} plans`}
                        style={[
                          styles.calCell,
                          {
                            minHeight: isMd ? 116 : isSm ? 104 : 70,
                            padding: isSm ? 10 : 6,
                            backgroundColor: cellBg,
                            borderColor: cellBorder,
                            borderWidth: cell.isSelected ? 1.5 : 1,
                            opacity: cell.isCurrentMonth ? 1 : 0.45,
                          },
                        ]}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                          <View
                            style={{
                              width: isSm ? 28 : 24,
                              height: isSm ? 28 : 24,
                              borderRadius: 999,
                              alignItems: 'center',
                              justifyContent: 'center',
                              backgroundColor: numBg,
                            }}
                          >
                            <Text style={{ fontSize: isSm ? 14 : 12, fontWeight: '700', color: numColor }}>
                              {cell.dayNumber}
                            </Text>
                          </View>
                          {isMd && cell.dayPlans.length > 0 && (
                            <Text style={{ fontSize: 10, fontWeight: '600', color: theme.textFaint }}>
                              {cell.dayPlans.length}
                            </Text>
                          )}
                        </View>

                        {cell.dayPlans.length > 0 && !isSm && (
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginTop: 'auto', paddingTop: 4 }}>
                            {mobileVisible.map((p) => {
                              const c = CATEGORIES[p.category] || CATEGORIES.task;
                              return <View key={p.id} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.dotBg }} />;
                            })}
                            {mobileExtra > 0 && (
                              <Text style={{ fontSize: 9, fontWeight: '800', color: theme.textMuted }}>
                                +{mobileExtra}
                              </Text>
                            )}
                          </View>
                        )}

                        {cell.dayPlans.length > 0 && isSm && (
                          <View style={{ gap: 4, marginTop: 6, width: '100%' }}>
                            {desktopVisible.map((p) => {
                              const c = CATEGORIES[p.category] || CATEGORIES.task;
                              return (
                                <View
                                  key={p.id}
                                  style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 4,
                                    paddingHorizontal: 6,
                                    paddingVertical: 2,
                                    borderRadius: 6,
                                    backgroundColor: isDark ? c.pillBgDark : c.pillBgLight,
                                  }}
                                >
                                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.dotBg }} />
                                  <Text
                                    numberOfLines={1}
                                    style={{
                                      fontSize: 10,
                                      fontWeight: '600',
                                      color: isDark ? c.pillTextDark : c.pillTextLight,
                                      flexShrink: 1,
                                    }}
                                  >
                                    {p.title}
                                  </Text>
                                </View>
                              );
                            })}
                            {desktopExtra > 0 && (
                              <Text style={{ fontSize: 10, fontWeight: '700', color: theme.textMuted, paddingLeft: 4 }}>
                                +{desktopExtra} more
                              </Text>
                            )}
                          </View>
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </View>

              {/* Category Color Legend & Hint Footer */}
              <View
                style={[
                  styles.legendFooter,
                  {
                    paddingHorizontal: isSm ? 24 : 16,
                    backgroundColor: theme.bgMuted,
                    borderTopColor: theme.borderSubtle,
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, rowGap: 6 }}>
                  {CATEGORY_ORDER.map((id) => (
                    <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: CATEGORIES[id].dotBg }} />
                      <Text style={{ fontSize: 12, fontWeight: '500', color: theme.textSecondary }}>
                        {CATEGORIES[id].label}
                      </Text>
                    </View>
                  ))}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <Text style={{ fontSize: isSm ? 12 : 11, color: theme.textFaint }}>
                    Tap any date to view or add plans
                  </Text>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => openExportStudio({ scope: 'month', template: 'calendar', openPreview: true })}
                    accessibilityRole="button"
                    accessibilityLabel="Share Month PDF"
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 10,
                      backgroundColor: theme.blueSoftBg,
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', color: theme.blueSoftText }}>
                      Share Month PDF
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
            );

            const listNode = (
            <View style={{ gap: 16 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {([
                  ['completed', 'Completed'],
                  ['missed', 'Missed'],
                  ['upcoming', 'Upcoming'],
                ] as const).map(([status, label]) => {
                  const active = scheduleStatusFilter === status;
                  return (
                    <TouchableOpacity
                      key={status}
                      activeOpacity={0.85}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => setScheduleStatusFilter(status)}
                      style={{
                        flex: 1,
                        minHeight: 38,
                        alignItems: 'center',
                        justifyContent: 'center',
                        paddingHorizontal: 8,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: active ? theme.blue600 : theme.borderDefault,
                        backgroundColor: active ? theme.blueSoftBg : theme.bgSurface,
                      }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '700', color: active ? theme.blueSoftText : theme.textMuted }}>
                        {label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <View
                style={[
                  styles.calendarCard,
                  {
                    backgroundColor: theme.bgSurface,
                    borderColor: theme.borderDefault,
                    paddingHorizontal: isSm ? 24 : 16,
                    paddingVertical: 16,
                    gap: 12,
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: isSm ? 12 : 8 }}>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: isSm ? 20 : 17,
                      fontWeight: '700',
                      color: theme.textPrimary,
                      flexShrink: 1,
                    }}
                  >
                    {MONTH_NAMES[currentMonth]} {currentYear}
                  </Text>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: isSm ? 8 : 6, flexShrink: 0 }}>
                    <TouchableOpacity
                      onPress={() => stepMonth(-1)}
                      accessibilityLabel="Previous month"
                      style={[styles.smallSquareBtn, { borderColor: theme.borderStrong }]}
                    >
                      <ChevronLeftIcon color={theme.textSecondary} size={16} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => stepMonth(1)}
                      accessibilityLabel="Next month"
                      style={[styles.smallSquareBtn, { borderColor: theme.borderStrong }]}
                    >
                      <ChevronRightIcon color={theme.textSecondary} size={16} />
                    </TouchableOpacity>
                  </View>

                  <View
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: theme.bgSubtle,
                      flexShrink: 0,
                    }}
                  >
                    <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: theme.textSecondary }}>
                      {listMonthData.totalOccurrences} {listMonthData.totalOccurrences === 1 ? 'plan' : 'plans'}
                    </Text>
                  </View>
                </View>

                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 12,
                    backgroundColor: theme.bgMuted,
                    borderWidth: 1,
                    borderColor: theme.borderSubtle,
                  }}
                >
                  <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: theme.textSecondary, flex: 1 }}>
                    Export filtered {scheduleStatusFilter} plans
                  </Text>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => openExportStudio({ scope: 'current', template: 'schedule', openPreview: true })}
                    accessibilityRole="button"
                    accessibilityLabel="Export List PDF"
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 9,
                      backgroundColor: theme.blueSoftBg,
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', color: theme.blueSoftText }}>
                      Export List PDF
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Category Filter Chips */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 2 }}>
                  {[{ id: 'all', label: 'All' }, ...CATEGORY_ORDER.map((id) => ({ id, label: CATEGORIES[id].label }))].map((f) => {
                    const active = listFilter === f.id;
                    return (
                      <TouchableOpacity
                        key={f.id}
                        activeOpacity={0.8}
                        onPress={() => setListFilter(f.id)}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 6,
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 999,
                          backgroundColor: active ? theme.chipActiveBg : theme.bgSubtle,
                        }}
                      >
                        {f.id !== 'all' && (
                          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: CATEGORIES[f.id].dotBg }} />
                        )}
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '600',
                            color: active ? theme.chipActiveText : theme.textSecondary,
                          }}
                        >
                          {f.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Chronological Plans List */}
              {listMonthData.groupedDays.length === 0 ? (
                <View
                  style={[
                    styles.calendarCard,
                    {
                      backgroundColor: theme.bgSurface,
                      borderColor: theme.borderDefault,
                      padding: 40,
                      alignItems: 'center',
                    },
                  ]}
                >
                  <View
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 16,
                      backgroundColor: theme.blueSoftBg,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: 12,
                    }}
                  >
                    <CalendarIcon color={theme.blue500} size={28} strokeWidth={1.8} />
                  </View>
                  <Text style={{ fontSize: 16, fontWeight: '700', color: theme.textPrimary }}>
                    No plans in {MONTH_NAMES[currentMonth]}
                  </Text>
                  <Text style={{ fontSize: 14, color: theme.textMuted, marginTop: 4, textAlign: 'center', maxWidth: 300 }}>
                    Tap "Add Plan" or pick any date on the calendar to schedule tasks, classes, exams, or activities.
                  </Text>
                  <TouchableOpacity
                    accessibilityRole="button"
                    onPress={() => openNewPlanFormForDate(selectedDate, 'task')}
                    style={[styles.primarySaveBtn, { backgroundColor: theme.blue600, marginTop: 16 }]}
                  >
                    <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>Add Plan</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={{ gap: 12 }}>
                  {listMonthData.groupedDays.map((group) => {
                    const isToday = group.iso === TODAY_ISO;
                    return (
                      <View
                        key={group.iso}
                        style={[
                          styles.calendarCard,
                          {
                            backgroundColor: theme.bgSurface,
                            borderColor: theme.borderDefault,
                          },
                        ]}
                      >
                        <View
                          style={{
                            paddingHorizontal: isSm ? 20 : 16,
                            paddingVertical: 12,
                            backgroundColor: theme.bgMuted,
                            borderBottomWidth: 1,
                            borderBottomColor: theme.borderSubtle,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Text style={{ fontSize: 14, fontWeight: '700', color: theme.textPrimary }}>
                              {formatFullDate(group.iso)}
                            </Text>
                            {isToday && (
                              <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: theme.blue600 }}>
                                <Text style={{ fontSize: 10, fontWeight: '700', color: '#FFFFFF' }}>Today</Text>
                              </View>
                            )}
                          </View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                            <TouchableOpacity
                              activeOpacity={0.8}
                              onPress={() => openExportStudio({ scope: 'day', singleDay: group.iso, template: 'schedule' })}
                              accessibilityRole="button"
                              accessibilityLabel="Export day PDF"
                              style={{
                                paddingHorizontal: 8,
                                paddingVertical: 3,
                                borderRadius: 8,
                                backgroundColor: theme.blueSoftBg,
                              }}
                            >
                              <Text style={{ fontSize: 11, fontWeight: '700', color: theme.blueSoftText }}>PDF</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => openNewPlanFormForDate(group.iso, 'task')}>
                              <Text style={{ fontSize: 12, fontWeight: '600', color: theme.blueSoftText }}>+ Add</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                        <View style={{ padding: isSm ? 16 : 12, gap: 10 }}>
                          {group.plans.map((plan) => renderPlanCard(plan, group.iso))}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
            );

            if (isMd) {
              return (
                <SplitView
                  testID="planner-split-view"
                  splitAt="expanded"
                  leftWidth={isLarge ? 420 : 360}
                  minLeftWidth={320}
                  maxLeftWidth={440}
                  showDivider={false}
                  gap={gutter}
                  leftPane={calendarNode}
                  rightPane={listNode}
                />
              );
            }

            return viewMode === 'calendar' ? calendarNode : listNode;
          })()}
        </View>
      </ScrollView>

      {/* =================================================================== */}
      {/* ROUNDED-TOP BOTTOM SHEET MODAL                                      */}
      {/* =================================================================== */}
      <Modal
        visible={sheetMounted}
        transparent
        statusBarTranslucent
        animationType="none"
        onRequestClose={() => {
          if (plannerSettingsOpen && plannerSettingsFromPopup) {
            closePlannerSettings();
            return;
          }
          closeBottomSheet();
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <View
            ref={sheetContainerRef}
            testID="planner-sheet-backdrop"
            style={[
              {
                flex: 1,
                justifyContent: 'flex-end',
                alignItems: 'center',
                paddingTop: insets.top,
                paddingBottom: Platform.OS === 'android' ? androidSheetKeyboardOverlap : 0,
              },
              Platform.OS === 'web' && [
                { paddingBottom: webKeyboardInset },
                WEB_KEYBOARD_WRAPPER_TRANSITION,
              ],
            ]}
          >
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: theme.backdrop, opacity: sheetBackdropOpacity },
              ]}
            >
              <Pressable style={StyleSheet.absoluteFill} onPress={closeBottomSheet} />
            </Animated.View>

            <Animated.View
              testID="planner-bottom-sheet"
              style={[
                styles.bottomSheetPanel,
                Platform.OS === 'web'
                  ? [
                      {
                        height: webViewportHeight
                          ? Math.round(webViewportHeight * (plannerKeyboardVisible ? 0.96 : 0.9))
                          : '90%',
                        maxHeight: webViewportHeight
                          ? Math.round(webViewportHeight * (plannerKeyboardVisible ? 0.96 : 0.9))
                          : ('90dvh' as any),
                      },
                      WEB_SHEET_PANEL_TRANSITION,
                    ]
                  : (() => {
                      const availableNativeSheetHeight = Math.max(
                        260,
                        height - insets.top - (Platform.OS === 'android' ? androidSheetKeyboardOverlap : 0),
                      );
                      return {
                        height: Math.round(availableNativeSheetHeight * (isShortViewport ? 0.94 : 0.9)),
                        maxHeight: Math.round(availableNativeSheetHeight * (isShortViewport ? 0.94 : 0.92)),
                      };
                    })(),
                {
                  backgroundColor: theme.bgSurface,
                  borderTopColor: theme.borderDefault,
                  transform: [{ translateY: sheetTranslateY }],
                },
              ]}
            >
            {/* Drag Handle Pill */}
            <View style={{ paddingTop: 12, paddingBottom: 4, alignItems: 'center', flexShrink: 0 }}>
              <View style={{ width: 44, height: 6, borderRadius: 999, backgroundColor: theme.dragHandle }} />
            </View>

            {renderBottomSheetContent()}

            {plannerSettingsOpen && plannerSettingsFromPopup && (
              <View style={[StyleSheet.absoluteFill, { zIndex: 40 }]}>
                <PlannerSettingsView
                  activeSubScreen={plannerSettingsSubScreen}
                  onChangeSubScreen={setPlannerSettingsSubScreen}
                  openedFromPopup
                  onClose={closePlannerSettings}
                  subjects={plannerSubjects}
                  onAddSubject={handleAddSubject}
                  onDeleteSubject={handleDeleteSubject}
                  timeframes={plannerTimeframes}
                  onCreateTimeframe={handleCreateTimeframe}
                  onUpdateTimeframe={handleUpdateTimeframe}
                  onDeleteTimeframe={handleDeleteTimeframe}
                  defaultReminder={defaultReminder}
                  onChangeDefaultReminder={handleChangeDefaultReminder}
                  isDark={isDark}
                />
              </View>
            )}
          </Animated.View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={plannerSettingsOpen && !plannerSettingsFromPopup}
        animationType="slide"
        onRequestClose={() => {
          if (plannerSettingsSubScreen !== 'menu') {
            setPlannerSettingsSubScreen('menu');
          } else {
            closePlannerSettings();
          }
        }}
      >
        <PlannerSettingsView
          activeSubScreen={plannerSettingsSubScreen}
          onChangeSubScreen={setPlannerSettingsSubScreen}
          openedFromPopup={false}
          onClose={closePlannerSettings}
          subjects={plannerSubjects}
          onAddSubject={handleAddSubject}
          onDeleteSubject={handleDeleteSubject}
          timeframes={plannerTimeframes}
          onCreateTimeframe={handleCreateTimeframe}
          onUpdateTimeframe={handleUpdateTimeframe}
          onDeleteTimeframe={handleDeleteTimeframe}
          defaultReminder={defaultReminder}
          onChangeDefaultReminder={handleChangeDefaultReminder}
          isDark={isDark}
        />
      </Modal>

      <ReminderVerticalPopup
        visible={reminderPopupVisible}
        selectedOption={formDraft.reminder || 'Not set'}
        onSelect={(option) => setFormDraft((p) => ({ ...p, reminder: option }))}
        onClose={() => setReminderPopupVisible(false)}
        isDark={isDark}
      />

      {/* =================================================================== */}
      {/* CUSTOM DELETE CONFIRMATION MODAL                                    */}
      {/* =================================================================== */}
      <Modal
        visible={Boolean(pendingDeletePlan)}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingDeleteId(null)}
      >
        <Pressable
          style={[styles.centerModalBackdrop, { backgroundColor: theme.modalBackdrop }]}
          onPress={() => setPendingDeleteId(null)}
        >
          <Pressable
            style={[
              styles.confirmCard,
              { backgroundColor: theme.bgSurface, borderColor: theme.borderDefault },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 16,
                backgroundColor: theme.roseSoftBg,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 16,
              }}
            >
              <TrashIcon color={theme.rose500} size={24} />
            </View>
            <Text style={{ fontSize: 18, fontWeight: '700', color: theme.textPrimary }}>Delete this plan?</Text>
            <Text style={{ fontSize: 14, color: theme.textMuted, marginTop: 6, lineHeight: 20 }}>
              {pendingDeletePlan
                ? `Are you sure you want to delete "${pendingDeletePlan.title}"? This will remove it from your calendar and list.`
                : 'This action will permanently remove the plan from your calendar and list.'}
            </Text>
            <View style={{ flexDirection: 'row', gap: 12, marginTop: 24 }}>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setPendingDeleteId(null)}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: 16,
                  alignItems: 'center',
                  backgroundColor: theme.bgSubtle,
                }}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: theme.textBody }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={confirmDeletePlan}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: 16,
                  alignItems: 'center',
                  backgroundColor: theme.rose600,
                }}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#FFFFFF' }}>Delete</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* =================================================================== */}
      {/* QUICK HELP / TIPS MODAL                                             */}
      {/* =================================================================== */}
      <Modal visible={helpOpen} transparent animationType="fade" onRequestClose={() => setHelpOpen(false)}>
        <Pressable
          style={[styles.centerModalBackdrop, { backgroundColor: theme.modalBackdrop }]}
          onPress={() => setHelpOpen(false)}
        >
          <Pressable
            style={[
              styles.helpCard,
              { backgroundColor: theme.bgSurface, borderColor: theme.borderDefault },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <Text style={{ fontSize: 18, fontWeight: '700', color: theme.textPrimary }}>Study Planner Guide</Text>
              <TouchableOpacity onPress={() => setHelpOpen(false)} style={{ padding: 6, borderRadius: 12 }}>
                <CloseIcon color={theme.textFaint} size={20} />
              </TouchableOpacity>
            </View>

            <View style={{ gap: 12 }}>
              {[
                {
                  num: '1',
                  bg: isDark ? '#172554' : '#DBEAFE',
                  fg: isDark ? '#93C5FD' : '#2563EB',
                  bold: 'Tap any date',
                  rest: ' to instantly create a plan (if empty) or browse all saved plans for that day.',
                },
                {
                  num: '2',
                  bg: isDark ? '#022C22' : '#D1FAE5',
                  fg: isDark ? '#6EE7B7' : '#059669',
                  bold: 'Color-coded badges',
                  rest: ' represent Tasks (Blue), Classes (Green), Exams (Orange), Vacations (Purple), and Activities (Teal).',
                },
                {
                  num: '3',
                  bg: isDark ? '#3B0764' : '#F3E8FF',
                  fg: isDark ? '#D8B4FE' : '#9333EA',
                  bold: 'Recurring plans',
                  rest: ' (Daily, Weekly with weekday selection, Monthly, Yearly) automatically appear across your calendar.',
                },
                {
                  num: '4',
                  bg: isDark ? '#451A03' : '#FEF3C7',
                  fg: isDark ? '#FCD34D' : '#D97706',
                  bold: 'Switch seamlessly between Calendar and List',
                  rest: ' views to browse and manage every plan in one place.',
                },
              ].map((tip) => (
                <View key={tip.num} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      backgroundColor: tip.bg,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginTop: 2,
                    }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '700', color: tip.fg }}>{tip.num}</Text>
                  </View>
                  <Text style={{ flex: 1, fontSize: 14, color: theme.textSecondary, lineHeight: 20 }}>
                    <Text style={{ fontWeight: '700', color: theme.textPrimary }}>{tip.bold}</Text>
                    {tip.rest}
                  </Text>
                </View>
              ))}
            </View>

            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => setHelpOpen(false)}
              style={{
                marginTop: 20,
                paddingVertical: 12,
                borderRadius: 16,
                backgroundColor: theme.blue600,
                alignItems: 'center',
              }}
            >
              <Text style={{ fontSize: 14, fontWeight: '600', color: '#FFFFFF' }}>Got it</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* =================================================================== */}
      {/* NATIVE PICKERS FOR SELECT / DATE / TIME / COVER PHOTO               */}
      {/* =================================================================== */}
      <SelectPickerModal
        visible={Boolean(selectPicker)}
        title={selectPicker ? selectPicker.title : ''}
        options={selectPicker ? selectPicker.options : []}
        selectedValue={selectPicker ? formDraft[selectPicker.field] : ''}
        onSelect={(val) => {
          if (selectPicker) {
            setFormDraft((prev) => ({ ...prev, [selectPicker.field]: val }));
          }
        }}
        onClose={() => setSelectPicker(null)}
        theme={theme}
      />

      <CoverPhotoModal
        visible={coverPhotoModalOpen}
        currentName={formCoverPhotoName}
        onSelect={(name) => setFormCoverPhotoName(name)}
        onClose={() => setCoverPhotoModalOpen(false)}
        theme={theme}
      />

      <FocusSessionSetupModal
        visible={focusSetupVisible}
        value={focusSetup}
        onChange={setFocusSetup}
        onClose={() => setFocusSetupVisible(false)}
        onContinue={(value) => {
          setFocusSetupVisible(false);
          navigation.navigate('FocusCenter', { focusSession: value });
        }}
      />

      <Modal
        visible={recoveryModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setEditingRecoveryEntry(null);
          setRecoveryModalOpen(false);
        }}
      >
        <Pressable
          style={[styles.centerModalBackdrop, { backgroundColor: theme.modalBackdrop }]}
          onPress={() => {
            setEditingRecoveryEntry(null);
            setRecoveryModalOpen(false);
          }}
        >
          <Pressable
            style={[
              styles.helpCard,
              {
                maxHeight: Math.min(height * 0.85, 620),
                backgroundColor: theme.bgSurface,
                borderColor: theme.borderDefault,
              },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <Text style={{ fontSize: 18, fontWeight: '700', color: theme.textPrimary }}>
                {editingRecoveryEntry ? 'Fix & Restore Entry' : 'Review Saved Entries'}
              </Text>
              <TouchableOpacity
                accessibilityLabel="Close recovery review"
                onPress={() => {
                  setEditingRecoveryEntry(null);
                  setRecoveryModalOpen(false);
                }}
                style={{ padding: 6, borderRadius: 12 }}
              >
                <CloseIcon color={theme.textFaint} size={20} />
              </TouchableOpacity>
            </View>

            {editingRecoveryEntry ? (
              <ScrollView style={{ maxHeight: 460 }} keyboardShouldPersistTaps="handled">
                <View style={{ gap: 12 }}>
                  <Text style={{ fontSize: 12, color: theme.textSecondary, lineHeight: 18 }}>
                    {editingRecoveryEntry.guidance}
                  </Text>
                  {!!recoveryDraftError && (
                    <View
                      style={{
                        padding: 10,
                        borderRadius: 10,
                        backgroundColor: theme.roseSoftBg,
                        borderWidth: 1,
                        borderColor: theme.roseSoftBorder,
                      }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '600', color: theme.roseSoftText }}>
                        {recoveryDraftError}
                      </Text>
                    </View>
                  )}
                  <View>
                    <Text style={[styles.formLabel, { color: theme.textMuted }]}>TITLE</Text>
                    <TextInput
                      value={recoveryDraft.title}
                      onChangeText={(txt) => setRecoveryDraft((d) => ({ ...d, title: txt }))}
                      placeholder="Plan title"
                      placeholderTextColor={theme.textFaint}
                      style={[styles.inputField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
                    />
                  </View>
                  <View>
                    <Text style={[styles.formLabel, { color: theme.textMuted }]}>CATEGORY</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {(['Tasks', 'Classes', 'Exams', 'Vacations', 'Activities'] as const).map((catName) => {
                        const active = recoveryDraft.category === catName;
                        return (
                          <TouchableOpacity
                            key={catName}
                            onPress={() => setRecoveryDraft((d) => ({ ...d, category: catName }))}
                            style={{
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: 999,
                              backgroundColor: active ? theme.blue600 : theme.bgSubtle,
                            }}
                          >
                            <Text style={{ fontSize: 12, fontWeight: '600', color: active ? '#FFFFFF' : theme.textSecondary }}>
                              {catName}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                  <View>
                    <Text style={[styles.formLabel, { color: theme.textMuted }]}>DATE (YYYY-MM-DD)</Text>
                    <TextInput
                      value={recoveryDraft.date}
                      onChangeText={(txt) => setRecoveryDraft((d) => ({ ...d, date: txt }))}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={theme.textFaint}
                      style={[styles.inputField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
                    />
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.formLabel, { color: theme.textMuted }]}>START TIME (OPTIONAL)</Text>
                      <TextInput
                        value={recoveryDraft.startTime}
                        onChangeText={(txt) => setRecoveryDraft((d) => ({ ...d, startTime: txt }))}
                        placeholder="09:00"
                        placeholderTextColor={theme.textFaint}
                        style={[styles.inputField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.formLabel, { color: theme.textMuted }]}>END TIME (OPTIONAL)</Text>
                      <TextInput
                        value={recoveryDraft.endTime}
                        onChangeText={(txt) => setRecoveryDraft((d) => ({ ...d, endTime: txt }))}
                        placeholder="10:00"
                        placeholderTextColor={theme.textFaint}
                        style={[styles.inputField, { backgroundColor: theme.bgInput, color: theme.textPrimary }]}
                      />
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
                    <TouchableOpacity
                      disabled={recoveryBusy}
                      onPress={() => {
                        setEditingRecoveryEntry(null);
                        setRecoveryDraftError('');
                      }}
                      style={{
                        flex: 1,
                        paddingVertical: 11,
                        borderRadius: 12,
                        alignItems: 'center',
                        backgroundColor: theme.bgSubtle,
                      }}
                    >
                      <Text style={{ fontSize: 13, fontWeight: '600', color: theme.textBody }}>Back</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      disabled={recoveryBusy}
                      onPress={async () => {
                        if (!resolvePlannerRecoveryEntry) return;
                        if (!recoveryDraft.title.trim()) {
                          setRecoveryDraftError('Please enter a title before restoring.');
                          return;
                        }
                        if (recoveryDraft.date.trim() && !isPlannerDate(recoveryDraft.date.trim())) {
                          setRecoveryDraftError('Enter a valid date in YYYY-MM-DD format (e.g. 2026-11-26).');
                          return;
                        }
                        const startRes = normalizePlannerTime(recoveryDraft.startTime);
                        if (!startRes.ok) {
                          setRecoveryDraftError('Start time must be a valid time like 09:00 or 9:00 AM (or leave blank).');
                          return;
                        }
                        const endRes = normalizePlannerTime(recoveryDraft.endTime);
                        if (!endRes.ok) {
                          setRecoveryDraftError('End time must be a valid time like 10:30 or 10:30 AM (or leave blank).');
                          return;
                        }
                        setRecoveryBusy(true);
                        const raw =
                          editingRecoveryEntry.record && typeof editingRecoveryEntry.record === 'object'
                            ? { ...(editingRecoveryEntry.record as Record<string, unknown>) }
                            : {};
                        const nextId =
                          editingRecoveryEntry.fieldHint === 'conflict'
                            ? `${editingRecoveryEntry.id}_restored_${Date.now()}`
                            : editingRecoveryEntry.id;
                        delete raw.time;
                        delete raw.startTime;
                        delete raw.endTime;
                        const candidate = migratePlannerScheduleItem({
                          ...raw,
                          id: nextId,
                          title: recoveryDraft.title.trim(),
                          category: normalizePlannerCategory(recoveryDraft.category) ?? 'Tasks',
                          ...(recoveryDraft.date.trim() ? { date: recoveryDraft.date.trim() } : {}),
                          ...(startRes.value ? { startTime: startRes.value } : {}),
                          ...(endRes.value ? { endTime: endRes.value } : {}),
                          ...(recoveryDraft.notes.trim() ? { notes: recoveryDraft.notes.trim() } : {}),
                        });
                        if (!candidate) {
                          setRecoveryBusy(false);
                          setRecoveryDraftError('Please verify the title, category, date, and times.');
                          return;
                        }
                        const result = await resolvePlannerRecoveryEntry(editingRecoveryEntry.fingerprint, candidate);
                        setRecoveryBusy(false);
                        if (!result.ok) {
                          setRecoveryDraftError(result.error ?? 'Could not restore this entry.');
                          return;
                        }
                        setEditingRecoveryEntry(null);
                        setRecoveryDraftError('');
                        if (plannerRecoveryEntries.length <= 1) {
                          setRecoveryModalOpen(false);
                        }
                        showToast('Entry restored to your planner');
                      }}
                      style={{
                        flex: 1,
                        paddingVertical: 11,
                        borderRadius: 12,
                        alignItems: 'center',
                        backgroundColor: theme.blue600,
                      }}
                    >
                      <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>
                        {recoveryBusy ? 'Restoring...' : 'Save & Restore'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </ScrollView>
            ) : (
              <ScrollView style={{ maxHeight: 460 }}>
                <View style={{ gap: 12 }}>
                  {plannerRecoveryEntries.length === 0 ? (
                    <Text style={{ color: theme.textSecondary, fontSize: 13 }}>
                      All preserved entries have been reviewed.
                    </Text>
                  ) : (
                    plannerRecoveryEntries.map((entry) => {
                      const raw = entry.record && typeof entry.record === 'object'
                        ? (entry.record as Record<string, unknown>)
                        : {};
                      return (
                        <View
                          key={entry.fingerprint}
                          style={{
                            padding: 12,
                            borderRadius: 14,
                            borderWidth: 1,
                            borderColor: theme.borderDefault,
                            backgroundColor: theme.bgDetailRows,
                            gap: 6,
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <Text style={{ fontSize: 14, fontWeight: '700', color: theme.textPrimary, flex: 1 }} numberOfLines={1}>
                              {entry.title}
                            </Text>
                            <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: theme.bgSubtle }}>
                              <Text style={{ fontSize: 10, fontWeight: '700', color: theme.textSecondary }}>
                                {entry.categoryLabel}
                              </Text>
                            </View>
                          </View>
                          <Text style={{ fontSize: 12, color: theme.textMuted }}>
                            {entry.dateLabel} · {entry.timeLabel}
                          </Text>
                          <Text style={{ fontSize: 12, color: theme.textBody, lineHeight: 18 }}>
                            {entry.guidance}
                          </Text>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                            <TouchableOpacity
                              disabled={recoveryBusy}
                              onPress={() => {
                                const startNorm = normalizePlannerTime(raw.startTime ?? raw.time);
                                const endNorm = normalizePlannerTime(raw.endTime);
                                setEditingRecoveryEntry(entry);
                                setRecoveryDraftError('');
                                setRecoveryDraft({
                                  title: typeof raw.title === 'string' ? raw.title : '',
                                  category: normalizePlannerCategory(raw.category) ?? 'Tasks',
                                  date: typeof raw.date === 'string' && isPlannerDate(raw.date) ? raw.date : TODAY_ISO,
                                  startTime: startNorm.ok && startNorm.value ? startNorm.value : '',
                                  endTime: endNorm.ok && endNorm.value ? endNorm.value : '',
                                  notes: typeof raw.notes === 'string' ? raw.notes : '',
                                });
                              }}
                              style={{
                                paddingHorizontal: 10,
                                paddingVertical: 6,
                                borderRadius: 8,
                                backgroundColor: theme.blue600,
                              }}
                            >
                              <Text style={{ fontSize: 12, fontWeight: '700', color: '#FFFFFF' }}>Edit & Restore</Text>
                            </TouchableOpacity>
                            {entry.canClearInvalidTime && (entry.fieldHint === 'time' || entry.fieldHint === 'startTime' || entry.fieldHint === 'endTime') && resolvePlannerRecoveryEntry ? (
                              <TouchableOpacity
                                disabled={recoveryBusy}
                                onPress={async () => {
                                  const patched = stripInvalidTimeFromRecord(entry.record, entry.fieldHint as 'time' | 'startTime' | 'endTime');
                                  if (!patched) return;
                                  setRecoveryBusy(true);
                                  const res = await resolvePlannerRecoveryEntry(entry.fingerprint, patched);
                                  setRecoveryBusy(false);
                                  if (res.ok) {
                                    if (plannerRecoveryEntries.length <= 1) setRecoveryModalOpen(false);
                                    showToast('Entry restored without invalid time');
                                  }
                                }}
                                style={{
                                  paddingHorizontal: 10,
                                  paddingVertical: 6,
                                  borderRadius: 8,
                                  backgroundColor: theme.blueSoftBg,
                                }}
                              >
                                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.blueSoftText }}>
                                  {entry.fieldHint === 'endTime' ? 'Restore without end time' : 'Restore as all-day'}
                                </Text>
                              </TouchableOpacity>
                            ) : null}
                            {entry.canDuplicateOnConflict && resolvePlannerRecoveryEntry ? (
                              <TouchableOpacity
                                disabled={recoveryBusy}
                                onPress={async () => {
                                  const candidate = migratePlannerScheduleItem({
                                    ...raw,
                                    id: `${entry.id}_restored_${Date.now()}`,
                                  });
                                  if (!candidate) return;
                                  setRecoveryBusy(true);
                                  const res = await resolvePlannerRecoveryEntry(entry.fingerprint, candidate);
                                  setRecoveryBusy(false);
                                  if (res.ok) {
                                    if (plannerRecoveryEntries.length <= 1) setRecoveryModalOpen(false);
                                    showToast('Restored as a separate entry');
                                  }
                                }}
                                style={{
                                  paddingHorizontal: 10,
                                  paddingVertical: 6,
                                  borderRadius: 8,
                                  backgroundColor: theme.blueSoftBg,
                                }}
                              >
                                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.blueSoftText }}>
                                  Restore as copy
                                </Text>
                              </TouchableOpacity>
                            ) : null}
                            {discardPlannerRecoveryEntry ? (
                              <TouchableOpacity
                                disabled={recoveryBusy}
                                onPress={async () => {
                                  setRecoveryBusy(true);
                                  await discardPlannerRecoveryEntry(entry.fingerprint);
                                  setRecoveryBusy(false);
                                  if (plannerRecoveryEntries.length <= 1) setRecoveryModalOpen(false);
                                }}
                                style={{
                                  paddingHorizontal: 10,
                                  paddingVertical: 6,
                                  borderRadius: 8,
                                  backgroundColor: theme.roseSoftBg,
                                }}
                              >
                                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.roseSoftText }}>Remove</Text>
                              </TouchableOpacity>
                            ) : null}
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* =================================================================== */}
      {/* TOAST NOTIFICATION                                                  */}
      {/* =================================================================== */}
      {!!toastMessage && (
        <View
          pointerEvents="none"
          style={[
            styles.toastWrap,
            { bottom: isMd ? 24 : 20 },
          ]}
        >
          <Animated.View
            style={[
              styles.toastPill,
              {
                backgroundColor: theme.bgToast,
                opacity: toastOpacity,
                transform: [{ translateY: toastTranslateY }, { scale: toastScale }],
              },
            ]}
          >
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.toastDot }} />
            <Text style={{ fontSize: isSm ? 14 : 12, fontWeight: '600', color: theme.textToast }}>
              {toastMessage}
            </Text>
          </Animated.View>
        </View>
      )}
      </View>

      <SmartPdfStudioModal
        visible={pdfStudioOpen}
        onClose={() => setPdfStudioOpen(false)}
        allPlans={allPdfPlans}
        activeContext={pdfActiveContext}
        initialOptions={pdfStudioInitialOptions}
        isDarkTheme={isDark}
        defaultStudentSubtitle={
          state.user?.name
            ? `${state.user.name}${state.user.exam ? ` • ${state.user.exam.toUpperCase()}` : ''}`
            : 'Target Exam Preparation • Study Sakha'
        }
      />
    </Shell>
  );
}

/* ========================================================================= */
/* STYLESHEET (EXACT 1:1 SPACING, RADII, SHADOWS & DIMENSIONS)               */
/* ========================================================================= */

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  headerWrap: {
    borderBottomWidth: 1,
    zIndex: 30,
  },
  headerInner: {
    width: '100%',
    maxWidth: 1152,
    alignSelf: 'center',
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mascotBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  headerIconBtn: {
    padding: 10,
    borderRadius: 999,
    position: 'relative',
  },
  headerHelpBtn: {
    padding: 8,
    borderRadius: 999,
  },
  notifBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainScrollContent: {
    paddingTop: 16,
  },
  viewSwitcherTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  viewSwitchBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  calendarCard: {
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  calendarToolbar: {
    paddingVertical: 16,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  navSquareBtn: {
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallSquareBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthPopover: {
    position: 'absolute',
    left: 16,
    top: 64,
    zIndex: 25,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    shadowColor: '#0F172A',
    shadowOpacity: 0.16,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  weekdayHeaderBar: {
    flexDirection: 'row',
    paddingTop: 12,
    paddingBottom: 6,
    borderBottomWidth: 1,
  },
  calCell: {
    borderRadius: 16,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  legendFooter: {
    paddingVertical: 12,
    borderTopWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  planCard: {
    flexDirection: 'row',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  catBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  cardActionBtn: {
    padding: 8,
    borderRadius: 12,
  },
  bottomNav: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    zIndex: 20,
  },
  bottomSheetPanel: {
    width: '100%',
    maxWidth: 672,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderTopWidth: 1,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOpacity: 0.18,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: -10 },
    elevation: 16,
  },
  sheetHeader: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 16,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  formSheetHeader: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 12,
    borderBottomWidth: 1,
    flexShrink: 0,
  },
  formScrollContainer: {
    flex: 1,
    minHeight: 0,
  },
  formScrollView: {
    flex: 1,
    minHeight: 0,
  },
  sheetFooter: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    flexShrink: 0,
  },
  iconBtnSmall: {
    padding: 8,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateHeaderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    flexShrink: 1,
  },
  catTabBar: {
    padding: 6,
    borderRadius: 999,
  },
  catTabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  formLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  fieldLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  customizeLink: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
  },
  reminderCard: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  reminderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  reminderTitle: {
    fontSize: 15,
    fontWeight: '500',
    color: '#111827',
  },
  reminderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  reminderValue: {
    fontSize: 14,
    fontWeight: '500',
    color: '#64748B',
  },
  formCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  inputField: {
    width: '100%',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    fontSize: 14,
    fontWeight: '500',
  },
  textareaField: {
    width: '100%',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    fontSize: 14,
    fontWeight: '500',
    minHeight: 84,
  },
  selectBtn: {
    width: '100%',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  recHintBox: {
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  primarySaveBtn: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelOutlineBtn: {
    width: '100%',
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailCatPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
  },
  centerModalBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 384,
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
  },
  helpCard: {
    width: '100%',
    maxWidth: 448,
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
  },
  pickerModalCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
  },
  pickerHeader: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  selectOptionRow: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  datePickerNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  weekHeaderRow: {
    flexDirection: 'row',
  },
  modalCancelBtnFull: {
    paddingVertical: 11,
    borderRadius: 14,
    alignItems: 'center',
  },
  toastWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 50,
  },
  toastPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 16,
    shadowColor: '#000000',
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
});
