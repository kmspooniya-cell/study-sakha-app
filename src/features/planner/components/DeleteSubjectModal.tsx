import React from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { TrashIcon } from './PlannerIcons';
import { PlannerSubject } from '../plannerSettings.types';

interface DeleteSubjectModalProps {
  subject: PlannerSubject | null;
  onCancel: () => void;
  onConfirm: (subject: PlannerSubject) => void;
  isDark?: boolean;
}

export const DeleteSubjectModal: React.FC<DeleteSubjectModalProps> = ({
  subject,
  onCancel,
  onConfirm,
  isDark = false,
}) => {
  const cardBg = isDark ? '#0F172A' : '#FFFFFF';
  const cardBorder = isDark ? '#1E293B' : '#E5E7EB';
  const titleColor = isDark ? '#FFFFFF' : '#0F172A';
  const subtitleColor = isDark ? '#94A3B8' : '#64748B';
  const subjectTextColor = isDark ? '#F1F5F9' : '#1E293B';
  const cancelBg = isDark ? '#1E293B' : '#F3F5F9';
  const cancelText = isDark ? '#E2E8F0' : '#1E293B';

  return (
    <Modal
      visible={Boolean(subject)}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <Pressable style={styles.overlay} onPress={onCancel}>
        <Pressable
          style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={[styles.iconBox, isDark && { backgroundColor: 'rgba(225, 29, 72, 0.16)' }]}>
            <TrashIcon size={24} color="#E11D48" strokeWidth={2} />
          </View>
          <Text style={[styles.title, { color: titleColor }]}>Delete Subject?</Text>
          <Text style={[styles.subtitle, { color: subtitleColor }]}>
            Are you sure you want to delete{' '}
            <Text style={{ color: subject?.color || '#3B82F6' }}>● </Text>
            <Text style={[styles.subjectInline, { color: subjectTextColor }]}>
              {subject?.name}
            </Text>
            ?
          </Text>

          <View style={styles.actions}>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={onCancel}
              style={[styles.cancelBtn, { backgroundColor: cancelBg }]}
            >
              <Text style={[styles.cancelText, { color: cancelText }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => subject && onConfirm(subject)}
              style={styles.deleteBtn}
            >
              <Text style={styles.deleteText}>Delete</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 310,
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    elevation: 16,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#FFF1F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },
  subjectInline: {
    fontWeight: '700',
    color: '#1E293B',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
    width: '100%',
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 16,
    backgroundColor: '#F3F5F9',
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
  },
  deleteBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 16,
    backgroundColor: '#E11D48',
    alignItems: 'center',
  },
  deleteText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
