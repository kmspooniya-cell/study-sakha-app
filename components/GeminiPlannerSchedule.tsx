import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import {
  MaterialDatePickerModal,
  MaterialTimePickerModal,
  type ScheduleDatePickerTarget,
  type SchedulePickerTarget,
} from './MaterialSchedulePickers';
import { useTheme } from '../lib/theme';
import { TimeframeSection } from '../src/features/planner/components/TimeframeSection';
import {
  calculateTimeDuration,
  minutesToTime24,
  time24ToMinutes,
  type PlannerTimeframe,
} from '../src/features/planner/plannerSettings.types';

// ============================================================================
// 1. TYPES & PUBLIC INTERFACES
// ============================================================================

export type RepeatOptionId =
  | 'Not set'
  | 'Every day'
  | 'Every week'
  | 'Every 2 weeks'
  | 'Every month'
  | 'Every year'
  | 'Custom';

export type CustomRepeatUnit = 'day' | 'week' | 'month' | 'year';

export interface CustomRepeatConfig {
  every: number;
  unit: CustomRepeatUnit;
  weekdays: number[]; // 0 (Sun) - 6 (Sat)
}

export interface ScheduleData {
  allDay: boolean;
  startDate: Date;
  startDateKey: string;
  startMin: number;
  startTimeFormatted: string;
  endDate: Date;
  endDateKey: string;
  endMin: number;
  endTimeFormatted: string;
  durationMin: number;
  repeat: RepeatOptionId;
  repeatLabel: string;
  customRepeat: CustomRepeatConfig;
  repeatEndType: 'never' | 'date';
  repeatEndDate: Date;
  repeatEndFormatted: string;
}

export interface ScheduleInitialValues {
  startDate?: Date;
  startTime?: string;
  endDate?: Date;
  endTime?: string;
  allDay?: boolean;
  repeat?: RepeatOptionId;
  repeatEndType?: 'never' | 'date';
  repeatEndDate?: Date;
  customRepeat?: CustomRepeatConfig;
}

export interface StudySakhaScheduleProps {
  /** Initial date selected from your Study Sakha calendar */
  initialDate?: Date;
  /** Controlled values used when creating or editing a Planner entry */
  initialValues?: ScheduleInitialValues;
  syncKey?: string;
  availableContentWidth?: number;
  /** Optional callback fired whenever any schedule value changes */
  onChange?: (data: ScheduleData) => void;
  /** Keep the shared start/end controls without Planner-only schedule options. */
  pickerOnly?: boolean;
  /** Optional readymade timeframes for quick auto-fill inside Study Planner. */
  timeframes?: PlannerTimeframe[];
  /** Callback invoked when tapping "+ Manage" or the empty-state CTA in TimeframeSection. */
  onPressManageTimeframes?: () => void;
}

export interface StudySakhaScheduleRef {
  /** Returns current schedule data object */
  getData: () => ScheduleData;
  /** Updates Start & End date when user taps a date on calendar */
  setDate: (dateObj: Date) => void;
  /** Syncs End time when parent Duration (+/-) stepper changes */
  setDuration: (mins: number) => void;
  /** Resets the schedule section to default values for a date */
  reset: (dateObj?: Date) => void;
  /** Replaces the schedule section state with saved Planner values */
  setInitialValues: (values: ScheduleInitialValues) => void;
}

// ============================================================================
// 2. CONSTANTS & DATE/TIME HELPERS
// ============================================================================

const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const REPEAT_OPTIONS: { id: RepeatOptionId; label: string }[] = [
  { id: 'Not set', label: 'Not set' },
  { id: 'Every day', label: 'Every day' },
  { id: 'Every week', label: 'Every week' },
  { id: 'Every 2 weeks', label: 'Every 2 weeks' },
  { id: 'Every month', label: 'Every month' },
  { id: 'Every year', label: 'Every year' },
  { id: 'Custom', label: 'Custom' },
];

const CUSTOM_UNITS: { value: CustomRepeatUnit; label: string }[] = [
  { value: 'day', label: 'day(s)' },
  { value: 'week', label: 'week(s)' },
  { value: 'month', label: 'month(s)' },
  { value: 'year', label: 'year(s)' },
];

function makeDate(y: number, m: number, d: number): Date {
  return new Date(y, m, d, 0, 0, 0, 0);
}

function parseInitialDate(value: Date | undefined, fallback: Date): Date {
  if (!value) return makeDate(fallback.getFullYear(), fallback.getMonth(), fallback.getDate());
  return makeDate(value.getFullYear(), value.getMonth(), value.getDate());
}

function parseInitialTime(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return fallback;
  return Number(match[1]) * 60 + Number(match[2]);
}

function toKey(dt: Date): string {
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

function addDays(dt: Date, offset: number): Date {
  return makeDate(dt.getFullYear(), dt.getMonth(), dt.getDate() + offset);
}

function dateOrdinal(dt: Date): number {
  return Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()) / 86400000;
}

function computeScheduleDurationMinutes(
  sDate: Date,
  sMin: number,
  eDate: Date,
  eMin: number,
  isAllDay: boolean,
): number {
  if (isAllDay) return 1440;
  const dayDiff = Math.round(dateOrdinal(eDate) - dateOrdinal(sDate));
  return Math.max(0, dayDiff * 1440 + (eMin - sMin));
}

function addMonthsClamped(dt: Date, offset: number): Date {
  const monthIndex = dt.getFullYear() * 12 + dt.getMonth() + offset;
  const year = Math.floor(monthIndex / 12);
  const month = monthIndex - year * 12;
  const lastDay = new Date(year, month + 1, 0).getDate();
  return makeDate(year, month, Math.min(dt.getDate(), lastDay));
}

function addYearsClamped(dt: Date, offset: number): Date {
  const year = dt.getFullYear() + offset;
  const lastDay = new Date(year, dt.getMonth() + 1, 0).getDate();
  return makeDate(year, dt.getMonth(), Math.min(dt.getDate(), lastDay));
}

function nextMonthlyOccurrence(startDate: Date, referenceDate: Date, interval: number): Date {
  const elapsedMonths = (referenceDate.getFullYear() - startDate.getFullYear()) * 12
    + referenceDate.getMonth() - startDate.getMonth();
  let intervalCount = Math.floor(elapsedMonths / interval);
  let candidate = addMonthsClamped(startDate, intervalCount * interval);
  while (candidate <= referenceDate) {
    intervalCount += 1;
    candidate = addMonthsClamped(startDate, intervalCount * interval);
  }
  return candidate;
}

