import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { CheckIcon, TrashIcon } from './PlannerIcons';
import { PlannerSubject, SUBJECT_COLORS } from '../plannerSettings.types';
import { DeleteSubjectModal } from './DeleteSubjectModal';

interface SubjectPreferenceViewProps {
  subjects: PlannerSubject[];
  onAddSubject: (name: string, color: string) => void;
  onDeleteSubject: (subject: PlannerSubject) => void;
  isDark?: boolean;
}

export const SubjectPreferenceView: React.FC<SubjectPreferenceViewProps> = ({
  subjects,
  onAddSubject,
  onDeleteSubject,
  isDark = false,
}) => {
  const [nameInput, setNameInput] = useState('');
  const [selectedColor, setSelectedColor] = useState<string>(SUBJECT_COLORS[0].hex);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PlannerSubject | null>(null);

  const handleAdd = () => {
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setErrorMsg('Please enter a subject name.');
      return;
    }
    const isDuplicate = subjects.some(
      (s) => s.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (isDuplicate) {
      setErrorMsg(`"${trimmed}" is already in your subjects.`);
      return;
    }
    onAddSubject(trimmed, selectedColor);
    setNameInput('');
    setErrorMsg(null);
  };

  const cardBg = isDark ? '#0F172A' : '#FFFFFF';
  const cardBorder = isDark ? '#1E293B' : '#E5E7EB';
  const subBoxBg = isDark ? '#1E293B' : '#F8FAFC';
  const subBoxBorder = isDark ? '#334155' : '#E5E7EB';
  const inputBg = isDark ? '#0F172A' : '#FFFFFF';
  const inputBorder = isDark ? '#334155' : '#E2E8F0';
  const textPrimary = isDark ? '#F8FAFC' : '#111827';
  const textSecondary = isDark ? '#94A3B8' : '#64748B';
  const badgeBg = isDark ? '#1E293B' : '#F3F5F9';
  const badgeText = isDark ? '#E2E8F0' : '#334155';
  const dividerColor = isDark ? '#1E293B' : '#F1F5F9';
  const addBtnBg = isDark ? '#FFFFFF' : '#18181B';
  const addBtnText = isDark ? '#18181B' : '#FFFFFF';
  const outerRingColor = isDark ? '#FFFFFF' : '#18181B';

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      nestedScrollEnabled
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder }]}>
        {/* Card Header: Helper text + "{count} active" pill */}
        <View style={styles.cardHeader}>
          <Text style={[styles.helperText, { color: textSecondary }]}>
            Manage your subjects & tag colors for quick planning.
          </Text>
          <View style={[styles.countBadge, { backgroundColor: badgeBg }]}>
            <Text style={[styles.countBadgeText, { color: badgeText }]}>
              {subjects.length} active
            </Text>
          </View>
        </View>

        {/* Inline Add Subject Box */}
        <View style={[styles.addBox, { backgroundColor: subBoxBg, borderColor: subBoxBorder }]}>
          <View style={styles.inputRow}>
            <TextInput
              value={nameInput}
              onChangeText={(txt) => {
                setNameInput(txt);
                if (errorMsg) setErrorMsg(null);
              }}
              onSubmitEditing={handleAdd}
              returnKeyType="done"
              placeholder="Add subject (e.g., Economics, Coding)"
              placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
              maxLength={28}
              style={[
                styles.input,
                {
                  backgroundColor: inputBg,
                  borderColor: inputBorder,
                  color: textPrimary,
                },
              ]}
            />
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={handleAdd}
              accessibilityRole="button"
              accessibilityLabel="Add subject"
              style={[styles.addBtn, { backgroundColor: addBtnBg }]}
            >
              <Text style={[styles.addBtnText, { color: addBtnText }]}>Add</Text>
            </TouchableOpacity>
          </View>

          {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

          <View style={styles.colorRow}>
            <Text style={[styles.colorLabel, { color: textSecondary }]}>Color:</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.colorScroll}
              contentContainerStyle={styles.colorScrollContent}
            >
              {SUBJECT_COLORS.map((swatch) => {
                const isActive = selectedColor.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <TouchableOpacity
                    key={swatch.id}
                    activeOpacity={0.8}
                    onPress={() => setSelectedColor(swatch.hex)}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${swatch.id} color`}
                    accessibilityState={{ selected: isActive }}
                    style={[
                      styles.swatchOuter,
                      isActive && [styles.swatchOuterActive, { borderColor: outerRingColor }],
                    ]}
                  >
                    <View style={[styles.swatchDot, { backgroundColor: swatch.hex }]}>
                      {isActive && <CheckIcon size={12} color="#FFFFFF" strokeWidth={3} />}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>

        {/* Saved Subjects List */}
        {subjects.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Text style={[styles.emptyText, { color: textSecondary }]}>
              No subjects added yet. Add your first subject above.
            </Text>
          </View>
        ) : (
          <View style={styles.listWrap}>
            {subjects.map((subject, idx) => (
              <View
                key={subject.id}
                style={[
                  styles.subjectRow,
                  idx > 0 && { borderTopWidth: 1, borderTopColor: dividerColor },
                ]}
              >
                <View style={styles.subjectLeft}>
                  <View style={[styles.subjectDot, { backgroundColor: subject.color }]} />
                  <Text numberOfLines={1} style={[styles.subjectName, { color: textPrimary }]}>
                    {subject.name}
                  </Text>
                </View>

                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => setPendingDelete(subject)}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${subject.name}`}
                  style={styles.deleteIconBtn}
                >
                  <TrashIcon size={17} color="#E11D48" strokeWidth={2} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
      </View>

      <DeleteSubjectModal
        subject={pendingDelete}
        onCancel={() => setPendingDelete(null)}
        onConfirm={(subject) => {
          setPendingDelete(null);
          onDeleteSubject(subject);
        }}
        isDark={isDark}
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
    gap: 14,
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
  addBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 12,
    gap: 10,
    overflow: 'hidden',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    minWidth: 0,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    fontSize: 13.5,
    fontWeight: '500',
  },
  addBtn: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: '#18181B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  errorText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#E11D48',
  },
  colorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: '100%',
    overflow: 'hidden',
  },
  colorLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
    flexShrink: 0,
  },
  colorScroll: {
    flex: 1,
    overflow: 'hidden',
  },
  colorScrollContent: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  swatchOuter: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchOuterActive: {
    borderWidth: 1.5,
    borderColor: '#18181B',
  },
  swatchDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyWrap: {
    paddingVertical: 20,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  listWrap: {
    marginTop: 2,
  },
  subjectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    gap: 12,
  },
  subjectLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  subjectDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    flexShrink: 0,
  },
  subjectName: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#111827',
    flex: 1,
  },
  deleteIconBtn: {
    padding: 8,
    borderRadius: 12,
    backgroundColor: 'rgba(225, 29, 72, 0.08)',
  },
});
