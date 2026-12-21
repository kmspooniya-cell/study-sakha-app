/*
 * React Native animated values, modal-open draft resets, and PanResponder identity
 * are intentionally imperative; these rules would otherwise flag those APIs.
 */
/* eslint-disable react-hooks/refs, react-hooks/set-state-in-effect, react-hooks/preserve-manual-memoization */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../lib/theme';

export type SchedulePickerTarget = 'start' | 'end';
export type ScheduleDatePickerTarget = SchedulePickerTarget | 'repeatEnd';

interface MaterialDatePickerModalProps {
  visible: boolean;
  target: ScheduleDatePickerTarget;
  value: Date;
  maxDate?: Date;
  onCancel: () => void;
  onConfirm: (date: Date) => void;
}

interface MaterialTimePickerModalProps {
  visible: boolean;
  target: SchedulePickerTarget;
  valueMinutes: number;
  onCancel: () => void;
  onConfirm: (minutes: number) => void;
}

const TEAL = '#00897B';
const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DIAL_SIZE = 248;
const DIAL_CENTER = DIAL_SIZE / 2;
const DIAL_RADIUS = 94;

function formatShortCalendarDate(date: Date): string {
  return `${SHORT_WEEKDAYS[date.getDay()]}, ${date.getDate()} ${SHORT_MONTHS[date.getMonth()]}`;
}

function useSafePickerPalette() {
  const themeContext = useTheme() as Partial<ReturnType<typeof useTheme>> | undefined;
  const isDark = themeContext?.scheme === 'dark';
  const colors = themeContext?.colors;
  return {
    isDark,
    surface: colors?.surface ?? (isDark ? '#161C26' : '#FFFFFF'),
    surfaceAlt: colors?.surfaceAlt ?? (isDark ? '#1B222E' : '#F3F4F6'),
    text: colors?.text ?? colors?.textPrimary ?? (isDark ? '#F1F5F9' : '#252525'),
    textSecondary: colors?.textSecondary ?? (isDark ? '#CBD5E1' : '#4B5563'),
    textMuted: colors?.textMuted ?? (isDark ? '#94A3B8' : '#757575'),
  };
}

function localDate(year: number, month: number, day: number): Date {
  return new Date(year, month, day, 0, 0, 0, 0);
}

function validDate(value: Date): boolean {
  return Number.isFinite(value.getTime());
}

function clampYearDate(date: Date, year: number): Date {
  const lastDay = new Date(year, date.getMonth() + 1, 0).getDate();
  return localDate(year, date.getMonth(), Math.min(date.getDate(), lastDay));
}

function clampToMaxDate(date: Date, maxDay: Date | null): Date {
  if (maxDay && date.getTime() > maxDay.getTime()) {
    return localDate(maxDay.getFullYear(), maxDay.getMonth(), maxDay.getDate());
  }
  return date;
}

