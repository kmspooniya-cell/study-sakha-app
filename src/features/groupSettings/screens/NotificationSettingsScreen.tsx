import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useGroupColors } from '../theme';
import { GroupSettingsScreenProps } from '../types';
import { useGroupSettings } from '../context/GroupSettingsContext';
import { ScreenHeader } from '../components/ScreenHeader';
import {
  PrimaryButton,
  SectionTitle,
  SettingsCard,
  ToggleRow,
} from '../components/SettingsUI';

const REMINDER_TIMES = ['05:00 AM', '06:00 AM', '07:00 AM', '08:00 AM', '08:00 PM', '09:30 PM'];

export const NotificationSettingsScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const { group, updateNotifications } = useGroupSettings();
  const c = useGroupColors();
  const [draft, setDraft] = useState(group.notifications);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await updateNotifications(draft);
      navigation.goBack();
    } catch {
      // Toast handled by context
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader
        title="Group notification settings"
        onBack={() => navigation.goBack()}
      />

      <ScrollView style={[styles.scroll, { backgroundColor: c.bg }]} contentContainerStyle={styles.content}>
        <SectionTitle title="Focus Protection" />
        <SettingsCard>
          <ToggleRow
            label="Focus Shield"
            subtitle="Auto-silence group alerts while you are inside Silent Focus Hall"
            value={draft.focusShield}
            onValueChange={(v) => setDraft({ ...draft, focusShield: v })}
            isLast
          />
        </SettingsCard>

        <SectionTitle title="Daily Study Reminder" />
        <SettingsCard>
          <ToggleRow
            label="Daily group check-in reminder"
            subtitle={`Scheduled at ${draft.reminderTime}`}
            value={draft.dailyReminder}
            onValueChange={(v) => setDraft({ ...draft, dailyReminder: v })}
            isLast={!draft.dailyReminder}
          />
          {draft.dailyReminder ? (
            <View style={styles.chipsWrap}>
              {REMINDER_TIMES.map((time) => {
                const active = draft.reminderTime === time;
                return (
                  <TouchableOpacity
                    key={time}
                    onPress={() => setDraft({ ...draft, reminderTime: time })}
                    style={[
                      styles.chip,
                      { backgroundColor: c.surfaceMuted },
                      active && { backgroundColor: c.primary },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: c.inkSecondary },
                        active && styles.chipTextActive,
                      ]}
                    >
                      {time}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : null}
        </SettingsCard>

        <SectionTitle title="Alert Categories" />
        <SettingsCard>
          <ToggleRow
            label="Leader nudges"
            subtitle="Motivation pings from group leader"
            value={draft.leaderNudges}
            onValueChange={(v) => setDraft({ ...draft, leaderNudges: v })}
          />
          <ToggleRow
            label="Group chat messages"
            value={draft.chatMessages}
            onValueChange={(v) => setDraft({ ...draft, chatMessages: v })}
          />
          <ToggleRow
            label="Challenge & mission updates"
            value={draft.challengeUpdates}
            onValueChange={(v) => setDraft({ ...draft, challengeUpdates: v })}
          />
          <ToggleRow
            label="New member joins"
            value={draft.memberJoins}
            onValueChange={(v) => setDraft({ ...draft, memberJoins: v })}
            isLast
          />
        </SettingsCard>
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: c.surface, borderTopColor: c.border }]}>
        <PrimaryButton
          title="Save Notification Settings"
          disabled={saving}
          onPress={() => void handleSave()}
        />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 32 },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 14,
    paddingTop: 10,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  chipText: { fontSize: 12.5, fontWeight: '600' },
  chipTextActive: { color: '#FFFFFF' },
  footer: {
    padding: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
