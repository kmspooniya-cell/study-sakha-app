import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSmartAndroidBack } from '../../../../components/Shell';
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
  TrustedControlHeader,
  TrustedControlScreenRoot,
} from '../components/Primitives';
import {
  AUTH_STATES,
  DAYS_LIST,
  DURATION_OPTIONS,
  PROTECTION_POLICIES,
  formatDate,
  formatDateTime,
  formatTime12,
} from '../constants';
import { styles } from '../styles';
import { cardShadow, useTrustedControlTheme } from '../theme';
import { useTrustedControl } from '../TrustedControlContext';
import type { AppCatalogItem, AppFilter, DashboardTab, IconName } from '../types';

export const ManageStudentDashboardScreen: React.FC = () => {
  const theme = useTrustedControlTheme();
  const navigation = useNavigation<AppNavigation>();
  const route = useRoute<AppRoute<'ManageStudentDashboard'>>();
  useSmartAndroidBack();

  const [selectedStudentId, setSelectedStudentId] = useState(route.params.studentId);
  const [tab, setTab] = useState<DashboardTab>('apps');
  const [appSearchQuery, setAppSearchQuery] = useState('');
  const [appFilter, setAppFilter] = useState<AppFilter>('all');
  const [showRevokeDialog, setShowRevokeDialog] = useState(false);

  const {
    managedList,
    loading,
    toast,
    toastOpacity,
    toastTranslateY,
    showToast,
    refresh,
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

  const appCatalogStats = useMemo(() => {
    const apps = cfg?.apps ?? [];
    const allCount = apps.length;
    const blockedCount = apps.filter((a) => a.blocked).length;
    const allowedCount = allCount - blockedCount;
    const q = appSearchQuery.trim().toLowerCase();

    const filteredApps = apps.filter((a) => {
      if (appFilter === 'blocked' && !a.blocked) return false;
      if (appFilter === 'allowed' && a.blocked) return false;
      if (q) {
        const pkg = (a.packageId || a.id).toLowerCase();
        if (
          !a.name.toLowerCase().includes(q) &&
          !a.category.toLowerCase().includes(q) &&
          !pkg.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });

    return { allCount, blockedCount, allowedCount, filteredApps };
  }, [appFilter, appSearchQuery, cfg?.apps]);

  const renderStudentSwitcher = () => {
    if (!stu || managedList.length <= 1) return null;
    return (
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
    );
  };

  const renderCatalogStatusBanner = () => {
    if (!auth || !cfg) return null;
    const status = cfg.catalogStatus || (cfg.apps.length > 0 ? 'synchronized' : 'not_synced');

    if (auth.status === AUTH_STATES.CONTROLLER_OFFLINE) {
      return (
        <Callout
          bg={theme.warningLight}
          borderColor={theme.warningBorderSoft}
          icon="wifiOff"
          iconColor={theme.warning}
        >
          <Text style={[styles.tCaption, { color: theme.warning, lineHeight: 16 }]}>
            <Text style={styles.bold}>Student Device Offline. </Text>
            {cfg.apps.length > 0
              ? 'Showing last synchronized applications.'
              : 'Waiting for student device to come online and sync.'}
          </Text>
        </Callout>
      );
    }

    if (status === 'discovering') {
      return (
        <Callout
          bg={theme.primaryLight}
          borderColor={theme.primaryBorderSoft}
          icon="refresh"
          iconColor={theme.primaryInk}
        >
          <Text style={[styles.tCaption, { color: theme.primaryInk, lineHeight: 16 }]}>
            <Text style={styles.bold}>Application Discovery in Progress. </Text>
            Retrieving installed applications from {stu?.shortName ?? 'the student'}&apos;s device.
          </Text>
        </Callout>
      );
    }

    if (status === 'permission_unavailable') {
      return (
        <Callout
          bg={theme.warningLight}
          borderColor={theme.warningBorderSoft}
          icon="alert"
          iconColor={theme.warning}
        >
          <Text style={[styles.tCaption, { color: theme.warning, lineHeight: 16 }]}>
            <Text style={styles.bold}>Permission Unavailable. </Text>
            {cfg.catalogError ||
              "Installed application discovery is unavailable on the student's device."}
          </Text>
        </Callout>
      );
    }

    if (status === 'discovery_failed') {
      return (
        <Callout
          bg={theme.dangerLight}
          borderColor={theme.dangerBorderSoft}
          icon="alert"
          iconColor={theme.danger}
        >
          <Text style={[styles.tCaption, { color: theme.danger, lineHeight: 16 }]}>
            <Text style={styles.bold}>Discovery Failed. </Text>
            {cfg.catalogError ||
              "Could not retrieve installed applications from the student's device."}
          </Text>
        </Callout>
      );
    }

    if (status === 'sync_pending' || status === 'not_synced') {
      return (
        <Callout
          bg={theme.primaryLight}
          borderColor={theme.primaryBorderSoft}
          icon="refresh"
          iconColor={theme.primaryInk}
        >
          <Text style={[styles.tCaption, { color: theme.primaryInk, lineHeight: 16 }]}>
            <Text style={styles.bold}>Synchronization Pending. </Text>
            Waiting for {stu?.shortName ?? 'the student'}&apos;s device to open Study Sakha and
            synchronize its installed application catalog.
          </Text>
        </Callout>
      );
    }

    if (status === 'no_apps') {
      return (
        <Callout
          bg={theme.surfaceMuted}
          borderColor={theme.border}
          icon="smartphone"
          iconColor={theme.textMuted}
        >
          <Text style={[styles.tCaption, { color: theme.textSecondary, lineHeight: 16 }]}>
            No eligible applications found on {stu?.shortName ?? 'the student'}&apos;s device.
          </Text>
        </Callout>
      );
    }

    return (
      <View
        style={[
          styles.rowBetween,
          {
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderRadius: 12,
            backgroundColor: theme.surfaceSubtle,
            borderWidth: 1,
            borderColor: theme.border,
          },
        ]}
      >
        <View style={[styles.rowGap6, styles.flex1]}>
          <AppIcon name="checkCircle" size={14} color={theme.success} />
          <Text style={[styles.tCaption, { color: theme.textSecondary, flex: 1 }]} numberOfLines={1}>
            Synced from student device • {cfg.apps.length} apps
            {cfg.catalogSyncedAt ? ` • ${formatDateTime(cfg.catalogSyncedAt)}` : ''}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => void refresh()}
          accessibilityRole="button"
          accessibilityLabel="Refresh student app catalog"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <AppIcon
            name="refresh"
            size={14}
            color={loading ? theme.textMuted : theme.primaryInk}
          />
        </TouchableOpacity>
      </View>
    );
  };

  const renderAppsListHeader = () => {
    if (!stu || !cfg) return null;
    const { allCount, blockedCount, allowedCount } = appCatalogStats;
    const filters: Array<{ id: AppFilter; label: string }> = [
      { id: 'all', label: `All (${allCount})` },
      { id: 'blocked', label: `Blocked (${blockedCount})` },
      { id: 'allowed', label: `Allowed (${allowedCount})` },
    ];

    return (
      <View>
        {renderStudentSwitcher()}
        <View style={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12, gap: 12 }}>
          {renderCatalogStatusBanner()}

          <View style={styles.searchWrap}>
            <View style={styles.searchIconPos}>
              <AppIcon name="search" size={16} color={theme.textMuted} />
            </View>
            <TextInput
              value={appSearchQuery}
              onChangeText={setAppSearchQuery}
              placeholder="Search applications or packages"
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
        </View>
      </View>
    );
  };

  const renderAppItem = useCallback(
    ({ item: app, index }: { item: AppCatalogItem; index: number }) => {
      if (!stu) return null;
      const isFirst = index === 0;
      const isLast = index === appCatalogStats.filteredApps.length - 1;
      const pkgId = app.packageId || app.id;
      const statusLabel = app.blocked ? 'Blocked' : 'Allowed';
      const systemLabel = app.isSystemApp ? ' • System' : '';

      return (
        <View
          style={[
            styles.appListRow,
            {
              marginHorizontal: 16,
              backgroundColor: theme.surface,
              borderLeftWidth: 1,
              borderRightWidth: 1,
              borderColor: theme.border,
              borderTopWidth: isFirst ? 1 : 1,
              borderTopColor: isFirst ? theme.border : theme.divider,
              borderTopLeftRadius: isFirst ? 18 : 0,
              borderTopRightRadius: isFirst ? 18 : 0,
              borderBottomWidth: isLast ? 1 : 0,
              borderBottomLeftRadius: isLast ? 18 : 0,
              borderBottomRightRadius: isLast ? 18 : 0,
            },
          ]}
        >
          <View style={[styles.rowGap12, styles.flex1]}>
            {app.iconBase64 ? (
              <Image
                source={{ uri: `data:image/png;base64,${app.iconBase64}` }}
                style={{ width: 38, height: 38, borderRadius: 10, backgroundColor: theme.surfaceMuted }}
                accessibilityLabel={`${app.name} icon`}
              />
            ) : (
              <View style={[styles.appAbbrBox, { backgroundColor: app.color }]}>
                <Text style={styles.appAbbrText}>{app.abbr}</Text>
              </View>
            )}
            <View style={styles.flex1}>
              <View style={styles.rowGap6}>
                <Text
                  style={[styles.tCardTitle, { color: theme.textPrimary, flexShrink: 1 }]}
                  numberOfLines={1}
                >
                  {app.name}
                </Text>
                {app.permanentlyProtected && (
                  <Badge theme={theme} tone="secondary" label="Protected" small icon="lock" />
                )}
              </View>
              <Text
                style={[styles.tCaption, { color: theme.textMuted, marginTop: 2 }]}
                numberOfLines={1}
              >
                {app.category} • {statusLabel}
                {systemLabel}
              </Text>
              <Text
                style={[styles.tCaption, { color: theme.textMuted, fontSize: 10.5, marginTop: 1 }]}
                numberOfLines={1}
              >
                {pkgId}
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
      );
    },
    [appCatalogStats.filteredApps.length, stu, theme, toggleStudentAppBlock]
  );

  const renderAppsEmpty = () => {
    if (!cfg) return null;
    const status = cfg.catalogStatus || 'not_synced';
    let emptyText = 'No matching applications';
    if (cfg.apps.length === 0) {
      if (status === 'discovering') {
        emptyText = 'Discovering installed applications on the student device...';
      } else if (status === 'permission_unavailable') {
        emptyText = 'Application discovery permission is unavailable on the student device.';
      } else if (status === 'discovery_failed') {
        emptyText = 'Application discovery failed on the student device.';
      } else if (status === 'no_apps') {
        emptyText = 'No eligible applications were found on the student device.';
      } else {
        emptyText = 'Waiting for the student device to synchronize its installed application list.';
      }
    }

    return (
      <View style={{ paddingHorizontal: 16 }}>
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
            {emptyText}
          </Text>
        </View>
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
    <TrustedControlScreenRoot backgroundColor={theme.bg}>
      <TrustedControlHeader
        theme={theme}
        title={stu ? `Managing ${stu.shortName}'s Focus Lock` : 'Managing Focus Lock'}
        subtitle={stu?.username}
        onBack={() => navigation.goBack()}
      />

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

          {tab === 'apps' ? (
            <FlatList
              style={styles.flex1}
              data={appCatalogStats.filteredApps}
              keyExtractor={(item) => item.id}
              renderItem={renderAppItem}
              ListHeaderComponent={renderAppsListHeader()}
              ListEmptyComponent={renderAppsEmpty()}
              contentContainerStyle={{ paddingBottom: 28 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              initialNumToRender={20}
              maxToRenderPerBatch={20}
              windowSize={7}
              removeClippedSubviews={Platform.OS === 'android'}
            />
          ) : (
            <ScrollView
              style={styles.flex1}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {renderStudentSwitcher()}

              <ScreenAnimatedView animKey={`dash_${stu.id}_${tab}`} style={styles.screenStack}>
                {tab === 'schedule'
                  ? renderScheduleTab()
                  : tab === 'rules'
                    ? renderRulesTab()
                    : renderUninstallTab()}
              </ScreenAnimatedView>
            </ScrollView>
          )}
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
    </TrustedControlScreenRoot>
  );
};
