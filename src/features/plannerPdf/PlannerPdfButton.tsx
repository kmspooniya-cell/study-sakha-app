import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FileDown } from 'lucide-react-native';

interface PlannerPdfButtonProps {
  onPress: () => void;
  isDarkTheme: boolean;
}

/**
 * Study Sakha Header PDF Pill Button (placed beside Settings icon in StudyPlannerScreen)
 */
export const PlannerPdfButton: React.FC<PlannerPdfButtonProps> = ({ onPress, isDarkTheme }) => {
  const accent = isDarkTheme ? '#5b8ef4' : '#2563eb';
  const bg = isDarkTheme ? 'rgba(34, 51, 84, 0.9)' : '#dbeafe';
  const border = isDarkTheme ? 'rgba(91, 142, 244, 0.45)' : 'rgba(37, 99, 235, 0.35)';
  const ring = isDarkTheme ? '#0c1018' : '#f8fafc';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Smart PDF Export Studio"
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: bg, borderColor: border, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <FileDown size={14} color={accent} strokeWidth={2.2} />
      <Text style={[styles.label, { color: accent }]}>PDF</Text>
      <View style={[styles.dot, { backgroundColor: accent, borderColor: ring }]} />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  pill: {
    position: 'relative',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  label: { fontSize: 12, fontWeight: '700' },
  dot: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 2,
  },
});
