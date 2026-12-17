import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useGroupColors } from '../theme';
import { GroupSettingsScreenProps } from '../types';
import { useGroupSettings } from '../context/GroupSettingsContext';
import { ScreenHeader } from '../components/ScreenHeader';
import { PrimaryButton, SectionTitle, SettingsCard } from '../components/SettingsUI';

export const GroupChallengeScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const { group, role, createChallenge, toggleChallengeJoin } = useGroupSettings();
  const c = useGroupColors();
  const [title, setTitle] = useState('');
  const [targetHours, setTargetHours] = useState('50');

  const handleCreate = async () => {
    try {
      await createChallenge(title, Number(targetHours) || 50);
      if (title.trim()) {
        setTitle('');
      }
    } catch {
      // Toast handled by context
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader title="Group challenge" onBack={() => navigation.goBack()} />
      <ScrollView style={[styles.scroll, { backgroundColor: c.bg }]} contentContainerStyle={styles.content}>
        {role === 'leader' ? (
          <>
            <SectionTitle title="Create new challenge" />
            <SettingsCard style={{ padding: 14, gap: 10 }}>
              <TextInput
                style={[
                  styles.input,
                  { borderColor: c.border, color: c.ink, backgroundColor: c.bg },
                ]}
                placeholder="e.g. 7-Day RAS Answer Writing Sprint"
                placeholderTextColor={c.muted}
                value={title}
                onChangeText={setTitle}
              />
              <TextInput
                style={[
                  styles.input,
                  { borderColor: c.border, color: c.ink, backgroundColor: c.bg },
                ]}
                placeholder="Target Hours (e.g. 50)"
                placeholderTextColor={c.muted}
                keyboardType="numeric"
                value={targetHours}
                onChangeText={setTargetHours}
              />
              <PrimaryButton title="+ Launch Challenge" onPress={() => void handleCreate()} />
            </SettingsCard>
          </>
        ) : null}

        <SectionTitle title={`Active challenges (${group.challenges.length})`} />
        {group.challenges.length === 0 ? (
          <SettingsCard style={styles.emptyCard}>
            <Ionicons name="trophy-outline" size={32} color={c.warning} />
            <Text style={[styles.emptyTitle, { color: c.ink }]}>No active challenges yet</Text>
            <Text style={[styles.emptySub, { color: c.muted }]}>
              {role === 'leader'
                ? 'Create a weekly study hour challenge to boost group momentum.'
                : 'Group leader has not launched a challenge yet.'}
            </Text>
          </SettingsCard>
        ) : (
          group.challenges.map((ch) => (
            <SettingsCard key={ch.id} style={styles.itemCard}>
              <View style={styles.itemHeader}>
                <Text style={[styles.itemTitle, { color: c.ink }]}>{ch.title}</Text>
                <TouchableOpacity
                  onPress={() => void toggleChallengeJoin(ch.id)}
                  style={[
                    styles.joinChip,
                    { backgroundColor: c.primarySoft },
                    ch.joined && { backgroundColor: c.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.joinChipText,
                      { color: c.primary },
                      ch.joined && { color: '#FFFFFF' },
                    ]}
                  >
                    {ch.joined ? 'Joined' : 'Join'}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text style={[styles.itemMeta, { color: c.muted }]}>
                Target: {ch.targetHours}h · {ch.durationDays} days · {ch.participants} peers
              </Text>
            </SettingsCard>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

export const LegacyMissionsScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const { group, role, addMission } = useGroupSettings();
  const c = useGroupColors();
  const [missionTitle, setMissionTitle] = useState('');

  const handleAddMission = async () => {
    try {
      await addMission(missionTitle);
      if (missionTitle.trim()) {
        setMissionTitle('');
      }
    } catch {
      // Toast handled by context
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader title="Legacy Group missions" onBack={() => navigation.goBack()} />
      <ScrollView style={[styles.scroll, { backgroundColor: c.bg }]} contentContainerStyle={styles.content}>
        {role === 'leader' ? (
          <>
            <SectionTitle title="Add group mission" />
            <SettingsCard style={{ padding: 14, gap: 10 }}>
              <TextInput
                style={[
                  styles.input,
                  { borderColor: c.border, color: c.ink, backgroundColor: c.bg },
                ]}
                placeholder="e.g. Reach 500 collective focus hours"
                placeholderTextColor={c.muted}
                value={missionTitle}
                onChangeText={setMissionTitle}
              />
              <PrimaryButton title="+ Add Mission" onPress={() => void handleAddMission()} />
            </SettingsCard>
          </>
        ) : null}

        <SectionTitle title={`Missions (${group.missions.length})`} />
        {group.missions.length === 0 ? (
          <SettingsCard style={styles.emptyCard}>
            <Ionicons name="flag-outline" size={32} color={c.teal} />
            <Text style={[styles.emptyTitle, { color: c.ink }]}>No legacy missions yet</Text>
            <Text style={[styles.emptySub, { color: c.muted }]}>
              Milestones completed by your study group appear here.
            </Text>
          </SettingsCard>
        ) : (
          group.missions.map((m) => (
            <SettingsCard key={m.id} style={styles.itemCard}>
              <Text style={[styles.itemTitle, { color: c.ink }]}>{m.title}</Text>
              <Text style={[styles.itemMeta, { color: c.muted }]}>{m.description}</Text>
              <View style={[styles.track, { backgroundColor: c.surfaceMuted }]}>
                <View style={[styles.fill, { backgroundColor: c.teal, width: `${m.progress}%` }]} />
              </View>
            </SettingsCard>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  input: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14.5,
  },
  emptyCard: { padding: 24, alignItems: 'center', gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  emptySub: { fontSize: 13.5, textAlign: 'center', lineHeight: 19 },
  itemCard: { padding: 14, marginBottom: 10, gap: 6 },
  itemHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemTitle: { fontSize: 15.5, fontWeight: '700', flex: 1 },
  itemMeta: { fontSize: 13 },
  joinChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  joinChipText: { fontSize: 12.5, fontWeight: '700' },
  track: {
    height: 7,
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 6,
  },
  fill: { height: '100%', borderRadius: 999 },
});
