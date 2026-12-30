import React from 'react';
import { Clock3 } from 'lucide-react-native';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { NormalScheduleRuntimeStatus } from '../types/normalSchedule';

export function NormalScheduleButton({ visible, scheduleStatus, onPress }: {
  visible: boolean;
  scheduleStatus: NormalScheduleRuntimeStatus;
  onPress: () => void;
}) {
  if (!visible) return null;
  const live = scheduleStatus.activeSchedules.length > 0;
  const count = scheduleStatus.enabledSchedules.length;
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.78} style={[styles.button, count > 0 && styles.hasSchedules, live && styles.live]} accessibilityRole="button" accessibilityLabel="Manage Normal Mode schedules">
      <Clock3 size={15} color={live ? '#b91c1c' : '#1e3a5f'} />
      <Text style={[styles.label, live && styles.liveLabel]}>{live ? 'Active' : 'Schedule'}</Text>
      {count > 0 && <View style={[styles.count, live && styles.liveCount]}><Text style={styles.countText}>{count}</Text></View>}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: { height: 46, paddingHorizontal: 11, borderRadius: 15, borderWidth: 1.5, borderColor: '#dbe4f0', backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 6 },
  hasSchedules: { backgroundColor: '#eff6ff', borderColor: '#93c5fd' },
  live: { backgroundColor: '#fef2f2', borderColor: '#fca5a5' },
  label: { fontSize: 12, fontWeight: '700', color: '#1e3a5f' },
  liveLabel: { color: '#b91c1c' },
  count: { minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 999, backgroundColor: '#1e3a5f', alignItems: 'center', justifyContent: 'center' },
  liveCount: { backgroundColor: '#dc2626' },
  countText: { fontSize: 10.5, fontWeight: '800', color: '#fff' },
});
