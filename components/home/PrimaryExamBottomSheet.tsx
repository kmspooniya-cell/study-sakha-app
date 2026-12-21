/* Modal-open draft resets and animated unmount visibility intentionally update state in effects. */
/* eslint-disable react-hooks/set-state-in-effect */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Calendar, X } from 'lucide-react-native';

export interface ExamBottomSheetColors {
  sheetBg: string;
  sheetBorder: string;
  dragHandle: string;
  ink: string;
  muted: string;
  inputBg: string;
  inputBorder: string;
  chipBorder: string;
  closeBtnBg: string;
  primaryTeal: string;
  primaryTealSoftBg: string;
  primaryTealSoftBorder: string;
}

export interface PrimaryExamPayload {
  examName: string;
  targetDate: string; // YYYY-MM-DD
  prepStartDate: string; // YYYY-MM-DD
}

interface PrimaryExamBottomSheetProps {
  visible: boolean;
  initialExamName?: string;
  initialTargetDate: string; // YYYY-MM-DD
  initialPrepStartDate?: string | null; // YYYY-MM-DD
  colors: ExamBottomSheetColors;
  onClose: () => void;
  onSave: (payload: PrimaryExamPayload) => void;
  /** Optional hook into the app's existing cross-platform calendar picker */
  onOpenNativeDatePicker?: (
    field: 'targetDate' | 'prepStartDate',
    currentValue: string,
    onSelect: (isoDate: string) => void
  ) => void;
}

const EXAM_PRESETS = [
  'NEET UG 2027',
  'UPSC CSE',
  'JEE Main',
  'SSC CGL',
  'RAS Prelims',
  'Board Exam',
];

function formatDateToISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isValidISODate(val: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const parsed = new Date(`${val}T09:00:00`);
  return !Number.isNaN(parsed.getTime());
}

