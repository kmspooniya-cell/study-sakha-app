import React, { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useAndroidKeyboardOverlap } from '../hooks/useAndroidKeyboardOverlap';

const presets: (number | null)[] = [15, 30, 45, 60, 120, null];

export function DailyLimitBottomSheet({
  visible,
  appName,
  currentLimitMinutes,
  onClose,
  onSave,
}: {
  visible: boolean;
  appName: string;
  currentLimitMinutes: number | null;
  onClose: () => void;
  onSave: (limitMinutes: number | null) => void;
}) {
  const [input, setInput] = useState(currentLimitMinutes ? String(currentLimitMinutes) : '');
  const scrollRef = useRef<ScrollView | null>(null);
  const { height } = useWindowDimensions();
  const { containerRef, keyboardOverlap } = useAndroidKeyboardOverlap(visible);

  const save = () => {
    const value = input.trim() === '' ? null : Math.max(5, Math.min(240, Number.parseInt(input, 10) || 5));
    onSave(value);
    onClose();
  };

  const availableHeight = Math.max(1, height - keyboardOverlap - 16);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View ref={containerRef} style={[styles.modalRoot, { paddingBottom: keyboardOverlap }]}>
          <Pressable style={styles.dismiss} onPress={onClose} />
          <View style={[styles.sheet, { maxHeight: Math.min(height * 0.9, availableHeight) }]}>
            <View style={styles.handle} />
            <View style={styles.header}>
              <Text style={styles.title} numberOfLines={1}>Daily Limit • {appName}</Text>
              <TouchableOpacity onPress={onClose} accessibilityLabel="Close daily limit sheet" style={styles.close}>
                <Text style={styles.closeText}>×</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.description}>Set a daily usage cap for this app.</Text>
            <ScrollView
              ref={scrollRef}
              style={styles.body}
              contentContainerStyle={styles.bodyContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
              bounces={false}
            >
              <View style={styles.grid}>
                {presets.map((preset) => (
                  <TouchableOpacity
                    key={String(preset)}
                    onPress={() => setInput(preset === null ? '' : String(preset))}
                    style={[styles.preset, (preset === null ? input === '' : input === String(preset)) && styles.selected]}
                  >
                    <Text style={styles.presetText}>
                      {preset === null ? 'No Limit' : preset >= 60 ? `${preset / 60} hr` : `${preset} min`}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.label}>Custom minutes (5 – 240)</Text>
              <TextInput
                value={input}
                onChangeText={(value) => setInput(value.replace(/[^0-9]/g, ''))}
                onFocus={() => requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }))}
                keyboardType="number-pad"
                maxLength={3}
                placeholder="e.g. 25"
                placeholderTextColor="#94a3b8"
                style={styles.input}
                accessibilityLabel="Custom minutes"
              />
              <TouchableOpacity onPress={save} style={styles.save} accessibilityRole="button">
                <Text style={styles.saveText}>Save Daily Limit</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,.48)', justifyContent: 'flex-end' },
  modalRoot: { flex: 1, minHeight: 0, justifyContent: 'flex-end' },
  dismiss: { flex: 1 },
  sheet: { width: '100%', flexShrink: 1, backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, paddingBottom: 24 },
  handle: { width: 40, height: 4, borderRadius: 999, backgroundColor: '#cbd5e1', alignSelf: 'center', marginBottom: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  title: { flex: 1, fontSize: 17, fontWeight: '700', color: '#0f172a' },
  close: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 20, fontWeight: '700', color: '#1e293b' },
  description: { fontSize: 12.5, color: '#64748b', marginBottom: 12 },
  body: { flexShrink: 1, minHeight: 0 },
  bodyContent: { paddingBottom: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  preset: { width: '31%', minHeight: 44, borderRadius: 12, borderWidth: 1.5, borderColor: '#e2e8f0', alignItems: 'center', justifyContent: 'center' },
  selected: { borderColor: '#1e3a5f', backgroundColor: '#eff6ff' },
  presetText: { fontSize: 13, fontWeight: '600', color: '#1e293b' },
  label: { fontSize: 12, fontWeight: '600', color: '#64748b', marginBottom: 6 },
  input: { height: 44, borderRadius: 14, borderWidth: 1.5, borderColor: '#e2e8f0', paddingHorizontal: 14, color: '#0f172a', marginBottom: 16 },
  save: { height: 48, borderRadius: 15, backgroundColor: '#1e3a5f', alignItems: 'center', justifyContent: 'center' },
  saveText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
