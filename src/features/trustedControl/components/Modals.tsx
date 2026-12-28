import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import {
  DAYS_LIST,
  PERMISSIONS_TRANSFERRED,
  PROTECTION_POLICIES,
  REVOKE_CONSEQUENCES,
  formatDateTime,
  formatTime12,
} from '../constants';
import { styles } from '../styles';
import { cardShadow, elevatedShadow } from '../theme';
import type {
  AuthorizationRecord,
  ReadOnlyDetailType,
  Student,
  StudentConfig,
  ThemeTokens,
} from '../types';
import { AppIcon } from './AppIcon';
import { ActionButton, Avatar, Badge, Callout, IconBox } from './Primitives';

export const ConfirmAuthSheetModal: React.FC<{
  visible: boolean;
  theme: ThemeTokens;
  user: Student;
  candidate: Student | null;
  onClose: () => void;
  onSubmit: (candidate: Student) => void;
}> = ({ visible, theme, user, candidate, onClose, onSubmit }) => {
  const [acknowledged, setAcknowledged] = useState(false);
  const translateY = useRef(new Animated.Value(0)).current;
  const scrollOffsetRef = useRef(0);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (visible) {
      setAcknowledged(false);
      scrollOffsetRef.current = 0;
      translateY.setValue(0);
    }
  }, [visible, candidate?.id, translateY]);

  const finishSwipe = useCallback(
    (dy: number) => {
      if (dy > 96) {
        Animated.timing(translateY, {
          toValue: 700,
          duration: 180,
          useNativeDriver: true,
        }).start(() => onCloseRef.current());
      } else {
        Animated.spring(translateY, {
          toValue: 0,
          bounciness: 4,
          useNativeDriver: true,
        }).start();
      }
    },
    [translateY]
  );

  const handlePanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 4,
        onPanResponderMove: (_, g) => {
          if (g.dy > 0) translateY.setValue(g.dy);
        },
        onPanResponderRelease: (_, g) => finishSwipe(g.dy),
        onPanResponderTerminate: (_, g) => finishSwipe(g.dy),
      }),
    [translateY, finishSwipe]
  );

  const contentPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          scrollOffsetRef.current <= 4 &&
          g.dy > 10 &&
          Math.abs(g.dy) > Math.abs(g.dx) * 1.2,
        onPanResponderMove: (_, g) => {
          if (g.dy > 0) translateY.setValue(g.dy);
        },
        onPanResponderRelease: (_, g) => finishSwipe(g.dy),
        onPanResponderTerminate: (_, g) => finishSwipe(g.dy),
      }),
    [translateY, finishSwipe]
  );

  if (!visible || !candidate) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={[styles.sheetBackdrop, { backgroundColor: theme.backdrop }]}>
        <Pressable style={styles.sheetTopDismissArea} onPress={onClose} />

        <Animated.View
          style={[
            styles.confirmSheetContainer,
            elevatedShadow(theme),
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              transform: [{ translateY }],
            },
          ]}
        >
          <View
            {...handlePanResponder.panHandlers}
            style={[styles.confirmSheetHeader, { borderBottomColor: theme.border }]}
          >
            <View style={[styles.dragHandle, { backgroundColor: theme.textPrimary }]} />
            <View style={styles.rowBetween}>
              <Text style={[styles.tScreenTitle, { color: theme.textPrimary }]}>
                Confirm Authorization
              </Text>
              <TouchableOpacity
                onPress={onClose}
                style={[styles.modalCloseBtn, { backgroundColor: theme.surfaceMuted }]}
                accessibilityLabel="Close"
              >
                <AppIcon name="xCircle" size={18} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.flex1} {...contentPanResponder.panHandlers}>
            <ScrollView
              style={{ backgroundColor: theme.bg }}
              contentContainerStyle={styles.sheetScrollBody}
              showsVerticalScrollIndicator={false}
              scrollEventThrottle={16}
              onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
                scrollOffsetRef.current = e.nativeEvent.contentOffset.y;
              }}
            >
              <View
                style={[
                  styles.card,
                  cardShadow(theme),
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    padding: 14,
                    gap: 12,
                  },
                ]}
              >
                <View style={styles.pairRow}>
                  <View style={styles.pairSideLeft}>
                    <Avatar student={user} size="sm" />
                    <View style={styles.flex1}>
                      <Text style={[styles.tCaption, { color: theme.textMuted }]}>
                        Student
                      </Text>
                      <Text
                        style={[styles.tCardTitle, { color: theme.textPrimary }]}
                        numberOfLines={1}
                      >
                        {user.name}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.pairArrowCircle,
                      { backgroundColor: theme.surfaceMuted },
                    ]}
                  >
                    <AppIcon name="arrowRight" size={14} color={theme.textMuted} />
                  </View>

                  <View style={styles.pairSideRight}>
                    <View style={[styles.flex1, { alignItems: 'flex-end' }]}>
                      <Text style={[styles.tCaption, { color: theme.textMuted }]}>
                        Controller
                      </Text>
                      <Text
                        style={[styles.tCardTitle, { color: theme.textPrimary }]}
                        numberOfLines={1}
                      >
                        {candidate.name}
                      </Text>
                    </View>
                    <Avatar student={candidate} size="sm" />
                  </View>
                </View>

                <View
                  style={{
                    paddingTop: 10,
                    borderTopWidth: 1,
                    borderTopColor: theme.divider,
                  }}
                >
                  <Text
                    style={[styles.tCaption, { color: theme.textMuted }]}
                    numberOfLines={1}
                  >
                    {candidate.username}
                  </Text>
                </View>
              </View>

              <View>
                <View style={styles.sectionHead}>
                  <Text style={[styles.tEyebrow, { color: theme.textMuted }]}>
                    Permissions Transferred
                  </Text>
                </View>
                <View
                  style={[
                    styles.listGroup,
                    cardShadow(theme),
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  {PERMISSIONS_TRANSFERRED.map((item, idx) => (
                    <View
                      key={item}
                      style={[
                        styles.compactListRow,
                        idx > 0 && { borderTopWidth: 1, borderTopColor: theme.divider },
                      ]}
                    >
                      <AppIcon name="checkCircle" size={16} color={theme.primaryInk} />
                      <Text
                        style={[styles.tBody, styles.flex1, { color: theme.textPrimary }]}
                      >
                        {item}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>

              <Callout
                bg={theme.warningLight}
                borderColor={theme.warningBorderSoft}
                icon="alert"
                iconColor={theme.warning}
              >
                <Text style={[styles.tCardTitle, { color: theme.warning }]}>
                  Permanent Delegation Until Revoked
                </Text>
                <Text
                  style={[
                    styles.tSecondary,
                    { color: theme.warning, marginTop: 4, lineHeight: 18 },
                  ]}
                >
                  Once {candidate.name} accepts your request, you cannot disable or
                  revoke their control from your device. Only {candidate.name} can
                  return control to you.
                </Text>
              </Callout>

              <Pressable
                onPress={() => setAcknowledged((prev) => !prev)}
                style={[
                  styles.card,
                  cardShadow(theme),
                  styles.checkboxCard,
                  {
                    backgroundColor: theme.surface,
                    borderColor: acknowledged ? theme.primary : theme.border,
                  },
                ]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: acknowledged }}
              >
                <View
                  style={[
                    styles.checkboxBox,
                    {
                      borderColor: acknowledged ? theme.primary : theme.textMuted,
                      backgroundColor: acknowledged ? theme.primary : 'transparent',
                    },
                  ]}
                >
                  {acknowledged && <AppIcon name="check" size={12} color="#FFFFFF" strokeWidth={3} />}
                </View>
                <Text
                  style={[
                    styles.tSecondary,
                    styles.flex1,
                    { color: theme.textPrimary, lineHeight: 18 },
                  ]}
                >
                  I understand that after the Controller accepts, I cannot revoke or
                  disable Trusted Control from my device.
                </Text>
              </Pressable>
            </ScrollView>
          </View>

          <View
            style={[
              styles.sheetFooter,
              {
                backgroundColor: theme.surface,
                borderTopColor: theme.border,
              },
            ]}
          >
            <ActionButton
              theme={theme}
              variant="primary"
              label="Send Authorization Request"
              icon="shieldLock"
              disabled={!acknowledged}
              fullWidth
              onPress={() => onSubmit(candidate)}
            />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

export const ReadOnlyDetailSheetModal: React.FC<{
  visible: boolean;
  theme: ThemeTokens;
  detailType: ReadOnlyDetailType | null;
  auth: AuthorizationRecord | null;
  controller: Student | null;
  config: StudentConfig;
  onClose: () => void;
}> = ({ visible, theme, detailType, auth, controller, config, onClose }) => {
  if (!visible || !detailType || !auth) return null;

  let title = 'Protected Setting';
  if (detailType === 'blocked_apps') title = 'Blocked Applications';
  else if (detailType === 'schedule') title = 'Focus Schedule';
  else if (detailType === 'rules') title = 'Blocking Rules';
  else title = 'Focus Lock Status';

  const blockedApps = config.apps.filter((a) => a.blocked);

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.sheetBackdrop, { backgroundColor: theme.backdrop }]}>
        <Pressable style={styles.sheetTopDismissArea} onPress={onClose} />
        <View
          style={[
            styles.readOnlySheet,
            elevatedShadow(theme),
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={[styles.sheetHeader, { borderBottomColor: theme.border }]}>
            <View style={[styles.rowGap8, styles.flex1]}>
              <AppIcon name="lock" size={16} color={theme.primaryInk} />
              <Text
                style={[styles.tSection, { color: theme.textPrimary }]}
                numberOfLines={1}
              >
                {title}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.modalCloseBtn, { backgroundColor: theme.surfaceMuted }]}
            >
              <AppIcon name="xCircle" size={16} color={theme.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            contentContainerStyle={{ paddingVertical: 14, gap: 12 }}
            showsVerticalScrollIndicator={false}
          >
            {detailType === 'blocked_apps' &&
              (blockedApps.length === 0 ? (
                <Text style={[styles.tSecondary, { color: theme.textSecondary }]}>
                  No applications currently blocked.
                </Text>
              ) : (
                <View style={{ gap: 8 }}>
                  {blockedApps.map((a) => (
                    <View
                      key={a.id}
                      style={[
                        styles.detailAppRow,
                        {
                          backgroundColor: theme.surfaceSubtle,
                          borderColor: theme.border,
                        },
                      ]}
                    >
                      <View style={[styles.rowGap10, styles.flex1]}>
                        <View style={[styles.detailAppIcon, { backgroundColor: a.color }]}>
                          <Text style={styles.appAbbrText}>{a.abbr}</Text>
                        </View>
                        <View style={styles.flex1}>
                          <Text
                            style={[styles.tBody, styles.bold, { color: theme.textPrimary }]}
                            numberOfLines={1}
                          >
                            {a.name}
                          </Text>
                          <Text style={[styles.tCaption, { color: theme.textMuted }]}>
                            {a.category}
                          </Text>
                        </View>
                      </View>
                      <Badge theme={theme} tone="danger" label="Blocked" small />
                    </View>
                  ))}
                </View>
              ))}

            {detailType === 'schedule' && (
              <View
                style={[
                  styles.card,
                  styles.cardBody,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    gap: 10,
                  },
                ]}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.tSecondary, { color: theme.textSecondary }]}>
                    Daily Schedule
                  </Text>
                  <Text style={[styles.tSecondaryBold, { color: theme.textPrimary }]}>
                    {config.scheduledProtection ? 'Enabled' : 'Disabled'}
                  </Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={[styles.tSecondary, { color: theme.textSecondary }]}>
                    Active Window
                  </Text>
                  <Text
                    style={[
                      styles.tSecondaryBold,
                      styles.tabular,
                      { color: theme.textPrimary },
                    ]}
                  >
                    {formatTime12(config.startTime)} – {formatTime12(config.endTime)}
                  </Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={[styles.tSecondary, { color: theme.textSecondary }]}>
                    Session Duration
                  </Text>
                  <Text
                    style={[
                      styles.tSecondaryBold,
                      styles.tabular,
                      { color: theme.textPrimary },
                    ]}
                  >
                    {config.durationMinutes} min
                  </Text>
                </View>
                <View
                  style={{
                    paddingTop: 10,
                    borderTopWidth: 1,
                    borderTopColor: theme.divider,
                  }}
                >
                  <Text style={[styles.tCaption, { color: theme.textMuted, marginBottom: 6 }]}>
                    Repeat Days
                  </Text>
                  <View style={styles.wrapRow}>
                    {DAYS_LIST.map((d) => (
                      <Badge
                        key={d}
                        theme={theme}
                        tone={config.repeatDays.includes(d) ? 'secondary' : 'muted'}
                        label={d}
                        small
                      />
                    ))}
                  </View>
                </View>
              </View>
            )}

            {detailType === 'rules' && (
              <View style={{ gap: 8 }}>
                {PROTECTION_POLICIES.map((p) => (
                  <View
                    key={p}
                    style={[
                      styles.detailAppRow,
                      {
                        backgroundColor: theme.surfaceSubtle,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <Text style={[styles.tSecondary, styles.flex1, { color: theme.textPrimary }]}>
                      {p}
                    </Text>
                    <Badge theme={theme} tone="success" label="Active" small />
                  </View>
                ))}
              </View>
            )}

            {detailType === 'status' && (
              <View
                style={[
                  styles.card,
                  styles.cardBody,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    gap: 8,
                  },
                ]}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.tSecondary, { color: theme.textSecondary }]}>
                    Protection Mode
                  </Text>
                  <Text style={[styles.tSecondaryBold, { color: theme.textPrimary }]}>
                    {config.blockingMode}
                  </Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={[styles.tSecondary, { color: theme.textSecondary }]}>
                    Focus Lock
                  </Text>
                  <Text style={[styles.tSecondaryBold, { color: theme.textPrimary }]}>
                    {config.focusLockEnabled ? 'Active' : 'Paused'}
                  </Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={[styles.tSecondary, { color: theme.textSecondary }]}>
                    Last Synced
                  </Text>
                  <Text
                    style={[
                      styles.tSecondaryBold,
                      styles.tabular,
                      { color: theme.textPrimary },
                    ]}
                  >
                    {formatDateTime(auth.last_synced_at)}
                  </Text>
                </View>
              </View>
            )}

            <Callout
              bg={theme.surfaceMuted}
              borderColor={theme.border}
              icon="lock"
              iconColor={theme.primaryInk}
            >
              <Text style={[styles.tCaption, { color: theme.textMuted, lineHeight: 16 }]}>
                Read-only view. Only {controller ? controller.name : 'your Controller'} can edit
                this setting.
              </Text>
            </Callout>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

export const LockedSettingDialog: React.FC<{
  visible: boolean;
  theme: ThemeTokens;
  settingName: string;
  controllerName?: string;
  onViewDetails: () => void;
  onClose: () => void;
}> = ({ visible, theme, settingName, controllerName, onViewDetails, onClose }) => {
  if (!visible) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={[styles.dialogBackdrop, { backgroundColor: theme.backdrop }]}
        onPress={onClose}
      >
        <Pressable
          onPress={() => {}}
          style={[
            styles.dialogCard,
            elevatedShadow(theme),
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={styles.rowGap12}>
            <IconBox theme={theme} tone="primary" icon="lock" />
            <View style={styles.flex1}>
              <Text style={[styles.tSection, { color: theme.textPrimary }]} numberOfLines={1}>
                {settingName}
              </Text>
              <View style={{ marginTop: 4, alignSelf: 'flex-start' }}>
                <Badge theme={theme} tone="primary" label="Managed & Read-Only" small />
              </View>
            </View>
          </View>
          <Text
            style={[
              styles.tSecondary,
              { color: theme.textSecondary, marginTop: 14, lineHeight: 19 },
            ]}
          >
            Your Focus Lock is managed by your Trusted Controller
            {controllerName ? ` (${controllerName})` : ''}. Only your Controller can
            modify these settings or return control to you.
          </Text>
          <View style={[styles.twoColRow, { marginTop: 16 }]}>
            <View style={styles.flex1}>
              <ActionButton
                theme={theme}
                variant="primary"
                size="md"
                label="View Details"
                fullWidth
                onPress={onViewDetails}
              />
            </View>
            <ActionButton
              theme={theme}
              variant="secondary"
              size="md"
              label="Close"
              onPress={onClose}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

export const AcceptControlDialog: React.FC<{
  visible: boolean;
  theme: ThemeTokens;
  student: Student | null;
  authId: string | null;
  onClose: () => void;
  onConfirm: (authId: string) => void;
}> = ({ visible, theme, student, authId, onClose, onConfirm }) => {
  if (!visible || !authId) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={[styles.dialogBackdrop, { backgroundColor: theme.backdrop }]}
        onPress={onClose}
      >
        <Pressable
          onPress={() => {}}
          style={[
            styles.dialogCard,
            elevatedShadow(theme),
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={styles.rowGap12}>
            <IconBox theme={theme} tone="secondary" icon="shieldCheck" />
            <View style={styles.flex1}>
              <Text style={[styles.tSection, { color: theme.textPrimary }]}>
                Accept Trusted Control?
              </Text>
              <Text
                style={[styles.tCaption, { color: theme.textMuted, marginTop: 2 }]}
                numberOfLines={1}
              >
                {student?.name || 'Student'}
              </Text>
            </View>
          </View>
          <Text
            style={[
              styles.tSecondary,
              { color: theme.textSecondary, marginTop: 14, lineHeight: 19 },
            ]}
          >
            By accepting this request, you will become the exclusive manager of this
            Student&apos;s Focus Lock. The Student will not be able to modify protected
            settings or revoke your control. Only you can return control.
          </Text>
          <View style={{ marginTop: 16, gap: 8 }}>
            <ActionButton
              theme={theme}
              variant="teal"
              label="Confirm & Take Control"
              fullWidth
              onPress={() => onConfirm(authId)}
            />
            <ActionButton
              theme={theme}
              variant="secondary"
              size="md"
              label="Go Back"
              fullWidth
              onPress={onClose}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

export const DeclineRequestDialog: React.FC<{
  visible: boolean;
  theme: ThemeTokens;
  student: Student | null;
  authId: string | null;
  onClose: () => void;
  onConfirm: (authId: string) => void;
}> = ({ visible, theme, student, authId, onClose, onConfirm }) => {
  if (!visible || !authId) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={[styles.dialogBackdrop, { backgroundColor: theme.backdrop }]}
        onPress={onClose}
      >
        <Pressable
          onPress={() => {}}
          style={[
            styles.dialogCard,
            elevatedShadow(theme),
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={styles.rowGap12}>
            <IconBox theme={theme} tone="danger" icon="xCircle" />
            <View style={styles.flex1}>
              <Text style={[styles.tSection, { color: theme.textPrimary }]}>
                Decline Request?
              </Text>
              <Text
                style={[styles.tCaption, { color: theme.textMuted, marginTop: 2 }]}
                numberOfLines={1}
              >
                {student?.name || 'Student'}
              </Text>
            </View>
          </View>
          <Text
            style={[
              styles.tSecondary,
              { color: theme.textSecondary, marginTop: 14, lineHeight: 19 },
            ]}
          >
            {student?.name || 'This student'}&apos;s Focus Lock will remain unmanaged and
            they can select another Trusted Controller.
          </Text>
          <View style={[styles.twoColRow, { marginTop: 16 }]}>
            <View style={styles.flex1}>
              <ActionButton
                theme={theme}
                variant="secondary"
                size="md"
                label="Cancel"
                fullWidth
                onPress={onClose}
              />
            </View>
            <View style={styles.flex1}>
              <ActionButton
                theme={theme}
                variant="dangerSolid"
                size="md"
                label="Decline"
                fullWidth
                onPress={() => onConfirm(authId)}
              />
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

export const RevokeControlDialog: React.FC<{
  visible: boolean;
  theme: ThemeTokens;
  student: Student | null;
  authId: string | null;
  onClose: () => void;
  onConfirm: (authId: string) => void;
}> = ({ visible, theme, student, authId, onClose, onConfirm }) => {
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    if (visible) setConfirmed(false);
  }, [visible, authId]);

  if (!visible || !authId) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={[styles.dialogBackdrop, { backgroundColor: theme.backdrop }]}
        onPress={onClose}
      >
        <Pressable
          onPress={() => {}}
          style={[
            styles.dialogCard,
            elevatedShadow(theme),
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={styles.rowGap12}>
            <IconBox theme={theme} tone="danger" icon="alert" variant="lg" />
            <View style={styles.flex1}>
              <Text style={[styles.tSection, { color: theme.textPrimary }]}>
                Return Control to Student?
              </Text>
              <Text
                style={[styles.tCaption, { color: theme.textMuted, marginTop: 2 }]}
                numberOfLines={1}
              >
                {student ? student.name : 'Student'}
              </Text>
            </View>
          </View>

          <Text
            style={[
              styles.tSecondary,
              { color: theme.textSecondary, marginTop: 14, lineHeight: 19 },
            ]}
          >
            Once you revoke Trusted Control, {student ? student.name : 'the Student'} will
            regain management access to their Focus Lock settings and application blocking
            list.
          </Text>

          <View
            style={[
              styles.consequenceBox,
              {
                backgroundColor: theme.surfaceSubtle,
                borderColor: theme.divider,
              },
            ]}
          >
            {REVOKE_CONSEQUENCES.map((item) => (
              <View key={item} style={styles.consequenceRow}>
                <View style={[styles.bulletDot, { backgroundColor: theme.danger }]} />
                <Text style={[styles.tCaption, styles.flex1, { color: theme.textSecondary }]}>
                  {item}
                </Text>
              </View>
            ))}
          </View>

          <Pressable
            onPress={() => setConfirmed((prev) => !prev)}
            style={styles.inlineCheckRow}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: confirmed }}
          >
            <View
              style={[
                styles.checkboxBox,
                {
                  borderColor: confirmed ? theme.danger : theme.textMuted,
                  backgroundColor: confirmed ? theme.danger : 'transparent',
                },
              ]}
            >
              {confirmed && <AppIcon name="check" size={12} color="#FFFFFF" strokeWidth={3} />}
            </View>
            <Text
              style={[
                styles.tCaption,
                styles.flex1,
                { color: theme.textPrimary, lineHeight: 16 },
              ]}
            >
              I confirm returning exclusive Focus Lock control to{' '}
              {student ? student.shortName : 'the Student'}.
            </Text>
          </Pressable>

          <View style={{ marginTop: 16, gap: 8 }}>
            <ActionButton
              theme={theme}
              variant="dangerSolid"
              label="Confirm & Return Control"
              disabled={!confirmed}
              fullWidth
              onPress={() => onConfirm(authId)}
            />
            <ActionButton
              theme={theme}
              variant="secondary"
              size="md"
              label="Keep Managing"
              fullWidth
              onPress={onClose}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};
