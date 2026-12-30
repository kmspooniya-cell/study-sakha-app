import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

const presets: Array<number | null> = [15, 30, 45, 60, 120, null];
export function DailyLimitBottomSheet({ visible, appName, currentLimitMinutes, onClose, onSave }: { visible: boolean; appName: string; currentLimitMinutes: number | null; onClose: () => void; onSave: (limitMinutes: number | null) => void }) {
  const [input, setInput] = useState('');
  useEffect(() => { if (visible) setInput(currentLimitMinutes ? String(currentLimitMinutes) : ''); }, [visible, currentLimitMinutes]);
  const save = () => {
    const value = input.trim() === '' ? null : Math.max(5, Math.min(240, Number.parseInt(input, 10) || 5));
    onSave(value);
    onClose();
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.dismiss} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}><Text style={styles.title} numberOfLines={1}>Daily Limit • {appName}</Text><TouchableOpacity onPress={onClose} accessibilityLabel="Close daily limit sheet" style={styles.close}><Text style={styles.closeText}>×</Text></TouchableOpacity></View>
          <Text style={styles.description}>Set a daily usage cap for this app.</Text>
          <View style={styles.grid}>
            {presets.map((preset) => <TouchableOpacity key={String(preset)} onPress={() => setInput(preset === null ? '' : String(preset))} style={[styles.preset, (preset === null ? input === '' : input === String(preset)) && styles.selected]}><Text style={styles.presetText}>{preset === null ? 'No Limit' : preset >= 60 ? `${preset / 60} hr` : `${preset} min`}</Text></TouchableOpacity>)}
          </View>
          <Text style={styles.label}>Custom minutes (5 – 240)</Text>
          <TextInput value={input} onChangeText={(value) => setInput(value.replace(/[^0-9]/g, ''))} keyboardType="number-pad" maxLength={3} placeholder="e.g. 25" placeholderTextColor="#94a3b8" style={styles.input} />
          <TouchableOpacity onPress={save} style={styles.save}><Text style={styles.saveText}>Save Daily Limit</Text></TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,.48)', justifyContent: 'flex-end' }, dismiss: { flex: 1 }, sheet: { backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, paddingBottom: 24 }, handle: { width: 40, height: 4, borderRadius: 999, backgroundColor: '#cbd5e1', alignSelf: 'center', marginBottom: 14 }, header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }, title: { flex: 1, fontSize: 17, fontWeight: '700', color: '#0f172a' }, close: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' }, closeText: { fontSize: 20, fontWeight: '700', color: '#1e293b' }, description: { fontSize: 12.5, color: '#64748b', marginBottom: 12 }, grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }, preset: { width: '31%', minHeight: 44, borderRadius: 12, borderWidth: 1.5, borderColor: '#e2e8f0', alignItems: 'center', justifyContent: 'center' }, selected: { borderColor: '#1e3a5f', backgroundColor: '#eff6ff' }, presetText: { fontSize: 13, fontWeight: '600', color: '#1e293b' }, label: { fontSize: 12, fontWeight: '600', color: '#64748b', marginBottom: 6 }, input: { height: 44, borderRadius: 14, borderWidth: 1.5, borderColor: '#e2e8f0', paddingHorizontal: 14, color: '#0f172a', marginBottom: 16 }, save: { height: 48, borderRadius: 15, backgroundColor: '#1e3a5f', alignItems: 'center', justifyContent: 'center' }, saveText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
