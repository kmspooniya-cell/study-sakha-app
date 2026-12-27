/* Modal-open draft resets and animated unmount visibility intentionally update state in effects. */
/* eslint-disable react-hooks/set-state-in-effect */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Calendar, CheckCircle2, Plus, Trash2, X } from 'lucide-react-native';
import type { ExamEntry } from '../../lib/store';

export interface ExamBottomSheetColors {
  sheetBg: string;
  sheetBorder: string;
  dragHandle: string;
  ink: string;
  muted: string;
  inputBg: string;
  inputBorder: string;
  chipBorder?: string;
  closeBtnBg: string;
  primaryTeal: string;
  primaryTealSoftBg: string;
  primaryTealSoftBorder: string;
}

interface PrimaryExamBottomSheetProps {
  visible: boolean;
  exams: ExamEntry[];
  primaryExamId: string | null;
  colors: ExamBottomSheetColors;
  onClose: () => void;
  onChangeExams: (exams: ExamEntry[], primaryExamId: string | null) => void;
  /** Cross-platform calendar picker hook */
  onOpenNativeDatePicker?: (
    field: 'targetDate' | 'prepStartDate',
    currentValue: string,
    onSelect: (isoDate: string) => void
  ) => void;
}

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

function formatDisplayDate(iso: string): string {
  if (!isValidISODate(iso)) return iso;
  const parsed = new Date(`${iso}T09:00:00`);
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getRemainingDaysLabel(iso: string, now: Date): string {
  if (!isValidISODate(iso)) return '';
  const target = new Date(`${iso}T09:00:00`);
  const diffMs = target.getTime() - now.getTime();
  if (diffMs <= 0) {
    const todayIso = formatDateToISO(now);
    return iso === todayIso ? 'Exam day!' : 'Completed';
  }
  const days = Math.ceil(diffMs / 86400000);
  return `${days} ${days === 1 ? 'day' : 'days'} left`;
}

export const PrimaryExamBottomSheet: React.FC<PrimaryExamBottomSheetProps> = ({
  visible,
  exams,
  primaryExamId,
  colors,
  onClose,
  onChangeExams,
  onOpenNativeDatePicker,
}) => {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const usableHeight = Math.max(0, height - insets.top - insets.bottom);

  const todayISO = useMemo(() => formatDateToISO(new Date()), []);

  const [examName, setExamName] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [prepStartDate, setPrepStartDate] = useState(todayISO);
  const [formError, setFormError] = useState<string | null>(null);
  const [focusedField, setFocusedField] = useState<'examName' | 'targetDate' | 'prepStartDate' | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());
  const [renderModal, setRenderModal] = useState(visible);

  const scrollRef = useRef<ScrollView | null>(null);
  const addSectionYRef = useRef(0);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Smooth backdrop fade & sheet slide-up animation (260ms ease-out cubic)
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const sheetTranslateY = useRef(new Animated.Value(420)).current;

  useEffect(() => {
    if (visible) {
      setExamName('');
      setTargetDate('');
      setPrepStartDate(formatDateToISO(new Date()));
      setFormError(null);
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
      Keyboard.dismiss();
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
  }, [visible, backdropOpacity, sheetTranslateY, renderModal]);

  useEffect(
    () => () => {
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    },
    [],
  );

  // Live 1-second countdown ticker while bottom sheet is open
  useEffect(() => {
    if (!visible) return undefined;
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, [visible]);

  const activePrimaryExam = useMemo(
    () => exams.find((exam) => exam.id === primaryExamId) ?? exams[0] ?? null,
    [exams, primaryExamId],
  );

  const liveCountdownText = useMemo(() => {
    if (!activePrimaryExam || !isValidISODate(activePrimaryExam.targetDate)) {
      return '--d : --h : --m : --s';
    }
    const target = new Date(`${activePrimaryExam.targetDate}T09:00:00`);
    const diffMs = Math.max(0, target.getTime() - now.getTime());

    const days = Math.floor(diffMs / 86400000);
    const hours = Math.floor((diffMs % 86400000) / 3600000);
    const minutes = Math.floor((diffMs % 3600000) / 60000);
    const seconds = Math.floor((diffMs % 60000) / 1000);

    const pad = (n: number) => String(n).padStart(2, '0');
    return `${days}d : ${pad(hours)}h : ${pad(minutes)}m : ${pad(seconds)}s`;
  }, [activePrimaryExam, now]);

  const handleClose = useCallback(() => {
    Keyboard.dismiss();
    onClose();
  }, [onClose]);

  const scrollAddSectionIntoView = useCallback(() => {
    if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = setTimeout(() => {
      scrollRef.current?.scrollTo({
        y: Math.max(0, addSectionYRef.current - 12),
        animated: true,
      });
    }, 120);
  }, []);

  const handleOpenDateField = useCallback(
    (field: 'targetDate' | 'prepStartDate') => {
      if (!onOpenNativeDatePicker) return;
      Keyboard.dismiss();
      const currentValue = field === 'targetDate' ? targetDate : prepStartDate;
      onOpenNativeDatePicker(field, currentValue, (isoDate) => {
        setFormError(null);
        if (field === 'targetDate') {
          setTargetDate(isoDate);
        } else {
          setPrepStartDate(isoDate);
        }
      });
    },
    [onOpenNativeDatePicker, prepStartDate, targetDate],
  );

  const handleAddExam = useCallback(() => {
    const cleanName = examName.trim().slice(0, 80);
    if (!cleanName) {
      setFormError('Please enter an exam name.');
      return;
    }
    if (!isValidISODate(targetDate)) {
      setFormError('Please select a valid exam date.');
      return;
    }
    const isDuplicate = exams.some(
      (exam) => exam.name.trim().toLowerCase() === cleanName.toLowerCase(),
    );
    if (isDuplicate) {
      setFormError('This exam is already in your list.');
      return;
    }

    const cleanPrepStart = isValidISODate(prepStartDate) ? prepStartDate : null;
    const newExam: ExamEntry = {
      id: `exam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      targetDate,
      prepStartDate: cleanPrepStart,
      createdAt: new Date().toISOString(),
    };

    const nextExams = [...exams, newExam];
    const nextPrimaryId =
      activePrimaryExam && exams.some((exam) => exam.id === activePrimaryExam.id)
        ? activePrimaryExam.id
        : newExam.id;

    onChangeExams(nextExams, nextPrimaryId);
    setExamName('');
    setTargetDate('');
    setPrepStartDate(formatDateToISO(new Date()));
    setFormError(null);
    Keyboard.dismiss();
  }, [activePrimaryExam, examName, exams, onChangeExams, prepStartDate, targetDate]);

  const handleSelectPrimary = useCallback(
    (examId: string) => {
      if (examId === activePrimaryExam?.id) return;
      Keyboard.dismiss();
      onChangeExams(exams, examId);
    },
    [activePrimaryExam?.id, exams, onChangeExams],
  );

  const handleDeleteExam = useCallback(
    (examId: string) => {
      const nextExams = exams.filter((exam) => exam.id !== examId);
      const nextPrimaryId =
        activePrimaryExam?.id === examId
          ? (nextExams[0]?.id ?? null)
          : (activePrimaryExam?.id ?? null);
      onChangeExams(nextExams, nextPrimaryId);
    },
    [activePrimaryExam?.id, exams, onChangeExams],
  );

  if (!renderModal) return null;

  return (
    <Modal
      visible={renderModal}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.modalRoot}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
      >
        <View style={[styles.backdropContainer, { paddingTop: insets.top }]}>
          {/* Dimmed Backdrop (tap to dismiss) */}
          <Animated.View
            pointerEvents="none"
            style={[styles.backdrop, { opacity: backdropOpacity }]}
          />
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={handleClose}
            testID="primary-exam-sheet-backdrop"
            accessibilityLabel="Dismiss primary exam bottom sheet"
          />

          {/* Bottom Sheet Container */}
          <Animated.View
            testID="primary-exam-bottom-sheet"
            style={[
              styles.sheet,
              {
                maxHeight: usableHeight > 0 ? usableHeight * 0.92 : '90%',
                backgroundColor: colors.sheetBg,
                borderTopColor: colors.sheetBorder,
                paddingBottom: Math.max(24, insets.bottom + 16),
                transform: [{ translateY: sheetTranslateY }],
              },
            ]}
          >
            {/* Centered Top Drag Handle */}
            <View
              style={[styles.dragHandle, { backgroundColor: colors.dragHandle }]}
            />

            {/* Header Row */}
            <View style={styles.headerRow}>
              <View style={styles.headerTextWrap}>
                <Text style={[styles.title, { color: colors.ink }]}>
                  Primary Exam Countdown
                </Text>
                <Text style={[styles.subtitle, { color: colors.muted }]}>
                  Add target exams & choose your primary countdown
                </Text>
              </View>

              <Pressable
                onPress={handleClose}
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

            <ScrollView
              ref={scrollRef}
              style={styles.sheetScroll}
              contentContainerStyle={styles.sheetScrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
              bounces={false}
            >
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
                  numberOfLines={1}
                >
                  {activePrimaryExam
                    ? `LIVE REMAINING TIME • ${activePrimaryExam.name.toUpperCase()}`
                    : 'LIVE REMAINING TIME'}
                </Text>
                <Text
                  testID="live-remaining-time-value"
                  style={[styles.liveCardValue, { color: colors.ink }]}
                >
                  {liveCountdownText}
                </Text>
              </View>

              {/* Combined Add Exam Section */}
              <View
                onLayout={(event) => {
                  addSectionYRef.current = event.nativeEvent.layout.y;
                }}
                style={[
                  styles.addSectionCard,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: colors.inputBorder,
                  },
                ]}
              >
                <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                  Add Exam
                </Text>

                {/* Exam Name Input */}
                <View style={styles.fieldGroup}>
                  <Text style={[styles.fieldLabel, { color: colors.muted }]}>
                    Exam Name
                  </Text>
                  <TextInput
                    testID="exam-name-input"
                    value={examName}
                    onChangeText={(text) => {
                      setExamName(text);
                      if (formError) setFormError(null);
                    }}
                    onFocus={() => {
                      setFocusedField('examName');
                      scrollAddSectionIntoView();
                    }}
                    onBlur={() =>
                      setFocusedField((prev) => (prev === 'examName' ? null : prev))
                    }
                    placeholder="e.g., UPSC CSE 2027"
                    placeholderTextColor={colors.muted}
                    returnKeyType="done"
                    accessibilityLabel="Exam name input"
                    style={[
                      styles.textInput,
                      {
                        backgroundColor: colors.sheetBg,
                        borderColor:
                          focusedField === 'examName'
                            ? colors.primaryTeal
                            : colors.inputBorder,
                        color: colors.ink,
                      },
                    ]}
                  />
                </View>

                {/* 2-Column Date Pickers: Exam Date & Prep Start Date */}
                <View style={styles.dateRow}>
                  {/* Exam Date */}
                  <View style={styles.dateCol}>
                    <Text style={[styles.fieldLabel, { color: colors.muted }]}>
                      Exam Date
                    </Text>
                    {onOpenNativeDatePicker ? (
                      <Pressable
                        testID="exam-date-field"
                        onPress={() => handleOpenDateField('targetDate')}
                        accessibilityRole="button"
                        accessibilityLabel="Pick exam date"
                        style={({ pressed }) => [
                          styles.dateInputWrap,
                          {
                            backgroundColor: colors.sheetBg,
                            borderColor: targetDate
                              ? colors.primaryTeal
                              : colors.inputBorder,
                            opacity: pressed ? 0.8 : 1,
                          },
                        ]}
                      >
                        <Text
                          pointerEvents="none"
                          numberOfLines={1}
                          style={[
                            styles.dateValueText,
                            { color: targetDate ? colors.ink : colors.muted },
                          ]}
                        >
                          {targetDate || 'Select date'}
                        </Text>
                        <View pointerEvents="none">
                          <Calendar size={16} color={colors.primaryTeal} />
                        </View>
                      </Pressable>
                    ) : (
                      <View
                        style={[
                          styles.dateInputWrap,
                          {
                            backgroundColor: colors.sheetBg,
                            borderColor:
                              focusedField === 'targetDate'
                                ? colors.primaryTeal
                                : colors.inputBorder,
                          },
                        ]}
                      >
                        <TextInput
                          value={targetDate}
                          onChangeText={(text) => {
                            setTargetDate(text);
                            if (formError) setFormError(null);
                          }}
                          onFocus={() => {
                            setFocusedField('targetDate');
                            scrollAddSectionIntoView();
                          }}
                          onBlur={() =>
                            setFocusedField((prev) =>
                              prev === 'targetDate' ? null : prev
                            )
                          }
                          placeholder="YYYY-MM-DD"
                          placeholderTextColor={colors.muted}
                          autoCapitalize="none"
                          autoCorrect={false}
                          accessibilityLabel="Primary exam date input"
                          style={[styles.dateTextInput, { color: colors.ink }]}
                        />
                        <Calendar size={16} color={colors.primaryTeal} />
                      </View>
                    )}
                  </View>

                  {/* Prep Start Date */}
                  <View style={styles.dateCol}>
                    <Text style={[styles.fieldLabel, { color: colors.muted }]}>
                      Prep Start Date
                    </Text>
                    {onOpenNativeDatePicker ? (
                      <Pressable
                        testID="prep-start-date-field"
                        onPress={() => handleOpenDateField('prepStartDate')}
                        accessibilityRole="button"
                        accessibilityLabel="Pick prep start date"
                        style={({ pressed }) => [
                          styles.dateInputWrap,
                          {
                            backgroundColor: colors.sheetBg,
                            borderColor: colors.inputBorder,
                            opacity: pressed ? 0.8 : 1,
                          },
                        ]}
                      >
                        <Text
                          pointerEvents="none"
                          numberOfLines={1}
                          style={[
                            styles.dateValueText,
                            { color: prepStartDate ? colors.ink : colors.muted },
                          ]}
                        >
                          {prepStartDate || 'Select date'}
                        </Text>
                        <View pointerEvents="none">
                          <Calendar size={16} color={colors.muted} />
                        </View>
                      </Pressable>
                    ) : (
                      <View
                        style={[
                          styles.dateInputWrap,
                          {
                            backgroundColor: colors.sheetBg,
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
                          onFocus={() => {
                            setFocusedField('prepStartDate');
                            scrollAddSectionIntoView();
                          }}
                          onBlur={() =>
                            setFocusedField((prev) =>
                              prev === 'prepStartDate' ? null : prev
                            )
                          }
                          placeholder="YYYY-MM-DD"
                          placeholderTextColor={colors.muted}
                          autoCapitalize="none"
                          autoCorrect={false}
                          accessibilityLabel="Prep start date input"
                          style={[styles.dateTextInput, { color: colors.ink }]}
                        />
                        <Calendar size={16} color={colors.muted} />
                      </View>
                    )}
                  </View>
                </View>

                {formError ? (
                  <Text testID="exam-form-error" style={styles.errorText}>
                    {formError}
                  </Text>
                ) : null}

                {/* Add Exam Button */}
                <Pressable
                  onPress={handleAddExam}
                  testID="add-exam-button"
                  style={({ pressed }) => [
                    styles.addButton,
                    {
                      backgroundColor: colors.primaryTeal,
                      transform: [{ scale: pressed ? 0.98 : 1 }],
                      opacity: pressed ? 0.92 : 1,
                    },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Add Exam"
                >
                  <Plus size={16} color="#FFFFFF" strokeWidth={2.5} />
                  <Text style={styles.addButtonText}>Add Exam</Text>
                </Pressable>
              </View>

              {/* Your Exams Section */}
              <View style={styles.yourExamsSection}>
                <View style={styles.yourExamsHeader}>
                  <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                    Your Exams
                  </Text>
                  <Text style={[styles.examCountText, { color: colors.muted }]}>
                    {exams.length} {exams.length === 1 ? 'exam' : 'exams'}
                  </Text>
                </View>

                {exams.length === 0 ? (
                  <View
                    style={[
                      styles.emptyExamsBox,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: colors.inputBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.emptyExamsText, { color: colors.muted }]}>
                      No exams added yet. Add an exam above to start your countdown.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.examsList}>
                    {exams.map((exam) => {
                      const isPrimary = exam.id === activePrimaryExam?.id;
                      const remainingLabel = getRemainingDaysLabel(exam.targetDate, now);
                      return (
                        <View
                          key={exam.id}
                          style={[
                            styles.examCard,
                            {
                              backgroundColor: isPrimary
                                ? colors.primaryTealSoftBg
                                : colors.inputBg,
                              borderColor: isPrimary
                                ? colors.primaryTeal
                                : colors.inputBorder,
                            },
                          ]}
                        >
                          <Pressable
                            testID={`exam-item-${exam.id}`}
                            onPress={() => handleSelectPrimary(exam.id)}
                            accessibilityRole="button"
                            accessibilityState={{ selected: isPrimary }}
                            accessibilityLabel={
                              isPrimary
                                ? `${exam.name}, Primary Exam`
                                : `Set ${exam.name} as Primary Exam`
                            }
                            style={({ pressed }) => [
                              styles.examCardMain,
                              { opacity: pressed ? 0.8 : 1 },
                            ]}
                          >
                            <View style={styles.examCardTopRow}>
                              <Text
                                style={[styles.examCardName, { color: colors.ink }]}
                                numberOfLines={1}
                              >
                                {exam.name}
                              </Text>
                              {isPrimary ? (
                                <View
                                  style={[
                                    styles.primaryBadge,
                                    { backgroundColor: colors.primaryTeal },
                                  ]}
                                >
                                  <CheckCircle2 size={11} color="#FFFFFF" strokeWidth={2.5} />
                                  <Text style={styles.primaryBadgeText}>Primary</Text>
                                </View>
                              ) : (
                                <Text style={[styles.tapPrimaryHint, { color: colors.muted }]}>
                                  Tap to set primary
                                </Text>
                              )}
                            </View>

                            <View style={styles.examCardMetaRow}>
                              <Text style={[styles.examCardDate, { color: colors.muted }]}>
                                {formatDisplayDate(exam.targetDate)}
                              </Text>
                              {remainingLabel ? (
                                <Text
                                  style={[
                                    styles.examCardRemaining,
                                    {
                                      color: isPrimary
                                        ? colors.primaryTeal
                                        : colors.muted,
                                    },
                                  ]}
                                >
                                  {remainingLabel}
                                </Text>
                              ) : null}
                            </View>
                          </Pressable>

                          <Pressable
                            testID={`delete-exam-${exam.id}`}
                            onPress={() => handleDeleteExam(exam.id)}
                            hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={`Delete ${exam.name}`}
                            style={({ pressed }) => [
                              styles.deleteExamBtn,
                              { opacity: pressed ? 0.6 : 1 },
                            ]}
                          >
                            <Trash2 size={15} color={colors.muted} />
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            </ScrollView>
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
  },
  backdropContainer: {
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
  sheetScroll: {
    flexGrow: 0,
  },
  sheetScrollContent: {
    paddingBottom: 6,
  },
  liveCard: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 14,
    alignItems: 'center',
    marginBottom: 14,
  },
  liveCardLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  liveCardValue: {
    fontSize: 22,
    fontWeight: '800',
    marginTop: 3,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.3,
  },
  addSectionCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.2,
    marginBottom: 10,
  },
  fieldGroup: {
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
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
    gap: 10,
    marginBottom: 12,
  },
  dateCol: {
    flex: 1,
    minWidth: 0,
  },
  dateInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 11,
    minHeight: 42,
    gap: 6,
  },
  dateValueText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  dateTextInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    paddingVertical: Platform.OS === 'ios' ? 10 : 6,
    minWidth: 0,
    fontVariant: ['tabular-nums'],
  },
  errorText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 10,
  },
  addButton: {
    width: '100%',
    borderRadius: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    ...Platform.select({
      ios: {
        shadowColor: '#1F7A6C',
        shadowOffset: { width: 0, height: 5 },
        shadowOpacity: 0.2,
        shadowRadius: 10,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  addButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  yourExamsSection: {
    marginBottom: 4,
  },
  yourExamsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  examCountText: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 10,
  },
  emptyExamsBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    alignItems: 'center',
  },
  emptyExamsText: {
    fontSize: 12.5,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 18,
  },
  examsList: {
    gap: 8,
  },
  examCard: {
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 10,
    gap: 8,
  },
  examCardMain: {
    flex: 1,
    minWidth: 0,
  },
  examCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 4,
  },
  examCardName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
  },
  primaryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  primaryBadgeText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '700',
  },
  tapPrimaryHint: {
    fontSize: 11,
    fontWeight: '600',
  },
  examCardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  examCardDate: {
    fontSize: 12,
    fontWeight: '500',
  },
  examCardRemaining: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  deleteExamBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
