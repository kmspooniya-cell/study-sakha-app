/**
 * =============================================================================
 * Study Sakha — Device Usage Analytics Screen (React Native + TypeScript)
 * =============================================================================
 * Device Usage Analytics screen for the Study Sakha Android application.
 * Preserves every screen, horizontal tab, modular card, interactive chart,
 * custom brand SVG icon, dataset, animation, Light/Dark theme, modal sheet,
 * permission simulation, and UI edge state.
 *
 * Required dependencies:
 *   npm install react-native-svg lucide-react-native
 *
 * Optional dependencies (graceful fallback included if not yet installed):
 *   npm install @react-native-async-storage/async-storage @react-native-clipboard/clipboard
 * =============================================================================
 */

import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Pressable,
  TextInput,
  Modal,
  Animated,
  BackHandler,
  Easing,
  StyleSheet,
  StatusBar,
  Platform,
  useWindowDimensions,
  Share,
  AppState,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Shell } from '../components/Shell';
import { ResponsiveContainer } from '../components/layout';
import { useResponsiveLayout } from '../study-sakha-design-system-native/src/theme/tokens/dimensions';
import { useFocusEffect } from '@react-navigation/native';
import Svg, {
  Circle,
  Path,
  Rect,
  Polygon,
  G,
  Line,
  Text as SvgText,
  Defs,
  LinearGradient,
  Stop,
} from 'react-native-svg';
import {
  ArrowLeft,
  Moon,
  RefreshCw,
  MoreVertical,
  ShieldCheck,
  SlidersHorizontal,
  Layers,
  Copy,
  LayoutDashboard,
  Grid2x2,
  Bell,
  Smartphone,
  ShieldAlert,
  Lock,
  Sparkles,
  Calendar,
  TrendingUp,
  TrendingDown,
  BarChart2,
  Search,
  X,
  MousePointerClick,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  BellOff,
  Unlock,
  Sunrise,
  Info,
  ShieldBan,
  Award,
  Clock,
  BookOpen,
  Lightbulb,
  Activity,
  CheckCircle2,
  ShieldPlus,
  BellRing,
  BellPlus,
  Cpu,
  EyeOff,
  ToggleRight,
  Shield,
  Check,
  History,
  CalendarOff,
  SearchX,
  BarChart3,
} from 'lucide-react-native';
import { deviceUsageAnalytics, type NativeAnalyticsPeriod } from '../src/services/deviceUsageAnalytics';
import {
  ensureDeviceUsageAnalyticsLoaded,
  refreshDeviceUsageAnalytics,
  type AnalyticsLoadResult,
  type DeviceUsageAnalyticsCacheData,
} from '../src/services/deviceUsageAnalyticsCache';
import { getUserScopedStorageKey, useStore } from '../lib/store';
import { FOCUS_LOCK_STORAGE_KEY } from '../lib/focusLockSnapshot';
import { useTheme } from '../lib/theme';
import AsyncStorage from '@react-native-async-storage/async-storage';

/* ========================================================================= */
/* OPTIONAL NATIVE MODULE SAFE WRAPPERS (ASYNC STORAGE & CLIPBOARD)          */
/* ========================================================================= */

async function copyTextSafe(text: string): Promise<'copied' | 'shared' | 'failed'> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Clipboard = require('@react-native-clipboard/clipboard').default;
    if (Clipboard && typeof Clipboard.setString === 'function') {
      Clipboard.setString(text);
      return 'copied';
    }
  } catch {
    // Fall through to Share sheet fallback
  }
  try {
    await Share.share({ message: text, title: 'Study Sakha Usage Summary' });
    return 'shared';
  } catch {
    return 'failed';
  }
}

/* ========================================================================= */
/* 1. TYPES & INTERFACES                                                     */
/* ========================================================================= */

export type CategoryName =
  | 'Education'
  | 'Productivity'
  | 'Communication'
  | 'Social'
  | 'Entertainment'
  | 'Social & Entertainment'
  | 'Games'
  | 'Utilities'
  | 'Lifestyle'
  | 'Finance'
  | 'Health'
  | 'Tools'
  | 'Other'
  | (string & {});

export type AppId = string;

export type PeriodKey = 'today' | 'yesterday' | '7days' | '30days';
export type ViewKey = 'dashboard' | 'app-detail' | 'permissions';
export type TabKey =
  | 'overview'
  | 'apps'
  | 'notifications'
  | 'device'
  | 'distraction'
  | 'focus'
  | 'habits';
export type DistributionMode = 'category' | 'apps';
export type AppFilterMode = 'all' | 'top';
export type AppSortMode = 'time' | 'notifications' | 'alpha';
export type NotifChartMode = 'trend' | 'category';

interface CategoryConfig {
  color: string;
  lightBg: string;
  group: 'study' | 'distraction' | 'neutral';
}

interface AppMeta {
  id: AppId;
  name: string;
  category: CategoryName;
  restrictedInFocus: boolean;
  peakWindow: string;
  weeklyMins: number[];
  weeklyNotifs: number[];
  iconBase64?: string;
}

interface PeriodAppStat {
  mins: number;
  notifs: number;
  prevMins: number;
}

interface PeriodDataset {
  label: string;
  dateRange: string;
  prevLabel: string;
  prevMetricLabel: string;
  daysCount: number;
  appsUsedCount: number;
  prevTotalMins: number;
  dailyAvgMins: number;
  activeHours: number;
  barTitle: string;
  barSubtitle: string;
  barLabels: string[];
  barValues: number[];
  peakPeriodName: string;
  notifTrendLabels: string[];
  notifTrendValues: number[];
  device: {
    supported: boolean;
    unlocks: number;
    unlockDelta: string;
    sessions: number;
    avgSession: string;
    firstActivity: string;
    lastActivity: string;
    trendLabels: string[];
    trendValues: number[];
  };
  focus: {
    sessions: number;
    focusMins: number;
    distractionChangePct: number;
    compLabels: string[];
    inFocusSeries: number[];
    outsideSeries: number[];
  };
  apps: Record<AppId, PeriodAppStat>;
  appMeta: AppMeta[];
  isHistoryPartial: boolean;
}

interface ComputedApp extends AppMeta {
  mins: number;
  notifs: number;
  prevMins: number;
  pct: number;
  deltaPct: number;
}

interface AnalyticsModel {
  raw: PeriodDataset;
  appsList: ComputedApp[];
  totalMins: number;
  totalNotifs: number;
  categoryTotals: Record<string, number>;
  categoryNotifs: Record<string, number>;
  activeCategories: CategoryName[];
  studyMins: number;
  distractionMins: number;
  neutralMins: number;
  socialDeltaPct: number;
  deltaMins: number;
  deltaPct: number;
  studyPct: number;
  distractionPct: number;
  neutralPct: number;
  focusMins: number;
  outsideFocusMins: number;
}

interface ToastItem {
  id: number;
  message: string;
  tone: 'default' | 'success' | 'warning';
}

export interface DeviceUsageAnalyticsScreenProps {
  /** Optional navigation back handler to return to Study Sakha Focus Lock screen */
  onBackToFocusLock?: () => void;
}

/* ========================================================================= */
/* 2. STUDY SAKHA THEME PALETTES (EXACT LIGHT & DARK TOKENS)                 */
/* ========================================================================= */

interface ThemePalette {
  isDark: boolean;
  primary: string;
  primaryAccent: string;
  primaryLight: string;
  primarySoftBg: string;
  primarySoftBorder: string;
  secondary: string;
  secondaryLight: string;
  accent: string;
  accentLight: string;
  bg: string;
  surface: string;
  elevated: string;
  border: string;
  borderSubtle: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  success: string;
  successSoftBg: string;
  successText: string;
  warning: string;
  warningSoftBg: string;
  warningText: string;
  danger: string;
  dangerSoftBg: string;
  dangerText: string;
  ringTrack: string;
  barInactive: string;
  outsideBar: string;
  chartGrid: string;
  tooltipBg: string;
  tooltipText: string;
}

const LIGHT_THEME: ThemePalette = {
  isDark: false,
  primary: '#2B4C7E',
  primaryAccent: '#2B4C7E',
  primaryLight: '#EBF1FA',
  primarySoftBg: 'rgba(235, 241, 250, 0.85)',
  primarySoftBorder: 'rgba(43, 76, 126, 0.16)',
  secondary: '#2E6F6B',
  secondaryLight: '#E7F3F2',
  accent: '#B87314',
  accentLight: '#FDF4E7',
  bg: '#F7F8FA',
  surface: '#FFFFFF',
  elevated: '#F1F5F9',
  border: '#E2E7EF',
  borderSubtle: 'rgba(226, 231, 239, 0.72)',
  text: '#111827',
  textSecondary: '#475569',
  textMuted: '#64748B',
  success: '#1E7E4E',
  successSoftBg: '#ECFDF5',
  successText: '#1E7E4E',
  warning: '#B4690E',
  warningSoftBg: '#FFFBEB',
  warningText: '#B4690E',
  danger: '#C63636',
  dangerSoftBg: '#FEF2F2',
  dangerText: '#C63636',
  ringTrack: '#F1F5F9',
  barInactive: 'rgba(43, 76, 126, 0.24)',
  outsideBar: 'rgba(43, 76, 126, 0.28)',
  chartGrid: 'rgba(148, 163, 184, 0.18)',
  tooltipBg: '#111827',
  tooltipText: '#FFFFFF',
};

const DARK_THEME: ThemePalette = {
  isDark: true,
  primary: '#2B4C7E',
  primaryAccent: '#5B8DEF',
  primaryLight: 'rgba(43, 76, 126, 0.25)',
  primarySoftBg: 'rgba(43, 76, 126, 0.18)',
  primarySoftBorder: 'rgba(91, 141, 239, 0.3)',
  secondary: '#38A89D',
  secondaryLight: 'rgba(46, 111, 107, 0.25)',
  accent: '#EAB308',
  accentLight: 'rgba(184, 115, 20, 0.22)',
  bg: '#0B0F17',
  surface: '#131A26',
  elevated: '#1B2434',
  border: '#243044',
  borderSubtle: 'rgba(36, 48, 68, 0.75)',
  text: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  success: '#34D399',
  successSoftBg: 'rgba(6, 78, 59, 0.38)',
  successText: '#6EE7B7',
  warning: '#FBBF24',
  warningSoftBg: 'rgba(120, 53, 15, 0.35)',
  warningText: '#FCD34D',
  danger: '#F87171',
  dangerSoftBg: 'rgba(127, 29, 29, 0.28)',
  dangerText: '#FCA5A5',
  ringTrack: '#1B2434',
  barInactive: 'rgba(91, 141, 239, 0.35)',
  outsideBar: 'rgba(148, 163, 184, 0.35)',
  chartGrid: 'rgba(148, 163, 184, 0.12)',
  tooltipBg: '#1B2434',
  tooltipText: '#F8FAFC',
};

/* ========================================================================= */
/* 3. CATEGORIES & LIVE DATA ADAPTER                                         */
/* ========================================================================= */

const CATEGORIES: Record<string, CategoryConfig> = {
  Education: { color: '#2E6F6B', lightBg: '#E7F3F2', group: 'study' },
  Productivity: { color: '#2B4C7E', lightBg: '#EBF1FA', group: 'study' },
  Communication: { color: '#0284C7', lightBg: '#E0F2FE', group: 'neutral' },
  Social: { color: '#C63636', lightBg: '#FDECEC', group: 'distraction' },
  Entertainment: { color: '#D97706', lightBg: '#FEF3C7', group: 'distraction' },
  'Social & Entertainment': { color: '#C63636', lightBg: '#FDECEC', group: 'distraction' },
  Games: { color: '#9333EA', lightBg: '#F3E8FF', group: 'distraction' },
  Utilities: { color: '#475569', lightBg: '#F1F5F9', group: 'neutral' },
  Lifestyle: { color: '#DB2777', lightBg: '#FCE7F3', group: 'neutral' },
  Finance: { color: '#059669', lightBg: '#ECFDF5', group: 'neutral' },
  Health: { color: '#16A34A', lightBg: '#DCFCE7', group: 'neutral' },
  Tools: { color: '#4F46E5', lightBg: '#EEF2FF', group: 'neutral' },
  Other: { color: '#64748B', lightBg: '#F1F5F9', group: 'neutral' },
};

const FALLBACK_CATEGORY_COLORS = ['#0D9488', '#7C3AED', '#EA580C', '#0891B2', '#65A30D'];

function normalizeCategoryName(rawCategory?: string | null): CategoryName {
  const trimmed = (rawCategory ?? '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'uncategorized') return 'Other';
  return trimmed;
}

function getCategoryConfig(category: string): CategoryConfig {
  const known = CATEGORIES[category];
  if (known) return known;
  let hash = 0;
  for (let i = 0; i < category.length; i++) {
    hash = (hash * 31 + category.charCodeAt(i)) | 0;
  }
  const color = FALLBACK_CATEGORY_COLORS[Math.abs(hash) % FALLBACK_CATEGORY_COLORS.length];
  return { color, lightBg: '#F1F5F9', group: 'neutral' };
}

const CUSTOMIZABLE_CATEGORIES: CategoryName[] = [
  'Education',
  'Productivity',
  'Communication',
  'Social',
  'Entertainment',
  'Games',
  'Utilities',
  'Lifestyle',
  'Finance',
  'Health',
  'Tools',
  'Other',
];

function emptyPeriodDataset(period: PeriodKey): PeriodDataset {
  const labels = period === '7days'
    ? Array.from({ length: 7 }, (_, index) => `Day ${index + 1}`)
    : period === '30days'
      ? Array.from({ length: 30 }, (_, index) => `Day ${index + 1}`)
      : Array.from({ length: 12 }, (_, index) => `${index * 2}:00`);
  const zeroes = labels.map(() => 0);
  return {
    label: period === 'today' ? 'Today' : period === 'yesterday' ? 'Yesterday' : period === '7days' ? '7 Days' : '30 Days',
    dateRange: 'No usage data',
    prevLabel: 'previous period',
    prevMetricLabel: 'Previous Period',
    daysCount: period === 'today' || period === 'yesterday' ? 1 : period === '7days' ? 7 : 30,
    appsUsedCount: 0,
    prevTotalMins: 0,
    dailyAvgMins: 0,
    activeHours: 0,
    barTitle: period === '7days' ? 'Weekly Screen Time' : period === '30days' ? '30-Day Screen Time Trend' : 'Hourly Screen Time',
    barSubtitle: 'No device usage recorded for this period',
    barLabels: labels,
    barValues: zeroes,
    peakPeriodName: '—',
    notifTrendLabels: labels,
    notifTrendValues: zeroes,
    device: {
      supported: false,
      unlocks: 0,
      unlockDelta: '—',
      sessions: 0,
      avgSession: 'Avg —',
      firstActivity: '—',
      lastActivity: '—',
      trendLabels: labels,
      trendValues: zeroes,
    },
    focus: { sessions: 0, focusMins: 0, distractionChangePct: 0, compLabels: labels, inFocusSeries: zeroes, outsideSeries: zeroes },
    apps: {},
    appMeta: [],
    isHistoryPartial: false,
  };
}

function mapNativePeriod(native: NativeAnalyticsPeriod, partial: boolean): PeriodDataset {
  const apps: Record<AppId, PeriodAppStat> = {};
  native.apps.forEach((app) => {
    apps[app.id] = { mins: app.mins, notifs: app.notifs, prevMins: app.prevMins };
  });
  return {
    ...native,
    apps,
    appMeta: native.apps.map((app) => ({
      id: app.id,
      name: app.name,
      category: app.category,
      restrictedInFocus: app.restrictedInFocus,
      peakWindow: app.peakWindow,
      weeklyMins: app.weeklyMins,
      weeklyNotifs: app.weeklyNotifs,
      iconBase64: app.iconBase64,
    })),
    isHistoryPartial: partial,
  };
}

function createEmptyPeriodData(): Record<PeriodKey, PeriodDataset> {
  return {
    today: emptyPeriodDataset('today'),
    yesterday: emptyPeriodDataset('yesterday'),
    '7days': emptyPeriodDataset('7days'),
    '30days': emptyPeriodDataset('30days'),
  };
}

function mapCachedDataToPeriodDatasets(
  data: DeviceUsageAnalyticsCacheData
): Record<PeriodKey, PeriodDataset> {
  return {
    today: data.periods.today.period
      ? mapNativePeriod(data.periods.today.period, data.periods.today.isHistoryPartial)
      : emptyPeriodDataset('today'),
    yesterday: data.periods.yesterday.period
      ? mapNativePeriod(data.periods.yesterday.period, data.periods.yesterday.isHistoryPartial)
      : emptyPeriodDataset('yesterday'),
    '7days': data.periods['7days'].period
      ? mapNativePeriod(data.periods['7days'].period, data.periods['7days'].isHistoryPartial)
      : emptyPeriodDataset('7days'),
    '30days': data.periods['30days'].period
      ? mapNativePeriod(data.periods['30days'].period, data.periods['30days'].isHistoryPartial)
      : emptyPeriodDataset('30days'),
  };
}

/* ========================================================================= */
/* 4. FORMATTERS                                                             */
/* ========================================================================= */

function formatMinutes(totalMins: number): string {
  const mins = Math.max(0, Math.round(totalMins || 0));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m < 10 ? '0' + m : m}m`;
}

function formatMinutesCompact(totalMins: number): string {
  const mins = Math.max(0, Math.round(totalMins || 0));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

const EMPTY_COMPUTED_APP: ComputedApp = {
  id: '',
  name: 'No application data',
  category: 'Other',
  restrictedInFocus: false,
  peakWindow: '—',
  weeklyMins: [0, 0, 0, 0, 0, 0, 0],
  weeklyNotifs: [0, 0, 0, 0, 0, 0, 0],
  mins: 0,
  notifs: 0,
  prevMins: 0,
  pct: 0,
  deltaPct: 0,
};

/* ========================================================================= */
/* 5. REAL INSTALLED APPLICATION ICONS                                       */
/* ========================================================================= */

const AppBrandIcon: React.FC<{
  appId: AppId;
  iconBase64?: string;
  size?: number;
  containerSize?: number;
  borderRadius?: number;
  isDark: boolean;
}> = ({ appId, iconBase64, size = 20, containerSize = 44, borderRadius = 16, isDark }) => {
  const fallback = appId.split('.').filter(Boolean).at(-1)?.slice(0, 1).toUpperCase() || '?';
  return (
    <View style={{ width: containerSize, height: containerSize, borderRadius, backgroundColor: isDark ? '#243044' : '#EBF1FA', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {iconBase64 ? (
        <Image source={{ uri: iconBase64 }} style={{ width: size + 8, height: size + 8 }} resizeMode="contain" />
      ) : (
        <Text style={{ fontSize: size * 0.72, fontWeight: '800', color: '#2B4C7E' }}>{fallback}</Text>
      )}
    </View>
  );
};

/* ========================================================================= */
/* 6. NATIVE ANIMATED SVG CHARTS (DONUT, RING, BAR, HORIZONTAL, LINE, GROUP) */
/* ========================================================================= */

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Circular Progress Ring for Screen Time Overview */
const CircularProgressRing: React.FC<{
  percent: number;
  theme: ThemePalette;
}> = ({ percent, theme }) => {
  const radius = 41;
  const circumference = 2 * Math.PI * radius;
  const animVal = useRef(new Animated.Value(percent)).current;

  useEffect(() => {
    Animated.timing(animVal, {
      toValue: percent,
      duration: 650,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [percent, animVal]);

  const strokeDashoffset = animVal.interpolate({
    inputRange: [0, 100],
    outputRange: [circumference, 0],
    extrapolate: 'clamp',
  });

  return (
    <View style={{ width: 96, height: 96, position: 'relative', alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={96} height={96} viewBox="0 0 100 100">
        <Circle
          cx={50}
          cy={50}
          r={radius}
          fill="none"
          stroke={theme.ringTrack}
          strokeWidth={8}
        />
        <AnimatedCircle
          cx={50}
          cy={50}
          r={radius}
          fill="none"
          stroke={theme.primaryAccent}
          strokeWidth={8}
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          transform="rotate(-90 50 50)"
        />
      </Svg>
      <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 18, fontWeight: '800', color: theme.text, lineHeight: 20 }}>
          {percent}%
        </Text>
        <Text style={{ fontSize: 10, fontWeight: '500', color: theme.textMuted, marginTop: 2 }}>
          Productive
        </Text>
      </View>
    </View>
  );
};

/** Interactive SVG Donut Chart (Usage Distribution: Category | Apps) */
interface DonutSegment {
  label: string;
  value: number;
  pct: number;
  color: string;
}

const polarPoint = (cx: number, cy: number, radius: number, angleDegrees: number) => {
  const angle = (angleDegrees * Math.PI) / 180;
  return { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
};

const donutArcPath = (cx: number, cy: number, outerRadius: number, innerRadius: number, startAngle: number, endAngle: number) => {
  const outerStart = polarPoint(cx, cy, outerRadius, startAngle);
  const outerEnd = polarPoint(cx, cy, outerRadius, endAngle);
  const innerEnd = polarPoint(cx, cy, innerRadius, endAngle);
  const innerStart = polarPoint(cx, cy, innerRadius, startAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerEnd.x} ${innerEnd.y}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${innerStart.x} ${innerStart.y}`,
    'Z',
  ].join(' ');
};

