import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import type { AppFilterType } from '../types/internetProtection';

const options: Array<[AppFilterType, string]> = [['all', 'All Apps'], ['blocked', 'Blocked'], ['allowed', 'Allowed'], ['limited', 'Daily Limit']];

export function AppFilterChips({ activeFilter, onChangeFilter, dark = false }: { activeFilter: AppFilterType; onChangeFilter: (filter: AppFilterType) => void; dark?: boolean }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.content} style={styles.scroll}>
      {options.map(([key, label]) => {
        const selected = key === activeFilter;
        return (
          <Pressable key={key} onPress={() => onChangeFilter(key)} accessibilityRole="button" accessibilityState={{ selected }} style={({ pressed }) => [styles.chip, { backgroundColor: selected ? '#1e3a5f' : dark ? '#16202e' : '#fff', borderColor: selected ? '#1e3a5f' : dark ? '#334155' : '#e2e8f0', opacity: pressed ? 0.82 : 1 }]}>
            <Text style={[styles.text, { color: selected ? '#fff' : dark ? '#cbd5e1' : '#64748b' }]}>{label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, marginBottom: 10 },
  content: { gap: 7, paddingVertical: 2 },
  chip: { minHeight: 36, paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 12, fontWeight: '600' },
});
