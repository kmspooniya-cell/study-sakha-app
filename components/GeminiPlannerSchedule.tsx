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
  InteractionManager,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { WebDatePicker, WebTimePicker } from './NativeSchedulePickers';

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

const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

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

function parsePickerDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return Number.isFinite(year) && Number.isFinite(month) && Number.isFinite(day)
    ? makeDate(year, month - 1, day)
    : makeDate(1970, 0, 1);
}

function formatPickerDate(value: Date): string {
  return toKey(value);
}

function parsePickerTime(value: string): Date {
  const minutes = parseInitialTime(value, 9 * 60);
  return new Date(1970, 0, 1, Math.floor(minutes / 60), minutes % 60);
}

function formatPickerTime(value: Date): string {
  return `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`;
}

function parsePickerMinutes(value: string): number {
  return parseInitialTime(value, 9 * 60);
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

// ============================================================================
// 3. CUSTOM GREEN TOGGLE SWITCH (Exact Screenshot 2 Visuals)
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
    const [webPickerTarget, setWebPickerTarget] = useState<'start' | 'end' | null>(null);
    const [webPickerStep, setWebPickerStep] = useState<'date' | 'time'>('date');
    const [webPickerDate, setWebPickerDate] = useState('');
    const [webPickerTime, setWebPickerTime] = useState('');
    const nativePickerFlowRef = useRef<'idle' | 'start-date' | 'start-time' | 'end-date' | 'end-time'>('idle');
    const nativePickerHandledRef = useRef(false);
    const nativePickerMountedRef = useRef(true);
    useEffect(() => () => {
      nativePickerMountedRef.current = false;
      nativePickerFlowRef.current = 'idle';
      nativePickerHandledRef.current = false;
    }, []);
    const [repeatMenuVisible, setRepeatMenuVisible] = useState<boolean>(false);
    const [customRepeatVisible, setCustomRepeatVisible] = useState<boolean>(false);
    const [repeatEndVisible, setRepeatEndVisible] = useState<boolean>(false);

    // Draft state for Custom Repeat Modal
    const [draftCustomNumText, setDraftCustomNumText] = useState<string>('1');
    const [draftCustomUnit, setDraftCustomUnit] = useState<CustomRepeatUnit>('week');
    const [draftCustomWeekdays, setDraftCustomWeekdays] = useState<number[]>([baseDate.getDay()]);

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

    const commitPickerValue = useCallback((target: 'start' | 'end', date: Date, minutes: number) => {
      const dateValue = makeDate(date.getFullYear(), date.getMonth(), date.getDate());
      if (allDay) {
        if (target === 'start') {
          setStartDate(dateValue);
          if (endDate.getTime() < dateValue.getTime()) setEndDate(dateValue);
        } else {
          setEndDate(dateValue);
          if (dateValue.getTime() < startDate.getTime()) setStartDate(dateValue);
        }
        return;
      }
      if (target === 'start') {
        setStartDate(dateValue);
        setStartMin(minutes);
        applyDurationFromStart(dateValue, minutes, durationMin);
        return;
      }
      const endMs = dateValue.getTime() + minutes * 60000;
      const startMs = startDate.getTime() + startMin * 60000;
      if (endMs <= startMs) return;
      setEndDate(dateValue);
      setEndMin(minutes);
      setDurationMin(Math.round((endMs - startMs) / 60000));
    }, [allDay, applyDurationFromStart, durationMin, endDate, startDate, startMin]);

    const handleOpenNativePicker = useCallback((target: 'start' | 'end') => {
      if (nativePickerFlowRef.current !== 'idle') return;
      Keyboard.dismiss();
      const currentDate = target === 'start' ? startDate : endDate;
      const currentMinutes = target === 'start' ? startMin : endMin;
      const draftDate = new Date(currentDate.getTime());
      let draftMinutes = currentMinutes;
      nativePickerFlowRef.current = `${target}-date`;
      nativePickerHandledRef.current = false;

      const finish = () => {
        nativePickerFlowRef.current = 'idle';
        nativePickerHandledRef.current = false;
      };
      const openTime = () => {
        if (!nativePickerMountedRef.current || nativePickerFlowRef.current !== `${target}-date`) return;
        nativePickerFlowRef.current = `${target}-time`;
        nativePickerHandledRef.current = false;
        try {
          DateTimePickerAndroid.open({
            value: new Date(draftDate.getFullYear(), draftDate.getMonth(), draftDate.getDate(), Math.floor(draftMinutes / 60), draftMinutes % 60),
            mode: 'time',
            design: 'material',
            initialInputMode: 'default',
            is24Hour: false,
            positiveButton: { label: 'OK' },
            negativeButton: { label: 'Cancel' },
            onError: (error: unknown) => {
              finish();
              console.error('[StudyPlanner] Native time picker error.', error);
            },
            onChange: (event: DateTimePickerEvent, date?: Date) => {
              if (nativePickerHandledRef.current) return;
              nativePickerHandledRef.current = true;
              if (event.type === 'set' && date instanceof Date && Number.isFinite(date.getTime())) {
                draftMinutes = date.getHours() * 60 + date.getMinutes();
                commitPickerValue(target, draftDate, draftMinutes);
              }
              finish();
            },
          });
        } catch (error) {
          finish();
          console.error('[StudyPlanner] Unable to open native time picker.', error);
        }
      };

      try {
        DateTimePickerAndroid.open({
          value: draftDate,
          mode: 'date',
          design: 'default',
          positiveButton: { label: 'OK' },
          negativeButton: { label: 'Cancel' },
          onError: (error: unknown) => {
            finish();
            console.error('[StudyPlanner] Native date picker error.', error);
          },
          onChange: (event: DateTimePickerEvent, date?: Date) => {
            if (nativePickerHandledRef.current) return;
            nativePickerHandledRef.current = true;
            if (event.type !== 'set' || !(date instanceof Date) || !Number.isFinite(date.getTime())) {
              finish();
              return;
            }
            const selectedDate = makeDate(date.getFullYear(), date.getMonth(), date.getDate());
            if (allDay) {
              commitPickerValue(target, selectedDate, draftMinutes);
              finish();
              return;
            }

            // Android can invoke onChange before the DatePickerDialog window has
            // finished dismissing. Opening TimePickerDialog from that callback
            // can crash on some Android versions. Defer until RN has completed
            // the dialog dismissal/interaction transaction, without a timer.
            InteractionManager.runAfterInteractions(() => {
              requestAnimationFrame(() => {
                if (!nativePickerMountedRef.current || nativePickerFlowRef.current !== `${target}-date`) return;
                draftDate.setTime(selectedDate.getTime());
                openTime();
              });
            });
          },
        });
      } catch (error) {
        finish();
        console.error('[StudyPlanner] Unable to open native date/time picker.', error);
      }
    }, [allDay, commitPickerValue, endDate, endMin, startDate, startMin]);

    const handleOpenTimeSheet = (target: 'start' | 'end') => {
      if (Platform.OS === 'android') {
        handleOpenNativePicker(target);
        return;
      }
      const date = target === 'start' ? startDate : endDate;
      const minutes = target === 'start' ? startMin : endMin;
      setWebPickerTarget(target);
      setWebPickerStep('date');
      setWebPickerDate(toKey(date));
      setWebPickerTime(`${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`);
    };

    // ------------------------------------------------------------------------
    // WHEEL DATA MEMOS (Repeat End Dialog)
    // ------------------------------------------------------------------------
    const handleOpenRepeatEnd = () => {
      if (Platform.OS === 'android') {
        DateTimePickerAndroid.open({
          value: repeatEndDate,
          mode: 'date',
          design: 'default',
          positiveButton: { label: 'OK' },
          negativeButton: { label: 'Cancel' },
          onChange: (event, date) => {
            if (event.type === 'set' && date && Number.isFinite(date.getTime())) {
              setRepeatEndType('date');
              setRepeatEndDate(makeDate(date.getFullYear(), date.getMonth(), date.getDate()));
            }
          },
        });
        return;
      }
      setRepeatEndVisible(true);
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

        <WebDatePicker
          visible={repeatEndVisible}
          value={toKey(repeatEndDate)}
          title="Repeat end"
          palette={{ card: '#FFFFFF', field: '#F8FAFC', text: '#0F172A', muted: '#64748B', blue: '#0B8F87', border: '#CBD5E1' }}
          parseDate={parsePickerDate}
          formatDate={formatPickerDate}
          onSave={(value) => {
            setRepeatEndType('date');
            setRepeatEndDate(parsePickerDate(value));
            setRepeatEndVisible(false);
          }}
          onCancel={() => setRepeatEndVisible(false)}
        />

        {Platform.OS !== 'android' && webPickerTarget ? (
          <>
            <WebDatePicker
              visible={webPickerStep === 'date'}
              value={webPickerDate}
              title={webPickerTarget === 'start' ? 'Start date' : 'End date'}
              palette={{ card: '#FFFFFF', field: '#F8FAFC', text: '#0F172A', muted: '#64748B', blue: '#0B8F87', border: '#CBD5E1' }}
              parseDate={parsePickerDate}
              formatDate={formatPickerDate}
              onSave={(value) => {
                setWebPickerDate(value);
                if (allDay) {
                  commitPickerValue(webPickerTarget, parsePickerDate(value), 0);
                  setWebPickerTarget(null);
                } else {
                  setWebPickerStep('time');
                }
              }}
              onCancel={() => setWebPickerTarget(null)}
            />
            <WebTimePicker
              visible={webPickerStep === 'time'}
              title={webPickerTarget === 'start' ? 'Start time' : 'End time'}
              mode="single"
              startTime={webPickerTime}
              endTime={webPickerTime}
              palette={{ card: '#FFFFFF', field: '#F8FAFC', text: '#0F172A', muted: '#64748B', blue: '#0B8F87', border: '#CBD5E1' }}
              parseTime={parsePickerTime}
              formatTime={formatPickerTime}
              onSave={(value) => {
                commitPickerValue(webPickerTarget, parsePickerDate(webPickerDate), parsePickerMinutes(value));
                setWebPickerTarget(null);
              }}
              onCancel={() => setWebPickerTarget(null)}
            />
          </>
        ) : null}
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

});