const UsageDonutChart: React.FC<{
  segments: DonutSegment[];
  centerPrimary: string;
  centerSecondary: string;
  theme: ThemePalette;
}> = ({ segments, centerPrimary, centerSecondary, theme }) => {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const size = 176;
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2 - 4;
  const circumference = 2 * Math.PI * radius;
  const total = useMemo(() => segments.reduce((s, x) => s + x.value, 0), [segments]);

  useEffect(() => {
    setActiveIdx(null);
  }, [segments]);

  const activeSeg = activeIdx !== null ? segments[activeIdx] : null;
  let cumulative = -90;
  const arcs = segments.map((seg, idx) => {
    const ratio = total > 0 ? seg.value / total : 0;
    const span = ratio * 360;
    const gap = segments.length > 1 && span > 2 ? 1.2 : 0;
    const startAngle = cumulative + gap / 2;
    const endAngle = cumulative + span - gap / 2;
    cumulative += span;
    return { seg, idx, startAngle, endAngle };
  });

  return (
    <View style={{ alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: size, height: size, position: 'relative', alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={theme.ringTrack}
            strokeWidth={strokeWidth}
          />
          {arcs.map(({ seg, idx, startAngle, endAngle }) => {
            if (endAngle <= startAngle) return null;
            const isSelected = activeIdx === idx;
            const selectedRadius = isSelected ? radius + 4 : radius;
            const innerRadius = selectedRadius - strokeWidth;
            return (
              <Path
                key={`${seg.label}-${idx}`}
                d={donutArcPath(size / 2, size / 2, selectedRadius, innerRadius, startAngle, endAngle)}
                fill={seg.color}
                opacity={activeIdx === null || isSelected ? 1 : 0.55}
                onPress={() => setActiveIdx(isSelected ? null : idx)}
              />
            );
          })}
        </Svg>
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 26 }}
        >
          <Text
            numberOfLines={1}
            style={{
              fontSize: activeSeg ? 15 : 18,
              fontWeight: '800',
              color: theme.text,
              textAlign: 'center',
            }}
          >
            {activeSeg ? formatMinutes(activeSeg.value) : centerPrimary}
          </Text>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 11,
              fontWeight: '500',
              color: theme.textMuted,
              marginTop: 2,
              textAlign: 'center',
            }}
          >
            {activeSeg ? `${activeSeg.label} (${activeSeg.pct}%)` : centerSecondary}
          </Text>
        </View>
        <Pressable
          accessibilityLabel={activeSeg ? 'Reset donut chart selection' : 'Donut chart total'}
          onPress={() => setActiveIdx(null)}
          style={{ position: 'absolute', width: 82, height: 82, borderRadius: 41 }}
        />
      </View>
    </View>
  );
};

/** Interactive Vertical Bar Chart (Hourly / Weekly / 30-Day / Notification Trend / App Details) */
const InteractiveBarChart: React.FC<{
  labels: string[];
  values: number[];
  height?: number;
  selectedIndex?: number | null;
  onSelectBar?: (index: number) => void;
  activeColor: string;
  inactiveColor: string;
  highlightAll?: boolean;
  valueFormatter: (v: number) => string;
  yTickFormatter: (v: number) => string;
  theme: ThemePalette;
  denseMode?: boolean;
}> = ({
  labels,
  values,
  height = 210,
  selectedIndex = null,
  onSelectBar,
  activeColor,
  inactiveColor,
  highlightAll = false,
  valueFormatter,
  yTickFormatter,
  theme,
  denseMode = false,
}) => {
  const [chartWidth, setChartWidth] = useState(300);
  const [tappedIdx, setTappedIdx] = useState<number | null>(selectedIndex);

  useEffect(() => {
    setTappedIdx(selectedIndex);
  }, [selectedIndex, labels]);

  const maxVal = useMemo(() => {
    const rawMax = Math.max(...values, 1);
    return rawMax * 1.15;
  }, [values]);

  const padLeft = 36;
  const padRight = 8;
  const padTop = 14;
  const padBottom = 26;
  const plotW = Math.max(120, chartWidth - padLeft - padRight);
  const plotH = Math.max(80, height - padTop - padBottom);
  const count = Math.max(values.length, 1);
  const slotW = plotW / count;
  const barW = Math.min(denseMode ? 9 : 30, Math.max(4, slotW * (denseMode ? 0.65 : 0.54)));

  const yTicks = [0, 0.33, 0.66, 1].map(f => Math.round(maxVal * f));
  const labelStep = denseMode ? Math.ceil(count / 6) : count > 8 ? 2 : 1;

  const activeIndex = selectedIndex !== null ? selectedIndex : tappedIdx;

  return (
    <View
      style={{ width: '100%', position: 'relative' }}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0 && Math.abs(w - chartWidth) > 2) setChartWidth(w);
      }}
    >
      {/* Inline Interactive Tooltip when bar tapped (for charts without external header pill) */}
      {!onSelectBar && tappedIdx !== null && values[tappedIdx] !== undefined && (
        <View style={{ alignSelf: 'flex-end', marginBottom: 6 }}>
          <View
            style={{
              backgroundColor: theme.tooltipBg,
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 10,
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: '600', color: theme.tooltipText }}>
              {labels[tappedIdx]}: {valueFormatter(values[tappedIdx])}
            </Text>
          </View>
        </View>
      )}

      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          left: padLeft,
          top: padTop,
          width: plotW,
          height: plotH,
          flexDirection: 'row',
          zIndex: 3,
        }}
      >
        {values.map((_, i) => (
          <Pressable
            key={`hit-${i}`}
            onPress={() => {
              setTappedIdx(i);
              onSelectBar?.(i);
            }}
            style={{ flex: 1 }}
          />
        ))}
      </View>

      <Svg width={chartWidth} height={height}>
        {/* Horizontal Grid Lines & Y-Axis Ticks */}
        {yTicks.map((tick, idx) => {
          const y = padTop + plotH - (tick / maxVal) * plotH;
          return (
            <G key={`grid-${idx}`}>
              <Line
                x1={padLeft}
                y1={y}
                x2={padLeft + plotW}
                y2={y}
                stroke={theme.chartGrid}
                strokeWidth={1}
              />
              <SvgText
                x={padLeft - 6}
                y={y + 3.5}
                fontSize={10}
                fill={theme.textMuted}
                textAnchor="end"
              >
                {yTickFormatter(tick)}
              </SvgText>
            </G>
          );
        })}

        {/* Bars & Touch Hit Targets */}
        {values.map((val, i) => {
          const barH = Math.max(3, (val / maxVal) * plotH);
          const x = padLeft + i * slotW + (slotW - barW) / 2;
          const y = padTop + plotH - barH;
          const isSelected = activeIndex === i;
          const fill = highlightAll
            ? activeColor
            : isSelected
              ? activeColor
              : inactiveColor;
          const showLabel = i % labelStep === 0 || i === count - 1;

          return (
            <G key={`bar-${i}`}>
              {/* Wider invisible hit zone for easy mobile tapping */}
              <Rect
                x={padLeft + i * slotW}
                y={padTop}
                width={slotW}
                height={plotH + padBottom}
                fill="transparent"
                onPress={() => {
                  setTappedIdx(i);
                  if (onSelectBar) onSelectBar(i);
                }}
              />
              <Rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={denseMode ? 3 : 6}
                ry={denseMode ? 3 : 6}
                fill={fill}
                stroke={isSelected ? theme.text : 'transparent'}
                strokeWidth={isSelected ? 1.5 : 0}
                onPress={() => {
                  setTappedIdx(i);
                  if (onSelectBar) onSelectBar(i);
                }}
              />
              {showLabel && (
                <SvgText
                  x={padLeft + i * slotW + slotW / 2}
                  y={height - 6}
                  fontSize={10}
                  fontWeight={isSelected ? '700' : '500'}
                  fill={isSelected ? theme.text : theme.textMuted}
                  textAnchor="middle"
                >
                  {labels[i]}
                </SvgText>
              )}
            </G>
          );
        })}
      </Svg>
    </View>
  );
};

/** Horizontal Category Bar Chart (Notifications by Category) */
const HorizontalCategoryBarChart: React.FC<{
  items: { label: string; value: number; color: string }[];
  theme: ThemePalette;
}> = ({ items, theme }) => {
  const maxVal = Math.max(...items.map(i => i.value), 1);

  return (
    <View style={{ gap: 14, paddingVertical: 6 }}>
      {items.map((item) => {
        const pct = Math.max(4, Math.round((item.value / maxVal) * 100));
        return (
          <View key={item.label} style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: item.color }} />
                <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: theme.text }}>
                  {item.label}
                </Text>
              </View>
              <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary }}>
                {item.value.toLocaleString()} alerts
              </Text>
            </View>
            <View
              style={{
                height: 10,
                borderRadius: 6,
                backgroundColor: theme.elevated,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  width: `${pct}%`,
                  height: '100%',
                  borderRadius: 6,
                  backgroundColor: item.color,
                }}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
};