export const PrimaryExamBottomSheet: React.FC<PrimaryExamBottomSheetProps> = ({
  visible,
  initialExamName = 'NEET UG 2027',
  initialTargetDate,
  initialPrepStartDate,
  colors,
  onClose,
  onSave,
  onOpenNativeDatePicker,
}) => {
  const insets = useSafeAreaInsets();

  const defaultStartISO = useMemo(() => {
    if (initialPrepStartDate && isValidISODate(initialPrepStartDate)) {
      return initialPrepStartDate;
    }
    const d = new Date();
    d.setDate(d.getDate() - 48);
    return formatDateToISO(d);
  }, [initialPrepStartDate]);

  const [examName, setExamName] = useState(initialExamName);
  const [targetDate, setTargetDate] = useState(initialTargetDate);
  const [prepStartDate, setPrepStartDate] = useState(defaultStartISO);
  const [focusedField, setFocusedField] = useState<
    'examName' | 'targetDate' | 'prepStartDate' | null
  >(null);
  const [now, setNow] = useState<Date>(() => new Date());
  const [renderModal, setRenderModal] = useState(visible);

  // Smooth backdrop fade & sheet slide-up animation (260ms ease-out cubic)
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const sheetTranslateY = useRef(new Animated.Value(420)).current;

  useEffect(() => {
    if (visible) {
      setExamName(initialExamName);
      setTargetDate(initialTargetDate);
      setPrepStartDate(defaultStartISO);
      setFocusedField(null);
      setNow(new Date());
      setRenderModal(true);

      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(sheetTranslateY, {
          toValue: 0,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    } else if (renderModal) {
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(sheetTranslateY, {
          toValue: 420,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(() => {
        setRenderModal(false);
      });
    }
  }, [
    visible,
    initialExamName,
    initialTargetDate,
    defaultStartISO,
    backdropOpacity,
    sheetTranslateY,
    renderModal,
  ]);

  // Live 1-second countdown ticker while bottom sheet is open
  useEffect(() => {
    if (!visible) return undefined;
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, [visible]);

  const liveCountdownText = useMemo(() => {
    if (!isValidISODate(targetDate)) {
      return '--d : --h : --m : --s';
    }
    const target = new Date(`${targetDate}T09:00:00`);
    const diffMs = Math.max(0, target.getTime() - now.getTime());

    const days = Math.floor(diffMs / 86400000);
    const hours = Math.floor((diffMs % 86400000) / 3600000);
    const minutes = Math.floor((diffMs % 3600000) / 60000);
    const seconds = Math.floor((diffMs % 60000) / 1000);

    const pad = (n: number) => String(n).padStart(2, '0');
    return `${days}d : ${pad(hours)}h : ${pad(minutes)}m : ${pad(seconds)}s`;
  }, [targetDate, now]);

  const handleSave = () => {
    const cleanName = examName.trim() || initialExamName || 'Primary Exam';
    const cleanTarget = isValidISODate(targetDate)
      ? targetDate
      : initialTargetDate;
    const cleanStart = isValidISODate(prepStartDate)
      ? prepStartDate
      : defaultStartISO;

    onSave({
      examName: cleanName,
      targetDate: cleanTarget,
      prepStartDate: cleanStart,
    });
    onClose();
  };

  if (!renderModal) return null;

  return (
    <Modal
      visible={renderModal}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.modalRoot}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Dimmed Backdrop (tap to dismiss) */}
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onClose}
            testID="primary-exam-sheet-backdrop"
            accessibilityLabel="Dismiss primary exam bottom sheet"
          />
        </Animated.View>

        {/* Bottom Sheet Container */}
        <Animated.View
          testID="primary-exam-bottom-sheet"
          style={[
            styles.sheet,
            {
              backgroundColor: colors.sheetBg,
              borderTopColor: colors.sheetBorder,
              paddingBottom: Math.max(24, insets.bottom + 14),
              transform: [{ translateY: sheetTranslateY }],
            },
          ]}
        >
          {/* Centered Top Drag Handle */}
          <View
            style={[styles.dragHandle, { backgroundColor: colors.dragHandle }]}
          />

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            bounces={false}
          >
            {/* Header Row */}
            <View style={styles.headerRow}>
              <View style={styles.headerTextWrap}>
                <Text style={[styles.title, { color: colors.ink }]}>
                  Primary Exam Countdown
                </Text>
                <Text style={[styles.subtitle, { color: colors.muted }]}>
                  Set your main target exam & date
                </Text>
              </View>

              <Pressable
                onPress={onClose}
                testID="close-primary-exam-sheet"
                style={({ pressed }) => [
                  styles.closeButton,
                  {
                    backgroundColor: colors.closeBtnBg,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Close bottom sheet"
              >
                <X size={16} color={colors.muted} strokeWidth={2.4} />
              </Pressable>
            </View>

            {/* Live Remaining Time Highlight Box */}
            <View
              style={[
                styles.liveCard,
                {
                  backgroundColor: colors.primaryTealSoftBg,
                  borderColor: colors.primaryTealSoftBorder,
                },
              ]}
            >
              <Text
                style={[styles.liveCardLabel, { color: colors.primaryTeal }]}
              >
                LIVE REMAINING TIME
              </Text>
              <Text
                testID="live-remaining-time-value"
                style={[styles.liveCardValue, { color: colors.ink }]}
              >
                {liveCountdownText}
              </Text>
            </View>

            {/* Quick Exam Presets */}
            <View style={styles.sectionBlock}>
              <Text style={[styles.fieldLabel, { color: colors.muted }]}>
                Quick Exam Presets
              </Text>
              <View style={styles.presetsWrap}>
                {EXAM_PRESETS.map((preset) => {
                  const isSelected =
                    examName.trim().toLowerCase() === preset.toLowerCase();
                  return (
                    <Pressable
                      key={preset}
                      onPress={() => setExamName(preset)}
                      style={({ pressed }) => [
                        styles.presetChip,
                        {
                          borderColor: isSelected
                            ? colors.primaryTeal
                            : colors.chipBorder,
                          backgroundColor: isSelected
                            ? colors.primaryTealSoftBg
                            : 'transparent',
                          opacity: pressed ? 0.75 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetChipText,
                          {
                            color: isSelected
                              ? colors.primaryTeal
                              : colors.ink,
                          },
                        ]}
                      >
                        {preset}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Exam Name Field */}
            <View style={styles.sectionBlock}>
              <Text style={[styles.fieldLabel, { color: colors.muted }]}>
                Exam Name
              </Text>
              <TextInput
                value={examName}
                onChangeText={setExamName}
                onFocus={() => setFocusedField('examName')}
                onBlur={() =>
                  setFocusedField((prev) => (prev === 'examName' ? null : prev))
                }
                placeholder="e.g., NEET UG 2027"
                placeholderTextColor={colors.muted}
                accessibilityLabel="Exam name input"
                style={[
                  styles.textInput,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor:
                      focusedField === 'examName'
                        ? colors.primaryTeal
                        : colors.inputBorder,
                    color: colors.ink,
                  },
                ]}
              />
            </View>

            {/* 2-Column Date Inputs: Primary Exam Date & Prep Start Date */}
            <View style={styles.dateRow}>
              {/* Primary Exam Date */}
              <View style={styles.dateCol}>
                <Text style={[styles.fieldLabel, { color: colors.muted }]}>
                  Primary Exam Date
                </Text>
                <View
                  style={[
                    styles.dateInputWrap,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor:
                        focusedField === 'targetDate'
                          ? colors.primaryTeal
                          : colors.inputBorder,
                    },
                  ]}
                >
                  <TextInput
                    value={targetDate}
                    onChangeText={setTargetDate}
                    onFocus={() => setFocusedField('targetDate')}
                    onBlur={() =>
                      setFocusedField((prev) =>
                        prev === 'targetDate' ? null : prev
                      )
                    }
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={colors.muted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType={
                      Platform.OS === 'ios'
                        ? 'numbers-and-punctuation'
                        : 'default'
                    }
                    accessibilityLabel="Primary exam date input"
                    style={[styles.dateTextInput, { color: colors.ink }]}
                  />
                  {onOpenNativeDatePicker && (
                    <Pressable
                      onPress={() =>
                        onOpenNativeDatePicker(
                          'targetDate',
                          targetDate,
                          setTargetDate
                        )
                      }
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="Pick primary exam date"
                    >
                      <Calendar size={16} color={colors.primaryTeal} />
                    </Pressable>
                  )}
                </View>
              </View>

              {/* Prep Start Date */}
              <View style={styles.dateCol}>
                <Text style={[styles.fieldLabel, { color: colors.muted }]}>
                  Prep Start Date
                </Text>
                <View
                  style={[
                    styles.dateInputWrap,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor:
                        focusedField === 'prepStartDate'
                          ? colors.primaryTeal
                          : colors.inputBorder,
                    },
                  ]}
                >
                  <TextInput
                    value={prepStartDate}
                    onChangeText={setPrepStartDate}
                    onFocus={() => setFocusedField('prepStartDate')}
                    onBlur={() =>
                      setFocusedField((prev) =>
                        prev === 'prepStartDate' ? null : prev
                      )
                    }
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={colors.muted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType={
                      Platform.OS === 'ios'
                        ? 'numbers-and-punctuation'
                        : 'default'
                    }
                    accessibilityLabel="Prep start date input"
                    style={[styles.dateTextInput, { color: colors.ink }]}
                  />
                  {onOpenNativeDatePicker && (
                    <Pressable
                      onPress={() =>
                        onOpenNativeDatePicker(
                          'prepStartDate',
                          prepStartDate,
                          setPrepStartDate
                        )
                      }
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="Pick prep start date"
                    >
                      <Calendar size={16} color={colors.muted} />
                    </Pressable>
                  )}
                </View>
              </View>
            </View>

            {/* Primary Save CTA Button */}
            <Pressable
              onPress={handleSave}
              testID="save-primary-exam-date"
              style={({ pressed }) => [
                styles.saveButton,
                {
                  backgroundColor: colors.primaryTeal,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                  opacity: pressed ? 0.92 : 1,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Save Primary Exam Countdown"
            >
              <Text style={styles.saveButtonText}>
                Save Primary Exam Countdown
              </Text>
            </Pressable>
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(2, 6, 23, 0.50)',
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '85%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    ...Platform.select({
      ios: {
        shadowColor: '#020617',
        shadowOffset: { width: 0, height: -8 },
        shadowOpacity: 0.18,
        shadowRadius: 24,
      },
      android: {
        elevation: 16,
      },
    }),
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 999,
    alignSelf: 'center',
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 14,
    gap: 12,
  },
  headerTextWrap: {
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveCard: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 14,
    alignItems: 'center',
    marginBottom: 16,
  },
  liveCardLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  liveCardValue: {
    fontSize: 22,
    fontWeight: '800',
    marginTop: 3,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.3,
  },
  sectionBlock: {
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  presetsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  presetChipText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  textInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '600',
  },
  dateRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 18,
  },
  dateCol: {
    flex: 1,
    minWidth: 0,
  },
  dateInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: Platform.OS === 'ios' ? 10 : 4,
    gap: 6,
  },
  dateTextInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    paddingVertical: Platform.OS === 'ios' ? 0 : 6,
    minWidth: 0,
    fontVariant: ['tabular-nums'],
  },
  saveButton: {
    width: '100%',
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#1F7A6C',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.22,
        shadowRadius: 12,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
