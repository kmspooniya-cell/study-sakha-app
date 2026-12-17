import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../../lib/theme';
import { GroupAvatar } from '../../groups/components/GroupAvatar';
import { useGroupColors } from '../theme';
import { GroupSettingsScreenProps } from '../types';
import { useGroupSettings } from '../context/GroupSettingsContext';
import { ScreenHeader } from '../components/ScreenHeader';
import {
  SectionTitle,
  SettingsCard,
  SettingsRow,
} from '../components/SettingsUI';

export const GroupSettingsScreen: React.FC<GroupSettingsScreenProps> = ({
  navigation,
}) => {
  const { group, role, openInviteModal } = useGroupSettings();
  const c = useGroupColors();
  const { scheme } = useTheme();
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();
  const matches = (label: string) => !q || label.toLowerCase().includes(q);

  const notificationSummary = useMemo(() => {
    if (group.notifications.focusShield) return 'Focus Shield';
    if (group.notifications.dailyReminder) return group.notifications.reminderTime;
    return 'Custom';
  }, [group.notifications]);

  const effectiveMemberCount = Math.max(group.memberCount, group.members.length);
  const capacityPercent = Math.min(
    100,
    Math.round((effectiveMemberCount / Math.max(1, group.capacity)) * 100)
  );

  const showLeaderMenuCard =
    matches('Change group name') ||
    matches('Change Group Icon') ||
    matches('Group introduction/rules') ||
    matches('Change category') ||
    matches('Change daily goal') ||
    matches('Change capacity') ||
    matches('Join method') ||
    matches('Nickname rules') ||
    matches('Change password');

  const showModerationCard =
    matches('Join requests') ||
    matches('Manage group members') ||
    matches('Nudge everyone at once') ||
    matches('Group chat') ||
    matches('Show added time') ||
    matches('Promote group');

  const statusPillLabel = group.isPasswordProtected
    ? 'Protected'
    : group.privacy === 'Private'
      ? 'Private'
      : 'Public';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: c.surface }]} edges={['top']}>
      <ScreenHeader title="Group info/settings" onBack={() => navigation.goBack()} />

      <ScrollView
        style={[styles.scroll, { backgroundColor: c.bg }]}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Group Overview Card */}
        <SettingsCard style={styles.overviewCard}>
          <View style={styles.overviewTop}>
            {group.iconType && group.iconType !== 'initials' ? (
              <GroupAvatar
                iconType={group.iconType}
                bitmojiId={group.bitmojiId}
                auraIndex={group.auraIndex}
                imageUri={group.imageUri}
                initials={group.initials}
                fallbackBg={group.accentHex || c.primary}
                size={48}
                borderRadius={14}
                isDark={scheme === 'dark'}
                uidPrefix="settings_overview"
              />
            ) : (
              <View style={[styles.avatar, { backgroundColor: group.accentHex || c.primary }]}>
                <Text style={styles.avatarText}>{group.initials}</Text>
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.overviewName, { color: c.ink }]} numberOfLines={1}>
                {group.name}
              </Text>
              <View style={styles.pillsRow}>
                <View style={[styles.pillBlue, { backgroundColor: c.primarySoft }]}>
                  <Text style={[styles.pillBlueText, { color: c.primary }]} numberOfLines={1}>
                    {group.category}
                  </Text>
                </View>
                <View
                  style={[
                    styles.pillStatus,
                    { backgroundColor: c.successSoft },
                    (group.isPasswordProtected || group.privacy === 'Private') && {
                      backgroundColor: c.warningSoft,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.pillStatusText,
                      { color: c.success },
                      (group.isPasswordProtected || group.privacy === 'Private') && {
                        color: c.warning,
                      },
                    ]}
                  >
                    {statusPillLabel}
                  </Text>
                </View>
              </View>
            </View>
            <TouchableOpacity
              onPress={openInviteModal}
              accessibilityRole="button"
              accessibilityLabel="Invite to group"
              testID="settings-overview-invite-btn"
              style={[
                styles.inviteBtn,
                { borderColor: c.border, backgroundColor: c.surface },
              ]}
            >
              <Ionicons name="copy-outline" size={15} color={c.ink} />
              <Text style={[styles.inviteBtnText, { color: c.ink }]}>Invite</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.statsRow}>
            <Text style={[styles.statText, { color: c.muted }]}>
              Daily Goal: <Text style={[styles.statBold, { color: c.ink }]}>{group.dailyGoalHours}h/day</Text>
            </Text>
            <Text style={[styles.statText, { color: c.muted }]}>
              Capacity:{' '}
              <Text style={[styles.statBold, { color: c.ink }]}>
                {effectiveMemberCount}/{group.capacity}
              </Text>
            </Text>
          </View>
          <View style={[styles.capacityTrack, { backgroundColor: c.surfaceMuted }]}>
            <View
              style={[
                styles.capacityFill,
                { backgroundColor: c.primary, width: `${capacityPercent}%` },
              ]}
            />
          </View>
        </SettingsCard>

        {/* Instant Settings Search */}
        <View
          style={[
            styles.searchBox,
            { backgroundColor: c.surface, borderColor: c.border },
          ]}
        >
          <Ionicons name="search-outline" size={18} color={c.muted} />
          <TextInput
            style={[styles.searchInput, { color: c.ink }]}
            placeholder="Search settings (e.g. capacity, chat, rules)..."
            placeholderTextColor={c.muted}
            value={query}
            onChangeText={setQuery}
            testID="group-settings-search-input"
          />
          {query.length > 0 ? (
            <TouchableOpacity
              onPress={() => setQuery('')}
              accessibilityRole="button"
              accessibilityLabel="Clear settings search"
            >
              <Ionicons name="close-circle" size={18} color={c.muted} />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* 1. Personal Settings (Both Views) */}
        {(matches('Profile') || matches('Group notification settings')) && (
          <>
            <SectionTitle title="Personal settings" />
            <SettingsCard>
              {matches('Profile') && (
                <SettingsRow
                  label="Profile"
                  value={group.profile.nickname}
                  icon="person-outline"
                  onPress={() => navigation.navigate('ProfileSettings')}
                  isLast={!matches('Group notification settings')}
                  testID="settings-row-profile"
                />
              )}
              {matches('Group notification settings') && (
                <SettingsRow
                  label="Group notification settings"
                  value={notificationSummary}
                  icon="notifications-outline"
                  onPress={() => navigation.navigate('NotificationSettings')}
                  isLast
                  testID="settings-row-notifications"
                />
              )}
            </SettingsCard>
          </>
        )}

        {/* MEMBER VIEW SPECIFIC SECTIONS */}
        {role === 'member' ? (
          <>
            {(matches('Group introduction/rules') || matches('Group leader')) && (
              <>
                <SectionTitle title="Group info" />
                <SettingsCard>
                  {matches('Group introduction/rules') && (
                    <SettingsRow
                      label="Group introduction/rules"
                      value={group.introduction}
                      icon="document-text-outline"
                      iconBg={c.purpleSoft}
                      iconColor={c.purple}
                      onPress={() => navigation.navigate('GroupIntroRules')}
                      isLast={!matches('Group leader')}
                      testID="settings-row-intro-rules"
                    />
                  )}
                  {matches('Group leader') && (
                    <SettingsRow
                      label="Group leader"
                      value={group.leaderName}
                      icon="ribbon-outline"
                      iconBg={c.warningSoft}
                      iconColor={c.warning}
                      showChevron={false}
                      isLast
                      testID="settings-row-group-leader"
                    />
                  )}
                </SettingsCard>
              </>
            )}

            {(matches('Group challenge') || matches('Legacy Group missions')) && (
              <>
                <SectionTitle title="Challenges & Missions" />
                <SettingsCard>
                  {matches('Group challenge') && (
                    <SettingsRow
                      label="Group challenge"
                      value={String(group.challenges.length)}
                      icon="trophy-outline"
                      iconBg={c.warningSoft}
                      iconColor={c.warning}
                      onPress={() => navigation.navigate('GroupChallenge')}
                      isLast={!matches('Legacy Group missions')}
                      testID="settings-row-group-challenge"
                    />
                  )}
                  {matches('Legacy Group missions') && (
                    <SettingsRow
                      label="Legacy Group missions"
                      value={String(group.missions.length)}
                      icon="flag-outline"
                      iconBg={c.tealSoft}
                      iconColor={c.teal}
                      onPress={() => navigation.navigate('LegacyMissions')}
                      isLast
                      testID="settings-row-legacy-missions"
                    />
                  )}
                </SettingsCard>
              </>
            )}

            {(matches('Category') ||
              matches('Goal time') ||
              matches('Capacity') ||
              matches('Show added time')) && (
              <>
                <SectionTitle title="Group details" />
                <SettingsCard>
                  {matches('Category') && (
                    <SettingsRow
                      label="Category"
                      value={group.category}
                      showChevron={false}
                      isLast={
                        !matches('Goal time') &&
                        !matches('Capacity') &&
                        !matches('Show added time')
                      }
                    />
                  )}
                  {matches('Goal time') && (
                    <SettingsRow
                      label="Goal time"
                      value={`${group.dailyGoalHours}h`}
                      showChevron={false}
                      isLast={!matches('Capacity') && !matches('Show added time')}
                    />
                  )}
                  {matches('Capacity') && (
                    <SettingsRow
                      label="Capacity"
                      value={`${effectiveMemberCount}/${group.capacity}`}
                      showChevron={false}
                      isLast={!matches('Show added time')}
                    />
                  )}
                  {matches('Show added time') && (
                    <SettingsRow
                      label="Show added time"
                      value={group.showAddedTime ? 'on' : 'off'}
                      onPress={() => navigation.navigate('ShowAddedTime')}
                      isLast
                      testID="settings-row-show-added-time"
                    />
                  )}
                </SettingsCard>
              </>
            )}

            {matches('Leave group') && (
              <>
                <SectionTitle title="Danger zone" />
                <SettingsCard>
                  <SettingsRow
                    label="Leave group"
                    icon="log-out-outline"
                    isDanger
                    onPress={() => navigation.navigate('DangerZone')}
                    isLast
                    testID="settings-row-leave-group"
                  />
                </SettingsCard>
              </>
            )}
          </>
        ) : (
          /* LEADER VIEW SECTIONS (ALL 19 SUB-PAGES) */
          <>
            {(matches('Group challenge') || matches('Legacy Group missions')) && (
              <>
                <SectionTitle title="Challenges & Missions" />
                <SettingsCard>
                  {matches('Group challenge') && (
                    <SettingsRow
                      label="Group challenge"
                      value={String(group.challenges.length)}
                      icon="trophy-outline"
                      iconBg={c.warningSoft}
                      iconColor={c.warning}
                      onPress={() => navigation.navigate('GroupChallenge')}
                      isLast={!matches('Legacy Group missions')}
                      testID="settings-row-group-challenge"
                    />
                  )}
                  {matches('Legacy Group missions') && (
                    <SettingsRow
                      label="Legacy Group missions"
                      value={String(group.missions.length)}
                      icon="flag-outline"
                      iconBg={c.tealSoft}
                      iconColor={c.teal}
                      onPress={() => navigation.navigate('LegacyMissions')}
                      isLast
                      testID="settings-row-legacy-missions"
                    />
                  )}
                </SettingsCard>
              </>
            )}

            {showLeaderMenuCard && (
              <>
                <SectionTitle title="Group leader menu" />
                <SettingsCard>
                  {matches('Change group name') && (
                    <SettingsRow
                      label="Change group name"
                      value={group.name}
                      icon="create-outline"
                      onPress={() => navigation.navigate('ChangeGroupName')}
                      isLast={
                        !matches('Change Group Icon') &&
                        !matches('Group introduction/rules') &&
                        !matches('Change category') &&
                        !matches('Change daily goal') &&
                        !matches('Change capacity') &&
                        !matches('Join method') &&
                        !matches('Nickname rules') &&
                        !matches('Change password')
                      }
                      testID="settings-row-change-group-name"
                    />
                  )}
                  {matches('Change Group Icon') && (
                    <SettingsRow
                      label="Change Group Icon"
                      subtitle="Update your group's profile picture."
                      icon="image-outline"
                      iconBg={c.tealSoft}
                      iconColor={c.teal}
                      rightAccessory={
                        <GroupAvatar
                          iconType={group.iconType ?? 'initials'}
                          bitmojiId={group.bitmojiId}
                          auraIndex={group.auraIndex}
                          imageUri={group.imageUri}
                          initials={group.initials}
                          fallbackBg={group.accentHex || c.primary}
                          size={28}
                          borderRadius={9}
                          isDark={scheme === 'dark'}
                          uidPrefix="settings_row_icon"
                        />
                      }
                      onPress={() => navigation.navigate('ChangeGroupIcon')}
                      isLast={
                        !matches('Group introduction/rules') &&
                        !matches('Change category') &&
                        !matches('Change daily goal') &&
                        !matches('Change capacity') &&
                        !matches('Join method') &&
                        !matches('Nickname rules') &&
                        !matches('Change password')
                      }
                      testID="settings-row-change-group-icon"
                    />
                  )}
                  {matches('Group introduction/rules') && (
                    <SettingsRow
                      label="Group introduction/rules"
                      value={group.introduction}
                      icon="document-text-outline"
                      iconBg={c.purpleSoft}
                      iconColor={c.purple}
                      onPress={() => navigation.navigate('GroupIntroRules')}
                      isLast={
                        !matches('Change category') &&
                        !matches('Change daily goal') &&
                        !matches('Change capacity') &&
                        !matches('Join method') &&
                        !matches('Nickname rules') &&
                        !matches('Change password')
                      }
                      testID="settings-row-intro-rules"
                    />
                  )}
                  {matches('Change category') && (
                    <SettingsRow
                      label="Change category"
                      value={group.category}
                      icon="grid-outline"
                      onPress={() => navigation.navigate('ChangeCategory')}
                      isLast={
                        !matches('Change daily goal') &&
                        !matches('Change capacity') &&
                        !matches('Join method') &&
                        !matches('Nickname rules') &&
                        !matches('Change password')
                      }
                      testID="settings-row-change-category"
                    />
                  )}
                  {matches('Change daily goal') && (
                    <SettingsRow
                      label="Change daily goal"
                      value={`${group.dailyGoalHours}h`}
                      icon="time-outline"
                      iconBg={c.tealSoft}
                      iconColor={c.teal}
                      onPress={() => navigation.navigate('ChangeDailyGoal')}
                      isLast={
                        !matches('Change capacity') &&
                        !matches('Join method') &&
                        !matches('Nickname rules') &&
                        !matches('Change password')
                      }
                      testID="settings-row-change-daily-goal"
                    />
                  )}
                  {matches('Change capacity') && (
                    <SettingsRow
                      label="Change capacity"
                      value={`${group.capacity} people`}
                      icon="people-outline"
                      onPress={() => navigation.navigate('ChangeCapacity')}
                      isLast={
                        !matches('Join method') &&
                        !matches('Nickname rules') &&
                        !matches('Change password')
                      }
                      testID="settings-row-change-capacity"
                    />
                  )}
                  {matches('Join method') && (
                    <SettingsRow
                      label="Join method"
                      value={group.joinMethod === 'instant' ? 'Join now' : 'Approval'}
                      icon="enter-outline"
                      iconBg={c.warningSoft}
                      iconColor={c.warning}
                      onPress={() => navigation.navigate('JoinMethod')}
                      isLast={!matches('Nickname rules') && !matches('Change password')}
                      testID="settings-row-join-method"
                    />
                  )}
                  {matches('Nickname rules') && (
                    <SettingsRow
                      label="Nickname rules"
                      value={group.nicknameRules.enabled ? 'ON' : 'OFF'}
                      icon="at-outline"
                      iconBg={c.purpleSoft}
                      iconColor={c.purple}
                      onPress={() => navigation.navigate('NicknameRules')}
                      isLast={!matches('Change password')}
                      testID="settings-row-nickname-rules"
                    />
                  )}
                  {matches('Change password') && (
                    <SettingsRow
                      label="Change password"
                      value={group.isPasswordProtected ? 'Protected' : 'Public'}
                      icon="lock-closed-outline"
                      onPress={() => navigation.navigate('ChangePassword')}
                      isLast
                      testID="settings-row-change-password"
                    />
                  )}
                </SettingsCard>
              </>
            )}

            {showModerationCard && (
              <>
                <SectionTitle title="Community & Moderation" />
                <SettingsCard>
                  {matches('Join requests') && (
                    <SettingsRow
                      label="Join requests"
                      badgeCount={group.joinRequests.length}
                      icon="person-add-outline"
                      onPress={() => navigation.navigate('JoinRequests')}
                      isLast={
                        !matches('Manage group members') &&
                        !matches('Nudge everyone at once') &&
                        !matches('Group chat') &&
                        !matches('Show added time') &&
                        !matches('Promote group')
                      }
                      testID="settings-row-join-requests"
                    />
                  )}
                  {matches('Manage group members') && (
                    <SettingsRow
                      label="Manage group members"
                      value={`${effectiveMemberCount}`}
                      icon="shield-checkmark-outline"
                      iconBg={c.tealSoft}
                      iconColor={c.teal}
                      onPress={() => navigation.navigate('ManageMembers')}
                      isLast={
                        !matches('Nudge everyone at once') &&
                        !matches('Group chat') &&
                        !matches('Show added time') &&
                        !matches('Promote group')
                      }
                      testID="settings-row-manage-members"
                    />
                  )}
                  {matches('Nudge everyone at once') && (
                    <SettingsRow
                      label="Nudge everyone at once"
                      icon="megaphone-outline"
                      iconBg={c.warningSoft}
                      iconColor={c.warning}
                      onPress={() => navigation.navigate('NudgeEveryone')}
                      isLast={
                        !matches('Group chat') &&
                        !matches('Show added time') &&
                        !matches('Promote group')
                      }
                      testID="settings-row-nudge-everyone"
                    />
                  )}
                  {matches('Group chat') && (
                    <SettingsRow
                      label="Group chat"
                      value={group.groupChatEnabled ? 'on' : 'off'}
                      icon="chatbubbles-outline"
                      onPress={() => navigation.navigate('GroupChatSetting')}
                      isLast={!matches('Show added time') && !matches('Promote group')}
                      testID="settings-row-group-chat"
                    />
                  )}
                  {matches('Show added time') && (
                    <SettingsRow
                      label="Show added time"
                      value={group.showAddedTime ? 'on' : 'off'}
                      icon="stopwatch-outline"
                      iconBg={c.purpleSoft}
                      iconColor={c.purple}
                      onPress={() => navigation.navigate('ShowAddedTime')}
                      isLast={!matches('Promote group')}
                      testID="settings-row-show-added-time"
                    />
                  )}
                  {matches('Promote group') && (
                    <SettingsRow
                      label="Promote group"
                      value={group.lastPromotedText}
                      icon="rocket-outline"
                      iconBg={c.successSoft}
                      iconColor={c.success}
                      onPress={() => navigation.navigate('PromoteGroup')}
                      isLast
                      testID="settings-row-promote-group"
                    />
                  )}
                </SettingsCard>
              </>
            )}

            {matches('Disband group') && (
              <>
                <SectionTitle title="Danger zone" />
                <SettingsCard>
                  <SettingsRow
                    label="Disband group"
                    icon="trash-outline"
                    isDanger
                    onPress={() => navigation.navigate('DangerZone')}
                    isLast
                    testID="settings-row-disband-group"
                  />
                </SettingsCard>
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 48 },
  overviewCard: { padding: 14 },
  overviewTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  overviewName: { fontSize: 17, fontWeight: '800' },
  pillsRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' },
  pillBlue: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    maxWidth: '72%',
  },
  pillBlueText: { fontSize: 11.5, fontWeight: '700' },
  pillStatus: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  pillStatusText: { fontSize: 11.5, fontWeight: '700' },
  inviteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  inviteBtnText: { fontSize: 13, fontWeight: '700' },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
    marginBottom: 8,
  },
  statText: { fontSize: 13 },
  statBold: { fontWeight: '700' },
  capacityTrack: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  capacityFill: { height: '100%', borderRadius: 999 },
  searchBox: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 44,
    borderWidth: 1,
  },
  searchInput: { flex: 1, fontSize: 14 },
});
