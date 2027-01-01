/**
 * ============================================================================
 * STUDY SAKHA — ADVANCED FOCUS LOCK SYSTEM (REACT NATIVE + TYPESCRIPT)
 * ============================================================================
 * Pixel-accurate React Native / Expo migration of the Study Sakha Focus Lock
 * prototype. Zero UI redesigns, zero omitted features, 100% native RN primitives.
 *
 * REQUIRED EXPO / RN PACKAGES:
 *   - react-native-svg
 *   - expo-linear-gradient
 *   - lucide-react-native
 *   - (Optional persistence) @react-native-async-storage/async-storage
 *
 * MODULAR ARCHITECTURE NOTE:
 * Organized into clear, copy-pasteable module sections so it runs immediately
 * as a single drop-in screen or can be split directly into:
 *   types/index.ts | utils/time.ts | services/* | components/* | FocusLockScreen.tsx
 * ============================================================================
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from 'react';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  View,
  ScrollView,
  Modal,
  KeyboardAvoidingView,
  StatusBar,
  StyleSheet,
  Platform,
  useWindowDimensions,
  AppState,
  Image,
  Pressable,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, {
  Circle,
  Ellipse,
  Path,
  Defs,
  RadialGradient,
  LinearGradient as SvgLinearGradient,
  Stop,
  Rect,
  Line,
  Text as SvgText,
  G,
} from 'react-native-svg';
import {
  Shield,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Timer,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Check,
  X,
  Calendar,
  BarChart3,
  Sliders,
  Zap,
  Phone,
  Smartphone,
  Globe,
  AlertTriangle,
  Info,
  Coffee,
  Target,
  Layers,
  TrendingUp,
  Cpu,
  RefreshCw,
} from 'lucide-react-native';
import { Shell } from '../components/Shell';
import { ResponsiveContainer, SplitView } from '../components/layout';
import { useResponsiveLayout } from '../study-sakha-design-system-native/src/theme/tokens/dimensions';
import { type FocusHistoryRecord } from '../lib/focusHistory';
import { getUserScopedStorageKey, useStore } from '../lib/store';
import type { AppNavigation, AppRoute } from '../lib/navigation';
import {
  focusLockNative,
  subscribeFocusLockEvent,
  type BlockingStatus,
  buildFocusLockSchedules,
  type EmergencyAccessState,
  type ReminderSuspensionInfo,
} from '../lib/focusLockNative';
import { getAccessibilityServiceHealth } from '../lib/focusLockHealth';
import { supabase } from '../lib/supabase';
import {
  BlockStudySakhaUninstall,
  type NativeUninstallProtectionStatus,
  type SupabaseLikeClient,
} from '../components/focus-lock/BlockStudySakhaUninstall';
import { useOptionalTrustedControl } from '../src/features/trustedControl/TrustedControlContext';
import { createDefaultStudentConfig } from '../src/features/trustedControl/constants';
import { TrustedControlEntrySection } from '../src/features/trustedControl/components/TrustedControlEntrySection';
import { LockedSettingDialog } from '../src/features/trustedControl/components/Modals';
import { useTrustedControlTheme } from '../src/features/trustedControl/theme';
import { formatUsageDuration } from '../lib/focusLockUsageLimits';
import {
  buildPredefinedProfiles,
  resolveEffectiveBlockedPackages,
  type FocusLockProfile,
} from '../lib/focusLockP2Helpers';
import { clearExitPin, isValidExitPin, loadExitPin, saveExitPin, verifyExitPin } from '../lib/focusLockPin';
import { FOCUS_LOCK_STORAGE_KEY, resolveMigratedFocusLockPermissions } from '../lib/focusLockSnapshot';
import { logFocusDiagnostic } from '../lib/focusDiagnostics';
import { useTheme, type Palette } from '../lib/theme';
import { formatFocusClock, useOptionalFocusSession } from '../lib/focusSession';
import { AppFilterChips } from '../components/AppFilterChips';
import { DailyLimitBottomSheet } from '../components/DailyLimitBottomSheet';
import { InternetProtectionCard } from '../components/InternetProtectionCard';
import { VpnRecoveryModal } from '../components/VpnRecoveryModal';
import { NormalScheduleButton } from '../components/NormalScheduleButton';
import { NormalSchedulesBottomSheet } from '../components/NormalSchedulesBottomSheet';
import { getVpnStatus, requestAndroidVpnPermission, subscribeVpnStateChanges, syncInternetBlockedPackages } from '../services/internetProtectionBridge';
import { getAppStatusBadge, getEffectiveInternetBlockedPackages, filterManagedApps } from '../utils/appProtectionHelpers';
import type { AppFilterType, InternetProtectionState } from '../types/internetProtection';
import type { NormalModeSchedule, NormalScheduleRuntimeStatus } from '../types/normalSchedule';
import { evaluateNormalScheduleStatus } from '../utils/normalScheduleHelpers';
import {
  SSDSBadge,
  SSDSButton,
  SSDSCard,
  SSDSIcon,
  SSDSIconButton,
  SSDSListItem,
  SSDSSearchInput,
  SSDSSegmentedControl,
  SSDSScreenHeader,
  SSDSSurface,
  SSDSSwitch,
  SSDSText,
  SSDSText as Text,
  SSDSTextInput,
  useSSDSTheme,
} from '../lib/ssds';

/* ============================================================================
 * MODULE 1: TYPES (types/index.ts)
 * ========================================================================== */

export type ScreenName =
  | 'home'
  | 'apps'
  | 'strict'
  | 'analytics'
  | 'content'
  | 'settings'
  | 'restriction';

export type AnalyticsRange = 'Daily' | 'Weekly' | 'Monthly';
export type AppStrategy = 'block' | 'allow';
export type PermissionStatusType =
  | 'Granted'
  | 'Not Granted'
  | 'Restricted'
  | 'Needs Attention'
  | 'Disconnected'
  | 'Initialization Failed'
  | 'Checking'
  | 'Unknown'
  | 'Unavailable';

export interface InstalledApp {
  id: string;
  name: string;
  pkg: string;
  iconBase64?: string;
  category: string;
  dailyMins: number;
  usedMs?: number;
  limitMins?: number;
  suspendedUntilMs?: number;
  suspensionDuration?: string;
  recent: boolean;
  distracting: boolean;
  gradientColors: [string, string];
  short: string;
}

export interface BlockingMode {
  id: string;
  name: string;
  tag: string;
  desc: string;
  icon: keyof typeof MODE_ICONS;
  strictDefault: number;
  supported?: boolean;
  unsupportedReason?: string;
}

export interface PermissionItem {
  id: string;
  name: string;
  status: PermissionStatusType;
  desc: string;
  why: string;
  statusReason?: string;
}

export interface StrictConfig {
  preventAccidental: boolean;
  cooldownMins: number;
  pinProtection: boolean;
  trustedApproval: boolean;
  commitmentConfirm: boolean;
  limitEmergencyExits: boolean;
  lockProfileEdit: boolean;
  lockScheduleEdit: boolean;
  confirmEmergency: boolean;
  syncPomodoro: boolean;
}

export interface ContentRules {
  websiteBlocking: boolean;
  customUrls: string[];
  keywords: string[];
}

export interface NotifSettings {
  dndIntegration: boolean;
  allowSelectedCalls: boolean;
  allowEmergencyContacts: boolean;
  suppressNotifications: boolean;
  sessionStartNotif: boolean;
  sessionCompleteNotif: boolean;
  breakReminders: boolean;
  lockStatusPersistent: boolean;
  restartRecovery: boolean;
}

export interface FocusTrendPoint {
  label: string;
  focusMins: number;
  completion: number;
}

export interface AppAttemptPoint {
  app: string;
  attempts: number;
  actualMins: number;
}

export interface AnalyticsRangeData {
  summary: {
    blockedTime: string;
    blockedAttempts: number | null;
    sessionsCompleted: number;
    longestSession: string;
    focusScore: number;
    scoreDelta: string;
    mostDistractingApp: string;
    mostDistractingTime: string;
    unlockAttempts: number;
    emergencyBreaks: number;
    consistency: string;
    streak: number;
    actualDistractionUsage: string;
    estimatedTimeReclaimed: string;
  };
  focusTrend: FocusTrendPoint[];
  appAttempts: AppAttemptPoint[];
}

export interface HeatmapData {
  slots: string[];
  rows: { day: string; vals: number[] }[];
}

/* ============================================================================
 * MODULE 2: THEME PALETTE (EXACT 1:1 MATCH WITH ORIGINAL TAILWIND TOKENS)
 * ========================================================================== */

interface ThemePalette {
  isDark: boolean;
  screenBg: string;
  headerBg: string;
  cardBg: string;
  surfaceBg: string;
  surfaceElevated: string;
  border: string;
  borderSubtle: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  navBg: string;
  indigo: string;
  indigoLight: string;
  indigoSoft: string;
  indigoBorder: string;
  emerald: string;
  emeraldSoft: string;
  rose: string;
  roseSoft: string;
  amber: string;
  amberSoft: string;
  teal: string;
  tealSoft: string;
  violet: string;
  sky: string;
}

function getTheme(colors: Palette, isDark: boolean): ThemePalette {
  return {
    isDark,
    screenBg: colors.bg,
    headerBg: colors.surface,
    cardBg: colors.surface,
    surfaceBg: colors.surfaceAlt,
    surfaceElevated: colors.surfaceInteractive,
    border: colors.border,
    borderSubtle: colors.borderSubtle,
    textPrimary: colors.text,
    textSecondary: colors.textSecondary,
    textMuted: colors.textMuted,
    navBg: colors.surface,
    indigo: colors.brandPrimary,
    indigoLight: colors.brandPrimary,
    indigoSoft: colors.selectedSurface,
    indigoBorder: colors.focusRing,
    emerald: colors.success,
    emeraldSoft: 'rgba(16, 185, 129, 0.14)',
    rose: colors.danger,
    roseSoft: 'rgba(244, 63, 94, 0.14)',
    amber: colors.warning,
    amberSoft: 'rgba(245, 158, 11, 0.14)',
    teal: colors.teal,
    tealSoft: 'rgba(20, 184, 166, 0.14)',
    violet: colors.purple,
    sky: colors.info,
  };
}

/* ============================================================================
 * MODULE 3: REACT NATIVE PERSISTENCE ADAPTER (STOREPROVIDER READY)
 * ========================================================================== */

interface PersistenceAdapter {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
}

export const FocusLockStorage: PersistenceAdapter = AsyncStorage;

/* ============================================================================
 * MODULE 4: SERVICE ABSTRACTION LAYER (services/*)
 * ========================================================================== */

export const AppDiscoveryService = {
  getInstalledApps(): InstalledApp[] {
    // Web does not expose Android package discovery.
    return [];
  },
  getCategories(): string[] {
    return ['All', 'Installed Apps'];
  },
};

export const AppBlockingService = {
  getBlockingModes(): BlockingMode[] {
    return [
      { id: 'quick', name: 'Quick Lock', tag: 'Instant', desc: 'Choose the selected app profile and strictness settings.', icon: 'Zap', strictDefault: 1, supported: true },
      { id: 'strict', name: 'Strict Lock', tag: 'High Discipline', desc: 'Prevents casual cancellation and locks active rules.', icon: 'Lock', strictDefault: 2, supported: true },
      { id: 'allowlist', name: 'Allowlist Mode', tag: 'Minimalist', desc: 'Only selected essential study apps remain accessible.', icon: 'ShieldCheck', strictDefault: 2, supported: true },
      { id: 'pomodoro', name: 'Pomodoro Blocking', tag: 'Cyclic', desc: 'Uses this blocking profile; Focus Centre owns focus and break timing.', icon: 'Timer', strictDefault: 1, supported: true },
      { id: 'deep', name: 'Deep Focus', tag: 'Exam Sprint', desc: 'Level 3 Extreme shield with DND integration when authorized.', icon: 'Target', strictDefault: 3, supported: true },
      { id: 'scheduled', name: 'Scheduled Blocking', tag: 'Planner-linked', desc: 'Activates the selected profile during timed Planner tasks and classes when enabled.', icon: 'Calendar', strictDefault: 2, supported: true },
      { id: 'custom', name: 'Custom Blocking', tag: 'Unsupported', desc: 'Advanced launch rules are unavailable; per-app daily usage limits are supported.', icon: 'Sliders', strictDefault: 1, supported: false, unsupportedReason: 'Advanced launch rules are not supported in this build.' },
      { id: 'emergency', name: 'Emergency Focus', tag: 'Safety', desc: 'Emergency access is available in Focus Centre while protection is active.', icon: 'ShieldAlert', strictDefault: 2, supported: true },
    ];
  },
};

export const PermissionService = {
  getInitialPermissions(): PermissionItem[] {
    return [
      { id: 'accessibility', name: 'Accessibility Service', status: 'Needs Attention', desc: 'Displays Focus Lock intervention over distracting apps.', why: 'Enables instant shield activation and blocked-app detection.' },
      { id: 'usage', name: 'Usage Access', status: 'Needs Attention', desc: 'Provides daily screen-time totals and app usage statistics.', why: 'Accessibility detects foreground app changes; Usage Access supplies usage history.' },
      { id: 'exact_alarm', name: 'Exact Alarm Access', status: 'Needs Attention', desc: 'Delivers session expiration alarms on time on Android 12+.', why: 'Prevents delayed session endings when the device enters Doze.' },
      { id: 'notification', name: 'Notification Permission', status: 'Needs Attention', desc: 'Allows session status and completion alerts.', why: 'Required for reliable background session notifications.' },
      { id: 'battery', name: 'Battery Optimization', status: 'Needs Attention', desc: 'Shows whether Android battery optimization is exempted for Study Sakha.', why: 'An exemption can reduce some background limits, but does not guarantee Accessibility Service persistence.' },
      { id: 'dnd', name: 'Do Not Disturb Access', status: 'Needs Attention', desc: 'Optional: silences distracting notifications during Focus Lock when enabled.', why: 'Only needed to change and restore Android Do Not Disturb policy.' },
    ];
  },
};

export const NotificationService = {
  getInitialSettings(): NotifSettings {
    return {
      dndIntegration: false,
      allowSelectedCalls: false,
      allowEmergencyContacts: false,
      suppressNotifications: false,
      sessionStartNotif: false,
      sessionCompleteNotif: false,
      breakReminders: false,
      lockStatusPersistent: false,
      restartRecovery: false,
    };
  },
};

/* ============================================================================
 * MODULE 5: UTILITIES (utils/time.ts)
 * ========================================================================== */

const MODE_ICONS = {
  Zap,
  Lock,
  ShieldCheck,
  Timer,
  Target,
  Calendar,
  Sliders,
  ShieldAlert,
};

function formatElapsedHms(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remaining = total % 60;
  return [hours, minutes, remaining].map((value) => String(value).padStart(2, '0')).join(':');
}

export function resolveBlockedPackages(
  apps: readonly InstalledApp[],
  selectedAppIds: readonly string[],
  strategy: AppStrategy,
): string[] {
  const selectedSet = new Set(selectedAppIds);
  if (strategy === 'allow') {
    return apps.filter((app) => !selectedSet.has(app.id)).map((app) => app.pkg);
  }
  return apps.filter((app) => selectedSet.has(app.id)).map((app) => app.pkg);
}

/* ============================================================================
 * MODULE 6: REUSABLE DESIGN COMPONENTS (components/*)
 * ========================================================================== */

/**
 * Custom Pill Toggle Switch (Preserves exact 40x20 rounded pill aesthetic)
 */
function PillToggle({
  value,
  onToggle,
  accessibilityLabel,
}: {
  value: boolean;
  onToggle: () => void;
  activeColor?: string;
  isDark: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <SSDSSwitch
      checked={value}
      onChange={onToggle}
      accessibilityLabel={accessibilityLabel}
      style={{ minHeight: 44 }}
    />
  );
}

/**
 * 1. SakhaOwl3D — Exact 1:1 react-native-svg vector port
 */
export function SakhaOwl3D({ mood = 'calm', size = 56 }: { mood?: 'calm' | 'celebrate' | 'alert'; size?: number }) {
  const eyeGlow = mood === 'celebrate' ? '#34D399' : mood === 'alert' ? '#FBBF24' : '#818CF8';
  return (
    <Svg width={size} height={size} viewBox="0 0 80 80">
      <Defs>
        <RadialGradient id="owlBody" cx="35%" cy="28%" r="72%">
          <Stop offset="0%" stopColor="#4F46E5" />
          <Stop offset="55%" stopColor="#312E81" />
          <Stop offset="100%" stopColor="#1E1B4B" />
        </RadialGradient>
        <RadialGradient id="owlBelly" cx="50%" cy="30%" r="65%">
          <Stop offset="0%" stopColor="#E0E7FF" />
          <Stop offset="100%" stopColor="#A5B4FC" />
        </RadialGradient>
        <SvgLinearGradient id="owlBeak" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#FCD34D" />
          <Stop offset="100%" stopColor="#D97706" />
        </SvgLinearGradient>
      </Defs>
      <Circle cx="40" cy="42" r="34" fill={eyeGlow} fillOpacity={0.14} />
      <Path d="M18 24 L27 12 L33 23 Z" fill="#312E81" />
      <Path d="M62 24 L53 12 L47 23 Z" fill="#312E81" />
      <Ellipse cx="40" cy="45" rx="25" ry="26" fill="url(#owlBody)" />
      <Ellipse cx="40" cy="54" rx="15" ry="14" fill="url(#owlBelly)" fillOpacity={0.92} />
      <Path d="M34 51 Q40 55 46 51" stroke="#4338CA" strokeWidth={1.8} strokeLinecap="round" opacity={0.45} fill="none" />
      <Path d="M35 57 Q40 61 45 57" stroke="#4338CA" strokeWidth={1.8} strokeLinecap="round" opacity={0.35} fill="none" />
      <Path d="M16 40 C11 49 14 59 22 61 C20 53 20 45 16 40 Z" fill="#1E1B4B" />
      <Path d="M64 40 C69 49 66 59 58 61 C60 53 60 45 64 40 Z" fill="#1E1B4B" />
      <Circle cx="30.5" cy="35" r="10.5" fill="#F8FAFC" stroke="#6366F1" strokeWidth={1.5} strokeOpacity={0.4} />
      <Circle cx="49.5" cy="35" r="10.5" fill="#F8FAFC" stroke="#6366F1" strokeWidth={1.5} strokeOpacity={0.4} />
      {mood === 'celebrate' ? (
        <G>
          <Path d="M26 35 Q30.5 30 35 35" stroke="#0F172A" strokeWidth={2.6} strokeLinecap="round" fill="none" />
          <Path d="M45 35 Q49.5 30 54 35" stroke="#0F172A" strokeWidth={2.6} strokeLinecap="round" fill="none" />
        </G>
      ) : (
        <G>
          <Circle cx="31.5" cy="35" r="5" fill="#0F172A" />
          <Circle cx="48.5" cy="35" r="5" fill="#0F172A" />
          <Circle cx="33.2" cy="33.2" r="1.7" fill="#FFFFFF" />
          <Circle cx="50.2" cy="33.2" r="1.7" fill="#FFFFFF" />
        </G>
      )}
      <Path d="M36.5 40.5 L43.5 40.5 L40 46.5 Z" fill="url(#owlBeak)" />
      <Path d="M26 21 Q40 16 54 21" stroke="#A5B4FC" strokeWidth={1.4} strokeLinecap="round" opacity={0.5} fill="none" />
    </Svg>
  );
}

/**
 * 6. BlockingModeCard
 */
export function BlockingModeCard({
  mode,
  selected,
  onSelect,
  theme,
}: {
  mode: BlockingMode;
  selected: boolean;
  onSelect: (m: BlockingMode) => void;
  theme: ThemePalette;
}) {
  const Icon = MODE_ICONS[mode.icon] || Shield;
  return (
    <SSDSCard
      interactive
      selected={selected}
      onPress={() => onSelect(mode)}
      style={[
        styles.modeCard,
        selected
          ? { backgroundColor: theme.indigoSoft, borderColor: '#6366F1' }
          : { backgroundColor: theme.cardBg, borderColor: theme.border },
      ]}
    >
      <View
        style={[
          styles.iconBox40,
          { backgroundColor: selected ? '#4F46E5' : theme.surfaceElevated },
        ]}
      >
        <Icon size={20} color={selected ? '#FFFFFF' : theme.textSecondary} />
      </View>
      <View style={styles.flex1}>
        <View style={styles.rowBetween}>
          <Text style={[styles.textXsBold, { color: theme.textPrimary }]}>{mode.name}</Text>
          <View style={[styles.tagPill, { backgroundColor: theme.surfaceElevated }]}>
            <Text style={[styles.text10Semi, { color: theme.textMuted }]}>{mode.tag}</Text>
          </View>
        </View>
        <Text style={[styles.text11Relaxed, { color: theme.textMuted, marginTop: 4 }]}>{mode.desc}</Text>
      </View>
    </SSDSCard>
  );
}

