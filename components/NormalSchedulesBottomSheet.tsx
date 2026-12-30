import React, { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Pencil, Trash2 } from 'lucide-react-native';
import { useAndroidKeyboardOverlap } from '../hooks/useAndroidKeyboardOverlap';
import type { NormalModeSchedule } from '../types/normalSchedule';
import { DAY_LETTERS, formatDaysSummary, formatTime12h, isScheduleActiveAt } from '../utils/normalScheduleHelpers';

export interface StudyPlannerTimePickerBridgeProps {
  visible: boolean;
  valueHHMM: string;
  title: string;
  onConfirmHHMM: (value: string) => void;
  onCancel: () => void;
}

type Draft = Omit<NormalModeSchedule, 'id'>;

export function NormalSchedulesBottomSheet({
  visible,
  schedules,
  onClose,
  onToggleSchedule,
  onSaveSchedule,
  onDeleteSchedule,
  renderStudyPlannerTimePicker,
}: {
  visible: boolean;
  schedules: NormalModeSchedule[];
  onClose: () => void;
  onToggleSchedule: (id: string, enabled: boolean) => void;
  onSaveSchedule: (schedule: Draft, editingId?: string) => void;
  onDeleteSchedule: (id: string) => void;
  renderStudyPlannerTimePicker: (props: StudyPlannerTimePickerBridgeProps) => React.ReactNode;
}) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [label, setLabel] = useState('');
  const [startTime, setStartTime] = useState('14:00');
  const [endTime, setEndTime] = useState('16:00');
  const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [activeField, setActiveField] = useState<'start' | 'end' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formOffset, setFormOffset] = useState(0);
  const scrollRef = useRef<ScrollView | null>(null);
  const { height } = useWindowDimensions();
  const { containerRef, keyboardOverlap } = useAndroidKeyboardOverlap(visible);

  const close = () => {
    setActiveField(null);
    onClose();
  };

  const openNew = () => {
    setEditingId(undefined);
    setLabel('');
    setStartTime('14:00');
    setEndTime('16:00');
    setDays([0, 1, 2, 3, 4, 5, 6]);
    setError(null);
    setShowForm(true);
  };

  const openEdit = (item: NormalModeSchedule) => {
    setEditingId(item.id);
    setLabel(item.label);
    setStartTime(item.startTime);
    setEndTime(item.endTime);
    setDays(item.days.length ? [...item.days] : [0, 1, 2, 3, 4, 5, 6]);
    setError(null);
    setShowForm(true);
  };

  const save = () => {
    if (startTime === endTime) {
      setError('Start time and end time must be different.');
      return;
    }
    onSaveSchedule(
      {
        label: label.trim() || `Schedule ${schedules.length + 1}`,
        startTime,
        endTime,
        days: [...days].sort((a, b) => a - b),
        enabled: true,
      },
      editingId,
    );
    setShowForm(false);
    setEditingId(undefined);
  };

  const toggleDay = (day: number) => setDays((current) =>
    current.includes(day)
      ? (current.length > 1 ? current.filter((item) => item !== day) : current)
      : [...current, day].sort((a, b) => a - b),
  );

  const picker = renderStudyPlannerTimePicker({
    visible: visible && activeField !== null,
    valueHHMM: activeField === 'end' ? endTime : startTime,
    title: activeField === 'end' ? 'End Time (Unblock)' : 'Start Time (Block)',
    onConfirmHHMM: (value) => {
      if (activeField === 'end') setEndTime(value);
      else setStartTime(value);
      setActiveField(null);
    },
    onCancel: () => setActiveField(null),
  });

  const availableHeight = Math.max(1, height - keyboardOverlap - 16);

  return (
    <>
      <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
        <KeyboardAvoidingView
          style={styles.backdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View ref={containerRef} style={[styles.modalRoot, { paddingBottom: keyboardOverlap }]}>
            <Pressable style={styles.dismiss} onPress={close} />
            <View style={[styles.sheet, { maxHeight: Math.min(height * 0.88, availableHeight) }]}>
              <View style={styles.handle} />
              <View style={styles.header}>
                <Text style={styles.title}>Schedules</Text>
                <TouchableOpacity style={styles.close} onPress={close} accessibilityLabel="Close schedules sheet">
                  <Text style={styles.closeText}>×</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.subtitle}>Auto-block and unblock selected Normal Mode apps on time.</Text>
              <ScrollView
                ref={scrollRef}
                style={styles.body}
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
                bounces={false}
              >
                {schedules.length === 0 ? (
                  <View style={styles.empty}>
                    <Text style={styles.emptyTitle}>No schedules yet</Text>
                    <Text style={styles.emptyText}>Add one or more daily time slots to auto-block and unblock apps.</Text>
                  </View>
                ) : (
                  <View style={styles.list}>
                    {schedules.map((item) => {
                      const live = isScheduleActiveAt(item);
                      return (
                        <View key={item.id} style={[styles.card, live && styles.cardLive, !item.enabled && styles.cardPaused]}>
                          <View style={styles.cardTop}>
                            <View style={styles.timeRow}>
                              {live && <View style={styles.liveDot} />}
                              <Text style={styles.time}>{formatTime12h(item.startTime)} – {formatTime12h(item.endTime)}</Text>
                              {live && <Text style={styles.livePill}>Live</Text>}
                            </View>
                            <Switch value={item.enabled} onValueChange={(value) => onToggleSchedule(item.id, value)} />
                          </View>
                          <View style={styles.cardBottom}>
                            <Text style={styles.meta} numberOfLines={1}>
                              <Text style={styles.metaLabel}>{item.label}</Text> • {formatDaysSummary(item.days)}
                            </Text>
                            <View style={styles.actions}>
                              <TouchableOpacity onPress={() => openEdit(item)} style={styles.icon} accessibilityLabel={`Edit ${item.label}`}>
                                <Pencil size={15} color="#64748b" />
                              </TouchableOpacity>
                              <TouchableOpacity onPress={() => onDeleteSchedule(item.id)} style={styles.icon} accessibilityLabel={`Delete ${item.label}`}>
                                <Trash2 size={15} color="#dc2626" />
                              </TouchableOpacity>
                            </View>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}

                {showForm ? (
                  <View
                    style={styles.form}
                    onLayout={(event) => setFormOffset(event.nativeEvent.layout.y)}
                  >
                    <Text style={styles.formTitle}>{editingId ? 'Edit Schedule' : 'New Schedule'}</Text>
                    <TextInput
                      value={label}
                      onChangeText={setLabel}
                      onFocus={() => requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: formOffset, animated: true }))}
                      placeholder="Label (e.g. Afternoon Study)"
                      placeholderTextColor="#94a3b8"
                      style={styles.input}
                      accessibilityLabel="Schedule label"
                    />
                    <View style={styles.timeGrid}>
                      <View style={styles.field}>
                        <Text style={styles.fieldLabel}>Start (Block)</Text>
                        <TouchableOpacity style={styles.timeTrigger} onPress={() => setActiveField('start')} accessibilityRole="button" accessibilityLabel="Choose start time">
                          <Text style={styles.timeValue}>{formatTime12h(startTime)}</Text>
                        </TouchableOpacity>
                      </View>
                      <View style={styles.field}>
                        <Text style={styles.fieldLabel}>End (Unblock)</Text>
                        <TouchableOpacity style={styles.timeTrigger} onPress={() => setActiveField('end')} accessibilityRole="button" accessibilityLabel="Choose end time">
                          <Text style={styles.timeValue}>{formatTime12h(endTime)}</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                    <View style={styles.daysHeader}>
                      <Text style={styles.fieldLabel}>Repeat Days</Text>
                      <TouchableOpacity onPress={() => setDays([0, 1, 2, 3, 4, 5, 6])}>
                        <Text style={styles.everyDay}>Every Day</Text>
                      </TouchableOpacity>
                    </View>
                    <View style={styles.dayRow}>
                      {DAY_LETTERS.map((letter, index) => (
                        <TouchableOpacity
                          key={`${letter}-${index}`}
                          onPress={() => toggleDay(index)}
                          style={[styles.day, days.includes(index) && styles.daySelected]}
                        >
                          <Text style={[styles.dayText, days.includes(index) && styles.dayTextSelected]}>{letter}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    {error && <Text style={styles.error}>{error}</Text>}
                    <View style={styles.formActions}>
                      <TouchableOpacity style={styles.cancel} onPress={() => { setShowForm(false); setEditingId(undefined); setError(null); }}>
                        <Text style={styles.cancelText}>Cancel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.save} onPress={save}>
                        <Text style={styles.saveText}>{editingId ? 'Update' : 'Save Schedule'}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <TouchableOpacity style={styles.add} onPress={openNew}>
                    <Text style={styles.addText}>+ Add Schedule</Text>
                  </TouchableOpacity>
                )}
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      {picker}
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,.46)', justifyContent: 'flex-end' },
  modalRoot: { flex: 1, minHeight: 0, justifyContent: 'flex-end' },
  dismiss: { flex: 1 },
  sheet: { width: '100%', flexShrink: 1, backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, paddingBottom: 24 },
  handle: { width: 40, height: 4, borderRadius: 9, backgroundColor: '#cbd5e1', alignSelf: 'center', marginBottom: 14 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 17, fontWeight: '700', color: '#0f172a' },
  close: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 20, color: '#1e293b' },
  subtitle: { fontSize: 12.5, color: '#64748b', marginTop: 4, marginBottom: 14 },
  body: { flexShrink: 1, minHeight: 0 },
  content: { paddingBottom: 8 },
  empty: { padding: 24, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#dbe4f0', backgroundColor: '#f8fafc', alignItems: 'center', marginBottom: 14 },
  emptyTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  emptyText: { fontSize: 12, color: '#64748b', textAlign: 'center', marginTop: 4 },
  list: { gap: 10, marginBottom: 14 },
  card: { padding: 14, borderRadius: 18, borderWidth: 1, borderColor: '#e6ebf2', backgroundColor: '#fff' },
  cardLive: { borderColor: '#fca5a5', backgroundColor: '#fffcfc' },
  cardPaused: { backgroundColor: '#f8fafc' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 },
  liveDot: { width: 7, height: 7, borderRadius: 9, backgroundColor: '#dc2626' },
  time: { fontSize: 15.5, fontWeight: '800', color: '#0f172a' },
  livePill: { fontSize: 10, fontWeight: '700', color: '#dc2626', backgroundColor: '#fef2f2', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8 },
  cardBottom: { flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 8 },
  meta: { flex: 1, color: '#64748b', fontSize: 12 },
  metaLabel: { color: '#1e3a5f', fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 4 },
  icon: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  form: { padding: 15, borderRadius: 18, borderWidth: 1.5, borderColor: '#dbe4f0', backgroundColor: '#f8fafc' },
  formTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a', marginBottom: 10 },
  input: { height: 42, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1.5, borderColor: '#dbe4f0', backgroundColor: '#fff', color: '#0f172a', marginBottom: 12 },
  timeGrid: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  field: { flex: 1 },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: '#64748b', marginBottom: 5 },
  timeTrigger: { height: 44, borderRadius: 12, borderWidth: 1.5, borderColor: '#dbe4f0', backgroundColor: '#fff', justifyContent: 'center', paddingHorizontal: 12 },
  timeValue: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  daysHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  everyDay: { fontSize: 11, fontWeight: '700', color: '#1e3a5f' },
  dayRow: { flexDirection: 'row', gap: 6, marginBottom: 14 },
  day: { flex: 1, height: 34, borderRadius: 10, borderWidth: 1.5, borderColor: '#e2e8f0', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  daySelected: { backgroundColor: '#1e3a5f', borderColor: '#1e3a5f' },
  dayText: { fontSize: 11.5, fontWeight: '700', color: '#64748b' },
  dayTextSelected: { color: '#fff' },
  error: { color: '#dc2626', fontSize: 12, fontWeight: '600', marginBottom: 10 },
  formActions: { flexDirection: 'row', gap: 8 },
  cancel: { flex: 1, height: 44, borderRadius: 13, borderWidth: 1.5, borderColor: '#dbe4f0', alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: '#1e3a5f', fontWeight: '700' },
  save: { flex: 1.6, height: 44, borderRadius: 13, backgroundColor: '#1e3a5f', alignItems: 'center', justifyContent: 'center' },
  saveText: { color: '#fff', fontWeight: '700' },
  add: { height: 46, borderRadius: 14, backgroundColor: '#1e3a5f', alignItems: 'center', justifyContent: 'center' },
  addText: { color: '#fff', fontSize: 14.5, fontWeight: '700' },
});