export function MaterialDatePickerModal({ visible, target, value, maxDate, onCancel, onConfirm }: MaterialDatePickerModalProps) {
  const palette = useSafePickerPalette();
  const targetLabel = target === 'repeatEnd' ? 'REPEAT END' : target.toUpperCase();
  const maxDay = useMemo(
    () => (maxDate && validDate(maxDate) ? localDate(maxDate.getFullYear(), maxDate.getMonth(), maxDate.getDate()) : null),
    [maxDate],
  );
  const [selected, setSelected] = useState<Date>(() => clampToMaxDate(value, maxDay));
  const [month, setMonth] = useState(() => {
    const initial = clampToMaxDate(value, maxDay);
    return localDate(initial.getFullYear(), initial.getMonth(), 1);
  });
  const [yearView, setYearView] = useState(false);
  const yearListRef = useRef<ScrollView>(null);
  const years = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const firstYear = Math.min(currentYear - 30, selected.getFullYear() - 30);
    const defaultLastYear = Math.max(currentYear + 30, selected.getFullYear() + 30);
    const lastYear = maxDay ? Math.min(defaultLastYear, maxDay.getFullYear()) : defaultLastYear;
    return Array.from({ length: Math.max(1, lastYear - firstYear + 1) }, (_, index) => firstYear + index);
  }, [maxDay, selected]);

  useEffect(() => {
    if (!visible) return;
    const rawInitial = validDate(value) ? localDate(value.getFullYear(), value.getMonth(), value.getDate()) : localDate(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
    const initial = clampToMaxDate(rawInitial, maxDay);
    setSelected(initial);
    setMonth(localDate(initial.getFullYear(), initial.getMonth(), 1));
    setYearView(false);
  }, [maxDay, value, visible]);

  useEffect(() => {
    if (!yearView) return;
    const index = years.indexOf(selected.getFullYear());
    if (index >= 0) requestAnimationFrame(() => yearListRef.current?.scrollTo({ y: Math.max(0, index * 48 - 124), animated: false }));
  }, [selected, yearView, years]);

  const cells = useMemo(() => {
    const firstWeekday = month.getDay();
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return Array.from({ length: 42 }, (_, index) => {
      const day = index - firstWeekday + 1;
      return day > 0 && day <= daysInMonth ? day : null;
    });
  }, [month]);

  const canGoNextMonth = !maxDay || month.getFullYear() < maxDay.getFullYear() || (month.getFullYear() === maxDay.getFullYear() && month.getMonth() < maxDay.getMonth());

  const changeMonth = (offset: number) => {
    if (offset > 0 && !canGoNextMonth) return;
    setMonth((current) => localDate(current.getFullYear(), current.getMonth() + offset, 1));
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel}>
        <Pressable style={[styles.dateDialog, { backgroundColor: palette.surface }]} onPress={() => undefined}>
          <View style={styles.dateHeader}>
            <View style={styles.dateHeaderTop}>
              <TouchableOpacity onPress={() => setYearView(true)} accessibilityLabel="Choose year">
                <Text style={styles.yearText}>{selected.getFullYear()}</Text>
              </TouchableOpacity>
              <View style={styles.targetBadge}><Text style={styles.targetBadgeText}>{targetLabel} DATE</Text></View>
            </View>
            <TouchableOpacity onPress={() => setYearView(false)} accessibilityLabel="Return to month calendar">
              <Text style={styles.selectedDateText}>{formatShortCalendarDate(selected)}</Text>
            </TouchableOpacity>
          </View>

          {yearView ? (
            <ScrollView ref={yearListRef} style={styles.yearList} showsVerticalScrollIndicator={false}>
              {years.map((year) => (
                <TouchableOpacity
                  key={year}
                  style={styles.yearRow}
                  onPress={() => {
                    const next = clampToMaxDate(clampYearDate(selected, year), maxDay);
                    setSelected(next);
                    setMonth(localDate(next.getFullYear(), next.getMonth(), 1));
                    setYearView(false);
                  }}
                >
                  <Text style={[styles.yearItem, { color: palette.textSecondary }, year === selected.getFullYear() && styles.yearItemActive]}>{year}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          ) : (
            <View style={styles.calendarBody}>
              <View style={styles.monthNavigation}>
                <TouchableOpacity onPress={() => changeMonth(-1)} accessibilityLabel="Previous month" style={styles.monthArrow}>
                  <Ionicons name="chevron-back" size={20} color={palette.text} />
                </TouchableOpacity>
                <Text style={[styles.monthTitle, { color: palette.text }]}>{MONTHS[month.getMonth()]} {month.getFullYear()}</Text>
                <TouchableOpacity
                  onPress={() => changeMonth(1)}
                  disabled={!canGoNextMonth}
                  accessibilityLabel="Next month"
                  style={[styles.monthArrow, !canGoNextMonth && { opacity: 0.35 }]}
                >
                  <Ionicons name="chevron-forward" size={20} color={palette.text} />
                </TouchableOpacity>
              </View>
              <View style={styles.calendarGrid}>
                {WEEKDAYS.map((day, index) => <Text key={`weekday-${index}`} style={[styles.weekday, { color: palette.textMuted }]}>{day}</Text>)}
                {cells.map((day, index) => {
                  const cellDate = day !== null ? localDate(month.getFullYear(), month.getMonth(), day) : null;
                  const isDisabled = cellDate === null || (maxDay !== null && cellDate.getTime() > maxDay.getTime());
                  const active = day === selected.getDate() && month.getFullYear() === selected.getFullYear() && month.getMonth() === selected.getMonth();
                  return (
                    <TouchableOpacity
                      key={`day-${index}`}
                      disabled={isDisabled}
                      accessibilityLabel={day === null ? undefined : `${day} ${MONTHS[month.getMonth()]} ${month.getFullYear()}`}
                      onPress={() => cellDate !== null && !isDisabled && setSelected(cellDate)}
                      style={styles.dayCell}
                    >
                      {day !== null && (
                        <View style={[styles.dayCircle, active && styles.dayCircleActive]}>
                          <Text
                            style={[
                              styles.dayText,
                              { color: active ? '#FFFFFF' : palette.text },
                              active && styles.dayTextActive,
                              isDisabled && !active && { opacity: 0.35 },
                            ]}
                          >
                            {day}
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          <View style={styles.dialogActions}>
            <TouchableOpacity onPress={onCancel} style={styles.actionButton}><Text style={styles.actionText}>CANCEL</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => onConfirm(clampToMaxDate(selected, maxDay))} style={styles.actionButton}><Text style={styles.actionText}>OK</Text></TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function MaterialTimePickerModal({ visible, target, valueMinutes, onCancel, onConfirm }: MaterialTimePickerModalProps) {
  const palette = useSafePickerPalette();
  const safeMinutes = Math.max(0, Math.min(1439, Math.trunc(valueMinutes)));
  const [hour, setHour] = useState(Math.floor(safeMinutes / 60) % 12 || 12);
  const [minute, setMinute] = useState(safeMinutes % 60);
  const [period, setPeriod] = useState<'AM' | 'PM'>(safeMinutes >= 720 ? 'PM' : 'AM');
  const [mode, setMode] = useState<'hour' | 'minute'>('hour');
  const [manual, setManual] = useState(false);
  const [manualHour, setManualHour] = useState(String(hour));
  const [manualMinute, setManualMinute] = useState(String(minute).padStart(2, '0'));
  const dialRef = useRef<View>(null);
  const dialCenterRef = useRef<{ x: number; y: number } | null>(null);
  const modeRef = useRef(mode);
  const hourRef = useRef(hour);
  const minuteRef = useRef(minute);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dialOpacity = useRef(new Animated.Value(1)).current;
  const dialScale = useRef(new Animated.Value(1)).current;

  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { hourRef.current = hour; }, [hour]);
  useEffect(() => { minuteRef.current = minute; }, [minute]);
  useEffect(() => {
    if (!visible) return;
    const total = Math.max(0, Math.min(1439, Math.trunc(valueMinutes)));
    const nextHour = Math.floor(total / 60) % 12 || 12;
    const nextMinute = total % 60;
    setHour(nextHour);
    setMinute(nextMinute);
    setPeriod(total >= 720 ? 'PM' : 'AM');
    setManualHour(String(nextHour));
    setManualMinute(String(nextMinute).padStart(2, '0'));
    modeRef.current = 'hour';
    setMode('hour');
    setManual(false);
  }, [valueMinutes, visible]);

  const switchMode = useCallback((next: 'hour' | 'minute') => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (modeRef.current === next) return;
    modeRef.current = next;
    setMode(next);
    dialScale.setValue(0.84);
    dialOpacity.setValue(0);
    Animated.parallel([
      Animated.timing(dialScale, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(dialOpacity, { toValue: 1, duration: 240, useNativeDriver: true }),
    ]).start();
  }, [dialOpacity, dialScale]);

  useEffect(() => {
    if (!visible && timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [visible]);

  const updateFromOffset = useCallback((dx: number, dy: number) => {
    let degrees = Math.atan2(dy, dx) * 180 / Math.PI + 90;
    if (degrees < 0) degrees += 360;
    if (modeRef.current === 'hour') {
      const next = Math.round(degrees / 30) % 12 || 12;
      hourRef.current = next;
      setHour(next);
      setManualHour(String(next));
    } else {
      const next = Math.round(degrees / 6) % 60;
      minuteRef.current = next;
      setMinute(next);
      setManualMinute(String(next).padStart(2, '0'));
    }
  }, []);

  const panResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (event) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      const { locationX, locationY, pageX, pageY } = event.nativeEvent;
      updateFromOffset(locationX - DIAL_CENTER, locationY - DIAL_CENTER);
      const node = dialRef.current;
      if (!node || typeof node.measureInWindow !== 'function') return;
      node.measureInWindow((x, y, width, height) => {
        if (width > 0 && height > 0) {
          const cx = x + width / 2;
          const cy = y + height / 2;
          dialCenterRef.current = { x: cx, y: cy };
          updateFromOffset(pageX - cx, pageY - cy);
        }
      });
    },
    onPanResponderMove: (event) => {
      const { locationX, locationY, pageX, pageY } = event.nativeEvent;
      const center = dialCenterRef.current;
      if (center) {
        updateFromOffset(pageX - center.x, pageY - center.y);
      } else {
        updateFromOffset(locationX - DIAL_CENTER, locationY - DIAL_CENTER);
      }
    },
    onPanResponderRelease: (event) => {
      const { locationX, locationY, pageX, pageY } = event.nativeEvent;
      const center = dialCenterRef.current;
      if (center) {
        updateFromOffset(pageX - center.x, pageY - center.y);
      } else {
        updateFromOffset(locationX - DIAL_CENTER, locationY - DIAL_CENTER);
      }
      if (modeRef.current !== 'hour') return;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => switchMode('minute'), 190);
    },
    onPanResponderTerminate: () => { if (timerRef.current) clearTimeout(timerRef.current); },
  }), [switchMode, updateFromOffset]);

  const hourAngle = (hour % 12) * 30;
  const angle = mode === 'hour' ? hourAngle : minute * 6;
  const values = mode === 'hour' ? Array.from({ length: 12 }, (_, index) => (index + 11) % 12 + 1) : Array.from({ length: 12 }, (_, index) => index * 5);
  const selectedDialValue = mode === 'hour' ? hour : minute;
  const selectedTotal = ((hour % 12) + (period === 'PM' ? 12 : 0)) * 60 + minute;

  const changeManualHour = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 2);
    setManualHour(digits);
    if (!digits) return;
    const parsed = Math.max(1, Math.min(12, Number(digits)));
    setHour(parsed);
    setManualHour(String(parsed));
  };
  const changeManualMinute = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 2);
    setManualMinute(digits);
    if (!digits) return;
    const parsed = Math.max(0, Math.min(59, Number(digits)));
    setMinute(parsed);
    setManualMinute(String(parsed).padStart(2, '0'));
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel}>
        <Pressable style={[styles.timeDialog, { backgroundColor: palette.surface }]} onPress={() => undefined}>
          <View style={styles.timeHeader}>
            <View style={styles.digitalTime}>
              <TouchableOpacity onPress={() => switchMode('hour')}><Text style={[styles.digitalDigits, mode === 'hour' ? styles.digitalActive : styles.digitalInactive]}>{String(hour).padStart(2, '0')}</Text></TouchableOpacity>
              <Text style={styles.digitalColon}>:</Text>
              <TouchableOpacity onPress={() => switchMode('minute')}><Text style={[styles.digitalDigits, mode === 'minute' ? styles.digitalActive : styles.digitalInactive]}>{String(minute).padStart(2, '0')}</Text></TouchableOpacity>
            </View>
            <View style={styles.periodColumn}>
              {(['AM', 'PM'] as const).map((item) => <TouchableOpacity key={item} onPress={() => setPeriod(item)}><Text style={[styles.periodText, period === item ? styles.digitalActive : styles.digitalInactive]}>{item}</Text></TouchableOpacity>)}
            </View>
          </View>
          <View style={styles.timeBody}>
            {!manual && <View style={styles.modeHint}><Text style={styles.modeHintText}>{target === 'start' ? 'Start' : 'End'} Time • {mode === 'hour' ? 'Tap hour (minutes open auto)' : 'Select minutes'}</Text></View>}
            {manual ? (
              <View style={styles.manualPanel}>
                <Text style={styles.manualTitle}>ENTER TIME MANUALLY</Text>
                <View style={styles.manualInputs}>
                  <View style={styles.manualInputGroup}><TextInput accessibilityLabel="Manual hour" value={manualHour} onChangeText={changeManualHour} keyboardType="number-pad" maxLength={2} selectTextOnFocus style={[styles.manualInput, { backgroundColor: palette.surfaceAlt, color: palette.text }]} /><Text style={[styles.manualCaption, { color: palette.textMuted }]}>Hour (1–12)</Text></View>
                  <Text style={styles.manualColon}>:</Text>
                  <View style={styles.manualInputGroup}><TextInput accessibilityLabel="Manual minute" value={manualMinute} onChangeText={changeManualMinute} keyboardType="number-pad" maxLength={2} selectTextOnFocus style={[styles.manualInput, { backgroundColor: palette.surfaceAlt, color: palette.text }]} /><Text style={[styles.manualCaption, { color: palette.textMuted }]}>Minute (0–59)</Text></View>
                </View>
              </View>
            ) : (
              <View ref={dialRef} collapsable={false} style={styles.dial} {...panResponder.panHandlers}>
                <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dialContents, { opacity: dialOpacity, transform: [{ scale: dialScale }] }]}>
                  <View pointerEvents="none" style={[styles.handRotator, { transform: [{ rotate: `${angle}deg` }] }]}>
                    <View style={styles.handLine} />
                    <View style={styles.handTip}>{mode === 'minute' && minute % 5 !== 0 && <View style={styles.precisionDot} />}</View>
                  </View>
                  {values.map((value, index) => {
                    const radians = (index * 30 - 90) * Math.PI / 180;
                    const x = DIAL_CENTER + DIAL_RADIUS * Math.cos(radians) - 20;
                    const y = DIAL_CENTER + DIAL_RADIUS * Math.sin(radians) - 20;
                    const active = value === selectedDialValue;
                    const label = mode === 'hour' ? String(value) : String(value).padStart(2, '0');
                    return <View key={`${mode}-${value}`} style={[styles.dialNumber, { left: x, top: y }]}><Text style={[styles.dialNumberText, active && styles.dialNumberTextActive]}>{label}</Text></View>;
                  })}
                  <View style={styles.dialCenter} />
                </Animated.View>
              </View>
            )}
          </View>
          <View style={styles.timeFooter}>
            <TouchableOpacity style={styles.modeButton} onPress={() => setManual((current) => !current)} accessibilityLabel={manual ? 'Show analog clock' : 'Enter time manually'}>
              <Ionicons name={manual ? 'time-outline' : 'keypad-outline'} size={21} color="#56606D" />
            </TouchableOpacity>
            <View style={styles.footerActions}>
              <TouchableOpacity onPress={onCancel} style={styles.actionButton}><Text style={styles.actionText}>CANCEL</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => onConfirm(selectedTotal)} style={styles.actionButton}><Text style={styles.actionText}>OK</Text></TouchableOpacity>
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  dateDialog: { width: '100%', maxWidth: 330, borderRadius: 4, backgroundColor: '#FFFFFF', overflow: 'hidden', elevation: 20 },
  dateHeader: { backgroundColor: TEAL, paddingHorizontal: 24, paddingTop: 18, paddingBottom: 22 },
  dateHeaderTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  yearText: { fontSize: 16, color: 'rgba(255,255,255,0.82)' },
  targetBadge: { backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  targetBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  selectedDateText: { marginTop: 8, fontSize: 32, fontWeight: '500', color: '#FFFFFF' },
  calendarBody: { minHeight: 320, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 8 },
  monthNavigation: { height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthArrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  monthTitle: { color: '#252525', fontSize: 16, fontWeight: '600' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: '14.2857%', height: 38, textAlign: 'center', textAlignVertical: 'center', color: '#757575', fontSize: 12 },
  dayCell: { width: '14.2857%', height: 40, alignItems: 'center', justifyContent: 'center' },
  dayCircle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  dayCircleActive: { backgroundColor: TEAL },
  dayText: { color: '#303030', fontSize: 14 },
  dayTextActive: { color: '#FFFFFF', fontWeight: '700' },
  yearList: { height: 296 },
  yearRow: { height: 48, alignItems: 'center', justifyContent: 'center' },
  yearItem: { color: '#4B5563', fontSize: 18 },
  yearItemActive: { color: TEAL, fontSize: 24, fontWeight: '700' },
  dialogActions: { height: 58, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 14, gap: 12 },
  actionButton: { minWidth: 58, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  actionText: { color: TEAL, fontSize: 14, fontWeight: '700' },
  timeDialog: { width: '100%', maxWidth: 330, borderRadius: 4, backgroundColor: '#FFFFFF', overflow: 'hidden', elevation: 20 },
  timeHeader: { minHeight: 136, paddingHorizontal: 22, backgroundColor: TEAL, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 },
  digitalTime: { flexDirection: 'row', alignItems: 'center' },
  digitalDigits: { fontSize: 52, fontWeight: '300', fontVariant: ['tabular-nums'] },
  digitalColon: { color: 'rgba(255,255,255,0.82)', fontSize: 48, fontWeight: '300', marginHorizontal: 1 },
  digitalActive: { color: '#FFFFFF' },
  digitalInactive: { color: 'rgba(255,255,255,0.58)' },
  periodColumn: { gap: 6 },
  periodText: { fontSize: 16, fontWeight: '700' },
  timeBody: { minHeight: 326, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 16, paddingHorizontal: 12 },
  modeHint: { minHeight: 30, paddingHorizontal: 12, borderRadius: 16, backgroundColor: '#E7F4F1', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  modeHintText: { color: TEAL, fontSize: 12, fontWeight: '600' },
  dial: { width: DIAL_SIZE, height: DIAL_SIZE, borderRadius: DIAL_CENTER, backgroundColor: '#EEEEEE', overflow: 'hidden' },
  dialContents: { alignItems: 'center', justifyContent: 'center' },
  handRotator: { position: 'absolute', left: 0, top: 0, width: DIAL_SIZE, height: DIAL_SIZE },
  handLine: { position: 'absolute', width: 2, height: DIAL_RADIUS, top: DIAL_CENTER - DIAL_RADIUS, left: DIAL_CENTER - 1, backgroundColor: TEAL },
  handTip: { position: 'absolute', width: 40, height: 40, borderRadius: 20, backgroundColor: TEAL, top: DIAL_CENTER - DIAL_RADIUS - 20, left: DIAL_CENTER - 20, alignItems: 'center', justifyContent: 'center' },
  precisionDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFFFFF' },
  dialNumber: { position: 'absolute', width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  dialNumberText: { fontSize: 16, color: '#212121', fontWeight: '500' },
  dialNumberTextActive: { color: '#FFFFFF', fontWeight: '700' },
  dialCenter: { width: 10, height: 10, borderRadius: 5, backgroundColor: TEAL },
  manualPanel: { width: '100%', height: DIAL_SIZE, paddingTop: 45, alignItems: 'center' },
  manualTitle: { alignSelf: 'flex-start', marginLeft: 16, fontSize: 14, fontWeight: '600', color: '#64748B' },
  manualInputs: { marginTop: 24, flexDirection: 'row', alignItems: 'center', gap: 8 },
  manualInputGroup: { alignItems: 'center', gap: 7 },
  manualInput: { width: 82, height: 74, borderBottomWidth: 2, borderBottomColor: TEAL, backgroundColor: '#F3F4F6', borderRadius: 6, textAlign: 'center', fontSize: 36, fontWeight: '700', color: '#1F2937' },
  manualCaption: { color: '#6B7280', fontSize: 12 },
  manualColon: { fontSize: 32, color: '#4B5563' },
  timeFooter: { minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 },
  modeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  footerActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
