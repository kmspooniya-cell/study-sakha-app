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
  FlatList,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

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
  /** Keep the shared start/end wheel controls without Planner-only schedule options. */
  pickerOnly?: boolean;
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

interface WheelItem<T> {
  value: T;
  label: string;
  key?: string;
}

// ============================================================================
// 2. CONSTANTS & DATE/TIME HELPERS
// ============================================================================

const MONTHS_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const WHEEL_ITEM_H = 44;
const WHEEL_VIEWPORT_H = 216;
const WHEEL_PADDING_V = (WHEEL_VIEWPORT_H - WHEEL_ITEM_H) / 2; // 86

const REPEAT_OPTIONS: Array<{ id: RepeatOptionId; label: string }> = [
  { id: 'Not set', label: 'Not set' },
  { id: 'Every day', label: 'Every day' },
  { id: 'Every week', label: 'Every week' },
  { id: 'Every 2 weeks', label: 'Every 2 weeks' },
  { id: 'Every month', label: 'Every month' },
  { id: 'Every year', label: 'Every year' },
  { id: 'Custom', label: 'Custom' },
];

const CUSTOM_UNITS: Array<{ value: CustomRepeatUnit; label: string }> = [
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

const DATE_WHEEL_MAX_DATE = makeDate(2035, 11, 31);

export function createDateWheelOptions(centerDate: Date): WheelItem<Date>[] {
  const firstDate = addDays(centerDate, -45);
  const lastDate = centerDate > DATE_WHEEL_MAX_DATE ? centerDate : DATE_WHEEL_MAX_DATE;
  const firstDay = Date.UTC(firstDate.getFullYear(), firstDate.getMonth(), firstDate.getDate());
  const lastDay = Date.UTC(lastDate.getFullYear(), lastDate.getMonth(), lastDate.getDate());
  const count = Math.floor((lastDay - firstDay) / 86400000) + 1;

  return Array.from({ length: count }, (_, index) => {
    const date = addDays(firstDate, index);
    const key = toKey(date);
    return {
      value: date,
      key,
      label: `${DAYS_SHORT[date.getDay()]}, ${MONTHS_SHORT[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`,
    };
  });
}

function formatRowShortDate(dt: Date): string {
  return `${DAYS_SHORT[dt.getDay()]}, ${dt.getMonth() + 1}/${dt.getDate()}`;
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

function partsToMins(h12: number, min: number, period: 'AM' | 'PM'): number {
  let h24 = h12 % 12;
  if (period === 'PM') h24 += 12;
  return h24 * 60 + min;
}

function daysInMonth(year: number, monthIdx: number): number {
  return new Date(year, monthIdx + 1, 0).getDate();
}

// ============================================================================
// 3. 3D DRUM WHEEL PICKER COMPONENT (60fps Animated Cylindrical Wheel)
// ============================================================================

interface DrumWheelProps<T> {
  items: WheelItem<T>[];
  selectedIndex: number;
  onSelectIndex: (index: number, item: WheelItem<T>) => void;
  flex?: number;
}

function DrumWheel<T>({ items, selectedIndex, onSelectIndex, flex = 1 }: DrumWheelProps<T>) {
  const scrollRef = useRef<FlatList<WheelItem<T>> | null>(null);
  const scrollY = useRef(new Animated.Value(selectedIndex * WHEEL_ITEM_H)).current;
  const lastCommittedIdx = useRef<number>(selectedIndex);
  const initialPositionedRef = useRef(false);

  // Sync scroll position when selectedIndex or items list changes externally
  useEffect(() => {
    const safeIdx = Math.max(0, Math.min(selectedIndex, Math.max(0, items.length - 1)));
    // A wheel's own live selection already matches lastCommittedIdx. Only correct
    // when its data or its externally controlled value changes.
    if (initialPositionedRef.current && safeIdx === lastCommittedIdx.current) return;
    const targetY = safeIdx * WHEEL_ITEM_H;
    scrollRef.current?.scrollToOffset({ offset: targetY, animated: false });
    scrollY.setValue(targetY);
    lastCommittedIdx.current = safeIdx;
    initialPositionedRef.current = true;
  }, [selectedIndex, items.length, scrollY]);

  const commitOffset = useCallback(
    (offsetY: number) => {
      if (!items.length) return;
      const rawIdx = Math.round(offsetY / WHEEL_ITEM_H);
      const clamped = Math.max(0, Math.min(rawIdx, items.length - 1));
      if (clamped !== lastCommittedIdx.current) {
        lastCommittedIdx.current = clamped;
        onSelectIndex(clamped, items[clamped]);
      }
    },
    [items, onSelectIndex]
  );

  const handleMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offset = e.nativeEvent.contentOffset.y;
    const index = Math.max(0, Math.min(Math.round(offset / WHEEL_ITEM_H), items.length - 1));
    const exactOffset = index * WHEEL_ITEM_H;
    if (Math.abs(offset - exactOffset) > 0.5) {
      scrollRef.current?.scrollToOffset({ offset: exactOffset, animated: false });
    }
    scrollY.setValue(exactOffset);
    commitOffset(exactOffset);
  };

  const handleScrollEndDrag = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offset = e.nativeEvent.contentOffset.y;
    const velocityY = e.nativeEvent.velocity?.y ?? 0;
    if (Math.abs(velocityY) < 0.05) handleMomentumEnd(e);
    else commitOffset(offset);
  };

  const handleTapItem = (idx: number) => {
    scrollRef.current?.scrollToOffset({ offset: idx * WHEEL_ITEM_H, animated: true });
    if (idx !== lastCommittedIdx.current && items[idx]) {
      lastCommittedIdx.current = idx;
      onSelectIndex(idx, items[idx]);
    }
  };

  return (
    <View style={[styles.wheelColumn, { flex }]}>
      <FlatList
        ref={scrollRef}
        data={items}
        keyExtractor={(item, idx) => `${item.key ?? item.label}-${idx}`}
        getItemLayout={(_data, index) => ({
          length: WHEEL_ITEM_H,
          offset: index * WHEEL_ITEM_H,
          index,
        })}
        initialNumToRender={9}
        maxToRenderPerBatch={12}
        windowSize={5}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        snapToInterval={WHEEL_ITEM_H}
        decelerationRate="fast"
        bounces={false}
        contentContainerStyle={styles.wheelContentContainer}
        scrollEventThrottle={16}
        onLayout={() => {
          if (!initialPositionedRef.current) {
            const targetY = Math.max(0, Math.min(selectedIndex, items.length - 1)) * WHEEL_ITEM_H;
            scrollRef.current?.scrollToOffset({ offset: targetY, animated: false });
            scrollY.setValue(targetY);
            lastCommittedIdx.current = Math.max(0, Math.min(selectedIndex, items.length - 1));
            initialPositionedRef.current = true;
          }
        }}
        onScroll={(e) => {
          const offset = e.nativeEvent.contentOffset.y;
          scrollY.setValue(offset);
          commitOffset(offset);
        }}
        onMomentumScrollEnd={handleMomentumEnd}
        onScrollEndDrag={handleScrollEndDrag}
        renderItem={({ item, index: idx }) => {
          const centerY = idx * WHEEL_ITEM_H;
          const inputRange = [
            centerY - WHEEL_ITEM_H * 2,
            centerY - WHEEL_ITEM_H,
            centerY,
            centerY + WHEEL_ITEM_H,
            centerY + WHEEL_ITEM_H * 2,
          ];

          const opacity = scrollY.interpolate({
            inputRange,
            outputRange: [0.22, 0.58, 1, 0.58, 0.22],
            extrapolate: 'clamp',
          });

          const scale = scrollY.interpolate({
            inputRange,
            outputRange: [0.76, 0.9, 1.05, 0.9, 0.76],
            extrapolate: 'clamp',
          });

          const rotateX = scrollY.interpolate({
            inputRange,
            outputRange: ['42deg', '18deg', '0deg', '-18deg', '-42deg'],
            extrapolate: 'clamp',
          });

          const isSelected = idx === selectedIndex;

          return (
            <Pressable
              onPress={() => handleTapItem(idx)}
              style={styles.wheelOptionRow}
            >
              <Animated.Text
                numberOfLines={1}
                style={[
                  styles.wheelOptionText,
                  isSelected && styles.wheelOptionTextSelected,
                  {
                    opacity,
                    transform: [{ perspective: 500 }, { rotateX }, { scale }],
                  },
                ]}
              >
                {item.label}
              </Animated.Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

// ============================================================================
// 4. CUSTOM GREEN TOGGLE SWITCH (Exact Screenshot 2 Visuals)
// ============================================================================

interface AllDayToggleProps {
  value: boolean;
  onToggle: () => void;
}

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
    outputRange: ['#e2e8f0', '#19c452'],
  });

  const thumbTranslateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 20],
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

// ============================================================================
// 5. MAIN SCHEDULE SECTION COMPONENT
// ============================================================================

const StudySakhaScheduleSection = forwardRef<StudySakhaScheduleRef, StudySakhaScheduleProps>(
  ({ initialDate, initialValues, syncKey, availableContentWidth, onChange, pickerOnly = false }, ref) => {
    const today = useMemo(() => {
      const n = new Date();
      return makeDate(n.getFullYear(), n.getMonth(), n.getDate());
    }, []);
    const todayKey = useMemo(() => toKey(today), [today]);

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
    const [startDate, setStartDate] = useState<Date>(parseInitialDate(initialValues?.startDate, baseDate));
    const [startMin, setStartMin] = useState<number>(parseInitialTime(initialValues?.startTime, 9 * 60)); // 9:00 AM
    const [endDate, setEndDate] = useState<Date>(parseInitialDate(initialValues?.endDate, baseDate));
    const [endMin, setEndMin] = useState<number>(parseInitialTime(initialValues?.endTime, 10 * 60)); // 10:00 AM
    const [durationMin, setDurationMin] = useState<number>(60);
    const [repeat, setRepeat] = useState<RepeatOptionId>(initialValues?.repeat ?? 'Not set');
    const [customEveryNum, setCustomEveryNum] = useState<number>(initialValues?.customRepeat?.every ?? 1);
    const [customEveryUnit, setCustomEveryUnit] = useState<CustomRepeatUnit>(initialValues?.customRepeat?.unit ?? 'week');
    const [customWeekdays, setCustomWeekdays] = useState<number[]>(initialValues?.customRepeat?.weekdays ?? [baseDate.getDay()]);
    const [customSummary, setCustomSummary] = useState<string>(initialValues?.customRepeat
      ? `Every ${initialValues.customRepeat.every} ${initialValues.customRepeat.unit}${initialValues.customRepeat.every === 1 ? '' : 's'}`
      : 'Every 1 week');
    const [repeatEndType, setRepeatEndType] = useState<'never' | 'date'>(initialValues?.repeatEndType ?? 'never');
    const [repeatEndDate, setRepeatEndDate] = useState<Date>(() => parseInitialDate(initialValues?.repeatEndDate, makeDate(2034, 0, 1)));

    // ------------------------------------------------------------------------
    // SUB-POPUP VISIBILITY STATES
    // ------------------------------------------------------------------------
    const [timeSheetTarget, setTimeSheetTarget] = useState<'start' | 'end' | null>(null);
    const [repeatMenuVisible, setRepeatMenuVisible] = useState<boolean>(false);
    const [customRepeatVisible, setCustomRepeatVisible] = useState<boolean>(false);
    const [repeatEndVisible, setRepeatEndVisible] = useState<boolean>(false);

    // Draft state for Custom Repeat Modal
    const [draftCustomNumText, setDraftCustomNumText] = useState<string>('1');
    const [draftCustomUnit, setDraftCustomUnit] = useState<CustomRepeatUnit>('week');
    const [draftCustomWeekdays, setDraftCustomWeekdays] = useState<number[]>([baseDate.getDay()]);

    // Draft state for Repeat End Wheel Dialog
    const startYear = useMemo(() => Math.min(2026, today.getFullYear()), [today]);
    const [draftReYear, setDraftReYear] = useState<number>(2034);
    const [draftReMonth, setDraftReMonth] = useState<number>(0);
    const [draftReDay, setDraftReDay] = useState<number>(1);

    // Date wheel base center (fixed when time sheet opens so wheel stays stable while scrolling)
    const [timeWheelCenterDate, setTimeWheelCenterDate] = useState<Date>(baseDate);

    const applyInitialValues = useCallback((values: ScheduleInitialValues, fallbackDate: Date) => {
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
        const diff = (nextEndDate.getTime() + nextEndMin * 60000)
          - (nextStartDate.getTime() + nextStartMin * 60000);
        setDurationMin(diff > 0 ? Math.round(diff / 60000) : 60);
      } else {
        setDurationMin(1440);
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
      setTimeWheelCenterDate(nextStartDate);
    }, []);

    const synchronizedIdentityRef = useRef(syncKey ?? 'initial');
    useEffect(() => {
      const nextIdentity = syncKey ?? 'initial';
      if (synchronizedIdentityRef.current === nextIdentity) return;
      synchronizedIdentityRef.current = nextIdentity;
      if (initialValues) applyInitialValues(initialValues, baseDate);
    }, [applyInitialValues, baseDate, initialValues, syncKey]);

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
        const clamped = Math.max(5, Math.min(1440, newDurationMins));
        const startMs = sDate.getTime() + sMin * 60000;
        const endDtObj = new Date(startMs + clamped * 60000);
        const nextEndDate = makeDate(
          endDtObj.getFullYear(),
          endDtObj.getMonth(),
          endDtObj.getDate()
        );
        const nextEndMin = endDtObj.getHours() * 60 + endDtObj.getMinutes();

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
          const dt = makeDate(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
          setStartDate(dt);
          setEndDate(dt);
          setCustomWeekdays([dt.getDay()]);
        },
        setDuration: (mins: number) => {
          applyDurationFromStart(startDate, startMin, mins);
        },
        reset: (dateObj?: Date) => {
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

    // ------------------------------------------------------------------------
    // WHEEL DATA MEMOS (Start/End Time Sheet)
    // ------------------------------------------------------------------------
    const timeDateOptions = useMemo<WheelItem<Date>[]>(() => {
      return createDateWheelOptions(timeWheelCenterDate);
    }, [timeWheelCenterDate]);

    const hourOptions = useMemo<WheelItem<number>[]>(
      () =>
        Array.from({ length: 12 }, (_, i) => {
          const val = i + 1;
          return { value: val, label: String(val).padStart(2, '0') };
        }),
      []
    );

    const minuteOptions = useMemo<WheelItem<number>[]>(
      () =>
        Array.from({ length: 60 }, (_, i) => ({
          value: i,
          label: String(i).padStart(2, '0'),
        })),
      []
    );

    const periodOptions = useMemo<WheelItem<'AM' | 'PM'>[]>(
      () => [
        { value: 'AM', label: 'AM' },
        { value: 'PM', label: 'PM' },
      ],
      []
    );

    // Active Start/End indices for the open Time Wheel Sheet
    const activeTimeDate = timeSheetTarget === 'end' ? endDate : startDate;
    const activeTimeMin = timeSheetTarget === 'end' ? endMin : startMin;
    const activeTimeParts = minsToParts(activeTimeMin);

    const activeDateIdx = useMemo(() => {
      const idx = timeDateOptions.findIndex((x) => x.key === toKey(activeTimeDate));
      return idx >= 0 ? idx : 45;
    }, [timeDateOptions, activeTimeDate]);

    const handleOpenTimeSheet = (target: 'start' | 'end') => {
      setTimeWheelCenterDate(target === 'start' ? startDate : endDate);
      setTimeSheetTarget(target);
    };

    const updateTimeFromWheel = useCallback(
      (nextDate: Date, nextH12: number, nextMin: number, nextPeriod: 'AM' | 'PM') => {
        if (!timeSheetTarget) return;

        if (allDay) {
          if (timeSheetTarget === 'start') {
            setStartDate(nextDate);
            if (endDate.getTime() < nextDate.getTime()) {
              setEndDate(makeDate(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate()));
            }
          } else {
            setEndDate(nextDate);
            if (nextDate.getTime() < startDate.getTime()) {
              setStartDate(
                makeDate(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate())
              );
            }
          }
          return;
        }

        const totalMins = partsToMins(nextH12, nextMin, nextPeriod);

        if (timeSheetTarget === 'start') {
          setStartDate(nextDate);
          setStartMin(totalMins);
          // Preserve current duration when Start changes
          applyDurationFromStart(nextDate, totalMins, durationMin);
        } else {
          setEndDate(nextDate);
          setEndMin(totalMins);
          const startMs = startDate.getTime() + startMin * 60000;
          const endMs = nextDate.getTime() + totalMins * 60000;
          const diffMins = Math.round((endMs - startMs) / 60000);
          if (diffMins > 0) {
            setDurationMin(diffMins);
          }
        }
      },
      [allDay, applyDurationFromStart, durationMin, endDate, startDate, startMin, timeSheetTarget]
    );

    // ------------------------------------------------------------------------
    // WHEEL DATA MEMOS (Repeat End Dialog)
    // ------------------------------------------------------------------------
    const reMonthOptions = useMemo<WheelItem<number>[]>(
      () => MONTHS_FULL.map((m, idx) => ({ value: idx, label: m })),
      []
    );

    const reYearOptions = useMemo<WheelItem<number>[]>(
      () =>
        Array.from({ length: 25 }, (_, i) => {
          const yr = startYear + i;
          return { value: yr, label: String(yr) };
        }),
      [startYear]
    );

    const reDayOptions = useMemo<WheelItem<number>[]>(() => {
      const maxD = daysInMonth(draftReYear, draftReMonth);
      return Array.from({ length: maxD }, (_, i) => ({
        value: i + 1,
        label: String(i + 1),
      }));
    }, [draftReYear, draftReMonth]);

    const handleOpenRepeatEnd = () => {
      setDraftReYear(repeatEndDate.getFullYear());
      setDraftReMonth(repeatEndDate.getMonth());
      setDraftReDay(repeatEndDate.getDate());
      setRepeatEndVisible(true);
    };

    const handleSelectReMonth = (_idx: number, item: WheelItem<number>) => {
      const nextMonth = item.value;
      const maxD = daysInMonth(draftReYear, nextMonth);
      setDraftReMonth(nextMonth);
      if (draftReDay > maxD) setDraftReDay(maxD);
    };

    const handleSelectReYear = (_idx: number, item: WheelItem<number>) => {
      const nextYear = item.value;
      const maxD = daysInMonth(nextYear, draftReMonth);
      setDraftReYear(nextYear);
      if (draftReDay > maxD) setDraftReDay(maxD);
    };

    const handleConfirmRepeatEnd = () => {
      const maxD = daysInMonth(draftReYear, draftReMonth);
      const safeD = Math.min(draftReDay, maxD);
      setRepeatEndDate(makeDate(draftReYear, draftReMonth, safeD));
      setRepeatEndVisible(false);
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
    const startDateStr = formatRowShortDate(startDate);
    const endDateStr = formatRowShortDate(endDate);
    const sameDay = toKey(startDate) === toKey(endDate);

    const displayStartVal = allDay
      ? startDateStr
      : `${startDateStr} ${minsToParts(startMin).str}`;

    const displayEndVal = allDay
      ? endDateStr
      : sameDay
      ? minsToParts(endMin).str
      : `${endDateStr} ${minsToParts(endMin).str}`;

    const isRepeating = repeat !== 'Not set';
    const repeatDisplayLabel = repeat === 'Custom' ? customSummary : repeat;

    // ------------------------------------------------------------------------
    // RENDER
    // ------------------------------------------------------------------------
    return (
      <View style={styles.wrapper}>
        {/* ================================================================ */}
        {/* MAIN SCHEDULE CARD (Exact Screenshot 2 Layout)                   */}
        {/* ================================================================ */}
        <View style={styles.card}>
          {/* ROW 1: All day + Green Toggle Switch */}
          {!pickerOnly ? <View style={styles.allDayRow}>
            <View style={styles.rowLeftGroup}>
              <Ionicons name="sunny-outline" size={20} color="#94a3b8" />
              <Text style={styles.rowLabel}>All day</Text>
            </View>
            <AllDayToggle value={allDay} onToggle={() => setAllDay((prev) => !prev)} />
          </View> : null}

          {/* ROW 2 & 3: Start & End with Vertical Dotted Connector */}
          <View style={styles.startEndBlock}>
            {/* Left Connector Column (Top Dot + Dotted Line + Bottom Dot) */}
            <View style={styles.connectorColumn}>
              <View style={styles.connectorDot} />
              <View style={styles.connectorDotsStack}>
                <View style={styles.miniDot} />
                <View style={styles.miniDot} />
                <View style={styles.miniDot} />
                <View style={styles.miniDot} />
                <View style={styles.miniDot} />
              </View>
              <View style={styles.connectorDot} />
            </View>

            {/* Right Clickable Start & End Rows */}
            <View style={styles.startEndRows}>
              <TouchableOpacity
                activeOpacity={0.65}
                onPress={() => handleOpenTimeSheet('start')}
                style={styles.dateTimeRow}
              >
                <Text style={styles.rowLabel}>Start</Text>
                <Text style={styles.rowValue}>{displayStartVal}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.65}
                onPress={() => handleOpenTimeSheet('end')}
                style={styles.dateTimeRow}
              >
                <Text style={styles.rowLabel}>End</Text>
                <Text style={styles.rowValue}>{displayEndVal}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* ROW 4 & 5: Repeat + Repeat end */}
          {!pickerOnly ? <View style={styles.repeatBlock}>
            <TouchableOpacity
              activeOpacity={0.65}
              onPress={() => setRepeatMenuVisible(true)}
              style={styles.repeatRow}
            >
              <View style={styles.rowLeftGroup}>
                <Ionicons name="repeat-outline" size={20} color="#94a3b8" />
                <View>
                  <Text style={styles.rowLabel}>Repeat</Text>
                  {isRepeating && (
                    <Text style={styles.repeatSubLabel}>{repeatDisplayLabel}</Text>
                  )}
                </View>
              </View>

              <View style={styles.rowRightChevron}>
                <Text style={styles.repeatValueText}>{repeatDisplayLabel}</Text>
                <Ionicons name="chevron-forward" size={16} color="#94a3b8" />
              </View>
            </TouchableOpacity>

            {/* Repeat end (Visible automatically when Repeat != Not set) */}
            {isRepeating && (
              <TouchableOpacity
                activeOpacity={0.65}
                onPress={handleOpenRepeatEnd}
                style={styles.repeatEndRow}
              >
                <Text style={styles.rowLabel}>Repeat end</Text>
                <View style={styles.rowRightChevron}>
                  <Text style={styles.repeatValueText}>
                    {repeatEndType === 'never' ? 'Never' : formatRepeatEndDate(repeatEndDate)}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color="#94a3b8" />
                </View>
              </TouchableOpacity>
            )}
          </View> : null}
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
                        <Ionicons name="checkmark" size={20} color="#94a3b8" />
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

        {/* ================================================================ */}
        {/* SUB-POPUP C: "REPEAT END" 3D WHEEL DIALOG (Exact Screenshot 3)   */}
        {/* ================================================================ */}
        <Modal
          visible={repeatEndVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setRepeatEndVisible(false)}
        >
          <Pressable
            style={styles.centeredDialogBackdrop}
            onPress={() => setRepeatEndVisible(false)}
          >
            <Pressable style={styles.repeatEndDialogCard} onPress={() => {}}>
              <Text style={styles.repeatEndTitle}>Repeat end</Text>

              {/* 3-Column Cylindrical Wheel Picker: Month | Day | Year */}
              <View style={styles.wheelViewport}>
                <View pointerEvents="none" style={styles.wheelHighlightBar} />

                <View style={styles.wheelColumnsRow}>
                  <DrumWheel
                    items={reMonthOptions}
                    selectedIndex={draftReMonth}
                    onSelectIndex={handleSelectReMonth}
                    flex={1.45}
                  />
                  <DrumWheel
                    items={reDayOptions}
                    selectedIndex={Math.max(0, Math.min(draftReDay - 1, reDayOptions.length - 1))}
                    onSelectIndex={(_idx, item) => setDraftReDay(item.value)}
                    flex={0.75}
                  />
                  <DrumWheel
                    items={reYearOptions}
                    selectedIndex={Math.max(0, draftReYear - startYear)}
                    onSelectIndex={handleSelectReYear}
                    flex={1}
                  />
                </View>

                {/* Top & Bottom Soft Fade Masks */}
                <View pointerEvents="none" style={styles.wheelFadeTop} />
                <View pointerEvents="none" style={styles.wheelFadeBottom} />
              </View>

              {/* Bottom-Right Teal OK Button */}
              <View style={styles.repeatEndFooter}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => {
                    setRepeatEndType('never');
                    setRepeatEndVisible(false);
                  }}
                  style={styles.repeatEndOkBtn}
                >
                  <Text style={styles.repeatEndOkText}>Never</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => {
                    setRepeatEndType('date');
                    handleConfirmRepeatEnd();
                  }}
                  style={styles.repeatEndOkBtn}
                >
                  <Text style={styles.repeatEndOkText}>OK</Text>
                </TouchableOpacity>
              </View>
            </Pressable>
          </Pressable>
        </Modal>

        {/* ================================================================ */}
        {/* SUB-POPUP D: START / END TIME BOTTOM WHEEL SHEET (Screenshot 5)  */}
        {/* ================================================================ */}
        <Modal
          visible={timeSheetTarget !== null}
          transparent
          animationType="slide"
          onRequestClose={() => setTimeSheetTarget(null)}
        >
          <Pressable
            style={styles.bottomSheetBackdrop}
            onPress={() => setTimeSheetTarget(null)}
          >
            <Pressable
              style={[styles.timeWheelSheet, availableContentWidth ? { width: availableContentWidth } : null]}
              onPress={() => {}}
            >
              {/* Header: Start time / End time + Done */}
              <View style={styles.timeSheetHeader}>
                <Text style={styles.timeSheetTitle}>
                  {timeSheetTarget === 'end'
                    ? allDay
                      ? 'End date'
                      : 'End time'
                    : allDay
                    ? 'Start date'
                    : 'Start time'}
                </Text>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => setTimeSheetTarget(null)}
                  style={styles.timeSheetDoneBtn}
                >
                  <Text style={styles.timeSheetDoneText}>Done</Text>
                </TouchableOpacity>
              </View>

              {/* 4-Column (Date | Hour | Min | AM/PM) or 1-Column (All day) Wheel */}
              <View style={styles.wheelViewport}>
                <View pointerEvents="none" style={styles.wheelHighlightBar} />

                <View style={styles.wheelColumnsRow}>
                  <DrumWheel
                    items={timeDateOptions}
                    selectedIndex={activeDateIdx}
                    onSelectIndex={(_idx, item) =>
                      updateTimeFromWheel(
                        item.value,
                        activeTimeParts.h12,
                        activeTimeParts.min,
                        activeTimeParts.period
                      )
                    }
                    flex={allDay ? 1 : 4}
                  />

                  {!allDay && (
                    <>
                      <DrumWheel
                        items={hourOptions}
                        selectedIndex={activeTimeParts.h12 - 1}
                        onSelectIndex={(_idx, item) =>
                          updateTimeFromWheel(
                            activeTimeDate,
                            item.value,
                            activeTimeParts.min,
                            activeTimeParts.period
                          )
                        }
                        flex={0.75}
                      />
                      <DrumWheel
                        items={minuteOptions}
                        selectedIndex={activeTimeParts.min}
                        onSelectIndex={(_idx, item) =>
                          updateTimeFromWheel(
                            activeTimeDate,
                            activeTimeParts.h12,
                            item.value,
                            activeTimeParts.period
                          )
                        }
                        flex={0.75}
                      />
                      <DrumWheel
                        items={periodOptions}
                        selectedIndex={activeTimeParts.period === 'AM' ? 0 : 1}
                        onSelectIndex={(_idx, item) =>
                          updateTimeFromWheel(
                            activeTimeDate,
                            activeTimeParts.h12,
                            activeTimeParts.min,
                            item.value
                          )
                        }
                        flex={0.8}
                      />
                    </>
                  )}
                </View>

                {/* Top & Bottom Soft Fade Masks */}
                <View pointerEvents="none" style={styles.wheelFadeTop} />
                <View pointerEvents="none" style={styles.wheelFadeBottom} />
              </View>
            </Pressable>
          </Pressable>
        </Modal>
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

  // Main Card
  card: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    paddingVertical: 4,
    ...Platform.select({
      ios: {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 4,
      },
      android: {
        elevation: 1,
      },
    }),
  },

  // Row 1: All day
  allDayRow: {
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  rowLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '500',
    color: '#0f172a',
  },
  rowValue: {
    fontSize: 15,
    fontWeight: '400',
    color: '#475569',
    fontVariant: ['tabular-nums'],
  },

  // Custom Toggle Switch
  toggleTrack: {
    width: 50,
    height: 30,
    borderRadius: 15,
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

  // Row 2 & 3: Start & End
  startEndBlock: {
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  connectorColumn: {
    width: 20,
    marginRight: 14,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 17,
  },
  connectorDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#94a3b8',
  },
  connectorDotsStack: {
    flex: 1,
    justifyContent: 'space-evenly',
    alignItems: 'center',
    marginVertical: 3,
  },
  miniDot: {
    width: 2,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#b4b9c2',
  },
  startEndRows: {
    flex: 1,
  },
  dateTimeRow: {
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  // Row 4 & 5: Repeat & Repeat End
  repeatBlock: {
    paddingVertical: 4,
  },
  repeatRow: {
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    color: '#64748b',
    fontVariant: ['tabular-nums'],
  },
  repeatEndRow: {
    paddingVertical: 12,
    paddingLeft: 34,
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

  // Sub-Popup C: Repeat End 3D Wheel Dialog
  repeatEndDialogCard: {
    width: '100%',
    maxWidth: 330,
    backgroundColor: '#ffffff',
    borderRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 14,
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
  repeatEndTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 10,
  },
  repeatEndFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    paddingTop: 10,
    paddingRight: 4,
  },
  repeatEndOkBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
  },
  repeatEndOkText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0b726e',
  },

  // Sub-Popup D: Start / End Time Bottom Sheet
  bottomSheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  timeWheelSheet: {
    width: '100%',
    maxWidth: '100%',
    alignSelf: 'center',
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: Platform.OS === 'ios' ? 32 : 24,
  },
  timeSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  timeSheetTitle: {
    fontSize: 17,
    fontWeight: '500',
    color: '#0f172a',
  },
  timeSheetDoneBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  timeSheetDoneText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0b726e',
  },

  // Shared 3D Drum Wheel Styles
  wheelViewport: {
    height: WHEEL_VIEWPORT_H,
    position: 'relative',
    overflow: 'hidden',
  },
  wheelHighlightBar: {
    position: 'absolute',
    top: (WHEEL_VIEWPORT_H - WHEEL_ITEM_H) / 2,
    left: 0,
    right: 0,
    height: WHEEL_ITEM_H,
    backgroundColor: '#f3f4f6',
    borderRadius: 12,
  },
  wheelColumnsRow: {
    flex: 1,
    flexDirection: 'row',
    paddingHorizontal: 4,
  },
  wheelColumn: {
    height: WHEEL_VIEWPORT_H,
  },
  wheelContentContainer: {
    paddingVertical: WHEEL_PADDING_V,
  },
  wheelOptionRow: {
    height: WHEEL_ITEM_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wheelOptionText: {
    fontSize: 18,
    fontWeight: '400',
    color: '#374151',
    letterSpacing: -0.2,
  },
  wheelOptionTextSelected: {
    fontWeight: '500',
    color: '#111827',
  },
  wheelFadeTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 36,
    backgroundColor: 'rgba(255,255,255,0.68)',
  },
  wheelFadeBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 36,
    backgroundColor: 'rgba(255,255,255,0.68)',
  },
});
