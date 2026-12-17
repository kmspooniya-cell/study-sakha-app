import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useGroupColors } from '../theme';
import { GroupSettingsScreenProps, SlowModeOption } from '../types';
import { useGroupSettings } from '../context/GroupSettingsContext';
import { ScreenHeader } from '../components/ScreenHeader';
import {
  PrimaryButton,
  SectionTitle,
  SettingsCard,
  ToggleRow,
} from '../components/SettingsUI';
import { StudiconIcon } from '../components/StudiconIcon';

const LeaderAccessRestricted: React.FC<{
  title: string;
  onBack: () => void;
}> = ({ title, onBack }) => {
  const c = useGroupColors();
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader title={title} onBack={onBack} />
      <View style={[styles.scroll, { backgroundColor: c.bg, padding: 16, justifyContent: 'center' }]}>
        <SettingsCard style={{ padding: 20, alignItems: 'center', gap: 10 }}>
          <Ionicons name="lock-closed-outline" size={32} color={c.danger} />
          <Text style={[styles.dangerTitle, { color: c.ink }]}>Leader permission required</Text>
          <Text style={[styles.metaText, { color: c.muted, textAlign: 'center' }]}>
            Only the group leader or an authorized admin can access this moderation tool.
          </Text>
          <PrimaryButton title="Go Back" onPress={onBack} style={{ width: '100%', marginTop: 6 }} />
        </SettingsCard>
      </View>
    </SafeAreaView>
  );
};