function nextYearlyOccurrence(startDate: Date, referenceDate: Date, interval: number): Date {
  let intervalCount = Math.floor((referenceDate.getFullYear() - startDate.getFullYear()) / interval);
  let candidate = addYearsClamped(startDate, intervalCount * interval);
  while (candidate <= referenceDate) {
    intervalCount += 1;
    candidate = addYearsClamped(startDate, intervalCount * interval);
  }
  return candidate;
}

export function getNextRepeatOccurrence(
  startDate: Date,
  repeat: RepeatOptionId,
  customRepeat: CustomRepeatConfig,
  referenceDate: Date,
): Date {
  const start = makeDate(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
  const reference = referenceDate > start
    ? makeDate(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate())
    : start;
  const daysSinceStart = dateOrdinal(reference) - dateOrdinal(start);
  const interval = Number.isFinite(customRepeat.every)
    ? Math.max(1, Math.trunc(customRepeat.every))
    : 1;
  const selectedWeekdays = customRepeat.weekdays.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6);
  const weekdays = selectedWeekdays.length ? selectedWeekdays : [start.getDay()];
  const weeklyOccurrence = (weekInterval: number) => {
    const currentWeek = Math.floor(daysSinceStart / 7);
    let activeWeek = Math.ceil(currentWeek / weekInterval) * weekInterval;
    while (true) {
      const dayOffsets = weekdays
        .map((day) => (day - start.getDay() + 7) % 7)
        .filter((offset) => activeWeek * 7 + offset > daysSinceStart)
        .sort((left, right) => left - right);
      const dayOffset = dayOffsets[0];
      if (dayOffset !== undefined) return addDays(start, activeWeek * 7 + dayOffset);
      activeWeek += weekInterval;
    }
  };
  const dailyOccurrence = (dayInterval: number) => {
    const intervalCount = Math.floor(daysSinceStart / dayInterval) + 1;
    return addDays(start, intervalCount * dayInterval);
  };
  const monthOccurrence = (monthInterval: number) => nextMonthlyOccurrence(start, reference, monthInterval);
  const yearOccurrence = (yearInterval: number) => nextYearlyOccurrence(start, reference, yearInterval);

  if (repeat === 'Every day') return dailyOccurrence(1);
  if (repeat === 'Every week') return weeklyOccurrence(1);
  if (repeat === 'Every 2 weeks') return weeklyOccurrence(2);
  if (repeat === 'Every month') return monthOccurrence(1);
  if (repeat === 'Every year') return yearOccurrence(1);
  if (repeat === 'Custom') {
    if (customRepeat.unit === 'day') return dailyOccurrence(interval);
    if (customRepeat.unit === 'week') return weeklyOccurrence(interval);
    if (customRepeat.unit === 'month') return monthOccurrence(interval);
    return yearOccurrence(interval);
  }
  return addDays(reference, 1);
}

const DATE_OPTIONS_MAX = makeDate(2035, 11, 31);

/** Kept as a data helper for planner recurrence tests; no wheel UI consumes it. */
export function createDateWheelOptions(centerDate: Date) {
  const firstDate = addDays(centerDate, -45);
  const lastDate = centerDate > DATE_OPTIONS_MAX ? centerDate : DATE_OPTIONS_MAX;
  const count = Math.floor((Date.UTC(lastDate.getFullYear(), lastDate.getMonth(), lastDate.getDate()) - Date.UTC(firstDate.getFullYear(), firstDate.getMonth(), firstDate.getDate())) / 86400000) + 1;
  return Array.from({ length: count }, (_, index) => {
    const date = addDays(firstDate, index);
    return { value: date, key: toKey(date), label: `${DAYS_SHORT[date.getDay()]}, ${MONTHS_SHORT[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}` };
  });
}


function formatRepeatEndDate(dt: Date): string {
  return `${dt.getMonth() + 1}/${dt.getDate()}/${dt.getFullYear()}`;
}

function minsToParts(totalMins: number) {
  const norm = ((totalMins % 1440) + 1440) % 1440;
  const h24 = Math.floor(norm / 60);
  const min = norm % 60;
  const period: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return {
    h12,
    min,
    period,
    str: `${h12}:${String(min).padStart(2, '0')} ${period}`,
  };
}

// ============================================================================
// 3. CUSTOM GREEN TOGGLE SWITCH (Exact Screenshot 2 Visuals)
// ============================================================================

interface AllDayToggleProps {
  value: boolean;
  onToggle: () => void;
}

/* Animated.Value is a mutable native driver handle by design. */
/* eslint-disable react-hooks/refs */
const AllDayToggle: React.FC<AllDayToggleProps> = ({ value, onToggle }) => {
  const anim = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: value ? 1 : 0,
      duration: 180,
      useNativeDriver: false,
    }).start();
  }, [value, anim]);

  const bgColor = anim.interpolate({
    inputRange: [0, 1],
    outputRange: ['#e2e8f0', '#00897b'],
  });

  const thumbTranslateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 18],
  });

  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel="Toggle All day"
    >
      <Animated.View style={[styles.toggleTrack, { backgroundColor: bgColor }]}>
        <Animated.View
          style={[styles.toggleThumb, { transform: [{ translateX: thumbTranslateX }] }]}
        />
      </Animated.View>
    </Pressable>
  );
};
/* eslint-enable react-hooks/refs */

