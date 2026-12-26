/* The supplied module intentionally keeps its animated/ref and hydration patterns. */
/* eslint-disable react-hooks/refs, react-hooks/set-state-in-effect, react-hooks/purity */
import React, {
createContext,
useCallback,
useContext,
useEffect,
useMemo,
useRef,
useState,
} from 'react';
import {
Animated,
AppState,
BackHandler,
Easing,
Image,
KeyboardAvoidingView,
Modal,
PanResponder,
Platform,
Pressable,
ScrollView,
StatusBar,
StyleSheet,
TextInput,
TouchableOpacity,
Vibration,
View,
type LayoutChangeEvent,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Shell } from '../../../components/Shell';
import { ResponsiveContainer } from '../../../components/layout';
import { useResponsiveLayout } from '../../../study-sakha-design-system-native/src/theme/tokens/dimensions';
import type { LucideIcon } from 'lucide-react-native';
import {
SSDSBaseCard,
SSDSButton,
SSDSBottomSheet,
SSDSDialog,
SSDSIcon,
SSDSTextInput,
SSDSText as Text,
type SSDSIconProps,
useSSDSTheme,
} from '../../../lib/ssds';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ALARM_STORAGE_KEY,
  formatAlarmOccurrenceLabel,
  formatLocalDateLabel,
  getSecondsUntilAlarm as getStoredSecondsUntilAlarm,
  normalizePersistedAlarms,
} from './alarmStorage';
import { NativeDatePicker, WebDatePicker } from '../../../components/NativeSchedulePickers';
import {
  captureNativeBarcode,
  captureNativeReferencePhoto,
  clearPendingNativeAlarm,
  consumePendingNativeAction,
  deleteNativeReferencePhoto,
  getAlarmPermissionStatus,
  getNativeSystemRingtones,
  openExactAlarmSettings,
  openFullScreenIntentSettings,
  openNativeSystemRingtonePicker,
  openNotificationSettings,
  peekPendingNativeAlarm,
  previewNativeRingtone,
  scheduleNativeSnooze,
  stopNativeAlarm,
  stopNativeRingtonePreview,
  subscribeToNativeAlarm,
  subscribeToNativeAlarmAction,
  syncNativeAlarms,
  type AlarmPermissionStatus,
  type SystemRingtoneEntry,
} from './alarmNative';
import {
  type ActiveMissionSession,
  clampMissionCount,
  clampPhotoThreshold,
  clampShakeTarget,
  clampStepsTarget,
  DEFAULT_PHOTO_SIMILARITY_THRESHOLD,
  defaultShakeTargetForDifficulty,
  defaultStepsTargetForDifficulty,
  formatMissionFailure,
  loadActiveMissionSession,
  type MissionDifficulty,
  type MissionId,
  type PerMissionSettings,
  saveActiveMissionSession,
} from './alarmMissions';
import { HeavySleeperMissionView } from './HeavySleeperMissionView';
import {
  type AlarmFriendsDashboard,
  type AlarmUserSearchResult,
  createAlarmWakeSquad,
  fetchAlarmFriendsDashboard,
  markAlarmNotificationsRead,
  removeAlarmFriend,
  respondAlarmFriendRequest,
  respondAlarmSquadInvite,
  searchAlarmUsers,
  sendAlarmFriendNudge,
  sendAlarmFriendRequest,
  saveMyAlarmWakeTarget,
  updateMyAlarmWakeStatus,
} from './alarmFriendsApi';
import { supabase, supabaseConfigured } from '../../../lib/supabase';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, {
Circle,
Defs,
Line,
LinearGradient as SvgLinearGradient,
Polyline,
Polygon,
Rect,
Stop,
Text as SvgText,
} from 'react-native-svg';
import * as LucideIcons from 'lucide-react-native';

function withSSDSIcon(icon: LucideIcon) {
  return function AlarmSSDSIcon(props: Omit<SSDSIconProps, 'icon'>) {
    return <SSDSIcon icon={icon} {...props} />;
  };
}

const AlarmClock = withSSDSIcon(LucideIcons.AlarmClock);
const ArrowLeft = withSSDSIcon(LucideIcons.ArrowLeft);
const BarChart3 = withSSDSIcon(LucideIcons.BarChart3);
const BedDouble = withSSDSIcon(LucideIcons.BedDouble);
const Bell = withSSDSIcon(LucideIcons.Bell);
const BookOpen = withSSDSIcon(LucideIcons.BookOpen);
const Brain = withSSDSIcon(LucideIcons.Brain);
const Calculator = withSSDSIcon(LucideIcons.Calculator);
const Camera = withSSDSIcon(LucideIcons.Camera);
const CheckCircle2 = withSSDSIcon(LucideIcons.CheckCircle2);
const ChevronRight = withSSDSIcon(LucideIcons.ChevronRight);
const Clock = withSSDSIcon(LucideIcons.Clock);
const Eye = withSSDSIcon(LucideIcons.Eye);
const Flame = withSSDSIcon(LucideIcons.Flame);
const Footprints = withSSDSIcon(LucideIcons.Footprints);
const HistoryIcon = withSSDSIcon(LucideIcons.History);
const HomeIcon = withSSDSIcon(LucideIcons.Home);
const Keyboard = withSSDSIcon(LucideIcons.Keyboard);
const Music = withSSDSIcon(LucideIcons.Music);
const Palette = withSSDSIcon(LucideIcons.Palette);
const QrCode = withSSDSIcon(LucideIcons.QrCode);
const SettingsIcon = withSSDSIcon(LucideIcons.Settings);
const Smartphone = withSSDSIcon(LucideIcons.Smartphone);
const Sparkles = withSSDSIcon(LucideIcons.Sparkles);
const Sun = withSSDSIcon(LucideIcons.Sun);
const Users = withSSDSIcon(LucideIcons.Users);
const Vibrate = withSSDSIcon(LucideIcons.Vibrate);
const Volume2 = withSSDSIcon(LucideIcons.Volume2);
const Zap = withSSDSIcon(LucideIcons.Zap);
// ============================================================================
// 1. TYPES & DATA MODELS
// ============================================================================
export type AlarmCategoryId =
| 'wakeup'
| 'study'
| 'revision'
| 'mocktest'
| 'focus'
| 'personal'
| 'bedtime';
export type AlarmScreenId =
| 'dashboard'
| 'editor'
| 'editor-mission'
| 'editor-sound'
| 'ringing'
| 'morning'
| 'sleep'
| 'stats'
| 'history'
| 'themes'
| 'settings'
| 'friends';
export type CoreAlarmCategoryId = 'wakeup' | 'study' | 'bedtime';
export interface AlarmItem {
id: string;
hour: number;
minute: number;
title: string;
description: string;
category: AlarmCategoryId;
days: string[];
enabled: boolean;
skippedOnce: boolean;
soundId: string;
soundTitle?: string;
soundUri?: string;
ringtoneTitle?: string;
ringtoneUri?: string;
volume: number;
gradualVolume: boolean;
vibration: boolean;
vibrationPattern: 'Pulse' | 'Escalating' | 'Strong';
snoozeEnabled: boolean;
snoozeDuration: number;
maxSnooze: number;
snoozeCount?: number;
antiSnooze: boolean;
smartWakeup: boolean;
smartWindow: number;
heavySleeper: boolean;
missions: MissionId[];
missionDifficulty: MissionDifficulty;
missionCount: number;
randomMission: boolean;
allowDuplicateMissions?: boolean;
missionBeforeSnooze: boolean;
missionRetryLimit?: number;
missionTimeoutSeconds?: number;
perMission?: Partial<PerMissionSettings>;
motivationalMsg: string;
spokenMessage: boolean;
flashAlert: boolean;
preventAccidental: boolean;
holidayExclusion: boolean;
linkedModule: 'planner' | 'revision' | 'pyq' | 'mocktest' | 'current_affairs' | 'sleep';
specificDate: string;
sharedWithFriends?: boolean;
}
export interface PlannerTaskItem {
id: string;
time: string;
title: string;
subject: string;
completed: boolean;
alarmId: string | null;
missed: boolean;
}
export interface AlarmHistoryItem {
id: string;
date: string;
time: string;
timestamp?: string;
label: string;
category: AlarmCategoryId;
status: 'Successful' | 'Missed' | 'Snoozed' | 'Skipped';
mission: string;
snoozes: number;
linkedTask: string | null;
}
export interface SleepRecordItem {
day: string;
hours: number;
bedtime: string;
wakeup: string;
quality: number;
}
export interface FriendBuddyItem {
id: string;
name: string;
handle: string;
exam: string;
avatarType: 'circle' | 'square' | 'clover' | 'cloud';
status: string;
statusType: 'awake' | 'snoozing' | 'studying' | 'sleeping' | 'unknown';
streak: number;
targetTime: string;
timeZone: string | null;
nudged: boolean;
}
export interface AlarmSettingsState {
use24h: boolean;
weekStartsMonday: boolean;
defaultRingtone: string;
defaultVolume: number;
gradualVolume: boolean;
vibration: boolean;
vibrationPattern: 'Pulse' | 'Escalating' | 'Strong';
spokenMessages: boolean;
clockStyle: 'Bold' | 'Minimal' | 'Elegant' | 'Retro';
minimalDisplay: boolean;
defaultSnooze: number;
defaultMission: MissionId;
smartWindow: number;
antiSnooze: boolean;
defaultDuration: number;
notifyUpcoming: boolean;
notifyMissed: boolean;
notifyStudy: boolean;
notifyBedtime: boolean;
timezone: string;
holidayExclusion: boolean;
}
export interface BedtimeConfigState {
enabled: boolean;
bedtime: string;
wakeup: string;
targetHours: number;
windDownMins: number;
ambientSound: string;
}
export interface AlarmThemeConfig {
id: string;
name: string;
group: string;
colors: readonly [string, string, string];
accent: string;
}
export interface StudySakhaAlarmModuleProps {
/* Connects directly to your existing Study Sakha ThemeProvider dark/light flag */
isDarkMode?: boolean;
/* Optional callback to propagate appearance changes back to your host ThemeProvider */
onToggleDarkMode?: (nextDark: boolean) => void;
/* Called when pressing Back on the Alarm Dashboard (e.g. navigation.goBack()) */
onExitToHome?: () => void;
/* Called when launching Study Planner from Good Morning screen */
onOpenStudyPlanner?: () => void;
/* Initial screen inside the Alarm Module (defaults to 'dashboard') */
initialScreen?: AlarmScreenId;
/* Optional global bottom navigation rendered by the host app */
globalBottomNav?: React.ReactNode;
}
// ============================================================================
// 2. STATIC LIBRARIES: CATEGORIES, SOUNDS, FOUR THEMES, MISSIONS, DEMO DATA
// ============================================================================
const ALARM_CATEGORIES: {
id: CoreAlarmCategoryId;
label: string;
color: string;
bg: string;
icon: React.ComponentType<{ size?: number; color?: string }>;
}[] = [
{ id: 'wakeup', label: 'Wake-up', color: '#F59E0B', bg: 'rgba(245,158,11,0.14)', icon: Sun },
{ id: 'study', label: 'Study', color: '#14B8A6', bg: 'rgba(20,184,166,0.14)', icon: BookOpen },
{ id: 'bedtime', label: 'Bedtime', color: '#A855F7', bg: 'rgba(168,85,247,0.14)', icon: BedDouble },
];
const SOUND_LIBRARY = [
{ id: 'sunrise', name: 'Sunrise', category: 'Gentle Wake-up', duration: '0:32' },
{ id: 'morning_birds', name: 'Morning Birds', category: 'Nature Sounds', duration: '0:45' },
{ id: 'soft_piano', name: 'Soft Piano', category: 'Gentle Wake-up', duration: '0:40' },
{ id: 'ocean_waves', name: 'Ocean Waves', category: 'Nature Sounds', duration: '1:00' },
{ id: 'forest_morning', name: 'Forest Morning', category: 'Nature Sounds', duration: '0:52' },
{ id: 'digital_pulse', name: 'Digital Pulse', category: 'Classic Alarm', duration: '0:20' },
{ id: 'classic_bell', name: 'Classic Bell', category: 'Classic Alarm', duration: '0:18' },
{ id: 'gentle_chimes', name: 'Gentle Chimes', category: 'Gentle Wake-up', duration: '0:38' },
{ id: 'focus_motivate', name: 'Rise & Conquer', category: 'Classic Alarm', duration: '0:30' },
];
const SOUND_CATEGORIES = [
'All',
'Classic Alarm',
'Nature Sounds',
'Gentle Wake-up',
];
const FALLBACK_SYSTEM_RINGTONES: { id: string; title: string; uri: string; badge?: string }[] = [
{ id: 'sys-calm', title: 'Calm', uri: '', badge: '3D' },
{ id: 'sys-temple', title: 'Temple', uri: '', badge: '3D' },
{ id: 'sys-dreamy', title: 'Dreamy jazz', uri: '', badge: '3D' },
{ id: 'sys-house', title: 'House music', uri: '', badge: '3D' },
{ id: 'sys-electronica', title: 'Electronica', uri: '', badge: '3D' },
{ id: 'sys-funk', title: 'Funk', uri: '' },
{ id: 'sys-morning', title: 'Fresh morning', uri: '' },
{ id: 'sys-holiday', title: 'Holiday', uri: '' },
{ id: 'sys-cicada', title: 'Cicada', uri: '' },
{ id: 'sys-emerge', title: 'Emerge', uri: '' },
];
const MISSION_TYPES: {
id: MissionId;
name: string;
desc: string;
badge: string;
icon: React.ComponentType<{ size?: number; color?: string }>;
}[] = [
{ id: 'math', name: 'Math Challenge', desc: 'Solve arithmetic equations to dismiss', icon: Calculator, badge: 'Popular' },
{ id: 'memory', name: 'Memory Challenge', desc: 'Repeat the flashing color sequence', icon: Brain, badge: 'Brain Boost' },
{ id: 'shake', name: 'Shake Challenge', desc: 'Shake phone 20–100 times actively', icon: Smartphone, badge: 'Physical' },
{ id: 'typing', name: 'Typing Challenge', desc: 'Type a motivational study affirmation', icon: Keyboard, badge: 'Focus' },
{ id: 'qr', name: 'QR / Barcode Mission', desc: 'Scan a saved barcode away from bed', icon: QrCode, badge: 'Out of Bed' },
{ id: 'photo', name: 'Photo Mission', desc: 'Capture a matching photo of your desk', icon: Camera, badge: 'Visual' },
{ id: 'steps', name: 'Step Challenge', desc: 'Walk target steps to wake your body', icon: Footprints, badge: 'Active' },
];
// Keep the four supplied Study Sakha alarm themes only.
const ALARM_THEMES: AlarmThemeConfig[] = [
{ id: 'starry_sky', name: 'Starry Sky', group: 'Cosmic', colors: ['#090D1F', '#1B1E4B', '#0E132B'], accent: '#818CF8' },
{ id: 'cozy_study', name: 'Cozy Study', group: 'Study', colors: ['#78350F', '#292524', '#0A0A0A'], accent: '#FBBF24' },
{ id: 'midnight_blue', name: 'Midnight Blue', group: 'Dark', colors: ['#172554', '#1E1B4B', '#000000'], accent: '#3B82F6' },
{ id: 'obsidian', name: 'Obsidian', group: 'Dark AMOLED', colors: ['#000000', '#0A0A0A', '#000000'], accent: '#14B8A6' },
];
const DAYS_LIST = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const INITIAL_SLEEP_DATA: SleepRecordItem[] = [
{ day: 'Mon', hours: 7.4, bedtime: '10:40 PM', wakeup: '06:05 AM', quality: 88 },
{ day: 'Tue', hours: 6.8, bedtime: '11:15 PM', wakeup: '06:00 AM', quality: 80 },
{ day: 'Wed', hours: 7.6, bedtime: '10:25 PM', wakeup: '06:00 AM', quality: 92 },
{ day: 'Thu', hours: 7.1, bedtime: '10:55 PM', wakeup: '06:00 AM', quality: 85 },
{ day: 'Fri', hours: 7.5, bedtime: '10:30 PM', wakeup: '06:00 AM', quality: 90 },
{ day: 'Sat', hours: 8.1, bedtime: '10:50 PM', wakeup: '06:55 AM', quality: 94 },
{ day: 'Sun', hours: 7.8, bedtime: '10:45 PM', wakeup: '06:30 AM', quality: 91 },
];
// Demo buddy arrays removed: Friends tab uses real authenticated Supabase data only.
const DEFAULT_SETTINGS: AlarmSettingsState = {
use24h: false,
weekStartsMonday: true,
defaultRingtone: 'sunrise',
defaultVolume: 75,
gradualVolume: true,
vibration: true,
vibrationPattern: 'Escalating',
spokenMessages: true,
clockStyle: 'Bold',
minimalDisplay: false,
defaultSnooze: 5,
defaultMission: 'math',
smartWindow: 30,
antiSnooze: true,
defaultDuration: 15,
notifyUpcoming: true,
notifyMissed: true,
notifyStudy: true,
notifyBedtime: true,
timezone: 'IST (Asia/Kolkata)',
holidayExclusion: false,
};
const DEFAULT_BEDTIME: BedtimeConfigState = {
enabled: true,
bedtime: '22:30',
wakeup: '06:00',
targetHours: 7.5,
windDownMins: 30,
ambientSound: 'ocean_waves',
};
// ============================================================================
// 3. HELPER UTILITIES & COLOR PALETTE TOKENS
// ============================================================================
function formatAlarmTime(hour: number, minute: number, use24h = false) {
const mm = String(minute).padStart(2, '0');
if (use24h) {
    return { timeStr: `${String(hour).padStart(2, '0')}:${mm}`, period: '' };
}
const period = hour >= 12 ? 'PM' : 'AM';
const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return { timeStr: `${String(h12).padStart(2, '0')}:${mm}`, period };
}
function formatRepeatLabel(days: string[], specificDate?: string) {
  if (specificDate) return `Date: ${specificDate}`;
if (!days || days.length === 0) return 'Once';
if (days.length === 7) return 'Every day';
const wk = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const we = ['Sat', 'Sun'];
if (days.length === 5 && wk.every((d) => days.includes(d))) return 'Weekdays';
if (days.length === 2 && we.every((d) => days.includes(d))) return 'Weekends';
if (days.length === 6 && !days.includes('Sun')) return 'Mon to Sat';
return days.join(', ');
}
const getSecondsUntilAlarm = getStoredSecondsUntilAlarm;
function normalizeAlarmCategory(catId: string | undefined): CoreAlarmCategoryId {
if (!catId) return 'wakeup';
const normalized = catId.trim().toLowerCase();
if (normalized === 'bedtime') return 'bedtime';
if (normalized === 'study' || normalized === 'revision' || normalized === 'mocktest' || normalized === 'focus') {
  return 'study';
}
return 'wakeup';
}

function getCategoryMeta(
  catId: AlarmCategoryId | string | undefined,
  colors?: ReturnType<typeof useSSDSTheme>['tokens']['colors'],
) {
const coreId = normalizeAlarmCategory(catId);
const category = ALARM_CATEGORIES.find((c) => c.id === coreId) || ALARM_CATEGORIES[0];
if (!colors) return category;
const categoryColors: Record<CoreAlarmCategoryId, { color: string; bg: string }> = {
  wakeup: { color: colors.accent, bg: colors.warningBackground },
  study: { color: colors.secondary, bg: colors.secondaryLight },
  bedtime: { color: colors.primary, bg: colors.primaryLight },
};
return { ...category, ...categoryColors[coreId] };
}
function getPalette(colors: ReturnType<typeof useSSDSTheme>['tokens']['colors']) {
return {
primary: colors.primary,
secondary: colors.secondary,
bg: colors.background,
card: colors.surface,
cardAlt: colors.surfaceSecondary,
border: colors.border,
borderSubtle: colors.borderSubtle,
text: colors.textPrimary,
textSecondary: colors.textSecondary,
textMuted: colors.textMuted,
textInverse: colors.textInverse,
teal: colors.secondary,
tealDark: colors.secondaryDark,
tealSoft: colors.secondaryLight,
rose: colors.danger,
roseSoft: colors.dangerBackground,
amber: colors.accent,
warning: colors.warning,
success: colors.success,
info: colors.info,
indigo: colors.info,
charcoal: colors.backgroundTertiary,
};
}
// ============================================================================
// 4. REUSABLE NATIVE COMPONENTS (WHEEL PICKER, TOGGLE, AVATARS, CHARTS)
// ============================================================================
const WHEEL_ITEM_HEIGHT = 34;

function parseAlarmSpecificDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((value || '').trim());
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(0, 0, 0, 0);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? date
    : null;
}

function formatAlarmSpecificDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function WheelColumn({
  items,
  selectedIndex,
  onSelectIndex,
  textColor,
  mutedColor,
  accentColor,
  testID,
}: {
  items: readonly string[];
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
  textColor: string;
  mutedColor: string;
  accentColor: string;
  testID?: string;
}) {
  const scrollRef = useRef<ScrollView | null>(null);
  const clampedIndex = Math.max(0, Math.min(items.length - 1, selectedIndex));

  useEffect(() => {
    const timer = setTimeout(() => {
      scrollRef.current?.scrollTo({ y: clampedIndex * WHEEL_ITEM_HEIGHT, animated: false });
    }, 0);
    return () => clearTimeout(timer);
  }, [clampedIndex]);

  const handleScrollEnd = (offsetY: number) => {
    const nextIdx = Math.max(0, Math.min(items.length - 1, Math.round(offsetY / WHEEL_ITEM_HEIGHT)));
    if (nextIdx !== clampedIndex) {
      onSelectIndex(nextIdx);
    }
  };

  return (
    <ScrollView
      ref={scrollRef}
      testID={testID}
      nestedScrollEnabled
      showsVerticalScrollIndicator={false}
      snapToInterval={WHEEL_ITEM_HEIGHT}
      decelerationRate="fast"
      contentContainerStyle={{ paddingVertical: WHEEL_ITEM_HEIGHT * 2 }}
      onMomentumScrollEnd={(e) => handleScrollEnd(e.nativeEvent.contentOffset.y)}
      onScrollEndDrag={(e) => handleScrollEnd(e.nativeEvent.contentOffset.y)}
      style={styles.wheelColumnScroll}
    >
      {items.map((item, idx) => {
        const selected = idx === clampedIndex;
        return (
          <Pressable
            key={`${item}-${idx}`}
            onPress={() => {
              scrollRef.current?.scrollTo({ y: idx * WHEEL_ITEM_HEIGHT, animated: true });
              onSelectIndex(idx);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${item}${selected ? ', selected' : ''}`}
            accessibilityState={{ selected }}
            style={styles.wheelItem}
          >
            <Text
              style={{
                fontSize: selected ? 20 : Math.abs(idx - clampedIndex) === 1 ? 14 : 12,
                fontWeight: selected ? '800' : Math.abs(idx - clampedIndex) === 1 ? '600' : '500',
                color: selected ? textColor : mutedColor,
                opacity: selected ? 1 : Math.abs(idx - clampedIndex) === 1 ? 0.72 : 0.42,
                fontVariant: ['tabular-nums'],
              }}
            >
              {item}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function CustomToggle({
value,
onChange,
activeColor,
dark = false,
}: {
value: boolean;
onChange: (next: boolean) => void;
activeColor?: string;
dark?: boolean;
}) {
const anim = useRef(new Animated.Value(value ? 1 : 0)).current;
useEffect(() => {
  Animated.spring(anim, {
    toValue: value ? 1 : 0,
    useNativeDriver: true,
    speed: 22,
    bounciness: 6,
  }).start();
}, [value, anim]);
const translateX = anim.interpolate({ inputRange: [0, 1], outputRange: [0, 18] });
const trackOn = activeColor || (dark ? '#3b82f6' : '#1e242b');
const trackOff = dark ? '#334155' : '#cbd5e1';
return (
  <Pressable
    onPress={() => onChange(!value)}
    accessibilityRole="switch"
    accessibilityState={{ checked: value }}
    hitSlop={6}
    style={[styles.toggleTrack, { backgroundColor: value ? trackOn : trackOff }]}
  >
    <Animated.View style={[styles.toggleThumb, { transform: [{ translateX }] }]} />
  </Pressable>
);
}
function CompactVolumeSlider({
value,
onChange,
accentColor,
trackBg,
}: {
value: number;
onChange: (val: number) => void;
accentColor: string;
trackBg: string;
}) {
const trackWidthRef = useRef(1);
const calcValueFromX = useCallback(
  (locationX: number) => {
    const ratio = Math.max(0, Math.min(1, locationX / Math.max(1, trackWidthRef.current)));
    onChange(Math.max(10, Math.round((ratio * 100) / 5) * 5));
  },
  [onChange],
);
const panResponder = useMemo(
  () =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => calcValueFromX(evt.nativeEvent.locationX),
      onPanResponderMove: (evt) => calcValueFromX(evt.nativeEvent.locationX),
    }),
  [calcValueFromX],
);
const onLayout = (e: LayoutChangeEvent) => {
  trackWidthRef.current = e.nativeEvent.layout.width;
};
const clamped = Math.max(0, Math.min(100, value));
return (
  <View style={styles.sliderContainer} onLayout={onLayout} {...panResponder.panHandlers}>
    <View style={[styles.sliderTrackBg, { backgroundColor: trackBg }]}>
      <View style={[styles.sliderTrackFill, { width: `${clamped}%`, backgroundColor: accentColor }]} />
    </View>
    <View
      pointerEvents="none"
      style={[
        styles.sliderThumb,
        { left: `${clamped}%`, backgroundColor: accentColor },
      ]}
    />
  </View>
);
}

// Native SVG Sleep Duration Bar Chart (zero brittle chart library dependencies)
function NativeSleepBarChart({ data, dark }: { data: SleepRecordItem[]; dark: boolean }) {
const chartW = 310;
const chartH = 150;
const barSlot = chartW / data.length;
const maxVal = 10;
return (
  <Svg width="100%" height={chartH} viewBox={`0 0 ${chartW} ${chartH}`}>
{[2, 4, 6, 8].map((tick) => {
const y = chartH - 24 - (tick / maxVal) * (chartH - 36);
return (
<Line
key={tick}
x1={0}
y1={y}
x2={chartW}
y2={y}
stroke={dark ? '#1E293B' : '#E2E8F0'}
strokeDasharray="3 3"
/>
);
})}
{data.map((d, idx) => {
const h = (d.hours / maxVal) * (chartH - 36);
const x = idx * barSlot + barSlot * 0.22;
const w = barSlot * 0.56;
const y = chartH - 24 - h;
return (
<React.Fragment key={d.day}>
<Rect
x={x}
y={y}
width={w}
height={h}
rx={6}
fill={d.hours >= 7 ? '#6366F1' : '#F59E0B'}
/>
<SvgText
x={x + w / 2}
y={y - 5}
fontSize={9}
fontWeight="700"
fill={dark ? '#94A3B8' : '#64748B'}
textAnchor="middle"
>
{d.hours}h
</SvgText>
<SvgText
x={x + w / 2}
y={chartH - 7}
fontSize={10}
fontWeight="600"
fill={dark ? '#94A3B8' : '#64748B'}
textAnchor="middle"
>
{d.day}
</SvgText>
</React.Fragment>
);
})}
</Svg>
);
}
// Native SVG Grouped Bar Chart (Successful vs Missed)
function NativeSuccessMissedChart({
data,
dark,
}: {
data: { day: string; success: number; missed: number }[];
dark: boolean;
}) {
const chartW = 310;
const chartH = 150;
const slot = chartW / data.length;
const maxVal = Math.max(4, ...data.map((d) => Math.max(d.success, d.missed)));
return (
  <Svg width="100%" height={chartH} viewBox={`0 0 ${chartW} ${chartH}`}>
{[1, 2, 3].map((tick) => {
const y = chartH - 24 - (tick / maxVal) * (chartH - 36);
return (
<Line
key={tick}
x1={0}
y1={y}
x2={chartW}
y2={y}
stroke={dark ? '#1E293B' : '#E2E8F0'}
strokeDasharray="3 3"
/>
);
})}
{data.map((d, idx) => {
const sH = Math.max(2, (d.success / maxVal) * (chartH - 36));
const mH = d.missed > 0 ? Math.max(4, (d.missed / maxVal) * (chartH - 36)) : 0;
const baseX = idx * slot + slot * 0.16;
const barW = slot * 0.3;
return (
<React.Fragment key={d.day}>
<Rect
x={baseX}
y={chartH - 24 - sH}
width={barW}
height={sH}
rx={4}
fill="#14B8A6"
/>
{mH > 0 && (
<Rect
x={baseX + barW + 3}
y={chartH - 24 - mH}
width={barW}
height={mH}
rx={4}
fill="#F43F5E"
/>
)}
<SvgText
x={idx * slot + slot / 2}
y={chartH - 7}
fontSize={10}
fontWeight="600"
fill={dark ? '#94A3B8' : '#64748B'}
textAnchor="middle"
>
{d.day}
</SvgText>
</React.Fragment>
);
})}
</Svg>
);
}
// Native SVG Area Chart (Weekly Snooze Frequency)
function NativeSnoozeAreaChart({
data,
dark,
}: {
data: { day: string; snoozes: number }[];
dark: boolean;
}) {
const chartW = 310;
const chartH = 125;
const maxVal = Math.max(3, ...data.map((d) => d.snoozes));
const stepX = (chartW - 24) / Math.max(1, data.length - 1);
const points = data.map((d, idx) => {
const x = 12 + idx * stepX;
const y = chartH - 26 - (d.snoozes / maxVal) * (chartH - 42);
return { x, y, label: d.day };
});
  const polylinePts = points.map((p) => `${p.x},${p.y}`).join(' ');
  const polygonPts = `12,${chartH - 26} ${polylinePts} ${points[points.length - 1].x},${chartH - 26}`;
return (
  <Svg width="100%" height={chartH} viewBox={`0 0 ${chartW} ${chartH}`}>
<Defs>
<SvgLinearGradient id="snoozeGrad" x1="0" y1="0" x2="0" y2="1">
<Stop offset="0" stopColor="#F59E0B" stopOpacity="0.38" />
<Stop offset="1" stopColor="#F59E0B" stopOpacity="0.02" />
</SvgLinearGradient>
</Defs>
<Polygon points={polygonPts} fill="url(#snoozeGrad)" />
<Polyline points={polylinePts} fill="none" stroke="#F59E0B" strokeWidth={2.5} />
{points.map((p) => (
<React.Fragment key={p.label}>
<Circle cx={p.x} cy={p.y} r={3.5} fill="#F59E0B" />
<SvgText
x={p.x}
y={chartH - 7}
fontSize={10}
fontWeight="600"
fill={dark ? '#94A3B8' : '#64748B'}
textAnchor="middle"
>
{p.label}
</SvgText>
</React.Fragment>
))}
</Svg>
);
}
// ============================================================================
// 6. PERSISTENT ALARM STORE CONTEXT (ASYNCSTORAGE BACKED)
// ============================================================================
interface AlarmStoreValue {
alarms: AlarmItem[];
setAlarms: React.Dispatch<React.SetStateAction<AlarmItem[]>>;
plannerTasks: PlannerTaskItem[];
setPlannerTasks: React.Dispatch<React.SetStateAction<PlannerTaskItem[]>>;
history: AlarmHistoryItem[];
setHistory: React.Dispatch<React.SetStateAction<AlarmHistoryItem[]>>;
friends: FriendBuddyItem[];
setFriends: React.Dispatch<React.SetStateAction<FriendBuddyItem[]>>;
studyStreak: number;
setStudyStreak: React.Dispatch<React.SetStateAction<number>>;
activeThemeId: string;
setActiveThemeId: React.Dispatch<React.SetStateAction<string>>;
themeAnimated: boolean;
setThemeAnimated: React.Dispatch<React.SetStateAction<boolean>>;
themeIntensity: number;
setThemeIntensity: React.Dispatch<React.SetStateAction<number>>;
settings: AlarmSettingsState;
setSettings: React.Dispatch<React.SetStateAction<AlarmSettingsState>>;
bedtimeConfig: BedtimeConfigState;
setBedtimeConfig: React.Dispatch<React.SetStateAction<BedtimeConfigState>>;
hydrated: boolean;
}
const AlarmStoreContext = createContext<AlarmStoreValue | null>(null);
export function AlarmStoreProvider({ children }: { children: React.ReactNode }) {
const [alarms, setAlarms] = useState<AlarmItem[]>([]);
const [plannerTasks, setPlannerTasks] = useState<PlannerTaskItem[]>([]);
const [history, setHistory] = useState<AlarmHistoryItem[]>([]);
const [friends, setFriends] = useState<FriendBuddyItem[]>([]);
const [studyStreak, setStudyStreak] = useState<number>(0);
const [activeThemeId, setActiveThemeId] = useState<string>('starry_sky');
const [themeAnimated, setThemeAnimated] = useState<boolean>(true);
const [themeIntensity, setThemeIntensity] = useState<number>(85);
const [settings, setSettings] = useState<AlarmSettingsState>(DEFAULT_SETTINGS);
const [bedtimeConfig, setBedtimeConfig] = useState<BedtimeConfigState>(DEFAULT_BEDTIME);
const [hydrated, setHydrated] = useState<boolean>(false);
// Hydrate persisted Alarm Module state from AsyncStorage on mount
useEffect(() => {
let mounted = true;
(async () => {
try {
const raw = await AsyncStorage.getItem(ALARM_STORAGE_KEY);
if (raw && mounted) {
const parsed = JSON.parse(raw) as Record<string, unknown> | null;
if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
setAlarms(normalizePersistedAlarms<AlarmItem>(parsed.alarms));
if (Array.isArray(parsed.plannerTasks)) setPlannerTasks(parsed.plannerTasks);
if (Array.isArray(parsed.history)) setHistory(parsed.history);
// Do not hydrate legacy local/demo friend entries (fr-*); Friends are loaded from Supabase.
setFriends([]);
if (typeof parsed.studyStreak === 'number') setStudyStreak(parsed.studyStreak);
if (typeof parsed.activeThemeId === 'string' && ALARM_THEMES.some((t) => t.id === parsed.activeThemeId)) setActiveThemeId(parsed.activeThemeId);
if (typeof parsed.themeAnimated === 'boolean') setThemeAnimated(parsed.themeAnimated);
if (typeof parsed.themeIntensity === 'number') setThemeIntensity(parsed.themeIntensity);
if (parsed.settings && typeof parsed.settings === 'object') setSettings({ ...DEFAULT_SETTINGS, ...parsed.settings });
if (parsed.bedtimeConfig && typeof parsed.bedtimeConfig === 'object') setBedtimeConfig({ ...DEFAULT_BEDTIME, ...parsed.bedtimeConfig });
}
}
} catch {
// Fallback to initial demo state if storage is unavailable
} finally {
if (mounted) setHydrated(true);
}
})();
return () => {
mounted = false;
};
}, []);
// Persist changes to AsyncStorage
useEffect(() => {
if (!hydrated) return;
AsyncStorage.setItem(
ALARM_STORAGE_KEY,
JSON.stringify({
alarms,
plannerTasks,
history,
friends,
studyStreak,
activeThemeId,
themeAnimated,
themeIntensity,
settings,
bedtimeConfig,
})
).catch(() => {});
}, [
hydrated,
alarms,
plannerTasks,
history,
friends,
studyStreak,
activeThemeId,
themeAnimated,
themeIntensity,
settings,
bedtimeConfig,
]);
const value = useMemo(
() => ({
alarms,
setAlarms,
plannerTasks,
setPlannerTasks,
history,
setHistory,
friends,
setFriends,
studyStreak,
setStudyStreak,
activeThemeId,
setActiveThemeId,
themeAnimated,
setThemeAnimated,
themeIntensity,
setThemeIntensity,
settings,
setSettings,
bedtimeConfig,
setBedtimeConfig,
hydrated,
}),
[
alarms,
plannerTasks,
history,
friends,
studyStreak,
activeThemeId,
themeAnimated,
themeIntensity,
settings,
bedtimeConfig,
hydrated,
]
);
return <AlarmStoreContext.Provider value={value}>{children}</AlarmStoreContext.Provider>;
}
export function useAlarmStore() {
const ctx = useContext(AlarmStoreContext);
if (!ctx) throw new Error('useAlarmStore must be used inside AlarmStoreProvider');
return ctx;
}
// ============================================================================
// 7. MAIN ALARM MODULE IMPLEMENTATION (STRICTLY SCOPED — NO HOME SCREEN)
// ============================================================================
function AlarmModuleInner({
isDarkMode,
onToggleDarkMode,
onExitToHome,
onOpenStudyPlanner,
initialScreen = 'dashboard',
globalBottomNav,
}: StudySakhaAlarmModuleProps) {
const {
alarms,
setAlarms,
plannerTasks,
setPlannerTasks,
history,
setHistory,
friends,
setFriends,
studyStreak,
setStudyStreak,
activeThemeId,
setActiveThemeId,
themeAnimated,
setThemeAnimated,
themeIntensity,
setThemeIntensity,
settings,
setSettings,
bedtimeConfig,
setBedtimeConfig,
hydrated,
} = useAlarmStore();
const insets = useSafeAreaInsets();
const darkMode = Boolean(isDarkMode);
const { tokens } = useSSDSTheme();
const P = useMemo(() => getPalette(tokens.colors), [tokens.colors]);
const G = useMemo(() => ({
  appBg: darkMode ? P.bg : '#f4f6fa',
  surface: darkMode ? P.card : '#ffffff',
  surfaceAlt: darkMode ? P.cardAlt : '#f1f5f9',
  surfaceDisabled: darkMode ? P.cardAlt : 'rgba(241, 245, 249, 0.85)',
  border: darkMode ? P.borderSubtle : 'rgba(226, 232, 240, 0.85)',
  borderStrong: darkMode ? P.border : '#e2e8f0',
  divider: darkMode ? P.borderSubtle : '#f1f5f9',
  text: darkMode ? P.text : '#0f172a',
  textSecondary: darkMode ? P.textSecondary : '#475569',
  textMuted: darkMode ? P.textMuted : '#64748b',
  textFaint: darkMode ? P.textMuted : '#94a3b8',
  accentPrimary: darkMode ? P.primary : '#1e242b',
  accentPrimaryText: darkMode ? P.textInverse : '#ffffff',
  segmentedBg: darkMode ? P.cardAlt : 'rgba(226, 232, 240, 0.65)',
  segmentedActiveBg: darkMode ? P.card : '#ffffff',
  selectedCardBg: darkMode ? P.cardAlt : '#f8fafc',
  selectedCardBorder: darkMode ? P.primary : '#0f172a',
}), [darkMode, P]);
const [activeScreen, setActiveScreen] = useState<AlarmScreenId>(initialScreen);
const [editingAlarm, setEditingAlarm] = useState<AlarmItem | null>(null);
const [ringingAlarm, setRingingAlarm] = useState<AlarmItem | null>(null);
const [dismissedAlarm, setDismissedAlarm] = useState<AlarmItem | null>(null);
const [missionRunnerMode, setMissionRunnerMode] = useState<'dismiss' | 'snooze' | null>(null);
const [restoredMissionSession, setRestoredMissionSession] = useState<ActiveMissionSession | null>(null);
const [missionSetupBusy, setMissionSetupBusy] = useState(false);
const [snoozedBanner, setSnoozedBanner] = useState<{
alarmTitle: string;
mins: number;
secondsLeft: number;
} | null>(null);
type EditorPopupModal =
  | null
  | 'alarm-details'
  | 'repeat-schedule'
  | 'snooze-settings'
  | 'system-ringtones'
  | 'alarm-menu'
  | 'confirm-delete';
const [dashboardCategory, setDashboardCategory] = useState<'all' | CoreAlarmCategoryId>('all');
const [openMenuId, setOpenMenuId] = useState<string | null>(null);
const [previewSoundId, setPreviewSoundId] = useState<string | null>(null);
const [toastMsg, setToastMsg] = useState<string | null>(null);
// Sub-screen states
const [soundFilterCat, setSoundFilterCat] = useState('All');
const [historyFilter, setHistoryFilter] = useState('All');
const [historySearch, setHistorySearch] = useState('');
const [systemRingtones, setSystemRingtones] = useState<(SystemRingtoneEntry & { badge?: string })[]>(FALLBACK_SYSTEM_RINGTONES);
// Modals
const [editorModal, setEditorModal] = useState<EditorPopupModal>(null);
const [showSpecificDatePicker, setShowSpecificDatePicker] = useState(false);
const [themePreviewVisible, setThemePreviewVisible] = useState(false);
const [showResetConfirm, setShowResetConfirm] = useState(false);
const [showInviteFriendModal, setShowInviteFriendModal] = useState(false);
// Seamless stage opacity & FAB animation (zero blink / zero slide)
const stageOpacity = useRef(new Animated.Value(1)).current;
const fabAnim = useRef(new Animated.Value(1)).current;
const soundTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
// Modal Form Inputs
const [inviteInput, setInviteInput] = useState('');
// Real Supabase Friends & Accountability state
const [friendsDashboard, setFriendsDashboard] = useState<AlarmFriendsDashboard | null>(null);
const [friendsLoading, setFriendsLoading] = useState(false);
const [friendsError, setFriendsError] = useState<string | null>(null);
const [userSearchResults, setUserSearchResults] = useState<AlarmUserSearchResult[]>([]);
const [userSearchLoading, setUserSearchLoading] = useState(false);
const [targetWakeInput, setTargetWakeInput] = useState('');
const [showCreateSquadModal, setShowCreateSquadModal] = useState(false);
const [squadNameInput, setSquadNameInput] = useState('');
const [squadTimeInput, setSquadTimeInput] = useState('06:00');
const [squadSelectedIds, setSquadSelectedIds] = useState<string[]>([]);
// Live Clock & Ringing Pulse Animation
const [now, setNow] = useState(() => new Date());
const pulseAnim = useRef(new Animated.Value(0)).current;
useEffect(() => {
const iv = setInterval(() => {
setNow(new Date());
setSnoozedBanner((prev) => {
if (!prev) return null;
if (prev.secondsLeft <= 1) return null;
return { ...prev, secondsLeft: prev.secondsLeft - 1 };
});
}, 1000);
return () => clearInterval(iv);
}, []);
useEffect(() => {
if (activeScreen === 'ringing' && themeAnimated) {
const loop = Animated.loop(
Animated.timing(pulseAnim, {
toValue: 1,
duration: 2400,
easing: Easing.out(Easing.ease),
useNativeDriver: true,
})
);
loop.start();
return () => loop.stop();
}
pulseAnim.setValue(0);
return undefined;
}, [activeScreen, themeAnimated, pulseAnim]);
useEffect(() => {
if (activeScreen !== 'ringing' && Platform.OS !== 'android') {
Vibration.cancel();
}
}, [activeScreen]);
const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
const showToast = useCallback((msg: string) => {
if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
setToastMsg(msg);
toastTimerRef.current = setTimeout(() => {
setToastMsg(null);
toastTimerRef.current = null;
}, 2600);
}, []);
useEffect(() => () => {
if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
if (soundTimerRef.current) clearTimeout(soundTimerRef.current);
void stopNativeRingtonePreview().catch(() => {});
}, []);
const triggerSeamlessStage = useCallback(() => {
stageOpacity.setValue(0.92);
Animated.timing(stageOpacity, {
  toValue: 1,
  duration: 110,
  easing: Easing.out(Easing.cubic),
  useNativeDriver: true,
}).start();
}, [stageOpacity]);
const navigateToScreen = useCallback((nextScreen: AlarmScreenId) => {
if (soundTimerRef.current) {
  clearTimeout(soundTimerRef.current);
  soundTimerRef.current = null;
}
setPreviewSoundId(null);
void stopNativeRingtonePreview().catch(() => {});
setEditorModal(null);
setOpenMenuId(null);
setActiveScreen((prev) => {
  if (prev !== nextScreen) triggerSeamlessStage();
  return nextScreen;
});
}, [triggerSeamlessStage]);
useEffect(() => {
const showFab = activeScreen === 'dashboard';
Animated.timing(fabAnim, {
  toValue: showFab ? 1 : 0,
  duration: 120,
  easing: Easing.out(Easing.ease),
  useNativeDriver: true,
}).start();
}, [activeScreen, fabAnim]);
useEffect(() => {
if (Platform.OS !== 'android') return undefined;
const sub = BackHandler.addEventListener('hardwareBackPress', () => {
if (activeScreen === 'ringing') return true;
if (editorModal) {
  setEditorModal(null);
  return true;
}
if (activeScreen === 'editor-mission' || activeScreen === 'editor-sound') {
  navigateToScreen('editor');
  return true;
}
if (activeScreen === 'themes') {
  navigateToScreen('settings');
  return true;
}
if (activeScreen !== 'dashboard') {
  navigateToScreen('dashboard');
  return true;
}
return false;
});
return () => sub.remove();
}, [activeScreen, editorModal, navigateToScreen]);
const activeTheme = useMemo(
() => ALARM_THEMES.find((t) => t.id === activeThemeId) || ALARM_THEMES[0],
[activeThemeId]
);
const activeAlarms = useMemo(
() => alarms.filter((a) => a.enabled && !a.skippedOnce),
[alarms]
);
const nextAlarm = useMemo(() => {
if (activeAlarms.length === 0) return null;
return activeAlarms
  .map((alarm) => ({ alarm, seconds: getSecondsUntilAlarm(alarm, now) }))
  .filter((entry) => Number.isFinite(entry.seconds))
  .sort((a, b) => a.seconds - b.seconds)[0]?.alarm || null;
}, [activeAlarms, now]);
useEffect(() => {
if (!hydrated) return;
void syncNativeAlarms(alarms, settings).catch(() => {});
}, [alarms, hydrated, settings]);
const analytics = useMemo(() => {
const total = history.length;
const successful = history.filter((h) => h.status === 'Successful').length;
const missed = history.filter((h) => h.status === 'Missed').length;
const totalSnoozes = history.reduce((acc, h) => acc + (h.snoozes || 0), 0);
const successRate = total > 0 ? Math.round((successful / total) * 100) : 0;
const studyItems = history.filter((h) => ['study', 'revision', 'mocktest', 'focus'].includes(h.category));
const studySuccess = studyItems.filter((h) => h.status === 'Successful').length;
const studyRate = studyItems.length > 0 ? Math.round((studySuccess / studyItems.length) * 100) : 0;
return {
successful,
missed,
totalSnoozes,
successRate,
studyRate,
avgWakeup: (() => {
const successfulTimes = history
  .filter((h) => h.status === 'Successful')
  .map((h) => h.time.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i))
  .filter((match): match is RegExpMatchArray => Boolean(match))
  .map((match) => {
    let hour = Number(match[1]);
    const minute = Number(match[2]);
    if (match[3]?.toUpperCase() === 'PM' && hour < 12) hour += 12;
    if (match[3]?.toUpperCase() === 'AM' && hour === 12) hour = 0;
    return hour * 60 + minute;
  });
if (successfulTimes.length === 0) return '—';
const average = Math.round(successfulTimes.reduce((sum, value) => sum + value, 0) / successfulTimes.length);
return `${String(Math.floor(average / 60)).padStart(2, '0')}:${String(average % 60).padStart(2, '0')}`;
})(),
streak: studyStreak,
};
}, [history, studyStreak]);
// --- Sound Preview & Native System Ringtone Picker ---
const stopSoundPreview = useCallback(() => {
if (soundTimerRef.current) {
  clearTimeout(soundTimerRef.current);
  soundTimerRef.current = null;
}
setPreviewSoundId(null);
void stopNativeRingtonePreview().catch(() => {});
}, []);
const toggleSoundPreview = useCallback((soundId: string, soundUri?: string, labelOverride?: string) => {
if (previewSoundId === soundId) {
  stopSoundPreview();
  return;
}
stopSoundPreview();
Vibration.vibrate(40);
setPreviewSoundId(soundId);
const track = SOUND_LIBRARY.find((s) => s.id === soundId);
const sysTrack = systemRingtones.find((s) => s.id === soundId);
const label = labelOverride || track?.name || sysTrack?.title || soundId;
showToast(`Previewing "${label}"`);
if (soundUri || sysTrack?.uri || soundId.startsWith('sys-')) {
  void previewNativeRingtone(soundUri || sysTrack?.uri || null).catch(() => {});
}
soundTimerRef.current = setTimeout(() => {
  setPreviewSoundId((cur) => (cur === soundId ? null : cur));
  soundTimerRef.current = null;
}, 3200);
}, [previewSoundId, showToast, stopSoundPreview, systemRingtones]);
const handleOpenSystemRingtones = useCallback(async () => {
if (!editingAlarm) return;
const currentUri = editingAlarm.soundUri || editingAlarm.ringtoneUri || null;
const picked = await openNativeSystemRingtonePicker(currentUri).catch(() => ({ ok: false as const, reason: 'picker_unavailable' }));
if (picked.ok) {
  setEditingAlarm((prev) => (prev ? {
    ...prev,
    soundId: picked.id,
    soundTitle: picked.title,
    ringtoneTitle: picked.title,
    soundUri: picked.uri,
    ringtoneUri: picked.uri,
  } : prev));
  toggleSoundPreview(picked.id, picked.uri, picked.title);
  showToast(`Selected "${picked.title}"`);
  return;
}
if (picked.reason === 'cancelled') {
  return;
}
const nativeRingtones = await getNativeSystemRingtones().catch(() => []);
if (nativeRingtones.length > 0) {
  setSystemRingtones(nativeRingtones);
} else {
  setSystemRingtones(FALLBACK_SYSTEM_RINGTONES);
}
setEditorModal('system-ringtones');
}, [editingAlarm, showToast, toggleSoundPreview]);
// --- Alarm CRUD ---
const openCreateAlarm = (prefill: Partial<AlarmItem> = {}) => {
setEditingAlarm({
id: '',
hour: 6,
minute: 30,
title: '',
description: '',
category: 'wakeup',
days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
enabled: true,
skippedOnce: false,
soundId: settings.defaultRingtone,
soundTitle: SOUND_LIBRARY.find((s) => s.id === settings.defaultRingtone)?.name || 'Sunrise',
soundUri: '',
ringtoneTitle: '',
ringtoneUri: '',
volume: settings.defaultVolume,
gradualVolume: settings.gradualVolume,
vibration: settings.vibration,
vibrationPattern: settings.vibrationPattern,
snoozeEnabled: true,
snoozeDuration: settings.defaultSnooze,
maxSnooze: 3,
antiSnooze: settings.antiSnooze,
smartWakeup: false,
smartWindow: settings.smartWindow,
heavySleeper: false,
missions: [settings.defaultMission],
missionDifficulty: 'Medium',
missionCount: 1,
randomMission: false,
allowDuplicateMissions: false,
missionBeforeSnooze: false,
missionRetryLimit: 0,
missionTimeoutSeconds: 0,
perMission: {
  shakeTarget: 40,
  stepsTarget: 25,
  photoSimilarityThreshold: DEFAULT_PHOTO_SIMILARITY_THRESHOLD,
  registeredQrCode: '',
},
motivationalMsg: 'Stay consistent. Every session counts!',
spokenMessage: settings.spokenMessages,
flashAlert: false,
preventAccidental: false,
holidayExclusion: settings.holidayExclusion,
linkedModule: 'planner',
specificDate: '',
sharedWithFriends: false,
...prefill,
});
navigateToScreen('editor');
};
const openEditAlarm = (alarm: AlarmItem) => {
setEditingAlarm({
  ...alarm,
  perMission: alarm.perMission ? { ...alarm.perMission } : undefined,
});
setOpenMenuId(null);
setEditorModal(null);
navigateToScreen('editor');
};
const commitSaveAlarm = (testImmediately = false) => {
if (!editingAlarm) return;
if (!Number.isInteger(editingAlarm.hour) || editingAlarm.hour < 0 || editingAlarm.hour > 23 || !Number.isInteger(editingAlarm.minute) || editingAlarm.minute < 0 || editingAlarm.minute > 59) {
showToast('Choose a valid alarm time');
return;
}
if (editingAlarm.specificDate && !parseAlarmSpecificDate(editingAlarm.specificDate)) {
showToast('Use a valid date in YYYY-MM-DD format');
return;
}
const cleaned: AlarmItem = {
...editingAlarm,
      id: editingAlarm.id || `alm-${Date.now()}`,
      title: editingAlarm.title.trim() || `${getCategoryMeta(editingAlarm.category).label} Alarm`,
};
setAlarms((prev) => {
const exists = prev.some((a) => a.id === cleaned.id);
if (editingAlarm.id) return exists ? prev.map((a) => (a.id === cleaned.id ? cleaned : a)) : [cleaned, ...prev];
let next = cleaned;
while (prev.some((a) => a.id === next.id)) next = { ...next, id: `alm-${Date.now()}-${Math.floor(Math.random() * 1000)}` };
return [next, ...prev];
});
setEditorModal(null);
showToast(editingAlarm.id ? 'Alarm updated successfully' : 'New Smart Alarm created');
if (testImmediately) {
triggerAlarmRinging(cleaned);
} else {
navigateToScreen('dashboard');
}
};
const toggleAlarmEnabled = (id: string) => {
setAlarms((prev) =>
prev.map((a) => (a.id === id ? { ...a, enabled: !a.enabled, skippedOnce: false } : a))
);
};
const duplicateAlarm = (alarm: AlarmItem) => {
setAlarms((prev) => [
        {
          ...alarm,
          id: `alm-${Date.now()}`,
          title: `${alarm.title} (Copy)`,
          enabled: true,
          skippedOnce: false,
          snoozeCount: 0,
          perMission: alarm.perMission ? { ...alarm.perMission, referencePhotoUri: undefined } : undefined,
        },
...prev,
]);
setOpenMenuId(null);
showToast('Alarm duplicated');
};
const skipNextAlarm = (id: string) => {
setAlarms((prev) => prev.map((a) => (a.id === id ? { ...a, skippedOnce: !a.skippedOnce } : a)));
setOpenMenuId(null);
showToast('Next occurrence updated');
};
const deleteAlarm = (id: string) => {
void deleteNativeReferencePhoto(id).catch(() => {});
setAlarms((prev) => prev.filter((a) => a.id !== id));
setPlannerTasks((prev) => prev.map((t) => (t.alarmId === id ? { ...t, alarmId: null } : t)));
setOpenMenuId(null);
showToast('Alarm deleted');
};
const toggleAllAlarms = (enable: boolean) => {
setAlarms((prev) => prev.map((a) => ({ ...a, enabled: enable, skippedOnce: false })));
showToast(enable ? 'All alarms enabled' : 'All alarms disabled');
};
// --- Ringing Operations ---
const [permStatus, setPermStatus] = useState<AlarmPermissionStatus | null>(null);
const refreshPermStatus = useCallback(() => {
if (Platform.OS !== 'android') return;
void getAlarmPermissionStatus().then(setPermStatus).catch(() => {});
}, []);
useEffect(() => {
refreshPermStatus();
if (Platform.OS !== 'android') return undefined;
const sub = AppState.addEventListener('change', (nextState) => {
  if (nextState === 'active') refreshPermStatus();
});
return () => sub.remove();
}, [refreshPermStatus]);

const dismissingAlarmIdRef = useRef<string | null>(null);
const triggerAlarmRinging = useCallback((alarm: AlarmItem, fromNative = false) => {
dismissingAlarmIdRef.current = null;
setOpenMenuId(null);
setRingingAlarm(alarm);
setMissionRunnerMode(alarm.heavySleeper ? 'dismiss' : null);
setActiveScreen('ringing');
if (alarm.vibration && !(fromNative && Platform.OS === 'android')) {
Vibration.vibrate([400, 600, 400, 600], true);
}
}, []);

// Restore persisted mission state once after hydration across app restart / process recreation
const missionRestoredRef = useRef(false);
const missionRestorePromiseRef = useRef<Promise<void>>(Promise.resolve());
const activeRingingIdRef = useRef<string | null>(null);
useEffect(() => {
  activeRingingIdRef.current = ringingAlarm?.id ?? null;
}, [ringingAlarm]);

useEffect(() => {
  if (!hydrated || missionRestoredRef.current) return;
  missionRestoredRef.current = true;
  let cancelled = false;
  missionRestorePromiseRef.current = loadActiveMissionSession().then((saved) => {
    if (cancelled || !saved) return;
    if (activeRingingIdRef.current) return;
    const targetAlarm = alarms.find((a) => a.id === saved.alarmId);
    if (!targetAlarm || !targetAlarm.heavySleeper) {
      void saveActiveMissionSession(null);
      return;
    }
    activeRingingIdRef.current = targetAlarm.id;
    setRestoredMissionSession(saved);
    setRingingAlarm(targetAlarm);
    setMissionRunnerMode(saved.mode);
    setActiveScreen('ringing');
  });
  return () => { cancelled = true; };
}, [hydrated, alarms]);

const buildFallbackAlarm = useCallback((alarmId: string, title?: string): AlarmItem => ({
id: alarmId,
hour: new Date().getHours(),
minute: new Date().getMinutes(),
title: title?.trim() || 'Study Sakha Alarm',
description: '',
category: 'wakeup',
days: [],
enabled: true,
skippedOnce: false,
soundId: settings.defaultRingtone,
soundTitle: SOUND_LIBRARY.find((s) => s.id === settings.defaultRingtone)?.name || 'Sunrise',
soundUri: '',
ringtoneTitle: '',
ringtoneUri: '',
volume: settings.defaultVolume,
gradualVolume: settings.gradualVolume,
vibration: settings.vibration,
vibrationPattern: settings.vibrationPattern,
snoozeEnabled: true,
snoozeDuration: settings.defaultSnooze,
maxSnooze: 3,
antiSnooze: false,
smartWakeup: false,
smartWindow: settings.smartWindow,
heavySleeper: false,
missions: [],
missionDifficulty: 'Medium',
missionCount: 1,
randomMission: false,
missionBeforeSnooze: false,
motivationalMsg: 'Stay consistent. Every session counts!',
spokenMessage: false,
flashAlert: false,
preventAccidental: false,
holidayExclusion: false,
linkedModule: 'planner',
specificDate: '',
sharedWithFriends: false,
}), [settings]);

const handleSnoozeAlarm = useCallback((alarm: AlarmItem) => {
Vibration.cancel();
const snoozeCount = alarm.snoozeCount || 0;
if (alarm.maxSnooze > 0 && snoozeCount >= alarm.maxSnooze) {
showToast(`Maximum snoozes reached (${alarm.maxSnooze})`);
return;
}
const mins = alarm.snoozeDuration || 5;
setAlarms((prev) => prev.map((item) => (item.id === alarm.id ? { ...item, snoozeCount: snoozeCount + 1 } : item)));
void clearPendingNativeAlarm(alarm.id).catch(() => {});
void stopNativeAlarm(alarm.id).catch(() => {});
void saveActiveMissionSession(null);
setRestoredMissionSession(null);
void scheduleNativeSnooze({
alarmId: alarm.id,
atMillis: Date.now() + mins * 60 * 1000,
title: alarm.title,
soundId: alarm.soundId,
soundUri: alarm.soundUri ?? alarm.ringtoneUri ?? '',
volume: alarm.volume,
vibration: alarm.vibration,
gradualVolume: alarm.gradualVolume,
vibrationPattern: alarm.vibrationPattern,
heavySleeper: alarm.heavySleeper,
missionBeforeSnooze: alarm.missionBeforeSnooze,
}).catch(() => {});
setSnoozedBanner({ alarmTitle: alarm.title, mins, secondsLeft: mins * 60 });
const { timeStr, period } = formatAlarmTime(alarm.hour, alarm.minute, settings.use24h);
setHistory((prev) => [
{
      id: `h-${Date.now()}`,
date: 'Just now',
      time: `${timeStr} ${period}`.trim(),
timestamp: new Date().toISOString(),
label: alarm.title,
category: alarm.category,
status: 'Snoozed',
mission: 'None',
snoozes: snoozeCount + 1,
linkedTask: alarm.linkedModule || null,
},
...prev,
]);
setRingingAlarm(null);
setActiveScreen('dashboard');
void updateMyAlarmWakeStatus('snoozing', studyStreak).then((res) => {
if (!res.ok) showToast(res.message);
});
showToast(`Snoozed for ${mins} minutes`);
}, [setAlarms, setHistory, settings.use24h, showToast, studyStreak]);

const handleDismissAlarm = useCallback((alarm: AlarmItem, missionName = 'None') => {
if (dismissingAlarmIdRef.current === alarm.id) return;
dismissingAlarmIdRef.current = alarm.id;
Vibration.cancel();
void clearPendingNativeAlarm(alarm.id).catch(() => {});
void stopNativeAlarm(alarm.id).catch(() => {});
void saveActiveMissionSession(null);
setRestoredMissionSession(null);
setAlarms((prev) =>
prev.map((item) => {
if (item.id !== alarm.id) return item;
const isOneTime = item.days.length === 0 && !item.specificDate;
return {
...item,
snoozeCount: 0,
enabled: isOneTime ? false : item.enabled,
};
})
);
const { timeStr, period } = formatAlarmTime(alarm.hour, alarm.minute, settings.use24h);
setHistory((prev) => [
{
      id: `h-${Date.now()}`,
date: 'Just now',
      time: `${timeStr} ${period}`.trim(),
timestamp: new Date().toISOString(),
label: alarm.title,
category: alarm.category,
status: 'Successful',
mission: missionName,
snoozes: 0,
linkedTask: alarm.title,
},
...prev,
]);
const nextStreak = studyStreak + 1;
setStudyStreak(nextStreak);
void updateMyAlarmWakeStatus('awake', nextStreak).then((res) => {
if (!res.ok) showToast(res.message);
});
setDismissedAlarm(alarm);
setRingingAlarm(null);
setActiveScreen('morning');
}, [setAlarms, setHistory, setStudyStreak, settings.use24h, showToast, studyStreak]);

useEffect(() => {
if (!hydrated) return undefined;
let mounted = true;
const handleNativeAlarm = (payload: { alarmId: string; title?: string; heavySleeper?: boolean; missionBeforeSnooze?: boolean }) => {
if (!mounted || !payload?.alarmId) return;
if (activeRingingIdRef.current === payload.alarmId) return;
const matched = alarms.find((item) => item.id === payload.alarmId);
const alarm = matched || {
  ...buildFallbackAlarm(payload.alarmId, payload.title),
  heavySleeper: payload.heavySleeper ?? false,
  missionBeforeSnooze: payload.missionBeforeSnooze ?? false,
};
triggerAlarmRinging(alarm, true);
};
const handleNativeAction = (payload: { alarmId: string; action: 'dismissed' | 'snoozed'; snoozeMinutes: number }) => {
if (!mounted || !payload?.alarmId) return;
Vibration.cancel();
void saveActiveMissionSession(null);
setRestoredMissionSession(null);
setMissionRunnerMode(null);
const target = alarms.find((item) => item.id === payload.alarmId) || buildFallbackAlarm(payload.alarmId);
if (payload.action === 'dismissed') {
handleDismissAlarm(target, 'Notification Stop');
} else if (payload.action === 'snoozed') {
const mins = payload.snoozeMinutes || target.snoozeDuration || 5;
setSnoozedBanner({ alarmTitle: target.title, mins, secondsLeft: mins * 60 });
setRingingAlarm(null);
setActiveScreen('dashboard');
showToast(`Snoozed for ${mins} minutes`);
}
};
const unsubscribeTrigger = subscribeToNativeAlarm(handleNativeAlarm);
const unsubscribeAction = subscribeToNativeAlarmAction(handleNativeAction);
void consumePendingNativeAction().then((actionPayload) => {
if (mounted && actionPayload) handleNativeAction(actionPayload);
});
void missionRestorePromiseRef.current.then(() => peekPendingNativeAlarm()).then((payload) => {
if (mounted && payload) handleNativeAlarm(payload);
});
return () => {
mounted = false;
unsubscribeTrigger();
unsubscribeAction();
};
}, [alarms, buildFallbackAlarm, handleDismissAlarm, hydrated, showToast, triggerAlarmRinging]);
// --- Real Supabase Friends Operations ---
const loadFriendsDashboard = useCallback(async () => {
setFriendsLoading(true);
setFriendsError(null);
try {
const res = await fetchAlarmFriendsDashboard();
if (!res.ok) {
setFriendsDashboard(null);
setFriends([]);
setFriendsError(res.message);
return;
}
setFriendsDashboard(res.data);
setTargetWakeInput(res.data.my_status?.target_wake_time ?? '');
const avatarTypes: FriendBuddyItem['avatarType'][] = ['circle', 'square', 'clover', 'cloud'];
setFriends(
res.data.friends.map((item, idx) => ({
id: item.user_id,
name: item.display_name,
handle: item.exam_id ? item.exam_id.toUpperCase() : 'Aspirant',
exam: item.exam_id ? item.exam_id.toUpperCase() : 'Study Sakha',
avatarType: avatarTypes[idx % avatarTypes.length],
status: item.target_wake_time ? 'Wake-up target shared' : 'No target shared',
statusType: 'unknown',
streak: 0,
targetTime: item.target_wake_time || 'Not set',
timeZone: item.time_zone ?? null,
nudged: item.recently_nudged,
}))
);
} catch (error) {
setFriendsDashboard(null);
setFriends([]);
setFriendsError(error instanceof Error ? error.message : 'Could not load Friends.');
} finally {
setFriendsLoading(false);
}
}, [setFriends]);

useEffect(() => {
if (activeScreen === 'friends') {
void loadFriendsDashboard();
}
}, [activeScreen, loadFriendsDashboard]);

useEffect(() => {
if (activeScreen !== 'friends' || !supabaseConfigured) return undefined;
const channel = supabase
  .channel('alarm-friends-accountability')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'study_friendships' }, () => {
    void loadFriendsDashboard();
  })
  .on('postgres_changes', { event: '*', schema: 'public', table: 'study_friend_wake_targets' }, () => {
    void loadFriendsDashboard();
  })
  .on('postgres_changes', { event: '*', schema: 'public', table: 'study_friend_privacy' }, () => {
    void loadFriendsDashboard();
  })
  .subscribe((status) => {
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      setFriendsError('Live updates are unavailable. Refresh to check for changes.');
    }
  });
return () => {
  void supabase.removeChannel(channel);
};
}, [activeScreen, loadFriendsDashboard]);

const handleSearchUsers = useCallback(async (q: string) => {
setInviteInput(q);
if (q.trim().length < 2) {
setUserSearchResults([]);
return;
}
setUserSearchLoading(true);
const res = await searchAlarmUsers(q);
setUserSearchLoading(false);
if (res.ok) {
setUserSearchResults(res.users);
} else {
setUserSearchResults([]);
showToast(res.message);
}
}, [showToast]);

const handleSendFriendRequest = useCallback(async (targetUserId: string) => {
const res = await sendAlarmFriendRequest(targetUserId);
if (!res.ok) {
showToast(res.message);
return;
}
showToast('Friend request sent');
setUserSearchResults((prev) =>
prev.map((u) => (u.user_id === targetUserId ? { ...u, relationship_status: 'outgoing_pending' } : u))
);
void loadFriendsDashboard();
}, [loadFriendsDashboard, showToast]);

const handleRespondFriendRequest = useCallback(async (requestId: string, decision: 'accept' | 'reject' | 'cancel') => {
const res = await respondAlarmFriendRequest(requestId, decision);
if (!res.ok) {
showToast(res.message);
return;
}
showToast(
decision === 'accept'
? 'Friend request accepted'
: decision === 'reject'
? 'Friend request declined'
: 'Friend request cancelled'
);
void loadFriendsDashboard();
}, [loadFriendsDashboard, showToast]);

const handleRemoveFriend = useCallback(async (friendUserId: string) => {
const res = await removeAlarmFriend(friendUserId);
if (!res.ok) {
showToast(res.message);
return;
}
showToast('Friend removed');
void loadFriendsDashboard();
}, [loadFriendsDashboard, showToast]);

const handleSaveTargetWakeTime = useCallback(async () => {
if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(targetWakeInput.trim())) {
showToast('Enter wake time in HH:MM (24h) format');
return;
}
const res = await saveMyAlarmWakeTarget(targetWakeInput.trim());
if (!res.ok) {
showToast(res.message);
return;
}
showToast('Target wake-up time updated');
void loadFriendsDashboard();
}, [loadFriendsDashboard, showToast, targetWakeInput]);

const handleCheerOrNudgeFriend = useCallback(async (friendUserId: string, kind: 'cheer' | 'nudge') => {
Vibration.vibrate(40);
const res = await sendAlarmFriendNudge(friendUserId, kind);
if (!res.ok) {
showToast(res.message);
return;
}
showToast(kind === 'cheer' ? 'Sent morning cheer!' : 'Sent wake-up nudge!');
void loadFriendsDashboard();
}, [loadFriendsDashboard, showToast]);

const handleCreateSquad = useCallback(async () => {
if (squadNameInput.trim().length < 2) {
showToast('Enter a squad name');
return;
}
if (!/^\d{2}:\d{2}$/.test(squadTimeInput.trim())) {
showToast('Enter target time in HH:MM format');
return;
}
const res = await createAlarmWakeSquad(squadNameInput.trim(), squadTimeInput.trim(), squadSelectedIds);
if (!res.ok) {
showToast(res.message);
return;
}
setShowCreateSquadModal(false);
setSquadNameInput('');
setSquadSelectedIds([]);
showToast('Wake-Up Squad created & invites sent');
void loadFriendsDashboard();
}, [loadFriendsDashboard, showToast, squadNameInput, squadSelectedIds, squadTimeInput]);

const handleRespondSquadInvite = useCallback(async (squadId: string, acceptInvite: boolean) => {
const res = await respondAlarmSquadInvite(squadId, acceptInvite);
if (!res.ok) {
showToast(res.message);
return;
}
showToast(acceptInvite ? 'Joined Wake-Up Squad!' : 'Declined squad invite');
void loadFriendsDashboard();
}, [loadFriendsDashboard, showToast]);

const handleMarkNotificationsRead = useCallback(async () => {
const unreadIds = (friendsDashboard?.notifications || []).filter((n) => !n.read_at).map((n) => n.id);
if (unreadIds.length === 0) return;
try {
await markAlarmNotificationsRead(unreadIds);
} catch (error) {
showToast(error instanceof Error ? error.message : 'Could not mark notifications as read.');
return;
}
void loadFriendsDashboard();
}, [friendsDashboard?.notifications, loadFriendsDashboard, showToast]);
// ============================================================================
// 9. SCREEN RENDERERS
// ============================================================================
// --- FIXED TOP HEADER & FLOATING HORIZONTAL TABS ---
const renderFixedHeader = () => {
if (activeScreen === 'ringing' || activeScreen === 'morning') return null;

if (activeScreen === 'editor') {
return (
  <View style={[styles.headerContainer, styles.headerEditorRow, { backgroundColor: G.surface, borderBottomColor: G.border }]}>
    <Text style={[styles.headerTitleLg, { color: G.text }]}>
      {editingAlarm?.id ? 'Edit Smart Alarm' : 'Add Smart Alarm'}
    </Text>
    <View style={styles.rowGap10}>
      <TouchableOpacity
        onPress={() => navigateToScreen('dashboard')}
        activeOpacity={0.7}
        style={styles.headerCancelBtn}
      >
        <Text style={[styles.headerCancelText, { color: G.textSecondary }]}>Cancel</Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => commitSaveAlarm(false)}
        activeOpacity={0.85}
        style={[styles.headerSaveBtn, { backgroundColor: G.accentPrimary }]}
        testID="alarm-editor-save-btn"
      >
        <Text style={[styles.headerSaveText, { color: G.accentPrimaryText }]}>Save</Text>
      </TouchableOpacity>
    </View>
  </View>
);
}

if (activeScreen === 'editor-mission' || activeScreen === 'editor-sound') {
const title = activeScreen === 'editor-mission' ? 'Heavy Sleeper Mode' : 'Sound & Vibration';
const subtitle = activeScreen === 'editor-mission' ? 'Configure wake-up mission' : 'Choose tone, volume & alerts';
return (
  <View style={[styles.headerContainer, styles.headerRow, { backgroundColor: G.surface, borderBottomColor: G.border }]}>
    <View style={styles.headerLeftGroup}>
      <TouchableOpacity
        onPress={() => navigateToScreen('editor')}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="Back to editor"
        style={styles.iconCircleBtn}
      >
        <ArrowLeft size={17} color={G.textSecondary} />
      </TouchableOpacity>
      <View style={styles.flexShrink1}>
        <Text style={[styles.headerTitleMd, { color: G.text }]} numberOfLines={1}>{title}</Text>
        <Text style={[styles.headerSubtitle, { color: G.textMuted }]} numberOfLines={1}>{subtitle}</Text>
      </View>
    </View>
    <TouchableOpacity
      onPress={() => navigateToScreen('editor')}
      activeOpacity={0.85}
      style={[styles.headerDoneBtn, { backgroundColor: G.accentPrimary }]}
    >
      <Text style={[styles.headerDoneText, { color: G.accentPrimaryText }]}>Done</Text>
    </TouchableOpacity>
  </View>
);
}

if (activeScreen === 'settings') {
return (
  <View style={[styles.headerContainer, styles.headerRow, { backgroundColor: G.surface, borderBottomColor: G.border }]}>
    <View style={styles.headerLeftGroup}>
      <TouchableOpacity
        onPress={() => navigateToScreen('dashboard')}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="Back to Smart Alarm"
        style={styles.iconCircleBtn}
      >
        <ArrowLeft size={17} color={G.textSecondary} />
      </TouchableOpacity>
      <View style={styles.flexShrink1}>
        <Text style={[styles.headerTitle, { color: G.text }]} numberOfLines={1}>Alarm Settings</Text>
        <Text style={[styles.headerSubtitle, { color: G.textMuted }]} numberOfLines={1}>Personalization & system defaults</Text>
      </View>
    </View>
  </View>
);
}

if (activeScreen === 'themes') {
return (
  <View style={[styles.headerContainer, styles.headerRow, { backgroundColor: G.surface, borderBottomColor: G.border }]}>
    <View style={styles.headerLeftGroup}>
      <TouchableOpacity
        onPress={() => navigateToScreen('settings')}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="Back to settings"
        style={styles.iconCircleBtn}
      >
        <ArrowLeft size={17} color={G.textSecondary} />
      </TouchableOpacity>
      <View style={styles.flexShrink1}>
        <Text style={[styles.headerTitle, { color: G.text }]} numberOfLines={1}>Alarm Themes</Text>
        <Text style={[styles.headerSubtitle, { color: G.textMuted }]} numberOfLines={1}>{ALARM_THEMES.length} curated themes</Text>
      </View>
    </View>
    <View style={styles.rowGap6}>
      <TouchableOpacity
        onPress={() => setThemePreviewVisible(true)}
        activeOpacity={0.8}
        accessibilityLabel="Preview alarm theme"
        testID="alarm-theme-preview-btn"
        style={[styles.outlineSmallBtn, { backgroundColor: G.surface, borderColor: G.borderStrong, flexDirection: 'row', alignItems: 'center', gap: 5 }]}
      >
        <Eye size={13} color={G.textSecondary} />
        <Text style={[styles.outlineSmallBtnText, { color: G.textSecondary }]}>Preview</Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => navigateToScreen('settings')}
        activeOpacity={0.85}
        accessibilityLabel="Done selecting alarm theme"
        testID="alarm-theme-done-btn"
        style={[styles.headerDoneBtn, { backgroundColor: G.accentPrimary }]}
      >
        <Text style={[styles.headerDoneText, { color: G.accentPrimaryText }]}>Done</Text>
      </TouchableOpacity>
    </View>
  </View>
);
}

return (
<View style={[styles.headerContainer, styles.headerRow, { backgroundColor: G.surface, borderBottomColor: G.border }]}>
  <View style={styles.headerLeftGroup}>
    <TouchableOpacity
      onPress={() => {
        if (onExitToHome) onExitToHome();
        else showToast('Connected to Study Sakha Home');
      }}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel="Back"
      style={styles.iconCircleBtn}
    >
      <ArrowLeft size={17} color={G.textSecondary} />
    </TouchableOpacity>
    <View style={styles.flexShrink1}>
      <Text style={[styles.headerTitle, { color: G.text }]} numberOfLines={1}>Smart Alarm</Text>
      <Text style={[styles.headerSubtitle, { color: G.textMuted }]} numberOfLines={1}>Wake up. Show up. Stay consistent.</Text>
    </View>
  </View>
  <TouchableOpacity
    onPress={() => navigateToScreen('settings')}
    activeOpacity={0.75}
    accessibilityRole="button"
    accessibilityLabel="Alarm Settings"
    testID="alarm-header-settings-button"
    style={[styles.settingsIconBtn, { backgroundColor: G.surfaceAlt }]}
  >
    <SettingsIcon size={17} color={G.textSecondary} />
  </TouchableOpacity>
</View>
);
};

const renderHorizontalTabs = () => {
const mainTabs: { id: AlarmScreenId; label: string; icon: React.ComponentType<{ size?: number; color?: string }> }[] = [
  { id: 'dashboard', label: 'Home', icon: HomeIcon },
  { id: 'sleep', label: 'Sleep', icon: BedDouble },
  { id: 'stats', label: 'Analytics', icon: BarChart3 },
  { id: 'history', label: 'History', icon: HistoryIcon },
  { id: 'friends', label: 'Friends', icon: Users },
];
if (!mainTabs.some((t) => t.id === activeScreen)) return null;
return (
<View style={styles.tabsOuter}>
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    contentContainerStyle={styles.tabsTrack}
  >
    {mainTabs.map((tab) => {
      const active = activeScreen === tab.id;
      const IconComp = tab.icon;
      return (
        <TouchableOpacity
          key={tab.id}
          activeOpacity={0.8}
          onPress={() => navigateToScreen(tab.id)}
          testID={`alarm-tab-${tab.id}`}
          style={[
            styles.tabPill,
            active
              ? { backgroundColor: G.accentPrimary, borderColor: G.accentPrimary }
              : [styles.tabPillInactive, { backgroundColor: G.surface, borderColor: G.border }],
          ]}
        >
          <IconComp size={14} color={active ? G.accentPrimaryText : G.textSecondary} />
          <Text style={[styles.tabPillText, { color: active ? G.accentPrimaryText : G.textSecondary }]}>
            {tab.label}
          </Text>
        </TouchableOpacity>
      );
    })}
  </ScrollView>
</View>
);
};

// --- SCREEN 1: MAIN ALARM DASHBOARD ---
const renderDashboardScreen = () => {
const filteredAlarms = alarms.filter((a) =>
dashboardCategory === 'all' ? true : normalizeAlarmCategory(a.category) === dashboardCategory
);
const nextFmt = nextAlarm ? formatAlarmTime(nextAlarm.hour, nextAlarm.minute, settings.use24h) : null;
const filterOptions: { label: string; value: 'all' | CoreAlarmCategoryId }[] = [
  { label: 'All', value: 'all' },
  ...ALARM_CATEGORIES.map((cat) => ({ label: cat.label, value: cat.id })),
];
return (
<ScrollView
  style={styles.flex1}
  contentContainerStyle={styles.homeScrollContent}
  showsVerticalScrollIndicator={false}
>
{Platform.OS === 'android' && permStatus && (!permStatus.canScheduleExactAlarms || !permStatus.canUseFullScreenIntent || !permStatus.notificationsEnabled) && (
<View style={[styles.snoozeBanner, { backgroundColor: tokens.colors.dangerBackground, borderColor: tokens.colors.danger, borderWidth: 1, borderRadius: 14, padding: 12 }]}>
<View style={{ flex: 1, paddingRight: 10 }}>
<Text variant="InputLabel" color="danger">
{!permStatus.canScheduleExactAlarms
  ? 'Exact alarm permission needed'
  : !permStatus.notificationsEnabled
  ? 'Alarm notifications disabled'
  : 'Full-screen alarm permission needed'}
</Text>
<Text variant="HelperText" color="danger" style={{ marginTop: 2 }}>
{!permStatus.canScheduleExactAlarms
  ? 'Enable Alarms & Reminders so alarms ring reliably when closed or locked.'
  : !permStatus.notificationsEnabled
  ? 'Allow notifications so alarms can alert you when the app is in background.'
  : 'Allow Full-Screen Intent so alarms wake the lock screen.'}
</Text>
</View>
<SSDSButton
  onPress={() => {
    if (!permStatus.canScheduleExactAlarms) void openExactAlarmSettings().catch(() => {});
    else if (!permStatus.notificationsEnabled) void openNotificationSettings().catch(() => {});
    else void openFullScreenIntentSettings().catch(() => {});
  }}
  size="small"
  variant="primary"
>
Enable
</SSDSButton>
</View>
)}
{/* Active Snooze Banner */}
{snoozedBanner && (
<View style={[styles.snoozeBanner, { backgroundColor: tokens.colors.warningBackground, borderColor: tokens.colors.warning, borderWidth: 1, borderRadius: 14, padding: 12 }]}>
<View style={styles.rowCenter}>
<Clock size={16} color={tokens.colors.warning} />
<View style={{ marginLeft: 10 }}>
<Text variant="InputLabel" color="warning">
Snoozed: {snoozedBanner.alarmTitle}
</Text>
<Text variant="HelperText" color="warning">
Ringing again in {Math.floor(snoozedBanner.secondsLeft / 60)}m {snoozedBanner.secondsLeft % 60}s
</Text>
</View>
</View>
<SSDSButton onPress={() => setSnoozedBanner(null)} size="small" variant="text">Dismiss</SSDSButton>
</View>
)}
{/* Hero Status Card */}
<View style={[styles.gCard, { backgroundColor: G.surface, borderColor: G.border }]}>
{nextAlarm && nextFmt ? (
<View style={styles.rowBetweenStart}>
  <Pressable onPress={() => openEditAlarm(nextAlarm)} style={styles.flexShrink1}>
    <View style={styles.activeBadge}>
      <View style={styles.activeDot} />
      <Text style={styles.activeBadgeText}>
        {activeAlarms.length} Active Alarm{activeAlarms.length > 1 ? 's' : ''}
      </Text>
    </View>
    <View style={styles.heroTimeRow}>
      <Text style={[styles.heroTimeNum, { color: G.text }]}>{nextFmt.timeStr}</Text>
      {!!nextFmt.period && <Text style={[styles.heroTimePeriod, { color: G.textSecondary }]}>{nextFmt.period}</Text>}
    </View>
    <Text style={[styles.heroNextText, { color: G.textMuted }]}>
      Next: {formatAlarmOccurrenceLabel(nextAlarm, now) ?? getCategoryMeta(nextAlarm.category, tokens.colors).label} · {formatRepeatLabel(nextAlarm.days, nextAlarm.specificDate)}
    </Text>
  </Pressable>
  <TouchableOpacity
    activeOpacity={0.85}
    onPress={() => openCreateAlarm()}
    style={[styles.primaryBtn, { backgroundColor: G.accentPrimary }]}
  >
    <Text style={[styles.primaryBtnText, { color: G.accentPrimaryText }]}>Add Alarm</Text>
  </TouchableOpacity>
</View>
) : (
<View style={styles.heroEmptyCenter}>
  <View style={styles.mb8}>
    <AlarmClock size={28} color={G.textSecondary} />
  </View>
  <Text style={[styles.heroTitle, { color: G.text }]}>No Active Alarms</Text>
  <Text style={[styles.heroSubtitle, { color: G.textMuted }]}>Enable an alarm or create a new smart schedule.</Text>
  <View style={styles.heroAddRow}>
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => openCreateAlarm()}
      style={[styles.primaryBtn, { backgroundColor: G.accentPrimary }]}
    >
      <Text style={[styles.primaryBtnText, { color: G.accentPrimaryText }]}>Add Alarm</Text>
    </TouchableOpacity>
  </View>
</View>
)}
</View>
{/* Section Header */}
<View style={styles.sectionHeaderRow}>
<Text style={[styles.sectionHeaderTitle, { color: G.text }]}>All Alarms ({alarms.length})</Text>
<View style={styles.rowGap12}>
<TouchableOpacity activeOpacity={0.7} onPress={() => toggleAllAlarms(true)}>
  <Text style={[styles.bulkActionText, { color: G.textSecondary }]}>Enable All</Text>
</TouchableOpacity>
<TouchableOpacity activeOpacity={0.7} onPress={() => toggleAllAlarms(false)}>
  <Text style={[styles.bulkActionText, { color: G.textSecondary }]}>Disable All</Text>
</TouchableOpacity>
</View>
</View>
{/* 4-Column Category Filter Strip */}
<View style={[styles.segmentedBar4, { backgroundColor: G.segmentedBg }]}>
{filterOptions.map((opt) => {
  const active = dashboardCategory === opt.value;
  return (
    <TouchableOpacity
      key={opt.value}
      activeOpacity={0.8}
      onPress={() => setDashboardCategory(opt.value)}
      style={[styles.segmentedItem, active && [styles.segmentedItemActive, { backgroundColor: G.segmentedActiveBg }]]}
    >
      <Text style={[styles.segmentedText, { color: active ? G.text : G.textSecondary }]} numberOfLines={1}>
        {opt.label}
      </Text>
    </TouchableOpacity>
  );
})}
</View>
{/* Alarm List or Empty State */}
{filteredAlarms.length === 0 ? (
<View style={[styles.emptyDashedCard, { backgroundColor: G.surface, borderColor: G.borderStrong }]}>
  <Text style={[styles.emptyDashedTitle, { color: G.textSecondary }]}>
    No alarms in this category
  </Text>
  <TouchableOpacity activeOpacity={0.7} onPress={() => openCreateAlarm()}>
    <Text style={[styles.emptyDashedLink, { color: P.secondary }]}>Create one now</Text>
  </TouchableOpacity>
</View>
) : (
<View style={styles.listGap10}>
{filteredAlarms.map((alarm) => {
const { timeStr, period } = formatAlarmTime(alarm.hour, alarm.minute, settings.use24h);
const cat = getCategoryMeta(alarm.category, tokens.colors);
const CatIcon = cat.icon;
const occurrenceLabel = alarm.enabled && !alarm.skippedOnce
  ? formatAlarmOccurrenceLabel(alarm, now)
  : null;
const isActive = alarm.enabled && !alarm.skippedOnce;
return (
<Pressable
  key={alarm.id}
  onPress={() => openEditAlarm(alarm)}
  accessibilityRole="button"
  accessibilityLabel={`Edit ${alarm.title}`}
  style={[
    styles.alarmCard,
    isActive
      ? { backgroundColor: G.surface, borderColor: G.borderStrong }
      : { backgroundColor: G.surfaceDisabled, borderColor: G.border },
  ]}
>
<View style={styles.rowBetweenCenter}>
  <View style={styles.badgeWrapRow}>
    <View style={[styles.catBadge, { backgroundColor: isActive ? G.surfaceAlt : G.surface }]}>
      <CatIcon size={12} color={isActive ? G.textSecondary : G.textMuted} />
      <Text style={[styles.catBadgeText, { color: isActive ? G.textSecondary : G.textMuted }]}>{cat.label}</Text>
    </View>
    {alarm.heavySleeper && (
      <View style={[styles.missionBadge, darkMode && { backgroundColor: P.roseSoft }]}>
        <Zap size={11} color="#e11d48" />
        <Text style={styles.missionBadgeText}>Mission</Text>
      </View>
    )}
    {alarm.smartWakeup && (
      <View style={[styles.miniBadge, { backgroundColor: tokens.colors.warningBackground }]}>
        <Sun size={11} color={tokens.colors.warning} />
        <Text style={[styles.miniBadgeText, { color: tokens.colors.warning }]}>Smart {alarm.smartWindow}m</Text>
      </View>
    )}
    {alarm.sharedWithFriends && (
      <View style={[styles.miniBadge, { backgroundColor: tokens.colors.infoBackground }]}>
        <Users size={11} color={tokens.colors.info} />
        <Text style={[styles.miniBadgeText, { color: tokens.colors.info }]}>Squad</Text>
      </View>
    )}
    {alarm.skippedOnce && (
      <View style={[styles.miniBadge, { backgroundColor: G.surfaceAlt }]}>
        <Text style={[styles.miniBadgeText, { color: G.textSecondary }]}>Skipped Next</Text>
      </View>
    )}
  </View>
  <View style={styles.rowGap6}>
    <CustomToggle
      value={alarm.enabled}
      onChange={() => toggleAlarmEnabled(alarm.id)}
      activeColor={G.accentPrimary}
      dark={darkMode}
    />
    <TouchableOpacity
      activeOpacity={0.7}
      accessibilityLabel={`More actions for ${alarm.title}`}
      onPress={() => {
        setOpenMenuId(alarm.id);
        setEditorModal('alarm-menu');
      }}
      style={styles.dotsBtn}
    >
      <LucideIcons.MoreVertical size={16} color={G.textMuted} />
    </TouchableOpacity>
  </View>
</View>
<View style={styles.mt8}>
  <View style={styles.alarmTimeRow}>
    <Text style={[styles.alarmTimeNum, { color: isActive ? G.text : G.textSecondary }]}>{timeStr}</Text>
    {!!period && (
      <Text style={[styles.alarmTimePeriod, { color: isActive ? G.textSecondary : G.textMuted }]}>{period}</Text>
    )}
  </View>
  <Text style={[styles.alarmRepeatText, { color: G.textMuted }]}>
    {occurrenceLabel ? `${occurrenceLabel} · ${formatRepeatLabel(alarm.days, alarm.specificDate)}` : formatRepeatLabel(alarm.days, alarm.specificDate)}
    {alarm.holidayExclusion ? ' · No holidays' : ''}
  </Text>
</View>
</Pressable>
);
})}
</View>
)}
</ScrollView>
);
};
// --- SCREEN 2: CREATE / EDIT ALARM ---
const renderEditorScreen = () => {
if (!editingAlarm) return null;
const updateField = <K extends keyof AlarmItem>(k: K, v: AlarmItem[K]) =>
  setEditingAlarm((prev) => (prev ? { ...prev, [k]: v } : prev));
const hourItems12 = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'] as const;
const hourItems24 = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const minuteItems = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));
const periodItems = ['AM', 'PM'] as const;
const selectedHourIndex = settings.use24h
  ? editingAlarm.hour
  : ((editingAlarm.hour % 12) === 0 ? 11 : (editingAlarm.hour % 12) - 1);
const selectedPeriodIndex = editingAlarm.hour >= 12 ? 1 : 0;

const sections: { label: string; onPress: () => void; testID: string }[] = [
  { label: 'Alarm Details', onPress: () => setEditorModal('alarm-details'), testID: 'alarm-editor-row-details' },
  { label: 'Repeat Schedule', onPress: () => setEditorModal('repeat-schedule'), testID: 'alarm-editor-row-repeat' },
  { label: 'Heavy Sleeper Mode', onPress: () => navigateToScreen('editor-mission'), testID: 'alarm-editor-row-mission' },
  { label: 'Sound & Vibration', onPress: () => navigateToScreen('editor-sound'), testID: 'alarm-editor-row-sound' },
  { label: 'Snooze & Smart Wake-up', onPress: () => setEditorModal('snooze-settings'), testID: 'alarm-editor-row-snooze' },
];

return (
<ScrollView
  style={styles.flex1}
  contentContainerStyle={styles.subScreenScrollContent}
  showsVerticalScrollIndicator={false}
>
{/* Interactive Time Wheel Card */}
<View style={[styles.cardCompact, { backgroundColor: G.surface, borderColor: G.border }]}>
  <View style={styles.rowBetweenCenter}>
    <Text style={[styles.microLabel, { color: G.textMuted }]}>TIME SELECTION</Text>
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={() => setSettings((s) => ({ ...s, use24h: !s.use24h }))}
      style={[styles.formatToggleBtn, { backgroundColor: G.surface, borderColor: G.borderStrong }]}
    >
      <Text style={[styles.formatToggleText, { color: G.textSecondary }]}>
        {settings.use24h ? '24-Hour' : '12-Hour'}
      </Text>
    </TouchableOpacity>
  </View>
  <View style={styles.wheelColumnsRow} testID="alarm-wheel-time-picker">
    <View
      pointerEvents="none"
      style={[
        styles.wheelSelectionBand,
        {
          backgroundColor: darkMode ? 'rgba(59, 130, 246, 0.14)' : 'rgba(241, 245, 249, 0.72)',
          borderColor: darkMode ? P.primary : '#334155',
        },
      ]}
    />
    <View style={styles.wheelColumnWrap}>
      <WheelColumn
        testID="alarm-wheel-hour"
        items={settings.use24h ? hourItems24 : hourItems12}
        selectedIndex={selectedHourIndex}
        onSelectIndex={(idx) => {
          if (settings.use24h) {
            updateField('hour', idx);
          } else {
            const hour12 = idx + 1;
            const isPm = editingAlarm.hour >= 12;
            const nextHour24 = isPm ? (hour12 % 12) + 12 : hour12 % 12;
            updateField('hour', nextHour24);
          }
        }}
        textColor={G.text}
        mutedColor={G.textFaint}
        accentColor={G.accentPrimary}
      />
    </View>
    <Text style={[styles.wheelColon, { color: G.text }]}>:</Text>
    <View style={styles.wheelColumnWrap}>
      <WheelColumn
        testID="alarm-wheel-minute"
        items={minuteItems}
        selectedIndex={editingAlarm.minute}
        onSelectIndex={(idx) => updateField('minute', idx)}
        textColor={G.text}
        mutedColor={G.textFaint}
        accentColor={G.accentPrimary}
      />
    </View>
    {!settings.use24h && (
      <View style={styles.wheelColumnWrap}>
        <WheelColumn
          testID="alarm-wheel-period"
          items={periodItems}
          selectedIndex={selectedPeriodIndex}
          onSelectIndex={(idx) => {
            if (idx === 0 && editingAlarm.hour >= 12) updateField('hour', editingAlarm.hour - 12);
            if (idx === 1 && editingAlarm.hour < 12) updateField('hour', editingAlarm.hour + 12);
          }}
          textColor={G.text}
          mutedColor={G.textFaint}
          accentColor={G.accentPrimary}
        />
      </View>
    )}
  </View>
  <Text style={[styles.wheelHint, { color: G.textFaint }]}>
    Tap or swipe up/down on numbers to adjust time
  </Text>
</View>

{/* 5 Minimal Section Rows */}
{sections.map((sec) => (
  <TouchableOpacity
    key={sec.label}
    activeOpacity={0.8}
    onPress={sec.onPress}
    testID={sec.testID}
    style={[styles.editorSectionRow, { backgroundColor: G.surface, borderColor: G.border }]}
  >
    <Text style={[styles.settingRowTitle, { color: G.text }]}>{sec.label}</Text>
    <ChevronRight size={16} color={G.textFaint} />
  </TouchableOpacity>
))}
</ScrollView>
);
};
// --- DEDICATED SUB-SCREEN: HEAVY SLEEPER MODE (NEUTRAL CARDS) ---
const renderEditorMissionScreen = () => {
if (!editingAlarm) return null;
const updateField = <K extends keyof AlarmItem>(k: K, v: AlarmItem[K]) =>
  setEditingAlarm((prev) => (prev ? { ...prev, [k]: v } : prev));
const toggleMission = (mId: MissionId) => {
  const cur = editingAlarm.missions || [];
  const exists = cur.includes(mId);
  const next = exists ? cur.filter((x) => x !== mId) : [...cur, mId];
  const finalMissions = next.length > 0 ? next : [mId];
  updateField('missions', finalMissions);
  if (!editingAlarm.allowDuplicateMissions) {
    updateField('missionCount', clampMissionCount(editingAlarm.missionCount, finalMissions, false));
  }
};
const activeCount = clampMissionCount(
  editingAlarm.missionCount,
  editingAlarm.missions,
  Boolean(editingAlarm.allowDuplicateMissions),
);
return (
<ScrollView
  style={styles.flex1}
  contentContainerStyle={styles.subScreenScrollContent}
  showsVerticalScrollIndicator={false}
>
{/* Master Toggle Card (Neutral card, zero red border) */}
<View style={[styles.cardCompact, styles.rowBetweenCenter, { backgroundColor: G.surface, borderColor: G.border }]}>
  <View style={[styles.rowGap10, styles.flexShrink1]}>
    <View style={[styles.neutralIconBox, { backgroundColor: G.surfaceAlt }]}>
      <Zap size={15} color={G.textSecondary} />
    </View>
    <View style={styles.flexShrink1}>
      <Text style={[styles.cardHeadingSm, { color: G.text }]}>Heavy Sleeper Mode</Text>
      <Text style={[styles.subText10, { color: G.textMuted }]}>Complete mission before dismissing</Text>
    </View>
  </View>
  <CustomToggle
    value={editingAlarm.heavySleeper}
    onChange={(v) => updateField('heavySleeper', v)}
    activeColor={G.accentPrimary}
    dark={darkMode}
  />
</View>

{/* Select Mission Section */}
<View style={[styles.cardCompact, styles.gap8, { backgroundColor: G.surface, borderColor: G.border }, !editingAlarm.heavySleeper && styles.dimmedSection]}>
  <Text style={[styles.microLabel, { color: G.textMuted }]}>SELECT MISSION</Text>
  {MISSION_TYPES.map((m) => {
    const Icon = m.icon;
    const sel = editingAlarm.missions.includes(m.id);
    return (
      <TouchableOpacity
        key={m.id}
        activeOpacity={0.8}
        onPress={() => {
          toggleMission(m.id);
          if (!editingAlarm.heavySleeper) updateField('heavySleeper', true);
        }}
        style={[
          styles.missionOptionCard,
          { backgroundColor: G.surface, borderColor: G.borderStrong },
          sel && { borderColor: G.selectedCardBorder, backgroundColor: G.selectedCardBg },
        ]}
      >
        <View style={[styles.rowGap10, styles.flexShrink1]}>
          <View style={[styles.neutralIconBox, { backgroundColor: sel ? G.accentPrimary : G.surfaceAlt }]}>
            <Icon size={16} color={sel ? G.accentPrimaryText : G.textSecondary} />
          </View>
          <View style={styles.flexShrink1}>
            <Text style={[styles.missionNameText, { color: G.text }]}>{m.name}</Text>
            <Text style={[styles.missionDescText, { color: G.textMuted }]}>{m.desc}</Text>
          </View>
        </View>
        <View style={[styles.missionTagPill, { backgroundColor: sel ? G.borderStrong : G.surfaceAlt }]}>
          <Text style={[styles.missionTagText, { color: sel ? G.text : G.textSecondary }]}>
            {sel ? 'Selected' : m.badge}
          </Text>
        </View>
      </TouchableOpacity>
    );
  })}
</View>

{/* Difficulty & Mission Count */}
<View style={[styles.cardCompact, styles.gap14, { backgroundColor: G.surface, borderColor: G.border }]}>
  <View>
    <Text style={[styles.fieldHeading, { color: G.text }]}>Difficulty</Text>
    <View style={[styles.segmentedBar4, { backgroundColor: G.segmentedBg }]}>
      {(['Easy', 'Medium', 'Hard', 'Expert'] as MissionDifficulty[]).map((difficulty) => {
        const active = editingAlarm.missionDifficulty === difficulty;
        return (
          <TouchableOpacity
            key={difficulty}
            activeOpacity={0.8}
            onPress={() => {
              updateField('missionDifficulty', difficulty);
              updateField('perMission', {
                ...editingAlarm.perMission,
                shakeTarget: defaultShakeTargetForDifficulty(difficulty),
                stepsTarget: defaultStepsTargetForDifficulty(difficulty),
              });
            }}
            style={[styles.segmentedItem, active && [styles.segmentedItemActive, { backgroundColor: G.segmentedActiveBg }]]}
          >
            <Text style={[styles.segmentedText, { color: active ? G.text : G.textSecondary }]}>{difficulty}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  </View>
  <View>
    <Text style={[styles.fieldHeading, { color: G.text }]}>Mission Count</Text>
    <View style={styles.grid4}>
      {[1, 2, 3, 5].map((cnt) => {
        const allowDups = Boolean(editingAlarm.allowDuplicateMissions);
        const disabled = !allowDups && cnt > editingAlarm.missions.length;
        const active = activeCount === cnt;
        return (
          <TouchableOpacity
            key={cnt}
            disabled={disabled}
            activeOpacity={0.8}
            onPress={() => updateField('missionCount', cnt)}
            style={[
              styles.countPill,
              { backgroundColor: G.selectedCardBg, borderColor: G.border },
              active && { backgroundColor: G.surfaceAlt, borderColor: G.borderStrong },
              disabled && { opacity: 0.4 },
            ]}
          >
            <Text style={[styles.countPillText, { color: active ? G.text : G.textMuted }]}>{cnt}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  </View>
</View>

{/* Mission Rules */}
<View style={[styles.cardCompact, styles.gap12, { backgroundColor: G.surface, borderColor: G.border }]}>
  <Text style={[styles.microLabel, { color: G.textMuted }]}>MISSION RULES</Text>
  <View style={styles.rowBetweenCenter}>
    <Text style={[styles.ruleText, { color: G.text }]}>Allow Duplicate Missions</Text>
    <CustomToggle
      value={Boolean(editingAlarm.allowDuplicateMissions)}
      onChange={(v) => {
        updateField('allowDuplicateMissions', v);
        if (!v) {
          updateField('missionCount', clampMissionCount(editingAlarm.missionCount, editingAlarm.missions, false));
        }
      }}
      activeColor={G.accentPrimary}
      dark={darkMode}
    />
  </View>
  <View style={[styles.dividerRowBetween, { borderTopColor: G.divider }]}>
    <Text style={[styles.ruleText, { color: G.text }]}>Randomize Missions</Text>
    <CustomToggle
      value={editingAlarm.randomMission}
      onChange={(v) => updateField('randomMission', v)}
      activeColor={G.accentPrimary}
      dark={darkMode}
    />
  </View>
  <View style={[styles.dividerRowBetween, { borderTopColor: G.divider }]}>
    <Text style={[styles.ruleText, { color: G.text }]}>Require Mission before Snooze</Text>
    <CustomToggle
      value={editingAlarm.missionBeforeSnooze}
      onChange={(v) => updateField('missionBeforeSnooze', v)}
      activeColor={G.accentPrimary}
      dark={darkMode}
    />
  </View>
</View>

{/* Retry Limit, Timeout & Per-Mission Targets */}
<View style={[styles.cardCompact, styles.gap14, { backgroundColor: G.surface, borderColor: G.border }]}>
  <View>
    <Text style={[styles.fieldHeading, { color: G.text }]}>Retry Limit</Text>
    <View style={[styles.segmentedBar4, { backgroundColor: G.segmentedBg }]}>
      {[
        { label: 'Unlim...', val: 0 },
        { label: '3', val: 3 },
        { label: '5', val: 5 },
        { label: '10', val: 10 },
      ].map((opt) => {
        const active = (editingAlarm.missionRetryLimit ?? 0) === opt.val;
        return (
          <TouchableOpacity
            key={opt.val}
            activeOpacity={0.8}
            onPress={() => updateField('missionRetryLimit', opt.val)}
            style={[styles.segmentedItem, active && [styles.segmentedItemActive, { backgroundColor: G.segmentedActiveBg }]]}
          >
            <Text style={[styles.segmentedText, { color: active ? G.text : G.textSecondary }]} numberOfLines={1}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  </View>
  <View>
    <Text style={[styles.fieldHeading, { color: G.text }]}>Mission Timeout</Text>
    <View style={[styles.segmentedBar4, { backgroundColor: G.segmentedBg }]}>
      {[
        { label: 'None', val: 0 },
        { label: '60s', val: 60 },
        { label: '120s', val: 120 },
        { label: '180s', val: 180 },
      ].map((opt) => {
        const active = (editingAlarm.missionTimeoutSeconds ?? 0) === opt.val;
        return (
          <TouchableOpacity
            key={opt.val}
            activeOpacity={0.8}
            onPress={() => updateField('missionTimeoutSeconds', opt.val)}
            style={[styles.segmentedItem, active && [styles.segmentedItemActive, { backgroundColor: G.segmentedActiveBg }]]}
          >
            <Text style={[styles.segmentedText, { color: active ? G.text : G.textSecondary }]}>{opt.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  </View>

  {editingAlarm.missions.includes('shake') && (
    <View style={[styles.stepsTargetBox, { borderColor: G.borderStrong }]}>
      <Text style={[styles.boldSlate900, { color: G.text }]}>
        Shake Target: {clampShakeTarget(editingAlarm.perMission?.shakeTarget ?? defaultShakeTargetForDifficulty(editingAlarm.missionDifficulty))}
      </Text>
      <View style={styles.rowGap6}>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => {
            const cur = clampShakeTarget(editingAlarm.perMission?.shakeTarget ?? defaultShakeTargetForDifficulty(editingAlarm.missionDifficulty));
            updateField('perMission', { ...editingAlarm.perMission, shakeTarget: clampShakeTarget(cur - 10) });
          }}
          style={[styles.outlineSmallBtn, { backgroundColor: G.surface, borderColor: G.borderStrong }]}
        >
          <Text style={[styles.outlineSmallBtnText, { color: G.textSecondary }]}>-10</Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => {
            const cur = clampShakeTarget(editingAlarm.perMission?.shakeTarget ?? defaultShakeTargetForDifficulty(editingAlarm.missionDifficulty));
            updateField('perMission', { ...editingAlarm.perMission, shakeTarget: clampShakeTarget(cur + 10) });
          }}
          style={[styles.outlineSmallBtn, { backgroundColor: G.surface, borderColor: G.borderStrong }]}
        >
          <Text style={[styles.outlineSmallBtnText, { color: G.textSecondary }]}>+10</Text>
        </TouchableOpacity>
      </View>
    </View>
  )}

  {editingAlarm.missions.includes('steps') && (
    <View style={[styles.stepsTargetBox, { borderColor: G.borderStrong }]}>
      <Text style={[styles.boldSlate900, { color: G.text }]}>
        Steps Target: {clampStepsTarget(editingAlarm.perMission?.stepsTarget ?? defaultStepsTargetForDifficulty(editingAlarm.missionDifficulty))}
      </Text>
      <View style={styles.rowGap6}>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => {
            const cur = clampStepsTarget(editingAlarm.perMission?.stepsTarget ?? defaultStepsTargetForDifficulty(editingAlarm.missionDifficulty));
            updateField('perMission', { ...editingAlarm.perMission, stepsTarget: clampStepsTarget(cur - 5) });
          }}
          style={[styles.outlineSmallBtn, { backgroundColor: G.surface, borderColor: G.borderStrong }]}
        >
          <Text style={[styles.outlineSmallBtnText, { color: G.textSecondary }]}>-5</Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => {
            const cur = clampStepsTarget(editingAlarm.perMission?.stepsTarget ?? defaultStepsTargetForDifficulty(editingAlarm.missionDifficulty));
            updateField('perMission', { ...editingAlarm.perMission, stepsTarget: clampStepsTarget(cur + 5) });
          }}
          style={[styles.outlineSmallBtn, { backgroundColor: G.surface, borderColor: G.borderStrong }]}
        >
          <Text style={[styles.outlineSmallBtnText, { color: G.textSecondary }]}>+5</Text>
        </TouchableOpacity>
      </View>
    </View>
  )}

  {editingAlarm.missions.includes('qr') && (
    <View style={[styles.gap8, { borderRadius: 12, borderWidth: 1, borderColor: G.borderStrong, padding: 12, backgroundColor: G.selectedCardBg }]}>
      <View style={styles.rowBetweenCenter}>
        <Text style={[styles.boldSlate900, { color: G.text }]}>Registered QR / Barcode</Text>
        <Text style={{ fontSize: 11, fontWeight: '700', color: editingAlarm.perMission?.registeredQrCode ? P.teal : G.textFaint }}>
          {editingAlarm.perMission?.registeredQrCode ? 'Registered' : 'Not registered'}
        </Text>
      </View>
      {editingAlarm.perMission?.registeredQrCode ? (
        <View style={{ backgroundColor: G.surface, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: G.border }}>
          <Text style={{ fontSize: 10, fontWeight: '700', color: G.textSecondary }}>
            Format: {editingAlarm.perMission.registeredQrFormat || 'QR_CODE'}
          </Text>
          <Text numberOfLines={2} style={{ fontSize: 12, fontWeight: '700', color: G.text, marginTop: 2 }}>
            {editingAlarm.perMission.registeredQrCode}
          </Text>
        </View>
      ) : (
        <Text style={[styles.subText10, { color: G.textMuted }]}>
          Scan a QR code or barcode before saving so only that code can dismiss this alarm.
        </Text>
      )}
      <SSDSButton
        disabled={missionSetupBusy}
        testID="alarm-editor-qr-scan"
        onPress={async () => {
          setMissionSetupBusy(true);
          try {
            const targetId = editingAlarm.id || `alm-${Date.now()}`;
            const res = await captureNativeBarcode();
            if (res.ok) {
              setEditingAlarm((prev) => (
                prev
                  ? {
                      ...prev,
                      id: prev.id || targetId,
                      perMission: {
                        ...prev.perMission,
                        registeredQrCode: res.code,
                        registeredQrFormat: res.format,
                      },
                    }
                  : prev
              ));
              showToast(`Registered ${res.format}: ${res.code}`);
            } else {
              showToast(formatMissionFailure(res.reason));
            }
          } finally {
            setMissionSetupBusy(false);
          }
        }}
        size="small"
        variant="primary"
        fullWidth
      >
        {missionSetupBusy ? 'Scanning...' : editingAlarm.perMission?.registeredQrCode ? 'Replace QR / Barcode' : 'Scan & Register QR / Barcode'}
      </SSDSButton>
      {!!editingAlarm.perMission?.registeredQrCode && (
        <SSDSButton
          disabled={missionSetupBusy}
          testID="alarm-editor-qr-remove"
          onPress={() => {
            setEditingAlarm((prev) => (
              prev
                ? {
                    ...prev,
                    perMission: {
                      ...prev.perMission,
                      registeredQrCode: '',
                      registeredQrFormat: undefined,
                    },
                  }
                : prev
            ));
            showToast('Registered QR / Barcode removed');
          }}
          size="small"
          variant="outline"
          fullWidth
        >
          Remove
        </SSDSButton>
      )}
    </View>
  )}

  {editingAlarm.missions.includes('photo') && (
    <View style={[styles.gap8, { borderRadius: 12, borderWidth: 1, borderColor: G.borderStrong, padding: 12, backgroundColor: G.selectedCardBg }]}>
      <View style={styles.rowBetweenCenter}>
        <Text style={[styles.boldSlate900, { color: G.text }]}>Reference Photo</Text>
        <Text style={{ fontSize: 11, fontWeight: '700', color: editingAlarm.perMission?.referencePhotoUri ? P.teal : G.textFaint }}>
          {editingAlarm.perMission?.referencePhotoUri ? 'Registered' : 'Not registered'}
        </Text>
      </View>
      {editingAlarm.perMission?.referencePhotoUri ? (
        <Image
          source={{ uri: editingAlarm.perMission.referencePhotoUri }}
          style={{ width: '100%', height: 120, borderRadius: 10, backgroundColor: G.surface }}
          resizeMode="cover"
          testID="alarm-editor-photo-preview"
        />
      ) : (
        <Text style={[styles.subText10, { color: G.textMuted }]}>
          Capture a reference photo of a location or object before scheduling this alarm.
        </Text>
      )}
      <SSDSButton
        disabled={missionSetupBusy}
        testID="alarm-editor-photo-capture"
        onPress={async () => {
          setMissionSetupBusy(true);
          try {
            const targetId = editingAlarm.id || `alm-${Date.now()}`;
            if (!editingAlarm.id) updateField('id', targetId);
            const res = await captureNativeReferencePhoto(targetId);
            if (res.ok) {
              setEditingAlarm((prev) => (
                prev
                  ? {
                      ...prev,
                      id: prev.id || targetId,
                      perMission: {
                        ...prev.perMission,
                        referencePhotoUri: res.referenceUri,
                      },
                    }
                  : prev
              ));
              showToast('Reference photo saved');
            } else {
              showToast(formatMissionFailure(res.reason));
            }
          } finally {
            setMissionSetupBusy(false);
          }
        }}
        size="small"
        variant="primary"
        fullWidth
      >
        {missionSetupBusy ? 'Opening Camera...' : editingAlarm.perMission?.referencePhotoUri ? 'Replace Photo' : 'Capture Reference Photo'}
      </SSDSButton>
      {!!editingAlarm.perMission?.referencePhotoUri && (
        <SSDSButton
          disabled={missionSetupBusy}
          testID="alarm-editor-photo-remove"
          onPress={() => {
            const alarmIdToDelete = editingAlarm.id;
            if (alarmIdToDelete) {
              void deleteNativeReferencePhoto(alarmIdToDelete).catch(() => {});
            }
            setEditingAlarm((prev) => (
              prev
                ? {
                    ...prev,
                    perMission: {
                      ...prev.perMission,
                      referencePhotoUri: undefined,
                    },
                  }
                : prev
            ));
            showToast('Reference photo removed');
          }}
          size="small"
          variant="outline"
          fullWidth
        >
          Remove
        </SSDSButton>
      )}
      <View style={[styles.segmentedBar4, { backgroundColor: G.segmentedBg }]}>
        {[50, 65, 75, 85].map((pct) => {
          const currentPct = clampPhotoThreshold(
            editingAlarm.perMission?.photoSimilarityThreshold ?? DEFAULT_PHOTO_SIMILARITY_THRESHOLD,
          );
          const active = currentPct === pct;
          return (
            <TouchableOpacity
              key={pct}
              activeOpacity={0.8}
              onPress={() => updateField('perMission', { ...editingAlarm.perMission, photoSimilarityThreshold: pct })}
              style={[styles.segmentedItem, active && [styles.segmentedItemActive, { backgroundColor: G.segmentedActiveBg }]]}
            >
              <Text style={[styles.segmentedText, { color: active ? G.text : G.textSecondary }]}>{pct}%</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  )}
</View>
</ScrollView>
);
};

// --- DEDICATED SUB-SCREEN: SOUND & VIBRATION ---
const renderEditorSoundScreen = () => {
if (!editingAlarm) return null;
const updateField = <K extends keyof AlarmItem>(k: K, v: AlarmItem[K]) =>
  setEditingAlarm((prev) => (prev ? { ...prev, [k]: v } : prev));
const filteredSounds = SOUND_LIBRARY.filter((s) =>
  soundFilterCat === 'All' ? true : s.category === soundFilterCat
);
const isSystemRingtoneSelected = Boolean(
  editingAlarm.soundUri ||
  editingAlarm.ringtoneUri ||
  editingAlarm.soundId.startsWith('sys-') ||
  editingAlarm.soundId.startsWith('system:')
);
const selectedSystemLabel = editingAlarm.ringtoneTitle || editingAlarm.soundTitle || 'System Ringtone';

return (
<ScrollView
  style={styles.flex1}
  contentContainerStyle={styles.subScreenScrollContent}
  showsVerticalScrollIndicator={false}
>
{/* App Alarm Sounds */}
<View style={[styles.cardCompact, styles.gap12, { backgroundColor: G.surface, borderColor: G.border }]}>
  <Text style={[styles.microLabel, { color: G.textMuted }]}>APP ALARM SOUNDS</Text>
  <View style={[styles.scrollFilterOuter, { backgroundColor: G.segmentedBg }]}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowGap4}>
      {SOUND_CATEGORIES.map((cat) => {
        const active = soundFilterCat === cat;
        return (
          <TouchableOpacity
            key={cat}
            activeOpacity={0.8}
            onPress={() => setSoundFilterCat(cat)}
            style={[styles.scrollFilterBtn, active && [styles.segmentedItemActive, { backgroundColor: G.segmentedActiveBg }]]}
          >
            <Text style={[styles.segmentedText, { color: active ? G.text : G.textSecondary }]}>{cat}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  </View>
  <View style={styles.soundCardsGrid}>
    {filteredSounds.map((s) => {
      const selected = !isSystemRingtoneSelected && editingAlarm.soundId === s.id;
      const playing = previewSoundId === s.id;
      return (
        <Pressable
          key={s.id}
          onPress={() => {
            setEditingAlarm((prev) => (prev ? {
              ...prev,
              soundId: s.id,
              soundTitle: s.name,
              soundUri: '',
              ringtoneTitle: '',
              ringtoneUri: '',
            } : prev));
          }}
          testID={`alarm-sound-card-${s.id}`}
          style={[
            styles.soundCardGridItem,
            { backgroundColor: G.surface, borderColor: G.borderStrong },
            selected && { borderColor: G.selectedCardBorder, backgroundColor: G.selectedCardBg },
          ]}
        >
          <View style={styles.rowBetweenCenter}>
            <Music size={15} color={selected ? G.accentPrimary : G.textSecondary} />
            <TouchableOpacity
              activeOpacity={0.8}
              accessibilityLabel={playing ? `Pause ${s.name}` : `Play ${s.name}`}
              onPress={() => toggleSoundPreview(s.id, undefined, s.name)}
              style={[
                styles.playCircleBtn,
                { backgroundColor: playing ? G.accentPrimary : G.surfaceAlt },
              ]}
            >
              {playing ? (
                <LucideIcons.Square size={10} color={G.accentPrimaryText} fill={G.accentPrimaryText} />
              ) : (
                <LucideIcons.Play size={11} color={G.textSecondary} />
              )}
            </TouchableOpacity>
          </View>
          <Text style={[styles.soundCardTitle, { color: G.text }]} numberOfLines={1}>{s.name}</Text>
          <Text style={[styles.soundCardSub, { color: G.textMuted }]} numberOfLines={1}>
            {s.category} · {s.duration}
          </Text>
        </Pressable>
      );
    })}
  </View>
</View>

{/* System Ringtones (Phone Settings Built-in Ringtones — NO file picker) */}
<View style={[styles.cardCompact, styles.gap10, { backgroundColor: G.surface, borderColor: G.border }]}>
  <View>
    <Text style={[styles.microLabel, { color: G.textMuted }]}>SYSTEM RINGTONES</Text>
    <Text style={[styles.subText10, { color: G.textMuted }]}>Use built-in ringtones from mobile Settings</Text>
  </View>
  <TouchableOpacity
    activeOpacity={0.8}
    onPress={() => void handleOpenSystemRingtones()}
    testID="alarm-system-ringtones-row"
    style={[
      styles.systemRingtoneRow,
      { backgroundColor: G.surface, borderColor: G.borderStrong },
      isSystemRingtoneSelected && { borderColor: G.selectedCardBorder, backgroundColor: G.selectedCardBg },
    ]}
  >
    <View style={[styles.rowGap10, styles.flexShrink1]}>
      <View
        style={[
          styles.neutralIconBox,
          { backgroundColor: isSystemRingtoneSelected ? G.accentPrimary : G.surfaceAlt },
        ]}
      >
        <Smartphone
          size={16}
          color={isSystemRingtoneSelected ? G.accentPrimaryText : G.textSecondary}
        />
      </View>
      <View style={styles.flexShrink1}>
        <Text style={[styles.cardHeadingXs, { color: G.text }]}>Phone System Ringtones</Text>
        <Text
          style={[
            styles.subText11,
            { color: isSystemRingtoneSelected ? '#047857' : G.textMuted, fontWeight: isSystemRingtoneSelected ? '600' : '400' },
          ]}
          numberOfLines={1}
        >
          {isSystemRingtoneSelected ? selectedSystemLabel : 'Tap to choose from phone settings'}
        </Text>
      </View>
    </View>
    <ChevronRight size={16} color={G.textFaint} />
  </TouchableOpacity>
</View>

{/* Volume & Vibration */}
<View style={[styles.cardCompact, styles.gap14, { backgroundColor: G.surface, borderColor: G.border }]}>
  <Text style={[styles.microLabel, { color: G.textMuted }]}>VOLUME & VIBRATION</Text>
  <View>
    <View style={[styles.rowBetweenCenter, styles.mb8]}>
      <Text style={[styles.ruleText, { color: G.text }]}>Alarm Volume:</Text>
      <Text style={[styles.boldSlate900, { color: G.text }]}>{editingAlarm.volume}%</Text>
    </View>
    <CompactVolumeSlider
      value={editingAlarm.volume}
      onChange={(volume) => updateField('volume', volume)}
      accentColor={G.accentPrimary}
      trackBg={G.borderStrong}
    />
  </View>
  <View style={styles.gap12}>
    <View style={styles.rowBetweenCenter}>
      <Text style={[styles.ruleText, { color: G.text }]}>Gradual Volume Increase</Text>
      <CustomToggle
        value={editingAlarm.gradualVolume}
        onChange={(v) => updateField('gradualVolume', v)}
        activeColor={G.accentPrimary}
        dark={darkMode}
      />
    </View>
    <View style={[styles.dividerRowBetween, { borderTopColor: G.divider }]}>
      <Text style={[styles.ruleText, { color: G.text }]}>Vibration</Text>
      <CustomToggle
        value={editingAlarm.vibration}
        onChange={(v) => updateField('vibration', v)}
        activeColor={G.accentPrimary}
        dark={darkMode}
      />
    </View>
    {editingAlarm.vibration && (
      <View style={[styles.segmentedBar4, { backgroundColor: G.segmentedBg }]}>
        {(['Pulse', 'Escalating', 'Strong'] as const).map((pattern) => {
          const active = editingAlarm.vibrationPattern === pattern;
          return (
            <TouchableOpacity
              key={pattern}
              activeOpacity={0.8}
              onPress={() => updateField('vibrationPattern', pattern)}
              style={[styles.segmentedItem, active && [styles.segmentedItemActive, { backgroundColor: G.segmentedActiveBg }]]}
            >
              <Text style={[styles.segmentedText, { color: active ? G.text : G.textSecondary }]}>{pattern}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    )}
  </View>
</View>
</ScrollView>
);
};

// --- INTERACTIVE BOTTOM-SHEET POPUPS (ALARM DETAILS, REPEAT, SNOOZE, RINGTONES, MENU) ---
const renderEditorModals = () => {
const actionMenuAlarm = openMenuId ? alarms.find((a) => a.id === openMenuId) ?? null : null;
const closeEditorModal = () => {
  if (editorModal === 'system-ringtones') stopSoundPreview();
  setEditorModal(null);
};

let modalTitle = '';
let modalBody: React.ReactNode = null;

if (editorModal === 'alarm-details' && editingAlarm) {
  modalTitle = 'Alarm Details';
  const currentCoreCat = normalizeAlarmCategory(editingAlarm.category);
  modalBody = (
    <View style={styles.gap14}>
      <View>
        <Text style={[styles.modalFieldLabel, { color: G.textSecondary }]}>ALARM LABEL</Text>
        <TextInput
          value={editingAlarm.title}
          onChangeText={(val) => setEditingAlarm((prev) => (prev ? { ...prev, title: val } : prev))}
          placeholder="e.g. Morning Study"
          placeholderTextColor={G.textFaint}
          style={[styles.modalInput, { color: G.text, borderColor: G.borderStrong, backgroundColor: G.surface }]}
        />
      </View>
      <View>
        <Text style={[styles.modalFieldLabel, { color: G.textSecondary }]}>SELECT CATEGORY</Text>
        <View style={styles.gap6}>
          {ALARM_CATEGORIES.map((category) => {
            const c = getCategoryMeta(category.id, tokens.colors);
            const Icon = c.icon;
            const sel = currentCoreCat === category.id;
            return (
              <TouchableOpacity
                key={c.id}
                activeOpacity={0.8}
                onPress={() => setEditingAlarm((prev) => (prev ? { ...prev, category: c.id } : prev))}
                style={[
                  styles.modalOptionRow,
                  { backgroundColor: G.surface, borderColor: G.borderStrong },
                  sel && { borderColor: G.selectedCardBorder, backgroundColor: G.selectedCardBg },
                ]}
              >
                <View style={styles.rowGap10}>
                  <View style={[styles.smallIconBox, { backgroundColor: G.surfaceAlt }]}>
                    <Icon size={14} color={G.textSecondary} />
                  </View>
                  <Text style={[styles.settingRowTitle, { color: G.text }]}>{c.label}</Text>
                </View>
                {sel && <LucideIcons.Check size={15} color={G.text} />}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={closeEditorModal}
        style={[styles.modalPrimaryBtn, { backgroundColor: G.accentPrimary }]}
      >
        <Text style={[styles.modalPrimaryBtnText, { color: G.accentPrimaryText }]}>Done</Text>
      </TouchableOpacity>
    </View>
  );
} else if (editorModal === 'repeat-schedule' && editingAlarm) {
  modalTitle = 'Repeat Schedule';
  const toggleDay = (d: string) => {
    setEditingAlarm((prev) => {
      if (!prev) return prev;
      const exists = prev.days.includes(d);
      const nextDays = exists ? prev.days.filter((x) => x !== d) : DAYS_LIST.filter((x) => x === d || prev.days.includes(x));
      return { ...prev, days: nextDays, specificDate: '' };
    });
  };
  modalBody = (
    <View style={styles.gap14}>
      <View style={styles.daysGrid7}>
        {DAYS_LIST.map((d) => {
          const active = !editingAlarm.specificDate && editingAlarm.days.includes(d);
          return (
            <TouchableOpacity
              key={d}
              activeOpacity={0.8}
              onPress={() => toggleDay(d)}
              accessibilityLabel={`${d}, ${active ? 'selected' : 'not selected'}`}
              style={[
                styles.dayPill,
                { backgroundColor: G.surface, borderColor: G.borderStrong },
                active && { backgroundColor: G.accentPrimary, borderColor: G.accentPrimary },
              ]}
            >
              <Text style={[styles.dayPillText, { color: active ? G.accentPrimaryText : G.textSecondary }]}>
                {d.slice(0, 2)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <View style={styles.presetWrapRow}>
        {[
          { label: 'Once', days: [] },
          { label: 'Every day', days: [...DAYS_LIST] },
          { label: 'Weekdays', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] },
          { label: 'Weekends', days: ['Sat', 'Sun'] },
        ].map((p) => {
          const selected =
            !editingAlarm.specificDate &&
            editingAlarm.days.length === p.days.length &&
            p.days.every((day) => editingAlarm.days.includes(day));
          return (
            <TouchableOpacity
              key={p.label}
              activeOpacity={0.8}
              onPress={() => setEditingAlarm((prev) => (prev ? { ...prev, days: p.days, specificDate: '' } : prev))}
              style={[
                styles.presetPill,
                { backgroundColor: G.surface, borderColor: G.borderStrong },
                selected && { backgroundColor: G.surfaceAlt, borderColor: G.borderStrong },
              ]}
            >
              <Text style={[styles.presetPillText, { color: selected ? G.text : G.textSecondary }]}>{p.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <View style={[styles.dividerRowBetween, { borderTopColor: G.divider }]}>
        <Text style={[styles.settingRowTitle, { color: G.text }]}>Specific Date</Text>
        <View style={styles.rowGap6}>
          {!!editingAlarm.specificDate && (
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => setEditingAlarm((prev) => (prev ? { ...prev, specificDate: '' } : prev))}
              style={[styles.outlineSmallBtn, { backgroundColor: G.surface, borderColor: G.borderStrong }]}
            >
              <Text style={[styles.outlineSmallBtnText, { color: G.textMuted }]}>Clear</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setShowSpecificDatePicker(true)}
            accessibilityLabel="Select specific date"
            testID="alarm-specific-date-field"
            style={[styles.dateInputSmall, { borderColor: G.borderStrong, backgroundColor: G.surface }]}
          >
            <Text style={{ fontSize: 11.5, color: editingAlarm.specificDate ? G.text : G.textFaint, fontWeight: '600' }}>
              {editingAlarm.specificDate || 'Select date'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
      <View style={styles.rowBetweenCenter}>
        <Text style={[styles.settingRowTitle, { color: G.text }]}>Skip Public Holidays</Text>
        <CustomToggle
          value={editingAlarm.holidayExclusion}
          onChange={(v) => setEditingAlarm((prev) => (prev ? { ...prev, holidayExclusion: v } : prev))}
          activeColor={G.accentPrimary}
          dark={darkMode}
        />
      </View>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={closeEditorModal}
        style={[styles.modalPrimaryBtn, { backgroundColor: G.accentPrimary }]}
      >
        <Text style={[styles.modalPrimaryBtnText, { color: G.accentPrimaryText }]}>Done</Text>
      </TouchableOpacity>
    </View>
  );
} else if (editorModal === 'snooze-settings' && editingAlarm) {
  modalTitle = 'Snooze & Smart Wake-up';
  const updateField = <K extends keyof AlarmItem>(k: K, v: AlarmItem[K]) =>
    setEditingAlarm((prev) => (prev ? { ...prev, [k]: v } : prev));
  modalBody = (
    <View style={styles.gap14}>
      <View style={styles.rowBetweenCenter}>
        <Text style={[styles.settingRowTitle, { color: G.text }]}>Enable Snooze</Text>
        <CustomToggle
          value={editingAlarm.snoozeEnabled}
          onChange={(v) => updateField('snoozeEnabled', v)}
          activeColor={G.accentPrimary}
          dark={darkMode}
        />
      </View>
      <View
        pointerEvents={editingAlarm.snoozeEnabled ? 'auto' : 'none'}
        style={[styles.segmentedBar4, { backgroundColor: G.segmentedBg }, !editingAlarm.snoozeEnabled && styles.dimmedHalf]}
      >
        {[5, 10, 15, 20].map((minutes) => {
          const active = editingAlarm.snoozeDuration === minutes;
          return (
            <TouchableOpacity
              key={minutes}
              activeOpacity={0.8}
              onPress={() => updateField('snoozeDuration', minutes)}
              style={[styles.segmentedItem, active && [styles.segmentedItemActive, { backgroundColor: G.segmentedActiveBg }]]}
            >
              <Text style={[styles.segmentedText, { color: active ? G.text : G.textSecondary }]}>{minutes}m</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <View style={[styles.dividerTopBlock, styles.gap12, { borderTopColor: G.divider }]}>
        <View style={styles.rowBetweenCenter}>
          <View style={styles.flexShrink1}>
            <Text style={[styles.boldSlate900, { color: G.text }]}>Smart Wake-up Window</Text>
            <Text style={[styles.subText10, { color: G.textMuted }]}>Gentle sunrise simulation before target time</Text>
          </View>
          <CustomToggle
            value={editingAlarm.smartWakeup}
            onChange={(v) => updateField('smartWakeup', v)}
            activeColor={G.accentPrimary}
            dark={darkMode}
          />
        </View>
        {editingAlarm.smartWakeup && (
          <View style={[styles.segmentedBar4, { backgroundColor: G.segmentedBg }]}>
            {[15, 20, 30].map((minutes) => {
              const active = editingAlarm.smartWindow === minutes;
              return (
                <TouchableOpacity
                  key={minutes}
                  activeOpacity={0.8}
                  onPress={() => updateField('smartWindow', minutes)}
                  style={[styles.segmentedItem, active && [styles.segmentedItemActive, { backgroundColor: G.segmentedActiveBg }]]}
                >
                  <Text style={[styles.segmentedText, { color: active ? G.text : G.textSecondary }]}>{minutes} min</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
        <View style={styles.rowBetweenCenter}>
          <Text style={[styles.ruleText, { color: G.text }]}>Spoken Alarm Message</Text>
          <CustomToggle
            value={editingAlarm.spokenMessage}
            onChange={(v) => updateField('spokenMessage', v)}
            activeColor={G.accentPrimary}
            dark={darkMode}
          />
        </View>
        <View style={styles.rowBetweenCenter}>
          <Text style={[styles.ruleText, { color: G.text }]}>Flash Notification Alert</Text>
          <CustomToggle
            value={editingAlarm.flashAlert}
            onChange={(v) => updateField('flashAlert', v)}
            activeColor={G.accentPrimary}
            dark={darkMode}
          />
        </View>
        <View style={styles.rowBetweenCenter}>
          <Text style={[styles.ruleText, { color: G.text }]}>Anti-Snooze Protection</Text>
          <CustomToggle
            value={editingAlarm.antiSnooze}
            onChange={(v) => updateField('antiSnooze', v)}
            activeColor={G.accentPrimary}
            dark={darkMode}
          />
        </View>
        <View style={[styles.dividerRowBetween, { borderTopColor: G.divider }]}>
          <View style={styles.flexShrink1}>
            <Text style={[styles.boldSlate900, { color: G.text }]}>Wake Up Together (Friends)</Text>
            <Text style={[styles.subText10, { color: G.textMuted }]}>Sync alarm status & allow nudges from buddies</Text>
          </View>
          <CustomToggle
            value={Boolean(editingAlarm.sharedWithFriends)}
            onChange={(v) => updateField('sharedWithFriends', v)}
            activeColor={G.accentPrimary}
            dark={darkMode}
          />
        </View>
      </View>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={closeEditorModal}
        style={[styles.modalPrimaryBtn, { backgroundColor: G.accentPrimary }]}
      >
        <Text style={[styles.modalPrimaryBtnText, { color: G.accentPrimaryText }]}>Done</Text>
      </TouchableOpacity>
    </View>
  );
} else if (editorModal === 'system-ringtones' && editingAlarm) {
  modalTitle = 'System Ringtones';
  const currentSoundId = editingAlarm.soundId;
  modalBody = (
    <View style={styles.gap10}>
      <View style={styles.rowBetweenCenter}>
        <Text style={[styles.microLabelMuted, { color: G.textFaint }]}>SYSTEM RINGTONES (PHONE SETTINGS)</Text>
        <Text style={[styles.subText10, { color: G.textMuted }]}>Tap to preview</Text>
      </View>
      <View style={[styles.systemRingtoneListBox, { backgroundColor: G.surface, borderColor: G.border }]}>
        {systemRingtones.map((ring, idx) => {
          const selected = currentSoundId === ring.id || (Boolean(ring.uri) && editingAlarm.soundUri === ring.uri);
          return (
            <TouchableOpacity
              key={ring.id}
              activeOpacity={0.8}
              onPress={() => {
                setEditingAlarm((prev) => (prev ? {
                  ...prev,
                  soundId: ring.id,
                  soundTitle: ring.title,
                  ringtoneTitle: ring.title,
                  soundUri: ring.uri,
                  ringtoneUri: ring.uri,
                } : prev));
                toggleSoundPreview(ring.id, ring.uri, ring.title);
              }}
              style={[
                styles.systemRingtoneListRow,
                idx > 0 && { borderTopWidth: 1, borderTopColor: G.divider },
                selected && { backgroundColor: G.surfaceAlt },
              ]}
            >
              <View style={styles.rowGap8}>
                <Text style={[styles.ringtoneNameText, { color: G.text }]}>{ring.title}</Text>
                {!!ring.badge && (
                  <View style={[styles.badge3d, { backgroundColor: G.surfaceAlt }]}>
                    <Text style={[styles.badge3dText, { color: G.textSecondary }]}>{ring.badge}</Text>
                  </View>
                )}
              </View>
              <View style={[styles.radioOuter, { borderColor: G.borderStrong, backgroundColor: G.surface }, selected && styles.radioOuterSelected]}>
                {selected && <View style={styles.radioInnerDot} />}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={closeEditorModal}
        style={[styles.modalPrimaryBtn, { backgroundColor: G.accentPrimary }]}
      >
        <Text style={[styles.modalPrimaryBtnText, { color: G.accentPrimaryText }]}>Done</Text>
      </TouchableOpacity>
    </View>
  );
} else if (editorModal === 'alarm-menu' && actionMenuAlarm) {
  modalTitle = 'Alarm Options';
  modalBody = (
    <View style={styles.gap4}>
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => {
          closeEditorModal();
          triggerAlarmRinging(actionMenuAlarm);
        }}
        style={styles.menuActionRow}
      >
        <LucideIcons.Play size={15} color={G.text} />
        <Text style={[styles.menuActionText, { color: G.text }]}>Preview Ringing</Text>
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => openEditAlarm(actionMenuAlarm)}
        style={styles.menuActionRow}
      >
        <LucideIcons.Pencil size={15} color={G.text} />
        <Text style={[styles.menuActionText, { color: G.text }]}>Edit Alarm</Text>
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => {
          duplicateAlarm(actionMenuAlarm);
          closeEditorModal();
        }}
        style={styles.menuActionRow}
      >
        <LucideIcons.Copy size={15} color={G.text} />
        <Text style={[styles.menuActionText, { color: G.text }]}>Duplicate Alarm</Text>
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => {
          skipNextAlarm(actionMenuAlarm.id);
          closeEditorModal();
        }}
        style={styles.menuActionRow}
      >
        <LucideIcons.SkipForward size={15} color={G.text} />
        <Text style={[styles.menuActionText, { color: G.text }]}>
          {actionMenuAlarm.skippedOnce ? 'Restore Next' : 'Skip Next Alarm'}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => setEditorModal('confirm-delete')}
        style={styles.menuActionRow}
      >
        <LucideIcons.Trash2 size={15} color="#e11d48" />
        <Text style={[styles.menuActionText, { color: '#e11d48' }]}>Delete Alarm</Text>
      </TouchableOpacity>
    </View>
  );
} else if (editorModal === 'confirm-delete' && actionMenuAlarm) {
  modalTitle = 'Delete Alarm?';
  modalBody = (
    <View style={styles.gap14}>
      <Text style={[styles.bodySlate600, { color: G.textSecondary }]}>
        Are you sure you want to permanently remove this alarm?
      </Text>
      <View style={styles.grid2}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={closeEditorModal}
          style={[styles.confirmCancelBtn, { borderColor: G.borderStrong }]}
        >
          <Text style={[styles.confirmCancelText, { color: G.textSecondary }]}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => {
            deleteAlarm(actionMenuAlarm.id);
            closeEditorModal();
          }}
          style={styles.confirmDangerBtn}
        >
          <Text style={styles.confirmDangerText}>Delete</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

return (
<>
<Modal
  visible={editorModal !== null}
  transparent
  animationType="fade"
  statusBarTranslucent
  onRequestClose={closeEditorModal}
>
  <KeyboardAvoidingView
    behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
    style={[styles.modalOverlay, isTabletOrLarger && { justifyContent: 'center', paddingHorizontal: 24 }]}
  >
    <Pressable style={styles.modalBackdropOverlay} onPress={closeEditorModal} />
    <View style={[styles.modalSheet, { backgroundColor: G.surface }, isTabletOrLarger && { maxWidth: 540, width: '100%', alignSelf: 'center', borderRadius: 24 }]}>
      <View style={[styles.modalHandle, { backgroundColor: G.borderStrong }]} />
      <View style={styles.modalHeaderRow}>
        <Text style={[styles.modalTitle, { color: G.text }]}>{modalTitle}</Text>
        <TouchableOpacity activeOpacity={0.7} onPress={closeEditorModal} style={styles.iconCircleBtn}>
          <LucideIcons.X size={16} color={G.textMuted} />
        </TouchableOpacity>
      </View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.pb6}
      >
        {modalBody}
      </ScrollView>
    </View>
  </KeyboardAvoidingView>
</Modal>
{editingAlarm && (
  Platform.OS === 'android' ? (
    <NativeDatePicker
      visible={showSpecificDatePicker}
      value={editingAlarm.specificDate || formatAlarmSpecificDate(new Date())}
      onSave={(dateStr) => {
        setEditingAlarm((prev) => (prev ? { ...prev, specificDate: dateStr, days: [] } : prev));
        setShowSpecificDatePicker(false);
      }}
      onCancel={() => setShowSpecificDatePicker(false)}
      onError={(error) => showToast(`Unable to open date picker: ${error.message}`)}
      parseDate={parseAlarmSpecificDate}
      formatDate={formatAlarmSpecificDate}
    />
  ) : (
    <WebDatePicker
      visible={showSpecificDatePicker}
      value={editingAlarm.specificDate || formatAlarmSpecificDate(new Date())}
      title="Select Specific Date"
      palette={{
        card: P.card,
        field: P.cardAlt,
        text: P.text,
        muted: P.textSecondary,
        blue: P.teal,
        border: P.border,
      }}
      onSave={(dateStr) => {
        setEditingAlarm((prev) => (prev ? { ...prev, specificDate: dateStr, days: [] } : prev));
        setShowSpecificDatePicker(false);
      }}
      onCancel={() => setShowSpecificDatePicker(false)}
      parseDate={parseAlarmSpecificDate}
      formatDate={formatAlarmSpecificDate}
    />
  )
)}
</>
);
};
// --- SCREEN 3: FULL-SCREEN ALARM RINGING ---
const renderRingingScreen = () => {
if (!ringingAlarm) return null;
if (missionRunnerMode) {
return (
<HeavySleeperMissionView
  alarm={ringingAlarm}
  activeThemeColors={activeTheme.colors}
  mode={missionRunnerMode}
  restoredSession={restoredMissionSession}
  onSwitchToSnoozeMode={() => setMissionRunnerMode('snooze')}
  onSnoozeDirect={() => {
    setMissionRunnerMode(null);
    setRestoredMissionSession(null);
    void saveActiveMissionSession(null);
    handleSnoozeAlarm(ringingAlarm);
  }}
  onComplete={(missionName) => {
    const mode = missionRunnerMode;
    setMissionRunnerMode(null);
    setRestoredMissionSession(null);
    if (mode === 'snooze') handleSnoozeAlarm(ringingAlarm);
    else handleDismissAlarm(ringingAlarm, missionName);
  }}
  onEmergencyExit={() => {
    setMissionRunnerMode(null);
    setRestoredMissionSession(null);
    handleDismissAlarm(ringingAlarm, 'Accessibility Exit');
  }}
/>
);
}
const { timeStr, period } = formatAlarmTime(ringingAlarm.hour, ringingAlarm.minute, settings.use24h);
const cat = getCategoryMeta(ringingAlarm.category, tokens.colors);
const ringScale = pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.45] });
const ringOpacity = pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] });
return (
<LinearGradient colors={[...activeTheme.colors]} style={styles.fullScreen}>
<View style={{ flex: 1, justifyContent: 'space-between', padding: 24 }}>
{themeAnimated && (
<Animated.View
pointerEvents="none"
style={[
styles.ringingPulseCircle,
{ transform: [{ scale: ringScale }], opacity: ringOpacity },
]}
/>
)}
{/* Top Info */}
<View style={{ alignItems: 'center', marginTop: 28 }}>
<View style={styles.glassPill}>
<Bell size={14} color="#FFFFFF" />
<Text style={styles.glassPillText}>
{cat.label} Alarm {ringingAlarm.smartWakeup ? '· Smart Sunrise' : ''}
</Text>
</View>
<Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 14, marginTop: 14 }}>
Today · {formatLocalDateLabel(now)}
</Text>
<View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 10 }}>
<Text style={styles.ringingClock}>{timeStr}</Text>
{!!period && <Text style={{ fontSize: 24, fontWeight: '800', color: '#FFFFFF' }}>{period}</Text>}
</View>
<Text style={{ fontSize: 22, fontWeight: '800', color: '#FFFFFF', marginTop: 14, textAlign: 'center' }}>
{ringingAlarm.title}
</Text>
{!!ringingAlarm.motivationalMsg && (
<Text style={{ fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 8, fontStyle: 'italic', textAlign: 'center' }}>
“{ringingAlarm.motivationalMsg}”
</Text>
)}
</View>
{/* Visualizer & Volume */}
<View style={{ alignItems: 'center', gap: 12 }}>
<View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 40 }}>
{[16, 34, 24, 40, 20, 36, 18, 30, 22].map((h, i) => (
<View key={i} style={{ width: 6, height: h, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.85)' }} />
))}
</View>
<View style={[styles.glassPill, { backgroundColor: 'rgba(0,0,0,0.28)' }]}>
<Volume2 size={14} color="#FFFFFF" />
<Text style={styles.glassPillText}>{ringingAlarm.volume}%</Text>
{ringingAlarm.vibration && (
<>
<Vibrate size={14} color="#FFFFFF" />
<Text style={styles.glassPillText}>{ringingAlarm.vibrationPattern}</Text>
</>
)}
</View>
</View>
{/* Snooze & Dismiss */}
<View style={{ gap: 12, marginBottom: 12 }}>
{ringingAlarm.snoozeEnabled && !ringingAlarm.antiSnooze && !(ringingAlarm.maxSnooze > 0 && (ringingAlarm.snoozeCount || 0) >= ringingAlarm.maxSnooze) && (
<SSDSButton
  onPress={() => {
    if (ringingAlarm.heavySleeper && ringingAlarm.missionBeforeSnooze) {
      setMissionRunnerMode('snooze');
    } else {
      handleSnoozeAlarm(ringingAlarm);
    }
  }}
  size="large"
  variant="secondary"
  fullWidth
>
  Snooze ({ringingAlarm.snoozeDuration} min)
</SSDSButton>
)}
<SSDSButton
  onPress={() => {
    if (ringingAlarm.heavySleeper) setMissionRunnerMode('dismiss');
    else handleDismissAlarm(ringingAlarm, 'Direct Dismiss');
  }}
  size="large"
  variant="primary"
  leadingIcon={ringingAlarm.heavySleeper ? LucideIcons.Zap : LucideIcons.CircleCheck}
  fullWidth
>
  {ringingAlarm.heavySleeper ? 'Start Mission to Dismiss' : 'Dismiss Alarm'}
</SSDSButton>
</View>
</View>
</LinearGradient>
);
};
// --- SCREEN 4: GOOD MORNING / STUDY LAUNCH SCREEN ---
const renderMorningScreen = () => {
const mod = dismissedAlarm?.linkedModule || 'planner';
const primaryCta =
mod === 'pyq'
? 'Start PYQ Practice'
: mod === 'mocktest'
? 'Start Mock Test'
: mod === 'current_affairs'
? 'Open Current Affairs'
: 'Start Study Session';
return (
<ScrollView
style={{ flex: 1, backgroundColor: P.bg }}
contentContainerStyle={{ padding: 20, gap: 18, flexGrow: 1, justifyContent: 'space-between' }}
>
<View style={{ gap: 16, marginTop: 10 }}>
<View style={styles.rowBetween}>
<View style={[styles.miniBadge, { backgroundColor: tokens.colors.warningBackground, paddingVertical: 6, paddingHorizontal: 10 }]}>
<Sun size={14} color={P.warning} />
<Text style={{ fontSize: 12, fontWeight: '700', color: P.warning }}>Alarm Dismissed</Text>
</View>
<View style={[styles.miniBadge, { backgroundColor: tokens.colors.warningBackground, paddingVertical: 6, paddingHorizontal: 10 }]}>
<Flame size={14} color={P.warning} />
<Text style={{ fontSize: 12, fontWeight: '700', color: P.warning }}>{studyStreak} Day Streak</Text>
</View>
</View>
<View>
<Text style={{ fontSize: 28, fontWeight: '900', color: P.text }}>Good morning, Kamlesh!</Text>
<Text style={{ fontSize: 14, color: P.textSecondary, marginTop: 4 }}>
You showed up on time for {dismissedAlarm?.title || 'your study routine'}.
</Text>
</View>
<SSDSBaseCard variant="filled" style={{ gap: 6 }}>
<Text variant="Overline" color="secondary">DAILY SPARK</Text>
<Text variant="BodyPrimary">
“Success in competitive exams is built in the quiet hours before the world wakes up.”
</Text>
</SSDSBaseCard>
<SSDSBaseCard style={[styles.sectionCard, { backgroundColor: P.card, borderColor: P.borderSubtle }]}>
<View style={styles.rowBetween}>
<Text style={{ fontSize: 14, fontWeight: '800', color: P.text }}>Today&apos;s Study Target</Text>
<Text style={{ fontSize: 12, fontWeight: '700', color: P.teal }}>6 Hours Goal</Text>
</View>
{plannerTasks.slice(0, 3).map((t) => (
<SSDSBaseCard key={t.id} compact style={[styles.rowCenter, { backgroundColor: P.cardAlt }]}>
<CheckCircle2 size={16} color={t.completed ? P.teal : P.textMuted} />
<View style={{ marginLeft: 10 }}>
<Text style={{ fontSize: 12, fontWeight: '700', color: P.text }}>{t.title}</Text>
<Text style={{ fontSize: 10, color: P.textSecondary }}>
{t.time} · {t.subject}
</Text>
</View>
</SSDSBaseCard>
))}
</SSDSBaseCard>
</View>
<View style={{ gap: 10, marginBottom: 12 }}>
<SSDSButton
onPress={() => {
    showToast(`Launched ${primaryCta}`);
if (onOpenStudyPlanner) onOpenStudyPlanner();
else setActiveScreen('dashboard');
}}
size="large"
variant="primary"
fullWidth
>
{primaryCta}
</SSDSButton>
<View style={styles.rowGap10}>
<SSDSButton
onPress={() => (onOpenStudyPlanner ? onOpenStudyPlanner() : setActiveScreen('dashboard'))}
size="small"
variant="outline"
>
Open Study Planner
</SSDSButton>
<SSDSButton
onPress={() => setActiveScreen('dashboard')}
size="small"
variant="outline"
>
Alarm Dashboard
</SSDSButton>
</View>
</View>
</ScrollView>
);
};
// --- SCREEN 5: SLEEP & BEDTIME SYSTEM ---
const renderSleepScreen = () => {
const isWavesPlaying = previewSoundId === bedtimeConfig.ambientSound;
return (
<ScrollView
  style={styles.flex1}
  contentContainerStyle={styles.pageScrollContent}
  showsVerticalScrollIndicator={false}
>
<View style={[styles.gCard, styles.gap14, { backgroundColor: G.surface, borderColor: G.border }]}>
  <View style={styles.rowBetweenCenter}>
    <View style={styles.rowGap8}>
      <BedDouble size={15} color={P.info} />
      <Text style={[styles.cardHeadingMd, { color: G.text }]}>Sleep Schedule</Text>
    </View>
    <CustomToggle
      value={bedtimeConfig.enabled}
      onChange={(v) => {
        setBedtimeConfig((b) => ({ ...b, enabled: v }));
        showToast(v ? 'Sleep schedule active' : 'Sleep schedule paused');
      }}
      activeColor={G.accentPrimary}
      dark={darkMode}
    />
  </View>
  <View style={styles.grid2}>
    <View style={styles.flex1}>
      <Text style={[styles.microLabel, { color: G.textMuted }]}>BEDTIME</Text>
      <TextInput
        value={bedtimeConfig.bedtime}
        onChangeText={(t) => setBedtimeConfig((b) => ({ ...b, bedtime: t }))}
        placeholder="22:30"
        placeholderTextColor={G.textFaint}
        maxLength={5}
        keyboardType="numbers-and-punctuation"
        style={[styles.sleepTimeInput, { color: G.text, borderColor: G.borderStrong, backgroundColor: G.selectedCardBg }]}
      />
    </View>
    <View style={styles.flex1}>
      <Text style={[styles.microLabel, { color: G.textMuted }]}>WAKE-UP</Text>
      <TextInput
        value={bedtimeConfig.wakeup}
        onChangeText={(t) => setBedtimeConfig((b) => ({ ...b, wakeup: t }))}
        placeholder="06:00"
        placeholderTextColor={G.textFaint}
        maxLength={5}
        keyboardType="numbers-and-punctuation"
        style={[styles.sleepTimeInput, { color: G.text, borderColor: G.borderStrong, backgroundColor: G.selectedCardBg }]}
      />
    </View>
  </View>
  <View style={styles.rowBetweenCenter}>
    <Text style={[styles.bodySlate700, { color: G.textSecondary }]}>
      Target Sleep: <Text style={[styles.boldSlate900, { color: G.text }]}>{bedtimeConfig.targetHours} hrs</Text>
    </Text>
    <View style={styles.rowGap6}>
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => setBedtimeConfig((b) => ({ ...b, targetHours: Math.max(5.5, +(b.targetHours - 0.5).toFixed(1)) }))}
        style={[styles.outlineSmallBtn, { backgroundColor: G.surface, borderColor: G.borderStrong }]}
      >
        <Text style={[styles.outlineSmallBtnText, { color: G.textSecondary }]}>-0.5h</Text>
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => setBedtimeConfig((b) => ({ ...b, targetHours: Math.min(9.5, +(b.targetHours + 0.5).toFixed(1)) }))}
        style={[styles.outlineSmallBtn, { backgroundColor: G.surface, borderColor: G.borderStrong }]}
      >
        <Text style={[styles.outlineSmallBtnText, { color: G.textSecondary }]}>+0.5h</Text>
      </TouchableOpacity>
    </View>
  </View>
  <View style={[styles.dividerRowBetween, { borderTopColor: G.divider }]}>
    <Text style={[styles.bodySlate600, { color: G.textSecondary }]}>Wind-down Ambient Sound</Text>
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => toggleSoundPreview(bedtimeConfig.ambientSound, undefined, 'Ocean Waves')}
      style={[
        styles.ambientBtn,
        isWavesPlaying
          ? { backgroundColor: G.accentPrimary, borderColor: G.accentPrimary }
          : { backgroundColor: G.surface, borderColor: G.borderStrong },
      ]}
    >
      {isWavesPlaying ? (
        <LucideIcons.Square size={11} color={G.accentPrimaryText} fill={G.accentPrimaryText} />
      ) : (
        <LucideIcons.Play size={12} color={G.text} />
      )}
      <Text style={[styles.ambientBtnText, { color: isWavesPlaying ? G.accentPrimaryText : G.text }]}>
        {isWavesPlaying ? 'Stop Waves' : 'Ocean Waves'}
      </Text>
    </TouchableOpacity>
  </View>
</View>

{/* 3 Summary Stat Cards */}
<View style={styles.grid3}>
  {[
    { label: 'Avg Sleep', val: '7h 28m', color: '#1d4ed8' },
    { label: 'Consistency', val: '89%', color: G.text },
    { label: 'Streak', val: '6 Days', color: '#b45309' },
  ].map((m) => (
    <View key={m.label} style={[styles.statCardCenter, { backgroundColor: G.surface, borderColor: G.border }]}>
      <Text style={[styles.statLabel, { color: G.textMuted }]}>{m.label}</Text>
      <Text style={[styles.statValMd, { color: m.color }]}>{m.val}</Text>
    </View>
  ))}
</View>

{/* Weekly Sleep Graph */}
<View style={[styles.gCard, styles.gap8, { backgroundColor: G.surface, borderColor: G.border }]}>
  <View style={styles.rowBetweenCenter}>
    <Text style={[styles.cardHeadingSm, { color: G.text }]}>Weekly Sleep Duration (hrs)</Text>
    <Text style={[styles.chartHintText, { color: G.textMuted }]}>Prototype data</Text>
  </View>
  <NativeSleepBarChart data={INITIAL_SLEEP_DATA} dark={darkMode} />
  <Text style={[styles.footnoteText, { color: G.textFaint }]}>
    Note: Sleep insights are schedule-based estimates for routine consistency, not medical measurements.
  </Text>
</View>

{/* Sleep History */}
<View style={[styles.gCard, styles.gap8, { backgroundColor: G.surface, borderColor: G.border }]}>
  <Text style={[styles.cardHeadingSm, { color: G.text }]}>Recent Sleep Routine</Text>
  {INITIAL_SLEEP_DATA.slice(0, 5).map((s, idx) => (
    <View
      key={s.day}
      style={[
        styles.rowBetweenCenter,
        { paddingVertical: 8 },
        idx < 4 && { borderBottomWidth: 1, borderBottomColor: G.divider },
      ]}
    >
      <View>
        <Text style={[styles.boldSlate900, { color: G.text }]}>{s.day}</Text>
        <Text style={[styles.subText10, { color: G.textMuted }]}>
          {s.bedtime} → {s.wakeup}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={{ fontSize: 12, fontWeight: '800', color: P.info }}>{s.hours}h</Text>
        <Text style={{ fontSize: 10, color: P.teal }}>Score {s.quality}</Text>
      </View>
    </View>
  ))}
</View>
</ScrollView>
);
};
// --- SCREEN 7: ALARM STATISTICS & PERFORMANCE ANALYTICS ---
const renderStatsScreen = () => {
const weeklyTrend = Array.from({ length: 7 }, (_, index) => {
const date = new Date();
date.setHours(0, 0, 0, 0);
date.setDate(date.getDate() - (6 - index));
return { date: date.toISOString().slice(0, 10), day: date.toLocaleDateString(undefined, { weekday: 'short' }), success: 0, missed: 0, snoozes: 0 };
}).map((day) => {
const dayHistory = history.filter((item) => {
if (item.timestamp) return item.timestamp.slice(0, 10) === day.date;
if (item.date === 'Today') return day.date === new Date().toISOString().slice(0, 10);
return false;
});
return {
day: day.day,
success: dayHistory.filter((item) => item.status === 'Successful').length,
missed: dayHistory.filter((item) => item.status === 'Missed').length,
snoozes: dayHistory.reduce((sum, item) => sum + item.snoozes, 0),
};
});
const todayTrend = weeklyTrend[weeklyTrend.length - 1];
return (
<ScrollView
  style={styles.flex1}
  contentContainerStyle={styles.pageScrollContent}
  showsVerticalScrollIndicator={false}
>
<View style={styles.analyticsGrid}>
{[
  { label: 'Success Rate', val: `${analytics.successRate}%`, color: '#047857' },
  { label: 'Wake Streak', val: `${analytics.streak}d`, color: '#b45309' },
  { label: 'Avg Wake-up', val: analytics.avgWakeup, color: '#1d4ed8' },
  { label: 'Successful', val: String(analytics.successful), color: '#047857' },
  { label: 'Missed', val: String(analytics.missed), color: '#e11d48' },
  { label: 'Snoozes', val: String(analytics.totalSnoozes), color: '#1d4ed8' },
].map((m) => (
  <View key={m.label} style={[styles.analyticsStatCard, { backgroundColor: G.surface, borderColor: G.border }]}>
    <Text style={[styles.statLabel, { color: G.textMuted }]}>{m.label}</Text>
    <Text style={[styles.statValLg, { color: m.color }]}>{m.val}</Text>
  </View>
))}
</View>
<View style={[styles.gCard, styles.gap8, { backgroundColor: G.surface, borderColor: G.border }]}>
  <View style={styles.rowBetweenCenter}>
    <Text style={[styles.cardHeadingSm, { color: G.text }]}>Successful vs Missed Alarms</Text>
    {todayTrend && (
      <View style={styles.emeraldPill}>
        <Text style={styles.emeraldPillText}>
          {todayTrend.day}: {todayTrend.success} ok · {todayTrend.missed} miss
        </Text>
      </View>
    )}
  </View>
  <NativeSuccessMissedChart data={weeklyTrend} dark={darkMode} />
</View>
<View style={[styles.gCard, styles.gap8, { backgroundColor: G.surface, borderColor: G.border }]}>
  <Text style={[styles.cardHeadingSm, { color: G.text }]}>Weekly Snooze Frequency</Text>
  <NativeSnoozeAreaChart data={weeklyTrend} dark={darkMode} />
</View>
<View style={[styles.gCard, styles.gap8, { backgroundColor: P.tealSoft, borderColor: tokens.colors.secondary }]}>
  <View style={styles.rowCenter}>
    <Sparkles size={14} color={P.teal} />
    <Text style={{ fontSize: 10.5, fontWeight: '800', color: P.teal, marginLeft: 6, letterSpacing: 0.8 }}>
      SMART INSIGHTS
    </Text>
  </View>
  <Text style={[styles.bodySlate700, { color: G.text }]}>
    • Successful wake-ups: {analytics.successful} · Missed alarms: {analytics.missed}.
  </Text>
  <Text style={[styles.bodySlate700, { color: G.text }]}>
    • Study reminder completion rate: {analytics.studyRate}%.
  </Text>
  <Text style={[styles.bodySlate700, { color: G.text }]}>
    • Snoozes recorded: {analytics.totalSnoozes}.
  </Text>
</View>
</ScrollView>
);
};
// --- SCREEN 8: ALARM HISTORY ---
const renderHistoryScreen = () => {
const filtered = history.filter((h) => {
const matchSearch =
h.label.toLowerCase().includes(historySearch.toLowerCase()) ||
(h.linkedTask || '').toLowerCase().includes(historySearch.toLowerCase()) ||
(h.mission || '').toLowerCase().includes(historySearch.toLowerCase());
if (!matchSearch) return false;
if (historyFilter === 'All') return true;
if (historyFilter === 'Study') return ['study', 'revision', 'mocktest', 'focus'].includes(h.category);
if (historyFilter === 'Personal') return ['wakeup', 'personal', 'bedtime'].includes(h.category);
return h.status === historyFilter;
});
const statusColors: Record<AlarmHistoryItem['status'], { bg: string; text: string }> = {
  Successful: { bg: darkMode ? 'rgba(16,185,129,0.16)' : '#ecfdf5', text: darkMode ? '#34d399' : '#047857' },
  Missed: { bg: darkMode ? 'rgba(244,63,94,0.16)' : '#fff1f2', text: darkMode ? '#fb7185' : '#e11d48' },
  Snoozed: { bg: darkMode ? 'rgba(245,158,11,0.16)' : '#fffbeb', text: darkMode ? '#fbbf24' : '#b45309' },
  Skipped: { bg: darkMode ? 'rgba(148,163,184,0.16)' : '#f1f5f9', text: G.textSecondary },
};
return (
<ScrollView
  style={styles.flex1}
  contentContainerStyle={styles.pageScrollContent}
  showsVerticalScrollIndicator={false}
  keyboardShouldPersistTaps="handled"
>
<View style={styles.searchWrap}>
  <View style={styles.searchIconPos}>
    <LucideIcons.Search size={15} color={G.textFaint} />
  </View>
  <TextInput
    value={historySearch}
    onChangeText={setHistorySearch}
    placeholder="Search alarms, tasks, missions..."
    placeholderTextColor={G.textFaint}
    style={[styles.searchInput, { backgroundColor: G.surface, borderColor: G.borderStrong, color: G.text }]}
  />
</View>
<View style={[styles.scrollFilterOuter, { backgroundColor: G.segmentedBg }]}>
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowGap4}>
    {['All', 'Successful', 'Missed', 'Snoozed', 'Skipped', 'Study', 'Personal'].map((filter) => {
      const active = historyFilter === filter;
      return (
        <TouchableOpacity
          key={filter}
          activeOpacity={0.8}
          onPress={() => setHistoryFilter(filter)}
          style={[styles.scrollFilterBtn, active && [styles.segmentedItemActive, { backgroundColor: G.segmentedActiveBg }]]}
        >
          <Text style={[styles.segmentedText, { color: active ? G.text : G.textSecondary }]}>{filter}</Text>
        </TouchableOpacity>
      );
    })}
  </ScrollView>
</View>
<View style={styles.listGap10}>
  {filtered.length === 0 ? (
    <View style={[styles.emptyDashedCard, { backgroundColor: G.surface, borderColor: G.borderStrong }]}>
      <Text style={[styles.emptyDashedTitle, { color: G.textSecondary }]}>No matching alarm records</Text>
    </View>
  ) : (
    filtered.map((item) => {
      const st = statusColors[item.status];
      return (
        <View key={item.id} style={[styles.cardCompact, styles.gap10, { backgroundColor: G.surface, borderColor: G.border }]}>
          <View style={styles.rowBetweenStart}>
            <View style={styles.flexShrink1}>
              <Text style={[styles.cardHeadingSm, { color: G.text }]}>{item.label}</Text>
              <Text style={[styles.subText11, { color: G.textMuted }]}>
                {item.date} · {item.time}
              </Text>
            </View>
            <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
              <Text style={[styles.statusPillText, { color: st.text }]}>{item.status}</Text>
            </View>
          </View>
          <View style={styles.badgeWrapRow}>
            {item.mission && item.mission !== 'None' && (
              <View style={[styles.metaChip, { backgroundColor: G.surfaceAlt }]}>
                <Text style={[styles.metaChipText, { color: G.textSecondary }]}>Mission: {item.mission}</Text>
              </View>
            )}
            {!!item.linkedTask && (
              <View style={[styles.metaChip, { backgroundColor: G.surfaceAlt }]}>
                <Text style={[styles.metaChipBold, { color: G.textSecondary }]}>Task: {item.linkedTask}</Text>
              </View>
            )}
          </View>
        </View>
      );
    })
  )}
</View>
</ScrollView>
);
};
// --- SCREEN 9: ALARM THEME LIBRARY (4 THEMES) ---
const renderThemesScreen = () => (
<View style={{ flex: 1 }}>
<ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 40, gap: 12 }}>
<LinearGradient colors={[...activeTheme.colors]} style={styles.heroCard}>
<View style={styles.rowBetween}>
<Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12 }}>Active Theme</Text>
<Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>{activeTheme.name}</Text>
</View>
<Text style={{ color: '#FFFFFF', fontSize: 32, fontWeight: '900', marginTop: 10 }}>{nextAlarm ? `${formatAlarmTime(nextAlarm.hour, nextAlarm.minute, settings.use24h).timeStr} ${formatAlarmTime(nextAlarm.hour, nextAlarm.minute, settings.use24h).period}`.trim() : 'No alarm'}</Text>
<Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12, marginTop: 2 }}>
{nextAlarm?.title || 'Previewing theme appearance'}
</Text>
</LinearGradient>
<SSDSBaseCard style={[styles.sectionCard, { backgroundColor: P.card, borderColor: P.borderSubtle }]}>
<View style={styles.rowBetween}>
<Text style={{ fontSize: 12, fontWeight: '700', color: P.text }}>Animated Background</Text>
<CustomToggle value={themeAnimated} onChange={setThemeAnimated} activeColor={G.accentPrimary} dark={darkMode} />
</View>
<View style={styles.rowBetween}>
<Text style={{ fontSize: 12, fontWeight: '600', color: P.textSecondary }}>
Visual Intensity: {themeIntensity}%
</Text>
<View style={styles.rowGap8}>
<SSDSButton
  onPress={() => setThemeIntensity((v) => Math.max(40, v - 15))}
  size="small"
  variant="outline"
  accessibilityLabel="Decrease visual intensity"
>-</SSDSButton>
<SSDSButton
  onPress={() => setThemeIntensity((v) => Math.min(100, v + 15))}
  size="small"
  variant="outline"
  accessibilityLabel="Increase visual intensity"
>+</SSDSButton>
</View>
</View>
</SSDSBaseCard>
<View style={styles.themeGrid}>
{ALARM_THEMES.map((t) => {
const selected = activeThemeId === t.id;
return (
<SSDSBaseCard
key={t.id}
interactive
selected={selected}
onPress={() => {
  setActiveThemeId(t.id);
  showToast(`Selected "${t.name}" theme`);
}}
accessibilityLabel={`Select ${t.name} theme`}
testID={`alarm-theme-card-${t.id}`}
style={styles.themeCardWrap}
>
<LinearGradient colors={[...t.colors]} style={styles.themeCardInner}>
<View style={styles.rowBetween}>
<View style={styles.themeGroupPill}>
<Text style={{ color: '#FFFFFF', fontSize: 9, fontWeight: '700' }}>{t.group}</Text>
</View>
{selected && <CheckCircle2 size={16} color="#5EEAD4" />}
</View>
<Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>{t.name}</Text>
</LinearGradient>
</SSDSBaseCard>
);
})}
</View>
</ScrollView>
<Modal
  visible={themePreviewVisible}
  transparent={false}
  animationType="fade"
  statusBarTranslucent
  onRequestClose={() => setThemePreviewVisible(false)}
>
  <LinearGradient colors={[...activeTheme.colors]} style={styles.fullScreen}>
    <View style={{ flex: 1, justifyContent: 'space-between', padding: 24, paddingTop: Math.max(insets.top + 20, 48), paddingBottom: Math.max(insets.bottom + 24, 36) }}>
      <View style={{ alignItems: 'center' }}>
        <View style={styles.glassPill}>
          <Eye size={14} color="#FFFFFF" />
          <Text style={styles.glassPillText}>Theme Preview · {activeTheme.name}</Text>
        </View>
        <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 14, marginTop: 18 }}>
          {now.toDateString()}
        </Text>
        <Text style={[styles.ringingClock, { marginTop: 12 }]}>
          {nextAlarm ? formatAlarmTime(nextAlarm.hour, nextAlarm.minute, settings.use24h).timeStr : '06:30'}
        </Text>
        <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: 14, fontWeight: '600', marginTop: 10 }}>
          {activeTheme.group} Theme
        </Text>
      </View>
      <SSDSButton
        onPress={() => setThemePreviewVisible(false)}
        size="large"
        variant="primary"
        fullWidth
        accessibilityLabel="Dismiss theme preview"
        testID="alarm-theme-preview-dismiss"
      >
        Dismiss Preview
      </SSDSButton>
    </View>
  </LinearGradient>
</Modal>
</View>
);
// --- SCREEN 10: ALARM SETTINGS ---
const renderSettingsScreen = () => {
const setS = <K extends keyof AlarmSettingsState>(k: K, v: AlarmSettingsState[K]) =>
setSettings((prev) => ({ ...prev, [k]: v }));
return (
<View style={{ flex: 1 }}>
<ScrollView
  style={styles.flex1}
  contentContainerStyle={styles.subScreenScrollContent}
  showsVerticalScrollIndicator={false}
>
<TouchableOpacity
  activeOpacity={0.85}
  onPress={() => navigateToScreen('themes')}
  style={[styles.gCard, styles.rowBetweenCenter, { backgroundColor: G.surface, borderColor: G.border }]}
>
  <View style={styles.flexShrink1}>
    <View style={[styles.premiumBadge, { backgroundColor: G.surfaceAlt }]}>
      <Text style={[styles.premiumBadgeText, { color: G.textSecondary }]}>PREMIUM PERSONALIZATION</Text>
    </View>
    <Text style={[styles.cardHeadingLg, { color: G.text }]}>
      Theme Library ({ALARM_THEMES.length} Styles)
    </Text>
    <Text style={[styles.bodySlate500, { color: G.textMuted }]}>Current: {activeTheme.name}</Text>
  </View>
  <View style={[styles.paletteIconBox, { backgroundColor: G.surfaceAlt }]}>
    <Palette size={20} color={G.textSecondary} />
  </View>
</TouchableOpacity>

<View style={[styles.gCard, styles.gap14, { backgroundColor: G.surface, borderColor: G.border }]}>
  <Text style={[styles.microLabelMuted, { color: G.textFaint }]}>NOTIFICATIONS</Text>
  <View style={styles.rowBetweenCenter}>
    <Text style={[styles.settingRowTitle, { color: G.text }]}>Upcoming Alarm Notifications</Text>
    <CustomToggle value={settings.notifyUpcoming} onChange={(v) => setS('notifyUpcoming', v)} activeColor={G.accentPrimary} dark={darkMode} />
  </View>
  <View style={[styles.dividerRowBetween, { borderTopColor: G.divider }]}>
    <Text style={[styles.settingRowTitle, { color: G.text }]}>Missed Study Task Alerts</Text>
    <CustomToggle value={settings.notifyMissed} onChange={(v) => setS('notifyMissed', v)} activeColor={G.accentPrimary} dark={darkMode} />
  </View>
</View>

<View style={styles.alignStart}>
  <TouchableOpacity
    activeOpacity={0.85}
    onPress={() => setShowResetConfirm(true)}
    style={styles.dangerBtn}
  >
    <LucideIcons.RotateCcw size={15} color="#ffffff" />
    <Text style={styles.dangerBtnText}>Reset Default Settings</Text>
  </TouchableOpacity>
</View>
</ScrollView>
<SSDSDialog
  open={showResetConfirm}
  onClose={() => setShowResetConfirm(false)}
  title="Reset Alarm Settings?"
  description="This restores sound, snooze, and display preferences to factory defaults."
  variant="danger"
  secondaryAction={{ label: 'Cancel', onPress: () => setShowResetConfirm(false) }}
  primaryAction={{
    label: 'Reset',
    onPress: () => {
      setSettings(DEFAULT_SETTINGS);
      setActiveThemeId('starry_sky');
      setShowResetConfirm(false);
      showToast('Settings restored to defaults');
    },
  }}
/>
</View>
);
};
// --- SCREEN 11: FRIENDS — WAKE UP TOGETHER (REAL SUPABASE BACKED) ---
const renderFriendsScreen = () => {
const incoming = friendsDashboard?.incoming_requests || [];
const outgoing = friendsDashboard?.outgoing_requests || [];
const squads = friendsDashboard?.squads || [];
const notifications = friendsDashboard?.notifications || [];
const unreadNotifCount = notifications.filter((n) => !n.read_at).length;
return (
<View style={{ flex: 1 }}>
{friendsLoading && !friendsDashboard ? (
<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 }}>
<Text style={{ fontSize: 13, color: G.textMuted, fontWeight: '600' }}>Loading friends & wake-up squad…</Text>
</View>
) : friendsError ? (
<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, paddingBottom: 80, gap: 10 }}>
<Users size={38} color={G.textFaint} />
<Text style={{ fontSize: 16, fontWeight: '800', color: G.text, textAlign: 'center' }}>Friends Unavailable</Text>
<Text style={{ fontSize: 12, color: G.textMuted, textAlign: 'center' }}>{friendsError}</Text>
<TouchableOpacity
  activeOpacity={0.85}
  onPress={() => void loadFriendsDashboard()}
  style={[styles.primaryBtn, { backgroundColor: G.accentPrimary, marginTop: 6 }]}
>
  <Text style={[styles.primaryBtnText, { color: G.accentPrimaryText }]}>Retry</Text>
</TouchableOpacity>
</View>
) : (
<ScrollView
  style={styles.flex1}
  contentContainerStyle={styles.pageScrollContent}
  showsVerticalScrollIndicator={false}
>
{/* My Target Wake-Up Time */}
<View style={[styles.cardCompact, styles.rowBetweenCenter, { backgroundColor: G.surface, borderColor: G.border }]}>
  <View style={styles.flexShrink1}>
    <Text style={[styles.cardHeadingXs, { color: G.text }]}>My Target Wake-Up Time</Text>
    <Text style={[styles.subText10, { color: G.textMuted }]} numberOfLines={1}>
      {friendsDashboard?.my_status?.share_wake_target ? 'Shared with friends · 24h HH:MM' : 'Private until shared · 24h HH:MM'}
    </Text>
  </View>
  <View style={styles.rowGap6}>
    <TextInput
      value={targetWakeInput}
      onChangeText={setTargetWakeInput}
      placeholder="06:00"
      placeholderTextColor={G.textFaint}
      keyboardType="numbers-and-punctuation"
      maxLength={5}
      style={[styles.targetWakeInput, { color: G.text, borderColor: G.borderStrong, backgroundColor: G.selectedCardBg }]}
    />
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => void handleSaveTargetWakeTime()}
      style={[styles.primaryBtn, { backgroundColor: G.accentPrimary, paddingHorizontal: 12, paddingVertical: 6 }]}
    >
      <Text style={[styles.primaryBtnText, { color: G.accentPrimaryText }]}>Save</Text>
    </TouchableOpacity>
  </View>
</View>

{/* Notifications */}
{notifications.length > 0 && (
<View style={[styles.cardCompact, styles.gap10, { backgroundColor: G.surface, borderColor: G.border }]}>
  <View style={styles.rowBetweenCenter}>
    <Text style={[styles.cardHeadingXs, { color: G.text }]}>
      Activity &amp; Alerts {unreadNotifCount > 0 ? `(${unreadNotifCount} new)` : ''}
    </Text>
    {unreadNotifCount > 0 && (
      <TouchableOpacity activeOpacity={0.7} onPress={() => void handleMarkNotificationsRead()}>
        <Text style={[styles.bulkActionText, { color: P.teal }]}>Mark read</Text>
      </TouchableOpacity>
    )}
  </View>
  <View style={styles.gap8}>
    {notifications.slice(0, 4).map((n) => (
      <View
        key={n.id}
        style={[
          styles.alertInnerCard,
          { backgroundColor: G.surfaceDisabled, borderColor: G.border, opacity: n.read_at ? 0.7 : 1 },
        ]}
      >
        <Text style={[styles.alertTitle, { color: G.text }]}>{n.title}</Text>
        <Text style={[styles.subText11, { color: G.textMuted }]}>{n.body}</Text>
      </View>
    ))}
  </View>
</View>
)}

{/* Pending Incoming Requests */}
{incoming.length > 0 && (
<View style={[styles.cardCompact, styles.gap8, { backgroundColor: G.surface, borderColor: G.border }]}>
  <Text style={[styles.cardHeadingXs, { color: G.text }]}>Incoming Requests ({incoming.length})</Text>
  {incoming.map((req) => (
    <View key={req.request_id} style={[styles.alertInnerCard, styles.rowBetweenCenter, { backgroundColor: G.surfaceAlt, borderColor: G.border }]}>
      <View style={styles.flexShrink1}>
        <Text style={[styles.cardHeadingXs, { color: G.text }]}>{req.display_name}</Text>
        <Text style={[styles.subText10, { color: G.textMuted }]}>{req.exam_id ? req.exam_id.toUpperCase() : 'Study Sakha Learner'}</Text>
      </View>
      <View style={styles.rowGap6}>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => void handleRespondFriendRequest(req.request_id, 'accept')}
          style={[styles.primaryBtn, { backgroundColor: G.accentPrimary, paddingHorizontal: 12, paddingVertical: 6 }]}
        >
          <Text style={[styles.primaryBtnText, { color: G.accentPrimaryText }]}>Accept</Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => void handleRespondFriendRequest(req.request_id, 'reject')}
          style={[styles.outlineSmallBtn, { backgroundColor: G.surface, borderColor: G.borderStrong }]}
        >
          <Text style={[styles.outlineSmallBtnText, { color: G.textSecondary }]}>Decline</Text>
        </TouchableOpacity>
      </View>
    </View>
  ))}
</View>
)}

{/* Pending Outgoing Requests */}
{outgoing.length > 0 && (
<View style={[styles.cardCompact, styles.gap8, { backgroundColor: G.surface, borderColor: G.border }]}>
  <Text style={[styles.cardHeadingXs, { color: G.text }]}>Sent Requests ({outgoing.length})</Text>
  {outgoing.map((req) => (
    <View key={req.request_id} style={[styles.alertInnerCard, styles.rowBetweenCenter, { backgroundColor: G.surfaceAlt, borderColor: G.border }]}>
      <View style={styles.flexShrink1}>
        <Text style={[styles.cardHeadingXs, { color: G.text }]}>{req.display_name}</Text>
        <Text style={[styles.subText10, { color: G.textMuted }]}>Pending acceptance</Text>
      </View>
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={() => void handleRespondFriendRequest(req.request_id, 'cancel')}
        style={[styles.outlineSmallBtn, { backgroundColor: G.surface, borderColor: G.borderStrong }]}
      >
        <Text style={[styles.outlineSmallBtnText, { color: G.textSecondary }]}>Cancel</Text>
      </TouchableOpacity>
    </View>
  ))}
</View>
)}

{/* Wake-Up Squads */}
{squads.length > 0 && (
<View style={[styles.cardCompact, styles.gap10, { backgroundColor: G.surface, borderColor: G.border }]}>
  <Text style={[styles.cardHeadingXs, { color: G.text }]}>Wake-Up Squads ({squads.length})</Text>
  {squads.map((sq) => (
    <View key={sq.squad_id} style={[styles.alertInnerCard, styles.gap6, { backgroundColor: G.surfaceAlt, borderColor: G.border }]}>
      <View style={styles.rowBetweenCenter}>
        <Text style={[styles.cardHeadingXs, { color: G.text }]}>{sq.name}</Text>
        <Text style={{ fontSize: 11, fontWeight: '700', color: P.teal }}>Target {sq.target_wake_time}</Text>
      </View>
      <Text style={[styles.subText11, { color: G.textMuted }]}>
        Members: {sq.members.map((m) => `${m.display_name} (${m.status})`).join(', ')}
      </Text>
      {sq.my_status === 'invited' && (
        <View style={[styles.rowGap6, { marginTop: 4 }]}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => void handleRespondSquadInvite(sq.squad_id, true)}
            style={[styles.primaryBtn, { backgroundColor: G.accentPrimary, paddingHorizontal: 12, paddingVertical: 6 }]}
          >
            <Text style={[styles.primaryBtnText, { color: G.accentPrimaryText }]}>Join Squad</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => void handleRespondSquadInvite(sq.squad_id, false)}
            style={[styles.outlineSmallBtn, { backgroundColor: G.surface, borderColor: G.borderStrong }]}
          >
            <Text style={[styles.outlineSmallBtnText, { color: G.textSecondary }]}>Decline</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  ))}
</View>
)}

{/* Wake-Up Accountability Card */}
<View style={[styles.cardCompact, styles.gap10, { backgroundColor: G.surface, borderColor: G.border }]}>
  <View style={styles.rowBetweenCenter}>
    <View style={styles.amberBadge}>
      <Text style={styles.amberBadgeText}>WAKE-UP ACCOUNTABILITY</Text>
    </View>
    <View style={styles.rowGap6}>
      <Text style={[styles.subText10, { color: G.textMuted }]}>
        {friends.length} accepted friend{friends.length === 1 ? '' : 's'}
      </Text>
      <TouchableOpacity
        activeOpacity={0.75}
        accessibilityLabel="Refresh friends"
        onPress={() => void loadFriendsDashboard()}
        style={styles.dotsBtn}
      >
        <LucideIcons.RefreshCw size={13} color={G.textMuted} />
      </TouchableOpacity>
    </View>
  </View>
  <Text style={[styles.cardHeadingLg, { color: G.text }]}>
    Wake Up Together · {targetWakeInput || 'Target not set'}
  </Text>
  <Text style={[styles.bodySlate500, { color: G.textMuted }]}>
    Send cheers or wake-up nudges to your accepted friends.
  </Text>
  <View style={[styles.rowGap8, styles.pt4]}>
    {friends.length > 0 && (
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => {
          setSquadTimeInput(targetWakeInput);
          setSquadSelectedIds(friends.map((f) => f.id));
          setShowCreateSquadModal(true);
        }}
        style={[styles.primaryIconBtn, { backgroundColor: G.accentPrimary }]}
      >
        <AlarmClock size={14} color={G.accentPrimaryText} />
        <Text style={[styles.primaryBtnText, { color: G.accentPrimaryText }]}>Create Squad</Text>
      </TouchableOpacity>
    )}
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => setShowInviteFriendModal(true)}
      style={[styles.secondaryIconBtn, { backgroundColor: G.surface, borderColor: G.borderStrong }]}
    >
      <LucideIcons.UserPlus size={14} color={G.text} />
      <Text style={[styles.secondaryBtnText, { color: G.text }]}>
        {friends.length === 0 ? 'Find Friends' : 'Add Friend'}
      </Text>
    </TouchableOpacity>
  </View>
</View>

{/* Friends List */}
{friends.length === 0 ? (
<View style={[styles.emptyDashedCard, { backgroundColor: G.surface, borderColor: G.borderStrong }]}>
  <Text style={[styles.emptyDashedTitle, { color: G.textSecondary }]}>
    Search for real Study Sakha learners by name or email to build your wake-up circle.
  </Text>
</View>
) : (
<View style={styles.listGap10}>
{friends.map((f) => (
  <View key={f.id} style={[styles.cardCompact, styles.rowBetweenCenter, { backgroundColor: G.surface, borderColor: G.border }]}>
    <View style={[styles.rowGap12, styles.flexShrink1]}>
      <View style={[styles.friendAvatar, { backgroundColor: G.accentPrimary }]}>
        <Text style={[styles.friendAvatarText, { color: G.accentPrimaryText }]}>{f.name.slice(0, 2).toUpperCase()}</Text>
      </View>
      <View style={styles.flexShrink1}>
        <View style={styles.rowCenter}>
          <Text numberOfLines={1} style={[styles.cardHeadingXs, { color: G.text }]}>
            {f.name}
          </Text>
          {f.streak > 0 && (
            <>
              <Flame size={11} color="#F59E0B" style={{ marginLeft: 5 }} />
              <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#F59E0B', marginLeft: 2 }}>
                {f.streak}d
              </Text>
            </>
          )}
        </View>
        <Text style={[styles.subText10, { color: G.textMuted }]} numberOfLines={1}>
          {f.exam} · Target {f.targetTime}{f.timeZone ? ` (${f.timeZone})` : ''}
        </Text>
        <View style={[styles.friendBadge, { backgroundColor: G.surfaceAlt }]}>
          <Text style={[styles.friendBadgeText, { color: G.textSecondary }]}>{f.status}</Text>
        </View>
      </View>
    </View>
    <View style={styles.rowGap6}>
      <TouchableOpacity
        disabled={f.nudged}
        activeOpacity={0.85}
        onPress={() => void handleCheerOrNudgeFriend(f.id, 'cheer')}
        style={[styles.cheerBtn, { backgroundColor: G.accentPrimary, opacity: f.nudged ? 0.55 : 1 }]}
      >
        <Bell size={13} color={G.accentPrimaryText} />
        <Text style={[styles.cheerBtnText, { color: G.accentPrimaryText }]}>{f.nudged ? 'Cheered' : 'Cheer'}</Text>
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.7}
        accessibilityLabel={`Remove ${f.name}`}
        onPress={() => void handleRemoveFriend(f.id)}
        style={styles.removeFriendBtn}
      >
        <LucideIcons.X size={15} color={G.textFaint} />
      </TouchableOpacity>
    </View>
  </View>
))}
</View>
)}
</ScrollView>
)}
</View>
);
};
// ============================================================================
// 10. ROOT MODULE SWITCHER & SHARED MODALS
// ============================================================================
const renderScreen = () => {
switch (activeScreen) {
case 'dashboard': return renderDashboardScreen();
case 'editor': return renderEditorScreen();
case 'editor-mission': return renderEditorMissionScreen();
case 'editor-sound': return renderEditorSoundScreen();
case 'ringing': return renderRingingScreen();
case 'morning': return renderMorningScreen();
case 'sleep': return renderSleepScreen();
case 'stats': return renderStatsScreen();
case 'history': return renderHistoryScreen();
case 'themes': return renderThemesScreen();
case 'settings': return renderSettingsScreen();
case 'friends': return renderFriendsScreen();
default: return renderDashboardScreen();
}
};
const { isTabletOrLarger, isShortViewport } = useResponsiveLayout();
const showGlobalBottomNav = Boolean(globalBottomNav) && activeScreen !== 'ringing';
const showFab = activeScreen === 'dashboard';
return (
<Shell active="Alarm" title="" scroll={false} tabletSidebarOnly>
<SafeAreaView
  edges={
    isTabletOrLarger
      ? showGlobalBottomNav
        ? ['top', 'right']
        : ['top', 'right', 'bottom']
      : showGlobalBottomNav
        ? ['top', 'right', 'left']
        : ['top', 'right', 'bottom', 'left']
  }
  style={{ flex: 1, backgroundColor: G.surface }}
>
<StatusBar
  barStyle={darkMode || activeScreen === 'ringing' ? 'light-content' : 'dark-content'}
  backgroundColor={activeScreen === 'ringing' ? activeTheme.colors[0] : G.surface}
/>
<View style={[styles.appShell, { backgroundColor: G.appBg }]}>
  {renderFixedHeader()}
  {renderHorizontalTabs()}
  <View style={{ flex: 1, position: 'relative' }}>
    <Animated.View style={[styles.screenStage, { backgroundColor: G.appBg, opacity: stageOpacity }]}>
      <ResponsiveContainer variant="narrow" padded={false} style={{ flex: 1 }} contentStyle={{ flex: 1 }}>
        {renderScreen()}
      </ResponsiveContainer>
    </Animated.View>
    {/* Centered Circular "+" FAB Directly Above Fixed Bottom Nav Bar */}
    <Animated.View
      pointerEvents={showFab ? 'box-none' : 'none'}
      style={[
        styles.fabHost,
        isTabletOrLarger && { left: undefined, right: Math.max(24, insets.right) },
        isShortViewport && { bottom: 12 },
        {
          opacity: fabAnim,
          transform: [
            {
              scale: fabAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0.95, 1],
              }),
            },
          ],
        },
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.88}
        onPress={() => openCreateAlarm()}
        accessibilityRole="button"
        accessibilityLabel="Add Alarm"
        testID="alarm-fab-add"
        style={[
          styles.fabButton,
          {
            backgroundColor: G.accentPrimary,
            borderColor: darkMode ? 'rgba(30, 41, 59, 0.92)' : 'rgba(255, 255, 255, 0.92)',
          },
        ]}
      >
        <LucideIcons.Plus size={20} color={G.accentPrimaryText} />
      </TouchableOpacity>
    </Animated.View>
  </View>
  {showGlobalBottomNav ? globalBottomNav : null}
</View>
{renderEditorModals()}
{/* Toast Pill */}
{!!toastMsg && (
<View style={[styles.toastPill, { top: Math.max(insets.top + 8, 16), backgroundColor: P.cardAlt, borderColor: P.border }]}>
<CheckCircle2 size={15} color={P.success} />
<Text style={{ color: P.text, fontSize: 12, fontWeight: '700' }}>
{toastMsg}
</Text>
</View>
)}
{/* Find & Add Real Study Friends Modal */}
<SSDSBottomSheet
  open={showInviteFriendModal}
  onClose={() => setShowInviteFriendModal(false)}
  title="Find Study Friends"
>
<Text variant="BodySecondary">
Search by name, username or email to send a friend request.
</Text>
<SSDSTextInput
value={inviteInput}
onChangeText={(text) => void handleSearchUsers(text)}
placeholder="Search name, username or email (min 2 chars)..."
autoCapitalize="none"
style={{ width: '100%' }}
/>
<View style={{ gap: 8 }}>
{userSearchLoading ? (
<Text style={{ fontSize: 12, color: P.textSecondary, textAlign: 'center', paddingVertical: 14 }}>Searching learners…</Text>
) : inviteInput.trim().length < 2 ? (
<Text style={{ fontSize: 12, color: P.textMuted, textAlign: 'center', paddingVertical: 14 }}>Type at least 2 characters to search.</Text>
) : userSearchResults.length === 0 ? (
<Text style={{ fontSize: 12, color: P.textMuted, textAlign: 'center', paddingVertical: 14 }}>No matching learners found.</Text>
) : (
userSearchResults.map((u) => {
const isDisabled = u.relationship_status !== 'none';
const label =
u.relationship_status === 'accepted'
? 'Friends'
: u.relationship_status === 'outgoing_pending'
? 'Requested'
: u.relationship_status === 'incoming_pending'
? 'Pending'
: 'Add';
return (
<SSDSBaseCard key={u.user_id} compact style={[styles.rowBetween, { backgroundColor: P.cardAlt }]}>
<View style={{ flex: 1, paddingRight: 8 }}>
<Text style={{ fontSize: 13, fontWeight: '700', color: P.text }}>{u.display_name}</Text>
<Text style={{ fontSize: 11, color: P.textSecondary }}>{u.exam_id ? u.exam_id.toUpperCase() : 'Study Sakha Learner'}</Text>
</View>
<SSDSButton
  disabled={isDisabled}
  onPress={() => void handleSendFriendRequest(u.user_id)}
  size="small"
  variant={isDisabled ? 'secondary' : 'primary'}
>
  {label}
</SSDSButton>
</SSDSBaseCard>
);
})
)}
</View>
</SSDSBottomSheet>

{/* Create Wake-Up Squad Modal */}
<SSDSBottomSheet
  open={showCreateSquadModal}
  onClose={() => setShowCreateSquadModal(false)}
  title="Create Wake-Up Squad"
>
<SSDSTextInput
value={squadNameInput}
onChangeText={setSquadNameInput}
placeholder="Squad name (e.g. 6 AM Polity Circle)"
style={{ width: '100%' }}
/>
<SSDSTextInput
value={squadTimeInput}
onChangeText={setSquadTimeInput}
placeholder="Target time (HH:MM)"
maxLength={5}
style={{ width: '100%' }}
/>
<Text variant="Overline" style={{ color: P.textMuted }}>INVITE ACCEPTED FRIENDS</Text>
<View style={{ gap: 8 }}>
{friends.map((f) => {
const checked = squadSelectedIds.includes(f.id);
return (
<SSDSBaseCard
  key={f.id}
  compact
  interactive
  selected={checked}
  onPress={() => setSquadSelectedIds((prev) => (checked ? prev.filter((id) => id !== f.id) : [...prev, f.id]))}
  accessibilityLabel={`${f.name}, ${checked ? 'selected for invitation' : 'not selected'}`}
>
<View style={styles.rowBetween}>
<Text style={{ fontSize: 13, fontWeight: '700', color: P.text }}>{f.name}</Text>
<Text style={{ fontSize: 11, fontWeight: '800', color: checked ? P.teal : P.textMuted }}>{checked ? 'Selected' : 'Tap to invite'}</Text>
</View>
</SSDSBaseCard>
);
})}
</View>
<SSDSButton onPress={() => void handleCreateSquad()} size="medium" variant="primary" fullWidth>
Create & Send Invites
</SSDSButton>
</SSDSBottomSheet>
</SafeAreaView>
</Shell>
);
}
// Default Export: Drop directly into your existing React Navigation Alarm Screen route
export function StudySakhaAlarmModule(props: StudySakhaAlarmModuleProps) {
return (
<AlarmStoreProvider>
<AlarmModuleInner {...props} />
</AlarmStoreProvider>
);
}
export default StudySakhaAlarmModule;
// ============================================================================
// 11. REACT NATIVE STYLESHEET (1:1 VISUAL PARITY WITH GEMINI PROTOTYPE)
// ============================================================================
const styles = StyleSheet.create({
fullScreen: { flex: 1 },
appShell: { flex: 1, position: 'relative' },
flex1: { flex: 1 },
flexShrink1: { flexShrink: 1 },
alignStart: { alignItems: 'flex-start' },
mb8: { marginBottom: 8 },
mt8: { marginTop: 8 },
pt4: { paddingTop: 4 },
pb6: { paddingBottom: 6 },
gap4: { gap: 4 },
gap6: { gap: 6 },
gap8: { gap: 8 },
gap10: { gap: 10 },
gap12: { gap: 12 },
gap14: { gap: 14 },
listGap10: { gap: 10 },
rowCenter: { flexDirection: 'row', alignItems: 'center' },
rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
rowBetweenStart: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
rowGap4: { flexDirection: 'row', alignItems: 'center', gap: 4 },
rowGap6: { flexDirection: 'row', alignItems: 'center', gap: 6 },
rowGap8: { flexDirection: 'row', alignItems: 'center', gap: 8 },
rowGap10: { flexDirection: 'row', alignItems: 'center', gap: 10 },
rowGap12: { flexDirection: 'row', alignItems: 'center', gap: 12 },
rowBetweenCenter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
dividerRowBetween: {
  borderTopWidth: 1,
  paddingTop: 12,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
},
dividerTopBlock: {
  borderTopWidth: 1,
  paddingTop: 12,
},
badgeWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
badgeWrapRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, flexShrink: 1 },

// Fixed Top Header
headerContainer: {
  borderBottomWidth: 1,
  zIndex: 20,
},
headerRow: {
  paddingHorizontal: 12,
  paddingVertical: 10,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
},
headerEditorRow: {
  paddingHorizontal: 16,
  paddingVertical: 12,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
},
headerLeftGroup: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 8,
  flex: 1,
  marginRight: 8,
},
iconCircleBtn: {
  width: 32,
  height: 32,
  borderRadius: 16,
  alignItems: 'center',
  justifyContent: 'center',
},
settingsIconBtn: {
  width: 36,
  height: 36,
  borderRadius: 18,
  alignItems: 'center',
  justifyContent: 'center',
},
headerTitleLg: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
headerTitle: { fontSize: 15.5, fontWeight: '700', letterSpacing: -0.2 },
headerTitleMd: { fontSize: 15, fontWeight: '700' },
headerSubtitle: { fontSize: 10.5, marginTop: 1 },
headerCancelBtn: { paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8 },
headerCancelText: { fontSize: 12.5, fontWeight: '600' },
headerSaveBtn: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 12 },
headerSaveText: { fontSize: 12.5, fontWeight: '600' },
headerDoneBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 12 },
headerDoneText: { fontSize: 11.5, fontWeight: '600' },

// Separate Transparent Horizontal Scrollable Tabs
tabsOuter: {
  backgroundColor: 'transparent',
  paddingTop: 10,
  paddingBottom: 6,
},
tabsTrack: {
  paddingHorizontal: 12,
  gap: 8,
  alignItems: 'center',
},
tabPill: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 6,
  paddingHorizontal: 14,
  paddingVertical: 8,
  borderRadius: 999,
  borderWidth: 1,
},
tabPillInactive: {
  shadowColor: '#0f172a',
  shadowOpacity: 0.04,
  shadowRadius: 2,
  shadowOffset: { width: 0, height: 1 },
  elevation: 1,
},
tabPillText: { fontSize: 11.5, fontWeight: '600' },

// Main Stage & Scroll Containers
screenStage: { flex: 1 },
homeScrollContent: {
  paddingHorizontal: 14,
  paddingTop: 8,
  paddingBottom: 92,
  gap: 14,
},
pageScrollContent: {
  paddingHorizontal: 14,
  paddingTop: 8,
  paddingBottom: 36,
  gap: 12,
},
subScreenScrollContent: {
  paddingHorizontal: 14,
  paddingTop: 12,
  paddingBottom: 36,
  gap: 12,
},

// Common Card Surfaces
gCard: {
  borderRadius: 16,
  borderWidth: 1,
  padding: 16,
  shadowColor: '#0f172a',
  shadowOpacity: 0.04,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 2 },
  elevation: 1,
},
cardCompact: {
  borderRadius: 16,
  borderWidth: 1,
  padding: 14,
  shadowColor: '#0f172a',
  shadowOpacity: 0.04,
  shadowRadius: 6,
  shadowOffset: { width: 0, height: 2 },
  elevation: 1,
},
emptyDashedCard: {
  borderRadius: 16,
  borderWidth: 1,
  borderStyle: 'dashed',
  padding: 24,
  alignItems: 'center',
},
emptyDashedTitle: { fontSize: 12, fontWeight: '600', textAlign: 'center' },
emptyDashedLink: { fontSize: 11, fontWeight: '600', marginTop: 10 },

// Compact Typography
boldSlate900: { fontSize: 12, fontWeight: '700' },
bodySlate700: { fontSize: 12, fontWeight: '500' },
bodySlate600: { fontSize: 11.5, lineHeight: 17 },
bodySlate500: { fontSize: 11.5, lineHeight: 17 },
subText11: { fontSize: 11, marginTop: 2 },
subText10: { fontSize: 10.5, marginTop: 2 },
microLabel: { fontSize: 9.5, fontWeight: '700', letterSpacing: 0.6, marginBottom: 4 },
microLabelMuted: { fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
cardHeadingLg: { fontSize: 14.5, fontWeight: '700' },
cardHeadingMd: { fontSize: 13.5, fontWeight: '700' },
cardHeadingSm: { fontSize: 13, fontWeight: '700' },
cardHeadingXs: { fontSize: 12.5, fontWeight: '700' },
settingRowTitle: { fontSize: 12.5, fontWeight: '700' },
fieldHeading: { fontSize: 11.5, fontWeight: '700', marginBottom: 6 },
ruleText: { fontSize: 12, fontWeight: '600' },

// Hero & Buttons
heroEmptyCenter: { alignItems: 'center', paddingVertical: 4 },
heroTitle: { fontSize: 14.5, fontWeight: '700' },
heroSubtitle: { fontSize: 11, marginTop: 2, marginBottom: 12, textAlign: 'center' },
heroAddRow: { width: '100%', alignItems: 'flex-start' },
primaryBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 12 },
primaryBtnText: { fontSize: 11.5, fontWeight: '600' },
primaryIconBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12 },
secondaryIconBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, borderWidth: 1 },
secondaryBtnText: { fontSize: 11.5, fontWeight: '600' },
activeBadge: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 5,
  backgroundColor: '#ecfdf5',
  paddingHorizontal: 8,
  paddingVertical: 3,
  borderRadius: 999,
  alignSelf: 'flex-start',
},
activeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#10b981' },
activeBadgeText: { fontSize: 10, fontWeight: '600', color: '#047857' },
heroTimeRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 8 },
heroTimeNum: { fontSize: 25, fontWeight: '800', letterSpacing: -0.5 },
heroTimePeriod: { fontSize: 12, fontWeight: '700' },
heroNextText: { fontSize: 11, marginTop: 4 },

// Home Alarms List
sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2 },
sectionHeaderTitle: { fontSize: 14.5, fontWeight: '700' },
bulkActionText: { fontSize: 11.5, fontWeight: '600' },
segmentedBar4: { flexDirection: 'row', padding: 4, borderRadius: 12, gap: 4 },
segmentedItem: { flex: 1, paddingVertical: 6, paddingHorizontal: 4, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
segmentedItemActive: {
  shadowColor: '#0f172a',
  shadowOpacity: 0.06,
  shadowRadius: 3,
  shadowOffset: { width: 0, height: 1 },
  elevation: 1,
},
segmentedText: { fontSize: 11, fontWeight: '600' },
alarmCard: {
  borderRadius: 16,
  borderWidth: 1,
  paddingHorizontal: 14,
  paddingVertical: 12,
  shadowColor: '#0f172a',
  shadowOpacity: 0.04,
  shadowRadius: 6,
  shadowOffset: { width: 0, height: 2 },
  elevation: 1,
},
catBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
catBadgeText: { fontSize: 10, fontWeight: '600' },
missionBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#fff1f2', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
missionBadgeText: { fontSize: 10, fontWeight: '600', color: '#e11d48' },
dotsBtn: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
alarmTimeRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
alarmTimeNum: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
alarmTimePeriod: { fontSize: 11.5, fontWeight: '700' },
alarmRepeatText: { fontSize: 11, marginTop: 4 },

// Custom Toggle Switch (40x22)
toggleTrack: { width: 40, height: 22, borderRadius: 999, justifyContent: 'center', padding: 3 },
toggleThumb: {
  width: 16,
  height: 16,
  borderRadius: 8,
  backgroundColor: '#ffffff',
  shadowColor: '#000000',
  shadowOpacity: 0.18,
  shadowRadius: 2,
  shadowOffset: { width: 0, height: 1 },
  elevation: 2,
},

// Sleep, Analytics & History
grid2: { flexDirection: 'row', gap: 10 },
grid3: { flexDirection: 'row', gap: 8 },
grid4: { flexDirection: 'row', gap: 8 },
sleepTimeInput: {
  borderWidth: 1,
  borderRadius: 12,
  paddingVertical: 8,
  paddingHorizontal: 10,
  textAlign: 'center',
  fontSize: 15,
  fontWeight: '800',
},
outlineSmallBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1 },
outlineSmallBtnText: { fontSize: 11, fontWeight: '700' },
ambientBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, borderWidth: 1 },
ambientBtnText: { fontSize: 11, fontWeight: '600' },
statCardCenter: { flex: 1, borderRadius: 16, borderWidth: 1, padding: 12, alignItems: 'center' },
statLabel: { fontSize: 10, fontWeight: '500' },
statValMd: { fontSize: 14, fontWeight: '800', marginTop: 4 },
statValLg: { fontSize: 17, fontWeight: '800', marginTop: 4 },
chartHintText: { fontSize: 10, fontWeight: '600' },
footnoteText: { fontSize: 9.5, marginTop: 4, lineHeight: 14 },
analyticsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
analyticsStatCard: { width: '31.5%', flexGrow: 1, borderRadius: 16, borderWidth: 1, padding: 12 },
emeraldPill: { backgroundColor: '#ecfdf5', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
emeraldPillText: { fontSize: 10, fontWeight: '600', color: '#047857' },
searchWrap: { position: 'relative', justifyContent: 'center' },
searchIconPos: { position: 'absolute', left: 12, zIndex: 2 },
searchInput: { borderWidth: 1, borderRadius: 12, paddingLeft: 36, paddingRight: 12, paddingVertical: 9, fontSize: 12 },
scrollFilterOuter: { padding: 4, borderRadius: 12 },
scrollFilterBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
statusPillText: { fontSize: 10.5, fontWeight: '600' },
metaChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
metaChipText: { fontSize: 10, fontWeight: '500' },
metaChipBold: { fontSize: 10, fontWeight: '600' },

// Friends & Settings
targetWakeInput: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6, fontSize: 12, fontWeight: '700', minWidth: 66, textAlign: 'center' },
alertInnerCard: { borderWidth: 1, borderRadius: 12, padding: 12 },
alertTitle: { fontSize: 12, fontWeight: '700' },
amberBadge: { backgroundColor: '#fffbeb', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
amberBadgeText: { fontSize: 9.5, fontWeight: '700', color: '#92400e', letterSpacing: 0.4 },
friendAvatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
friendAvatarText: { fontSize: 12, fontWeight: '700' },
friendBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, alignSelf: 'flex-start', marginTop: 4 },
friendBadgeText: { fontSize: 9.5, fontWeight: '600' },
cheerBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12 },
cheerBtnText: { fontSize: 11, fontWeight: '600' },
removeFriendBtn: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
premiumBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, alignSelf: 'flex-start', marginBottom: 8 },
premiumBadgeText: { fontSize: 9.5, fontWeight: '700', letterSpacing: 0.5 },
paletteIconBox: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
dangerBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#e11d48', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12 },
dangerBtnText: { fontSize: 12, fontWeight: '600', color: '#ffffff' },

// Editor, Wheel, Heavy Sleeper & Sound
formatToggleBtn: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1 },
formatToggleText: { fontSize: 10.5, fontWeight: '600' },
wheelColumnsRow: {
  height: WHEEL_ITEM_HEIGHT * 5,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  position: 'relative',
  overflow: 'hidden',
  marginTop: 4,
},
wheelSelectionBand: {
  position: 'absolute',
  left: 10,
  right: 10,
  top: WHEEL_ITEM_HEIGHT * 2,
  height: WHEEL_ITEM_HEIGHT,
  borderRadius: 11,
  borderWidth: 1.5,
},
wheelColumnWrap: { flex: 1, height: WHEEL_ITEM_HEIGHT * 5, alignItems: 'center' },
wheelColumnScroll: { width: '100%' },
wheelItem: { height: WHEEL_ITEM_HEIGHT, alignItems: 'center', justifyContent: 'center' },
wheelColon: { fontSize: 20, fontWeight: '800', paddingHorizontal: 4 },
wheelHint: { fontSize: 9.5, textAlign: 'center', marginTop: 4 },
editorSectionRow: {
  borderRadius: 16,
  borderWidth: 1,
  paddingHorizontal: 16,
  paddingVertical: 14,
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  shadowColor: '#0f172a',
  shadowOpacity: 0.03,
  shadowRadius: 5,
  shadowOffset: { width: 0, height: 2 },
  elevation: 1,
},
neutralIconBox: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
dimmedSection: { opacity: 0.6 },
dimmedHalf: { opacity: 0.45 },
missionOptionCard: { borderRadius: 16, borderWidth: 1, padding: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
missionNameText: { fontSize: 12, fontWeight: '700' },
missionDescText: { fontSize: 10, marginTop: 2 },
missionTagPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
missionTagText: { fontSize: 9.5, fontWeight: '600' },
countPill: { flex: 1, paddingVertical: 7, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
countPillText: { fontSize: 11.5, fontWeight: '700' },
stepsTargetBox: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
soundCardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
soundCardGridItem: { width: '48%', flexGrow: 1, borderRadius: 16, borderWidth: 1, padding: 12 },
playCircleBtn: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
soundCardTitle: { fontSize: 12.5, fontWeight: '700', marginTop: 12 },
soundCardSub: { fontSize: 9.5, marginTop: 2 },
systemRingtoneRow: { borderRadius: 12, borderWidth: 1, padding: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
sliderContainer: { height: 26, justifyContent: 'center', position: 'relative' },
sliderTrackBg: { height: 5, borderRadius: 999, overflow: 'hidden' },
sliderTrackFill: { height: '100%', borderRadius: 999 },
sliderThumb: {
  position: 'absolute',
  width: 18,
  height: 18,
  borderRadius: 9,
  marginLeft: -9,
  borderWidth: 2.5,
  borderColor: '#ffffff',
  shadowColor: '#0f172a',
  shadowOpacity: 0.28,
  shadowRadius: 4,
  shadowOffset: { width: 0, height: 1 },
  elevation: 3,
},

// Centered Floating "+" FAB
fabHost: {
  position: 'absolute',
  bottom: 14,
  left: 0,
  right: 0,
  alignItems: 'center',
  zIndex: 30,
},
fabButton: {
  width: 48,
  height: 48,
  borderRadius: 24,
  alignItems: 'center',
  justifyContent: 'center',
  borderWidth: 4,
  shadowColor: '#0f172a',
  shadowOpacity: 0.28,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 5 },
  elevation: 6,
},

// Bottom Sheet Modals
modalOverlay: { flex: 1, justifyContent: 'flex-end' },
modalBackdropOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(15, 23, 42, 0.42)' },
modalSheet: {
  borderTopLeftRadius: 24,
  borderTopRightRadius: 24,
  maxHeight: '85%',
  paddingHorizontal: 16,
  paddingTop: 10,
  paddingBottom: 22,
  shadowColor: '#0f172a',
  shadowOpacity: 0.16,
  shadowRadius: 18,
  shadowOffset: { width: 0, height: -6 },
  elevation: 10,
},
modalHandle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 12 },
modalHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
modalTitle: { fontSize: 15, fontWeight: '700' },
modalFieldLabel: { fontSize: 10.5, fontWeight: '700', letterSpacing: 0.5, marginBottom: 6 },
modalInput: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, fontSize: 12.5 },
modalOptionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1 },
smallIconBox: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
modalPrimaryBtn: { paddingVertical: 11, borderRadius: 12, alignItems: 'center' },
modalPrimaryBtnText: { fontSize: 12.5, fontWeight: '600' },
daysGrid7: { flexDirection: 'row', gap: 6 },
dayPill: { flex: 1, height: 36, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
dayPillText: { fontSize: 11, fontWeight: '700' },
presetWrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
presetPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, borderWidth: 1 },
presetPillText: { fontSize: 11, fontWeight: '600' },
dateInputSmall: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, minWidth: 120, alignItems: 'center' },
systemRingtoneListBox: { borderWidth: 1, borderRadius: 16, padding: 6 },
systemRingtoneListRow: { paddingHorizontal: 12, paddingVertical: 11, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
ringtoneNameText: { fontSize: 13, fontWeight: '600' },
badge3d: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
badge3dText: { fontSize: 9, fontWeight: '700' },
radioOuter: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
radioOuterSelected: { borderColor: '#059669', backgroundColor: '#059669' },
radioInnerDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#ffffff' },
menuActionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 11, borderRadius: 12 },
menuActionText: { fontSize: 12.5, fontWeight: '600' },
confirmCancelBtn: { flex: 1, paddingVertical: 10, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
confirmCancelText: { fontSize: 12, fontWeight: '600' },
confirmDangerBtn: { flex: 1, paddingVertical: 10, borderRadius: 12, backgroundColor: '#e11d48', alignItems: 'center' },
confirmDangerText: { fontSize: 12, fontWeight: '600', color: '#ffffff' },

// Legacy / Shared Ringing, Themes & Toast Styles
heroCard: {
  borderRadius: 26,
  padding: 20,
  shadowColor: '#000',
  shadowOpacity: 0.18,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 6 },
  elevation: 6,
},
smallChipBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
miniBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
miniBadgeText: { fontSize: 10, fontWeight: '700' },
snoozeBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
sectionCard: { gap: 12 },
ringingPulseCircle: {
  position: 'absolute',
  alignSelf: 'center',
  top: '28%',
  width: 240,
  height: 240,
  borderRadius: 120,
  borderWidth: 2,
  borderColor: '#FFFFFF',
},
ringingClock: { fontSize: 64, fontWeight: '900', color: '#FFFFFF', letterSpacing: -2 },
glassPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999 },
glassPillText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
themeGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
themeCardWrap: { width: '48.2%', height: 98 },
themeCardInner: { flex: 1, borderRadius: 8, overflow: 'hidden', padding: 12, justifyContent: 'space-between' },
themeGroupPill: { backgroundColor: 'rgba(0,0,0,0.28)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
toastPill: {
  position: 'absolute',
  top: Platform.OS === 'ios' ? 56 : 16,
  alignSelf: 'center',
  flexDirection: 'row',
  alignItems: 'center',
  gap: 8,
  paddingHorizontal: 16,
  paddingVertical: 10,
  borderRadius: 18,
  elevation: 10,
},
});
