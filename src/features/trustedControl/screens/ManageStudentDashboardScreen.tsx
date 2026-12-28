import React, { useCallback, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { AppNavigation, AppRoute } from '../../../../lib/navigation';
import { AppIcon } from '../components/AppIcon';
import { RevokeControlDialog } from '../components/Modals';
import {
  ActionButton,
  AnimatedSwitch,
  Badge,
  Callout,
  IconBox,
  MetaStrip,
  ScreenAnimatedView,
  TimeInputField,
  ToastOverlay,
} from '../components/Primitives';
import {
  DAYS_LIST,
  DURATION_OPTIONS,
  PROTECTION_POLICIES,
  formatDate,
  formatTime12,
} from '../constants';
import { styles } from '../styles';
import { cardShadow, useTrustedControlTheme } from '../theme';
import { useTrustedControl } from '../TrustedControlContext';
import type { AppFilter, DashboardTab, IconName } from '../types';

export const ManageStudentDashboardScreen: React.FC = () => {
  const theme = useTrustedControlTheme();
  const navigation = useNavigation<AppNavigation>();
  const route = useRoute<AppRoute<'ManageStudentDashboard'>>();

  const [selectedStudentId, setSelectedStudentId] = useState(route.params.studentId);
  const [tab, setTab] = useState<DashboardTab>('apps');
  const [appSearchQuery, setAppSearchQuery] = useState('');
  const [appFilter, setAppFilter] = useState<AppFilter>('all');
  const [showRevokeDialog, setShowRevokeDialog] = useState(false);

  const {
    managedList,
    toast,
    toastOpacity,
    toastTranslateY,
    showToast,
    getStudentProfile,
    getStudentConfig,
    toggleStudentAppBlock,
    toggleManagedFocusLock,
    toggleManagedSchedule,
    updateManagedDuration,
    updateManagedTime,
    toggleManagedDay,
    toggleManagedUninstallBlock,
    revokeControl,
  } = useTrustedControl();

  const auth = managedList.find((a) => a.student_user_id === selectedStudentId) || null;
  const stu = auth ? getStudentProfile(auth.student_user_id) : null;
  const cfg = stu ? getStudentConfig(stu.id) : null;

  const handleConfirmRevoke = useCallback(
    async (authId: string) => {
      setShowRevokeDialog(false);
      const info = await revokeControl(authId);
      if (info) {
        navigation.replace('RevokedSuccess', {
          studentName: info.studentName,
          studentUsername: info.studentUsername,
          revokedAt: info.revokedAt,
        });
      }
    },
    [navigation, revokeControl]
  );

  const dashTabs: Array<{ id: DashboardTab; icon: IconName; label: string }> = [
    { id: 'apps', icon: 'grid', label: 'Apps' },
    { id: 'schedule', icon: 'calendar', label: 'Schedule' },
    { id: 'rules', icon: 'sliders', label: 'Rules' },
    { id: 'uninstall', icon: 'shieldLock', label: 'Uninstall' },
  ];

  const renderAppsTab = () => {
    if (!stu || !cfg) return null;
    const allCount = cfg.apps.length;
    const blockedCount = cfg.apps.filter((a) => a.blocked).length;
    const allowedCount = allCount - blockedCount;
    const q = appSearchQuery.trim().toLowerCase();

    const filteredApps = cfg.apps.filter((a) => {
      if (appFilter === 'blocked' && !a.blocked) return false;
      if (appFilter === 'allowed' && a.blocked) return false;
      if (
        q &&
        !a.name.toLowerCase().includes(q) &&
        !a.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    const filters: Array<{ id: AppFilter; label: string }> = [
      { id: 'all', label: `All (${allCount})` },
      { id: 'blocked', label: `Blocked (${blockedCount})` },
      { id: 'allowed', label: `Allowed (${allowedCount})` },
    ];

    return (
      <View style={{ gap: 12 }}>
        <View style={styles.searchWrap}>
          <View style={styles.searchIconPos}>
            <AppIcon name="search" size={16} color={theme.textMuted} />
          </View>
          <TextInput
            value={appSearchQuery}
            onChangeText={setAppSearchQuery}
            placeholder="Search applications"
            placeholderTextColor={theme.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={[
              styles.input,
              styles.searchInputPad,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                color: theme.textPrimary,
              },
            ]}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingBottom: 2 }}
        >
          {filters.map((pill) => {
            const active = appFilter === pill.id;
            return (
              <TouchableOpacity
                key={pill.id}
                activeOpacity={0.78}
                onPress={() => setAppFilter(pill.id)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? theme.primary : theme.surface,
                    borderColor: active ? theme.primary : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    styles.tabular,
                    { color: active ? '#FFFFFF' : theme.textSecondary },
                  ]}
                >
                  {pill.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {filteredApps.length === 0 ? (
          <View
            style={[
              styles.card,
              cardShadow(theme),
              styles.cardBody,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text
              style={[
                styles.tSecondary,
                { color: theme.textSecondary, textAlign: 'center' },
              ]}
            >
              No matching applications
            </Text>
          </View>
        ) : (
          <View
            style={[
              styles.listGroup,
              cardShadow(theme),
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            {filteredApps.map((app, idx) => (
              <View
                key={app.id}
                style={[
                  styles.appListRow,
                  idx > 0 && { borderTopWidth: 1, borderTopColor: theme.divider },
                ]}
              >
                <View style={[styles.rowGap12, styles.flex1]}>
                  <View style={[styles.appAbbrBox, { backgroundColor: app.color }]}>
                    <Text style={styles.appAbbrText}>{app.abbr}</Text>
                  </View>
                  <View style={styles.flex1}>
                    <Text
                      style={[styles.tCardTitle, { color: theme.textPrimary }]}
                      numberOfLines={1}
                    >
                      {app.name}
                    </Text>
                    <Text style={[styles.tCaption, { color: theme.textMuted, marginTop: 2 }]}>
                      {app.category} • {app.blocked ? 'Blocked' : 'Allowed'}
                    </Text>
                  </View>
                </View>
                <AnimatedSwitch
                  theme={theme}
                  checked={app.blocked}
                  variant="danger"
                  accessibilityLabel={`Toggle block ${app.name}`}
                  onToggle={() => void toggleStudentAppBlock(stu.id, app.id)}
                />
              </View>
            ))}
          </View>
        )}
      </View>
    );
  };

  const renderScheduleTab = () => {
    if (!stu || !cfg) return null;
    return (
      <View style={styles.sectionGap}>
        <View>
          <View style={styles.sectionHead}>
            <Text style={[styles.tEyebrow, { color: theme.textMuted }]}>Enforcement</Text>
          </View>
          <View
            style={[
              styles.listGroup,
              cardShadow(theme),
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.listRow}>
              <View style={styles.flex1}>
                <Text style={[styles.tCardTitle, { color: theme.textPrimary }]}>
                  Focus Lock Activation
                </Text>
                <Text style={[styles.tCaption, { color: theme.textMuted, marginTop: 2 }]}>
                  {cfg.focusLockEnabled ? 'Enforced on student device' : 'Paused'}
                </Text>
              </View>
              <AnimatedSwitch
                theme={theme}
                checked={cfg.focusLockEnabled}
                variant="secondary"
                accessibilityLabel="Toggle Focus Lock activation"
                onToggle={() => void toggleManagedFocusLock(stu.id)}
              />
            </View>

            <View style={[styles.listRow, { borderTopWidth: 1, borderTopColor: theme.divider }]}>
              <View style={styles.flex1}>
                <Text style={[styles.tCardTitle, { color: theme.textPrimary }]}>
                  Daily Schedule
                </Text>
                <Text
                  style={[
                    styles.tCaption,
                    styles.tabular,
                    { color: theme.textMuted, marginTop: 2 },
                  ]}
                >
                  {formatTime12(cfg.startTime)} – {formatTime12(cfg.endTime)}
                </Text>
              </View>
              <AnimatedSwitch
                theme={theme}
                checked={cfg.scheduledProtection}
                variant="secondary"
                accessibilityLabel="Toggle daily schedule"
                onToggle={() => void toggleManagedSchedule(stu.id)}
              />
            </View>
          </View>
        </View>

        <View>
          <View style={styles.sectionHead}>
            <Text style={[styles.tEyebrow, { color: theme.textMuted }]}>
              Timing &amp; Repeat
            </Text>
          </View>
          <View
            style={[
              styles.card,
              cardShadow(theme),
              styles.cardBody,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                gap: 16,
              },
            ]}
          >
            <View>
              <Text style={[styles.tCardTitle, { color: theme.textPrimary, marginBottom: 8 }]}>
                Focus Duration
              </Text>
              <View style={styles.fourColRow}>
                {DURATION_OPTIONS.map((mins) => {
                  const active = cfg.durationMinutes === mins;
                  return (
                    <TouchableOpacity
                      key={mins}
                      activeOpacity={0.78}
                      onPress={() => void updateManagedDuration(stu.id, mins)}
                      style={[
                        styles.filterPill,
                        styles.flex1,
                        {
                          backgroundColor: active ? theme.secondary : theme.surface,
                          borderColor: active ? theme.secondary : theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterPillText,
                          styles.tabular,
                          { color: active ? '#FFFFFF' : theme.textSecondary },
                        ]}
                      >
                        {mins}m
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View
              style={[
                styles.twoColRow,
                {
                  paddingTop: 14,
                  borderTopWidth: 1,
                  borderTopColor: theme.divider,
                  gap: 12,
                },
              ]}
            >
              <TimeInputField
                theme={theme}
                label="Start Time"
                value={cfg.startTime}
                onCommit={(val) => void updateManagedTime(stu.id, 'startTime', val)}
                onInvalid={() => showToast('Use valid 24h time (HH:MM)', 'warning')}
              />
              <TimeInputField
                theme={theme}
                label="End Time"
                value={cfg.endTime}
                onCommit={(val) => void updateManagedTime(stu.id, 'endTime', val)}
                onInvalid={() => showToast('Use valid 24h time (HH:MM)', 'warning')}
              />
            </View>

            <View style={{ paddingTop: 14, borderTopWidth: 1, borderTopColor: theme.divider }}>
              <Text style={[styles.tCardTitle, { color: theme.textPrimary, marginBottom: 8 }]}>
                Repeat Days
              </Text>
              <View style={styles.sevenColRow}>
                {DAYS_LIST.map((day) => {
                  const active = cfg.repeatDays.includes(day);
                  return (
                    <TouchableOpacity
                      key={day}
                      activeOpacity={0.78}
                      onPress={() => void toggleManagedDay(stu.id, day)}
                      style={[
                        styles.dayBtn,
                        {
                          backgroundColor: active ? theme.secondary : theme.surface,
                          borderColor: active ? theme.secondary : theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayBtnText,
                          { color: active ? '#FFFFFF' : theme.textSecondary },
                        ]}
                      >
                        {day}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>
        </View>
      </View>
    );
  };

  const renderRulesTab = () => {
    if (!auth || !stu) return null;
    return (
      <View style={styles.sectionGap}>
        <View>
          <View style={styles.sectionHead}>
            <Text style={[styles.tEyebrow, { color: theme.textMuted }]}>
              Protection Policies
            </Text>
            <Badge theme={theme} tone="success" label="Enforced" small />
          </View>
          <View
            style={[
              styles.listGroup,
              cardShadow(theme),
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            {PROTECTION_POLICIES.map((policy, idx) => (
              <View
                key={policy}
                style={[
                  styles.listRow,
                  { paddingVertical: 12, paddingHorizontal: 14 },
                  idx > 0 && { borderTopWidth: 1, borderTopColor: theme.divider },
                ]}
              >
                <View style={[styles.rowGap10, styles.flex1]}>
                  <AppIcon name="checkCircle" size={16} color={theme.success} />
                  <Text style={[styles.tBody, styles.flex1, { color: theme.textPrimary }]}>
                    {policy}
                  </Text>
                </View>
                <Badge theme={theme} tone="success" label="Locked" small />
              </View>
            ))}
          </View>
        </View>

        <View>
          <View style={styles.sectionHead}>
            <Text style={[styles.tEyebrow, { color: theme.textMuted }]}>
              Controller Authority
            </Text>
          </View>
          <View
            style={[
              styles.card,
              cardShadow(theme),
              styles.cardBody,
              {
                backgroundColor: theme.surface,
                borderColor: theme.dangerBorderSoft,
                gap: 12,
              },
            ]}
          >
            <View>
              <Text style={[styles.tCardTitle, { color: theme.textPrimary }]}>
                Return Control to {stu.name}
              </Text>
              <Text
                style={[
                  styles.tCaption,
                  { color: theme.textMuted, marginTop: 4, lineHeight: 16 },
                ]}
              >
                Only you can revoke Trusted Control. Returning control restores full Focus Lock
                management to {stu.shortName}.
              </Text>
            </View>
            <ActionButton
              theme={theme}
              variant="dangerOutline"
              label="Revoke Trusted Control"
              fullWidth
              onPress={() => setShowRevokeDialog(true)}
            />
          </View>
        </View>
      </View>
    );
  };

  const renderUninstallTab = () => {
    if (!auth || !stu || !cfg) return null;
    const enabled = cfg.uninstallBlocked;
    return (
      <View style={styles.sectionGap}>
        <View>
          <View style={styles.sectionHead}>
            <Text style={[styles.tEyebrow, { color: theme.textMuted }]}>
              Device Protection
            </Text>
            <Badge
              theme={theme}
              tone={enabled ? 'success' : 'muted'}
              label={enabled ? 'Active' : 'Off'}
              small
            />
          </View>
          <View
            style={[
              styles.card,
              cardShadow(theme),
              styles.cardBody,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                gap: 14,
              },
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={[styles.rowGap12, styles.flex1]}>
                <IconBox theme={theme} tone="secondary" icon="shieldLock" />
                <View style={styles.flex1}>
                  <Text style={[styles.tCardTitle, { color: theme.textPrimary }]} numberOfLines={1}>
                    Block Study Sakha Uninstall
                  </Text>
                  <Text style={[styles.tCaption, { color: theme.textMuted, marginTop: 2 }]}>
                    Uninstall Protection
                  </Text>
                </View>
              </View>
              <AnimatedSwitch
                theme={theme}
                checked={enabled}
                variant="secondary"
                accessibilityLabel="Toggle Block Study Sakha Uninstall"
                onToggle={() => void toggleManagedUninstallBlock(stu.id)}
              />
            </View>

            <MetaStrip
              theme={theme}
              leftLabel="Protection Status"
              leftValue={enabled ? 'Enabled' : 'Disabled'}
              rightLabel="Last Sync"
              rightValue={formatDate(auth.last_synced_at)}
            />
          </View>
        </View>

        <Callout
          bg={theme.surfaceMuted}
          borderColor={theme.border}
          icon="shieldCheck"
          iconColor={theme.secondary}
        >
          <Text style={[styles.tCaption, { color: theme.textMuted, lineHeight: 16 }]}>
            When enabled, <Text style={styles.bold}>{stu.name}</Text> cannot turn off
            Uninstall Protection from their device while Trusted Control is active.
          </Text>
        </Callout>
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.safeRoot, { backgroundColor: theme.bg }]}>
      <View
        style={[
          styles.appHeader,
          { backgroundColor: theme.surface, borderBottomColor: theme.border },
        ]}
      >
        <View style={[styles.rowGap10, styles.flex1]}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={[styles.headerSquareBtn, { backgroundColor: theme.surfaceMuted }]}
            accessibilityLabel="Back"
          >
            <AppIcon name="arrowLeft" size={16} color={theme.textPrimary} />
          </TouchableOpacity>
          <View style={styles.flex1}>
            <Text style={[styles.tScreenTitle, { color: theme.textPrimary }]} numberOfLines={1}>
              {stu ? `Managing ${stu.shortName}'s Focus Lock` : 'Managing Focus Lock'}
            </Text>
            {!!stu?.username && (
              <Text
                style={[styles.tCaption, { color: theme.textMuted, marginTop: 2 }]}
                numberOfLines={1}
              >
                {stu.username}
              </Text>
            )}
          </View>
        </View>
      </View>

      {!auth || !stu ? (
        <View style={styles.screenStack}>
          <View
            style={[
              styles.card,
              cardShadow(theme),
              styles.cardBody,
              { backgroundColor: theme.surface, borderColor: theme.border, gap: 12 },
            ]}
          >
            <Text style={[styles.tCardTitle, { color: theme.textPrimary }]}>
              Authorization is no longer active
            </Text>
            <ActionButton
              theme={theme}
              variant="secondary"
              size="md"
              label="Back to People I Control"
              onPress={() => navigation.goBack()}
            />
          </View>
        </View>
      ) : (
        <KeyboardAvoidingView
          style={styles.flex1}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={[
              styles.hubTabsBar,
              {
                backgroundColor: theme.surface,
                borderBottomColor: theme.border,
                paddingHorizontal: 6,
              },
            ]}
          >
            {dashTabs.map((t) => {
              const active = tab === t.id;
              const fg = active ? theme.secondary : theme.textMuted;
              return (
                <TouchableOpacity
                  key={t.id}
                  onPress={() => setTab(t.id)}
                  style={[styles.hubTab, { paddingHorizontal: 4 }]}
                  activeOpacity={0.75}
                >
                  <View style={[styles.hubTabInner, { gap: 4 }]}>
                    <AppIcon name={t.icon} size={14} color={fg} />
                    <Text
                      style={[styles.hubTabLabel, { color: fg, fontSize: 12 }]}
                      numberOfLines={1}
                    >
                      {t.label}
                    </Text>
                  </View>
                  {active && (
                    <View
                      style={[
                        styles.hubTabIndicator,
                        {
                          left: 8,
                          right: 8,
                          backgroundColor: theme.secondary,
                        },
                      ]}
                    />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          <ScrollView
            style={styles.flex1}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {managedList.length > 1 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{
                  paddingHorizontal: 16,
                  paddingTop: 12,
                  gap: 6,
                }}
              >
                {managedList.map((m) => {
                  const s = getStudentProfile(m.student_user_id);
                  if (!s) return null;
                  const active = s.id === stu.id;
                  return (
                    <TouchableOpacity
                      key={s.id}
                      onPress={() => {
                        setSelectedStudentId(s.id);
                        setAppSearchQuery('');
                        setAppFilter('all');
                      }}
                      style={[
                        styles.filterPill,
                        {
                          backgroundColor: active ? theme.secondary : theme.surface,
                          borderColor: active ? theme.secondary : theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.filterPillText,
                          { color: active ? '#FFFFFF' : theme.textSecondary },
                        ]}
                      >
                        {s.shortName}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            <ScreenAnimatedView animKey={`dash_${stu.id}_${tab}`} style={styles.screenStack}>
              {tab === 'apps'
                ? renderAppsTab()
                : tab === 'schedule'
                  ? renderScheduleTab()
                  : tab === 'rules'
                    ? renderRulesTab()
                    : renderUninstallTab()}
            </ScreenAnimatedView>
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      <RevokeControlDialog
        visible={showRevokeDialog && !!auth}
        theme={theme}
        student={stu}
        authId={auth?.authorization_id || null}
        onClose={() => setShowRevokeDialog(false)}
        onConfirm={(id) => void handleConfirmRevoke(id)}
      />

      <ToastOverlay
        theme={theme}
        toast={toast}
        opacity={toastOpacity}
        translateY={toastTranslateY}
      />
    </SafeAreaView>
  );
};