/**
 * 8. AppSelectionList
 */
export function AppSelectionList({
  apps,
  selectedAppIds,
  strategy,
  onToggleApp,
  onCycleAppLimit,
  theme,
  mode = 'normal',
  netState,
  appLimits = {},
  normalBlockedIds = [],
  normalScheduleStatus,
}: {
  apps: InstalledApp[];
  selectedAppIds: string[];
  strategy: AppStrategy;
  onToggleApp: (id: string) => void;
  onCycleAppLimit?: (app: InstalledApp) => void;
  theme: ThemePalette;
  mode?: 'normal' | 'focus';
  netState?: InternetProtectionState;
  appLimits?: Record<string, number>;
  normalBlockedIds?: string[];
  normalScheduleStatus?: NormalScheduleRuntimeStatus;
}) {
  if (apps.length === 0) {
    return (
      <View style={[styles.emptyBox, { backgroundColor: theme.surfaceBg, borderColor: theme.border }]}>
        <Text style={[styles.textXsSemi, { color: theme.textMuted }]}>No applications match your filter.</Text>
      </View>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      {apps.map((app) => {
        const isSelected = selectedAppIds.includes(app.id);
        const badge = netState ? getAppStatusBadge({
          packageName: app.pkg,
          appName: app.name,
          normalBlocked: strategy === 'block' ? isSelected : normalBlockedIds.includes(app.pkg),
          focusBlocked: strategy === 'allow' ? !isSelected : false,
          dailyLimitMinutes: appLimits[app.pkg] ?? null,
        }, mode, netState) : null;
        const scheduleInactive = mode === 'normal' && isSelected && Boolean(normalScheduleStatus?.hasEnabledSchedules) && !normalScheduleStatus?.isBlockingActiveNow;
        const scheduleActive = mode === 'normal' && isSelected && Boolean(normalScheduleStatus?.hasEnabledSchedules) && Boolean(normalScheduleStatus?.isBlockingActiveNow);
        const scheduleBadge = scheduleInactive
          ? { text: 'Scheduled • Unblocked', tone: 'blue' as const, isEffectiveBlocked: false }
          : scheduleActive
            ? { text: netState?.enabled ? (netState.vpnPermissionGranted && !netState.vpnDisconnected ? 'Auto-Blocked • No Net' : 'Auto-Blocked • Net Unprotected') : 'Auto-Blocked', tone: netState?.enabled && (!netState.vpnPermissionGranted || netState.vpnDisconnected) ? 'amber' as const : 'red' as const, isEffectiveBlocked: true }
            : null;
        const statusText = scheduleBadge?.text ?? badge?.text ?? (strategy === 'block' ? (isSelected ? 'Blocked' : 'Allowed') : isSelected ? 'Allowed' : 'Blocked');
        const isBlockedEffectively = scheduleBadge?.isEffectiveBlocked ?? badge?.isEffectiveBlocked ?? (strategy === 'block' ? isSelected : !isSelected);
        return (
          <View
            key={app.id}
            testID={`app-row-${app.id}`}
            style={[styles.appRow, { backgroundColor: theme.cardBg, borderColor: theme.border, alignItems: 'stretch', gap: 6, padding: 8 }]}
          >
            <SSDSListItem
              title={app.name}
              subtitle={app.category}
              onPress={() => onToggleApp(app.id)}
              leading={
                app.iconBase64 ? (
                  <Image source={{ uri: `data:image/png;base64,${app.iconBase64}` }} style={styles.appBadge} />
                ) : (
                  <LinearGradient colors={app.gradientColors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.appBadge}>
                    <Text style={styles.appBadgeText}>{app.short}</Text>
                  </LinearGradient>
                )
              }
              trailing={
                <View style={styles.rowGap6}>
                  <SSDSBadge variant={(scheduleBadge?.tone ?? badge?.tone) === 'amber' ? 'warning' : (scheduleBadge?.tone ?? badge?.tone) === 'blue' ? 'info' : isBlockedEffectively ? 'danger' : 'success'} size="sm">{statusText}</SSDSBadge>
                  <View
                    testID={`app-checkbox-${app.id}`}
                    accessibilityState={{ checked: isSelected }}
                    style={[
                      styles.checkbox,
                      isSelected
                        ? {
                            backgroundColor: strategy === 'block' ? '#DC2626' : '#059669',
                            borderColor: strategy === 'block' ? '#DC2626' : '#059669',
                          }
                        : { borderColor: theme.isDark ? 'rgba(255,255,255,0.22)' : '#CBD5E1' },
                    ]}
                  >
                    {isSelected && <Check size={13} color="#FFFFFF" strokeWidth={3} />}
                  </View>
                </View>
              }
            />

            {onCycleAppLimit && (
              <SSDSButton
                variant="outline"
                size="small"
                onPress={() => onCycleAppLimit(app)}
                style={[styles.quickFilterChip, { backgroundColor: theme.surfaceElevated }]}
                textStyle={{ fontSize: 10, fontWeight: '700', color: theme.textSecondary }}
              >
                {appLimits[app.pkg] ? `${appLimits[app.pkg]}m / day` : 'Set Daily Limit'}
              </SSDSButton>
            )}
          </View>
        );
      })}
    </View>
  );
}

/**
 * 9. StrictModeSelector
 */
export function StrictModeSelector({
  level,
  onRequestSelectLevel,
  theme,
}: {
  level: number;
  onRequestSelectLevel: (lvl: number) => void;
  theme: ThemePalette;
}) {
  const levels = [
    {
      id: 1,
      name: 'Level 1 — Normal',
      badge: 'Quick Lock · Flexible',
      color: theme.indigoLight,
      softBg: theme.indigoSoft,
      border: '#6366F1',
      bullets: ['Flexible focus sessions', 'End session anytime', 'Optional scheduled breaks', 'Gentle intervention reminders'],
    },
    {
      id: 2,
      name: 'Level 2 — Strong',
      badge: 'Strict Lock · Recommended',
      color: theme.amber,
      softBg: theme.amberSoft,
      border: '#F59E0B',
      bullets: ['Cooldown before unlocking', 'PIN-based exit protection', 'Limited emergency breaks', 'Active rules locked during session'],
    },
    {
      id: 3,
      name: 'Level 3 — Extreme',
      badge: 'Deep Focus · Exam Sprint',
      color: theme.rose,
      softBg: theme.roseSoft,
      border: '#F43F5E',
      bullets: ['No ordinary voluntary unlock', 'Trusted person approval option', 'Restricted break budget', 'Persistent scheduled commitment'],
    },
  ];

  return (
    <View style={{ gap: 12 }}>
      {levels.map((l) => {
        const active = level === l.id;
        return (
          <SSDSCard
            key={l.id}
            interactive
            selected={active}
            onPress={() => onRequestSelectLevel(l.id)}
            style={[
              styles.cardRounded2xl,
              {
                backgroundColor: active ? l.softBg : theme.cardBg,
                borderColor: active ? l.border : theme.border,
                padding: 16,
              },
            ]}
          >
            <View style={[styles.rowBetween, { marginBottom: 8 }]}>
              <View style={styles.rowGap8}>
                <Text style={[styles.textXsExtraBold, { color: theme.textPrimary }]}>{l.name}</Text>
                <View style={[styles.statusTag, { backgroundColor: l.softBg }]}>
                  <Text style={{ fontSize: 10, fontWeight: '700', color: l.color }}>{l.badge}</Text>
                </View>
              </View>
              <View
                style={[
                  styles.radioCircle,
                  active
                    ? { borderColor: '#6366F1', backgroundColor: '#6366F1' }
                    : { borderColor: theme.isDark ? 'rgba(255,255,255,0.22)' : '#CBD5E1' },
                ]}
              >
                {active && <Check size={12} color="#FFFFFF" strokeWidth={3} />}
              </View>
            </View>
            <View style={{ gap: 4 }}>
              {l.bullets.map((b, i) => (
                <View key={i} style={styles.rowGap6}>
                  <View style={styles.bulletDot} />
                  <Text style={[styles.text11Muted, { color: theme.textSecondary }]}>{b}</Text>
                </View>
              ))}
            </View>
          </SSDSCard>
        );
      })}
    </View>
  );
}

/**
 * 13. AnalyticsCard
 */
export function AnalyticsCard({
  label,
  value,
  sub,
  trend,
  theme,
}: {
  label: string;
  value: string;
  sub?: string;
  trend?: string;
  theme: ThemePalette;
}) {
  return (
    <SSDSCard variant="outlined" style={[styles.analyticsKpiCard, { backgroundColor: theme.cardBg, borderColor: theme.border }]}>
      <Text style={[styles.text10Semi, { color: theme.textMuted }]}>{label}</Text>
      <View style={[styles.rowBetween, { alignItems: 'baseline', marginTop: 4 }]}>
        <Text style={[styles.metricValue, { color: theme.textPrimary }]}>{value}</Text>
        {Boolean(trend) && (
          <View style={styles.rowGap4}>
            <TrendingUp size={12} color={theme.emerald} />
            <Text style={{ fontSize: 10, fontWeight: '700', color: theme.emerald }}>{trend}</Text>
          </View>
        )}
      </View>
      {Boolean(sub) && (
        <Text numberOfLines={1} style={[styles.text10Muted, { color: theme.textMuted, marginTop: 2 }]}>
          {sub}
        </Text>
      )}
    </SSDSCard>
  );
}

/**
 * 14. DistractionChart — Genuine react-native-svg AreaChart + BarChart + Hourly Heatmap
 */
export function DistractionChart({
  focusTrend,
  appAttempts,
  heatmap,
  theme,
}: {
  focusTrend: FocusTrendPoint[];
  appAttempts: AppAttemptPoint[];
  heatmap: HeatmapData;
  theme: ThemePalette;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const [selectedTrendIdx, setSelectedTrendIdx] = useState<number | null>(null);
  const [selectedBarIdx, setSelectedBarIdx] = useState<number | null>(null);

  const chartWidth = Math.min(Math.max(160, windowWidth - 64), 340);
  const chartHeight = 148;
  const padL = 32;
  const padR = 12;
  const padT = 12;
  const padB = 24;
  const innerW = chartWidth - padL - padR;
  const innerH = chartHeight - padT - padB;

  const axisColor = theme.isDark ? '#94A3B8' : '#64748B';
  const gridColor = theme.isDark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.08)';

  // Area Chart Geometry
  const maxFocus = Math.max(...focusTrend.map((d) => d.focusMins), 1);
  const trendPoints = focusTrend.map((d, i) => {
    const x = padL + (focusTrend.length > 1 ? (i / (focusTrend.length - 1)) * innerW : innerW / 2);
    const y = padT + innerH - (d.focusMins / maxFocus) * innerH;
    return { x, y, ...d };
  });
  const linePath = trendPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    trendPoints.length > 0
      ? `${linePath} L ${trendPoints[trendPoints.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${trendPoints[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : '';

  // Bar Chart Geometry
  const barChartH = 136;
  const barInnerH = barChartH - padT - padB;
  const maxAttempts = Math.max(...appAttempts.map((a) => a.attempts), 1);
  const barSlotW = innerW / Math.max(1, appAttempts.length);
  const barW = Math.min(34, barSlotW * 0.56);

  const heatColor = (val: number): string => {
    if (val === 0) return theme.isDark ? 'rgba(255,255,255,0.04)' : '#F1F5F9';
    if (val === 1) return theme.isDark ? 'rgba(99,102,241,0.28)' : '#C7D2FE';
    if (val === 2) return theme.isDark ? 'rgba(245,158,11,0.48)' : '#FCD34D';
    if (val === 3) return theme.isDark ? 'rgba(249,115,22,0.72)' : '#FB923C';
    return '#F43F5E';
  };

  return (
    <View style={{ gap: 12 }}>
      {/* Chart 1: Focus Time Protected (AreaChart) */}
      <SSDSCard variant="outlined" style={[styles.cardRounded2xl, { backgroundColor: theme.cardBg, borderColor: theme.border, padding: 16 }]}>
        <View style={[styles.rowBetween, { marginBottom: 10 }]}>
          <View>
            <Text style={[styles.textXsBold, { color: theme.textPrimary }]}>Focus Time Protected (mins)</Text>
            <Text style={[styles.text10Muted, { color: theme.textMuted }]}>Completed sessions trend</Text>
          </View>
          <Text style={[styles.text10Bold, { color: theme.indigoLight }]}>
            {selectedTrendIdx !== null && trendPoints[selectedTrendIdx]
              ? `${trendPoints[selectedTrendIdx].label}: ${trendPoints[selectedTrendIdx].focusMins}m`
              : 'Verified Sessions'}
          </Text>
        </View>
        <Svg width={chartWidth} height={chartHeight}>
          <Defs>
            <SvgLinearGradient id="focusAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="5%" stopColor="#6366F1" stopOpacity={0.35} />
              <Stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
            </SvgLinearGradient>
          </Defs>
          {[0, 0.5, 1].map((frac, idx) => {
            const y = padT + innerH * (1 - frac);
            const val = Math.round(maxFocus * frac);
            return (
              <G key={idx}>
                <Line x1={padL} y1={y} x2={chartWidth - padR} y2={y} stroke={gridColor} strokeDasharray="3 3" strokeWidth={1} />
                <SvgText x={padL - 6} y={y + 3} fontSize={9} fill={axisColor} textAnchor="end">
                  {val}
                </SvgText>
              </G>
            );
          })}
          {Boolean(areaPath) && <Path d={areaPath} fill="url(#focusAreaGrad)" />}
          {Boolean(linePath) && <Path d={linePath} fill="none" stroke="#6366F1" strokeWidth={2.5} strokeLinejoin="round" />}
          {trendPoints.map((p, idx) => (
            <G key={p.label} onPress={() => setSelectedTrendIdx(idx)}>
              <Circle cx={p.x} cy={p.y} r={selectedTrendIdx === idx ? 5 : 3} fill="#6366F1" />
              <SvgText x={p.x} y={chartHeight - 6} fontSize={9} fill={axisColor} textAnchor="middle">
                {p.label}
              </SvgText>
            </G>
          ))}
        </Svg>
      </SSDSCard>

      {/* Chart 2: App-wise Blocked Attempts (BarChart) */}
      <SSDSCard variant="outlined" style={[styles.cardRounded2xl, { backgroundColor: theme.cardBg, borderColor: theme.border, padding: 16 }]}>
        <View style={[styles.rowBetween, { marginBottom: 10 }]}>
          <View>
            <Text style={[styles.textXsBold, { color: theme.textPrimary }]}>App-wise Blocked Attempts</Text>
            <Text style={[styles.text10Muted, { color: theme.textMuted }]}>Separated from actual foreground usage</Text>
          </View>
          {selectedBarIdx !== null && appAttempts[selectedBarIdx] && (
            <Text style={[styles.text10Bold, { color: theme.rose }]}>
              {appAttempts[selectedBarIdx].app}: {appAttempts[selectedBarIdx].attempts}
            </Text>
          )}
        </View>
        {appAttempts.length === 0 ? (
          <Text style={[styles.text10Muted, { color: theme.textMuted }]}>No app-level blocked-attempt history is available for this range.</Text>
        ) : (<Svg width={chartWidth} height={barChartH}>
          {[0, 0.5, 1].map((frac, idx) => {
            const y = padT + barInnerH * (1 - frac);
            return (
              <G key={idx}>
                <Line x1={padL} y1={y} x2={chartWidth - padR} y2={y} stroke={gridColor} strokeDasharray="3 3" strokeWidth={1} />
                <SvgText x={padL - 6} y={y + 3} fontSize={9} fill={axisColor} textAnchor="end">
                  {Math.round(maxAttempts * frac)}
                </SvgText>
              </G>
            );
          })}
          {appAttempts.map((item, idx) => {
            const h = (item.attempts / maxAttempts) * barInnerH;
            const x = padL + idx * barSlotW + (barSlotW - barW) / 2;
            const y = padT + barInnerH - h;
            const fill = idx === 0 ? '#F43F5E' : idx === 1 ? '#F59E0B' : '#6366F1';
            return (
              <G key={item.app} onPress={() => setSelectedBarIdx(idx)}>
                <Rect x={x} y={y} width={barW} height={Math.max(4, h)} rx={6} ry={6} fill={fill} />
                <SvgText x={x + barW / 2} y={barChartH - 6} fontSize={9} fill={axisColor} textAnchor="middle">
                  {item.app}
                </SvgText>
              </G>
            );
          })}
        </Svg>)}
      </SSDSCard>

      {/* Chart 3: Hourly Distraction Heatmap */}
      <SSDSCard variant="outlined" style={[styles.cardRounded2xl, { backgroundColor: theme.cardBg, borderColor: theme.border, padding: 16 }]}>
        <View style={{ marginBottom: 10 }}>
          <Text style={[styles.textXsBold, { color: theme.textPrimary }]}>Hourly Distraction Heatmap</Text>
          <Text style={[styles.text10Muted, { color: theme.textMuted }]}>
            {heatmap.rows.length ? 'Based on recorded distraction activity' : 'Hourly distraction history is not available yet.'}
          </Text>
        </View>
        {heatmap.rows.length ? (
          <View style={{ gap: 6 }}>
            <View style={styles.heatmapRow}>
              <View style={{ width: 30 }} />
              {heatmap.slots.map((s) => (
                <Text key={s} style={styles.heatmapSlotText}>
                  {s}
                </Text>
              ))}
            </View>
            {heatmap.rows.map((r) => (
              <View key={r.day} style={styles.heatmapRow}>
                <Text style={[styles.text10Semi, { width: 30, color: theme.textMuted }]}>{r.day}</Text>
                {r.vals.map((v, i) => (
                  <View key={i} style={[styles.heatmapCell, { backgroundColor: heatColor(v) }]} />
                ))}
              </View>
            ))}
          </View>
        ) : null}
      </SSDSCard>
    </View>
  );
}

/**
 * 16. PermissionStatusCard
 */
export function PermissionStatusCard({
  perm,
  onGrant,
  theme,
  expanded = false,
  onToggleExpand,
}: {
  perm: PermissionItem;
  onGrant: (id: string) => void;
  theme: ThemePalette;
  expanded?: boolean;
  onToggleExpand?: () => void;
}) {
  const statusVariant: Record<PermissionStatusType, 'success' | 'danger' | 'warning' | 'neutral' | 'info'> = {
    Granted: 'success',
    'Not Granted': 'danger',
    Restricted: 'warning',
    'Needs Attention': 'warning',
    Disconnected: 'warning',
    'Initialization Failed': 'danger',
    Checking: 'info',
    Unknown: 'neutral',
    Unavailable: 'neutral',
  };
  const needsRecovery = [
    'Not Granted',
    'Restricted',
    'Needs Attention',
    'Disconnected',
    'Initialization Failed',
  ].includes(perm.status);

  return (
    <SSDSCard variant="outlined" compact style={{ gap: 8 }}>
      <View style={styles.rowBetween}>
        <View style={[styles.flex1, { paddingRight: 8 }]}>
          <SSDSText variant="CardTitle">{perm.name}</SSDSText>
          <SSDSText variant="Caption" color="textSecondary" style={{ marginTop: 3 }}>
            {perm.desc}
          </SSDSText>
        </View>
        <SSDSBadge variant={statusVariant[perm.status]} size="sm">{perm.status}</SSDSBadge>
      </View>

      <Pressable onPress={onToggleExpand} style={[styles.rowGap6, { alignItems: 'center' }]}>
        <SSDSIcon icon={Info} size={14} color="info" />
        <SSDSText variant="Caption" color="textSecondary">Why needed</SSDSText>
        <ChevronDown size={14} color={theme.textMuted} />
      </Pressable>
      {expanded ? (
        <SSDSText variant="Caption" color="textSecondary">
          {perm.statusReason ?? perm.why}
        </SSDSText>
      ) : null}

      {needsRecovery && (
        <SSDSButton
          variant="secondary"
          size="medium"
          fullWidth
          onPress={() => onGrant(perm.id)}
        >
          Open Permission Settings
        </SSDSButton>
      )}
    </SSDSCard>
  );
}

/**
 * 18. EmergencyAccessModal
 */
export function EmergencyAccessModal({
  open,
  strictLevel,
  strictConfig,
  hasConfiguredPin,
  partnerName,
  emergencyState,
  onClose,
  onVerifyPin,
  onForgotPinReset,
  onGrantEmergency,
  theme,
}: {
  open: boolean;
  strictLevel: number;
  strictConfig: StrictConfig;
  hasConfiguredPin: boolean;
  partnerName: string;
  emergencyState?: EmergencyAccessState | null;
  onClose: () => void;
  onVerifyPin: (pin: string) => Promise<boolean>;
  onForgotPinReset: () => Promise<void>;
  onGrantEmergency: () => void;
  theme: ThemePalette;
}) {
  const { isTabletOrLarger, isShortViewport, height } = useResponsiveLayout();
  const [pinInput, setPinInput] = useState('');
  const [partnerRequested, setPartnerRequested] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutSecs, setLockoutSecs] = useState(0);
  const [recoveryWaitSecs, setRecoveryWaitSecs] = useState<number | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [modalNowMs] = useState(() => Date.now());

  const pinRequired = strictLevel >= 2 && strictConfig.pinProtection && hasConfiguredPin;

  const handleClose = () => {
    setPinInput('');
    setErrorMsg('');
    setRecoveryWaitSecs(null);
    setVerifying(false);
    onClose();
  };

  useEffect(() => {
    if (!open || lockoutSecs <= 0) return;
    const t = setTimeout(() => setLockoutSecs((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [open, lockoutSecs]);

  useEffect(() => {
    if (!open || recoveryWaitSecs === null || recoveryWaitSecs <= 0) return;
    const t = setTimeout(() => setRecoveryWaitSecs((s) => (s !== null ? Math.max(0, s - 1) : null)), 1000);
    return () => clearTimeout(t);
  }, [open, recoveryWaitSecs]);

  const handleConfirm = async () => {
    if (verifying) return;
    if (pinRequired) {
      if (lockoutSecs > 0) {
        setErrorMsg(`Too many incorrect attempts. Wait ${lockoutSecs}s.`);
        return;
      }
      if (!isValidExitPin(pinInput)) {
        setErrorMsg('Enter your 4-digit Exit PIN.');
        return;
      }
      setVerifying(true);
      const valid = await onVerifyPin(pinInput);
      setVerifying(false);
      if (!valid) {
        const nextAttempts = failedAttempts + 1;
        setFailedAttempts(nextAttempts);
        setPinInput('');
        if (nextAttempts >= 5) {
          setFailedAttempts(0);
          setLockoutSecs(30);
          setErrorMsg('Too many incorrect attempts. Locked for 30s.');
        } else {
          setErrorMsg(`Incorrect Exit PIN (${5 - nextAttempts} attempts left).`);
        }
        return;
      }
    }
    setErrorMsg('');
    setPinInput('');
    setFailedAttempts(0);
    setPartnerRequested(false);
    setRecoveryWaitSecs(null);
    onGrantEmergency();
  };

  const handleCompleteRecovery = async () => {
    await onForgotPinReset();
    setErrorMsg('');
    setPinInput('');
    setFailedAttempts(0);
    setRecoveryWaitSecs(null);
    onGrantEmergency();
  };

  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={handleClose}>
      <View
        style={[
          styles.modalBackdropBottom,
          isTabletOrLarger ? { justifyContent: 'center', paddingHorizontal: 24 } : undefined,
        ]}
      >
        <View
          style={[
            styles.bottomSheetCard,
            {
              backgroundColor: theme.isDark ? '#141824' : '#FFFFFF',
              borderColor: theme.border,
              maxHeight: Math.round(height * (isShortViewport ? 0.92 : 0.85)),
              ...(isTabletOrLarger
                ? { maxWidth: 540, width: '100%', alignSelf: 'center', borderRadius: 24 }
                : {}),
            },
          ]}
        >
          <View style={styles.rowBetween}>
            <View style={styles.rowGap8}>
              <ShieldAlert size={20} color="#F59E0B" />
              <Text style={[styles.textSmExtraBold, { color: theme.textPrimary }]}>Emergency Access Protocol</Text>
            </View>
            <SSDSIconButton icon={X} label="Close emergency access" size="small" onPress={handleClose} />
          </View>

          <View style={[styles.safetyBanner, { backgroundColor: theme.emeraldSoft, borderColor: 'rgba(16,185,129,0.28)' }]}>
            <Phone size={16} color={theme.emerald} />
            <Text style={[styles.text11Relaxed, { color: theme.emerald, flex: 1 }]}>
              <Text style={{ fontWeight: '700' }}>Safety First: </Text>
              Emergency calling (112) & critical safety contacts are always accessible without unlocking.
            </Text>
          </View>

          {strictLevel === 3 && strictConfig.trustedApproval ? (
            <View style={{ gap: 12 }}>
              <View style={[styles.safetyBanner, { backgroundColor: theme.roseSoft, borderColor: 'rgba(244,63,94,0.28)' }]}>
                <Text style={[styles.text11Relaxed, { color: theme.rose, flex: 1 }]}>
                  <Text style={{ fontWeight: '700' }}>Extreme Mode Active: </Text>
                  Ordinary unlocks are locked. Request approval from your Accountability Partner ({partnerName}).
                </Text>
              </View>
              {!partnerRequested ? (
                <SSDSButton variant="destructive" size="small" fullWidth onPress={() => setPartnerRequested(true)}>
                  Send Approval Request to {partnerName}
                </SSDSButton>
              ) : (
                <SSDSCard variant="filled" style={[styles.cardRounded2xl, { backgroundColor: theme.amberSoft, borderColor: 'rgba(245,158,11,0.28)', gap: 8 }]}>
                  <Text style={[styles.text11Bold, { color: theme.amber }]}>
                    Request queued locally. Partner approval requires a connected Study Sakha account.
                  </Text>
                  <SSDSButton
                    variant="secondary"
                    size="small"
                    fullWidth
                    onPress={() => setErrorMsg('Partner approval is unavailable until the account is connected.')}
                  >
                    Check Partner Approval
                  </SSDSButton>
                </SSDSCard>
              )}
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              {pinRequired && (
                <View style={{ gap: 8 }}>
                  <Text style={[styles.text11Bold, { color: theme.textMuted }]}>
                    Enter your 4-digit Exit PIN
                  </Text>
                  <SSDSTextInput
                    type="password"
                    keyboardType="number-pad"
                    maxLength={4}
                    value={pinInput}
                    onChangeText={setPinInput}
                    accessibilityLabel="Exit PIN"
                    placeholder="••••"
                    inputStyle={[
                      styles.pinInput,
                      { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                    ]}
                  />
                  {Boolean(errorMsg) && <Text style={{ fontSize: 11, color: theme.rose }}>{errorMsg}</Text>}
                  {recoveryWaitSecs === null ? (
                    <SSDSButton variant="text" size="small" onPress={() => setRecoveryWaitSecs(30)}>
                      Forgot PIN? Start 30s Recovery Wait
                    </SSDSButton>
                  ) : recoveryWaitSecs > 0 ? (
                    <Text style={[styles.text11Muted, { color: theme.amber }]}>
                      Recovery wait in progress: {recoveryWaitSecs}s remaining...
                    </Text>
                  ) : (
                    <SSDSButton variant="destructive" size="small" onPress={() => void handleCompleteRecovery()}>
                      Reset Forgotten PIN & Exit Session
                    </SSDSButton>
                  )}
                </View>
              )}
              <Text style={[styles.text11Muted, { color: theme.textMuted }]}>
                Remaining today: <Text style={{ fontWeight: '700', color: theme.textPrimary }}>{Math.max(0, (emergencyState?.maxDailyUses ?? 3) - (emergencyState?.usedToday ?? 0))} of {emergencyState?.maxDailyUses ?? 3}</Text>.
                {emergencyState?.activePass && emergencyState.activePass.expiresAtMs > modalNowMs
                  ? ` Active 5m pass expires in ${Math.max(1, Math.ceil((emergencyState.activePass.expiresAtMs - modalNowMs) / 60000))}m (timer cannot be reset).`
                  : ' Grants a 5-minute pass; blocking restores automatically.'}
              </Text>
              <SSDSButton
                variant="secondary"
                size="small"
                fullWidth
                disabled={verifying || lockoutSecs > 0}
                onPress={() => void handleConfirm()}
                style={{ backgroundColor: theme.amber, borderColor: theme.amber }}
                textStyle={{ color: '#020617', fontWeight: '800' }}
              >
                {lockoutSecs > 0 ? `Locked (${lockoutSecs}s)` : 'Confirm 5-Min Emergency Access'}
              </SSDSButton>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

/* ============================================================================
 * MODULE 7: MAIN FOCUS LOCK SCREEN (FocusLockScreen.tsx)
 * ========================================================================== */

export default function FocusLockScreen() {
  const { state, dispatch } = useStore();
  const focusLockUserId = state.user?.id;
  const navigation = useNavigation<AppNavigation>();
  const route = useRoute<AppRoute<'FocusLock'>>();
  const focusSession = useOptionalFocusSession();
  const { scheme, colors } = useTheme();
  const { tokens } = useSSDSTheme();
  const { isTabletOrLarger, isExpandedOrLarger, isShortViewport, height, gutter } = useResponsiveLayout();
  // Theme & Navigation State (React Navigation compatible)
  const isDark = scheme === 'dark';
  const [disciplineGridWidth, setDisciplineGridWidth] = useState(0);
  const theme = useMemo(() => ({
    ...getTheme(colors, isDark),
    screenBg: tokens.colors.background,
    headerBg: tokens.colors.surface,
    cardBg: tokens.colors.surface,
    surfaceBg: tokens.colors.surfaceSecondary,
    surfaceElevated: tokens.colors.surfaceElevated,
    border: tokens.colors.border,
    textPrimary: tokens.colors.textPrimary,
    textSecondary: tokens.colors.textSecondary,
    textMuted: tokens.colors.textTertiary,
    navBg: tokens.colors.surface,
    indigo: tokens.colors.primary,
    indigoLight: tokens.colors.primary,
    indigoSoft: tokens.colors.primaryLight,
    emerald: tokens.colors.success,
    rose: tokens.colors.danger,
    amber: tokens.colors.warning,
    teal: tokens.colors.secondary,
  }), [colors, isDark, tokens]);
  const disciplineColumns = disciplineGridWidth >= 250 ? 2 : 1;
  const disciplineCardWidth = disciplineGridWidth > 0
    ? (disciplineGridWidth - 10 * (disciplineColumns - 1)) / disciplineColumns
    : undefined;
  const [screen, setScreen] = useState<ScreenName>(() => (
    route.params?.showRestriction ? 'restriction' : route.params?.openAllowedApps ? 'apps' : 'home'
  ));
  const restrictionVisibleRef = useRef<boolean | null>(null);
  const [toastMsg, setToastMsg] = useState<string>('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [screenNowMs, setScreenNowMs] = useState(() => Date.now());
  const [limitTargetApp, setLimitTargetApp] = useState<InstalledApp | null>(null);
  const [lastRedirectNotice, setLastRedirectNotice] = useState<string | null>(() => (
    route.params?.blockedAppName
      ? `${route.params.blockedAppName} is not allowed during Focus Timer — redirected back to Study Sakha.`
      : null
  ));
  const [returnButtonEnabled, setReturnButtonEnabled] = useState(true);
  const [returnButtonSide, setReturnButtonSide] = useState<'left' | 'right'>('right');
  const [returnButtonYPercent, setReturnButtonYPercent] = useState(50);
  const [settingsTab, setSettingsTab] = useState<'permissions' | 'alerts'>('permissions');
  const [expandedPermissionId, setExpandedPermissionId] = useState<string | null>(null);
  const [oemGuidanceExpanded, setOemGuidanceExpanded] = useState(false);
  const [restrictionEditMode, setRestrictionEditMode] = useState(false);

  // Blocking Modes & Profiles
  const modes = useMemo(() => AppBlockingService.getBlockingModes(), []);
  const [selectedModeId, setSelectedModeId] = useState<string>('quick');
  const activeMode = useMemo(() => modes.find((m) => m.id === selectedModeId) || modes[0], [modes, selectedModeId]);

  // App Management State
  const [nativeApps, setNativeApps] = useState<InstalledApp[]>([]);
  const [nativeStatus, setNativeStatus] = useState<BlockingStatus | null>(null);
  const [nativeStatusError, setNativeStatusError] = useState(false);
  const [nativeStatusVerifiedAt, setNativeStatusVerifiedAt] = useState<number | null>(null);
  const [refreshingNativeStatus, setRefreshingNativeStatus] = useState(false);
  const allApps = useMemo(() => Platform.OS === 'android' ? nativeApps : AppDiscoveryService.getInstalledApps(), [nativeApps]);
  const [customProfiles, setCustomProfiles] = useState<FocusLockProfile[]>([]);
  const presetLists = useMemo(
    () => [...buildPredefinedProfiles(allApps.map((a) => a.pkg)), ...customProfiles],
    [allApps, customProfiles],
  );
  const [activeProfileId, setActiveProfileId] = useState<string>('');
  const [scheduledProtectionEnabled, setScheduledProtectionEnabled] = useState(false);
  const [appLimits, setAppLimits] = useState<Record<string, number>>({});
  const [nativeLimitsHydrated, setNativeLimitsHydrated] = useState(Platform.OS !== 'android');
  const [reminderSuspensions, setReminderSuspensions] = useState<Record<string, ReminderSuspensionInfo>>({});
  const [emergencyState, setEmergencyState] = useState<EmergencyAccessState | null>(null);
  const [appProfileMode, setAppProfileMode] = useState<'normal' | 'focus'>(() => (
    route.params?.openAllowedApps ? 'focus' : 'normal'
  ));
  const [normalBlockedApps, setNormalBlockedApps] = useState<string[]>([]);
  const [focusAllowedApps, setFocusAllowedApps] = useState<string[]>([]);
  const [appSearch, setAppSearch] = useState<string>('');
  const [appFilter, setAppFilter] = useState<AppFilterType>('all');
  const [internetProtectionEnabled, setInternetProtectionEnabled] = useState(false);
  const [vpnState, setVpnState] = useState<InternetProtectionState>({ enabled: false, vpnPermissionGranted: false, vpnRunning: false, vpnDisconnected: false, activeBlockedCount: 0 });
  const vpnSyncFingerprintRef = useRef<string | null>(null);
  const [showVpnRecovery, setShowVpnRecovery] = useState(false);
  const [normalSchedules, setNormalSchedules] = useState<NormalModeSchedule[]>([]);
  const [normalScheduleNowMs, setNormalScheduleNowMs] = useState(Date.now());
  const [showNormalSchedules, setShowNormalSchedules] = useState(false);

  // Strict Mode State
  const [strictLevel, setStrictLevel] = useState<number>(2);
  const [pendingExtremeConfirm, setPendingExtremeConfirm] = useState<boolean>(false);
  const [hasConfiguredPin, setHasConfiguredPin] = useState<boolean>(false);
  const [showPinSetupModal, setShowPinSetupModal] = useState<boolean>(false);
  const [pinDraft, setPinDraft] = useState<string>('');
  const [pinConfirmDraft, setPinConfirmDraft] = useState<string>('');
  const [pinSetupError, setPinSetupError] = useState<string>('');
  const [strictConfig, setStrictConfig] = useState<StrictConfig>({
    preventAccidental: true,
    cooldownMins: 5,
    pinProtection: false,
    trustedApproval: false,
    commitmentConfirm: true,
    limitEmergencyExits: true,
    lockProfileEdit: true,
    lockScheduleEdit: true,
    confirmEmergency: true,
    syncPomodoro: true,
  });

  // Content & Website Blocking State
  const [contentRules, setContentRules] = useState<ContentRules>({
    websiteBlocking: false,
    customUrls: [],
    keywords: [],
  });
  const [newUrlInput, setNewUrlInput] = useState<string>('');
  const [newKeywordInput, setNewKeywordInput] = useState<string>('');

  // Analytics State
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>('Weekly');
  const [uninstallProtectionLayers, setUninstallProtectionLayers] = useState(0);
  const [lockedSettingName, setLockedSettingName] = useState<string | null>(null);
  const tcTheme = useTrustedControlTheme();
  const trustedControlCtx = useOptionalTrustedControl();
  const incomingLockedAuth = trustedControlCtx?.incomingLockedAuth ?? null;
  const incomingPendingAuth = trustedControlCtx?.incomingPendingAuth ?? null;
  const incomingRequests = trustedControlCtx?.incomingRequests ?? [];
  const managedList = trustedControlCtx?.managedList ?? [];
  const isStudentLocked = trustedControlCtx?.isStudentLocked ?? false;
  const controllerProfile = trustedControlCtx?.controllerProfile ?? null;
  const currentUserConfig = useMemo(
    () => trustedControlCtx?.currentUserConfig ?? createDefaultStudentConfig(focusLockUserId || ''),
    [focusLockUserId, trustedControlCtx?.currentUserConfig]
  );
  const trustedControlLocked = !focusLockUserId ? true : isStudentLocked;
  const handleUninstallStatusChange = useCallback(
    (_status: NativeUninstallProtectionStatus, activeLayers: number) => {
      setUninstallProtectionLayers(activeLayers);
    },
    []
  );

  // Permissions & Device Controls State
  const [permissions] = useState<PermissionItem[]>(() => PermissionService.getInitialPermissions());
  const [notifSettings, setNotifSettings] = useState<NotifSettings>(() => NotificationService.getInitialSettings());

  // Study Sakha Focus Points & Partner State
  const [focusPoints, setFocusPoints] = useState<number>(0);
  const [earnRatioStudy] = useState<number>(60);
  const [earnRatioReward] = useState<number>(10);
  const [partnerName] = useState<string>('');
  const [blockedAttemptsToday, setBlockedAttemptsToday] = useState<number>(0);
  const [dailyIntention, setDailyIntention] = useState<string>('');
  const storageKey = useMemo(() => getUserScopedStorageKey(FOCUS_LOCK_STORAGE_KEY, state.user?.id), [state.user?.id]);
  const historyKey = useMemo(() => getUserScopedStorageKey('study-sakha-focus-history-v1', state.user?.id), [state.user?.id]);
  const [historyRecords, setHistoryRecords] = useState<FocusHistoryRecord[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [hydratedUserId, setHydratedUserId] = useState<string | null>(null);

  // Sync controller-managed Focus Lock settings when Trusted Control is active
  useEffect(() => {
    if (!isStudentLocked || !hydrated) return;
    const managedBlockedIds = currentUserConfig.apps
      .filter((a) => a.blocked)
      .map((a) => a.id);
    setNormalBlockedApps(managedBlockedIds);
    setScheduledProtectionEnabled(currentUserConfig.scheduledProtection);
  }, [
    currentUserConfig.apps,
    currentUserConfig.scheduledProtection,
    hydrated,
    isStudentLocked,
  ]);

  // Modals State
  const [showEmergencyModal, setShowEmergencyModal] = useState<boolean>(false);
  const [emergencyPackageId, setEmergencyPackageId] = useState<string | null>(null);

  useEffect(() => {
    const packageId = route.params?.emergencyPkg;
    if (!packageId || !/^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$/.test(packageId)) return;
    const timer = setTimeout(() => {
      setEmergencyPackageId(packageId);
      setShowEmergencyModal(true);
      navigation.setParams({ emergencyPkg: undefined });
    }, 0);
    return () => clearTimeout(timer);
  }, [navigation, route.params?.emergencyPkg]);

  useLayoutEffect(() => {
    if (route.params?.showRestriction) {
      logFocusDiagnostic('restriction.route_parameter.received', {
        sessionId: focusSession?.session?.id ?? nativeStatus?.activeSession?.id ?? null,
        sessionStatus: focusSession?.session?.phase ?? nativeStatus?.activeSession?.status ?? null,
        attemptId: route.params.attemptId ?? null,
        blockedPackageId: route.params.blockedPackageId ?? null,
        blockedAppName: route.params.blockedAppName ?? null,
      });
      setScreen('restriction');
      if (route.params.blockedAppName) {
        setLastRedirectNotice(
          `${route.params.blockedAppName} is not allowed during Focus Timer — redirected back to Study Sakha.`,
        );
      }
      navigation.setParams({
        showRestriction: undefined,
        attemptId: undefined,
        blockedPackageId: undefined,
        blockedAppName: undefined,
      });
      logFocusDiagnostic('restriction.route_parameter.consumed', {
        sessionId: focusSession?.session?.id ?? nativeStatus?.activeSession?.id ?? null,
      });
      return;
    }
    if (route.params?.openAllowedApps) {
      setAppProfileMode('focus');
      setScreen('apps');
      navigation.setParams({ openAllowedApps: undefined });
    }
  }, [
    navigation,
    route.params?.blockedAppName,
    route.params?.blockedPackageId,
    route.params?.openAllowedApps,
    route.params?.showRestriction,
  ]);

  useEffect(() => {
    if (!focusSession?.session && !nativeStatus?.activeSession && screen !== 'restriction') return;
    const timer = setInterval(() => setScreenNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [focusSession?.session, nativeStatus?.activeSession, screen]);

  // Restore user preferences once per account. Invalid or stale values are ignored.
  useEffect(() => {
    let active = true;
    setHydrated(false);
    setHydratedUserId(null);
    setNativeStatus(null);
    setNativeLimitsHydrated(Platform.OS !== 'android');
    void loadExitPin(state.user?.id).then((pin) => {
      if (!active) return;
      setHasConfiguredPin(Boolean(pin));
    });
    FocusLockStorage.getItem(storageKey).then((raw) => {
      if (!active) return;
      if (!raw) return;
      try {
        const saved = JSON.parse(raw) as Partial<{
          normalBlockedApps: string[]; focusAllowedApps: string[];
          selectedAppIds: string[]; appStrategy: AppStrategy; selectedModeId: string;
          activeProfileId: string; customProfiles: FocusLockProfile[];
          appLimits: Record<string, number>;
          internetProtectionEnabled?: boolean;
          strictLevel: number; strictConfig: Partial<StrictConfig>;
          dailyIntention: string; focusPoints: number;
          scheduledProtectionEnabled: boolean;
          normalSchedules?: NormalModeSchedule[];
          contentRules: Partial<ContentRules>; notifSettings: NotifSettings; blockedAttemptsToday: number;
        }>;
        const migrated = resolveMigratedFocusLockPermissions(saved);
        setNormalBlockedApps(migrated.normalBlockedApps);
        setFocusAllowedApps(migrated.focusAllowedApps);
        if (typeof saved.selectedModeId === 'string') setSelectedModeId(saved.selectedModeId);
        if (typeof saved.activeProfileId === 'string') setActiveProfileId(saved.activeProfileId);
        if (Array.isArray(saved.customProfiles)) {
          setCustomProfiles(saved.customProfiles.filter((p): p is FocusLockProfile => Boolean(p && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.appIds))));
        }
        if (Platform.OS !== 'android' && saved.appLimits && typeof saved.appLimits === 'object') {
          const cleanLimits: Record<string, number> = {};
          Object.entries(saved.appLimits).forEach(([k, v]) => {
            if (typeof v === 'number' && Number.isFinite(v) && v > 0) cleanLimits[k] = v;
          });
          setAppLimits(cleanLimits);
        }
        if (typeof saved.strictLevel === 'number' && Number.isInteger(saved.strictLevel) && saved.strictLevel >= 1 && saved.strictLevel <= 3) setStrictLevel(saved.strictLevel);
        if (saved.strictConfig && typeof saved.strictConfig === 'object') {
          setStrictConfig((prev) => ({
            ...prev,
            preventAccidental: typeof saved.strictConfig?.preventAccidental === 'boolean' ? saved.strictConfig.preventAccidental : prev.preventAccidental,
            cooldownMins: typeof saved.strictConfig?.cooldownMins === 'number' ? saved.strictConfig.cooldownMins : prev.cooldownMins,
            pinProtection: typeof saved.strictConfig?.pinProtection === 'boolean' ? saved.strictConfig.pinProtection : prev.pinProtection,
            trustedApproval: typeof saved.strictConfig?.trustedApproval === 'boolean' ? saved.strictConfig.trustedApproval : prev.trustedApproval,
            commitmentConfirm: typeof saved.strictConfig?.commitmentConfirm === 'boolean' ? saved.strictConfig.commitmentConfirm : prev.commitmentConfirm,
            limitEmergencyExits: typeof saved.strictConfig?.limitEmergencyExits === 'boolean' ? saved.strictConfig.limitEmergencyExits : prev.limitEmergencyExits,
            lockProfileEdit: typeof saved.strictConfig?.lockProfileEdit === 'boolean' ? saved.strictConfig.lockProfileEdit : prev.lockProfileEdit,
            lockScheduleEdit: typeof saved.strictConfig?.lockScheduleEdit === 'boolean' ? saved.strictConfig.lockScheduleEdit : prev.lockScheduleEdit,
            confirmEmergency: typeof saved.strictConfig?.confirmEmergency === 'boolean' ? saved.strictConfig.confirmEmergency : prev.confirmEmergency,
            syncPomodoro: typeof saved.strictConfig?.syncPomodoro === 'boolean' ? saved.strictConfig.syncPomodoro : prev.syncPomodoro,
          }));
        }
        if (typeof saved.dailyIntention === 'string') setDailyIntention(saved.dailyIntention);
        if (typeof saved.focusPoints === 'number' && Number.isFinite(saved.focusPoints)) setFocusPoints(saved.focusPoints);
        if (typeof saved.scheduledProtectionEnabled === 'boolean') setScheduledProtectionEnabled(saved.scheduledProtectionEnabled);
        if (Array.isArray(saved.normalSchedules)) {
          setNormalSchedules(saved.normalSchedules.filter((item): item is NormalModeSchedule => Boolean(item && typeof item.id === 'string' && typeof item.startTime === 'string' && typeof item.endTime === 'string' && Array.isArray(item.days))).map((item) => ({ ...item, label: typeof item.label === 'string' ? item.label : 'Schedule', enabled: item.enabled !== false })));
        }
        if (typeof saved.internetProtectionEnabled === 'boolean') setInternetProtectionEnabled(saved.internetProtectionEnabled);
        if (saved.contentRules) {
          setContentRules((prev) => ({
            websiteBlocking: typeof saved.contentRules?.websiteBlocking === 'boolean' ? saved.contentRules.websiteBlocking : prev.websiteBlocking,
            customUrls: Array.isArray(saved.contentRules?.customUrls)
              ? saved.contentRules.customUrls.filter((url): url is string => typeof url === 'string')
              : prev.customUrls,
            keywords: Array.isArray(saved.contentRules?.keywords)
              ? saved.contentRules.keywords.filter((keyword): keyword is string => typeof keyword === 'string')
              : prev.keywords,
          }));
        }
        if (saved.notifSettings) setNotifSettings(saved.notifSettings);
        if (typeof saved.blockedAttemptsToday === 'number' && Number.isFinite(saved.blockedAttemptsToday)) setBlockedAttemptsToday(saved.blockedAttemptsToday);
      } catch { /* recover with safe defaults */ }
    }).catch(() => undefined).finally(() => {
      if (active) {
        setHydratedUserId(state.user?.id ?? null);
        setHydrated(true);
      }
    });
    return () => { active = false; };
  }, [state.user?.id, storageKey]);

  const persistedSettings = useMemo(() => ({
    normalBlockedApps,
    focusAllowedApps,
    selectedAppIds: normalBlockedApps,
    appStrategy: 'block' as AppStrategy,
    selectedModeId,
    activeProfileId,
    customProfiles,
    appLimits,
    strictLevel,
    strictConfig,
    dailyIntention,
    focusPoints,
    blockedAttemptsToday,
    scheduledProtectionEnabled,
    internetProtectionEnabled,
    normalSchedules,
    contentRules,
    notifSettings,
    syncPomodoro: strictConfig.syncPomodoro,
  }), [
    normalBlockedApps,
    focusAllowedApps,
    selectedModeId,
    activeProfileId,
    customProfiles,
    appLimits,
    strictLevel,
    strictConfig,
    dailyIntention,
    focusPoints,
    blockedAttemptsToday,
    scheduledProtectionEnabled,
    internetProtectionEnabled,
    normalSchedules,
    contentRules,
    notifSettings,
    strictConfig.syncPomodoro,
  ]);

  // Persist all user-owned Focus Lock configuration without writing on every 1s countdown tick.
  useEffect(() => {
    if (!hydrated || hydratedUserId !== (state.user?.id ?? null)) return;
    FocusLockStorage.setItem(storageKey, JSON.stringify(persistedSettings)).then(
      () => setSaveError(null),
      (error) => {
        console.error('[FocusLock] Settings could not be persisted.', error);
        setSaveError('Focus Lock settings could not be saved.');
      },
    );
  }, [hydrated, hydratedUserId, state.user?.id, storageKey, persistedSettings]);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(historyKey).then((raw) => {
      if (!active || !raw) return;
      try {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setHistoryRecords(parsed.filter((item): item is FocusHistoryRecord => Boolean(item && typeof item === 'object' && typeof (item as Record<string, unknown>).id === 'string' && typeof (item as Record<string, unknown>).completedAt === 'string')));
        }
      } catch { /* malformed history is handled by the existing history writer */ }
    }).catch(() => undefined);
    return () => { active = false; };
  }, [historyKey]);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  // Discover real Android launchable applications and refresh permission state when returning from Settings.
  const refreshNativeState = useCallback(async (): Promise<BlockingStatus | undefined> => {
    if (Platform.OS !== 'android') return undefined;
    if (!focusLockNative) {
      setNativeStatus(null);
      setNativeStatusError(true);
      return undefined;
    }
    setRefreshingNativeStatus(true);
    setNativeStatusError(false);
    try {
      await focusLockNative.setActiveUser?.(focusLockUserId ?? 'local-user');
      const [apps, status, usage, nativeLimits, nativeSuspensions, nativeEmergency] = await Promise.all([
        focusLockNative.getInstalledApps(),
        focusLockNative.getBlockingStatus(),
        focusLockNative.getUsageStats().catch(() => []),
        focusLockNative.getAppUsageLimits?.(focusLockUserId ?? 'local-user').catch((error) => {
          console.error('[FocusLock] Native usage limits could not be read.', error);
          return null;
        }) ?? Promise.resolve(null),
        focusLockNative.getReminderSuspensions?.().catch(() => null) ?? Promise.resolve(null),
        focusLockNative.getEmergencyAccessState?.().catch(() => null) ?? Promise.resolve(null),
      ]);
      if (!mountedRef.current) return undefined;
      const usageByPackage = new Map(usage.map((item) => [item.packageId, item]));
      const discoveredApps = apps.map((app) => {
        const u = usageByPackage.get(app.packageId);
        return {
          id: app.packageId,
          name: app.name,
          pkg: app.packageId,
          category: app.category ?? 'Installed app',
          dailyMins: u?.dailyMins ?? 0,
          usedMs: u?.usedMs ?? Math.round((u?.dailyMins ?? 0) * 60_000),
          limitMins: u?.limitMins ?? 0,
          suspendedUntilMs: u?.suspendedUntilMs ?? 0,
          suspensionDuration: u?.suspensionDuration,
          recent: Boolean(u?.dailyMins),
          distracting: (u?.dailyMins ?? 0) >= 30,
          iconBase64: app.iconBase64,
          gradientColors: ['#4F46E5', '#0EA5E9'] as [string, string],
          short: app.name.slice(0, 2).toUpperCase(),
        };
      });
      setNativeApps(discoveredApps);
      if (nativeLimits && typeof nativeLimits === 'object') {
        setAppLimits(nativeLimits);
        setNativeLimitsHydrated(true);
      }
      if (nativeSuspensions && typeof nativeSuspensions === 'object') {
        setReminderSuspensions(nativeSuspensions);
      }
      if (nativeEmergency) {
        setEmergencyState(nativeEmergency);
      }
      setNativeStatus(status);
      setNativeStatusVerifiedAt(Date.now());
      if (typeof status.blockedAttemptsToday === 'number') setBlockedAttemptsToday(status.blockedAttemptsToday);
      return status;
    } catch (error) {
      if (mountedRef.current) {
        setNativeStatus(null);
        setNativeStatusError(true);
        console.error('[FocusLock] Native state refresh failed.', error);
      }
      return undefined;
    } finally {
      if (mountedRef.current) setRefreshingNativeStatus(false);
    }
  }, [focusLockUserId]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => { if (next === 'active') void refreshNativeState(); });
    return () => subscription.remove();
  }, [refreshNativeState]);
  useFocusEffect(useCallback(() => {
    if (hydrated) void refreshNativeState();
    return undefined;
  }, [hydrated, refreshNativeState]));

  useEffect(() => {
    logFocusDiagnostic('native.focus_lock_listener.registered', { event: 'onServiceStateChanged' });
    const unsubscribe = subscribeFocusLockEvent('onServiceStateChanged', (payload) => {
      logFocusDiagnostic('native.focus_lock_event', {
        event: 'onServiceStateChanged',
        payload: payload && typeof payload === 'object' ? payload as Record<string, unknown> : null,
      });
      void refreshNativeState();
    });
    return () => {
      logFocusDiagnostic('native.focus_lock_listener.removed', { event: 'onServiceStateChanged' });
      unsubscribe();
    };
  }, [refreshNativeState]);

  useEffect(() => {
    if (!hydrated || hydratedUserId !== (focusLockUserId ?? null) || !nativeLimitsHydrated || Platform.OS !== 'android' || !focusLockNative?.setAppUsageLimits) return;
    void focusLockNative.setAppUsageLimits(appLimits, focusLockUserId ?? 'local-user').catch((error) => {
      console.error('[FocusLock] Native usage limits could not be saved.', error);
      setSaveError('Daily Limit could not be synchronized with Android.');
    });
  }, [focusLockUserId, hydrated, hydratedUserId, nativeLimitsHydrated, appLimits]);

  useEffect(() => {
    if (!hydrated || hydratedUserId !== (focusLockUserId ?? null) || Platform.OS !== 'android' || !focusLockNative?.setStrictModePolicy) return;
    void focusLockNative.setStrictModePolicy({
      strictLevel,
      pinProtection: strictConfig.pinProtection,
      hasConfiguredPin,
      limitEmergencyExits: strictConfig.limitEmergencyExits,
    }).catch(() => undefined);
  }, [focusLockUserId, hydrated, hydratedUserId, strictLevel, strictConfig.pinProtection, strictConfig.limitEmergencyExits, hasConfiguredPin]);

  // Toast helper
  const toastRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastRef.current) clearTimeout(toastRef.current);
    toastRef.current = setTimeout(() => setToastMsg(''), 2600);
  }, []);

  const refreshReturnButtonSettings = useCallback(async () => {
    if (!focusLockNative?.getReturnButtonSettings || Platform.OS !== 'android') return;
    try {
      const settings = await focusLockNative.getReturnButtonSettings();
      setReturnButtonEnabled(settings.enabled);
      setReturnButtonSide(settings.side);
      setReturnButtonYPercent(settings.yPercent);
    } catch (error) {
      console.error('[FocusLock] Return button settings could not be read.', error);
    }
  }, []);

  useEffect(() => {
    const visible = screen === 'restriction';
    const previous = restrictionVisibleRef.current;
    if (previous === null || previous !== visible) {
      logFocusDiagnostic('restriction.visibility.changed', {
        previous,
        visible,
        sessionId: focusSession?.session?.id ?? nativeStatus?.activeSession?.id ?? null,
        sessionStatus: focusSession?.session?.phase ?? nativeStatus?.activeSession?.status ?? null,
      });
      if (visible) {
        logFocusDiagnostic('restriction.view.presented', {
          sessionId: focusSession?.session?.id ?? nativeStatus?.activeSession?.id ?? null,
          sessionStatus: focusSession?.session?.phase ?? nativeStatus?.activeSession?.status ?? null,
        });
      }
      restrictionVisibleRef.current = visible;
    }
    logFocusDiagnostic('focus_lock_screen.view_changed', {
      screen,
      sessionId: focusSession?.session?.id ?? nativeStatus?.activeSession?.id ?? null,
      sessionStatus: focusSession?.session?.phase ?? nativeStatus?.activeSession?.status ?? null,
    });
  }, [focusSession?.session?.id, focusSession?.session?.phase, nativeStatus?.activeSession?.id, nativeStatus?.activeSession?.status, screen]);

  useEffect(() => {
    void refreshReturnButtonSettings();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void refreshReturnButtonSettings();
    });
    return () => subscription.remove();
  }, [refreshReturnButtonSettings]);

  const updateReturnButtonSettings = useCallback(async (next: {
    enabled: boolean;
    side: 'left' | 'right';
    yPercent: number;
  }) => {
    if (!focusLockNative?.setReturnButtonSettings || Platform.OS !== 'android') {
      showToast('The Focus Timer return button is available in an Android build.');
      return;
    }
    try {
      await focusLockNative.setReturnButtonSettings(next);
      setReturnButtonEnabled(next.enabled);
      setReturnButtonSide(next.side);
      setReturnButtonYPercent(next.yPercent);
    } catch (error) {
      console.error('[FocusLock] Return button settings could not be saved.', error);
      showToast('Return button settings could not be saved.');
    }
  }, [showToast]);

  useEffect(() => {
    const unsub = subscribeFocusLockEvent('onEmergencyAccessExpired', () => {
      void refreshNativeState();
      showToast('Emergency Pass expired — blocking restored');
    });
    return unsub;
  }, [refreshNativeState, showToast]);

  useEffect(() => {
    logFocusDiagnostic('focus_lock_screen.mounted', {
      sessionId: focusSession?.session?.id ?? nativeStatus?.activeSession?.id ?? null,
      sessionStatus: focusSession?.session?.phase ?? nativeStatus?.activeSession?.status ?? null,
      initialScreen: screen,
    });
    return () => {
      logFocusDiagnostic('focus_lock_screen.unmounted', {
        sessionId: focusSession?.session?.id ?? nativeStatus?.activeSession?.id ?? null,
        sessionStatus: focusSession?.session?.phase ?? nativeStatus?.activeSession?.status ?? null,
      });
    };
    // Mount diagnostics intentionally describe one component lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      if (toastRef.current) clearTimeout(toastRef.current);
    };
  }, []);

  const configuredBlockedPackages = useMemo(
    () => resolveEffectiveBlockedPackages(allApps, normalBlockedApps, 'block', contentRules.websiteBlocking)
      .filter((pkg) => pkg !== 'com.anonymous.agonpreview'),
    [allApps, contentRules.websiteBlocking, normalBlockedApps],
  );
  const configuredFocusBlockedPackages = useMemo(
    () => resolveEffectiveBlockedPackages(allApps, focusAllowedApps, 'allow', false)
      .filter((pkg) => pkg !== 'com.anonymous.agonpreview'),
    [allApps, focusAllowedApps],
  );
  const normalScheduleStatus = useMemo(
    () => evaluateNormalScheduleStatus(normalSchedules, new Date(normalScheduleNowMs)),
    [normalScheduleNowMs, normalSchedules],
  );
  const effectiveNormalBlockedPackages = useMemo(
    () => normalScheduleStatus.isBlockingActiveNow ? configuredBlockedPackages : [],
    [configuredBlockedPackages, normalScheduleStatus.isBlockingActiveNow],
  );
  const hasActiveFocusSession = Boolean(
    nativeStatus?.activeSession &&
    (nativeStatus.activeSession.status === 'active' || nativeStatus.activeSession.status === 'paused') &&
    nativeStatus.activeSession.userId === (focusLockUserId ?? 'local-user') &&
    nativeStatus.accessibilityEnabled &&
    nativeStatus.serviceRunning,
  ) || Boolean(focusSession?.session);
  const managedApps = useMemo(() => allApps.map((app) => ({
    packageName: app.pkg,
    appName: app.name,
    normalBlocked: normalBlockedApps.includes(app.pkg),
    focusBlocked: !focusAllowedApps.includes(app.pkg),
    dailyLimitMinutes: appLimits[app.pkg] ?? null,
    isStudySakha: app.pkg === 'com.anonymous.agonpreview',
  })), [allApps, appLimits, focusAllowedApps, normalBlockedApps]);
  const effectiveInternetPackages = useMemo(
    () => getEffectiveInternetBlockedPackages(managedApps.map((app) => ({
      ...app,
      normalBlocked: app.normalBlocked && normalScheduleStatus.isBlockingActiveNow,
    })), hasActiveFocusSession),
    [hasActiveFocusSession, managedApps, normalScheduleStatus.isBlockingActiveNow],
  );
  useEffect(() => {
    const next = normalScheduleStatus.nextTransitionTimestampMs;
    if (next === null) return undefined;
    const timer = setTimeout(() => setNormalScheduleNowMs(Date.now()), Math.max(50, next - Date.now() + 500));
    return () => clearTimeout(timer);
  }, [normalScheduleStatus.nextTransitionTimestampMs]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') setNormalScheduleNowMs(Date.now()); });
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (!hydrated || hydratedUserId !== (focusLockUserId ?? null) || Platform.OS !== 'android' || !focusLockNative?.syncNormalSchedules) return;
    void focusLockNative.syncNormalSchedules(JSON.stringify({ schedules: normalSchedules, normalBlockedPackages: effectiveNormalBlockedPackages, focusBlockedPackages: configuredFocusBlockedPackages, focusActive: hasActiveFocusSession, activeSessionId: focusSession?.session?.id ?? null, internetProtectionEnabled }));
  }, [configuredFocusBlockedPackages, effectiveNormalBlockedPackages, focusLockUserId, focusSession?.session?.id, hasActiveFocusSession, hydrated, hydratedUserId, internetProtectionEnabled, normalSchedules]);
  const refreshVpnState = useCallback(async () => {
    const status = await getVpnStatus();
    setVpnState((current) => ({ ...current, ...status }));
    if (status.vpnRunning && !status.vpnDisconnected) {
      setInternetProtectionEnabled(true);
    }
    return status;
  }, []);
  const syncVpn = useCallback(async (enabled = internetProtectionEnabled) => {
    if (Platform.OS !== 'android') return;
    const status = await syncInternetBlockedPackages(effectiveInternetPackages, enabled, focusSession?.session?.id ?? null);
    setVpnState((current) => ({ ...current, ...status }));
  }, [effectiveInternetPackages, focusSession?.session?.id, internetProtectionEnabled]);
  useEffect(() => {
    if (!hydrated || hydratedUserId !== (focusLockUserId ?? null)) return;
    if (vpnSyncFingerprintRef.current === null) {
      let active = true;
      void refreshVpnState().then((status) => {
        if (!active) return;
        const enabledFromNative = status.vpnRunning && !status.vpnDisconnected;
        vpnSyncFingerprintRef.current = JSON.stringify([
          enabledFromNative || internetProtectionEnabled,
          focusSession?.session?.id ?? null,
          [...effectiveInternetPackages].sort(),
        ]);
      });
      return () => { active = false; };
    }
    const fingerprint = JSON.stringify([
      internetProtectionEnabled,
      focusSession?.session?.id ?? null,
      [...effectiveInternetPackages].sort(),
    ]);
    if (vpnSyncFingerprintRef.current === fingerprint) return;
    vpnSyncFingerprintRef.current = fingerprint;
    void syncVpn(internetProtectionEnabled);
  }, [effectiveInternetPackages, focusLockUserId, focusSession?.session?.id, hydrated, hydratedUserId, internetProtectionEnabled, refreshVpnState, syncVpn]);
  useEffect(() => {
    logFocusDiagnostic('native.vpn_listener.registered');
    const unsubscribe = subscribeVpnStateChanges((payload) => {
      logFocusDiagnostic('native.vpn_state_event', payload as unknown as Record<string, unknown>);
      setVpnState((current) => ({ ...current, ...payload }));
    });
    return () => {
      logFocusDiagnostic('native.vpn_listener.removed');
      unsubscribe();
    };
  }, []);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => { if (next === 'active') void refreshVpnState(); });
    return () => subscription.remove();
  }, [refreshVpnState]);
  const handleInternetToggle = useCallback(async (enabled: boolean) => {
    setInternetProtectionEnabled(enabled);
    if (!enabled) { await syncVpn(false); return; }
    const status = await getVpnStatus();
    setVpnState((current) => ({ ...current, ...status, enabled: true }));
    if (!status.vpnPermissionGranted) {
      const granted = await requestAndroidVpnPermission();
      if (!granted) return;
    }
    await syncVpn(true);
  }, [syncVpn]);
  const recoverVpn = useCallback(async () => {
    const granted = await requestAndroidVpnPermission();
    if (!granted) return { ok: false, message: 'Android VPN permission is still required.' };
    const status = await syncInternetBlockedPackages(effectiveInternetPackages, true, focusSession?.session?.id ?? null);
    setVpnState((current) => ({ ...current, enabled: true, ...status }));
    return { ok: status.vpnPermissionGranted && !status.vpnDisconnected, message: status.vpnRunning ? 'Internet protection is active again.' : 'Android did not start the VPN tunnel.' };
  }, [effectiveInternetPackages, focusSession?.session?.id]);
  const isFocusTimerRunning = Boolean(
    (focusSession?.session && focusSession.isRunning) ||
    nativeStatus?.activeSession?.status === 'active',
  );
  const focusTimerElapsedSeconds = focusSession?.session
    ? focusSession.actualFocusedSeconds
    : nativeStatus?.activeSession
      ? Math.max(0, Math.floor((screenNowMs - nativeStatus.activeSession.startedAt) / 1000))
      : 0;
  const allowedPackageIds = nativeStatus?.activeSession?.strategy === 'allow'
    ? nativeStatus.activeSession.allowedPackageIds ?? []
    : focusAllowedApps;
  const allowedTimerApps = allApps.filter((app) => allowedPackageIds.includes(app.pkg));
  useEffect(() => {
    const removeBlocked = subscribeFocusLockEvent('onBlockedAppDetected', (payload) => {
      const count = payload && typeof payload === 'object' && typeof (payload as { blockedAttemptsToday?: unknown }).blockedAttemptsToday === 'number'
        ? (payload as { blockedAttemptsToday: number }).blockedAttemptsToday
        : null;
      setBlockedAttemptsToday((previous) => count ?? previous + 1);
    });
    const removeExpired = subscribeFocusLockEvent('onSessionExpired', () => {
      // The FocusSessionProvider is the sole completion writer. Refreshing here
      // keeps settings truthful without creating a second history/progress row.
      void refreshNativeState();
    });
    const removeStopped = subscribeFocusLockEvent('onBlockingStopped', () => {
      void refreshNativeState();
    });
    return () => { removeBlocked(); removeExpired(); removeStopped(); };
  }, [refreshNativeState]);

  useEffect(() => {
    const nativeFocusLock = focusLockNative;
    if (
      !hydrated ||
      hydratedUserId !== (focusLockUserId ?? null) ||
      Platform.OS !== 'android' ||
      !nativeFocusLock ||
      typeof nativeFocusLock.setScheduledProtection !== 'function' ||
      !focusLockUserId
    ) return;
    const setScheduledProtection = nativeFocusLock.setScheduledProtection.bind(nativeFocusLock);
    void (async () => {
      await nativeFocusLock.setActiveUser?.(focusLockUserId);
      await setScheduledProtection({
        userId: focusLockUserId,
        enabled: scheduledProtectionEnabled,
        schedules: buildFocusLockSchedules(state.plannerScheduleItems ?? [], normalBlockedApps, 'block'),
      });
      const status = await refreshNativeState();
      if (status?.scheduledProtectionEnabled !== scheduledProtectionEnabled) {
        throw new Error('Android did not confirm the scheduled protection setting.');
      }
    })().catch((error) => {
      console.error('[FocusLock] Scheduled protection could not be synchronized.', error);
      showToast('Scheduled protection could not be synchronized.');
    });
  }, [focusLockUserId, hydrated, hydratedUserId, normalBlockedApps, refreshNativeState, scheduledProtectionEnabled, showToast, state.plannerScheduleItems]);

  const handleApplyProfile = (profile: FocusLockProfile) => {
    if (hasActiveFocusSession && strictLevel >= 2 && strictConfig.lockProfileEdit) {
      showToast('Profile editing is locked during active Strict sessions');
      return;
    }
    const installedSet = new Set(allApps.map((a) => a.id));
    const validAppIds = Platform.OS === 'android' && allApps.length > 0
      ? profile.appIds.filter((id) => installedSet.has(id))
      : profile.appIds;
    const effective = resolveEffectiveBlockedPackages(allApps, validAppIds, profile.strategy, contentRules.websiteBlocking);
    if (Platform.OS === 'android' && allApps.length > 0 && effective.length === 0) {
      showToast('Profile has no installed apps to block');
      return;
    }
    setActiveProfileId(profile.id);
    if (profile.strategy === 'allow') {
      setFocusAllowedApps(validAppIds);
      setAppProfileMode('focus');
    } else {
      setNormalBlockedApps(validAppIds);
      setAppProfileMode('normal');
    }
    if (profile.modeId) setSelectedModeId(profile.modeId);
    showToast(`Profile "${profile.name}" activated`);
  };

  useEffect(() => {
    if (!hydrated || hydratedUserId !== (focusLockUserId ?? null) || Platform.OS !== 'android' || !focusLockNative?.setManualProtection) return;
    let active = true;
    void (async () => {
      await focusLockNative?.setActiveUser?.(focusLockUserId ?? 'local-user');
      await focusLockNative?.setManualProtection?.({
        userId: focusLockUserId ?? 'local-user',
        enabled: effectiveNormalBlockedPackages.length > 0,
        strategy: 'block',
        packageIds: effectiveNormalBlockedPackages,
      });
      const session = nativeStatus?.activeSession;
      if (session?.status === 'active' && session.userId === (focusLockUserId ?? 'local-user') && focusLockNative.updateActiveSessionApps) {
        await focusLockNative.updateActiveSessionApps({
          strategy: 'allow',
          packageIds: configuredFocusBlockedPackages,
          allowedPackageIds: focusAllowedApps,
        });
      }
    })().catch((error) => {
      if (active) {
        console.error('[FocusLock] Focus Lock settings could not be synchronized.', error);
        showToast(error instanceof Error ? error.message : 'Focus Lock settings could not be synchronized.');
      }
    });
    return () => { active = false; };
  }, [configuredFocusBlockedPackages, effectiveNormalBlockedPackages, focusAllowedApps, focusLockUserId, hydrated, hydratedUserId, nativeStatus?.activeSession, showToast]);

  const handleCycleAppLimit = (app: InstalledApp) => {
    setLimitTargetApp(app);
  };

  const handleToggleApp = (appId: string) => {
    if (appId === 'com.anonymous.agonpreview') return;
    if (appProfileMode === 'normal') {
      setNormalBlockedApps((prev) => (prev.includes(appId) ? prev.filter((id) => id !== appId) : [...prev, appId]));
      return;
    }
    setFocusAllowedApps((prev) => (prev.includes(appId) ? prev.filter((id) => id !== appId) : [...prev, appId]));
  };

  const handleSetAppLimit = (app: InstalledApp, limitMins: number | null) => {
    setAppLimits((previous) => {
      const next = { ...previous };
      if (limitMins === null || limitMins <= 0) delete next[app.pkg];
      else next[app.pkg] = limitMins;
      return next;
    });
    setLimitTargetApp(null);
  };

  const handleSaveNormalSchedule = useCallback((draft: Omit<NormalModeSchedule, 'id'>, editingId?: string) => {
    setNormalSchedules((current) => editingId
      ? current.map((item) => item.id === editingId ? { ...draft, id: editingId } : item)
      : [...current, { ...draft, id: `normal_${Date.now()}_${Math.random().toString(36).slice(2, 8)}` }]);
  }, []);
  const handleRequestStrictLevel = (lvl: number) => {
    if (lvl === 3 && strictLevel !== 3) {
      setPendingExtremeConfirm(true);
    } else {
      setStrictLevel(lvl);
      setSelectedModeId(lvl === 1 ? 'quick' : lvl === 2 ? 'strict' : 'deep');
      showToast(`Strictness set to Level ${lvl}`);
    }
  };

  const handleGrantPermission = (permId: string) => {
    const nativeModule = focusLockNative;
    if (Platform.OS === 'android' && nativeModule) {
      const actions: Record<string, (() => Promise<void>) | undefined> = {
        accessibility: () => nativeModule.openAccessibilitySettings(),
        usage: () => nativeModule.openUsageAccessSettings(),
        exact_alarm: nativeModule.openExactAlarmSettings?.bind(nativeModule),
        notification: nativeModule.openNotificationSettings?.bind(nativeModule),
        battery: nativeModule.openBatteryOptimizationSettings?.bind(nativeModule),
        dnd: nativeModule.openDndSettings?.bind(nativeModule),
      };
      const openSettings = actions[permId];
      if (!openSettings) {
        showToast('Settings for this permission are unavailable in this build.');
        return;
      }
      void openSettings()
        .then(() => showToast('Android Settings opened — return here to verify status.'))
        .catch((error: unknown) => {
          console.error(`[FocusLock] ${permId} settings could not be opened.`, error);
          showToast('Android Settings could not be opened. Try again from App Info.');
        });
      return;
    }
    showToast('This permission is unavailable on the current platform');
  };

  const analyticsData = useMemo<AnalyticsRangeData>(() => {
    const now = screenNowMs;
    const windowMs = analyticsRange === 'Daily' ? 24 * 60 * 60 * 1000 : analyticsRange === 'Monthly' ? 30 * 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
    const records = historyRecords.filter((record) => {
      const completedAt = Date.parse(record.completedAt);
      return Number.isFinite(completedAt) && now - completedAt >= 0 && now - completedAt <= windowMs;
    });
    const seconds = records.reduce((total, record) => {
      const value = record as FocusHistoryRecord & { actualSeconds?: number; minutes?: number };
      return total + (Number.isFinite(value.actualSeconds) ? Number(value.actualSeconds) : Math.max(0, Number(value.minutes) * 60 || 0));
    }, 0);
    const completed = records.filter((record) => !record.status || record.status === 'completed').length;
    const longest = records.reduce((max, record) => {
      const value = record as FocusHistoryRecord & { actualSeconds?: number; minutes?: number };
      return Math.max(max, Number(value.actualSeconds) || Number(value.minutes) * 60 || 0);
    }, 0);
    const usageMs = allApps.reduce((total, app) => total + Math.max(0, app.usedMs ?? 0), 0);
    return {
      summary: {
        blockedTime: 'Unavailable', blockedAttempts: analyticsRange === 'Daily' ? blockedAttemptsToday : null, sessionsCompleted: completed,
        longestSession: longest ? `${Math.round(longest / 60)}m` : '0m', focusScore: completed ? Math.round((completed / Math.max(1, records.length)) * 100) : 0,
        scoreDelta: '—', mostDistractingApp: 'Unavailable', mostDistractingTime: 'Unavailable', unlockAttempts: 0, emergencyBreaks: 0,
        consistency: records.length ? `${Math.round((completed / records.length) * 100)}%` : '—', streak: 0,
        actualDistractionUsage: analyticsRange === 'Daily' && nativeStatus?.usageAccessEnabled
          ? formatUsageDuration(usageMs)
          : 'Unavailable',
        estimatedTimeReclaimed: 'Unavailable',
      },
      focusTrend: seconds ? [{ label: analyticsRange, focusMins: Math.round(seconds / 60), completion: completed ? Math.round((completed / Math.max(1, records.length)) * 100) : 0 }] : [],
      appAttempts: [],
    };
  }, [allApps, analyticsRange, blockedAttemptsToday, historyRecords, nativeStatus?.usageAccessEnabled, screenNowMs]);
  const heatmapData = useMemo<HeatmapData>(() => ({ slots: [], rows: [] }), []);
  const permissionItems = useMemo(() => permissions.map((permission) => {
    if (Platform.OS !== 'android') return { ...permission, status: 'Unavailable' as const };
    if (!nativeStatus) return { ...permission, status: 'Unknown' as const };
    if (permission.id === 'accessibility') {
      const health = getAccessibilityServiceHealth(nativeStatus);
      const status = health === 'connected'
        ? 'Granted'
        : health === 'disabled'
          ? 'Not Granted'
          : health === 'initializing'
            ? 'Checking'
            : health === 'initialization_failed'
              ? 'Initialization Failed'
              : health === 'disconnected'
                ? 'Disconnected'
                : 'Unknown';
      return {
        ...permission,
        status: status as PermissionStatusType,
        statusReason: health === 'initialization_failed'
          ? `The permission is enabled, but the service could not initialize${nativeStatus.accessibilityServiceError ? ` (${nativeStatus.accessibilityServiceError})` : ''}. Reopen Android Accessibility settings to reconnect it.`
          : undefined,
      };
    }
    if (permission.id === 'usage') return { ...permission, status: nativeStatus.usageAccessEnabled ? 'Granted' as const : 'Not Granted' as const };
    if (permission.id === 'exact_alarm') {
      if (nativeStatus.androidApiLevel !== undefined && nativeStatus.androidApiLevel < 31) {
        return { ...permission, status: 'Unavailable' as const, desc: 'Exact-alarm access is not a separate user permission on this Android version.' };
      }
      return { ...permission, status: nativeStatus.exactAlarmEnabled ? 'Granted' as const : 'Needs Attention' as const };
    }
    if (permission.id === 'notification') return { ...permission, status: nativeStatus.notificationsEnabled ? 'Granted' as const : 'Not Granted' as const };
    if (permission.id === 'battery') return { ...permission, status: nativeStatus.batteryOptimizationIgnored ? 'Granted' as const : 'Needs Attention' as const };
    if (permission.id === 'dnd') {
      if (nativeStatus.androidApiLevel !== undefined && nativeStatus.androidApiLevel < 23) {
        return { ...permission, status: 'Unavailable' as const, desc: 'Do Not Disturb access is not supported on this Android version.' };
      }
      return { ...permission, status: nativeStatus.dndAccessEnabled ? 'Granted' as const : 'Not Granted' as const };
    }
    return { ...permission, status: 'Unknown' as const };
  }), [nativeStatus, permissions]);
  const grantedPermsCount = useMemo(() => permissionItems.filter((p) => p.status === 'Granted').length, [permissionItems]);
  const readinessPct = permissionItems.length > 0
    ? Math.round((grantedPermsCount / permissionItems.length) * 100)
    : 0;
  const uninstallReadinessPct = Math.round((uninstallProtectionLayers / 3) * 100);
  const vpnReady = !internetProtectionEnabled || (vpnState.vpnPermissionGranted && vpnState.vpnRunning && !vpnState.vpnDisconnected);
  const combinedReadinessPct = internetProtectionEnabled
    ? Math.round((readinessPct + uninstallReadinessPct + (vpnReady ? 100 : 0)) / 3)
    : Math.round((readinessPct + uninstallReadinessPct) / 2);

  const handleAndroidBack = useCallback((): boolean => {
    if (showPinSetupModal) {
      setShowPinSetupModal(false);
      return true;
    }
    if (pendingExtremeConfirm) {
      setPendingExtremeConfirm(false);
      return true;
    }
    if (showEmergencyModal) {
      setShowEmergencyModal(false);
      return true;
    }
    if (screen !== 'home') {
      setScreen('home');
      return true;
    }
    return false;
  }, [pendingExtremeConfirm, screen, showEmergencyModal, showPinSetupModal]);

  const filteredApps = useMemo(() => {
    return filterManagedApps(
      allApps.map((app) => ({
        ...app,
        packageName: app.pkg,
        appName: app.name,
        normalBlocked: normalBlockedApps.includes(app.pkg),
        focusBlocked: !focusAllowedApps.includes(app.pkg),
        dailyLimitMinutes: appLimits[app.pkg] ?? null,
        isStudySakha: app.pkg === 'com.anonymous.agonpreview',
      })),
      appProfileMode,
      appSearch,
      appFilter,
    );
  }, [allApps, appFilter, appLimits, appProfileMode, appSearch, focusAllowedApps, normalBlockedApps]);

  const renderSubHeader = (title: string, subtitle?: string) => (
    <SSDSScreenHeader
      safeTop
      title={title}
      subtitle={subtitle}
      onBackPress={() => {
        if (screen === 'apps' && restrictionEditMode) {
          setRestrictionEditMode(false);
          setScreen('restriction');
          return;
        }
        setScreen('home');
      }}
    />
  );

  /* ==========================================================================
   * SCREEN RENDERER
   * ======================================================================== */
  const renderScreenContent = () => {
    switch (screen) {
      case 'home':
        return (
          <View style={styles.flex1}>
            <SSDSScreenHeader
              safeTop
              title="Focus Lock"
              subtitle="Choose apps and check Android protection"
              onBackPress={() => navigation.goBack()}
            />
            {/* SCROLLABLE DASHBOARD BODY */}
            <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
              <ResponsiveContainer
                variant="wide"
                maxWidth={isExpandedOrLarger ? 1160 : 780}
                padded={false}
              >
                <View style={{ marginBottom: 14 }}>
                  <TrustedControlEntrySection
                    incomingLockedAuth={incomingLockedAuth}
                    incomingPendingAuth={incomingPendingAuth}
                    incomingRequestsCount={incomingRequests.length}
                    managedCount={managedList.length}
                    controllerProfile={controllerProfile}
                    onPress={() => {
                      const targetTab =
                        incomingRequests.length > 0 && !incomingLockedAuth && !incomingPendingAuth
                          ? 'requests'
                          : !incomingLockedAuth && !incomingPendingAuth && managedList.length > 0
                            ? 'people_i_control'
                            : 'my_controller';
                      navigation.navigate('TrustedControlHub', { initialTab: targetTab });
                    }}
                  />
                </View>
                <SplitView
                  testID="focus-lock-split-view"
                  splitAt="expanded"
                  leftRatio={0.48}
                  showDivider={false}
                  gap={gutter}
                  stackOnCompact
                  leftPane={
                    <View style={{ gap: 10 }}>
                      <SSDSText variant="Overline" style={{ color: theme.textMuted, paddingHorizontal: 4 }}>
                        DISCIPLINE CONTROLS
                      </SSDSText>
                      <View
                        testID="focus-lock-discipline-grid"
                        onLayout={(event) => {
                          const width = event.nativeEvent.layout.width;
                          setDisciplineGridWidth((previous) => previous === width ? previous : width);
                        }}
                        style={styles.disciplineControlsGrid}
                      >
                        {([
                          { id: 'strict', title: 'Lock Mode & Strictness', sub: `Level ${strictLevel} • ${strictLevel === 3 ? 'Extreme' : strictLevel === 2 ? 'Strong' : 'Normal'}`, icon: Lock, color: strictLevel === 3 ? '#F43F5E' : '#F59E0B', bg: strictLevel === 3 ? 'rgba(244,63,94,0.12)' : 'rgba(245,158,11,0.12)' },
                          { id: 'apps', title: 'App Selection', sub: `${normalBlockedApps.length} blocked • ${focusAllowedApps.length} focus allowed`, icon: Smartphone, color: '#8B5CF6', bg: 'rgba(139,92,246,0.12)' },
                          { id: 'analytics', title: 'Usage Analytics', sub: 'Understand your digital habits', icon: BarChart3, color: '#6366F1', bg: 'rgba(99,102,241,0.12)' },
                          { id: 'content', title: 'Web & Shorts', sub: 'Reels & URL guard', icon: Globe, color: '#F43F5E', bg: 'rgba(244,63,94,0.12)' },
                        ] as const).map((item) => {
                          const Icon = item.icon;
                          const itemLocked = isStudentLocked && item.id !== 'analytics';
                          return (
                            <View
                              key={item.id}
                              testID={`focus-lock-discipline-card-${item.id}`}
                              style={[styles.disciplineControlSlot, { width: disciplineCardWidth }]}
                            >
                              <SSDSCard
                                interactive
                                onPress={() => {
                                  if (item.id === 'analytics') {
                                    navigation.navigate('DeviceUsageAnalytics');
                                    return;
                                  }
                                  if (itemLocked) {
                                    setLockedSettingName(item.title);
                                    return;
                                  }
                                  setScreen(item.id);
                                }}
                                style={[styles.controlCard, { backgroundColor: theme.cardBg, borderColor: theme.border }]}
                              >
                                <View style={styles.rowBetween}>
                                  <View style={[styles.iconBox36, { backgroundColor: item.bg }]}>
                                    <Icon size={17} color={item.color} />
                                  </View>
                                  {itemLocked ? (
                                    <Lock size={15} color={theme.textMuted} />
                                  ) : (
                                    <ChevronRight size={16} color={theme.textMuted} />
                                  )}
                                </View>
                                <View style={styles.disciplineControlText}>
                                  <Text style={[styles.textXsBold, { color: theme.textPrimary }]}>{item.title}</Text>
                                  <Text numberOfLines={1} style={[styles.text10Muted, { color: theme.textMuted, marginTop: 2 }]}>
                                    {item.sub}
                                  </Text>
                                </View>
                              </SSDSCard>
                            </View>
                          );
                        })}
                      </View>
                    </View>
                  }
                  rightPane={
                    <View style={{ gap: 14 }}>
                      <BlockStudySakhaUninstall
                        studentUserId={focusLockUserId || ''}
                        supabase={supabase as unknown as SupabaseLikeClient}
                        trustedControl={{
                          locked: trustedControlLocked,
                          controllerName: controllerProfile?.name || 'Trusted Controller',
                          controllerUsername: controllerProfile?.username,
                        }}
                        isOffline={false}
                        onStatusChange={handleUninstallStatusChange}
                      />

                      {/* L. PERMISSION HEALTH QUICK BAR */}
                      <SSDSCard
                        interactive
                        onPress={() => setScreen('settings')}
                        style={[styles.cardRounded2xl, { backgroundColor: theme.cardBg, borderColor: theme.border, gap: 12 }]}
                      >
                        <View style={[styles.rowGap10, { flex: 1 }]}>
                          <Cpu size={18} color={combinedReadinessPct === 100 ? theme.emerald : theme.amber} />
                          <View style={styles.flex1}>
                            <SSDSText variant="CardTitle" style={{ color: theme.textPrimary }}>Android Protection Readiness</SSDSText>
                            <Text style={[styles.text10Muted, { color: theme.textMuted, marginTop: 1 }]}>
                              {grantedPermsCount}/{permissions.length} permissions ready • Uninstall {uninstallProtectionLayers}/3 layers{internetProtectionEnabled ? ` • VPN ${vpnReady ? 'ready' : 'alert'}` : ''}
                            </Text>
                          </View>
                        </View>
                        <Text style={[styles.textXsExtraBold, { color: combinedReadinessPct === 100 ? theme.emerald : theme.amber }]}>
                          {combinedReadinessPct}%
                        </Text>
                        <View style={[styles.progressTrack, { backgroundColor: theme.surfaceElevated }]}>
                          <View style={[styles.progressFill, { width: `${combinedReadinessPct}%`, backgroundColor: combinedReadinessPct === 100 ? theme.emerald : theme.amber }]} />
                        </View>
                      </SSDSCard>
                    </View>
                  }
                />
              </ResponsiveContainer>
            </ScrollView>
          </View>
        );

      case 'apps':
        return (
          <View style={styles.flex1}>
            {renderSubHeader('App Management', 'Choose access one application at a time')}
            <ScrollView contentContainerStyle={styles.scrollBody}>
              <InternetProtectionCard
                netState={{ ...vpnState, enabled: internetProtectionEnabled }}
                normalBlockedCount={normalBlockedApps.length}
                focusBlockedCount={configuredFocusBlockedPackages.length}
                onToggleEnabled={(enabled) => { void handleInternetToggle(enabled); }}
                onPressRetryVpn={() => setShowVpnRecovery(true)}
                onPressAllowVpn={() => { void requestAndroidVpnPermission().then(refreshVpnState); }}
              />
              <View style={styles.profileModeRow}>
                <Pressable
                  testID="app-mode-normal"
                  accessibilityRole="tab"
                  accessibilityState={{ selected: appProfileMode === 'normal' }}
                  onPress={() => setAppProfileMode('normal')}
                  style={({ pressed }) => [
                    styles.profileModeBtn,
                    {
                      backgroundColor: appProfileMode === 'normal'
                        ? (theme.isDark ? 'rgba(220,38,38,0.2)' : 'rgba(220,38,38,0.12)')
                        : theme.cardBg,
                      borderColor: appProfileMode === 'normal' ? '#DC2626' : theme.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={[
                      styles.profileModeBtnText,
                      { color: appProfileMode === 'normal' ? '#DC2626' : theme.textSecondary },
                    ]}
                  >
                    Normal Mode
                  </Text>
                </Pressable>
                <Pressable
                  testID="app-mode-focus"
                  accessibilityRole="tab"
                  accessibilityState={{ selected: appProfileMode === 'focus' }}
                  onPress={() => setAppProfileMode('focus')}
                  style={({ pressed }) => [
                    styles.profileModeBtn,
                    {
                      backgroundColor: appProfileMode === 'focus'
                        ? (theme.isDark ? 'rgba(5,150,105,0.2)' : 'rgba(5,150,105,0.12)')
                        : theme.cardBg,
                      borderColor: appProfileMode === 'focus' ? '#059669' : theme.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={[
                      styles.profileModeBtnText,
                      { color: appProfileMode === 'focus' ? '#059669' : theme.textSecondary },
                    ]}
                  >
                    Focus Mode
                  </Text>
                </Pressable>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <SSDSSearchInput
                  value={appSearch}
                  onChangeText={setAppSearch}
                  placeholder="Search installed applications..."
                  style={[styles.searchBox, { flex: 1, backgroundColor: theme.cardBg, borderColor: theme.border }]}
                />
                <NormalScheduleButton visible={appProfileMode === 'normal'} scheduleStatus={normalScheduleStatus} onPress={() => setShowNormalSchedules(true)} />
              </View>
              <AppFilterChips activeFilter={appFilter} onChangeFilter={setAppFilter} dark={theme.isDark} />

              <AppSelectionList
                apps={filteredApps}
                selectedAppIds={appProfileMode === 'normal' ? normalBlockedApps : focusAllowedApps}
                strategy={appProfileMode === 'normal' ? 'block' : 'allow'}
                onToggleApp={handleToggleApp}
                onCycleAppLimit={handleCycleAppLimit}
                theme={theme}
                mode={appProfileMode}
                netState={{ ...vpnState, enabled: internetProtectionEnabled }}
                appLimits={appLimits}
                normalBlockedIds={normalBlockedApps}
                normalScheduleStatus={normalScheduleStatus}
              />
            </ScrollView>
          </View>
        );

      case 'strict':
        return (
          <View style={styles.flex1}>
            {renderSubHeader('Lock Mode & Strictness', 'Choose discipline level and safety friction')}
            <ScrollView contentContainerStyle={styles.scrollBody}>
              <SSDSText variant="Overline" style={{ color: theme.textMuted, paddingHorizontal: 4 }}>
                DISCIPLINE MODE & LEVEL
              </SSDSText>
              <StrictModeSelector level={strictLevel} onRequestSelectLevel={handleRequestStrictLevel} theme={theme} />

              <SSDSCard variant="outlined" style={[styles.cardRounded2xl, { backgroundColor: theme.cardBg, borderColor: theme.border, padding: 16, gap: 12 }]}>
                <Text style={[styles.textXsExtraBold, { color: theme.textPrimary }]}>Safeguards & Friction</Text>

                <View style={styles.rowBetween}>
                  <Text style={[styles.textXsSemi, { color: theme.textSecondary }]}>Unlock Cooldown</Text>
                  <SSDSSegmentedControl
                    value={strictConfig.cooldownMins}
                    onChange={(cooldownMins) => {
                      setStrictConfig((current) => ({ ...current, cooldownMins }));
                    }}
                    options={[1, 5, 10, 15].map((m) => ({ label: `${m}m`, value: m }))}
                  />
                </View>

                {([
                  { key: 'preventAccidental', label: 'Prevent accidental unlocking' },
                  { key: 'pinProtection', label: hasConfiguredPin ? 'PIN protection (Configured)' : 'PIN protection (Not configured)' },
                  { key: 'trustedApproval', label: 'Trusted person approval (Extreme)' },
                  { key: 'commitmentConfirm', label: 'Session commitment confirmation' },
                  { key: 'limitEmergencyExits', label: 'Limit emergency exits (2/week)' },
                  { key: 'lockProfileEdit', label: 'Lock profile changes while active' },
                  { key: 'lockScheduleEdit', label: 'Lock schedule edits while active' },
                ] as const).map((opt) => (
                  <View key={opt.key} style={styles.rowBetween}>
                    <Text style={[styles.textXsSemi, { color: theme.textSecondary, flex: 1 }]}>{opt.label}</Text>
                    <PillToggle
                      value={opt.key === 'pinProtection' ? strictConfig.pinProtection && hasConfiguredPin : strictConfig[opt.key]}
                      onToggle={() => {
                        if (opt.key === 'pinProtection') {
                          if (hasActiveFocusSession && strictLevel >= 2) {
                            showToast('Cannot modify Exit PIN during an active Strict session');
                            return;
                          }
                          if (!hasConfiguredPin) {
                            setPinDraft('');
                            setPinConfirmDraft('');
                            setPinSetupError('');
                            setShowPinSetupModal(true);
                            return;
                          }
                          setStrictConfig((c) => ({ ...c, pinProtection: !c.pinProtection }));
                          return;
                        }
                        setStrictConfig((c) => ({ ...c, [opt.key]: !c[opt.key] }));
                      }}
                      isDark={theme.isDark}
                    />
                  </View>
                ))}
                {hasConfiguredPin && (
                  <View style={styles.rowGap8}>
                    <SSDSButton
                      variant="outline"
                      size="small"
                      onPress={() => {
                        if (hasActiveFocusSession && strictLevel >= 2) {
                          showToast('Cannot change Exit PIN during an active Strict session');
                          return;
                        }
                        setPinDraft('');
                        setPinConfirmDraft('');
                        setPinSetupError('');
                        setShowPinSetupModal(true);
                      }}
                    >
                      Change Exit PIN
                    </SSDSButton>
                    <SSDSButton
                      variant="destructive"
                      size="small"
                      onPress={() => {
                        if (hasActiveFocusSession && strictLevel >= 2) {
                          showToast('Cannot remove Exit PIN during an active Strict session');
                          return;
                        }
                        void clearExitPin(state.user?.id).then(() => {
                          setHasConfiguredPin(false);
                          setStrictConfig((c) => ({ ...c, pinProtection: false }));
                          showToast('Exit PIN removed');
                        }).catch((error) => {
                          console.error('[FocusLock] Exit PIN could not be removed.', error);
                          showToast('Exit PIN could not be removed.');
                        });
                      }}
                    >
                      Remove PIN
                    </SSDSButton>
                  </View>
                )}
                <View style={styles.rowBetween}>
                  <View style={[styles.flex1, { paddingRight: 10 }]}>
                    <Text style={[styles.textXsSemi, { color: theme.textSecondary }]}>Sync with Focus Centre Pomodoro</Text>
                    <Text style={[styles.text10Muted, { color: theme.textMuted }]}>Pause app protection during scheduled breaks.</Text>
                  </View>
                  <PillToggle
                    value={strictConfig.syncPomodoro}
                    onToggle={() => {
                      setStrictConfig((current) => ({ ...current, syncPomodoro: !current.syncPomodoro }));
                    }}
                    isDark={theme.isDark}
                  />
                </View>
              </SSDSCard>

              <SSDSCard variant="filled" style={[styles.cardRounded2xl, { backgroundColor: theme.emeraldSoft, borderColor: 'rgba(16,185,129,0.22)', gap: 6 }]}>
                <View style={styles.rowGap6}>
                  <Phone size={14} color={theme.emerald} />
                  <Text style={[styles.text11Bold, { color: theme.emerald }]}>Emergency Access Always Preserved</Text>
                </View>
                <Text style={[styles.text11Relaxed, { color: theme.textSecondary }]}>
                  Emergency calling and critical device safety actions are never blocked. Focus Lock does not prevent uninstalling or force-stopping the app; that requires Android Device Policy privileges.
                </Text>
              </SSDSCard>
            </ScrollView>
          </View>
        );

      case 'analytics':
        return (
          <View style={styles.flex1}>
            {renderSubHeader('Focus Analytics', 'Actual usage vs blocked attempts kept separate')}
            <ScrollView contentContainerStyle={styles.scrollBody}>
              <View style={styles.rowBetween}>
              <SSDSSegmentedControl
                value={analyticsRange}
                onChange={setAnalyticsRange}
                options={(['Daily', 'Weekly', 'Monthly'] as const).map((range) => ({ label: range, value: range }))}
              />
              </View>

              {analyticsData.focusTrend.length === 0 && (analyticsData.summary.blockedAttempts ?? 0) === 0 ? (
                <View style={[styles.emptyAnalyticsBox, { backgroundColor: theme.cardBg, borderColor: theme.border }]}>
                  <BarChart3 size={40} color={theme.textMuted} />
                  <Text style={[styles.textSmBold, { color: theme.textPrimary }]}>No Focus Data Yet</Text>
                  <Text style={[styles.textXsMutedCenter, { color: theme.textMuted }]}>
                    Complete your first Study Sakha Focus Lock session to unlock behavioral heatmaps and distraction trends.
                  </Text>
                </View>
              ) : (
                <>
                  <View style={[styles.separationBanner, { backgroundColor: theme.indigoSoft, borderColor: theme.indigoBorder }]}>
                    <View style={styles.separationCol}>
                      <Text style={[styles.separationLabel, { color: theme.textMuted }]}>ACTUAL USAGE</Text>
                      <Text style={[styles.textXsExtraBold, { color: theme.textPrimary, marginTop: 2 }]}>
                        {analyticsData.summary.actualDistractionUsage}
                      </Text>
                    </View>
                    <View style={[styles.separationCol, { borderLeftWidth: 1, borderRightWidth: 1, borderColor: theme.indigoBorder }]}>
                      <Text style={[styles.separationLabel, { color: theme.textMuted }]}>BLOCKED ATTEMPTS</Text>
                      <Text style={[styles.textXsExtraBold, { color: theme.rose, marginTop: 2 }]}>
                        {analyticsData.summary.blockedAttempts ?? 'Unavailable'}
                      </Text>
                    </View>
                    <View style={styles.separationCol}>
                      <Text style={[styles.separationLabel, { color: theme.textMuted }]}>EST. RECLAIMED</Text>
                      <Text style={[styles.textXsExtraBold, { color: theme.emerald, marginTop: 2 }]}>
                        {analyticsData.summary.estimatedTimeReclaimed}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.controlsGrid}>
                    <AnalyticsCard label="Total Blocked Time" value={analyticsData.summary.blockedTime} trend={analyticsData.summary.scoreDelta} sub={`${analyticsData.summary.sessionsCompleted} sessions`} theme={theme} />
                    <AnalyticsCard label="Daily Focus Score" value={`${analyticsData.summary.focusScore}/100`} trend={analyticsData.summary.scoreDelta} sub={`Consistency ${analyticsData.summary.consistency}`} theme={theme} />
                    <AnalyticsCard label="Most Distracting" value={analyticsData.summary.mostDistractingApp} sub={`Peak: ${analyticsData.summary.mostDistractingTime}`} theme={theme} />
                    <AnalyticsCard label="Longest Sprint" value={analyticsData.summary.longestSession} sub={`${analyticsData.summary.streak}d streak • ${analyticsData.summary.emergencyBreaks} emergency`} theme={theme} />
                  </View>

                  <DistractionChart
                    focusTrend={analyticsData.focusTrend}
                    appAttempts={analyticsData.appAttempts}
                    heatmap={heatmapData}
                    theme={theme}
                  />
                </>
              )}
            </ScrollView>
          </View>
        );

      case 'content':
        return (
          <View style={styles.flex1}>
            {renderSubHeader('Content & Web Filtering', 'Browser, URLs & keyword guards')}
            <ScrollView contentContainerStyle={styles.scrollBody}>
              <SSDSCard variant="outlined" style={[styles.cardRounded2xl, { backgroundColor: theme.cardBg, borderColor: theme.border, padding: 16, gap: 12 }]}>
                <Text style={[styles.textXsExtraBold, { color: theme.textPrimary }]}>Browser & Short-Form Controls</Text>
                <View style={styles.rowBetween}>
                  <View style={[styles.flex1, { paddingRight: 10 }]}>
                    <Text style={[styles.textXsSemi, { color: theme.textPrimary }]}>Browser App Blocking</Text>
                    <Text style={[styles.text10Muted, { color: theme.textMuted }]}>Blocks installed browser apps during Blocklist sessions</Text>
                  </View>
                  <PillToggle
                    value={contentRules.websiteBlocking}
                    onToggle={() => setContentRules((c) => ({ ...c, websiteBlocking: !c.websiteBlocking }))}
                    isDark={theme.isDark}
                    accessibilityLabel="Browser App Blocking"
                  />
                </View>
              </SSDSCard>

              {/* Custom Blocked URLs */}
              <SSDSCard variant="outlined" style={[styles.cardRounded2xl, { backgroundColor: theme.cardBg, borderColor: theme.border, padding: 16, gap: 10 }]}>
                <Text style={[styles.textXsBold, { color: theme.textPrimary }]}>Custom Blocked URLs</Text>
                <View style={styles.rowGap8}>
                  <SSDSTextInput
                    value={newUrlInput}
                    onChangeText={setNewUrlInput}
                    placeholder="e.g., twitter.com"
                    style={{ flex: 1 }}
                  />
                  <SSDSButton
                    variant="primary"
                    size="small"
                    onPress={() => {
                      if (!newUrlInput.trim()) return;
                      setContentRules((c) => ({ ...c, customUrls: [newUrlInput.trim(), ...c.customUrls] }));
                      setNewUrlInput('');
                    }}
                    style={styles.addInlineBtn}
                  >
                    Add
                  </SSDSButton>
                </View>
                <View style={styles.wrapRow}>
                  {contentRules.customUrls.map((u) => (
                    <View key={u} style={[styles.removableChip, { backgroundColor: theme.roseSoft }]}>
                      <Text style={{ fontSize: 10, fontWeight: '600', color: theme.rose }}>{u}</Text>
                      <SSDSIconButton
                        icon={X}
                        label={`Remove ${u}`}
                        variant="ghost"
                        size="small"
                        onPress={() => setContentRules((c) => ({ ...c, customUrls: c.customUrls.filter((x) => x !== u) }))}
                      />
                    </View>
                  ))}
                </View>
              </SSDSCard>

              {/* Keyword Rules */}
              <SSDSCard variant="outlined" style={[styles.cardRounded2xl, { backgroundColor: theme.cardBg, borderColor: theme.border, padding: 16, gap: 10 }]}>
                <Text style={[styles.textXsBold, { color: theme.textPrimary }]}>Keyword Website Filters</Text>
                <View style={styles.rowGap8}>
                  <SSDSTextInput
                    value={newKeywordInput}
                    onChangeText={setNewKeywordInput}
                    placeholder="Add distracting keyword..."
                    style={{ flex: 1 }}
                  />
                  <SSDSButton
                    variant="primary"
                    size="small"
                    onPress={() => {
                      if (!newKeywordInput.trim()) return;
                      setContentRules((c) => ({ ...c, keywords: [newKeywordInput.trim(), ...c.keywords] }));
                      setNewKeywordInput('');
                    }}
                    style={styles.addInlineBtn}
                  >
                    Add
                  </SSDSButton>
                </View>
                <View style={styles.wrapRow}>
                  {contentRules.keywords.map((k) => (
                    <View key={k} style={[styles.removableChip, { backgroundColor: theme.surfaceElevated }]}>
                      <Text style={{ fontSize: 10, fontWeight: '600', color: theme.textSecondary }}>#{k}</Text>
                      <SSDSIconButton
                        icon={X}
                        label={`Remove keyword ${k}`}
                        variant="ghost"
                        size="small"
                        onPress={() => setContentRules((c) => ({ ...c, keywords: c.keywords.filter((x) => x !== k) }))}
                      />
                    </View>
                  ))}
                </View>
              </SSDSCard>
            </ScrollView>
          </View>
        );

      case 'restriction':
        return (
          <View style={[styles.flex1, { backgroundColor: theme.screenBg }]}>
            <SSDSScreenHeader
              safeTop
              title="Study Sakha"
              subtitle={isFocusTimerRunning ? 'Studying · Focus Timer active' : 'Focus Timer restriction'}
              rightActions={
                <View style={[styles.rowGap8, { alignItems: 'center' }]}>
                  <View style={[styles.statusPill, { backgroundColor: theme.tealSoft, borderColor: theme.teal }]}>
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: theme.teal }} />
                    <Text style={[styles.text10Bold, { color: theme.teal }]}>Studying</Text>
                  </View>
                </View>
              }
            />
            <ScrollView contentContainerStyle={[styles.scrollBody, { flexGrow: 1 }]}>
              <View style={[styles.centerModalCard, { backgroundColor: theme.cardBg, borderColor: theme.border, alignItems: 'center', gap: 12 }]}>
                <View style={[styles.iconBox44, { backgroundColor: theme.tealSoft }]}>
                  <ShieldCheck size={23} color={theme.teal} />
                </View>
                <Text style={[styles.timerDigits, { color: theme.textPrimary, fontVariant: ['tabular-nums'] }]}>
                  {formatElapsedHms(focusTimerElapsedSeconds)}
                </Text>
                <Text style={[styles.textXsMutedCenter, { color: theme.textMuted }]}>
                  Only allowed apps can be used during your active Focus Timer.
                </Text>
                {Boolean(lastRedirectNotice) ? (
                  <Pressable onPress={() => setLastRedirectNotice(null)} style={[styles.redirectNotice, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
                    <Text style={[styles.text10Muted, { color: theme.textSecondary, flex: 1 }]}>{lastRedirectNotice}</Text>
                    <X size={14} color={theme.textMuted} />
                  </Pressable>
                ) : null}
              </View>

              <SSDSCard variant="outlined" style={[styles.cardRounded2xl, { backgroundColor: theme.cardBg, borderColor: theme.border, gap: 12 }]}>
                <View style={styles.rowBetween}>
                  <View style={styles.flex1}>
                    <SSDSText variant="CardTitle">Allowed Apps</SSDSText>
                    <SSDSText variant="Caption" color="textTertiary">
                      {allowedTimerApps.length ? `${allowedTimerApps.length} apps available during focus` : 'Choose apps that may open during focus'}
                    </SSDSText>
                  </View>
                  {allowedTimerApps.length ? (
                    <SSDSButton
                      variant="text"
                      size="small"
                      onPress={() => {
                        setAppProfileMode('focus');
                        setRestrictionEditMode(true);
                        setScreen('apps');
                      }}
                    >
                      Edit
                    </SSDSButton>
                  ) : null}
                </View>
                {allowedTimerApps.length === 0 ? (
                  <View style={[styles.emptyAllowedCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
                    <Text style={[styles.textXsSemi, { color: theme.textPrimary }]}>No Allowed Apps</Text>
                    <Text style={[styles.text10Muted, { color: theme.textMuted, textAlign: 'center' }]}>
                      Select the apps you want available while the timer is running.
                    </Text>
                    <SSDSButton
                      variant="secondary"
                      onPress={() => {
                        setAppProfileMode('focus');
                        setRestrictionEditMode(true);
                        setScreen('apps');
                      }}
                    >
                      Select Allowed Apps
                    </SSDSButton>
                  </View>
                ) : (
                  <View style={styles.allowedAppsGrid}>
                    {allowedTimerApps.map((app) => (
                      <Pressable
                        key={app.pkg}
                        accessibilityRole="button"
                        accessibilityLabel={`Open ${app.name}`}
                        style={[styles.allowedAppItem, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}
                        onPress={() => {
                          const launchApp = focusLockNative?.launchApp;
                          if (!launchApp) {
                            showToast('Open apps from the return screen is available in an updated Android build.');
                            return;
                          }
                          void launchApp(app.pkg).catch((error) => {
                            console.error(`[FocusLock] ${app.name} could not be opened from the Focus Timer screen.`, error);
                            showToast(`${app.name} could not be opened.`);
                          });
                        }}
                      >
                        {app.iconBase64 ? (
                          <Image source={{ uri: `data:image/png;base64,${app.iconBase64}` }} style={styles.allowedAppIcon} />
                        ) : (
                          <View style={[styles.allowedAppIcon, styles.appFallbackIcon, { backgroundColor: theme.tealSoft }]}>
                            <Text style={[styles.text10Bold, { color: theme.teal }]}>{app.short}</Text>
                          </View>
                        )}
                        <Text numberOfLines={1} style={[styles.text10Semi, { color: theme.textPrimary }]}>{app.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </SSDSCard>

              <SSDSCard variant="outlined" style={[styles.cardRounded2xl, { backgroundColor: theme.cardBg, borderColor: theme.border, gap: 12 }]}>
                <View style={styles.rowBetween}>
                  <View style={styles.flex1}>
                    <SSDSText variant="CardTitle">Show return button</SSDSText>
                    <SSDSText variant="Caption" color="textTertiary">Keep a quick way back while using an allowed app.</SSDSText>
                  </View>
                  <PillToggle
                    value={returnButtonEnabled}
                    onToggle={() => void updateReturnButtonSettings({
                      enabled: !returnButtonEnabled,
                      side: returnButtonSide,
                      yPercent: returnButtonYPercent,
                    })}
                    isDark={theme.isDark}
                  />
                </View>
                {returnButtonEnabled ? (
                  <View style={styles.rowBetween}>
                    <Text style={[styles.textXsSemi, { color: theme.textSecondary }]}>Docked edge</Text>
                    <SSDSSegmentedControl
                      value={returnButtonSide}
                      onChange={(side) => void updateReturnButtonSettings({
                        enabled: returnButtonEnabled,
                        side,
                        yPercent: returnButtonYPercent,
                      })}
                      options={[
                        { label: 'Left', value: 'left' },
                        { label: 'Right', value: 'right' },
                      ]}
                    />
                  </View>
                ) : null}
              </SSDSCard>
            </ScrollView>
            <View style={[styles.restrictionDock, { backgroundColor: theme.screenBg, borderTopColor: theme.border }]}>
              <SSDSButton
                fullWidth
                leadingIcon={ChevronLeft}
                onPress={() => navigation.navigate('DashboardRoot')}
              >
                Back to Study Sakha
              </SSDSButton>
            </View>
          </View>
        );

      case 'settings': {
        const serviceHealth = getAccessibilityServiceHealth(nativeStatus);
        const serviceLabel = {
          unknown: nativeStatusError ? 'Status unavailable' : 'Checking status',
          disabled: 'Permission not granted',
          initializing: 'Connecting',
          connected: 'Connected',
          disconnected: 'Enabled · disconnected',
          initialization_failed: 'Service initialization failed',
        }[serviceHealth];
        const serviceDescription = {
          unknown: nativeStatusError
            ? focusLockNative
              ? 'Android did not return a verifiable Focus Lock status. Retry the check; an earlier result is not treated as current.'
              : 'This build does not include the native Android Focus Lock services needed to verify device status.'
            : 'Waiting for Android to verify the Accessibility permission and service connection.',
          disabled: 'Accessibility is not enabled for Focus Lock in Android settings. Enable it there; the app cannot grant this permission itself.',
          initializing: 'Android has the permission enabled and is binding the service. Recheck shortly if it remains in this state.',
          connected: 'Android reports the permission enabled and the Focus Lock Accessibility Service connected.',
          disconnected: 'Android still lists the permission as enabled, but the service is not currently connected. Open Accessibility settings and reconnect it.',
          initialization_failed: `Android enabled the service, but its initialization failed${nativeStatus?.accessibilityServiceError ? ` (${nativeStatus.accessibilityServiceError})` : ''}. Reopen Accessibility settings to reconnect it.`,
        }[serviceHealth];
        const serviceBadgeVariant = {
          unknown: 'neutral',
          disabled: 'danger',
          initializing: 'info',
          connected: 'success',
          disconnected: 'warning',
          initialization_failed: 'danger',
        }[serviceHealth] as 'neutral' | 'danger' | 'info' | 'success' | 'warning';
        const manufacturer = nativeStatus?.deviceManufacturer?.toLowerCase() ?? '';
        const oemGuidance = manufacturer.includes('samsung')
          ? 'If blocking stops while the service still shows Connected, check whether Study Sakha is in Sleeping or Deep sleeping apps and allow background usage.'
          : ['xiaomi', 'redmi', 'poco'].some((brand) => manufacturer.includes(brand))
            ? 'If blocking stops while the service still shows Connected, check Autostart and set Study Sakha battery use to No restrictions.'
            : ['oppo', 'realme', 'oneplus'].some((brand) => manufacturer.includes(brand))
              ? 'If blocking stops while the service still shows Connected, allow Study Sakha auto-launch and background activity in the device battery settings.'
              : manufacturer.includes('vivo')
                ? 'If blocking stops while the service still shows Connected, allow Study Sakha background power use and auto-start in device settings.'
                : null;
        const deviceControls = [
          { key: 'dndIntegration', label: 'Do Not Disturb Integration', desc: nativeStatus?.dndAccessEnabled ? 'Auto-enable DND during sessions & restore on end' : 'Grant Do Not Disturb Access below to enable' },
          { key: 'allowSelectedCalls', label: 'Allow Selected Calls (OS DND Policy)', desc: 'Configured in Android System Do Not Disturb settings' },
          { key: 'allowEmergencyContacts', label: 'Allow Emergency Contacts (OS DND Policy)', desc: 'Configured in Android System Do Not Disturb settings' },
          { key: 'suppressNotifications', label: 'Suppress Distracting Banners (OS DND)', desc: 'Applied by Android DND interruption filter while active' },
          { key: 'sessionStartNotif', label: 'Session Start & End Alerts', desc: 'Local notification when Focus Lock starts or completes' },
          { key: 'sessionCompleteNotif', label: 'Completion Summary Alert', desc: 'Notify when Focus Lock finishes' },
          { key: 'breakReminders', label: 'Break Reminders (In-App)', desc: 'In-app toast when Smart Break ends' },
          { key: 'restartRecovery', label: 'Device Restart Recovery', desc: 'Restore active Focus Lock after Android reboot' },
        ] as const;
        const permissionReadyCount = permissionItems.filter((item) => item.status === 'Granted').length;
        const permissionReadyPercent = permissionItems.length
          ? Math.round((permissionReadyCount / permissionItems.length) * 100)
          : 0;
        return (
          <View style={styles.flex1}>
            {renderSubHeader('Settings & Service Health', 'Android DND, notifications & permissions')}
            <ScrollView contentContainerStyle={styles.scrollBody}>
              <SSDSCard variant="outlined" style={{ gap: 10 }}>
                <View style={styles.rowBetween}>
                  <View style={styles.flex1}>
                    <SSDSText variant="CardTitle">Android Readiness {permissionReadyCount}/{permissionItems.length} ({permissionReadyPercent}%)</SSDSText>
                    <SSDSText variant="Caption" color="textTertiary">
                      {nativeStatusVerifiedAt
                        ? `Last checked ${new Date(nativeStatusVerifiedAt).toLocaleTimeString()} · ${serviceLabel}`
                        : `Not checked yet · ${serviceLabel}`}
                    </SSDSText>
                  </View>
                  <SSDSBadge variant={serviceBadgeVariant} size="sm">{serviceHealth === 'connected' ? 'Ready' : 'Check'}</SSDSBadge>
                </View>
                <View style={[styles.progressTrack, { backgroundColor: theme.surfaceElevated }]}>
                  <View style={[styles.progressFill, { width: `${permissionReadyPercent}%`, backgroundColor: theme.teal }]} />
                </View>
                <View style={styles.rowBetween}>
                  <Text numberOfLines={1} style={[styles.text10Muted, styles.flex1, { color: theme.textMuted }]}>{serviceDescription}</Text>
                  <SSDSButton
                    variant="outline"
                    size="small"
                    leadingIcon={RefreshCw}
                    loading={refreshingNativeStatus}
                    disabled={refreshingNativeStatus}
                    onPress={() => void refreshNativeState()}
                  >
                    Recheck
                  </SSDSButton>
                </View>
              </SSDSCard>

              <SSDSSegmentedControl
                options={[
                  { value: 'permissions', label: `Permissions (${permissionReadyCount}/${permissionItems.length})` },
                  { value: 'alerts', label: 'DND & Alerts' },
                ]}
                value={settingsTab}
                onChange={(value) => setSettingsTab(value as 'permissions' | 'alerts')}
              />

              {settingsTab === 'alerts' ? (
              <SSDSCard variant="outlined" style={[styles.cardRounded2xl, { backgroundColor: theme.cardBg, borderColor: theme.border, padding: 16, gap: 12 }]}>
                <Text style={[styles.textXsExtraBold, { color: theme.textPrimary }]}>Android Notification & Device Controls</Text>
                {deviceControls.map((s, index) => (
                  <React.Fragment key={s.key}>
                  {index === 0 || index === 4 ? (
                    <SSDSText variant="Overline" style={{ color: theme.textMuted }}>
                      {index === 0 ? 'DND & CALL POLICY' : 'ALERTS & DEVICE RECOVERY'}
                    </SSDSText>
                  ) : null}
                  <View style={styles.rowBetween}>
                    <View style={[styles.flex1, { paddingRight: 10 }]}>
                      <Text style={[styles.textXsSemi, { color: theme.textPrimary }]}>{s.label}</Text>
                      <Text style={[styles.text10Muted, { color: theme.textMuted }]}>{s.desc}</Text>
                    </View>
                    <PillToggle
                      value={s.key === 'dndIntegration' ? notifSettings.dndIntegration && Boolean(nativeStatus?.dndAccessEnabled) : notifSettings[s.key]}
                      onToggle={() => {
                        if (s.key === 'dndIntegration') {
                          if (Platform.OS === 'android' && !nativeStatus?.dndAccessEnabled) {
                            const openSettings = focusLockNative?.openDndSettings?.();
                            if (openSettings) {
                              void openSettings.catch((error) => {
                                console.error('[FocusLock] Do Not Disturb settings could not be opened.', error);
                                showToast('Do Not Disturb settings could not be opened.');
                              });
                            }
                            showToast('Grant Do Not Disturb Access first');
                            return;
                          }
                          setNotifSettings((prev) => ({ ...prev, dndIntegration: !prev.dndIntegration }));
                          return;
                        }
                        if (s.key === 'sessionStartNotif') {
                          setNotifSettings((prev) => ({ ...prev, sessionStartNotif: !prev.sessionStartNotif, sessionCompleteNotif: !prev.sessionStartNotif }));
                          return;
                        }
                        if (s.key === 'restartRecovery') {
                          const next = !notifSettings.restartRecovery;
                          setNotifSettings((prev) => ({ ...prev, restartRecovery: next }));
                          if (Platform.OS === 'android') {
                            const updateNativeSetting = focusLockNative?.setRestartRecoveryEnabled?.(next);
                            if (updateNativeSetting) {
                              void updateNativeSetting.catch((error) => {
                                console.error('[FocusLock] Restart recovery setting could not be saved.', error);
                                setNotifSettings((previous) => ({ ...previous, restartRecovery: !next }));
                                showToast('Restart recovery setting could not be saved.');
                              });
                            }
                          }
                          return;
                        }
                        setNotifSettings((prev) => ({ ...prev, [s.key]: !prev[s.key] }));
                      }}
                      isDark={theme.isDark}
                    />
                  </View>
                  </React.Fragment>
                ))}
              </SSDSCard>
              ) : null}

              {settingsTab === 'permissions' && Platform.OS === 'android' ? (
              <View style={{ gap: 10 }}>
                <SSDSText variant="Overline" style={{ color: theme.textMuted, paddingHorizontal: 4 }}>
                  ANDROID PERMISSIONS & SERVICE HEALTH
                </SSDSText>
                {nativeStatus?.androidApiLevel !== undefined && nativeStatus.androidApiLevel >= 33 ? (
                  <SSDSCard variant="filled" style={{ gap: 8 }}>
                    <SSDSText variant="CardTitle">Android restricted settings</SSDSText>
                    <SSDSText variant="BodySecondary">
                      If Android blocks enabling Accessibility for an app installed outside a trusted store, open App Info → ⋮ → Allow restricted settings. Android requires you to approve this; Study Sakha cannot bypass it.
                    </SSDSText>
                    <SSDSButton
                      variant="secondary"
                      size="small"
                      leadingIcon={Smartphone}
                      onPress={() => {
                        void focusLockNative?.openAppInfoSettings?.().catch((error) => {
                          console.error('[FocusLock] App Info settings could not be opened.', error);
                          showToast('App Info settings could not be opened.');
                        });
                      }}
                    >
                      Open App Info
                    </SSDSButton>
                  </SSDSCard>
                ) : null}
                {oemGuidance ? (
                  <SSDSCard variant="outlined" style={{ padding: 0, overflow: 'hidden' }}>
                    <Pressable onPress={() => setOemGuidanceExpanded((expanded) => !expanded)} style={[styles.rowBetween, { padding: 14 }]}>
                      <SSDSText variant="CardTitle">Background activity guidance · {nativeStatus?.deviceManufacturer}</SSDSText>
                      <ChevronDown size={16} color={theme.textMuted} />
                    </Pressable>
                    {oemGuidanceExpanded ? (
                      <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 8 }}>
                        <SSDSText variant="BodySecondary">{oemGuidance}</SSDSText>
                        <SSDSText variant="Caption" color="textTertiary">
                          This is device-specific guidance, not a detected restriction. Android does not expose a universal API for these OEM controls.
                        </SSDSText>
                      </View>
                    ) : null}
                  </SSDSCard>
                ) : null}
                <SSDSText variant="Overline" style={{ color: theme.textMuted, paddingHorizontal: 4 }}>
                  ACTION NEEDED · {permissionItems.filter((perm) => perm.status !== 'Granted' && perm.status !== 'Unavailable').length}
                </SSDSText>
                {permissionItems.filter((perm) => perm.status !== 'Granted' && perm.status !== 'Unavailable').map((perm) => (
                  <PermissionStatusCard
                    key={perm.id}
                    perm={perm}
                    onGrant={handleGrantPermission}
                    theme={theme}
                    expanded={expandedPermissionId === perm.id}
                    onToggleExpand={() => setExpandedPermissionId((current) => current === perm.id ? null : perm.id)}
                  />
                ))}
                <SSDSText variant="Overline" style={{ color: theme.textMuted, paddingHorizontal: 4 }}>
                  READY · {permissionReadyCount}
                </SSDSText>
                {permissionItems.filter((perm) => perm.status === 'Granted').map((perm) => (
                  <PermissionStatusCard
                    key={perm.id}
                    perm={perm}
                    onGrant={handleGrantPermission}
                    theme={theme}
                    expanded={expandedPermissionId === perm.id}
                    onToggleExpand={() => setExpandedPermissionId((current) => current === perm.id ? null : perm.id)}
                  />
                ))}
              </View>
              ) : settingsTab === 'permissions' ? (
                <SSDSCard variant="outlined" style={[styles.cardRounded2xl, { backgroundColor: theme.surfaceElevated, borderColor: theme.border, gap: 8 }]}>
                  <SSDSText variant="Overline" style={{ color: theme.textMuted }}>ANDROID APP BLOCKING UNAVAILABLE</SSDSText>
                  <Text style={[styles.text10Muted, { color: theme.textSecondary }]}>
                    Web Preview can run a focus timer, but it cannot discover apps, monitor Android permissions, or block apps.
                  </Text>
                </SSDSCard>
              ) : null}
            </ScrollView>
          </View>
        );
      }

      default:
        return null;
    }
  };

  return (
    <Shell
      active="Dashboard"
      title=""
      scroll={false}
      onAndroidBack={handleAndroidBack}
      preferCollapsedSidebar={isExpandedOrLarger}
    >
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.screenBg} />

      <SafeAreaView
        edges={isTabletOrLarger ? ['bottom', 'right'] : ['bottom']}
        style={[styles.flex1, { backgroundColor: theme.screenBg }]}
      >
        <SSDSSurface variant="flat" style={styles.flex1}>
          {saveError ? (
            <View
              style={[styles.safetyBanner, { backgroundColor: theme.roseSoft, borderColor: theme.rose }]}
            >
              <AlertTriangle size={16} color={theme.rose} />
              <Text style={[styles.text10Muted, { color: theme.rose, flex: 1 }]}>{saveError}</Text>
            </View>
          ) : null}
          {renderScreenContent()}
        </SSDSSurface>
      </SafeAreaView>

      <DailyLimitBottomSheet
        key={limitTargetApp ? `daily:${limitTargetApp.pkg}:${appLimits[limitTargetApp.pkg] ?? 'none'}` : 'daily:closed'}
        visible={limitTargetApp !== null}
        appName={limitTargetApp?.name ?? ''}
        currentLimitMinutes={limitTargetApp ? appLimits[limitTargetApp.pkg] ?? null : null}
        onClose={() => setLimitTargetApp(null)}
        onSave={(minutes) => { if (limitTargetApp) handleSetAppLimit(limitTargetApp, minutes); }}
      />
      <NormalSchedulesBottomSheet
        key={showNormalSchedules ? 'schedules:open' : 'schedules:closed'}
        visible={showNormalSchedules}
        schedules={normalSchedules}
        onClose={() => setShowNormalSchedules(false)}
        onToggleSchedule={(id, enabled) => setNormalSchedules((current) => current.map((item) => item.id === id ? { ...item, enabled } : item))}
        onSaveSchedule={handleSaveNormalSchedule}
        onDeleteSchedule={(id) => setNormalSchedules((current) => current.filter((item) => item.id !== id))}
      />
      <VpnRecoveryModal
        visible={showVpnRecovery}
        onClose={() => setShowVpnRecovery(false)}
        onRunRecovery={recoverVpn}
      />

      {/* Extreme Mode Confirmation Modal */}
      <Modal visible={pendingExtremeConfirm} transparent animationType="fade" onRequestClose={() => setPendingExtremeConfirm(false)}>
        <View style={styles.modalBackdropCenter}>
          <View
            style={[
              styles.centerModalCard,
              {
                backgroundColor: theme.isDark ? '#141824' : '#FFFFFF',
                borderColor: 'rgba(244,63,94,0.32)',
                maxHeight: Math.round(height * (isShortViewport ? 0.92 : 0.85)),
                ...(isTabletOrLarger
                  ? { maxWidth: 460, width: '100%', alignSelf: 'center', borderRadius: 24 }
                  : {}),
              },
            ]}
          >
            <View style={[styles.iconBox44, { backgroundColor: theme.roseSoft }]}>
              <AlertTriangle size={24} color="#F43F5E" />
            </View>
            <View style={{ alignItems: 'center' }}>
              <Text style={[styles.textBaseExtraBold, { color: theme.textPrimary }]}>Activate Extreme Mode?</Text>
              <Text style={[styles.textXsMutedCenter, { color: theme.textMuted, marginTop: 6 }]}>
                While active, ordinary voluntary unlock is disabled and rules cannot be weakened. Emergency calling remains available at all times.
              </Text>
            </View>
            <View style={[styles.grid2, { width: '100%' }]}>
              <SSDSButton
                variant="outline"
                onPress={() => setPendingExtremeConfirm(false)}
              >
                Cancel
              </SSDSButton>
              <SSDSButton
                variant="destructive"
                onPress={() => {
                  setStrictLevel(3);
                  setSelectedModeId('deep');
                  setPendingExtremeConfirm(false);
                  showToast('Extreme Mode Armed');
                }}
              >
                I Commit
              </SSDSButton>
            </View>
          </View>
        </View>
      </Modal>

      {/* Exit PIN Setup Modal */}
      <Modal
        visible={showPinSetupModal}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {
          setShowPinSetupModal(false);
          setPinDraft('');
          setPinConfirmDraft('');
          setPinSetupError('');
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdropCenter}
        >
          <View
            style={[
              styles.centerModalCard,
              {
                backgroundColor: theme.isDark ? '#141824' : '#FFFFFF',
                borderColor: theme.border,
                maxHeight: Math.round(height * (isShortViewport ? 0.92 : 0.85)),
                ...(isTabletOrLarger
                  ? { maxWidth: 540, width: '100%', alignSelf: 'center', borderRadius: 24 }
                  : {}),
              },
            ]}
          >
            <ScrollView style={{ width: '100%' }} contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={[styles.textBaseExtraBold, { color: theme.textPrimary }]}>Set 4-Digit Exit PIN</Text>
            <Text style={[styles.textXsMutedCenter, { color: theme.textMuted }]}>
              Required to authorize Emergency Access in Strict Mode. Stored securely on this device.
            </Text>
            <View style={{ width: '100%', gap: 10 }}>
              <SSDSTextInput
                type="password"
                keyboardType="number-pad"
                maxLength={4}
                value={pinDraft}
                onChangeText={setPinDraft}
                accessibilityLabel="Enter 4-digit PIN"
                placeholder="Enter 4-digit PIN"
                inputStyle={[styles.pinInput, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}
              />
              <SSDSTextInput
                type="password"
                keyboardType="number-pad"
                maxLength={4}
                value={pinConfirmDraft}
                onChangeText={setPinConfirmDraft}
                accessibilityLabel="Confirm 4-digit PIN"
                placeholder="Confirm 4-digit PIN"
                inputStyle={[styles.pinInput, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}
              />
              {Boolean(pinSetupError) && <Text style={{ fontSize: 11, color: theme.rose }}>{pinSetupError}</Text>}
            </View>
            <View style={[styles.grid2, { width: '100%' }]}>
              <SSDSButton
                variant="outline"
                onPress={() => {
                  setShowPinSetupModal(false);
                  setPinDraft('');
                  setPinConfirmDraft('');
                  setPinSetupError('');
                }}
              >
                Cancel
              </SSDSButton>
              <SSDSButton
                variant="primary"
                onPress={() => {
                  if (!isValidExitPin(pinDraft)) {
                    setPinSetupError('PIN must be exactly 4 digits.');
                    return;
                  }
                  if (pinDraft !== pinConfirmDraft) {
                    setPinSetupError('PIN entries do not match.');
                    return;
                  }
                  void saveExitPin(pinDraft, state.user?.id).then((saved) => {
                    if (!saved) {
                      setPinSetupError('Could not save PIN securely.');
                      return;
                    }
                    setHasConfiguredPin(true);
                    setStrictConfig((c) => ({ ...c, pinProtection: true }));
                    setShowPinSetupModal(false);
                    setPinDraft('');
                    setPinConfirmDraft('');
                    setPinSetupError('');
                    showToast('Exit PIN configured');
                  }).catch((error) => {
                    console.error('[FocusLock] Exit PIN could not be saved.', error);
                    setPinSetupError('Could not save PIN securely.');
                  });
                }}
              >
                Save PIN
              </SSDSButton>
            </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Core Modals */}
      <EmergencyAccessModal
        open={showEmergencyModal}
        strictLevel={strictLevel}
        strictConfig={strictConfig}
        hasConfiguredPin={hasConfiguredPin}
        partnerName={partnerName}
        emergencyState={emergencyState}
        onClose={() => {
          setShowEmergencyModal(false);
          setEmergencyPackageId(null);
        }}
        onVerifyPin={(pin) => verifyExitPin(pin, state.user?.id)}
        onForgotPinReset={async () => {
          await clearExitPin(state.user?.id);
          setHasConfiguredPin(false);
          setStrictConfig((c) => ({ ...c, pinProtection: false }));
        }}
        onGrantEmergency={() => {
          setShowEmergencyModal(false);
          if (Platform.OS === 'android' && focusLockNative?.requestEmergencyAccess) {
            void focusLockNative.requestEmergencyAccess(emergencyPackageId ?? '*', emergencyPackageId ? 'blocking_activity_pin' : 'session_modal').then((res) => {
              if (res.state) setEmergencyState(res.state);
              if (res.granted) {
                showToast(res.reusedExisting ? 'Emergency Pass already active (timer preserved)' : '5-min Emergency Pass granted — blocking will auto-resume');
              } else {
                showToast('Daily emergency access limit reached');
              }
            }).catch(() => showToast('Emergency Access could not be granted'));
          } else {
            showToast('Emergency Access requires native Android Focus Lock.');
          }
          setEmergencyPackageId(null);
        }}
        theme={theme}
      />

      {/* Trusted Control Locked Setting Explanation Dialog */}
      <LockedSettingDialog
        visible={Boolean(lockedSettingName)}
        theme={tcTheme}
        settingName={lockedSettingName || ''}
        controllerName={controllerProfile?.name}
        onViewDetails={() => {
          setLockedSettingName(null);
          navigation.navigate('TrustedControlHub', { initialTab: 'my_controller' });
        }}
        onClose={() => setLockedSettingName(null)}
      />

      {/* Floating Toast */}
      {Boolean(toastMsg) && (
        <View
          pointerEvents="none"
          style={[
            styles.toastPill,
            { backgroundColor: isDark ? '#FFFFFF' : '#0F172A' },
          ]}
        >
          <Text style={{ fontSize: 11, fontWeight: '700', color: isDark ? '#020617' : '#FFFFFF' }}>{toastMsg}</Text>
        </View>
      )}
    </Shell>
  );
}

/* ============================================================================
 * MODULE 8: REACT NATIVE STYLESHEET (EXACT VISUAL FIDELITY)
 * ========================================================================== */

const styles = StyleSheet.create({
  rootSafeArea: {
    flex: 1,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0,
  },
  flex1: { flex: 1 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowGap4: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rowGap6: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowGap8: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowGap10: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowGap12: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  grid2: { flexDirection: 'row', gap: 10 },
  grid3: { flexDirection: 'row', gap: 8 },

  // Typography
  textSmBold: { fontSize: 14, fontWeight: '700' },
  textSmExtraBold: { fontSize: 14, fontWeight: '800' },
  textBaseExtraBold: { fontSize: 16, fontWeight: '800' },
  textXsBold: { fontSize: 12, fontWeight: '700' },
  textXsExtraBold: { fontSize: 12, fontWeight: '800' },
  textXsSemi: { fontSize: 12, fontWeight: '600' },
  textXsRelaxed: { fontSize: 12, lineHeight: 18 },
  textXsMutedCenter: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
  text11Bold: { fontSize: 11, fontWeight: '700' },
  text11Muted: { fontSize: 11, fontWeight: '500' },
  text11Relaxed: { fontSize: 11, lineHeight: 16 },
  text10Semi: { fontSize: 10, fontWeight: '600' },
  text10Bold: { fontSize: 10, fontWeight: '700' },
  text10Muted: { fontSize: 10, fontWeight: '500' },
  sectionHeading: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },

  // Header
  headerBar: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSmallBtn: {
    width: 32,
    height: 32,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sakhaBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  notifDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#F59E0B',
  },

  // Scroll Body
  scrollBody: { padding: 16, gap: 14, paddingBottom: 24 },

  // Cards
  cardRounded3xl: { borderRadius: 24, borderWidth: 1, padding: 16 },
  cardRounded2xl: { borderRadius: 18, borderWidth: 1, padding: 14 },
  owlCard: { borderRadius: 18, borderWidth: 1, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14 },
  smallPillBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1 },

  // Status Card
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  dotContainer: { width: 8, height: 8, alignItems: 'center', justifyContent: 'center' },
  pingRing: { position: 'absolute', width: 8, height: 8, borderRadius: 4 },
  dotCore: { width: 8, height: 8, borderRadius: 4 },
  openTimerBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: '#4F46E5' },
  metricBox: { flex: 1, borderRadius: 16, borderWidth: 1, padding: 10 },
  metricBoxCenter: { flex: 1, borderRadius: 12, padding: 10, alignItems: 'center' },
  metricValue: { fontSize: 18, fontWeight: '800', marginTop: 2, fontVariant: ['tabular-nums'] },

  // Quick Lock
  tagPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: {
    width: '31%',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlinePanel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  stepperBtn: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  stepperSmall: { width: 24, height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  timeInput: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, fontSize: 12, fontWeight: '700', minWidth: 74, textAlign: 'center' },
  startFocusCta: {
    paddingVertical: 16,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  startFocusCtaText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13, letterSpacing: 0.6 },

  // Profiles & Discipline Grid
  profileCard: { width: 160, padding: 12, borderRadius: 16, borderWidth: 1 },
  controlsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  disciplineControlsGrid: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  disciplineControlSlot: { minWidth: 120 },
  disciplineControlText: { minWidth: 0 },
  controlCard: { width: '100%', minHeight: 112, padding: 12, borderRadius: 16, borderWidth: 1, gap: 10 },
  metaTile: { width: '48.2%', padding: 12, borderRadius: 16, borderWidth: 1 },
  analyticsKpiCard: { width: '48.2%', padding: 12, borderRadius: 16, borderWidth: 1 },
  iconBox36: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  iconBox40: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  iconBox44: { width: 44, height: 44, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  suiteBanner: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },

  // Circular Timer
  timerContainer: { width: 224, height: 224, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  timerCenterOverlay: { position: 'absolute', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  timerLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 1.6, color: '#94A3B8', marginBottom: 4 },
  timerDigits: { fontSize: 36, fontWeight: '800', fontVariant: ['tabular-nums'] },
  redirectNotice: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderWidth: 1, borderRadius: 12 },
  emptyAllowedCard: { alignItems: 'center', gap: 10, padding: 18, borderWidth: 1, borderStyle: 'dashed', borderRadius: 16 },
  allowedAppsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  allowedAppItem: { width: '22%', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 4, borderRadius: 12, borderWidth: 1 },
  allowedAppIcon: { width: 42, height: 42, borderRadius: 11 },
  appFallbackIcon: { alignItems: 'center', justifyContent: 'center' },
  restrictionDock: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, borderTopWidth: StyleSheet.hairlineWidth },

  // Modes & Apps
  modeCard: { borderRadius: 16, borderWidth: 1, padding: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  segmentTrack: { flexDirection: 'row', padding: 4, borderRadius: 16, gap: 4 },
  segmentTrackInline: { flexDirection: 'row', padding: 4, borderRadius: 12, gap: 4 },
  segmentTab: { flex: 1, paddingVertical: 8, borderRadius: 12, alignItems: 'center' },
  rangeTab: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, height: 42 },
  searchInput: { flex: 1, fontSize: 12 },
  quickFilterChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  categoryChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  appRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1 },
  appBadge: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  appBadgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  highRiskTag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  statusTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  checkbox: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  emptyBox: { paddingVertical: 40, alignItems: 'center', borderRadius: 16, borderWidth: 1, borderStyle: 'dashed' },

  // Toggle
  toggleTrack: { width: 40, height: 22, borderRadius: 999, padding: 3, justifyContent: 'center' },
  toggleThumb: { width: 16, height: 16, borderRadius: 8, backgroundColor: '#FFFFFF' },

  // Strict & Rules
  radioCircle: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  bulletDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#94A3B8' },
  progressTrack: { width: '100%', height: 6, borderRadius: 999, overflow: 'hidden' },
  progressTrackLg: { width: '100%', height: 8, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  selectBtn: { flex: 1, paddingHorizontal: 8, paddingVertical: 9, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  cooldownChip: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8 },

  // Breaks & Schedules
  tealCta: { paddingVertical: 11, borderRadius: 12, backgroundColor: '#0D9488', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  presetOptionRow: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dayBadge: { width: 20, height: 20, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  plannerStrip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 8, borderRadius: 12, borderWidth: 1, gap: 8 },
  triggerChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },

  // Analytics & Heatmap
  separationBanner: { flexDirection: 'row', padding: 12, borderRadius: 16, borderWidth: 1 },
  separationCol: { flex: 1, alignItems: 'center' },
  separationLabel: { fontSize: 9, fontWeight: '700' },
  heatmapRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heatmapSlotText: { flex: 1, fontSize: 9, fontWeight: '700', color: '#94A3B8', textAlign: 'center' },
  heatmapCell: { flex: 1, height: 20, borderRadius: 6 },
  emptyAnalyticsBox: { paddingVertical: 48, paddingHorizontal: 24, borderRadius: 24, borderWidth: 1, borderStyle: 'dashed', alignItems: 'center', gap: 10 },

  // Sakha Suite & Content
  badgeTile: { flex: 1, paddingVertical: 8, paddingHorizontal: 4, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
  claimRewardBtn: { paddingVertical: 10, borderRadius: 12, alignItems: 'center' },
  aiActionBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 10, borderRadius: 12, gap: 8 },
  groupJoinBtn: { paddingVertical: 10, borderRadius: 12, alignItems: 'center' },
  ratioBox: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 10, borderRadius: 12 },
  removableChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  whyBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, padding: 8, borderRadius: 12 },
  readinessDigits: { fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },

  // Buttons & Inputs
  indigoFullBtn: { paddingVertical: 14, borderRadius: 16, backgroundColor: '#4F46E5', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  indigoSmallBtn: { paddingVertical: 10, borderRadius: 12, backgroundColor: '#4F46E5', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  simulateBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, backgroundColor: '#4F46E5' },
  addInlineBtn: { paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#4F46E5', alignItems: 'center', justifyContent: 'center' },
  cancelSmallBtn: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12 },
  outlineActionBtn: { flex: 1, paddingVertical: 12, borderRadius: 16, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  roseFullBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: '#E11D48', alignItems: 'center', justifyContent: 'center' },
  amberFullBtn: { paddingVertical: 12, borderRadius: 12, backgroundColor: '#F59E0B', alignItems: 'center', justifyContent: 'center' },
  textInputField: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderWidth: 1, fontSize: 12 },
  pinInput: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, borderWidth: 1, fontSize: 16, fontWeight: '700', letterSpacing: 6 },

  // Bottom Navigation
  bottomNav: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    gap: 4,
  },
  navTab: { flex: 1, paddingVertical: 6, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 2 },

  // Modals
  modalBackdropBottom: { flex: 1, backgroundColor: 'rgba(2,6,23,0.75)', justifyContent: 'flex-end', padding: 12 },
  modalBackdropCenter: { flex: 1, backgroundColor: 'rgba(2,6,23,0.78)', justifyContent: 'center', padding: 20 },
  bottomSheetCard: { borderRadius: 24, borderWidth: 1, padding: 20, gap: 14 },
  centerModalCard: { borderRadius: 24, borderWidth: 1, padding: 22, alignItems: 'center', gap: 16 },
  closeCircle: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  safetyBanner: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: 16, borderWidth: 1 },
  completionTitle: { fontSize: 20, fontWeight: '800', marginTop: 8 },
  rewardStatBox: { flex: 1, padding: 12, borderRadius: 16, borderWidth: 1, alignItems: 'center' },
  stateChip: { width: '48.2%', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, borderWidth: 1 },

  // Intervention Full-Screen Modal
  interventionOverlay: { flex: 1, backgroundColor: 'rgba(9,11,17,0.97)' },
  interventionScroll: { padding: 20, flexGrow: 1, justifyContent: 'space-between' },
  attemptBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(244,63,94,0.2)', borderWidth: 1, borderColor: 'rgba(244,63,94,0.3)' },
  styleSwitchBox: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.06)', padding: 2, borderRadius: 8, gap: 2 },
  styleSwitchTab: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  breathWrapper: { width: 112, height: 112, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  breathHalo: { position: 'absolute', width: 112, height: 112, borderRadius: 56, backgroundColor: 'rgba(99,102,241,0.25)', borderWidth: 1, borderColor: 'rgba(129,140,248,0.4)' },
  breathCore: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center' },
  breathDigits: { fontSize: 24, fontWeight: '800', color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  breathSub: { fontSize: 9, fontWeight: '700', letterSpacing: 1, color: '#E0E7FF' },
  interventionTitle: { fontSize: 20, fontWeight: '800', color: '#FFFFFF', textAlign: 'center' },
  interventionSubtitle: { fontSize: 12, color: '#94A3B8', marginTop: 4 },
  intentionBox: { marginTop: 12, padding: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', width: '100%' },
  reasonHeader: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8, color: '#94A3B8', marginBottom: 2 },
  reasonBtn: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1 },
  returnStudyBtn: { paddingVertical: 14, borderRadius: 16, alignItems: 'center' },
  continueFocusBtn: { flex: 1, paddingVertical: 11, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center' },
  emergencyReqBtn: { flex: 1, paddingVertical: 11, borderRadius: 12, backgroundColor: 'rgba(244,63,94,0.15)', borderWidth: 1, borderColor: 'rgba(244,63,94,0.3)', alignItems: 'center' },

  // Profile Selector (App Management)
  profileModeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  profileModeBtn: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileModeBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },

  // Toast
  toastPill: {
    position: 'absolute',
    top: Platform.OS === 'android' ? (StatusBar.currentHeight || 20) + 56 : 70,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
});
