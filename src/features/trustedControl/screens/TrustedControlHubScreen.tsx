import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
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
import {
  AcceptControlDialog,
  ConfirmAuthSheetModal,
  DeclineRequestDialog,
  ReadOnlyDetailSheetModal,
} from '../components/Modals';
import {
  ActionButton,
  Avatar,
  Badge,
  Callout,
  IconBox,
  MetaStrip,
  PulseClockRing,
  ScreenAnimatedView,
  ToastOverlay,
} from '../components/Primitives';
import {
  AUTH_STATES,
  MAX_MANAGED_STUDENTS,
  STATE_META,
  formatDate,
  formatDateTime,
  formatTime12,
} from '../constants';
import { styles } from '../styles';
import { cardShadow, useTrustedControlTheme } from '../theme';
import { useTrustedControl } from '../TrustedControlContext';
import type {
  BadgeTone,
  HubTab,
  IconName,
  ReadOnlyDetailType,
  Student,
} from '../types';

export const TrustedControlHubScreen: React.FC = () => {
  const theme = useTrustedControlTheme();
  const navigation = useNavigation<AppNavigation>();
  const route = useRoute<AppRoute<'TrustedControlHub'>>();
  const scrollRef = useRef<ScrollView>(null);

  const {
    currentUser,
    incomingLockedAuth,
    incomingPendingAuth,
    latestIncomingAuth,
    managedList,
    incomingRequests,
    outgoingRequests,
    currentUserConfig,
    toast,
    toastOpacity,
    toastTranslateY,
    showToast,
    getStudentProfile,
    getStudentConfig,
    searchStudents,
    sendRequest,
    cancelRequest,
    acceptRequest,
    declineRequest,
  } = useTrustedControl();

  const [hubTab, setHubTab] = useState<HubTab>(route.params?.initialTab || 'my_controller');
  const [searchQuery, setSearchQuery] = useState('');
  const [candidates, setCandidates] = useState<Student[]>([]);
  const [searching, setSearching] = useState(false);

  const [confirmCandidate, setConfirmCandidate] = useState<Student | null>(null);
  const [readOnlyDetailType, setReadOnlyDetailType] = useState<ReadOnlyDetailType | null>(null);
  const [acceptAuthId, setAcceptAuthId] = useState<string | null>(null);
  const [declineAuthId, setDeclineAuthId] = useState<string | null>(null);

  useEffect(() => {
    if (route.params?.initialTab) {
      setHubTab(route.params.initialTab);
    }
  }, [route.params?.initialTab]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setSearching(true);
      void searchStudents(searchQuery)
        .then((res) => {
          if (active) setCandidates(res);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchQuery, searchStudents]);

  const handleTabChange = useCallback((tab: HubTab) => {
    setHubTab(tab);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, []);

  const openAcceptConfirmDialog = useCallback(
    (authId: string) => {
      if (managedList.length >= MAX_MANAGED_STUDENTS) {
        showToast(
          `Maximum limit of ${MAX_MANAGED_STUDENTS} managed students reached`,
          'warning'
        );
        return;
      }
      setAcceptAuthId(authId);
    },
    [managedList.length, showToast]
  );

  const handleConfirmAccept = useCallback(
    async (authId: string) => {
      setAcceptAuthId(null);
      const studentId = await acceptRequest(authId);
      if (studentId) {
        navigation.navigate('ManageStudentDashboard', { studentId });
      }
    },
    [acceptRequest, navigation]
  );

  const handleConfirmDecline = useCallback(
    async (authId: string) => {
      setDeclineAuthId(null);
      await declineRequest(authId);
      setHubTab('requests');
    },
    [declineRequest]
  );

  const handleSendRequest = useCallback(
    async (candidate: Student) => {
      setConfirmCandidate(null);
      const ok = await sendRequest(candidate);
      if (ok) {
        setSearchQuery('');
        setHubTab('my_controller');
      }
    },
    [sendRequest]
  );

  const renderMyControllerTab = () => {
    if (incomingLockedAuth) {
      const ctrl = getStudentProfile(incomingLockedAuth.controller_user_id);
      const blockedApps = currentUserConfig.apps.filter((a) => a.blocked);
      const meta = STATE_META[incomingLockedAuth.status] || STATE_META.ACTIVE;

      const managedRows: Array<{
        key: ReadOnlyDetailType;
        icon: IconName;
        tone: BadgeTone;
        title: string;
        subtitle: string;
      }> = [
        {
          key: 'blocked_apps',
          icon: 'smartphone',
          tone: 'danger',
          title: 'Blocked Applications',
          subtitle: `${blockedApps.length} blocked`,
        },
        {
          key: 'schedule',
          icon: 'calendar',
          tone: 'secondary',
          title: 'Focus Schedule',
          subtitle: `${formatTime12(currentUserConfig.startTime)} – ${formatTime12(
            currentUserConfig.endTime
          )}`,
        },
        {
          key: 'rules',
          icon: 'sliders',
          tone: 'warning',
          title: 'Blocking Rules',
          subtitle: `${currentUserConfig.blockingMode} • 4 policies`,
        },
        {
          key: 'status',
          icon: 'shieldCheck',
          tone: 'success',
          title: 'Focus Lock Status',
          subtitle: currentUserConfig.focusLockEnabled
            ? 'Active & Enforced'
            : 'Paused by Controller',
        },
      ];

      return (
        <View style={styles.sectionGap}>
          {incomingLockedAuth.status === AUTH_STATES.CONTROLLER_OFFLINE && (
            <Callout
              bg={theme.warningLight}
              borderColor={theme.warningBorderSoft}
              icon="wifiOff"
              iconColor={theme.warning}
            >
              <Text style={[styles.tCaption, { color: theme.warning, lineHeight: 16 }]}>
                <Text style={styles.bold}>Controller Temporarily Offline. </Text>
                Previously synchronized rules remain active. Control is never revoked
                automatically due to disconnection.
              </Text>
            </Callout>
          )}
          {incomingLockedAuth.status === AUTH_STATES.SYNC_PENDING && (
            <Callout
              bg={theme.primaryLight}
              borderColor={theme.primaryBorderSoft}
              icon="refresh"
              iconColor={theme.primaryInk}
            >
              <Text style={[styles.tCaption, { color: theme.primaryInk, lineHeight: 16 }]}>
                <Text style={styles.bold}>Synchronization Pending. </Text>
                Waiting to sync latest rules from {ctrl ? ctrl.name : 'your Controller'}.
                Existing restrictions stay active.
              </Text>
            </Callout>
          )}
          {incomingLockedAuth.status === AUTH_STATES.CONTROLLER_UNAVAILABLE && (
            <Callout
              bg={theme.dangerLight}
              borderColor={theme.dangerBorderSoft}
              icon="alert"
              iconColor={theme.danger}
            >
              <Text style={[styles.tCaption, { color: theme.danger, lineHeight: 16 }]}>
                <Text style={styles.bold}>Controller Account Unavailable. </Text>
                Focus Lock remains locked under verified policies until server-side
                resolution.
              </Text>
            </Callout>
          )}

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
              <Badge theme={theme} tone={meta.tone} label={meta.label} dot />
              <Badge theme={theme} tone="primary" label="Read-Only" icon="lock" />
            </View>

            <View style={styles.rowGap12}>
              <Avatar student={ctrl} size="lg" />
              <View style={styles.flex1}>
                <Text
                  style={[styles.tSection, { color: theme.textPrimary }]}
                  numberOfLines={1}
                >
                  {ctrl ? ctrl.name : 'Trusted Controller'}
                </Text>
                <Text
                  style={[
                    styles.tSecondary,
                    { color: theme.textSecondary, marginTop: 2 },
                  ]}
                  numberOfLines={1}
                >
                  {ctrl ? ctrl.username : ''}
                </Text>
              </View>
            </View>

            <MetaStrip
              theme={theme}
              leftLabel="Active Since"
              leftValue={formatDate(incomingLockedAuth.accepted_at)}
              rightLabel="Last Sync"
              rightValue={formatDateTime(incomingLockedAuth.last_synced_at)}
            />
          </View>

          <View>
            <View style={styles.sectionHead}>
              <Text style={[styles.tEyebrow, { color: theme.textMuted }]}>
                Your Focus Lock is Managed
              </Text>
              <View style={styles.rowGap4}>
                <AppIcon name="lock" size={12} color={theme.textMuted} />
                <Text style={[styles.tCaption, { color: theme.textMuted }]}>Locked</Text>
              </View>
            </View>

            <View
              style={[
                styles.listGroup,
                cardShadow(theme),
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              {managedRows.map((row, idx) => (
                <TouchableOpacity
                  key={row.key}
                  activeOpacity={0.78}
                  onPress={() => setReadOnlyDetailType(row.key)}
                  style={[
                    styles.listRow,
                    idx > 0 && { borderTopWidth: 1, borderTopColor: theme.divider },
                  ]}
                >
                  <View style={[styles.rowGap12, styles.flex1]}>
                    <IconBox
                      theme={theme}
                      tone={row.tone}
                      icon={row.icon}
                      variant="row"
                    />
                    <View style={styles.flex1}>
                      <Text
                        style={[styles.tCardTitle, { color: theme.textPrimary }]}
                        numberOfLines={1}
                      >
                        {row.title}
                      </Text>
                      <Text
                        style={[
                          styles.tCaption,
                          { color: theme.textMuted, marginTop: 2 },
                        ]}
                        numberOfLines={1}
                      >
                        {row.subtitle}
                      </Text>
                    </View>
                  </View>
                  <AppIcon name="chevronRight" size={16} color={theme.textMuted} />
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View>
            <View style={styles.sectionHead}>
              <Text style={[styles.tEyebrow, { color: theme.textMuted }]}>
                Controller Information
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
                  gap: 12,
                },
              ]}
            >
              <View style={styles.twoColRow}>
                <View style={styles.flex1}>
                  <Text style={[styles.tCaption, { color: theme.textMuted }]}>
                    Trusted Controller
                  </Text>
                  <Text
                    style={[
                      styles.tSecondaryBold,
                      { color: theme.textPrimary, marginTop: 2 },
                    ]}
                    numberOfLines={1}
                  >
                    {ctrl ? ctrl.name : '—'}
                  </Text>
                </View>
                <View style={styles.flex1}>
                  <Text style={[styles.tCaption, { color: theme.textMuted }]}>
                    Active Since
                  </Text>
                  <Text
                    style={[
                      styles.tSecondaryBold,
                      styles.tabular,
                      { color: theme.textPrimary, marginTop: 2 },
                    ]}
                    numberOfLines={1}
                  >
                    {formatDate(incomingLockedAuth.accepted_at)}
                  </Text>
                </View>
              </View>

              <View style={styles.twoColRow}>
                <View style={styles.flex1}>
                  <Text style={[styles.tCaption, { color: theme.textMuted }]}>Status</Text>
                  <Text
                    style={[
                      styles.tSecondaryBold,
                      { color: theme.textPrimary, marginTop: 2 },
                    ]}
                    numberOfLines={1}
                  >
                    {meta.label}
                  </Text>
                </View>
                <View style={styles.flex1}>
                  <Text style={[styles.tCaption, { color: theme.textMuted }]}>
                    Authorization ID
                  </Text>
                  <Text
                    style={[
                      styles.tCaption,
                      {
                        color: theme.textPrimary,
                        marginTop: 2,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {incomingLockedAuth.authorization_id}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          <Callout
            bg={theme.surfaceMuted}
            borderColor={theme.border}
            icon="shieldLock"
            iconColor={theme.primaryInk}
          >
            <Text style={[styles.tCaption, { color: theme.textMuted, lineHeight: 16 }]}>
              Only <Text style={styles.bold}>{ctrl ? ctrl.name : 'your Controller'}</Text> can
              modify protected settings or revoke Trusted Control from their own device.
            </Text>
          </Callout>
        </View>
      );
    }

    if (incomingPendingAuth) {
      const ctrl = getStudentProfile(incomingPendingAuth.controller_user_id);
      const meta = STATE_META[incomingPendingAuth.status] || STATE_META.REQUEST_PENDING;

      return (
        <View
          style={[
            styles.card,
            cardShadow(theme),
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              padding: 16,
              gap: 16,
            },
          ]}
        >
          <View style={styles.rowBetween}>
            <Badge theme={theme} tone="warning" label={meta.label} icon="clock" />
            <Text style={[styles.tCaption, styles.tabular, { color: theme.textMuted }]}>
              {formatDateTime(incomingPendingAuth.requested_at)}
            </Text>
          </View>

          <View style={styles.pendingCenter}>
            <PulseClockRing theme={theme} />
            <Text
              style={[
                styles.tSection,
                { color: theme.textPrimary, textAlign: 'center' },
              ]}
            >
              Waiting for {ctrl ? ctrl.name : 'Controller'}
            </Text>
            <Text
              style={[
                styles.tSecondary,
                {
                  color: theme.textSecondary,
                  textAlign: 'center',
                  maxWidth: 270,
                  marginTop: 4,
                },
              ]}
            >
              Management authority transfers only after {ctrl ? ctrl.shortName : 'they'} accept
              your request.
            </Text>
          </View>

          {ctrl && (
            <View
              style={[
                styles.miniStudentBox,
                {
                  backgroundColor: theme.surfaceSubtle,
                  borderColor: theme.divider,
                },
              ]}
            >
              <Avatar student={ctrl} size="sm" />
              <View style={styles.flex1}>
                <Text
                  style={[styles.tCardTitle, { color: theme.textPrimary }]}
                  numberOfLines={1}
                >
                  {ctrl.name}
                </Text>
                <Text
                  style={[styles.tCaption, { color: theme.textMuted }]}
                  numberOfLines={1}
                >
                  {ctrl.username}
                </Text>
              </View>
            </View>
          )}

          <ActionButton
            theme={theme}
            variant="dangerOutline"
            label="Cancel Request"
            fullWidth
            onPress={() => void cancelRequest(incomingPendingAuth.authorization_id)}
          />
        </View>
      );
    }

    const managedIds = managedList.map((a) => a.student_user_id);

    return (
      <View style={styles.sectionGap}>
        {latestIncomingAuth?.status === AUTH_STATES.REQUEST_DECLINED && (
          <Callout
            bg={theme.dangerLight}
            borderColor={theme.dangerBorderSoft}
            icon="xCircle"
            iconColor={theme.danger}
          >
            <Text style={[styles.tCaption, { color: theme.danger, lineHeight: 16 }]}>
              <Text style={styles.bold}>Request Declined </Text>
              by{' '}
              {getStudentProfile(latestIncomingAuth.controller_user_id)?.name ||
                'selected student'}
              . Choose another student below.
            </Text>
          </Callout>
        )}

        {latestIncomingAuth?.status === AUTH_STATES.REVOKED && (
          <Callout
            bg={theme.successLight}
            borderColor={theme.success}
            icon="checkCircle"
            iconColor={theme.success}
          >
            <Text style={[styles.tCaption, { color: theme.success, lineHeight: 16 }]}>
              Control returned by{' '}
              {getStudentProfile(latestIncomingAuth.controller_user_id)?.name ||
                'your previous Controller'}
              . Your Focus Lock settings are unlocked.
            </Text>
          </Callout>
        )}

        <View style={styles.searchWrap}>
          <View style={styles.searchIconPos}>
            <AppIcon name="search" size={16} color={theme.textMuted} />
          </View>
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search name or @username"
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

        <View>
          <View style={styles.sectionHead}>
            <Text style={[styles.tEyebrow, { color: theme.textMuted }]}>
              Study Sakha Students
            </Text>
            <Badge theme={theme} tone="muted" label={String(candidates.length)} small />
          </View>

          {candidates.length === 0 ? (
            <View
              style={[
                styles.card,
                cardShadow(theme),
                styles.cardBody,
                styles.rowGap12,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <IconBox theme={theme} tone="muted" icon="search" variant="sm" />
              <Text style={[styles.tSecondary, { color: theme.textSecondary }]}>
                {searching ? 'Searching students...' : 'No matching students found'}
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
              {candidates.map((s, idx) => {
                const isManagedByMe = managedIds.includes(s.id);
                return (
                  <TouchableOpacity
                    key={s.id}
                    activeOpacity={0.78}
                    onPress={() => setConfirmCandidate(s)}
                    style={[
                      styles.listRow,
                      idx > 0 && { borderTopWidth: 1, borderTopColor: theme.divider },
                    ]}
                  >
                    <View style={[styles.rowGap12, styles.flex1]}>
                      <Avatar student={s} size="md" />
                      <View style={styles.flex1}>
                        <View style={styles.wrapRow}>
                          <Text
                            style={[styles.tCardTitle, { color: theme.textPrimary }]}
                            numberOfLines={1}
                          >
                            {s.name}
                          </Text>
                          {isManagedByMe && (
                            <Badge theme={theme} tone="secondary" label="You manage" small />
                          )}
                        </View>
                        <Text
                          style={[
                            styles.tCaption,
                            { color: theme.textMuted, marginTop: 2 },
                          ]}
                          numberOfLines={1}
                        >
                          {s.username}
                        </Text>
                      </View>
                    </View>
                    <AppIcon name="chevronRight" size={16} color={theme.textMuted} />
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      </View>
    );
  };

  const renderPeopleIControlTab = () => {
    if (managedList.length === 0) {
      return (
        <View
          style={[
            styles.card,
            cardShadow(theme),
            styles.cardBody,
            styles.rowGap12,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <IconBox theme={theme} tone="secondary" icon="users" variant="sm" />
          <Text style={[styles.tCardTitle, { color: theme.textPrimary }]}>
            Not managing anyone yet
          </Text>
        </View>
      );
    }

    return (
      <View>
        <View style={styles.sectionHead}>
          <Text style={[styles.tEyebrow, { color: theme.textMuted }]}>
            Managed Students
          </Text>
          <Badge
            theme={theme}
            tone="secondary"
            label={`${managedList.length} / ${MAX_MANAGED_STUDENTS}`}
            small
          />
        </View>

        <View style={{ gap: 10 }}>
          {managedList.map((auth) => {
            const stu = getStudentProfile(auth.student_user_id);
            if (!stu) return null;
            const cfg = getStudentConfig(stu.id);
            const blockedCount = cfg.apps.filter((a) => a.blocked).length;
            const allowedCount = cfg.apps.length - blockedCount;
            const meta = STATE_META[auth.status] || STATE_META.ACTIVE;

            return (
              <View
                key={auth.authorization_id}
                style={[
                  styles.card,
                  cardShadow(theme),
                  styles.cardBody,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    gap: 12,
                  },
                ]}
              >
                <View style={styles.rowBetween}>
                  <View style={[styles.rowGap12, styles.flex1]}>
                    <Avatar student={stu} size="md" />
                    <View style={styles.flex1}>
                      <Text
                        style={[styles.tCardTitle, { color: theme.textPrimary }]}
                        numberOfLines={1}
                      >
                        {stu.name}
                      </Text>
                      <Text
                        style={[
                          styles.tCaption,
                          { color: theme.textMuted, marginTop: 2 },
                        ]}
                        numberOfLines={1}
                      >
                        {stu.username}
                      </Text>
                    </View>
                  </View>
                  <Badge theme={theme} tone={meta.tone} label={meta.label} />
                </View>

                <MetaStrip
                  theme={theme}
                  leftLabel="Applications"
                  leftValue={`${blockedCount} blocked • ${allowedCount} allowed`}
                  rightLabel="Last Sync"
                  rightValue={formatDate(auth.last_synced_at)}
                />

                <ActionButton
                  theme={theme}
                  variant="teal"
                  size="md"
                  icon="sliders"
                  label="Manage Focus Lock"
                  fullWidth
                  onPress={() =>
                    navigation.navigate('ManageStudentDashboard', { studentId: stu.id })
                  }
                />
              </View>
            );
          })}
        </View>
      </View>
    );
  };

  const renderRequestsTab = () => {
    if (incomingRequests.length === 0 && outgoingRequests.length === 0) {
      return (
        <View
          style={[
            styles.card,
            cardShadow(theme),
            styles.cardBody,
            styles.rowGap12,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <IconBox theme={theme} tone="muted" icon="clock" variant="sm" />
          <Text style={[styles.tCardTitle, { color: theme.textPrimary }]}>
            No pending requests
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.sectionGap}>
        {incomingRequests.length > 0 && (
          <View>
            <View style={styles.sectionHead}>
              <Text style={[styles.tEyebrow, { color: theme.textMuted }]}>
                Incoming Requests
              </Text>
              <Badge
                theme={theme}
                tone="warning"
                label={String(incomingRequests.length)}
                small
              />
            </View>
            <View style={{ gap: 10 }}>
              {incomingRequests.map((req) => {
                const stu = getStudentProfile(req.student_user_id);
                if (!stu) return null;
                return (
                  <View
                    key={req.authorization_id}
                    style={[
                      styles.card,
                      cardShadow(theme),
                      styles.cardBody,
                      {
                        backgroundColor: theme.surface,
                        borderColor: theme.border,
                        gap: 12,
                      },
                    ]}
                  >
                    <TouchableOpacity
                      activeOpacity={0.78}
                      onPress={() =>
                        navigation.navigate('IncomingRequestDetail', {
                          authId: req.authorization_id,
                        })
                      }
                      style={styles.rowBetween}
                    >
                      <View style={[styles.rowGap12, styles.flex1]}>
                        <Avatar student={stu} size="md" />
                        <View style={styles.flex1}>
                          <Text
                            style={[styles.tCardTitle, { color: theme.textPrimary }]}
                            numberOfLines={1}
                          >
                            {stu.name}
                          </Text>
                          <Text
                            style={[
                              styles.tCaption,
                              styles.tabular,
                              { color: theme.textMuted, marginTop: 2 },
                            ]}
                            numberOfLines={1}
                          >
                            {stu.username} • {formatDate(req.requested_at)}
                          </Text>
                        </View>
                      </View>
                      <AppIcon name="chevronRight" size={16} color={theme.textMuted} />
                    </TouchableOpacity>

                    <View
                      style={[
                        styles.twoColRow,
                        {
                          paddingTop: 10,
                          borderTopWidth: 1,
                          borderTopColor: theme.divider,
                        },
                      ]}
                    >
                      <View style={styles.flex1}>
                        <ActionButton
                          theme={theme}
                          variant="secondary"
                          size="compact"
                          label="Decline"
                          fullWidth
                          onPress={() => setDeclineAuthId(req.authorization_id)}
                        />
                      </View>
                      <View style={styles.flex1}>
                        <ActionButton
                          theme={theme}
                          variant="teal"
                          size="compact"
                          label="Accept Control"
                          fullWidth
                          onPress={() => openAcceptConfirmDialog(req.authorization_id)}
                        />
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {outgoingRequests.length > 0 && (
          <View>
            <View style={styles.sectionHead}>
              <Text style={[styles.tEyebrow, { color: theme.textMuted }]}>
                Outgoing Request
              </Text>
              <Badge
                theme={theme}
                tone="muted"
                label={String(outgoingRequests.length)}
                small
              />
            </View>
            <View style={{ gap: 10 }}>
              {outgoingRequests.map((req) => {
                const ctrl = getStudentProfile(req.controller_user_id);
                if (!ctrl) return null;
                return (
                  <View
                    key={req.authorization_id}
                    style={[
                      styles.card,
                      cardShadow(theme),
                      styles.cardBody,
                      {
                        backgroundColor: theme.surface,
                        borderColor: theme.border,
                        gap: 12,
                      },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <View style={[styles.rowGap12, styles.flex1]}>
                        <Avatar student={ctrl} size="sm" />
                        <View style={styles.flex1}>
                          <Text
                            style={[styles.tCardTitle, { color: theme.textPrimary }]}
                            numberOfLines={1}
                          >
                            {ctrl.name}
                          </Text>
                          <Text
                            style={[styles.tCaption, styles.tabular, { color: theme.textMuted }]}
                            numberOfLines={1}
                          >
                            {ctrl.username} • Sent {formatDate(req.requested_at)}
                          </Text>
                        </View>
                      </View>
                      <Badge theme={theme} tone="warning" label="Pending" small />
                    </View>
                    <ActionButton
                      theme={theme}
                      variant="dangerOutline"
                      size="compact"
                      label="Cancel Request"
                      fullWidth
                      onPress={() => void cancelRequest(req.authorization_id)}
                    />
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </View>
    );
  };

  const totalReqs = incomingRequests.length + outgoingRequests.length;
  const acceptReq = acceptAuthId
    ? incomingRequests.find((a) => a.authorization_id === acceptAuthId)
    : null;
  const declineReq = declineAuthId
    ? incomingRequests.find((a) => a.authorization_id === declineAuthId)
    : null;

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
              Trusted Control
            </Text>
          </View>
        </View>
      </View>

      <View
        style={[
          styles.hubTabsBar,
          { backgroundColor: theme.surface, borderBottomColor: theme.border },
        ]}
      >
        <TouchableOpacity
          onPress={() => handleTabChange('my_controller')}
          style={styles.hubTab}
          activeOpacity={0.75}
        >
          <View style={styles.hubTabInner}>
            <Text
              style={[
                styles.hubTabLabel,
                {
                  color:
                    hubTab === 'my_controller' ? theme.primaryInk : theme.textMuted,
                },
              ]}
              numberOfLines={1}
            >
              My Controller
            </Text>
            {incomingLockedAuth ? (
              <View style={[styles.tabStatusDot, { backgroundColor: theme.success }]} />
            ) : incomingPendingAuth ? (
              <View style={[styles.tabStatusDot, { backgroundColor: theme.warning }]} />
            ) : null}
          </View>
          {hubTab === 'my_controller' && (
            <View style={[styles.hubTabIndicator, { backgroundColor: theme.primary }]} />
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => handleTabChange('people_i_control')}
          style={styles.hubTab}
          activeOpacity={0.75}
        >
          <View style={styles.hubTabInner}>
            <Text
              style={[
                styles.hubTabLabel,
                {
                  color:
                    hubTab === 'people_i_control' ? theme.secondary : theme.textMuted,
                },
              ]}
              numberOfLines={1}
            >
              People I Control
            </Text>
            {managedList.length > 0 && (
              <Badge
                theme={theme}
                tone="secondary"
                label={String(managedList.length)}
                small
              />
            )}
          </View>
          {hubTab === 'people_i_control' && (
            <View style={[styles.hubTabIndicator, { backgroundColor: theme.secondary }]} />
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => handleTabChange('requests')}
          style={styles.hubTab}
          activeOpacity={0.75}
        >
          <View style={styles.hubTabInner}>
            <Text
              style={[
                styles.hubTabLabel,
                { color: hubTab === 'requests' ? theme.primaryInk : theme.textMuted },
              ]}
              numberOfLines={1}
            >
              Requests
            </Text>
            {totalReqs > 0 && (
              <Badge theme={theme} tone="warning" label={String(totalReqs)} small />
            )}
          </View>
          {hubTab === 'requests' && (
            <View style={[styles.hubTabIndicator, { backgroundColor: theme.primary }]} />
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.flex1}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <ScreenAnimatedView
          animKey={`hub_${hubTab}_${currentUser.id}`}
          style={styles.screenStack}
        >
          {hubTab === 'my_controller'
            ? renderMyControllerTab()
            : hubTab === 'people_i_control'
              ? renderPeopleIControlTab()
              : renderRequestsTab()}
        </ScreenAnimatedView>
      </ScrollView>

      <ConfirmAuthSheetModal
        visible={!!confirmCandidate}
        theme={theme}
        user={currentUser}
        candidate={confirmCandidate}
        onClose={() => setConfirmCandidate(null)}
        onSubmit={(c) => void handleSendRequest(c)}
      />

      <ReadOnlyDetailSheetModal
        visible={!!readOnlyDetailType}
        theme={theme}
        detailType={readOnlyDetailType}
        auth={incomingLockedAuth}
        controller={
          incomingLockedAuth ? getStudentProfile(incomingLockedAuth.controller_user_id) : null
        }
        config={currentUserConfig}
        onClose={() => setReadOnlyDetailType(null)}
      />

      <AcceptControlDialog
        visible={!!acceptAuthId && !!acceptReq}
        theme={theme}
        student={acceptReq ? getStudentProfile(acceptReq.student_user_id) : null}
        authId={acceptAuthId}
        onClose={() => setAcceptAuthId(null)}
        onConfirm={(id) => void handleConfirmAccept(id)}
      />

      <DeclineRequestDialog
        visible={!!declineAuthId && !!declineReq}
        theme={theme}
        student={declineReq ? getStudentProfile(declineReq.student_user_id) : null}
        authId={declineAuthId}
        onClose={() => setDeclineAuthId(null)}
        onConfirm={(id) => void handleConfirmDecline(id)}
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