/** Smooth Area Line Chart (Device Unlock Trend) */
const UnlockTrendLineChart: React.FC<{
  labels: string[];
  values: number[];
  theme: ThemePalette;
}> = ({ labels, values, theme }) => {
  const [chartWidth, setChartWidth] = useState(300);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const height = 200;
  const padLeft = 34;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 26;
  const plotW = Math.max(120, chartWidth - padLeft - padRight);
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(...values, 1) * 1.18;
  const points = values.map((v, i) => {
    const x = padLeft + (values.length > 1 ? (i / (values.length - 1)) * plotW : plotW / 2);
    const y = padTop + plotH - (v / maxVal) * plotH;
    return { x, y, v, label: labels[i] };
  });

  // Smooth Catmull-Rom / quadratic-like cubic Bezier path
  const buildSmoothPath = () => {
    if (points.length === 0) return '';
    if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const cx = (p0.x + p1.x) / 2;
      d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return d;
  };

  const linePath = buildSmoothPath();
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x} ${padTop + plotH} L ${points[0].x} ${padTop + plotH} Z`
      : '';

  const yTicks = [0, 0.33, 0.66, 1].map(f => Math.round(maxVal * f));

  return (
    <View
      style={{ width: '100%' }}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0 && Math.abs(w - chartWidth) > 2) setChartWidth(w);
      }}
    >
      {selectedIdx !== null && points[selectedIdx] && (
        <View style={{ alignSelf: 'flex-end', marginBottom: 6 }}>
          <View
            style={{
              backgroundColor: theme.tooltipBg,
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderRadius: 10,
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: '600', color: theme.tooltipText }}>
              {points[selectedIdx].label}: {points[selectedIdx].v} unlocks
            </Text>
          </View>
        </View>
      )}
      <Svg width={chartWidth} height={height}>
        <Defs>
          <LinearGradient id="unlockFillGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={theme.primaryAccent} stopOpacity={theme.isDark ? 0.28 : 0.18} />
            <Stop offset="100%" stopColor={theme.primaryAccent} stopOpacity={0.01} />
          </LinearGradient>
        </Defs>

        {yTicks.map((tick, idx) => {
          const y = padTop + plotH - (tick / maxVal) * plotH;
          return (
            <G key={`ugrid-${idx}`}>
              <Line x1={padLeft} y1={y} x2={padLeft + plotW} y2={y} stroke={theme.chartGrid} strokeWidth={1} />
              <SvgText x={padLeft - 6} y={y + 3.5} fontSize={10} fill={theme.textMuted} textAnchor="end">
                {tick}
              </SvgText>
            </G>
          );
        })}

        {areaPath ? <Path d={areaPath} fill="url(#unlockFillGrad)" /> : null}
        {linePath ? (
          <Path d={linePath} fill="none" stroke={theme.primaryAccent} strokeWidth={2.4} strokeLinecap="round" />
        ) : null}

        {points.map((pt, i) => {
          const isSelected = selectedIdx === i;
          return (
            <G key={`upt-${i}`}>
              <Circle
                cx={pt.x}
                cy={pt.y}
                r={14}
                fill="transparent"
                onPress={() => setSelectedIdx(isSelected ? null : i)}
              />
              <Circle
                cx={pt.x}
                cy={pt.y}
                r={isSelected ? 6 : 4}
                fill={theme.primaryAccent}
                stroke={theme.surface}
                strokeWidth={2}
                onPress={() => setSelectedIdx(isSelected ? null : i)}
              />
              <SvgText
                x={pt.x}
                y={height - 6}
                fontSize={10}
                fontWeight={isSelected ? '700' : '500'}
                fill={isSelected ? theme.text : theme.textMuted}
                textAnchor="middle"
              >
                {pt.label}
              </SvgText>
            </G>
          );
        })}
      </Svg>
    </View>
  );
};

/** Grouped Bar Chart (Focus Lock vs. Outside Focus Comparison) */
const GroupedFocusChart: React.FC<{
  labels: string[];
  inFocus: number[];
  outsideFocus: number[];
  theme: ThemePalette;
}> = ({ labels, inFocus, outsideFocus, theme }) => {
  const [chartWidth, setChartWidth] = useState(300);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const height = 210;
  const padLeft = 36;
  const padRight = 8;
  const padTop = 14;
  const padBottom = 26;
  const plotW = Math.max(120, chartWidth - padLeft - padRight);
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(...inFocus, ...outsideFocus, 1) * 1.15;
  const count = Math.max(labels.length, 1);
  const slotW = plotW / count;
  const barW = Math.min(18, Math.max(7, slotW * 0.32));
  const yTicks = [0, 0.33, 0.66, 1].map(f => Math.round(maxVal * f));

  return (
    <View
      style={{ width: '100%' }}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0 && Math.abs(w - chartWidth) > 2) setChartWidth(w);
      }}
    >
      {/* Top Legend + Selected Readout */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
        {selectedIdx !== null ? (
          <View style={{ backgroundColor: theme.tooltipBg, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10 }}>
            <Text style={{ fontSize: 10.5, fontWeight: '600', color: theme.tooltipText }}>
              {labels[selectedIdx]} · Focus {formatMinutesCompact(inFocus[selectedIdx])} / Outside {formatMinutesCompact(outsideFocus[selectedIdx])}
            </Text>
          </View>
        ) : (
          <View />
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: theme.secondary }} />
            <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textSecondary }}>Focus Sessions</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: theme.outsideBar }} />
            <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textSecondary }}>Outside Focus</Text>
          </View>
        </View>
      </View>

      <Svg width={chartWidth} height={height}>
        {yTicks.map((tick, idx) => {
          const y = padTop + plotH - (tick / maxVal) * plotH;
          return (
            <G key={`fgrid-${idx}`}>
              <Line x1={padLeft} y1={y} x2={padLeft + plotW} y2={y} stroke={theme.chartGrid} strokeWidth={1} />
              <SvgText x={padLeft - 6} y={y + 3.5} fontSize={10} fill={theme.textMuted} textAnchor="end">
                {tick >= 60 ? `${Math.round(tick / 60)}h` : `${tick}m`}
              </SvgText>
            </G>
          );
        })}

        {labels.map((lbl, i) => {
          const h1 = Math.max(3, (inFocus[i] / maxVal) * plotH);
          const h2 = Math.max(3, (outsideFocus[i] / maxVal) * plotH);
          const centerX = padLeft + i * slotW + slotW / 2;
          const x1 = centerX - barW - 2;
          const x2 = centerX + 2;
          const isSelected = selectedIdx === i;

          return (
            <G key={`fg-${i}`}>
              <Rect
                x={padLeft + i * slotW}
                y={padTop}
                width={slotW}
                height={plotH + padBottom}
                fill="transparent"
                onPress={() => setSelectedIdx(isSelected ? null : i)}
              />
              <Rect
                x={x1}
                y={padTop + plotH - h1}
                width={barW}
                height={h1}
                rx={5}
                fill={theme.secondary}
                onPress={() => setSelectedIdx(isSelected ? null : i)}
              />
              <Rect
                x={x2}
                y={padTop + plotH - h2}
                width={barW}
                height={h2}
                rx={5}
                fill={theme.outsideBar}
                onPress={() => setSelectedIdx(isSelected ? null : i)}
              />
              <SvgText
                x={centerX}
                y={height - 6}
                fontSize={10}
                fontWeight={isSelected ? '700' : '500'}
                fill={isSelected ? theme.text : theme.textMuted}
                textAnchor="middle"
              >
                {lbl}
              </SvgText>
            </G>
          );
        })}
      </Svg>
    </View>
  );
};

/** Shimmer Skeleton Box for Loading / Refresh State */
const SkeletonBlock: React.FC<{
  width: number | `${number}%`;
  height: number;
  borderRadius?: number;
  pulseAnim: Animated.Value;
  theme: ThemePalette;
}> = ({ width, height, borderRadius = 12, pulseAnim, theme }) => (
  <Animated.View
    style={{
      width,
      height,
      borderRadius,
      backgroundColor: theme.isDark ? '#243044' : '#E2E8F0',
      opacity: pulseAnim,
    }}
  />
);

/* ========================================================================= */
/* 7. MAIN COMPONENT: DEVICE USAGE ANALYTICS SCREEN                          */
/* ========================================================================= */

export const DeviceUsageAnalyticsScreen: React.FC<DeviceUsageAnalyticsScreenProps> = ({
  onBackToFocusLock,
}) => {
  const insets = useSafeAreaInsets();
  const { state } = useStore();
  const { scheme, colors } = useTheme();
  const { isTabletOrLarger: isTablet, isExpandedOrLarger, isShortViewport, height, gutter } = useResponsiveLayout();

  const isDark = scheme === 'dark';
  const baseTheme = isDark ? DARK_THEME : LIGHT_THEME;
  const theme: ThemePalette = {
    ...baseTheme,
    isDark,
    primary: colors.brandPrimary,
    primaryAccent: colors.brandPrimary,
    primaryLight: colors.primaryLight,
    primarySoftBg: colors.tint,
    primarySoftBorder: `${colors.brandPrimary}55`,
    secondary: colors.brandSecondary,
    secondaryLight: colors.tealTint,
    accent: colors.brandAccent,
    accentLight: colors.accentSoft,
    bg: colors.bg,
    surface: colors.surface,
    elevated: colors.surfaceAlt,
    border: colors.border,
    borderSubtle: `${colors.border}B8`,
    text: colors.text,
    textSecondary: colors.textSecondary,
    textMuted: colors.textMuted,
    success: colors.success,
    successSoftBg: colors.successBackground,
    successText: colors.success,
    warning: colors.warning,
    warningSoftBg: colors.warningBackground,
    warningText: colors.warning,
    danger: colors.danger,
    dangerSoftBg: colors.dangerBackground,
    dangerText: colors.danger,
    ringTrack: colors.surfaceAlt,
    barInactive: `${colors.brandPrimary}55`,
    outsideBar: `${colors.textMuted}55`,
    chartGrid: `${colors.border}55`,
    tooltipBg: isDark ? colors.surfaceAlt : colors.text,
    tooltipText: isDark ? colors.text : '#FFFFFF',
  };

  // Navigation & Dashboard State
  const [view, setView] = useState<ViewKey>('dashboard');
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [period, setPeriod] = useState<PeriodKey>('today');
  const [distributionMode, setDistributionMode] = useState<DistributionMode>('category');
  const [selectedBarIndex, setSelectedBarIndex] = useState<number | null>(null);
  const [selectedAppId, setSelectedAppId] = useState<AppId>('');

  // App List Controls
  const [appFilter, setAppFilter] = useState<AppFilterMode>('all');
  const [appSort, setAppSort] = useState<AppSortMode>('time');
  const [appSearch, setAppSearch] = useState<string>('');
  const [appsExpanded, setAppsExpanded] = useState<boolean>(false);

  // Notifications Chart Mode
  const [notifChartMode, setNotifChartMode] = useState<NotifChartMode>('trend');

  // Live native state and honest edge states (session-scoped per screen entry)
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [loadedPeriods, setLoadedPeriods] = useState<Record<PeriodKey, boolean>>({
    today: false,
    yesterday: false,
    '7days': false,
    '30days': false,
  });
  const [hasSessionData, setHasSessionData] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [permissions, setPermissions] = useState({ usageAccess: false, notifAccess: false });
  const [customCategories, setCustomCategories] = useState<Partial<Record<AppId, CategoryName>>>({});
  const [restrictedPackages, setRestrictedPackages] = useState<string[]>([]);
  const [periodData, setPeriodData] = useState<Record<PeriodKey, PeriodDataset>>(createEmptyPeriodData);
  const edgeMode: 'normal' | 'loading' | 'error' | 'no-usage-access' | 'no-data' = useMemo(() => {
    if (loadError && !hasSessionData) return 'error';
    if (isInitialLoading || (!loadedPeriods[period] && !loadError)) return 'loading';
    if (!permissions.usageAccess) return 'no-usage-access';
    const current = periodData[period];
    const hasUsage = Object.values(current.apps).some((app) => app.mins > 0);
    return hasUsage ? 'normal' : 'no-data';
  }, [isInitialLoading, loadedPeriods, loadError, hasSessionData, permissions.usageAccess, periodData, period]);
  // Modals & Popovers
  const [moreMenuOpen, setMoreMenuOpen] = useState<boolean>(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState<boolean>(false);
  const [focusLockModalOpen, setFocusLockModalOpen] = useState<boolean>(false);

  // Toast Queue
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Animations
  const spinAnim = useRef(new Animated.Value(0)).current;
  const skeletonPulse = useRef(new Animated.Value(0.45)).current;
  const mainScrollRef = useRef<ScrollView>(null);
  const permissionsRef = useRef(permissions);
  const isRefreshingRef = useRef(false);
  const sessionIdRef = useRef(0);
  const activeSessionRef = useRef<number | null>(null);
  const loadingSessionIdRef = useRef<number | null>(null);
  const hasSessionDataRef = useRef(false);

  useEffect(() => {
    permissionsRef.current = permissions;
  }, [permissions]);

  // Skeleton pulse animation loop while loading
  useEffect(() => {
    if (edgeMode !== 'loading') return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(skeletonPulse, { toValue: 0.9, duration: 700, useNativeDriver: true }),
        Animated.timing(skeletonPulse, { toValue: 0.4, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [edgeMode, skeletonPulse]);

  // Full-screen entrances should not alter dashboard tab/period/toggle opacity.
  const triggerEntranceAnim = useCallback(() => {
    // Intentionally no-op: internal dashboard transitions must not flash cards.
  }, []);

  const showToast = useCallback((message: string, tone: ToastItem['tone'] = 'default') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2600);
  }, []);

  const applyLoadResult = useCallback(
    (
      result: AnalyticsLoadResult,
      options?: { showErrorToast?: boolean; showSuccessToast?: boolean; isInitialSessionLoad?: boolean }
    ) => {
      if (result.status === 'ok') {
        setPermissions(result.data.permissions);
        setPeriodData(mapCachedDataToPeriodDatasets(result.data));
        setLoadedPeriods({ today: true, yesterday: true, '7days': true, '30days': true });
        hasSessionDataRef.current = true;
        setHasSessionData(true);
        setLoadError(null);
        setIsInitialLoading(false);
        if (options?.showSuccessToast) {
          showToast('Analytics refreshed', 'success');
        }
        return;
      }

      if (result.status === 'no-usage-access') {
        setPermissions(result.permissions);
        setLoadedPeriods({ today: true, yesterday: true, '7days': true, '30days': true });
        hasSessionDataRef.current = false;
        setHasSessionData(false);
        setLoadError(null);
        setIsInitialLoading(false);
        return;
      }

      setIsInitialLoading(false);
      if (options?.isInitialSessionLoad || !hasSessionDataRef.current) {
        setLoadError('Device usage data could not be loaded. Please try again.');
      }
      if (options?.showErrorToast) {
        showToast('Device usage data could not be refreshed', 'warning');
      }
    },
    [showToast]
  );

  const startSessionLoad = useCallback(
    (sessionId: number, userId?: string | null) => {
      if (loadingSessionIdRef.current === sessionId) return;
      loadingSessionIdRef.current = sessionId;
      setLoadError(null);
      setIsInitialLoading(true);
      setLoadedPeriods({ today: false, yesterday: false, '7days': false, '30days': false });

      void ensureDeviceUsageAnalyticsLoaded(userId, {
        onPeriodLoaded: (periodKey, entry, nextPermissions) => {
          if (activeSessionRef.current !== sessionId) return;
          const mapped = entry.period
            ? mapNativePeriod(entry.period, entry.isHistoryPartial)
            : emptyPeriodDataset(periodKey);
          setPermissions(nextPermissions);
          setPeriodData((prev) => ({ ...prev, [periodKey]: mapped }));
          setLoadedPeriods((prev) => ({ ...prev, [periodKey]: true }));
          hasSessionDataRef.current = true;
          setHasSessionData(true);
          setLoadError(null);
          setIsInitialLoading(false);
        },
      })
        .then((result) => {
          if (activeSessionRef.current !== sessionId) return;
          applyLoadResult(result, {
            showErrorToast: true,
            isInitialSessionLoad: true,
          });
        })
        .finally(() => {
          if (loadingSessionIdRef.current === sessionId) {
            loadingSessionIdRef.current = null;
          }
        });
    },
    [applyLoadResult]
  );

  useFocusEffect(
    useCallback(() => {
      const userId = state.user?.id;
      sessionIdRef.current += 1;
      const sessionId = sessionIdRef.current;
      activeSessionRef.current = sessionId;
      hasSessionDataRef.current = false;
      setHasSessionData(false);
      setPeriodData(createEmptyPeriodData());
      startSessionLoad(sessionId, userId);

      const subscription = AppState.addEventListener('change', (nextState) => {
        if (nextState !== 'active' || activeSessionRef.current !== sessionId) return;
        const prevPerm = permissionsRef.current;
        if (prevPerm.usageAccess && prevPerm.notifAccess) return;
        void deviceUsageAnalytics.getPermissionState().then((nextPerm) => {
          if (activeSessionRef.current !== sessionId) return;
          if (!prevPerm.usageAccess && nextPerm.usageAccess) {
            startSessionLoad(sessionId, userId);
          } else if (!prevPerm.notifAccess && nextPerm.notificationAccess) {
            void refreshDeviceUsageAnalytics(userId).then((result) => {
              if (activeSessionRef.current === sessionId) applyLoadResult(result);
            });
          } else {
            setPermissions({
              usageAccess: Boolean(nextPerm.usageAccess),
              notifAccess: Boolean(nextPerm.notificationAccess),
            });
          }
        });
      });

      return () => {
        activeSessionRef.current = null;
        loadingSessionIdRef.current = null;
        isRefreshingRef.current = false;
        subscription.remove();
      };
    }, [state.user?.id, startSessionLoad, applyLoadResult])
  );

  useEffect(() => {
    let active = true;
    const focusLockKey = getUserScopedStorageKey(FOCUS_LOCK_STORAGE_KEY, state.user?.id);
    const categoryKey = getUserScopedStorageKey('study-sakha-app-category-overrides-v1', state.user?.id);

    void Promise.all([
      AsyncStorage.getItem(focusLockKey),
      AsyncStorage.getItem(categoryKey),
    ]).then(([focusLockRaw, categoryRaw]) => {
      if (!active) return;

      if (focusLockRaw) {
        try {
          const saved = JSON.parse(focusLockRaw) as { normalBlockedApps?: unknown; focusAllowedApps?: unknown };
          const blocked = Array.isArray(saved.normalBlockedApps) ? saved.normalBlockedApps.filter((value): value is string => typeof value === 'string') : [];
          const allowed = Array.isArray(saved.focusAllowedApps) ? saved.focusAllowedApps.filter((value): value is string => typeof value === 'string') : [];
          setRestrictedPackages([...new Set([...blocked, ...allowed])]);
        } catch { /* ignore malformed Focus Lock preferences */ }
      }

      if (categoryRaw) {
        try {
          const parsed = JSON.parse(categoryRaw) as Record<string, unknown>;
          const clean: Partial<Record<AppId, CategoryName>> = {};
          Object.entries(parsed).forEach(([appId, category]) => {
            if (typeof category === 'string' && category.trim().length > 0) {
              clean[appId] = normalizeCategoryName(category);
            }
          });
          setCustomCategories(clean);
        } catch { /* ignore malformed category overrides */ }
      }
    });

    return () => {
      active = false;
    };
  }, [state.user?.id]);

  const getAppCategory = useCallback(
    (appId: AppId): CategoryName => {
      const custom = customCategories[appId];
      if (custom) return normalizeCategoryName(custom);
      const meta = periodData[period].appMeta.find((a) => a.id === appId);
      return meta ? normalizeCategoryName(meta.category) : 'Other';
    },
    [customCategories, period, periodData]
  );

  /* ======================================================================= */
  /* COMPUTED ANALYTICS MODEL (EXACT PARITY WITH PROTOTYPE)                  */
  /* ======================================================================= */
  const model: AnalyticsModel = useMemo(() => {
    const baseRaw = periodData[period];
    const now = new Date();
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    if (period === 'yesterday') start.setDate(start.getDate() - 1);
    if (period === '7days') start.setDate(start.getDate() - 6);
    if (period === '30days') start.setDate(start.getDate() - 29);
    const end = period === 'yesterday' ? new Date(new Date(start).setHours(23, 59, 59, 999)) : now;
    const focusRecords = (state.focusHistory ?? []).filter((record) => {
      if (record.status && record.status !== 'completed') return false;
      const at = Date.parse(record.completedAt);
      return Number.isFinite(at) && at >= start.getTime() && at <= end.getTime();
    });
    const inFocusSeries = baseRaw.barLabels.map(() => 0);
    focusRecords.forEach((record) => {
      const at = Date.parse(record.startedAt || record.completedAt);
      const duration = Math.max(0, Math.round((record.focusedSeconds ?? record.actualSeconds ?? (record.minutes ?? 0) * 60) / 60));
      const denominator = Math.max(1, end.getTime() - start.getTime());
      const index = Math.min(inFocusSeries.length - 1, Math.max(0, Math.floor(((at - start.getTime()) / denominator) * inFocusSeries.length)));
      if (index >= 0) inFocusSeries[index] += duration;
    });
    const raw: PeriodDataset = {
      ...baseRaw,
      focus: {
        sessions: focusRecords.length,
        focusMins: inFocusSeries.reduce((sum, value) => sum + value, 0),
        distractionChangePct: 0,
        compLabels: baseRaw.barLabels,
        inFocusSeries,
        outsideSeries: baseRaw.barValues.map((value, index) => Math.max(0, value - inFocusSeries[index])),
      },
    };

    const appsList: ComputedApp[] = raw.appMeta.map((meta) => {
      const stats = raw.apps[meta.id] || { mins: 0, notifs: 0, prevMins: 0 };
      const customCategory = customCategories[meta.id];
      const category = customCategory ? normalizeCategoryName(customCategory) : normalizeCategoryName(meta.category);
      return {
        ...meta,
        restrictedInFocus: restrictedPackages.includes(meta.id),
        category,
        mins: stats.mins,
        notifs: stats.notifs,
        prevMins: stats.prevMins,
        pct: 0,
        deltaPct: 0,
      };
    });

    const totalMins = appsList.reduce((sum, a) => sum + a.mins, 0);
    const totalNotifs = appsList.reduce((sum, a) => sum + a.notifs, 0);

    appsList.forEach((a) => {
      a.pct = totalMins > 0 ? (a.mins / totalMins) * 100 : 0;
      a.deltaPct =
        a.prevMins > 0 ? Math.round(((a.mins - a.prevMins) / a.prevMins) * 100) : 0;
    });

    const categoryTotals: Record<string, number> = {};
    const categoryNotifs: Record<string, number> = {};

    appsList.forEach((a) => {
      const cat = normalizeCategoryName(a.category);
      categoryTotals[cat] = (categoryTotals[cat] || 0) + a.mins;
      categoryNotifs[cat] = (categoryNotifs[cat] || 0) + a.notifs;
    });

    const activeCategories: CategoryName[] = Object.keys(categoryTotals)
      .filter((cat) => (categoryTotals[cat] || 0) > 0 || (categoryNotifs[cat] || 0) > 0)
      .sort((a, b) => (categoryTotals[b] || 0) - (categoryTotals[a] || 0));

    let studyMins = 0;
    let distractionMins = 0;
    let neutralMins = 0;
    Object.entries(categoryTotals).forEach(([cat, mins]) => {
      const grp = getCategoryConfig(cat).group;
      if (grp === 'study') studyMins += mins;
      else if (grp === 'distraction') distractionMins += mins;
      else neutralMins += mins;
    });

    const prevDistractionMins = appsList
      .filter((a) => getCategoryConfig(a.category).group === 'distraction')
      .reduce((sum, a) => sum + a.prevMins, 0);
    const socialDeltaPct =
      prevDistractionMins > 0
        ? Math.round(((distractionMins - prevDistractionMins) / prevDistractionMins) * 100)
        : 0;

    const deltaMins = totalMins - raw.prevTotalMins;
    const deltaPct =
      raw.prevTotalMins > 0
        ? Math.round((deltaMins / raw.prevTotalMins) * 1000) / 10
        : 0;

    const focusMins = Math.min(raw.focus.focusMins, totalMins);
    const outsideFocusMins = Math.max(0, totalMins - focusMins);

    const studyPct = totalMins > 0 ? Math.round((studyMins / totalMins) * 100) : 0;
    const distractionPct =
      totalMins > 0 ? Math.round((distractionMins / totalMins) * 100) : 0;
    const neutralPct =
      totalMins > 0 ? Math.max(0, 100 - studyPct - distractionPct) : 0;

    return {
      raw,
      appsList,
      totalMins,
      totalNotifs,
      categoryTotals,
      categoryNotifs,
      activeCategories,
      studyMins,
      distractionMins,
      neutralMins,
      socialDeltaPct,
      deltaMins,
      deltaPct,
      studyPct,
      distractionPct,
      neutralPct,
      focusMins,
      outsideFocusMins,
    };
  }, [period, customCategories, periodData, restrictedPackages, state.focusHistory]);

  // Peak index for active period bar chart
  const peakBarIndex = useMemo(() => {
    const vals = model.raw.barValues;
    let maxIdx = 0;
    vals.forEach((v, i) => {
      if (v > vals[maxIdx]) maxIdx = i;
    });
    return maxIdx;
  }, [model.raw.barValues]);

  const effectiveBarIndex =
    selectedBarIndex !== null && selectedBarIndex < model.raw.barValues.length
      ? selectedBarIndex
      : peakBarIndex;

  /* ======================================================================= */
  /* NAVIGATION & ACTION HANDLERS                                            */
  /* ======================================================================= */

  const navigateTo = useCallback(
    (target: ViewKey, appId?: AppId) => {
      if (appId) setSelectedAppId(appId);
      setView(target);
      setMoreMenuOpen(false);
      triggerEntranceAnim();
      mainScrollRef.current?.scrollTo({ y: 0, animated: true });
    },
    [triggerEntranceAnim]
  );

  const switchTab = useCallback(
    (tab: TabKey) => {
      setActiveTab(tab);
      triggerEntranceAnim();
    },
    [triggerEntranceAnim]
  );

  const handleBackPress = useCallback(() => {
    if (view === 'dashboard') {
      if (onBackToFocusLock) {
        onBackToFocusLock();
      } else {
        setFocusLockModalOpen(true);
      }
    } else {
      navigateTo('dashboard');
    }
  }, [view, onBackToFocusLock, navigateTo]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBackPress();
      return true;
    });
    return () => subscription.remove();
  }, [handleBackPress]);

  const triggerLiveRefresh = useCallback(() => {
    const sessionId = activeSessionRef.current;
    if (sessionId === null || isRefreshingRef.current || loadingSessionIdRef.current === sessionId) {
      return;
    }
    isRefreshingRef.current = true;
    spinAnim.setValue(0);
    Animated.timing(spinAnim, {
      toValue: 1,
      duration: 750,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    }).start();

    void refreshDeviceUsageAnalytics(state.user?.id)
      .then((result) => {
        if (activeSessionRef.current !== sessionId) return;
        applyLoadResult(result, { showSuccessToast: true, showErrorToast: true });
      })
      .finally(() => {
        isRefreshingRef.current = false;
      });
  }, [spinAnim, state.user?.id, applyLoadResult]);

  const retrySessionLoad = useCallback(() => {
    const sessionId = activeSessionRef.current;
    if (sessionId === null || isRefreshingRef.current) return;
    startSessionLoad(sessionId, state.user?.id);
  }, [startSessionLoad, state.user?.id]);

  const handleCopySummary = useCallback(async () => {
    const topApp = [...model.appsList].sort((a, b) => b.mins - a.mins)[0] || EMPTY_COMPUTED_APP;
    const summary = [
      `Study Sakha — Device Usage Analytics (${model.raw.label})`,
      `Total Screen Time: ${formatMinutes(model.totalMins)}`,
      `Study & Productivity: ${formatMinutes(model.studyMins)} (${model.studyPct}%)`,
      `Social & Entertainment: ${formatMinutes(model.distractionMins)} (${model.distractionPct}%)`,
      `Focus Lock Sessions: ${model.raw.focus.sessions} (${formatMinutes(model.focusMins)})`,
      `Top App: ${topApp.name} (${formatMinutes(topApp.mins)})`,
      `Notifications: ${model.totalNotifs}`,
    ].join('\n');

    const res = await copyTextSafe(summary);
    if (res === 'copied') showToast('Usage summary copied to clipboard', 'success');
    else if (res === 'shared') showToast('Opened share sheet with summary', 'success');
    else showToast('Unable to copy summary', 'warning');
  }, [model, showToast]);

  /* ======================================================================= */
  /* DERIVED DATA FOR DONUT, APPS LIST, NOTIFICATIONS, HABITS                */
  /* ======================================================================= */

  const donutData = useMemo(() => {
    if (distributionMode === 'apps') {
      const sorted = [...model.appsList].filter((a) => a.mins > 0).sort((a, b) => b.mins - a.mins);
      const top5 = sorted.slice(0, 5);
      const rest = sorted.slice(5);
      const restMins = rest.reduce((sum, a) => sum + a.mins, 0);

      const items: {
        id: AppId | null;
        label: string;
        value: number;
        pct: number;
        color: string;
      }[] = top5.map((app) => ({
        id: app.id,
        label: app.name,
        value: app.mins,
        pct: model.totalMins > 0 ? Math.round((app.mins / model.totalMins) * 100) : 0,
        color: getCategoryConfig(app.category).color,
      }));

      if (restMins > 0) {
        items.push({
          id: null,
          label: `Other (${rest.length} apps)`,
          value: restMins,
          pct: model.totalMins > 0 ? Math.round((restMins / model.totalMins) * 100) : 0,
          color: '#64748B',
        });
      }
      return items;
    }

    return Object.entries(model.categoryTotals)
      .filter(([, mins]) => mins > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([cat, mins]) => ({
        id: null,
        label: cat,
        value: mins,
        pct: model.totalMins > 0 ? Math.round((mins / model.totalMins) * 100) : 0,
        color: getCategoryConfig(cat).color,
      }));
  }, [distributionMode, model]);

  const filteredAppsState = useMemo(() => {
    let list = [...model.appsList];
    const q = appSearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (a) => a.name.toLowerCase().includes(q) || a.category.toLowerCase().includes(q)
      );
    }
    if (appFilter === 'top') {
      list = list.sort((a, b) => b.mins - a.mins).slice(0, 5);
    }
    if (appSort === 'time') list.sort((a, b) => b.mins - a.mins);
    else if (appSort === 'notifications') list.sort((a, b) => b.notifs - a.notifs);
    else list.sort((a, b) => a.name.localeCompare(b.name));

    const canCollapse = !q && appFilter === 'all' && list.length > 6;
    const visible = canCollapse && !appsExpanded ? list.slice(0, 6) : list;
    return { totalFiltered: list.length, visible, canCollapse };
  }, [model.appsList, appSearch, appFilter, appSort, appsExpanded]);

  const digitalHabits = useMemo(() => {
    const raw = model.raw;
    const sortedByTime = [...model.appsList].sort((a, b) => b.mins - a.mins);
    const sortedByNotifs = [...model.appsList].sort((a, b) => b.notifs - a.notifs);
    const topApp = sortedByTime[0] || { name: 'No application data', mins: 0, pct: 0 };
    const topNotifApp = sortedByNotifs[0] || { name: 'No notification data', notifs: 0 };
    const studySakha = model.appsList.find((a) => a.id === 'studysakha') || { mins: 0 };
    const eduMins = model.categoryTotals.Education || 0;
    const socialEntMins = model.distractionMins || 0;

    const socialChangeText =
      model.socialDeltaPct < 0
        ? `You spent ${Math.abs(model.socialDeltaPct)}% less time on Social & Entertainment compared with ${raw.prevLabel}.`
        : model.socialDeltaPct > 0
          ? `Social & Entertainment usage rose by ${model.socialDeltaPct}% compared with ${raw.prevLabel}.`
          : `Your Social & Entertainment usage remained steady compared with ${raw.prevLabel}.`;

    const notifShare =
      model.totalNotifs > 0
        ? Math.round((topNotifApp.notifs / model.totalNotifs) * 100)
        : 0;

    return [
      {
        key: 'top-app',
        icon: 'award' as const,
        bg: theme.primaryLight,
        color: theme.primaryAccent,
        title: 'Most-Used Application',
        body: `${topApp.name} accounted for ${formatMinutes(topApp.mins)} (${Math.round(topApp.pct)}% of total screen time).`,
      },
      {
        key: 'peak-window',
        icon: 'clock' as const,
        bg: theme.isDark ? 'rgba(49, 46, 129, 0.45)' : '#EEF2FF',
        color: theme.isDark ? '#A5B4FC' : '#4F46E5',
        title: 'Peak Activity Window',
        body: `Your highest mobile activity occurred during ${raw.peakPeriodName}.`,
      },
      {
        key: 'social-shift',
        icon: 'trending-down' as const,
        bg: model.socialDeltaPct <= 0 ? theme.successSoftBg : theme.warningSoftBg,
        color: model.socialDeltaPct <= 0 ? theme.successText : theme.warningText,
        title: 'Social & Entertainment Shift',
        body: socialChangeText,
      },
      {
        key: 'top-notif',
        icon: 'bell' as const,
        bg: theme.accentLight,
        color: theme.accent,
        title: 'Top Notification Source',
        body:
          !permissions.notifAccess
            ? 'Connect Notification Access to identify apps generating the most alerts.'
            : `${topNotifApp.name} sent ${topNotifApp.notifs} alerts (${notifShare}% of all notifications).`,
      },
      {
        key: 'study-vs-social',
        icon: 'book-open' as const,
        bg: theme.secondaryLight,
        color: theme.secondary,
        title: 'Study vs. Social & Entertainment',
        body: `Study Sakha logged ${formatMinutesCompact(studySakha.mins)}; total Education was ${formatMinutesCompact(eduMins)} vs. ${formatMinutesCompact(socialEntMins)} Social & Entertainment.`,
      },
      {
        key: 'focus-tip',
        icon: 'lightbulb' as const,
        bg: theme.elevated,
        color: theme.textSecondary,
        title: "Tomorrow's Focus Tip",
        body: `Schedule a 45-minute Focus Lock session during your ${raw.peakPeriodName} peak to trim ${topNotifApp.name} interruptions.`,
      },
    ];
  }, [model, theme, permissions.notifAccess]);

  const selectedDetailApp = useMemo(
    () => model.appsList.find((a) => a.id === selectedAppId) || model.appsList[0] || EMPTY_COMPUTED_APP,
    [model.appsList, selectedAppId]
  );

  const spinRotate = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  /* ======================================================================= */
  /* HEADER TITLES                                                           */
  /* ======================================================================= */
  const headerMeta = useMemo(() => {
    if (view === 'app-detail') {
      return {
        title: selectedDetailApp.name,
        subtitle: 'Application usage & notification details',
        showBadge: false,
        showRefresh: false,
      };
    }
    if (view === 'permissions') {
      return {
        title: 'Device Data Access',
        subtitle: 'Android permission simulation & privacy',
        showBadge: false,
        showRefresh: false,
      };
    }
    return {
      title: 'Device Usage Analytics',
      subtitle: 'Understand your digital habits.',
      showBadge: isTablet,
      showRefresh: true,
    };
  }, [view, selectedDetailApp.name, isTablet]);

  /* ======================================================================= */
  /* SHARED CARD STYLE HELPER                                                */
  /* ======================================================================= */
  const cardStyle = useMemo(
    () => ({
      backgroundColor: theme.surface,
      borderColor: theme.border,
      borderWidth: 1,
      borderRadius: 24,
      padding: 18,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: theme.isDark ? 0.24 : 0.04,
      shadowRadius: 10,
      elevation: theme.isDark ? 3 : 2,
    }),
    [theme]
  );

  /* ======================================================================= */
  /* TAB DEFINITIONS (EXACT 7 HORIZONTAL TABS)                               */
  /* ======================================================================= */
  const TABS: { key: TabKey; label: string; Icon: React.ComponentType<{ size?: number; color?: string }> }[] = [
    { key: 'overview', label: 'Overview', Icon: LayoutDashboard },
    { key: 'apps', label: 'Apps', Icon: Grid2x2 },
    { key: 'notifications', label: 'Alerts', Icon: Bell },
    { key: 'device', label: 'Unlocks', Icon: Smartphone },
    { key: 'distraction', label: 'Distractions', Icon: ShieldAlert },
    { key: 'focus', label: 'Focus Lock', Icon: Lock },
    { key: 'habits', label: 'Habits', Icon: Sparkles },
  ];

  /* ======================================================================= */
  /* RENDER GLOBAL EDGE STATES (LOADING / USAGE ACCESS / NO DATA)            */
  /* ======================================================================= */
  const renderGlobalEdgeState = () => {
    if (edgeMode === 'loading') {
      return (
        <View style={{ gap: 14 }}>
          <View style={[cardStyle, { gap: 14 }]}>
            <SkeletonBlock width={120} height={14} borderRadius={7} pulseAnim={skeletonPulse} theme={theme} />
            <SkeletonBlock width={160} height={38} borderRadius={14} pulseAnim={skeletonPulse} theme={theme} />
            <SkeletonBlock width={190} height={24} borderRadius={12} pulseAnim={skeletonPulse} theme={theme} />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
              <View style={{ flex: 1 }}>
                <SkeletonBlock width="100%" height={56} borderRadius={16} pulseAnim={skeletonPulse} theme={theme} />
              </View>
              <View style={{ flex: 1 }}>
                <SkeletonBlock width="100%" height={56} borderRadius={16} pulseAnim={skeletonPulse} theme={theme} />
              </View>
              <View style={{ flex: 1 }}>
                <SkeletonBlock width="100%" height={56} borderRadius={16} pulseAnim={skeletonPulse} theme={theme} />
              </View>
            </View>
          </View>
          <View style={[cardStyle, { flexDirection: 'row', alignItems: 'center', gap: 16 }]}>
            <SkeletonBlock width={132} height={132} borderRadius={66} pulseAnim={skeletonPulse} theme={theme} />
            <View style={{ flex: 1, gap: 10 }}>
              <SkeletonBlock width="100%" height={24} borderRadius={10} pulseAnim={skeletonPulse} theme={theme} />
              <SkeletonBlock width="100%" height={24} borderRadius={10} pulseAnim={skeletonPulse} theme={theme} />
              <SkeletonBlock width="100%" height={24} borderRadius={10} pulseAnim={skeletonPulse} theme={theme} />
              <SkeletonBlock width="100%" height={24} borderRadius={10} pulseAnim={skeletonPulse} theme={theme} />
            </View>
          </View>
          <View style={[cardStyle, { gap: 12 }]}>
            <SkeletonBlock width={170} height={16} borderRadius={8} pulseAnim={skeletonPulse} theme={theme} />
            <SkeletonBlock width="100%" height={180} borderRadius={16} pulseAnim={skeletonPulse} theme={theme} />
          </View>
        </View>
      );
    }

    if (edgeMode === 'error') {
      return (
        <View style={[cardStyle, { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 22, marginVertical: 12 }]}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 22,
              backgroundColor: theme.warningSoftBg,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 14,
            }}
          >
            <ShieldAlert size={30} color={theme.warningText} />
          </View>
          <Text style={{ fontSize: 17, fontWeight: '700', color: theme.text, textAlign: 'center' }}>
            Unable to Load Usage Analytics
          </Text>
          <Text
            style={{
              fontSize: 13,
              color: theme.textMuted,
              textAlign: 'center',
              marginTop: 8,
              lineHeight: 19,
            }}
          >
            {loadError || 'Device usage data could not be loaded. Please try again.'}
          </Text>
          <View style={{ width: '100%', gap: 10, marginTop: 20 }}>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={retrySessionLoad}
              style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
            >
              <Text style={styles.primaryBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    if (edgeMode === 'no-usage-access') {
      return (
        <View style={[cardStyle, { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 22, marginVertical: 12 }]}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 22,
              backgroundColor: theme.primaryLight,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 14,
            }}
          >
            <ShieldAlert size={30} color={theme.primaryAccent} />
          </View>
          <Text style={{ fontSize: 17, fontWeight: '700', color: theme.text, textAlign: 'center' }}>
            Usage Access Required
          </Text>
          <Text
            style={{
              fontSize: 13,
              color: theme.textMuted,
              textAlign: 'center',
              marginTop: 8,
              lineHeight: 19,
            }}
          >
            Study Sakha cannot read screen time or application history until Android{' '}
            <Text style={{ fontWeight: '700', color: theme.text }}>Usage Access</Text> is granted. No simulated history is shown as real device data.
          </Text>
          <View style={{ width: '100%', gap: 10, marginTop: 20 }}>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => navigateTo('permissions')}
              style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
            >
              <Text style={styles.primaryBtnText}>Open Device Data Access</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    if (edgeMode === 'no-data') {
      return (
        <View style={[cardStyle, { alignItems: 'center', paddingVertical: 28, paddingHorizontal: 22, marginVertical: 12 }]}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 22,
              backgroundColor: theme.elevated,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 14,
            }}
          >
            <BarChart3 size={30} color={theme.textMuted} />
          </View>
          <Text style={{ fontSize: 17, fontWeight: '700', color: theme.text, textAlign: 'center' }}>
            No Usage Data Available
          </Text>
          <Text
            style={{
              fontSize: 13,
              color: theme.textMuted,
              textAlign: 'center',
              marginTop: 8,
              lineHeight: 19,
            }}
          >
            No recorded application sessions were found for this time period yet. Once you use your device normally, Study Sakha will summarize your activity locally.
          </Text>
          <View style={{ width: '100%', gap: 10, marginTop: 20 }}>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={triggerLiveRefresh}
              style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
            >
              <Text style={styles.primaryBtnText}>Check Again</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => navigateTo('permissions')}
              style={[styles.secondaryBtn, { backgroundColor: theme.elevated, borderColor: theme.border }]}
            >
              <Text style={[styles.secondaryBtnText, { color: theme.text }]}>
                Open Device Data Access
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    return null;
  };

  /* ======================================================================= */
  /* TAB 1: OVERVIEW                                                         */
  /* ======================================================================= */
  const renderOverviewTab = () => {
    const isUp = model.deltaMins > 0;
    const sign = isUp ? '+' : '-';
    const absDelta = formatMinutesCompact(Math.abs(model.deltaMins));
    const pctStr = `${isUp ? '+' : ''}${model.deltaPct}%`;
    const showHistWarn = model.raw.isHistoryPartial && (period === '7days' || period === '30days');
    const selBarLabel = model.raw.barLabels[effectiveBarIndex] || '';
    const selBarVal = model.raw.barValues[effectiveBarIndex] || 0;
    const selBarTag = effectiveBarIndex === peakBarIndex ? ' · Peak' : '';

    return (
      <View style={{ gap: 14 }}>
        <View
          testID="device-usage-bento"
          style={{
            flexDirection: isExpandedOrLarger ? 'row' : 'column',
            gap: isExpandedOrLarger ? gutter : 14,
            alignItems: isExpandedOrLarger ? 'stretch' : undefined,
          }}
        >
        {/* Card 1: Screen Time Overview */}
        <View style={[cardStyle, isExpandedOrLarger ? { flex: 1, minWidth: 0 } : undefined]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', letterSpacing: 0.8, color: theme.textMuted, textTransform: 'uppercase' }}>
                Total Screen Time
              </Text>
              <Text style={{ fontSize: 34, fontWeight: '800', color: theme.text, marginTop: 6, letterSpacing: -0.8 }}>
                {formatMinutes(model.totalMins)}
              </Text>
              <View
                style={{
                  alignSelf: 'flex-start',
                  marginTop: 10,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 999,
                  backgroundColor: isUp ? theme.warningSoftBg : theme.successSoftBg,
                }}
              >
                {isUp ? (
                  <TrendingUp size={13} color={theme.warningText} />
                ) : (
                  <TrendingDown size={13} color={theme.successText} />
                )}
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: '600',
                    color: isUp ? theme.warningText : theme.successText,
                  }}
                >
                  {sign}
                  {absDelta} ({pctStr}) vs {model.raw.prevLabel}
                </Text>
              </View>
            </View>

            <CircularProgressRing percent={model.studyPct} theme={theme} />
          </View>

          <View
            style={{
              marginTop: 18,
              paddingTop: 14,
              borderTopWidth: 1,
              borderTopColor: theme.borderSubtle,
              flexDirection: 'row',
              gap: 10,
            }}
          >
            <View style={[styles.subMetricTile, { backgroundColor: theme.bg }]}>
              <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textMuted }}>
                {model.raw.prevMetricLabel}
              </Text>
              <Text style={{ fontSize: 14, fontWeight: '700', color: theme.text, marginTop: 4 }}>
                {formatMinutesCompact(model.raw.prevTotalMins)}
              </Text>
            </View>
            <View style={[styles.subMetricTile, { backgroundColor: theme.bg }]}>
              <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textMuted }}>
                Apps Used
              </Text>
              <Text style={{ fontSize: 14, fontWeight: '700', color: theme.text, marginTop: 4 }}>
                {model.raw.appsUsedCount} apps
              </Text>
            </View>
            <View style={[styles.subMetricTile, { backgroundColor: theme.bg }]}>
              <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textMuted }}>
                {model.raw.daysCount > 1 ? 'Daily Average' : '7-Day Avg'}
              </Text>
              <Text style={{ fontSize: 14, fontWeight: '700', color: theme.text, marginTop: 4 }}>
                {formatMinutesCompact(model.raw.dailyAvgMins)}
              </Text>
            </View>
          </View>
        </View>

        {/* Card 2: Usage Distribution Donut with Top-Right Category | Apps Horizontal Toggle */}
        <View style={[cardStyle, isExpandedOrLarger ? { flex: 1, minWidth: 0 } : undefined]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 16 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>
                Usage Distribution
              </Text>
              <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
                {distributionMode === 'apps' ? 'Top apps by screen time' : 'By app category'}
              </Text>
            </View>

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                padding: 3,
                borderRadius: 12,
                backgroundColor: theme.elevated,
                borderWidth: 1,
                borderColor: theme.border,
              }}
            >
              {(['category', 'apps'] as DistributionMode[]).map((mode) => {
                const active = distributionMode === mode;
                return (
                  <Pressable
                    key={mode}
                    onPress={() => setDistributionMode(mode)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 9,
                      backgroundColor: active ? theme.surface : 'transparent',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: active ? '700' : '500',
                        color: active ? (theme.isDark ? '#FFFFFF' : theme.primary) : theme.textMuted,
                      }}
                    >
                      {mode === 'category' ? 'Category' : 'Apps'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ flexDirection: isTablet ? 'row' : 'column', alignItems: 'center', gap: 18 }}>
            <UsageDonutChart
              segments={donutData}
              centerPrimary={formatMinutes(model.totalMins)}
              centerSecondary={model.raw.label}
              theme={theme}
            />

            <View style={{ width: '100%', flex: isTablet ? 1 : undefined, gap: 8 }}>
              {donutData.map((item) => {
                const isClickable = item.id !== null;
                return (
                  <TouchableOpacity
                    key={item.label}
                    activeOpacity={isClickable ? 0.75 : 1}
                    disabled={!isClickable}
                    onPress={() => {
                      if (item.id) navigateTo('app-detail', item.id);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 12,
                      backgroundColor: theme.bg,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, marginRight: 8 }}>
                      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: item.color }} />
                      <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '500', color: theme.textSecondary, flex: 1 }}>
                        {item.label}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: theme.text }}>
                        {formatMinutesCompact(item.value)}
                      </Text>
                      <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textMuted, width: 32, textAlign: 'right' }}>
                        {item.pct}%
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {distributionMode === 'category' && (
            <View
              style={{
                marginTop: 16,
                paddingTop: 12,
                borderTopWidth: 1,
                borderTopColor: theme.borderSubtle,
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Text style={{ fontSize: 11, color: theme.textMuted }}>
                Customize study vs. distraction rules
              </Text>
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => setCategoryModalOpen(true)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
              >
                <SlidersHorizontal size={13} color={theme.primaryAccent} />
                <Text style={{ fontSize: 12, fontWeight: '600', color: theme.primaryAccent }}>
                  Edit Rules
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Card 3: Hourly / Weekly / 30-Day Interactive Screen Time Bar Chart */}
        </View>
        <View style={cardStyle}>
          <View style={{ gap: 8, marginBottom: 14 }}>
            <View>
              <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>
                {model.raw.barTitle}
              </Text>
              <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
                {model.raw.barSubtitle}
              </Text>
            </View>
            <View
              style={{
                alignSelf: 'flex-start',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 12,
                backgroundColor: theme.primaryLight,
              }}
            >
              <BarChart2 size={14} color={theme.primaryAccent} />
              <Text style={{ fontSize: 12, fontWeight: '600', color: theme.primaryAccent }}>
                {selBarLabel}: {formatMinutesCompact(selBarVal)}
                {selBarTag}
              </Text>
            </View>
          </View>

          {showHistWarn && (
            <View
              style={{
                marginBottom: 12,
                borderRadius: 14,
                backgroundColor: theme.warningSoftBg,
                borderWidth: 1,
                borderColor: theme.isDark ? 'rgba(180, 105, 14, 0.45)' : '#FDE68A',
                padding: 12,
                flexDirection: 'row',
                gap: 8,
              }}
            >
              <History size={16} color={theme.warningText} style={{ marginTop: 1 }} />
              <Text style={{ fontSize: 11.5, color: theme.warningText, flex: 1, lineHeight: 17 }}>
                Android retains detailed app usage logs for a limited window. Older days may show incomplete history on some devices.
              </Text>
            </View>
          )}

          <InteractiveBarChart
            labels={model.raw.barLabels}
            values={model.raw.barValues}
            selectedIndex={effectiveBarIndex}
            onSelectBar={(idx) => setSelectedBarIndex(idx)}
            activeColor={theme.primaryAccent}
            inactiveColor={theme.barInactive}
            valueFormatter={formatMinutes}
            yTickFormatter={(v) => (v >= 60 ? `${Math.round(v / 60)}h` : `${v}m`)}
            theme={theme}
            denseMode={period === '30days'}
          />
        </View>
      </View>
    );
  };

  /* ======================================================================= */
  /* TAB 2: APP ACTIVITY (MODULAR 2-CARD LAYOUT)                             */
  /* ======================================================================= */
  const renderAppsTab = () => {
    const maxMins = Math.max(...model.appsList.map((a) => a.mins), 1);
    const notifMissing = !permissions.notifAccess;

    return (
      <View style={{ gap: 14 }}>
        {/* Card 1: Search, Filter & Sort Controls */}
        <View style={cardStyle}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>
                App Activity
              </Text>
              <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
                Filter & sort installed applications
              </Text>
            </View>
            <View
              style={{
                flexDirection: 'row',
                padding: 3,
                borderRadius: 12,
                backgroundColor: theme.elevated,
                borderWidth: 1,
                borderColor: theme.border,
              }}
            >
              {([
                { key: 'all', label: 'All Apps' },
                { key: 'top', label: 'Most Used' },
              ] as { key: AppFilterMode; label: string }[]).map((opt) => {
                const active = appFilter === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    activeOpacity={0.8}
                    onPress={() => setAppFilter(opt.key)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 9,
                      backgroundColor: active ? theme.surface : 'transparent',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: active ? '700' : '500',
                        color: active ? (theme.isDark ? '#FFFFFF' : theme.primary) : theme.textMuted,
                      }}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Search Input */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: theme.bg,
              borderWidth: 1,
              borderColor: theme.border,
              borderRadius: 16,
              paddingHorizontal: 12,
              height: 44,
              marginBottom: 10,
            }}
          >
            <Search size={16} color={theme.textMuted} />
            <TextInput
              value={appSearch}
              onChangeText={setAppSearch}
              placeholder="Search applications..."
              placeholderTextColor={theme.textMuted}
              style={{
                flex: 1,
                marginLeft: 8,
                fontSize: 13.5,
                color: theme.text,
                paddingVertical: 0,
              }}
            />
            {appSearch.length > 0 && (
              <TouchableOpacity
                onPress={() => setAppSearch('')}
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  backgroundColor: theme.elevated,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={13} color={theme.textMuted} />
              </TouchableOpacity>
            )}
          </View>

          {/* Sort Pills */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {([
              { key: 'time', label: 'Screen Time' },
              { key: 'notifications', label: 'Notifications' },
              { key: 'alpha', label: 'A – Z' },
            ] as { key: AppSortMode; label: string }[]).map((opt) => {
              const active = appSort === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  activeOpacity={0.8}
                  onPress={() => setAppSort(opt.key)}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 12,
                    backgroundColor: active ? theme.primaryLight : theme.bg,
                    borderWidth: 1,
                    borderColor: active ? theme.primarySoftBorder : theme.border,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: active ? '600' : '500',
                      color: active ? theme.primaryAccent : theme.textSecondary,
                    }}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Card 2: Installed Applications List */}
        <View style={cardStyle}>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              paddingBottom: 12,
              borderBottomWidth: 1,
              borderBottomColor: theme.borderSubtle,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: theme.text }}>
                Installed Applications
              </Text>
              <Text style={{ fontSize: 11.5, color: theme.textMuted, marginTop: 2 }}>
                Showing {filteredAppsState.visible.length} of {filteredAppsState.totalFiltered} tracked apps · Tap for details
              </Text>
            </View>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: 999,
                backgroundColor: theme.bg,
              }}
            >
              <MousePointerClick size={11} color={theme.textMuted} />
              <Text style={{ fontSize: 10, fontWeight: '600', color: theme.textMuted }}>
                Drill-down
              </Text>
            </View>
          </View>

          {filteredAppsState.visible.length === 0 ? (
            <View style={{ paddingVertical: 32, alignItems: 'center' }}>
              <SearchX size={28} color={theme.textMuted} />
              <Text style={{ fontSize: 14, fontWeight: '600', color: theme.text, marginTop: 8 }}>
                No matching applications
              </Text>
              <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 4 }}>
                Try a different app name or category keyword.
              </Text>
            </View>
          ) : (
            <View style={{ marginTop: 4 }}>
              {filteredAppsState.visible.map((app, idx) => {
                const catDef = getCategoryConfig(app.category);
                const barWidth = Math.max(4, Math.round((app.mins / maxMins) * 100));
                const pctLabel = app.pct < 1 ? '<1%' : `${Math.round(app.pct)}%`;

                return (
                  <TouchableOpacity
                    key={app.id}
                    activeOpacity={0.75}
                    onPress={() => navigateTo('app-detail', app.id)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                      paddingVertical: 13,
                      borderBottomWidth: idx < filteredAppsState.visible.length - 1 ? 1 : 0,
                      borderBottomColor: theme.borderSubtle,
                    }}
                  >
                    <AppBrandIcon appId={app.id} iconBase64={app.iconBase64} isDark={isDark} />

                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                          <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '700', color: theme.text }}>
                            {app.name}
                          </Text>
                          {app.restrictedInFocus && isTablet && (
                            <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: theme.elevated }}>
                              <Text style={{ fontSize: 10, fontWeight: '600', color: theme.textMuted }}>
                                Focus Rule
                              </Text>
                            </View>
                          )}
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                          <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.text }}>
                            {formatMinutesCompact(app.mins)}
                          </Text>
                          <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textMuted }}>
                            {pctLabel}
                          </Text>
                        </View>
                      </View>

                      <View
                        style={{
                          height: 6,
                          borderRadius: 4,
                          backgroundColor: theme.elevated,
                          overflow: 'hidden',
                          marginTop: 7,
                        }}
                      >
                        <View
                          style={{
                            width: `${barWidth}%`,
                            height: '100%',
                            borderRadius: 4,
                            backgroundColor: catDef.color,
                          }}
                        />
                      </View>

                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
                        <Text numberOfLines={1} style={{ fontSize: 11, color: theme.textMuted, flex: 1 }}>
                          {app.category}
                        </Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Bell size={11} color={theme.textMuted} />
                          <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textMuted }}>
                            {notifMissing ? '—' : `${app.notifs} alerts`}
                          </Text>
                        </View>
                      </View>
                    </View>

                    <ChevronRight size={16} color={theme.textMuted} />
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {filteredAppsState.canCollapse && (
            <View
              style={{
                marginTop: 10,
                paddingTop: 12,
                borderTopWidth: 1,
                borderTopColor: theme.borderSubtle,
                alignItems: 'center',
              }}
            >
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => {
                  setAppsExpanded((prev) => !prev);
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4, paddingHorizontal: 10 }}
              >
                <Text style={{ fontSize: 12, fontWeight: '600', color: theme.primaryAccent }}>
                  {appsExpanded
                    ? 'Show fewer applications'
                    : `Show all ${filteredAppsState.totalFiltered} applications`}
                </Text>
                {appsExpanded ? (
                  <ChevronUp size={15} color={theme.primaryAccent} />
                ) : (
                  <ChevronDown size={15} color={theme.primaryAccent} />
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    );
  };

  /* ======================================================================= */
  /* TAB 3: NOTIFICATIONS / ALERTS (MODULAR 3-CARD LAYOUT)                   */
  /* ======================================================================= */
  const renderNotificationsTab = () => {
    if (!permissions.notifAccess) {
      return (
        <View style={[cardStyle, { alignItems: 'center', paddingVertical: 26 }]}>
          <View
            style={{
              width: 50,
              height: 50,
              borderRadius: 16,
              backgroundColor: theme.primaryLight,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 12,
            }}
          >
            <BellOff size={24} color={theme.primaryAccent} />
          </View>
          <Text style={{ fontSize: 14, fontWeight: '700', color: theme.text }}>
            Notification Access Not Connected
          </Text>
          <Text
            style={{
              fontSize: 12,
              color: theme.textMuted,
              textAlign: 'center',
              marginTop: 6,
              lineHeight: 18,
              maxWidth: 320,
            }}
          >
            Grant Notification Access so Study Sakha can count incoming alerts per app and detect interruption spikes. Private content is never read.
          </Text>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => navigateTo('permissions')}
            style={[styles.primaryBtn, { backgroundColor: theme.primary, marginTop: 16, paddingHorizontal: 20 }]}
          >
            <Text style={styles.primaryBtnText}>Configure Notification Access</Text>
          </TouchableOpacity>
        </View>
      );
    }

    const ranked = [...model.appsList].sort((a, b) => b.notifs - a.notifs);
    const topApp = ranked[0];
    const perHour =
      model.raw.activeHours > 0
        ? (model.totalNotifs / model.raw.activeHours).toFixed(1)
        : '0.0';
    const maxNotif = Math.max(topApp?.notifs || 1, 1);

    return (
      <View style={{ gap: 14 }}>
        {/* Card 1: Notification Overview KPIs */}
        <View style={cardStyle}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>
                Notification Overview
              </Text>
              <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
                Aggregate alert counts — never message content
              </Text>
            </View>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 999,
                backgroundColor: theme.bg,
                borderWidth: 1,
                borderColor: theme.border,
              }}
            >
              <Lock size={11} color={theme.textSecondary} />
              <Text style={{ fontSize: 10, fontWeight: '600', color: theme.textSecondary }}>
                Private
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View
              style={[
                styles.kpiTile,
                {
                  backgroundColor: theme.primarySoftBg,
                  borderWidth: 1,
                  borderColor: theme.primarySoftBorder,
                },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '500', color: theme.primaryAccent }}>
                Total Alerts
              </Text>
              <Text style={{ fontSize: 20, fontWeight: '800', color: theme.text, marginTop: 4 }}>
                {model.totalNotifs.toLocaleString()}
              </Text>
            </View>
            <View style={[styles.kpiTile, { backgroundColor: theme.bg }]}>
              <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textMuted }}>
                Per Hour
              </Text>
              <Text style={{ fontSize: 20, fontWeight: '800', color: theme.text, marginTop: 4 }}>
                {perHour}
              </Text>
            </View>
            <View
              style={[
                styles.kpiTile,
                {
                  backgroundColor: theme.accentLight,
                  borderWidth: 1,
                  borderColor: theme.isDark ? 'rgba(184, 115, 20, 0.4)' : 'rgba(184, 115, 20, 0.16)',
                },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '500', color: theme.accent }}>
                Top Source
              </Text>
              <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '700', color: theme.text, marginTop: 7 }}>
                {topApp ? topApp.name : '—'}
              </Text>
            </View>
          </View>
        </View>

        {/* Card 2: Alert Trend & Categories Chart */}
        <View style={cardStyle}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>
                Alert Trend & Categories
              </Text>
              <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
                Switch between timeline and category view
              </Text>
            </View>
            <View
              style={{
                flexDirection: 'row',
                padding: 3,
                borderRadius: 12,
                backgroundColor: theme.elevated,
                borderWidth: 1,
                borderColor: theme.border,
              }}
            >
              {(['trend', 'category'] as NotifChartMode[]).map((mode) => {
                const active = notifChartMode === mode;
                return (
                  <TouchableOpacity
                    key={mode}
                    activeOpacity={0.8}
                    onPress={() => setNotifChartMode(mode)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 9,
                      backgroundColor: active ? theme.surface : 'transparent',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: active ? '700' : '500',
                        color: active ? (theme.isDark ? '#FFFFFF' : theme.primary) : theme.textMuted,
                      }}
                    >
                      {mode === 'trend' ? 'Trend' : 'Category'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {notifChartMode === 'category' ? (
            <HorizontalCategoryBarChart
              items={Object.entries(model.categoryNotifs)
                .filter(([, count]) => count > 0)
                .sort((a, b) => b[1] - a[1])
                .map(([c, count]) => ({
                  label: c,
                  value: count,
                  color: getCategoryConfig(c).color,
                }))}
              theme={theme}
            />
          ) : (
            <InteractiveBarChart
              labels={model.raw.notifTrendLabels}
              values={model.raw.notifTrendValues}
              height={200}
              activeColor={theme.accent}
              inactiveColor={theme.accent}
              highlightAll
              valueFormatter={(v) => `${v} notifications`}
              yTickFormatter={(v) => `${v}`}
              theme={theme}
            />
          )}
        </View>

        {/* Card 3: Most Notification-Heavy Apps */}
        <View style={cardStyle}>
          <View style={{ marginBottom: 12 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>
              Most Notification-Heavy
            </Text>
            <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
              Tap an app to inspect daily volume
            </Text>
          </View>

          <View style={{ gap: 10 }}>
            {ranked.slice(0, 5).map((app) => {
              const pct = Math.max(6, Math.round((app.notifs / maxNotif) * 100));
              return (
                <TouchableOpacity
                  key={app.id}
                  activeOpacity={0.75}
                  onPress={() => navigateTo('app-detail', app.id)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}
                >
                  <AppBrandIcon appId={app.id} iconBase64={app.iconBase64} size={17} containerSize={34} borderRadius={12} isDark={isDark} />
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
                      <Text numberOfLines={1} style={{ fontSize: 12.5, fontWeight: '600', color: theme.text }}>
                        {app.name}
                      </Text>
                      <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.textSecondary }}>
                        {app.notifs}
                      </Text>
                    </View>
                    <View style={{ height: 6, borderRadius: 4, backgroundColor: theme.elevated, overflow: 'hidden' }}>
                      <View style={{ width: `${pct}%`, height: '100%', borderRadius: 4, backgroundColor: theme.accent }} />
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    );
  };

  /* ======================================================================= */
  /* TAB 4: DEVICE ACTIVITY & UNLOCKS (MODULAR 3-CARD LAYOUT)                */
  /* ======================================================================= */
  const renderDeviceTab = () => {
    const dev = model.raw.device;
    const unsupported = !dev.supported;

    return (
      <View style={{ gap: 14 }}>
        {unsupported && (
          <View
            style={{
              borderRadius: 22,
              backgroundColor: theme.warningSoftBg,
              borderWidth: 1,
              borderColor: theme.isDark ? 'rgba(180, 105, 14, 0.45)' : '#FDE68A',
              padding: 16,
              flexDirection: 'row',
              gap: 12,
            }}
          >
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                backgroundColor: theme.isDark ? 'rgba(180, 105, 14, 0.35)' : '#FEF3C7',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Smartphone size={18} color={theme.warningText} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: theme.warningText }}>
                Unlock Metrics Unavailable on This Device
              </Text>
              <Text style={{ fontSize: 12, color: theme.warningText, opacity: 0.85, marginTop: 4, lineHeight: 17 }}>
                Some Android OEMs restrict keyguard unlock events. Session timing and app screen time remain unaffected.
              </Text>
            </View>
          </View>
        )}

        {/* Card 1: Unlocks & Usage Sessions */}
        <View style={cardStyle}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 8 }}>
            <View>
              <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>
                Unlocks & Sessions
              </Text>
              <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
                Pickups and session duration
              </Text>
            </View>
            <View
              style={{
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 999,
                backgroundColor: unsupported ? theme.warningSoftBg : theme.successSoftBg,
              }}
            >
              <Text style={{ fontSize: 10.5, fontWeight: '600', color: unsupported ? theme.warningText : theme.successText }}>
                {unsupported ? 'OEM Restricted' : 'Supported'}
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View
              style={[
                styles.kpiTile,
                {
                  padding: 14,
                  backgroundColor: theme.primarySoftBg,
                  borderWidth: 1,
                  borderColor: theme.primarySoftBorder,
                },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Unlock size={13} color={theme.primaryAccent} />
                <Text style={{ fontSize: 11, fontWeight: '600', color: theme.primaryAccent }}>
                  Device Unlocks
                </Text>
              </View>
              <Text style={{ fontSize: 26, fontWeight: '800', color: theme.text, marginTop: 6 }}>
                {unsupported ? 'N/A' : dev.unlocks.toLocaleString()}
              </Text>
              <Text style={{ fontSize: 11, color: theme.textMuted, marginTop: 4 }}>
                {unsupported ? 'Unsupported on OEM' : dev.unlockDelta}
              </Text>
            </View>

            <View style={[styles.kpiTile, { padding: 14, backgroundColor: theme.bg }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Layers size={13} color={theme.textMuted} />
                <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textMuted }}>
                  Usage Sessions
                </Text>
              </View>
              <Text style={{ fontSize: 26, fontWeight: '800', color: theme.text, marginTop: 6 }}>
                {dev.sessions.toLocaleString()}
              </Text>
              <Text style={{ fontSize: 11, color: theme.textMuted, marginTop: 4 }}>
                {dev.avgSession}
              </Text>
            </View>
          </View>
        </View>

        {/* Card 2: Daily Activity Window */}
        <View style={cardStyle}>
          <View style={{ marginBottom: 14 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>
              Daily Activity Window
            </Text>
            <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
              First and last recorded screen usage
            </Text>
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View
              style={{
                flex: 1,
                borderRadius: 16,
                backgroundColor: theme.bg,
                padding: 12,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  backgroundColor: theme.accentLight,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Sunrise size={16} color={theme.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 11, color: theme.textMuted }}>First Activity</Text>
                <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.text, marginTop: 2 }}>
                  {dev.firstActivity}
                </Text>
              </View>
            </View>

            <View
              style={{
                flex: 1,
                borderRadius: 16,
                backgroundColor: theme.bg,
                padding: 12,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  backgroundColor: theme.primaryLight,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Moon size={16} color={theme.primaryAccent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 11, color: theme.textMuted }}>Last Activity</Text>
                <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.text, marginTop: 2 }}>
                  {dev.lastActivity}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Card 3: Unlock Trend Chart */}
        {!unsupported && (
          <View style={cardStyle}>
            <View style={{ marginBottom: 12 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>
                Unlock Trend
              </Text>
              <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
                Device pickup frequency across the selected period
              </Text>
            </View>
            <UnlockTrendLineChart
              labels={dev.trendLabels}
              values={dev.trendValues}
              theme={theme}
            />
          </View>
        )}
      </View>
    );
  };

  /* ======================================================================= */
  /* TAB 5: DISTRACTIONS (MODULAR 3-CARD LAYOUT)                             */
  /* ======================================================================= */
  const renderDistractionsTab = () => {
    const distractingApps = model.appsList
      .filter((a) => getCategoryConfig(a.category).group === 'distraction')
      .sort((a, b) => b.mins - a.mins);
    const maxD = Math.max(distractingApps[0]?.mins || 1, 1);

    return (
      <View style={{ gap: 14 }}>
        {/* Card 1: Study vs. Distraction Balance */}
        <View style={cardStyle}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>
                Study vs. Distraction
              </Text>
              <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
                Balance based on your custom category rules
              </Text>
            </View>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setCategoryModalOpen(true)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: 12,
                backgroundColor: theme.bg,
                borderWidth: 1,
                borderColor: theme.border,
              }}
            >
              <SlidersHorizontal size={13} color={theme.primaryAccent} />
              <Text style={{ fontSize: 12, fontWeight: '600', color: theme.primaryAccent }}>
                Customize
              </Text>
            </TouchableOpacity>
          </View>

          <View style={{ flexDirection: 'row', gap: 12, marginBottom: 16 }}>
            <View
              style={[
                styles.kpiTile,
                {
                  padding: 14,
                  backgroundColor: theme.dangerSoftBg,
                  borderWidth: 1,
                  borderColor: theme.isDark ? 'rgba(198, 54, 54, 0.35)' : '#FECACA',
                },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '600', color: theme.dangerText }}>
                Social & Entertainment
              </Text>
              <Text style={{ fontSize: 23, fontWeight: '800', color: theme.text, marginTop: 6 }}>
                {formatMinutes(model.distractionMins)}
              </Text>
              <Text style={{ fontSize: 11, fontWeight: '500', color: theme.dangerText, marginTop: 4 }}>
                {model.distractionPct}% of screen time
              </Text>
            </View>

            <View
              style={[
                styles.kpiTile,
                {
                  padding: 14,
                  backgroundColor: theme.successSoftBg,
                  borderWidth: 1,
                  borderColor: theme.isDark ? 'rgba(46, 111, 107, 0.35)' : '#A7F3D0',
                },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '600', color: theme.secondary }}>
                Study & Productivity
              </Text>
              <Text style={{ fontSize: 23, fontWeight: '800', color: theme.text, marginTop: 6 }}>
                {formatMinutes(model.studyMins)}
              </Text>
              <Text style={{ fontSize: 11, fontWeight: '500', color: theme.secondary, marginTop: 4 }}>
                {model.studyPct}% of screen time
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
            <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textMuted }}>Study & Productive</Text>
            <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textMuted }}>Other</Text>
            <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textMuted }}>Social & Entertainment</Text>
          </View>
          <View
            style={{
              height: 12,
              borderRadius: 6,
              overflow: 'hidden',
              flexDirection: 'row',
              backgroundColor: theme.elevated,
            }}
          >
            <View style={{ width: `${model.studyPct}%`, height: '100%', backgroundColor: theme.secondary }} />
            <View style={{ width: `${model.neutralPct}%`, height: '100%', backgroundColor: '#94A3B8' }} />
            <View style={{ width: `${model.distractionPct}%`, height: '100%', backgroundColor: '#C63636' }} />
          </View>
        </View>

        {/* Card 2: Category Breakdown (2x2 Grid) */}
        <View style={cardStyle}>
          <View style={{ marginBottom: 14 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>
              Category Breakdown
            </Text>
            <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
              Screen time split across active groups
            </Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {Object.entries(model.categoryTotals)
              .filter(([, mins]) => mins > 0)
              .sort((a, b) => b[1] - a[1])
              .map(([cat, mins]) => {
                const pct = model.totalMins > 0 ? Math.round((mins / model.totalMins) * 100) : 0;
                return (
                  <View
                    key={cat}
                    style={{
                      width: '48%',
                      flexGrow: 1,
                      borderRadius: 16,
                      backgroundColor: theme.bg,
                      borderWidth: 1,
                      borderColor: theme.borderSubtle,
                      padding: 12,
                      gap: 8,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: getCategoryConfig(cat).color }} />
                      <Text numberOfLines={1} style={{ fontSize: 11.5, fontWeight: '600', color: theme.textSecondary, flex: 1 }}>
                        {cat}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <Text style={{ fontSize: 14, fontWeight: '800', color: theme.text }}>
                        {formatMinutesCompact(mins)}
                      </Text>
                      <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textMuted }}>
                        {pct}%
                      </Text>
                    </View>
                  </View>
                );
              })}
          </View>
        </View>

        {/* Card 3: Top Non-Educational Apps */}
        <View style={cardStyle}>
          <View style={{ marginBottom: 12 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>
              Top Non-Educational Apps
            </Text>
            <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
              Highest usage in distracting categories · Tap for details
            </Text>
          </View>

          {distractingApps.length === 0 ? (
            <View style={{ borderRadius: 16, backgroundColor: theme.successSoftBg, padding: 16, alignItems: 'center' }}>
              <Text style={{ fontSize: 12, fontWeight: '600', color: theme.successText, textAlign: 'center' }}>
                No apps are currently categorized under Social & Entertainment.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {distractingApps.slice(0, 5).map((app) => {
                const widthPct = Math.max(8, Math.round((app.mins / maxD) * 100));
                return (
                  <TouchableOpacity
                    key={app.id}
                    activeOpacity={0.75}
                    onPress={() => navigateTo('app-detail', app.id)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}
                  >
                    <AppBrandIcon appId={app.id} iconBase64={app.iconBase64} size={18} containerSize={38} borderRadius={12} isDark={isDark} />
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
                        <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '700', color: theme.text }}>
                          {app.name}
                        </Text>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: theme.dangerText }}>
                          {formatMinutesCompact(app.mins)}
                        </Text>
                      </View>
                      <View style={{ height: 6, borderRadius: 4, backgroundColor: theme.elevated, overflow: 'hidden' }}>
                        <View style={{ width: `${widthPct}%`, height: '100%', borderRadius: 4, backgroundColor: '#C63636' }} />
                      </View>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
                        <Text style={{ fontSize: 10.5, color: theme.textMuted }}>{app.category}</Text>
                        <Text style={{ fontSize: 10.5, color: theme.textMuted }}>
                          {!permissions.notifAccess ? '—' : `${app.notifs} alerts`}
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      </View>
    );
  };

  /* ======================================================================= */
  /* TAB 6: FOCUS LOCK IMPACT (MODULAR 3-CARD LAYOUT)                        */
  /* ======================================================================= */
  const renderFocusTab = () => {
    const f = model.raw.focus;
    const restrictedApps = model.appsList.filter((a) => a.restrictedInFocus);

    return (
      <View style={{ gap: 14 }}>
        {/* Card 1: Focus Lock Impact KPIs */}
        <View style={cardStyle}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 8 }}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>
                  Focus Lock Impact
                </Text>
                <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: theme.secondaryLight }}>
                  <Text style={{ fontSize: 10, fontWeight: '700', color: theme.secondary }}>
                    Study Sakha
                  </Text>
                </View>
              </View>
              <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 3 }}>
                Focus sessions vs. regular device usage
              </Text>
            </View>
            <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: theme.primaryLight }}>
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.primaryAccent }}>
                {f.sessions} Completed
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View
              style={[
                styles.kpiTile,
                {
                  backgroundColor: theme.primarySoftBg,
                  borderWidth: 1,
                  borderColor: theme.primarySoftBorder,
                },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '500', color: theme.primaryAccent }}>
                In Focus Lock
              </Text>
              <Text style={{ fontSize: 17, fontWeight: '800', color: theme.text, marginTop: 4 }}>
                {formatMinutes(model.focusMins)}
              </Text>
            </View>
            <View style={[styles.kpiTile, { backgroundColor: theme.bg }]}>
              <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textMuted }}>
                Outside Focus
              </Text>
              <Text style={{ fontSize: 17, fontWeight: '800', color: theme.text, marginTop: 4 }}>
                {formatMinutes(model.outsideFocusMins)}
              </Text>
            </View>
            <View
              style={[
                styles.kpiTile,
                {
                  backgroundColor: theme.successSoftBg,
                  borderWidth: 1,
                  borderColor: theme.isDark ? 'rgba(30, 126, 78, 0.35)' : '#A7F3D0',
                },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '500', color: theme.successText }}>
                Distraction Δ
              </Text>
              <Text style={{ fontSize: 17, fontWeight: '800', color: theme.successText, marginTop: 4 }}>
                {f.distractionChangePct > 0 ? '+' : ''}
                {f.distractionChangePct}%
              </Text>
            </View>
          </View>
        </View>

        {/* Card 2: Focus vs Outside Focus Comparison Chart */}
        <View style={cardStyle}>
          <View style={{ marginBottom: 10 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>
              Focus vs. Outside Focus
            </Text>
            <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
              Screen time inside completed sessions compared with regular use
            </Text>
          </View>
          <GroupedFocusChart
            labels={f.compLabels}
            inFocus={f.inFocusSeries}
            outsideFocus={f.outsideSeries}
            theme={theme}
          />
        </View>

        {/* Card 3: Restricted Apps & Measurement Note */}
        <View style={cardStyle}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>
                Restricted Apps During Focus
              </Text>
              <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
                Configured rules alongside total recorded usage
              </Text>
            </View>
            <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: theme.primaryLight }}>
              <Text style={{ fontSize: 11, fontWeight: '600', color: theme.primaryAccent }}>
                {restrictedApps.length} apps configured
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
            {restrictedApps.map((app) => (
              <View
                key={app.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 12,
                  backgroundColor: theme.bg,
                  borderWidth: 1,
                  borderColor: theme.border,
                }}
              >
                <ShieldBan size={13} color={theme.primaryAccent} />
                <Text style={{ fontSize: 12, fontWeight: '600', color: theme.text }}>
                  {app.name}{' '}
                  <Text style={{ fontWeight: '400', color: theme.textMuted }}>
                    ({formatMinutesCompact(app.mins)})
                  </Text>
                </Text>
              </View>
            ))}
          </View>

          <View
            style={{
              borderRadius: 16,
              backgroundColor: theme.bg,
              borderWidth: 1,
              borderColor: theme.border,
              padding: 12,
              flexDirection: 'row',
              gap: 8,
            }}
          >
            <Info size={16} color={theme.textMuted} style={{ marginTop: 1 }} />
            <Text style={{ fontSize: 11.5, color: theme.textMuted, flex: 1, lineHeight: 17 }}>
              Restriction rules and actual usage are measured separately. Apps restricted during Focus Lock may still show usage recorded outside active focus windows.
            </Text>
          </View>
        </View>
      </View>
    );
  };

  /* ======================================================================= */
  /* TAB 7: DIGITAL HABITS (MODULAR INSIGHT CARDS)                           */
  /* ======================================================================= */
  const renderHabitsTab = () => {
    const renderHabitIcon = (
      icon: 'award' | 'clock' | 'trending-down' | 'bell' | 'book-open' | 'lightbulb',
      color: string
    ) => {
      switch (icon) {
        case 'award':
          return <Award size={18} color={color} />;
        case 'clock':
          return <Clock size={18} color={color} />;
        case 'trending-down':
          return <TrendingDown size={18} color={color} />;
        case 'bell':
          return <Bell size={18} color={color} />;
        case 'book-open':
          return <BookOpen size={18} color={color} />;
        case 'lightbulb':
          return <Lightbulb size={18} color={color} />;
      }
    };

    return (
      <View style={{ gap: 12 }}>
        <View
          style={[
            cardStyle,
            {
              paddingVertical: 14,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
            },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>
              Your Digital Habits
            </Text>
            <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
              Smart summaries derived from your selected period
            </Text>
          </View>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 999,
              backgroundColor: theme.primaryLight,
            }}
          >
            <Sparkles size={12} color={theme.primaryAccent} />
            <Text style={{ fontSize: 11, fontWeight: '600', color: theme.primaryAccent }}>
              Auto-derived
            </Text>
          </View>
        </View>

        {digitalHabits.map((item) => (
          <View
            key={item.key}
            style={[
              cardStyle,
              {
                padding: 16,
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: 12,
              },
            ]}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 14,
                backgroundColor: item.bg,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {renderHabitIcon(item.icon, item.color)}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.text }}>
                {item.title}
              </Text>
              <Text style={{ fontSize: 12.5, color: theme.textSecondary, marginTop: 4, lineHeight: 18 }}>
                {item.body}
              </Text>
            </View>
          </View>
        ))}
      </View>
    );
  };

  /* ======================================================================= */
  /* VIEW 2: INDIVIDUAL APP ACTIVITY DETAILS SCREEN                          */
  /* ======================================================================= */
  const renderAppDetailView = () => {
    const app = selectedDetailApp;
    const notifMissing = !permissions.notifAccess;
    const histMissing = model.raw.isHistoryPartial;
    const weeklyTotal = app.weeklyMins.reduce((s, v) => s + v, 0);
    const dailyAvg = Math.round(weeklyTotal / 7);
    const notifAvg = Math.round(app.weeklyNotifs.reduce((s, v) => s + v, 0) / 7);
    const deltaSign = app.deltaPct > 0 ? '+' : '';

    return (
      <View style={{ gap: 14 }}>
        {/* Hero Card */}
        <View style={cardStyle}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
              <AppBrandIcon appId={app.id} iconBase64={app.iconBase64} size={28} containerSize={54} borderRadius={18} isDark={isDark} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ fontSize: 19, fontWeight: '800', color: theme.text }}>
                  {app.name}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                  <View style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: theme.primaryLight }}>
                    <Text style={{ fontSize: 11, fontWeight: '600', color: theme.primaryAccent }}>
                      {app.category}
                    </Text>
                  </View>
                  <View style={{ paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: theme.elevated }}>
                    <Text style={{ fontSize: 11, fontWeight: '600', color: theme.textSecondary }}>
                      {app.restrictedInFocus ? 'Restricted in Focus' : 'Allowed in Focus'}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setCategoryModalOpen(true)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: 12,
                backgroundColor: theme.bg,
                borderWidth: 1,
                borderColor: theme.border,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '600', color: theme.text }}>Category</Text>
            </TouchableOpacity>
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
            <View style={[styles.kpiTile, { backgroundColor: theme.primarySoftBg }]}>
              <Text style={{ fontSize: 11, fontWeight: '500', color: theme.primaryAccent }}>
                {model.raw.label} Time
              </Text>
              <Text style={{ fontSize: 19, fontWeight: '800', color: theme.text, marginTop: 4 }}>
                {formatMinutes(app.mins)}
              </Text>
              <Text
                style={{
                  fontSize: 10.5,
                  fontWeight: '600',
                  color: app.deltaPct > 0 ? theme.warningText : theme.successText,
                  marginTop: 3,
                }}
              >
                {deltaSign}
                {app.deltaPct}% vs {model.raw.prevLabel}
              </Text>
            </View>

            <View style={[styles.kpiTile, { backgroundColor: theme.bg }]}>
              <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textMuted }}>
                Share of Total
              </Text>
              <Text style={{ fontSize: 19, fontWeight: '800', color: theme.text, marginTop: 4 }}>
                {app.pct.toFixed(1)}%
              </Text>
              <Text style={{ fontSize: 10.5, color: theme.textMuted, marginTop: 3 }}>
                of screen time
              </Text>
            </View>

            <View style={[styles.kpiTile, { backgroundColor: theme.bg }]}>
              <Text style={{ fontSize: 11, fontWeight: '500', color: theme.textMuted }}>
                Notifications
              </Text>
              <Text style={{ fontSize: 19, fontWeight: '800', color: theme.text, marginTop: 4 }}>
                {notifMissing ? '—' : app.notifs.toLocaleString()}
              </Text>
              <Text style={{ fontSize: 10.5, color: theme.textMuted, marginTop: 3 }}>
                {notifMissing ? 'permission needed' : 'alerts logged'}
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
            <View style={[styles.inlineMetaBox, { backgroundColor: theme.bg }]}>
              <Text style={{ fontSize: 11.5, color: theme.textMuted }}>7-Day Daily Avg</Text>
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.text }}>
                {formatMinutesCompact(dailyAvg)} / day
              </Text>
            </View>
            <View style={[styles.inlineMetaBox, { backgroundColor: theme.bg }]}>
              <Text style={{ fontSize: 11.5, color: theme.textMuted }}>Most Active</Text>
              <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: theme.text, flexShrink: 1, textAlign: 'right' }}>
                {app.peakWindow}
              </Text>
            </View>
          </View>
        </View>

        {/* Weekly Usage Graph */}
        <View style={cardStyle}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <View>
              <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>Weekly Usage</Text>
              <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
                Screen time across the past 7 days
              </Text>
            </View>
            <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: theme.primaryLight }}>
              <Text style={{ fontSize: 11.5, fontWeight: '700', color: theme.primaryAccent }}>
                {formatMinutesCompact(weeklyTotal)} total
              </Text>
            </View>
          </View>

          {histMissing ? (
            <View
              style={{
                borderRadius: 16,
                backgroundColor: theme.bg,
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: theme.border,
                padding: 22,
                alignItems: 'center',
              }}
            >
              <CalendarOff size={26} color={theme.textMuted} />
              <Text style={{ fontSize: 13, fontWeight: '700', color: theme.text, marginTop: 8 }}>
                Usage History Unavailable
              </Text>
              <Text style={{ fontSize: 11.5, color: theme.textMuted, textAlign: 'center', marginTop: 4, lineHeight: 17 }}>
                This application was recently installed or system history has been cleared. Historical trends will appear after 24 hours of tracking.
              </Text>
            </View>
          ) : (
            <InteractiveBarChart
              labels={['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']}
              values={app.weeklyMins}
              height={195}
              selectedIndex={6}
              activeColor={theme.primaryAccent}
              inactiveColor={theme.barInactive}
              valueFormatter={formatMinutes}
              yTickFormatter={(v) => (v >= 60 ? `${(v / 60).toFixed(1)}h` : `${v}m`)}
              theme={theme}
            />
          )}
        </View>

        {/* Daily Notification Activity */}
        <View style={cardStyle}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <View>
              <Text style={{ fontSize: 15, fontWeight: '700', color: theme.text }}>
                Notification Activity
              </Text>
              <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
                Daily aggregate notification volume
              </Text>
            </View>
            <Text style={{ fontSize: 12, fontWeight: '600', color: theme.textMuted }}>
              {notifMissing ? 'Unavailable' : `~${notifAvg} / day`}
            </Text>
          </View>

          {notifMissing ? (
            <View
              style={{
                borderRadius: 16,
                backgroundColor: theme.bg,
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: theme.border,
                padding: 20,
                alignItems: 'center',
              }}
            >
              <Text style={{ fontSize: 12.5, fontWeight: '600', color: theme.text }}>
                Notification Access is Not Connected
              </Text>
              <Text style={{ fontSize: 11.5, color: theme.textMuted, textAlign: 'center', marginTop: 4 }}>
                Enable Notification Access in Device Data Access to track daily alert trends.
              </Text>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => navigateTo('permissions')}
                style={[styles.primaryBtn, { backgroundColor: theme.primary, marginTop: 12, paddingHorizontal: 16 }]}
              >
                <Text style={styles.primaryBtnText}>Open Device Data Access</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <InteractiveBarChart
              labels={['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']}
              values={app.weeklyNotifs}
              height={175}
              activeColor={theme.accent}
              inactiveColor={theme.accent}
              highlightAll
              valueFormatter={(v) => `${v} notifications`}
              yTickFormatter={(v) => `${v}`}
              theme={theme}
            />
          )}
        </View>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => navigateTo('dashboard')}
          style={[
            cardStyle,
            {
              paddingVertical: 14,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            },
          ]}
        >
          <ArrowLeft size={16} color={theme.primaryAccent} />
          <Text style={{ fontSize: 13.5, fontWeight: '600', color: theme.primaryAccent }}>
            Back to Device Usage Analytics
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  /* ======================================================================= */
  /* VIEW 3: DEVICE DATA ACCESS                                              */
  /* ======================================================================= */
  const renderPermissionsView = () => {
    const renderAccessCard = (kind: 'usage' | 'notifications') => {
      const usage = kind === 'usage';
      const connected = usage ? permissions.usageAccess : permissions.notifAccess;
      return (
        <View style={cardStyle}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: usage ? theme.primaryLight : theme.accentLight, alignItems: 'center', justifyContent: 'center' }}>
                {usage ? <Activity size={20} color={theme.primaryAccent} /> : <BellRing size={20} color={theme.accent} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15.5, fontWeight: '700', color: theme.text }}>{usage ? 'Usage Access' : 'Notification Access'}</Text>
                <Text numberOfLines={1} style={{ fontSize: 10.5, color: theme.textMuted, marginTop: 2 }}>{usage ? 'android.permission.PACKAGE_USAGE_STATS' : 'NotificationListenerService'}</Text>
              </View>
            </View>
            <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: connected ? theme.successSoftBg : theme.elevated }}>
              <Text style={{ fontSize: 11.5, fontWeight: '600', color: connected ? theme.successText : theme.textSecondary }}>{connected ? 'Connected' : 'Not Connected'}</Text>
            </View>
          </View>
          <View style={{ marginTop: 14, gap: 7 }}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: theme.textSecondary }}>Purpose in Study Sakha:</Text>
            {(usage
              ? ['Read foreground screen time across installed applications.', 'Read app usage events to measure session length and peak hours.', 'Calculate daily, weekly, and 30-day usage statistics.']
              : ['Count incoming notifications grouped by application.', 'Calculate hourly and daily notification trends.', 'Store only package names and timestamps; notification content is never read.']
            ).map((line) => (
              <View key={line} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                <CheckCircle2 size={14} color={theme.secondary} style={{ marginTop: 2 }} />
                <Text style={{ fontSize: 12, color: theme.textMuted, flex: 1, lineHeight: 17 }}>{line}</Text>
              </View>
            ))}
          </View>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => { void (usage ? deviceUsageAnalytics.openUsageAccessSettings() : deviceUsageAnalytics.openNotificationAccessSettings()); }}
            style={[styles.primaryBtn, { backgroundColor: theme.primary, flexDirection: 'row', gap: 8, marginTop: 16 }]}
          >
            {usage ? <ShieldPlus size={16} color="#FFFFFF" /> : <BellPlus size={16} color="#FFFFFF" />}
            <Text style={styles.primaryBtnText}>{connected ? 'Manage in Android Settings' : 'Enable in Android Settings'}</Text>
          </TouchableOpacity>
        </View>
      );
    };

    return (
      <View style={{ gap: 14 }}>
        {!deviceUsageAnalytics.isAvailable && (
          <View style={[cardStyle, { backgroundColor: theme.warningSoftBg, borderColor: theme.warningText }]}> 
            <Text style={{ fontSize: 13, fontWeight: '700', color: theme.warningText }}>Android device tracking unavailable</Text>
            <Text style={{ fontSize: 12, color: theme.warningText, marginTop: 4 }}>Live usage analytics requires the Study Sakha Android build.</Text>
          </View>
        )}
        {renderAccessCard('usage')}
        {renderAccessCard('notifications')}
        <View style={cardStyle}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Lock size={16} color={theme.secondary} />
            <Text style={{ fontSize: 14, fontWeight: '700', color: theme.text }}>Privacy & Data Accuracy</Text>
          </View>
          <View style={{ gap: 10 }}>
            {[
              ['Processed Locally', 'All device usage statistics are computed directly on your Android device.'],
              ['No Message Content Stored', 'Notification text, sender names, and previews are strictly ignored and never saved.'],
              ['You Control Permissions', 'Revoke access anytime through Android system settings.'],
              ['Device-Dependent Accuracy', 'Analytics completeness depends on Android retention and manufacturer capabilities.'],
            ].map(([title, desc]) => (
              <View key={title} style={{ borderRadius: 16, backgroundColor: theme.bg, padding: 13, flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                <Info size={16} color={theme.primaryAccent} style={{ marginTop: 2 }} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 12.5, fontWeight: '600', color: theme.text }}>{title}</Text>
                  <Text style={{ fontSize: 11.5, color: theme.textMuted, marginTop: 2, lineHeight: 16 }}>{desc}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
        <TouchableOpacity activeOpacity={0.85} onPress={() => navigateTo('dashboard')} style={[styles.primaryBtn, { backgroundColor: theme.primary, flexDirection: 'row', gap: 8, paddingVertical: 14 }]}>
          <LayoutDashboard size={16} color="#FFFFFF" />
          <Text style={styles.primaryBtnText}>Return to Analytics Dashboard</Text>
        </TouchableOpacity>
      </View>
    );
  };

  /* ======================================================================= */
  /* MAIN RENDER                                                             */
  /* ======================================================================= */
  const edgeStateContent = view === 'dashboard' ? renderGlobalEdgeState() : null;

  return (
    <Shell active="DeviceUsageAnalytics" title="" scroll={false} tabletSidebarOnly>
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar
        barStyle={theme.isDark ? 'light-content' : 'dark-content'}
        backgroundColor={theme.surface}
        translucent={false}
      />

      {/* ================================================================= */}
      {/* STICKY ANDROID-NATIVE TOP APP BAR                                 */}
      {/* ================================================================= */}
      <View
        style={{
          backgroundColor: theme.surface,
          borderBottomWidth: 1,
          borderBottomColor: theme.border,
          zIndex: 20,
          paddingTop: insets.top || (Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0),
        }}
      >
        <View
          style={{
            height: 60,
            paddingHorizontal: 10,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 6,
          }}
        >
          {/* Left: Back + Title */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <TouchableOpacity
              accessibilityLabel="Navigate back"
              onPress={handleBackPress}
              style={styles.iconBtn}
            >
              <ArrowLeft size={20} color={theme.text} />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '700', color: theme.text }}>
                  {headerMeta.title}
                </Text>
                {headerMeta.showBadge && (
                  <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: theme.primaryLight }}>
                    <Text style={{ fontSize: 10, fontWeight: '600', color: theme.primaryAccent }}>
                      Focus Lock
                    </Text>
                  </View>
                )}
              </View>
              <Text numberOfLines={1} style={{ fontSize: 11.5, color: theme.textMuted }}>
                {headerMeta.subtitle}
              </Text>
            </View>
          </View>

          {/* Right: Refresh, More */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            {headerMeta.showRefresh && (
              <TouchableOpacity
                accessibilityLabel="Refresh analytics data"
              onPress={triggerLiveRefresh}
                style={styles.iconBtn}
              >
                <Animated.View style={{ transform: [{ rotate: spinRotate }] }}>
                  <RefreshCw size={17} color={theme.textSecondary} />
                </Animated.View>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              accessibilityLabel="More options"
              onPress={() => setMoreMenuOpen(true)}
              style={styles.iconBtn}
            >
              <MoreVertical size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Horizontal Feature Tab Bar (Dashboard Only) */}
        {view === 'dashboard' && (
          <View style={{ borderTopWidth: 1, borderTopColor: theme.borderSubtle }}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 8, gap: 6 }}
            >
              {TABS.map(({ key, label, Icon }) => {
                const active = activeTab === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => switchTab(key)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      paddingHorizontal: 13,
                      paddingVertical: 8,
                      borderRadius: 12,
                      backgroundColor: active ? theme.primary : 'transparent',
                    }}
                  >
                    <Icon size={14} color={active ? '#FFFFFF' : theme.textSecondary} />
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '600',
                        color: active ? '#FFFFFF' : theme.textSecondary,
                      }}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}
      </View>

      {/* ================================================================= */}
      {/* SCROLLABLE MAIN CONTENT                                           */}
      {/* ================================================================= */}
      <ScrollView
        ref={mainScrollRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 14,
          paddingTop: 14,
          paddingBottom: Math.max(insets.bottom, 24) + 16,
          width: '100%',
          gap: 14,
        }}
      >
        <ResponsiveContainer variant="wide" maxWidth={1120} padded={false} contentStyle={{ gap: 14 }}>
        <View style={{ gap: 14 }}>
          {view === 'dashboard' && (
            <>
              {/* Time Period Segmented Selector */}
              <View style={{ gap: 8 }}>
                <View
                  style={{
                    flexDirection: 'row',
                    padding: 4,
                    borderRadius: 16,
                    backgroundColor: theme.isDark ? theme.surface : '#E5E9F0',
                    borderWidth: 1,
                    borderColor: theme.border,
                  }}
                >
                  {([
                    { key: 'today', label: 'Today' },
                    { key: 'yesterday', label: 'Yesterday' },
                    { key: '7days', label: '7 Days' },
                    { key: '30days', label: '30 Days' },
                  ] as { key: PeriodKey; label: string }[]).map((opt) => {
                    const active = period === opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        onPress={() => {
                          setPeriod(opt.key);
                          setSelectedBarIndex(null);
                        }}
                        style={{
                          flex: 1,
                          paddingVertical: 8,
                          borderRadius: 12,
                          alignItems: 'center',
                          backgroundColor: active
                            ? theme.isDark
                              ? theme.elevated
                              : theme.surface
                            : 'transparent',
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: active ? '700' : '500',
                            color: active
                              ? theme.isDark
                                ? '#FFFFFF'
                                : theme.primary
                              : theme.textMuted,
                          }}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4 }}>
                  <Calendar size={14} color={theme.textMuted} />
                  <Text style={{ fontSize: 12, fontWeight: '500', color: theme.textMuted }}>
                    {model.raw.dateRange}
                  </Text>
                </View>
              </View>

              {/* Global Edge State OR Active Tab Content */}
              {edgeStateContent ? (
                edgeStateContent
              ) : (
                <>
                  {activeTab === 'overview' && renderOverviewTab()}
                  {activeTab === 'apps' && renderAppsTab()}
                  {activeTab === 'notifications' && renderNotificationsTab()}
                  {activeTab === 'device' && renderDeviceTab()}
                  {activeTab === 'distraction' && renderDistractionsTab()}
                  {activeTab === 'focus' && renderFocusTab()}
                  {activeTab === 'habits' && renderHabitsTab()}
                </>
              )}
            </>
          )}

          {view === 'app-detail' && renderAppDetailView()}
          {view === 'permissions' && renderPermissionsView()}
        </View>
        </ResponsiveContainer>
      </ScrollView>

      {/* ================================================================= */}
      {/* MODAL 1: MORE OPTIONS MENU                                        */}
      {/* ================================================================= */}
      <Modal
        visible={moreMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMoreMenuOpen(false)}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.35)' }}
          onPress={() => setMoreMenuOpen(false)}
        >
          <View
            style={{
              position: 'absolute',
              top: Platform.OS === 'ios' ? 104 : 62,
              right: 12,
              width: 265,
              borderRadius: 20,
              backgroundColor: theme.isDark ? theme.elevated : theme.surface,
              borderWidth: 1,
              borderColor: theme.border,
              paddingVertical: 6,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 8 },
              shadowOpacity: 0.2,
              shadowRadius: 18,
              elevation: 10,
            }}
          >
            {[
              {
                Icon: ShieldCheck,
                color: theme.primaryAccent,
                title: 'Device Data Access',
                sub: 'Usage & Notification permissions',
                onPress: () => navigateTo('permissions'),
              },
              {
                Icon: SlidersHorizontal,
                color: theme.secondary,
                title: 'App Categories',
                sub: 'Customize study vs distraction rules',
                onPress: () => {
                  setMoreMenuOpen(false);
                  setCategoryModalOpen(true);
                },
              },
            ].map(({ Icon, color, title, sub, onPress }) => (
              <TouchableOpacity
                key={title}
                activeOpacity={0.75}
                onPress={onPress}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 11 }}
              >
                <Icon size={17} color={color} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13.5, fontWeight: '600', color: theme.text }}>{title}</Text>
                  <Text style={{ fontSize: 11, color: theme.textMuted }}>{sub}</Text>
                </View>
              </TouchableOpacity>
            ))}

            <View style={{ height: 1, backgroundColor: theme.border, marginVertical: 4 }} />

            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => {
                setMoreMenuOpen(false);
                handleCopySummary();
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 11 }}
            >
              <Copy size={16} color={theme.textMuted} />
              <Text style={{ fontSize: 13.5, fontWeight: '600', color: theme.text }}>
                Copy Usage Summary
              </Text>
            </TouchableOpacity>

          </View>
        </Pressable>
      </Modal>

      {/* ================================================================= */}
      {/* MODAL 2: CONFIGURE APP CATEGORIES BOTTOM SHEET                    */}
      {/* ================================================================= */}
      <Modal
        visible={categoryModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCategoryModalOpen(false)}
      >
        <View
          style={[
            styles.modalBackdrop,
            isTablet ? { justifyContent: 'center', paddingHorizontal: 24 } : undefined,
          ]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setCategoryModalOpen(false)} />
          <View
            style={[
              styles.bottomSheet,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                maxHeight: Math.round(height * (isShortViewport ? 0.92 : 0.84)),
                ...(isTablet
                  ? { maxWidth: 540, width: '100%', alignSelf: 'center', borderRadius: 24 }
                  : {}),
              },
            ]}
          >
            <View style={[styles.sheetHeader, { borderBottomColor: theme.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: theme.text }}>
                  Configure App Categories
                </Text>
                <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
                  Customize how Study Sakha classifies study vs. distraction apps
                </Text>
              </View>
              <TouchableOpacity onPress={() => setCategoryModalOpen(false)} style={styles.iconBtn}>
                <X size={20} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
              {model.appsList.map((meta) => {
                const currentCat = getAppCategory(meta.id);
                return (
                  <View
                    key={meta.id}
                    style={{
                      borderRadius: 16,
                      backgroundColor: theme.bg,
                      borderWidth: 1,
                      borderColor: theme.borderSubtle,
                      padding: 12,
                      gap: 10,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <AppBrandIcon appId={meta.id} iconBase64={meta.iconBase64} size={18} containerSize={36} borderRadius={11} isDark={isDark} />
                      <Text style={{ fontSize: 13.5, fontWeight: '700', color: theme.text }}>
                        {meta.name}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {Array.from(new Set([...CUSTOMIZABLE_CATEGORIES, ...model.activeCategories])).map((cat) => {
                        const active = currentCat === cat;
                        return (
                          <TouchableOpacity
                            key={cat}
                            activeOpacity={0.8}
                            onPress={() => {
                              const next = { ...customCategories, [meta.id]: cat };
                              setCustomCategories(next);
                              void AsyncStorage.setItem(getUserScopedStorageKey('study-sakha-app-category-overrides-v1', state.user?.id), JSON.stringify(next));
                              showToast('App category rule updated');
                            }}
                            style={{
                              paddingHorizontal: 10,
                              paddingVertical: 6,
                              borderRadius: 10,
                              backgroundColor: active ? theme.primary : theme.surface,
                              borderWidth: 1,
                              borderColor: active ? theme.primary : theme.border,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 11,
                                fontWeight: active ? '700' : '500',
                                color: active ? '#FFFFFF' : theme.textSecondary,
                              }}
                            >
                              {cat}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </ScrollView>

            <View
              style={[
                styles.sheetFooter,
                { borderTopColor: theme.border, backgroundColor: theme.bg },
              ]}
            >
              <TouchableOpacity
                onPress={() => {
                  setCustomCategories({});
                  void AsyncStorage.removeItem(getUserScopedStorageKey('study-sakha-app-category-overrides-v1', state.user?.id));
                  showToast('Category rules reset to defaults');
                }}
              >
                <Text style={{ fontSize: 12.5, fontWeight: '600', color: theme.textSecondary }}>
                  Reset Defaults
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setCategoryModalOpen(false)}
                style={[styles.primaryBtn, { backgroundColor: theme.primary, paddingHorizontal: 22 }]}
              >
                <Text style={styles.primaryBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ================================================================= */}
      {/* MODAL 4: FOCUS LOCK MODULE RETURN SHEET                           */}
      {/* ================================================================= */}
      <Modal
        visible={focusLockModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFocusLockModalOpen(false)}
      >
        <View
          style={[
            styles.modalBackdrop,
            isTablet ? { justifyContent: 'center', paddingHorizontal: 24 } : undefined,
          ]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setFocusLockModalOpen(false)} />
          <View
            style={[
              styles.bottomSheet,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                padding: 20,
                gap: 14,
                maxHeight: Math.round(height * (isShortViewport ? 0.92 : 0.84)),
                ...(isTablet
                  ? { maxWidth: 540, width: '100%', alignSelf: 'center', borderRadius: 24 }
                  : {}),
              },
            ]}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: theme.primary, alignItems: 'center', justifyContent: 'center' }}>
                  <Shield size={20} color="#FFFFFF" />
                </View>
                <View>
                  <Text style={{ fontSize: 15.5, fontWeight: '700', color: theme.text }}>
                    Study Sakha · Focus Lock
                  </Text>
                  <Text style={{ fontSize: 12, color: theme.textMuted }}>
                    Parent module navigation preview
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setFocusLockModalOpen(false)} style={styles.iconBtn}>
                <X size={18} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={{ fontSize: 12.5, color: theme.textSecondary, lineHeight: 19 }}>
              In the production Study Sakha Android app, tapping Back returns to the{' '}
              <Text style={{ fontWeight: '700', color: theme.text }}>Focus Lock</Text> home screen where students start timed focus sessions and manage blocked apps.
            </Text>

            <View
              style={{
                borderRadius: 16,
                backgroundColor: theme.bg,
                padding: 14,
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <View>
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: theme.text }}>
                  Next Scheduled Focus
                </Text>
                <Text style={{ fontSize: 11.5, color: theme.textMuted, marginTop: 2 }}>
                  Evening Revision · 7:00 PM – 9:00 PM
                </Text>
              </View>
              <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: theme.successSoftBg }}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: theme.successText }}>Ready</Text>
              </View>
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setFocusLockModalOpen(false)}
              style={[styles.primaryBtn, { backgroundColor: theme.primary, paddingVertical: 13 }]}
            >
              <Text style={styles.primaryBtnText}>Stay in Device Usage Analytics</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ================================================================= */}
      {/* NON-BLOCKING TOAST NOTIFICATIONS (NO NATIVE ALERT)                */}
      {/* ================================================================= */}
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          bottom: 22,
          left: 20,
          right: 20,
          alignItems: 'center',
          gap: 8,
        }}
      >
        {toasts.map((t) => {
          const bg =
            t.tone === 'success'
              ? theme.secondary
              : t.tone === 'warning'
                ? theme.accent
                : theme.isDark
                  ? '#F1F5F9'
                  : '#111827';
          const fg =
            t.tone === 'default' && theme.isDark ? '#0F172A' : '#FFFFFF';
          return (
            <View
              key={t.id}
              style={{
                backgroundColor: bg,
                paddingHorizontal: 16,
                paddingVertical: 11,
                borderRadius: 16,
                maxWidth: 360,
                width: '100%',
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 6 },
                shadowOpacity: 0.22,
                shadowRadius: 12,
                elevation: 8,
              }}
            >
              <Text style={{ fontSize: 12.5, fontWeight: '600', color: fg }}>
                {t.message}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
    </Shell>
  );
};

/* ========================================================================= */
/* 8. BASE STYLESHEET                                                        */
/* ========================================================================= */

const styles = StyleSheet.create({
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subMetricTile: {
    flex: 1,
    borderRadius: 16,
    padding: 11,
  },
  kpiTile: {
    flex: 1,
    borderRadius: 16,
    padding: 12,
  },
  inlineMetaBox: {
    flex: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  primaryBtn: {
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  secondaryBtn: {
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  bottomSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    overflow: 'hidden',
  },
  sheetHeader: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sheetFooter: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});

export default DeviceUsageAnalyticsScreen;
