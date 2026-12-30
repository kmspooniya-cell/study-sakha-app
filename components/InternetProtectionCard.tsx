import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { ShieldAlert } from 'lucide-react-native';
import type { InternetProtectionState } from '../types/internetProtection';

export function InternetProtectionCard({ netState, normalBlockedCount, focusBlockedCount, onToggleEnabled, onPressRetryVpn, onPressAllowVpn }: { netState: InternetProtectionState; normalBlockedCount: number; focusBlockedCount: number; onToggleEnabled: (enabled: boolean) => void; onPressRetryVpn: () => void; onPressAllowVpn: () => void }) {
  const denied = netState.enabled && !netState.vpnPermissionGranted;
  const disconnected = netState.enabled && netState.vpnPermissionGranted && (netState.vpnDisconnected || !netState.vpnRunning);
  const compromised = denied || disconnected;
  const badge = !netState.enabled ? 'OFF' : denied ? 'Auth Needed' : disconnected ? 'VPN Off' : 'ON';
  const subtitle = !netState.enabled ? 'Off • Turn on to block internet for blocked apps' : disconnected ? 'VPN interrupted • App Blocking stays active' : denied ? 'Android VPN permission needed for internet blocking' : `${normalBlockedCount} Normal, ${focusBlockedCount} Focus apps blocked from internet`;
  return <View style={[styles.card, compromised && styles.compromised]}>
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: compromised ? '#fef3c7' : '#e0f2fe' }]}><ShieldAlert size={20} color={compromised ? '#d97706' : '#0284c7'} /></View>
      <View style={styles.copy}><View style={styles.titleRow}><Text style={styles.title}>Internet Protection</Text><Text style={[styles.badge, { color: compromised ? '#b45309' : netState.enabled ? '#15803d' : '#475569', backgroundColor: compromised ? '#fffbeb' : netState.enabled ? '#ecfdf5' : '#f1f5f9' }]}>{badge}</Text></View><Text style={styles.subtitle}>{subtitle}</Text></View>
      <Switch value={netState.enabled} onValueChange={onToggleEnabled} trackColor={{ false: '#cbd5e1', true: '#2563eb' }} thumbColor="#fff" accessibilityLabel="Toggle Internet Protection" />
    </View>
    {disconnected && <View style={styles.action}><Text style={styles.danger}>Protection compromised</Text><Pressable onPress={onPressRetryVpn} style={styles.actionButton}><Text style={styles.danger}>Retry</Text></Pressable></View>}
    {denied && <View style={styles.action}><Text style={styles.warn}>VPN permission denied</Text><Pressable onPress={onPressAllowVpn} style={styles.actionButton}><Text style={styles.warn}>Allow VPN</Text></Pressable></View>}
  </View>;
}
const styles = StyleSheet.create({ card: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e6ebf2', borderRadius: 18, padding: 14, marginBottom: 12, elevation: 2 }, compromised: { borderColor: '#fca5a5', backgroundColor: '#fffafa' }, row: { flexDirection: 'row', alignItems: 'center', gap: 12 }, icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, copy: { flex: 1, minWidth: 0 }, titleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flexWrap: 'wrap' }, title: { fontSize: 14.5, fontWeight: '700', color: '#0f172a' }, badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 9, fontSize: 11, fontWeight: '600' }, subtitle: { fontSize: 11.8, color: '#64748b', marginTop: 3, lineHeight: 16 }, action: { marginTop: 10, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: '#fecaca', backgroundColor: '#fef2f2', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, actionButton: { minHeight: 36, paddingHorizontal: 11, borderRadius: 9, borderWidth: 1, borderColor: '#f87171', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }, danger: { color: '#b91c1c', fontSize: 12, fontWeight: '600' }, warn: { color: '#92400e', fontSize: 12, fontWeight: '600' },
});
