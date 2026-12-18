import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { ClockIcon, PencilIcon, PlusIcon, TrashIcon } from './PlannerIcons';
import { MaterialTimePickerModal } from '../../../../components/MaterialSchedulePickers';
import {
  PlannerTimeframe,
  calculateTimeDuration,
  formatTime12h,
  minutesToTime24,
  time24ToMinutes,
} from '../plannerSettings.types';

interface CreateTimeframeViewProps {
  timeframes: PlannerTimeframe[];
  onCreateTimeframe: (tf: Omit<PlannerTimeframe, 'id'>) => void;
  onUpdateTimeframe: (tf: PlannerTimeframe) => void;
  onDeleteTimeframe: (id: string) => void;
  isDark?: boolean;
}

export const CreateTimeframeView: React.FC<CreateTimeframeViewProps> = ({
  timeframes,
  onCreateTimeframe,
  onUpdateTimeframe,
  onDeleteTimeframe,
  isDark = false,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tfName, setTfName] = useState('');
  const [tfStart, setTfStart] = useState('06:00');
  const [tfEnd, setTfEnd] = useState('08:00');
  const [activeTimeField, setActiveTimeField] = useState<'start' | 'end' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isEditing = editingId !== null;
  const durationInfo = calculateTimeDuration(tfStart, tfEnd);
  const durationPillText = durationInfo.isOvernight
    ? `Duration: ${durationInfo.label} (+1d)`
    : `Duration: ${durationInfo.label}`;

  const resetForm = () => {
    setEditingId(null);
    setTfName('');
    setTfStart('06:00');
    setTfEnd('08:00');
    setErrorMsg(null);
  };

  const handleSubmit = () => {
    const trimmed = tfName.trim();
    if (!trimmed) {
      setErrorMsg('Please enter a slot name.');
      return;
    }
    if (tfStart === tfEnd) {
      setErrorMsg('Start and end time cannot be the same.');
      return;
    }

    if (editingId) {
      onUpdateTimeframe({ id: editingId, name: trimmed, start: tfStart, end: tfEnd });
    } else {
      onCreateTimeframe({ name: trimmed, start: tfStart, end: tfEnd });
    }
    resetForm();
  };

  const handleStartEdit = (tf: PlannerTimeframe) => {
    setEditingId(tf.id);
    setTfName(tf.name);
    setTfStart(tf.start);
    setTfEnd(tf.end);
    setErrorMsg(null);
  };

  const handleDelete = (id: string) => {
    if (editingId === id) {
      resetForm();
    }
    onDeleteTimeframe(id);
  };

  const cardBg = isDark ? '#0F172A' : '#FFFFFF';
  const cardBorder = isDark ? '#1E293B' : '#E5E7EB';
  const formBoxBg = isDark ? '#1E293B' : '#F8FAFC';
  const formBoxBorder = isDark ? '#334155' : '#E5E7EB';
  const inputBg = isDark ? '#0F172A' : '#FFFFFF';
  const inputBorder = isDark ? '#334155' : '#E2E8F0';
  const tileBg = isDark ? '#0F172A' : '#FFFFFF';
  const textPrimary = isDark ? '#F8FAFC' : '#111827';
  const textSecondary = isDark ? '#94A3B8' : '#64748B';
  const badgeBg = isDark ? '#1E293B' : '#F3F5F9';
  const badgeText = isDark ? '#E2E8F0' : '#334155';
  const primaryBtnBg = isDark ? '#FFFFFF' : '#18181B';
  const primaryBtnText = isDark ? '#18181B' : '#FFFFFF';
  const itemBg = isDark ? '#1E293B' : '#F8FAFC';
  const itemBorder = isDark ? '#334155' : '#E5E7EB';

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder }]}>
        {/* Card Header: Helper text + "{count} slots" pill */}
        <View style={styles.cardHeader}>
          <Text style={[styles.helperText, { color: textSecondary }]}>
            Build readymade time slots so you don&apos;t pick times repeatedly.
          </Text>
          <View style={[styles.countBadge, { backgroundColor: badgeBg }]}>
            <Text style={[styles.countBadgeText, { color: badgeText }]}>
              {timeframes.length} {timeframes.length === 1 ? 'slot' : 'slots'}
            </Text>
          </View>
        </View>

        {/* Create / Edit Form */}
        <View style={[styles.formBox, { backgroundColor: formBoxBg, borderColor: formBoxBorder }]}>
          <View style={styles.formHeaderRow}>
            <Text style={[styles.formHeading, { color: textSecondary }]}>
              {isEditing ? 'EDIT TIMEFRAME' : 'NEW READYMADE SLOT'}
            </Text>
            {isEditing && (
              <TouchableOpacity activeOpacity={0.75} onPress={resetForm}>
                <Text style={styles.cancelEditLink}>Cancel edit</Text>
              </TouchableOpacity>
            )}
          </View>

          <TextInput
            value={tfName}
            onChangeText={(txt) => {
              setTfName(txt);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="Slot name (e.g., Morning Focus, Coaching)"
            placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
            maxLength={24}
            style={[
              styles.input,
              {
                backgroundColor: inputBg,
                borderColor: inputBorder,
                color: textPrimary,
              },
            ]}
          />

          {/* 2-Column Start & End Time Boxes */}
          <View style={styles.timeGrid}>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => setActiveTimeField('start')}
              accessibilityRole="button"
              accessibilityLabel="Timeframe start time"
              style={[styles.timePickerBox, { backgroundColor: tileBg, borderColor: inputBorder }]}
            >
              <Text style={[styles.timePickerLabel, { color: textSecondary }]}>START TIME</Text>
              <View style={styles.timePickerValueRow}>
                <ClockIcon size={14} color={textSecondary} strokeWidth={2} />
                <Text style={[styles.timePickerValue, { color: textPrimary }]}>
                  {formatTime12h(tfStart)}
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.75}
              onPress={() => setActiveTimeField('end')}
              accessibilityRole="button"
              accessibilityLabel="Timeframe end time"
              style={[styles.timePickerBox, { backgroundColor: tileBg, borderColor: inputBorder }]}
            >
              <Text style={[styles.timePickerLabel, { color: textSecondary }]}>END TIME</Text>
              <View style={styles.timePickerValueRow}>
                <ClockIcon size={14} color={textSecondary} strokeWidth={2} />
                <Text style={[styles.timePickerValue, { color: textPrimary }]}>
                  {formatTime12h(tfEnd)}
                </Text>
              </View>
            </TouchableOpacity>
          </View>

          {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

          {/* Footer Row: Live duration pill + Create/Update button */}
          <View style={styles.formFooterRow}>
            <View style={[styles.durationPill, { backgroundColor: badgeBg }]}>
              <Text style={[styles.durationPillText, { color: badgeText }]}>
                {durationPillText}
              </Text>
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={handleSubmit}
              accessibilityRole="button"
              accessibilityLabel={isEditing ? 'Update Slot' : 'Create Timeframe'}
              style={[styles.submitBtn, { backgroundColor: primaryBtnBg }]}
            >
              {!isEditing && <PlusIcon size={14} color={primaryBtnText} strokeWidth={2.5} />}
              <Text style={[styles.submitBtnText, { color: primaryBtnText }]}>
                {isEditing ? 'Update Slot' : 'Create Timeframe'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Saved Timeframes List */}
        <View style={styles.listSection}>
          <Text style={[styles.sectionTitle, { color: textSecondary }]}>
            YOUR READYMADE TIMEFRAMES
          </Text>

          {timeframes.length === 0 ? (
            <View style={styles.emptyWrap}>
              <Text style={[styles.emptyText, { color: textSecondary }]}>
                No readymade timeframes yet. Create one above to auto-fill times in the planner.
              </Text>
            </View>
          ) : (
            <View style={styles.slotList}>
              {timeframes.map((tf) => {
                const dur = calculateTimeDuration(tf.start, tf.end);
                const badgeLabel = dur.isOvernight ? `${dur.label} +1d` : dur.label;
                return (
                  <View
                    key={tf.id}
                    style={[
                      styles.slotCard,
                      { backgroundColor: itemBg, borderColor: itemBorder },
                    ]}
                  >
                    <View style={styles.slotInfo}>
                      <View style={styles.slotTitleRow}>
                        <Text numberOfLines={1} style={[styles.slotName, { color: textPrimary }]}>
                          {tf.name}
                        </Text>
                        <View style={[styles.slotDurBadge, { backgroundColor: badgeBg }]}>
                          <Text style={[styles.slotDurText, { color: badgeText }]}>
                            {badgeLabel}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.slotRange, { color: textSecondary }]}>
                        {formatTime12h(tf.start)} – {formatTime12h(tf.end)}
                      </Text>
                    </View>

                    <View style={styles.slotActions}>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={() => handleStartEdit(tf)}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit ${tf.name}`}
                        style={[styles.iconActionBtn, { backgroundColor: inputBg }]}
                      >
                        <PencilIcon size={15} color={textSecondary} strokeWidth={2} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={() => handleDelete(tf.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${tf.name}`}
                        style={[styles.iconActionBtn, styles.deleteActionBtn]}
                      >
                        <TrashIcon size={15} color="#E11D48" strokeWidth={2} />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </View>

      {/* Reuse existing Study Sakha Watch/Time Picker Modal */}
      <MaterialTimePickerModal
        visible={activeTimeField !== null}
        target={activeTimeField ?? 'start'}
        valueMinutes={time24ToMinutes(activeTimeField === 'end' ? tfEnd : tfStart)}
        onCancel={() => setActiveTimeField(null)}
        onConfirm={(minutes) => {
          const picked24hTime = minutesToTime24(minutes);
          if (activeTimeField === 'start') setTfStart(picked24hTime);
          if (activeTimeField === 'end') setTfEnd(picked24hTime);
          setActiveTimeField(null);
          if (errorMsg) setErrorMsg(null);
        }}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 16,
    gap: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  helperText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    color: '#64748B',
    fontWeight: '500',
  },
  countBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#F3F5F9',
  },
  countBadgeText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#334155',
  },
  formBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 14,
    gap: 12,
  },
  formHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  formHeading: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: '#64748B',
  },
  cancelEditLink: {
    fontSize: 12,
    fontWeight: '600',
    color: '#E11D48',
  },
  input: {
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    fontSize: 14,
    fontWeight: '500',
  },
  timeGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  timePickerBox: {
    flex: 1,
    minWidth: 0,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  timePickerLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: '#64748B',
  },
  timePickerValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timePickerValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
    fontVariant: ['tabular-nums'],
  },
  errorText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#E11D48',
  },
  formFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  durationPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F3F5F9',
  },
  durationPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    fontVariant: ['tabular-nums'],
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: '#18181B',
  },
  submitBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  listSection: {
    gap: 10,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: '#64748B',
  },
  emptyWrap: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
  },
  slotList: {
    gap: 10,
  },
  slotCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#F8FAFC',
  },
  slotInfo: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  slotTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  slotName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
    flexShrink: 1,
  },
  slotDurBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#F3F5F9',
  },
  slotDurText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
    fontVariant: ['tabular-nums'],
  },
  slotRange: {
    fontSize: 12.5,
    color: '#64748B',
    fontVariant: ['tabular-nums'],
  },
  slotActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconActionBtn: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteActionBtn: {
    backgroundColor: '#FFF1F2',
  },
});