/* 1. Join Requests */
export const JoinRequestsScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const { group, isLeader, approveJoinRequest, declineJoinRequest, showToast } = useGroupSettings();
  const c = useGroupColors();
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!isLeader) {
    return <LeaderAccessRestricted title="Join requests" onBack={() => navigation.goBack()} />;
  }

  const handleApprove = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await approveJoinRequest(id);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not approve request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDecline = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await declineJoinRequest(id);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not decline request.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader title="Join requests" onBack={() => navigation.goBack()} />
      <ScrollView style={[styles.scroll, { backgroundColor: c.bg }]} contentContainerStyle={styles.content}>
        {group.joinRequests.length === 0 ? (
          <SettingsCard style={styles.emptyCard}>
            <Ionicons name="checkmark-done-circle-outline" size={34} color={c.success} />
            <Text style={[styles.emptyTitle, { color: c.ink }]}>All caught up!</Text>
            <Text style={[styles.emptySub, { color: c.muted }]}>
              No pending join requests right now.
            </Text>
          </SettingsCard>
        ) : (
          group.joinRequests.map((req) => (
            <SettingsCard key={req.id} style={styles.reqCard}>
              <View style={styles.rowBetween}>
                <Text style={[styles.boldTitle, { color: c.ink }]}>{req.name}</Text>
                <Text style={[styles.metaText, { color: c.muted }]}>{req.requestedAt}</Text>
              </View>
              <Text style={[styles.tagLine, { color: c.primary }]}>
                {req.targetExam} · Avg {req.avgDailyHours}h/day
              </Text>
              <Text style={[styles.noteText, { color: c.inkSecondary }]}>&quot;{req.note}&quot;</Text>
              <View style={styles.dualBtnRow}>
                <PrimaryButton
                  title="Decline"
                  variant="outline"
                  disabled={busyId === req.id}
                  onPress={() => void handleDecline(req.id)}
                  style={{ flex: 1, height: 42 }}
                />
                <PrimaryButton
                  title="Approve"
                  variant="primary"
                  disabled={busyId === req.id}
                  onPress={() => void handleApprove(req.id)}
                  style={{ flex: 1, height: 42 }}
                />
              </View>
            </SettingsCard>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

/* 2. Manage Group Members */
export const ManageMembersScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const {
    group,
    isLeader,
    currentUserId,
    toggleCoLeader,
    removeMember,
    nudgeMember,
    showToast,
  } = useGroupSettings();
  const c = useGroupColors();
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!isLeader) {
    return (
      <LeaderAccessRestricted title="Manage group members" onBack={() => navigation.goBack()} />
    );
  }

  const filtered = group.members.filter((m) =>
    m.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const runAction = async (memberId: string, fn: () => Promise<void>) => {
    if (busyId) return;
    setBusyId(memberId);
    try {
      await fn();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not update member.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader title="Manage group members" onBack={() => navigation.goBack()} />
      <ScrollView style={[styles.scroll, { backgroundColor: c.bg }]} contentContainerStyle={styles.content}>
        <TextInput
          style={[
            styles.searchInput,
            { backgroundColor: c.surface, borderColor: c.border, color: c.ink },
          ]}
          placeholder="Search member by name..."
          placeholderTextColor={c.muted}
          value={search}
          onChangeText={setSearch}
        />

        {filtered.length === 0 ? (
          <SettingsCard style={styles.emptyCard}>
            <Ionicons name="people-outline" size={32} color={c.muted} />
            <Text style={[styles.emptyTitle, { color: c.ink }]}>No members found</Text>
            <Text style={[styles.emptySub, { color: c.muted }]}>
              Active members in this group will appear here.
            </Text>
          </SettingsCard>
        ) : (
          filtered.map((member) => {
            const isOwnerOrSelf =
              member.role === 'leader' ||
              member.backendRole === 'Owner' ||
              member.userId === currentUserId;
            return (
              <SettingsCard key={member.id} style={styles.memberCard}>
                <View style={styles.memberTop}>
                  <StudiconIcon id={member.studicon} size={20} containerSize={42} />
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={[styles.boldTitle, { color: c.ink }]}>{member.name}</Text>
                      <View style={[styles.roleChip, { backgroundColor: c.primarySoft }]}>
                        <Text style={[styles.roleChipText, { color: c.primary }]}>
                          {member.role}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.metaText, { color: c.muted }]}>
                      {member.status} · Today: {member.todayHours}h
                    </Text>
                  </View>
                </View>
                {!isOwnerOrSelf ? (
                  <View style={styles.memberActions}>
                    <TouchableOpacity
                      disabled={busyId === member.id}
                      onPress={() => void runAction(member.id, () => nudgeMember(member.id))}
                      style={[styles.smallActionBtn, { backgroundColor: c.surfaceMuted }]}
                    >
                      <Text style={[styles.smallActionText, { color: c.inkSecondary }]}>Nudge</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      disabled={busyId === member.id}
                      onPress={() => void runAction(member.id, () => toggleCoLeader(member.id))}
                      style={[styles.smallActionBtn, { backgroundColor: c.surfaceMuted }]}
                    >
                      <Text style={[styles.smallActionText, { color: c.inkSecondary }]}>
                        {member.role === 'co-leader' ? 'Demote' : 'Co-Leader'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      disabled={busyId === member.id}
                      onPress={() => void runAction(member.id, () => removeMember(member.id))}
                      style={[styles.smallActionBtn, { backgroundColor: c.dangerSoft }]}
                    >
                      <Text style={[styles.smallActionText, { color: c.danger }]}>Remove</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </SettingsCard>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

/* 3. Nudge Everyone At Once */
const NUDGE_TEMPLATES = [
  'Time to lock in! Silent Focus Hall is open.',
  'Daily target check-in — stay consistent!',
  'Evening revision sprint starting in 10 mins.',
];

export const NudgeEveryoneScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const { group, isLeader, nudgeEveryone, showToast } = useGroupSettings();
  const c = useGroupColors();
  const [message, setMessage] = useState(NUDGE_TEMPLATES[0]);
  const [sending, setSending] = useState(false);

  if (!isLeader) {
    return (
      <LeaderAccessRestricted title="Nudge everyone at once" onBack={() => navigation.goBack()} />
    );
  }

  const peerCount = Math.max(1, group.memberCount, group.members.length);

  const sendNudge = async () => {
    if (sending || !message.trim()) return;
    setSending(true);
    try {
      await nudgeEveryone(message);
      navigation.goBack();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not send nudge.');
    } finally {
      setSending(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader title="Nudge everyone at once" onBack={() => navigation.goBack()} />
      <ScrollView style={[styles.scroll, { backgroundColor: c.bg }]} contentContainerStyle={styles.content}>
        <SectionTitle title="Quick templates" rightText={`Last: ${group.lastNudgedText}`} />
        <View style={{ gap: 8, marginBottom: 16 }}>
          {NUDGE_TEMPLATES.map((tpl) => (
            <TouchableOpacity
              key={tpl}
              onPress={() => setMessage(tpl)}
              style={[
                styles.tplCard,
                { backgroundColor: c.surface, borderColor: c.border },
                message === tpl && { borderColor: c.primary, backgroundColor: c.primarySoft },
              ]}
            >
              <Text style={[styles.tplText, { color: c.ink }]}>{tpl}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <SectionTitle title="Custom message" />
        <TextInput
          style={[
            styles.textArea,
            { backgroundColor: c.surface, borderColor: c.border, color: c.ink },
          ]}
          multiline
          value={message}
          onChangeText={setMessage}
          placeholder="Write your motivation ping..."
          placeholderTextColor={c.muted}
          textAlignVertical="top"
        />
      </ScrollView>
      <View style={[styles.footer, { backgroundColor: c.surface, borderTopColor: c.border }]}>
        <PrimaryButton
          title={`Send Nudge to ${peerCount} Members`}
          disabled={sending}
          onPress={() => void sendNudge()}
        />
      </View>
    </SafeAreaView>
  );
};

/* 4. Group Chat Setting */
export const GroupChatSettingScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const { group, isLeader, updateGroupChatSettings } = useGroupSettings();
  const c = useGroupColors();
  const [enabled, setEnabled] = useState(group.groupChatEnabled);
  const [slowMode, setSlowMode] = useState<SlowModeOption>(group.slowMode);
  const [muteFocus, setMuteFocus] = useState(group.muteChatInFocusHours);
  const [saving, setSaving] = useState(false);

  if (!isLeader) {
    return <LeaderAccessRestricted title="Group chat" onBack={() => navigation.goBack()} />;
  }

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await updateGroupChatSettings({
        groupChatEnabled: enabled,
        slowMode,
        muteChatInFocusHours: muteFocus,
      });
      navigation.goBack();
    } catch {
      // Toast handled by context
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader title="Group chat" onBack={() => navigation.goBack()} />
      <ScrollView style={[styles.scroll, { backgroundColor: c.bg }]} contentContainerStyle={styles.content}>
        <SettingsCard>
          <ToggleRow
            label="Enable group chat"
            subtitle="Allow members to post messages in the Chat tab"
            value={enabled}
            onValueChange={setEnabled}
          />
          <ToggleRow
            label="Auto-mute during Focus Hours"
            subtitle="Keeps discussions paused during peak morning sessions"
            value={muteFocus}
            onValueChange={setMuteFocus}
            isLast
          />
        </SettingsCard>

        {enabled ? (
          <>
            <SectionTitle title="Slow mode interval" />
            <View style={styles.chipsWrap}>
              {(['off', '30s', '2m', '5m'] as SlowModeOption[]).map((opt) => (
                <TouchableOpacity
                  key={opt}
                  onPress={() => setSlowMode(opt)}
                  style={[
                    styles.presetChip,
                    { backgroundColor: c.surface, borderColor: c.border },
                    slowMode === opt && { backgroundColor: c.primary, borderColor: c.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.presetText,
                      { color: c.inkSecondary },
                      slowMode === opt && styles.presetTextActive,
                    ]}
                  >
                    {opt.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
      <View style={[styles.footer, { backgroundColor: c.surface, borderTopColor: c.border }]}>
        <PrimaryButton title="Save Chat Settings" disabled={saving} onPress={() => void save()} />
      </View>
    </SafeAreaView>
  );
};

/* 5. Show Added Time (Leader & Member) */
export const ShowAddedTimeScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const { group, updateShowAddedTime } = useGroupSettings();
  const c = useGroupColors();
  const [showAdded, setShowAdded] = useState(group.showAddedTime);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await updateShowAddedTime(showAdded);
      navigation.goBack();
    } catch {
      // Toast handled by context
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader title="Show added time" onBack={() => navigation.goBack()} />
      <ScrollView style={[styles.scroll, { backgroundColor: c.bg }]} contentContainerStyle={styles.content}>
        <SettingsCard>
          <ToggleRow
            label="Display manually added study time"
            subtitle="Show offline or manually logged hours separately on member focus cards"
            value={showAdded}
            onValueChange={setShowAdded}
            isLast
          />
        </SettingsCard>
      </ScrollView>
      <View style={[styles.footer, { backgroundColor: c.surface, borderTopColor: c.border }]}>
        <PrimaryButton title="Save Setting" disabled={saving} onPress={() => void save()} />
      </View>
    </SafeAreaView>
  );
};

/* 6. Promote Group */
export const PromoteGroupScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const { group, isLeader, promoteGroup, copyInviteLink, showToast } = useGroupSettings();
  const c = useGroupColors();
  const [busy, setBusy] = useState(false);

  if (!isLeader) {
    return <LeaderAccessRestricted title="Promote group" onBack={() => navigation.goBack()} />;
  }

  const effectiveCount = Math.max(group.memberCount, group.members.length);

  const handlePromote = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await promoteGroup();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not promote group.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader title="Promote group" onBack={() => navigation.goBack()} />
      <ScrollView style={[styles.scroll, { backgroundColor: c.bg }]} contentContainerStyle={styles.content}>
        <SectionTitle title="Discovery card preview" />
        <SettingsCard style={{ padding: 16, gap: 8 }}>
          <View style={styles.rowBetween}>
            <Text style={[styles.boldTitle, { color: c.ink, flex: 1 }]} numberOfLines={1}>
              {group.name}
            </Text>
            <Text style={[styles.tagLine, { color: c.primary }]}>{group.category}</Text>
          </View>
          <Text style={[styles.noteText, { color: c.inkSecondary }]}>{group.introduction}</Text>
          <Text style={[styles.metaText, { color: c.muted }]}>
            Goal: {group.dailyGoalHours}h/day · {effectiveCount}/{group.capacity} seats · Last
            promoted: {group.lastPromotedText}
          </Text>
        </SettingsCard>

        <View style={{ gap: 10, marginTop: 18 }}>
          <PrimaryButton
            title="Bump to Top of Discovery"
            disabled={busy}
            onPress={() => void handlePromote()}
          />
          <PrimaryButton
            title="Copy Shareable Invite Link"
            variant="outline"
            disabled={busy}
            onPress={() => void copyInviteLink()}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

/* 7. Danger Zone (Disband Group / Leave Group) */
export const DangerZoneScreen: React.FC<GroupSettingsScreenProps> = ({ navigation }) => {
  const { group, role, isMember, disbandGroup, leaveGroup, showToast } = useGroupSettings();
  const c = useGroupColors();
  const [confirmText, setConfirmText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isLeader = role === 'leader';
  const canDisband = confirmText.trim().toLowerCase() === group.name.trim().toLowerCase();

  const handleAction = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      if (isLeader) {
        await disbandGroup();
      } else {
        await leaveGroup();
      }
      navigation.popToTop();
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : isLeader
            ? 'Could not disband this group.'
            : 'Could not leave this group.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top', 'bottom']}>
      <ScreenHeader
        title={isLeader ? 'Disband group' : 'Leave group'}
        onBack={() => navigation.goBack()}
      />
      <ScrollView style={[styles.scroll, { backgroundColor: c.bg }]} contentContainerStyle={styles.content}>
        <SettingsCard
          style={[
            styles.dangerCard,
            { backgroundColor: c.dangerSoft, borderColor: c.dangerBorder },
          ]}
        >
          <Ionicons name="warning-outline" size={34} color={c.danger} />
          <Text style={[styles.dangerTitle, { color: c.danger }]}>
            {isLeader ? `Disband "${group.name}" permanently?` : `Leave "${group.name}"?`}
          </Text>
          <Text style={[styles.dangerDesc, { color: c.inkSecondary }]}>
            {isLeader
              ? 'All members will be removed, group challenges will end, and chat history will be deleted. This action cannot be undone.'
              : 'Your personal study logs will remain safe in your Study Sakha statistics, but your group streak in this group will reset.'}
          </Text>
        </SettingsCard>

        {isLeader ? (
          <View style={{ marginTop: 18 }}>
            <Text style={[styles.confirmLabel, { color: c.muted }]}>
              Type <Text style={{ fontWeight: '800', color: c.ink }}>{group.name}</Text> to
              confirm:
            </Text>
            <TextInput
              style={[
                styles.searchInput,
                { backgroundColor: c.surface, borderColor: c.border, color: c.ink },
              ]}
              value={confirmText}
              onChangeText={setConfirmText}
              placeholder={`Type ${group.name}`}
              placeholderTextColor={c.muted}
              testID="disband-confirm-input"
            />
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: c.surface, borderTopColor: c.border }]}>
        <PrimaryButton
          title={
            submitting
              ? isLeader
                ? 'Disbanding…'
                : 'Leaving…'
              : isLeader
                ? 'Disband Group Permanently'
                : 'Confirm Leave Group'
          }
          variant="danger"
          disabled={submitting || !isMember || (isLeader && !canDisband)}
          onPress={() => void handleAction()}
          testID="danger-zone-confirm-btn"
        />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 36 },
  emptyCard: { padding: 24, alignItems: 'center', gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  emptySub: { fontSize: 13.5, textAlign: 'center' },
  reqCard: { padding: 14, marginBottom: 12, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  boldTitle: { fontSize: 15.5, fontWeight: '700' },
  metaText: { fontSize: 12.5 },
  tagLine: { fontSize: 13, fontWeight: '700' },
  noteText: { fontSize: 13.5, lineHeight: 19 },
  dualBtnRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  searchInput: {
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14.5,
    marginBottom: 14,
  },
  memberCard: { padding: 14, marginBottom: 10, gap: 12 },
  memberTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  roleChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  roleChipText: { fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
  memberActions: { flexDirection: 'row', gap: 8 },
  smallActionBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  smallActionText: { fontSize: 12.5, fontWeight: '700' },
  tplCard: {
    padding: 13,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  tplText: { fontSize: 14, fontWeight: '500' },
  textArea: {
    minHeight: 100,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    fontSize: 14.5,
  },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  presetText: { fontSize: 13.5, fontWeight: '700' },
  presetTextActive: { color: '#FFFFFF' },
  dangerCard: {
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  dangerTitle: { fontSize: 17, fontWeight: '800', textAlign: 'center' },
  dangerDesc: { fontSize: 13.5, textAlign: 'center', lineHeight: 20 },
  confirmLabel: { fontSize: 13.5, marginBottom: 8 },
  footer: {
    padding: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