const ScheduleSunIcon: React.FC<{ size?: number; color?: string }> = ({ size = 18, color = '#94A3B8' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="4" stroke={color} strokeWidth={1.75} />
    <Path
      d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"
      stroke={color}
      strokeWidth={1.75}
      strokeLinecap="round"
    />
  </Svg>
);

const ScheduleCalendarIcon: React.FC<{ size?: number; color?: string }> = ({ size = 15, color = '#94A3B8' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x="3" y="4" width="18" height="18" rx="2.5" stroke={color} strokeWidth={1.75} />
    <Path d="M16 2v4M8 2v4M3 10h18" stroke={color} strokeWidth={1.75} strokeLinecap="round" />
  </Svg>
);

const ScheduleClockIcon: React.FC<{ size?: number; color?: string }> = ({ size = 15, color = '#94A3B8' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth={1.75} />
    <Path d="M12 7v5l3.2 2" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const ScheduleRepeatIcon: React.FC<{ size?: number; color?: string }> = ({ size = 18, color = '#94A3B8' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M17 2l4 4-4 4M3 11V9a4 4 0 014-4h14M7 22l-4-4 4-4M21 13v2a4 4 0 01-4 4H3"
      stroke={color}
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const ScheduleChevronRightIcon: React.FC<{ size?: number; color?: string }> = ({ size = 15, color = '#94A3B8' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M9 18l6-6-6-6" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const ScheduleCheckIcon: React.FC<{ size?: number; color?: string }> = ({ size = 18, color = '#94A3B8' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M5 13l4 4L19 7" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

// ============================================================================
// 5. MAIN SCHEDULE SECTION COMPONENT
// ============================================================================

const StudySakhaScheduleSection = forwardRef<StudySakhaScheduleRef, StudySakhaScheduleProps>(
  ({ initialDate, initialValues, syncKey, availableContentWidth, onChange, pickerOnly = false, timeframes, onPressManageTimeframes }, ref) => {
    const themeContext = useTheme() as Partial<ReturnType<typeof useTheme>> | undefined;
    const isDark = themeContext?.scheme === 'dark';
    const colors = themeContext?.colors;
    const primaryTextColor = isDark ? (colors?.textPrimary ?? '#F1F5F9') : '#334155';
    const sectionLabelColor = isDark ? (colors?.textSecondary ?? '#CBD5E1') : '#64748B';
    const microLabelColor = isDark ? (colors?.textMuted ?? '#94A3B8') : '#94A3B8';
    const iconColor = isDark ? (colors?.textMuted ?? '#94A3B8') : '#94A3B8';
    const tileBgColor = isDark ? (colors?.surfaceAlt ?? '#1B222E') : '#F1F4F8';
    const dividerColor = isDark ? (colors?.borderSubtle ?? '#1E2634') : '#F1F5F9';
    const compactTiles = typeof availableContentWidth === 'number' && availableContentWidth > 0 && availableContentWidth < 340;
    const today = useMemo(() => {
      const n = new Date();
      return makeDate(n.getFullYear(), n.getMonth(), n.getDate());
    }, []);
    const baseDate = useMemo(() => {
      if (!initialDate) return today;
      return makeDate(
        initialDate.getFullYear(),
        initialDate.getMonth(),
        initialDate.getDate()
      );
    }, [initialDate, today]);

    // ------------------------------------------------------------------------
    // CORE SCHEDULE STATE
    // ------------------------------------------------------------------------
    const [allDay, setAllDay] = useState<boolean>(initialValues?.allDay ?? false);
    const [startDate, setStartDate] = useState<Date>(() => parseInitialDate(initialValues?.startDate, baseDate));
    const [startMin, setStartMin] = useState<number>(() => parseInitialTime(initialValues?.startTime, 9 * 60)); // 9:00 AM
    const [endDate, setEndDate] = useState<Date>(() => parseInitialDate(initialValues?.endDate, parseInitialDate(initialValues?.startDate, baseDate)));
    const [endMin, setEndMin] = useState<number>(() => parseInitialTime(initialValues?.endTime, 10 * 60)); // 10:00 AM
    const [durationMin, setDurationMin] = useState<number>(() => {
      const initAllDay = initialValues?.allDay ?? false;
      const initStartDate = parseInitialDate(initialValues?.startDate, baseDate);
      const initEndDate = parseInitialDate(initialValues?.endDate, initStartDate);
      const initStartMin = parseInitialTime(initialValues?.startTime, 9 * 60);
      const initEndMin = parseInitialTime(initialValues?.endTime, 10 * 60);
      return computeScheduleDurationMinutes(initStartDate, initStartMin, initEndDate, initEndMin, initAllDay);
    });
    const [repeat, setRepeat] = useState<RepeatOptionId>(initialValues?.repeat ?? 'Not set');
    const [customEveryNum, setCustomEveryNum] = useState<number>(initialValues?.customRepeat?.every ?? 1);
    const [customEveryUnit, setCustomEveryUnit] = useState<CustomRepeatUnit>(initialValues?.customRepeat?.unit ?? 'week');
    const [customWeekdays, setCustomWeekdays] = useState<number[]>(initialValues?.customRepeat?.weekdays ?? [baseDate.getDay()]);
    const [customSummary, setCustomSummary] = useState<string>(initialValues?.customRepeat
      ? `Every ${initialValues.customRepeat.every} ${initialValues.customRepeat.unit}${initialValues.customRepeat.every === 1 ? '' : 's'}`
      : 'Every 1 week');
    const [repeatEndType, setRepeatEndType] = useState<'never' | 'date'>(initialValues?.repeatEndType ?? 'never');
    const [repeatEndDate, setRepeatEndDate] = useState<Date>(() => parseInitialDate(initialValues?.repeatEndDate, makeDate(2034, 0, 1)));

    const findMatchingTimeframeId = useCallback(
      (sMin: number, eMin: number, list?: PlannerTimeframe[]) => {
        if (!list || list.length === 0) return null;
        const start24 = minutesToTime24(sMin);
        const end24 = minutesToTime24(eMin);
        const match = list.find((tf) => tf.start === start24 && tf.end === end24);
        return match ? match.id : null;
      },
      []
    );

    const [selectedTimeframeId, setSelectedTimeframeId] = useState<string | null>(() => {
      if (initialValues?.allDay) return null;
      const initStartMin = parseInitialTime(initialValues?.startTime, 9 * 60);
      const initEndMin = parseInitialTime(initialValues?.endTime, 10 * 60);
      if (!timeframes || timeframes.length === 0) return null;
      const s24 = minutesToTime24(initStartMin);
      const e24 = minutesToTime24(initEndMin);
      return timeframes.find((tf) => tf.start === s24 && tf.end === e24)?.id ?? null;
    });

    const [timeFillAnim] = useState(() => new Animated.Value(0));
    const triggerTimeFillPulse = useCallback(() => {
      timeFillAnim.setValue(0);
      Animated.sequence([
        Animated.timing(timeFillAnim, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.timing(timeFillAnim, { toValue: 0, duration: 420, useNativeDriver: true }),
      ]).start();
    }, [timeFillAnim]);

    // ------------------------------------------------------------------------
    // SUB-POPUP VISIBILITY STATES
    // ------------------------------------------------------------------------
    const [datePickerTarget, setDatePickerTarget] = useState<ScheduleDatePickerTarget | null>(null);
    const [timePickerTarget, setTimePickerTarget] = useState<SchedulePickerTarget | null>(null);
    const [repeatMenuVisible, setRepeatMenuVisible] = useState<boolean>(false);
    const [customRepeatVisible, setCustomRepeatVisible] = useState<boolean>(false);

    // Draft state for Custom Repeat Modal
    const [draftCustomNumText, setDraftCustomNumText] = useState<string>('1');
    const [draftCustomUnit, setDraftCustomUnit] = useState<CustomRepeatUnit>('week');
    const [draftCustomWeekdays, setDraftCustomWeekdays] = useState<number[]>([baseDate.getDay()]);

    const endDateManuallySetRef = useRef<boolean>(false);

    const applyInitialValues = useCallback((values: ScheduleInitialValues, fallbackDate: Date) => {
      endDateManuallySetRef.current = false;
      const nextStartDate = parseInitialDate(values.startDate, fallbackDate);
      const nextEndDate = parseInitialDate(values.endDate, nextStartDate);
      const nextStartMin = parseInitialTime(values.startTime, 9 * 60);
      const nextEndMin = parseInitialTime(values.endTime, 10 * 60);
      const nextAllDay = values.allDay ?? false;
      const nextRepeat = values.repeat ?? 'Not set';
      const nextCustom = values.customRepeat;

      setAllDay(nextAllDay);
      setStartDate(nextStartDate);
      setStartMin(nextStartMin);
      setEndDate(nextEndDate);
      setEndMin(nextEndMin);
      if (!nextAllDay) {
        const diff = computeScheduleDurationMinutes(nextStartDate, nextStartMin, nextEndDate, nextEndMin, false);
        setDurationMin(diff > 0 ? diff : 60);
        setSelectedTimeframeId(findMatchingTimeframeId(nextStartMin, nextEndMin, timeframes));
      } else {
        setDurationMin(1440);
        setSelectedTimeframeId(null);
      }
      setRepeat(nextRepeat);
      setRepeatEndType(values.repeatEndType ?? 'never');
      setRepeatEndDate(parseInitialDate(values.repeatEndDate, makeDate(2034, 0, 1)));
      if (nextCustom) {
        setCustomEveryNum(nextCustom.every);
        setCustomEveryUnit(nextCustom.unit);
        setCustomWeekdays([...nextCustom.weekdays]);
        setCustomSummary(`Every ${nextCustom.every} ${nextCustom.unit}${nextCustom.every === 1 ? '' : 's'}`);
      } else {
        setCustomEveryNum(1);
        setCustomEveryUnit('week');
        setCustomWeekdays([nextStartDate.getDay()]);
        setCustomSummary('Every 1 week');
      }
    }, [findMatchingTimeframeId, timeframes]);

    /* Sync selectedTimeframeId if saved timeframes list changes (e.g., edited/deleted in Manage). */
    /* eslint-disable react-hooks/set-state-in-effect */
    useEffect(() => {
      if (allDay) {
        setSelectedTimeframeId(null);
        return;
      }
      setSelectedTimeframeId(findMatchingTimeframeId(startMin, endMin, timeframes));
    }, [allDay, endMin, findMatchingTimeframeId, startMin, timeframes]);
    /* eslint-enable react-hooks/set-state-in-effect */

    const synchronizedIdentityRef = useRef(syncKey ?? 'initial');
    /* Sync externally controlled schedule identity into this stateful section. */
    /* eslint-disable react-hooks/set-state-in-effect */
    useEffect(() => {
      const nextIdentity = syncKey ?? 'initial';
      if (synchronizedIdentityRef.current === nextIdentity) return;
      synchronizedIdentityRef.current = nextIdentity;
      if (initialValues) applyInitialValues(initialValues, baseDate);
    }, [applyInitialValues, baseDate, initialValues, syncKey]);
    /* eslint-enable react-hooks/set-state-in-effect */

    // ------------------------------------------------------------------------
    // PUBLIC PAYLOAD BUILDER & CHANGE NOTIFIER
    // ------------------------------------------------------------------------
    const buildPublicData = useCallback((): ScheduleData => {
      const repeatLabel = repeat === 'Custom' ? customSummary : repeat;
      return {
        allDay,
        startDate: new Date(startDate.getTime()),
        startDateKey: toKey(startDate),
        startMin,
        startTimeFormatted: minsToParts(startMin).str,
        endDate: new Date(endDate.getTime()),
        endDateKey: toKey(endDate),
        endMin,
        endTimeFormatted: minsToParts(endMin).str,
        durationMin,
        repeat,
        repeatLabel,
        customRepeat: {
          every: customEveryNum,
          unit: customEveryUnit,
          weekdays: [...customWeekdays],
        },
        repeatEndType,
        repeatEndDate: new Date(repeatEndDate.getTime()),
        repeatEndFormatted: formatRepeatEndDate(repeatEndDate),
      };
    }, [
      allDay,
      startDate,
      startMin,
      endDate,
      endMin,
      durationMin,
      repeat,
      customSummary,
      customEveryNum,
      customEveryUnit,
      customWeekdays,
      repeatEndType,
      repeatEndDate,
    ]);

    const onChangeRef = useRef(onChange);
    useEffect(() => {
      onChangeRef.current = onChange;
    }, [onChange]);

    const isFirstRender = useRef(true);
    useEffect(() => {
      if (isFirstRender.current) {
        isFirstRender.current = false;
        return;
      }
      if (onChangeRef.current) {
        try {
          onChangeRef.current(buildPublicData());
        } catch (err) {
          console.error('StudySakhaSchedule onChange error:', err);
        }
      }
    }, [buildPublicData]);

    // ------------------------------------------------------------------------
    // DURATION <-> START/END SYNC HELPERS
    // ------------------------------------------------------------------------
    const applyDurationFromStart = useCallback(
      (sDate: Date, sMin: number, newDurationMins: number) => {
        endDateManuallySetRef.current = false;
        const clamped = Math.max(5, Math.min(1440, newDurationMins));
        const totalMins = sMin + clamped;
        const dayOffset = Math.floor(totalMins / 1440);
        const nextEndMin = totalMins % 1440;
        const nextEndDate = addDays(sDate, dayOffset);

        setDurationMin(clamped);
        setEndDate(nextEndDate);
        setEndMin(nextEndMin);
      },
      []
    );

    // ------------------------------------------------------------------------
    // IMPERATIVE REF API (Matches StudySakhaSchedule JS API)
    // ------------------------------------------------------------------------
    useImperativeHandle(
      ref,
      () => ({
        getData: buildPublicData,
        setDate: (dateObj: Date) => {
          endDateManuallySetRef.current = false;
          const dt = makeDate(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
          setStartDate(dt);
          setEndDate(dt);
          setCustomWeekdays([dt.getDay()]);
        },
        setDuration: (mins: number) => {
          applyDurationFromStart(startDate, startMin, mins);
        },
        reset: (dateObj?: Date) => {
          endDateManuallySetRef.current = false;
          const dt = dateObj
            ? makeDate(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate())
            : today;
          setAllDay(false);
          setStartDate(dt);
          setEndDate(dt);
          setStartMin(9 * 60);
          setEndMin(10 * 60);
          setDurationMin(60);
          setRepeat('Not set');
          setRepeatEndType('never');
          setRepeatEndDate(makeDate(2034, 0, 1));
          setCustomWeekdays([dt.getDay()]);
          setCustomEveryNum(1);
          setCustomEveryUnit('week');
          setCustomSummary('Every 1 week');
        },
        setInitialValues: (values: ScheduleInitialValues) => {
          applyInitialValues(values, baseDate);
        },
      }),
      [applyDurationFromStart, applyInitialValues, baseDate, buildPublicData, startDate, startMin, today]
    );

    const commitDateValue = useCallback((target: 'start' | 'end', date: Date) => {
      const dateValue = makeDate(date.getFullYear(), date.getMonth(), date.getDate());
      if (target === 'start') {
        let nextEndDate = endDate;
        let nextEndMin = endMin;
        if (!endDateManuallySetRef.current) {
          nextEndDate = !allDay && startMin >= endMin ? addDays(dateValue, 1) : dateValue;
        } else {
          if (endDate.getTime() < dateValue.getTime()) {
            nextEndDate = dateValue;
          }
          if (!allDay && toKey(dateValue) === toKey(nextEndDate) && nextEndMin <= startMin) {
            const shifted = startMin + 60;
            if (shifted >= 1440) {
              nextEndDate = addDays(dateValue, 1);
              nextEndMin = shifted % 1440;
            } else {
              nextEndMin = shifted;
            }
          }
        }
        setStartDate(dateValue);
        if (nextEndDate.getTime() !== endDate.getTime()) setEndDate(nextEndDate);
        if (nextEndMin !== endMin) setEndMin(nextEndMin);
        setDurationMin(computeScheduleDurationMinutes(dateValue, startMin, nextEndDate, nextEndMin, allDay));
        return;
      }

      const nextStartDate = dateValue.getTime() < startDate.getTime() ? dateValue : startDate;
      endDateManuallySetRef.current = toKey(dateValue) > toKey(nextStartDate);
      setEndDate(dateValue);
      if (nextStartDate.getTime() !== startDate.getTime()) setStartDate(nextStartDate);
      setDurationMin(computeScheduleDurationMinutes(nextStartDate, startMin, dateValue, endMin, allDay));
    }, [allDay, endDate, endMin, startDate, startMin]);

    const commitTimeValue = useCallback((target: 'start' | 'end', minutes: number) => {
      if (target === 'start') {
        let nextEndDate = endDate;
        let nextEndMin = endMin;
        if (!endDateManuallySetRef.current) {
          if (minutes < endMin) {
            nextEndDate = makeDate(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
          } else {
            const shifted = minutes + 60;
            if (shifted >= 1440) {
              nextEndDate = addDays(startDate, 1);
              nextEndMin = shifted % 1440;
            } else {
              nextEndDate = makeDate(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
              nextEndMin = shifted;
            }
          }
        } else if (toKey(startDate) === toKey(endDate) && endMin <= minutes) {
          const shifted = minutes + 60;
          if (shifted >= 1440) {
            nextEndDate = addDays(startDate, 1);
            nextEndMin = shifted % 1440;
          } else {
            nextEndMin = shifted;
          }
        }
        setStartMin(minutes);
        if (nextEndDate.getTime() !== endDate.getTime()) setEndDate(nextEndDate);
        if (nextEndMin !== endMin) setEndMin(nextEndMin);
        setDurationMin(computeScheduleDurationMinutes(startDate, minutes, nextEndDate, nextEndMin, allDay));
        setSelectedTimeframeId(findMatchingTimeframeId(minutes, nextEndMin, timeframes));
        return;
      }

      let nextEndDate = endDate;
      if (!endDateManuallySetRef.current) {
        nextEndDate = minutes > startMin
          ? makeDate(startDate.getFullYear(), startDate.getMonth(), startDate.getDate())
          : addDays(startDate, 1);
      }
      setEndMin(minutes);
      if (nextEndDate.getTime() !== endDate.getTime()) setEndDate(nextEndDate);
      setDurationMin(computeScheduleDurationMinutes(startDate, startMin, nextEndDate, minutes, allDay));
      setSelectedTimeframeId(findMatchingTimeframeId(startMin, minutes, timeframes));
    }, [allDay, endDate, endMin, findMatchingTimeframeId, startDate, startMin, timeframes]);

    const handleSelectTimeframe = useCallback(
      (tf: PlannerTimeframe) => {
        if (selectedTimeframeId === tf.id && !allDay) {
          setSelectedTimeframeId(null);
          return;
        }
        if (allDay) setAllDay(false);
        endDateManuallySetRef.current = false;

        const nextStartMin = time24ToMinutes(tf.start, startMin);
        const nextEndMin = time24ToMinutes(tf.end, endMin);
        const { isOvernight, diff } = calculateTimeDuration(tf.start, tf.end);
        const nextEndDate = isOvernight
          ? addDays(startDate, 1)
          : makeDate(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());

        setSelectedTimeframeId(tf.id);
        setStartMin(nextStartMin);
        setEndMin(nextEndMin);
        setEndDate(nextEndDate);
        setDurationMin(diff);
        triggerTimeFillPulse();
      },
      [allDay, endMin, selectedTimeframeId, startDate, startMin, triggerTimeFillPulse]
    );

    const handleToggleAllDay = useCallback(() => {
      setAllDay((prev) => {
        const next = !prev;
        if (next) {
          setSelectedTimeframeId(null);
          setDurationMin(1440);
        } else {
          setDurationMin(computeScheduleDurationMinutes(startDate, startMin, endDate, endMin, false));
          setSelectedTimeframeId(findMatchingTimeframeId(startMin, endMin, timeframes));
        }
        return next;
      });
    }, [endDate, endMin, findMatchingTimeframeId, startDate, startMin, timeframes]);

    const openScheduleDatePicker = (target: SchedulePickerTarget) => setDatePickerTarget(target);
    const openScheduleTimePicker = (target: SchedulePickerTarget) => setTimePickerTarget(target);

    const handleOpenRepeatEnd = () => {
      setDatePickerTarget('repeatEnd');
    };

    // ------------------------------------------------------------------------
    // CUSTOM REPEAT HANDLERS
    // ------------------------------------------------------------------------
    const handleOpenCustomRepeat = () => {
      setDraftCustomNumText(String(customEveryNum));
      setDraftCustomUnit(customEveryUnit);
      setDraftCustomWeekdays([...customWeekdays]);
      setCustomRepeatVisible(true);
    };

    const toggleDraftWeekday = (dayIdx: number) => {
      setDraftCustomWeekdays((prev) => {
        if (prev.includes(dayIdx)) {
          return prev.length > 1 ? prev.filter((x) => x !== dayIdx) : prev;
        }
        return [...prev, dayIdx];
      });
    };

    const handleConfirmCustomRepeat = () => {
      const parsed = parseInt(draftCustomNumText, 10);
      const n = Number.isNaN(parsed) ? 1 : Math.max(1, Math.min(30, parsed));
      setCustomEveryNum(n);
      setCustomEveryUnit(draftCustomUnit);
      setCustomWeekdays(draftCustomWeekdays);
      setRepeat('Custom');
      setCustomSummary(n === 1 ? `Custom (Every ${draftCustomUnit})` : `Every ${n} ${draftCustomUnit}s`);
      setCustomRepeatVisible(false);
    };

    // ------------------------------------------------------------------------
    // FORMATTED DISPLAY VALUES
    // ------------------------------------------------------------------------
    const formatPickerDateLabel = (date: Date) => `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]} ${date.getFullYear()}`;
    const formatPickerTimeLabel = (minutes: number) => {
      const hour24 = Math.floor(minutes / 60) % 24;
      const hour12 = hour24 % 12 || 12;
      return `${String(hour12).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')} ${hour24 >= 12 ? 'PM' : 'AM'}`;
    };

    const isRepeating = repeat !== 'Not set';
    const repeatDisplayLabel = repeat === 'Custom' ? customSummary : repeat;
    const repeatEndPickerDate = repeatEndType === 'date'
      ? repeatEndDate
      : getNextRepeatOccurrence(
          startDate,
          repeat,
          { every: customEveryNum, unit: customEveryUnit, weekdays: customWeekdays },
          today,
        );

    // ------------------------------------------------------------------------
    // RENDER
    // ------------------------------------------------------------------------
    return (
      <View style={styles.wrapper}>
        {/* ================================================================ */}
        {/* MAIN SCHEDULE CONTENT (Single outer card provided by parent)     */}
        {/* ================================================================ */}
        <View style={styles.cardInner}>
          {/* ROW 1: All day + Green Toggle Switch */}
          {!pickerOnly ? (
            <>
              <View style={styles.allDayRow}>
                <View style={styles.rowLeftGroup}>
                  <ScheduleSunIcon size={18} color={iconColor} />
                  <Text style={[styles.rowLabel, { color: primaryTextColor }]}>All day</Text>
                </View>
                <AllDayToggle value={allDay} onToggle={handleToggleAllDay} />
              </View>
              {timeframes !== undefined && (
                <TimeframeSection
                  visible={!allDay}
                  timeframes={timeframes}
                  selectedTimeframeId={selectedTimeframeId}
                  onSelectTimeframe={handleSelectTimeframe}
                  onPressManage={onPressManageTimeframes ?? (() => undefined)}
                  isDark={isDark}
                />
              )}
              <View style={[styles.sectionDivider, { backgroundColor: dividerColor }]} />
            </>
          ) : null}

          <View style={[styles.scheduleSection, pickerOnly && styles.scheduleSectionFirst]}>
            <Text style={[styles.scheduleHeading, { color: sectionLabelColor }]}>Start</Text>
            <View style={[styles.pickerBoxesRow, compactTiles && styles.pickerBoxesRowCompact]}>
              <TouchableOpacity
                activeOpacity={0.75}
                accessibilityLabel="Start date"
                onPress={() => openScheduleDatePicker('start')}
                style={[styles.pickerBox, { backgroundColor: tileBgColor }, allDay && styles.pickerBoxFull]}
              >
                <Text style={[styles.pickerMicroLabel, { color: microLabelColor }]}>DATE</Text>
                <View style={styles.pickerValueLine}>
                  <ScheduleCalendarIcon size={15} color={iconColor} />
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.88}
                    style={[styles.pickerValue, { color: primaryTextColor }]}
                  >
                    {formatPickerDateLabel(startDate)}
                  </Text>
                </View>
              </TouchableOpacity>
              {!allDay && (
                <TouchableOpacity
                  activeOpacity={0.75}
                  accessibilityLabel="Start time"
                  onPress={() => openScheduleTimePicker('start')}
                  style={[styles.pickerBox, { backgroundColor: tileBgColor, overflow: 'hidden' }]}
                >
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      StyleSheet.absoluteFill,
                      {
                        backgroundColor: isDark ? '#334155' : '#CBD5E1',
                        opacity: timeFillAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 0.55] }),
                      },
                    ]}
                  />
                  <Text style={[styles.pickerMicroLabel, { color: microLabelColor }]}>TIME</Text>
                  <View style={styles.pickerValueLine}>
                    <ScheduleClockIcon size={15} color={iconColor} />
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.88}
                      style={[styles.pickerValue, { color: primaryTextColor }]}
                    >
                      {formatPickerTimeLabel(startMin)}
                    </Text>
                  </View>
                </TouchableOpacity>
              )}
            </View>
          </View>

          <View style={[styles.sectionDivider, { backgroundColor: dividerColor }]} />

          <View style={[styles.scheduleSection, pickerOnly && styles.scheduleSectionLast]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={[styles.scheduleHeading, { color: sectionLabelColor }]}>End</Text>
              {!allDay && toKey(endDate) > toKey(startDate) && (
                <View style={styles.nextDayBadge}>
                  <Text style={styles.nextDayBadgeText}>Next day</Text>
                </View>
              )}
            </View>
            <View style={[styles.pickerBoxesRow, compactTiles && styles.pickerBoxesRowCompact]}>
              <TouchableOpacity
                activeOpacity={0.75}
                accessibilityLabel="End date"
                onPress={() => openScheduleDatePicker('end')}
                style={[styles.pickerBox, { backgroundColor: tileBgColor }, allDay && styles.pickerBoxFull]}
              >
                <Text style={[styles.pickerMicroLabel, { color: microLabelColor }]}>DATE</Text>
                <View style={styles.pickerValueLine}>
                  <ScheduleCalendarIcon size={15} color={iconColor} />
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.88}
                    style={[styles.pickerValue, { color: primaryTextColor }]}
                  >
                    {formatPickerDateLabel(endDate)}
                  </Text>
                </View>
              </TouchableOpacity>
              {!allDay && (
                <TouchableOpacity
                  activeOpacity={0.75}
                  accessibilityLabel="End time"
                  onPress={() => openScheduleTimePicker('end')}
                  style={[styles.pickerBox, { backgroundColor: tileBgColor, overflow: 'hidden' }]}
                >
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      StyleSheet.absoluteFill,
                      {
                        backgroundColor: isDark ? '#334155' : '#CBD5E1',
                        opacity: timeFillAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 0.55] }),
                      },
                    ]}
                  />
                  <Text style={[styles.pickerMicroLabel, { color: microLabelColor }]}>TIME</Text>
                  <View style={styles.pickerValueLine}>
                    <ScheduleClockIcon size={15} color={iconColor} />
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.88}
                      style={[styles.pickerValue, { color: primaryTextColor }]}
                    >
                      {formatPickerTimeLabel(endMin)}
                    </Text>
                  </View>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* ROW 4 & 5: Repeat + Repeat end */}
          {!pickerOnly ? <>
            <View style={[styles.sectionDivider, { backgroundColor: dividerColor }]} />
            <View style={styles.repeatBlock}>
            <TouchableOpacity
              activeOpacity={0.65}
              onPress={() => setRepeatMenuVisible(true)}
              style={[styles.repeatRow, isRepeating && styles.repeatRowWithEnd]}
            >
              <View style={styles.rowLeftGroup}>
                <ScheduleRepeatIcon size={18} color={iconColor} />
                <Text style={[styles.repeatRowLabel, { color: primaryTextColor }]}>Repeat</Text>
              </View>

              <View style={styles.rowRightChevron}>
                <Text style={[styles.repeatValueText, { color: sectionLabelColor }, isRepeating && styles.repeatValueTextActive]}>
                  {repeatDisplayLabel}
                </Text>
                <ScheduleChevronRightIcon size={15} color={iconColor} />
              </View>
            </TouchableOpacity>

            {/* Repeat end (Visible automatically when Repeat != Not set) */}
            {isRepeating && (
              <TouchableOpacity
                activeOpacity={0.65}
                onPress={handleOpenRepeatEnd}
                style={styles.repeatEndRow}
              >
                  <Text style={[styles.repeatRowLabel, { color: primaryTextColor }]}>Repeat end</Text>
                <View style={styles.rowRightChevron}>
                  <Text style={[styles.repeatValueText, { color: sectionLabelColor }]}>
                    {repeatEndType === 'never' ? 'Never' : formatRepeatEndDate(repeatEndDate)}
                  </Text>
                  <ScheduleChevronRightIcon size={15} color={iconColor} />
                </View>
              </TouchableOpacity>
            )}
            </View>
          </> : null}
        </View>

        {/* ================================================================ */}
        {/* SUB-POPUP A: REPEAT FLOATING DROPDOWN MENU (Exact Screenshot 4)  */}
        {/* ================================================================ */}
        <Modal
          visible={repeatMenuVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setRepeatMenuVisible(false)}
        >
          <Pressable
            style={styles.repeatMenuBackdrop}
            onPress={() => setRepeatMenuVisible(false)}
          >
            <Pressable style={styles.repeatMenuCard} onPress={() => {}}>
              {REPEAT_OPTIONS.map((opt) => {
                const selected = repeat === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    activeOpacity={0.65}
                    style={styles.repeatMenuItem}
                    onPress={() => {
                      setRepeatMenuVisible(false);
                      if (opt.id === 'Custom') {
                        handleOpenCustomRepeat();
                      } else {
                        setRepeat(opt.id);
                      }
                    }}
                  >
                    <View style={styles.repeatCheckSlot}>
                      {selected && (
                        <ScheduleCheckIcon size={18} color="#94a3b8" />
                      )}
                    </View>
                    <Text style={styles.repeatMenuText}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </Pressable>
          </Pressable>
        </Modal>

        {/* ================================================================ */}
        {/* SUB-POPUP B: CUSTOM REPEAT MINI DIALOG                           */}
        {/* ================================================================ */}
        <Modal
          visible={customRepeatVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setCustomRepeatVisible(false)}
        >
          <Pressable
            style={styles.centeredDialogBackdrop}
            onPress={() => setCustomRepeatVisible(false)}
          >
            <Pressable style={styles.customRepeatCard} onPress={() => {}}>
              <Text style={styles.dialogTitle}>Custom repeat</Text>

              {/* Every [N] [day(s) | week(s) | month(s)] */}
              <View style={styles.customEveryRow}>
                <Text style={styles.customEveryLabel}>Every</Text>
                <TextInput
                  value={draftCustomNumText}
                  onChangeText={(txt) => setDraftCustomNumText(txt.replace(/[^0-9]/g, ''))}
                  keyboardType="number-pad"
                  maxLength={2}
                  style={styles.customNumInput}
                />
                <View style={styles.unitPillsWrap}>
                  {CUSTOM_UNITS.map((u) => {
                    const active = draftCustomUnit === u.value;
                    return (
                      <TouchableOpacity
                        key={u.value}
                        activeOpacity={0.75}
                        onPress={() => setDraftCustomUnit(u.value)}
                        style={[styles.unitPill, active && styles.unitPillActive]}
                      >
                        <Text
                          style={[
                            styles.unitPillText,
                            active && styles.unitPillTextActive,
                          ]}
                        >
                          {u.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Repeat on Weekdays (Shown when unit === 'week') */}
              {draftCustomUnit === 'week' && (
                <View style={styles.weekdaysSection}>
                  <Text style={styles.weekdaysHeading}>Repeat on</Text>
                  <View style={styles.weekdaysGrid}>
                    {WEEKDAY_LETTERS.map((ltr, idx) => {
                      const active = draftCustomWeekdays.includes(idx);
                      return (
                        <TouchableOpacity
                          key={`${ltr}-${idx}`}
                          activeOpacity={0.75}
                          onPress={() => toggleDraftWeekday(idx)}
                          style={[
                            styles.weekdayBtn,
                            active && styles.weekdayBtnActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.weekdayBtnText,
                              active && styles.weekdayBtnTextActive,
                            ]}
                          >
                            {ltr}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Actions */}
              <View style={styles.customDialogActions}>
                <TouchableOpacity
                  onPress={() => setCustomRepeatVisible(false)}
                  style={styles.dialogActionBtn}
                >
                  <Text style={styles.dialogCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleConfirmCustomRepeat}
                  style={styles.dialogActionBtn}
                >
                  <Text style={styles.dialogOkText}>OK</Text>
                </TouchableOpacity>
              </View>
            </Pressable>
          </Pressable>
        </Modal>

        <MaterialDatePickerModal
          visible={datePickerTarget !== null}
          target={datePickerTarget ?? 'start'}
          value={datePickerTarget === 'end' ? endDate : datePickerTarget === 'repeatEnd' ? repeatEndPickerDate : startDate}
          onCancel={() => setDatePickerTarget(null)}
          onConfirm={(date) => {
            const target = datePickerTarget;
            setDatePickerTarget(null);
            if (target === 'repeatEnd') {
              setRepeatEndType('date');
              setRepeatEndDate(makeDate(date.getFullYear(), date.getMonth(), date.getDate()));
            } else if (target) {
              commitDateValue(target, date);
            }
          }}
        />
        <MaterialTimePickerModal
          visible={timePickerTarget !== null}
          target={timePickerTarget ?? 'start'}
          valueMinutes={timePickerTarget === 'end' ? endMin : startMin}
          onCancel={() => setTimePickerTarget(null)}
          onConfirm={(minutes) => {
            const target = timePickerTarget;
            setTimePickerTarget(null);
            if (target) commitTimeValue(target, minutes);
          }}
        />
      </View>
    );
  }
);

StudySakhaScheduleSection.displayName = 'StudySakhaScheduleSection';

export default StudySakhaScheduleSection;

// ============================================================================
// 6. STYLESHEET
// ============================================================================

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },

  // Flat inner container (parent card supplies the single outer border & padding)
  cardInner: {
    width: '100%',
  },

  // Row 1: All day
  allDayRow: {
    paddingTop: 0,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '400',
    color: '#334155',
  },
  rowValue: {
    fontSize: 14,
    fontWeight: '400',
    color: '#334155',
    fontVariant: ['tabular-nums'],
  },

  // Custom Toggle Switch
  toggleTrack: {
    width: 48,
    height: 28,
    borderRadius: 14,
    padding: 3,
    justifyContent: 'center',
  },
  toggleThumb: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.18,
        shadowRadius: 2,
      },
      android: {
        elevation: 2,
      },
    }),
  },

  scheduleSection: { paddingVertical: 14, gap: 10 },
  scheduleSectionFirst: { paddingTop: 0 },
  scheduleSectionLast: { paddingBottom: 0 },
  scheduleHeading: { fontSize: 13, fontWeight: '500', color: '#64748B' },
  nextDayBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#ECFDF5',
  },
  nextDayBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#047857',
  },
  pickerBoxesRow: { flexDirection: 'row', gap: 10 },
  pickerBoxesRowCompact: { gap: 8 },
  pickerBox: { flex: 1, minWidth: 0, backgroundColor: '#F1F4F8', borderRadius: 12, paddingHorizontal: 11, paddingVertical: 11, gap: 6 },
  pickerBoxFull: { flexBasis: 0 },
  pickerMicroLabel: { color: '#94A3B8', fontSize: 10.5, fontWeight: '500', textTransform: 'uppercase', letterSpacing: 0.55 },
  pickerValueLine: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  pickerValue: {
    flex: 1,
    minWidth: 0,
    color: '#334155',
    fontSize: 14,
    fontWeight: '400',
    fontVariant: ['tabular-nums'],
    ...(Platform.OS === 'web' ? ({ whiteSpace: 'nowrap' } as Record<string, string>) : {}),
  },
  sectionDivider: { height: 1, backgroundColor: '#F1F5F9' },

  // Row 4 & 5: Repeat & Repeat End
  repeatBlock: {
    paddingVertical: 0,
  },
  repeatRowLabel: { fontSize: 15, fontWeight: '400', color: '#334155' },
  repeatRow: {
    paddingTop: 14,
    paddingBottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  repeatRowWithEnd: {
    paddingBottom: 10,
  },
  repeatSubLabel: {
    fontSize: 13,
    color: '#94a3b8',
    marginTop: 2,
  },
  rowRightChevron: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  repeatValueText: {
    fontSize: 14,
    fontWeight: '400',
    color: '#64748B',
    fontVariant: ['tabular-nums'],
  },
  repeatValueTextActive: { color: '#00897b', fontWeight: '500' },
  repeatEndRow: {
    paddingTop: 6,
    paddingBottom: 0,
    paddingLeft: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  // Sub-Popup A: Repeat Floating Menu
  repeatMenuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.16)',
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingHorizontal: 22,
  },
  repeatMenuCard: {
    width: 245,
    backgroundColor: '#ffffff',
    borderRadius: 22,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    ...Platform.select({
      ios: {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.2,
        shadowRadius: 24,
      },
      android: {
        elevation: 12,
      },
    }),
  },
  repeatMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 12,
  },
  repeatCheckSlot: {
    width: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repeatMenuText: {
    fontSize: 16,
    fontWeight: '400',
    color: '#0f172a',
  },

  // Shared Centered Dialog Backdrop
  centeredDialogBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  // Sub-Popup B: Custom Repeat Dialog
  customRepeatCard: {
    width: '100%',
    maxWidth: 330,
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 20,
    gap: 16,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.22,
        shadowRadius: 20,
      },
      android: {
        elevation: 14,
      },
    }),
  },
  dialogTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0f172a',
  },
  customEveryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  customEveryLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#475569',
  },
  customNumInput: {
    width: 50,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  unitPillsWrap: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    padding: 3,
    gap: 2,
  },
  unitPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitPillActive: {
    backgroundColor: '#ffffff',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.08,
        shadowRadius: 2,
      },
      android: {
        elevation: 1,
      },
    }),
  },
  unitPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
  },
  unitPillTextActive: {
    color: '#0f172a',
  },
  weekdaysSection: {
    gap: 8,
  },
  weekdaysHeading: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748b',
  },
  weekdaysGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  weekdayBtn: {
    flex: 1,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayBtnActive: {
    backgroundColor: '#1b1d21',
  },
  weekdayBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
  },
  weekdayBtnTextActive: {
    color: '#ffffff',
  },
  customDialogActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 16,
    paddingTop: 4,
  },
  dialogActionBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  dialogCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748b',
  },
  dialogOkText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0b726e',
  },

});
