import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

export function VpnRecoveryModal({ visible, onRunRecovery, onClose }: { visible: boolean; onRunRecovery: () => Promise<{ ok: boolean; message: string }>; onClose: () => void }) {
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  useEffect(() => {
    if (!visible) return;
    let active = true;
    setResult(null);
    void onRunRecovery().then((value) => { if (active) setResult(value); });
    return () => { active = false; };
  }, [onRunRecovery, visible]);
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}><View style={styles.backdrop}><View style={styles.dialog}><Text style={styles.title}>{result ? (result.ok ? 'Protection Restored' : 'Recovery Unsuccessful') : 'Recovering Protection'}</Text><Text style={styles.subtitle}>{result?.message ?? 'Verifying Android VPN authorization and restoring rules...'}</Text>{!result && <ActivityIndicator color="#2563eb" />}{result && <TouchableOpacity onPress={onClose} style={styles.button}><Text style={styles.buttonText}>{result.ok ? 'Done' : 'Close'}</Text></TouchableOpacity>}</View></View></Modal>;
}
const styles = StyleSheet.create({ backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,.5)', justifyContent: 'center', padding: 20 }, dialog: { backgroundColor: '#fff', borderRadius: 22, padding: 20 }, title: { fontSize: 17, fontWeight: '700', color: '#0f172a', textAlign: 'center', marginBottom: 5 }, subtitle: { fontSize: 12.5, color: '#64748b', textAlign: 'center', marginBottom: 16 }, button: { height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1e3a5f' }, buttonText: { color: '#fff', fontSize: 14, fontWeight: '700' } });
