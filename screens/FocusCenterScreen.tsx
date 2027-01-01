import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { AppNavigation, AppRoute, AppStackRouteName } from '../lib/navigation';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useResponsiveLayout } from '../study-sakha-design-system-native/src/theme/tokens/dimensions';
import GeminiFocusTimer from '../components/GeminiFocusTimer';
import type { FocusTimerController } from '../components/GeminiFocusTimer';
import { FocusCentreGroupHallOverlay } from '../components/FocusCentreGroupHallOverlay';
import { FocusMusicSelection } from '../components/FocusMusicSelection';
import { Button, Txt } from '../components/ui';
import { useFocusCentreGroupOverlay } from '../hooks/useFocusCentreGroupOverlay';
import {
  FocusSessionProvider,
  createFocusSessionId,
  formatFocusClock,
  isValidFocusSessionSetup,
  useFocusSession,
  useOptionalFocusSession,
} from '../lib/focusSession';
import type { FocusCompletionPayload, FocusSessionContextValue } from '../lib/focusSession';
import { logFocusDiagnostic } from '../lib/focusDiagnostics';
import { getFocusedMilliseconds } from '../lib/focusTimerAccounting';
import { useStore } from '../lib/store';
import { useTheme } from '../lib/theme';

function FocusCenterContent({ focus }: { focus: FocusSessionContextValue }) {
  const { colors } = useTheme();
  const { height, isTabletOrLarger } = useResponsiveLayout();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<AppNavigation>();
  const route = useRoute<AppRoute<'FocusCenter'>>();
  const { state: storeState, dispatch } = useStore();
  const breakSeconds = Math.max(0, (storeState.settings?.shortBreakMinutes ?? 5) * 60);
  const selectedMusicId = storeState.settings?.focusMusicId ?? 'pure_cosmic_waves';
  const startInFlightRef = useRef(false);
  const nativeActionRef = useRef(false);

  const [musicSelectionVisible, setMusicSelectionVisible] = useState(false);
  const [showDiagnosticPanel, setShowDiagnosticPanel] = useState(false);

  const returningToOrigin = useRef(false);
  const consumedSetupRef = useRef<unknown>(null);
  const sessionOrigin = useRef<'DashboardRoot' | 'Groups'>(
    route.params?.roomFocus ? 'Groups' : 'DashboardRoot'
  );

  const {
    session,
    sessionRef,
    sessionStorageReady,
    isFinalizing,
    saveError,
    endConfirmationVisible,
    earlyExitConfirmationVisible,
    joinedGroups,
    joinedGroupsLoading,
    joinedGroupsError,
    groupPartnerCounts,
    setActiveOverlayGroupId,
    diagnosticState,
    setActiveRoomContext,
    startProtectedSession,
    togglePause,
    toggleBreak,
    toggleProtectedPause,
    toggleProtectedBreak,
    resetSession,
    requestEndSession,
    completeSession,
    discardSession,
    stayInSession,
    cancelEndSession,
    registerCompletionHandler,
    refreshJoinedGroups,
    actualFocusedSeconds,
    secondsRemaining,
    isOnBreak,
  } = focus;

  const groupOverlay = useFocusCentreGroupOverlay({
    groups: joinedGroups,
    groupsLoading: joinedGroupsLoading,
    groupsError: joinedGroupsError,
    userId: storeState.user?.id ?? null,
    displayName: storeState.user?.name ?? 'You',
    currentSession: session,
    isOnBreak: Boolean(isOnBreak),
    actualFocusedSeconds,
    initialGroupId: route.params?.roomFocus?.groupId ?? session?.groupId ?? null,
    groupPartnerCounts,
    setActiveOverlayGroupId,
  });

  const {
    isGroupOverlayOpen,
    isHallSheetExpanded,
    selectedGroupId,
    statusFilter,
    selectedMember,
    yourSeat,
    filteredSeats,
    counts: overlayCounts,
    groupMemberCounts,
    hasActivePartners,
    hideBottomControls,
    groupsLoading: overlayGroupsLoading,
    groupsError: overlayGroupsError,
    realtimeConnected,
    realtimeError,
    lastReaction,
    nodFeedback,
    handleToggleGroupOverlay,
    closeGroupOverlay,
    handleSelectGroup,
    handleSelectFilter,
    handleToggleSheetExpanded,
    handleSelectMember,
    handleSendSilentNod,
    clearSelectedMember,
  } = groupOverlay;

  const navigatingAwayRef = useRef(false);
  const leaveInFlightRef = useRef(false);
  const isScreenFocusedRef = useRef(true);

  const navigateToSessionOrigin = useCallback((value: { groupId?: string | null }) => {
    if (navigatingAwayRef.current) return;
    navigatingAwayRef.current = true;
    returningToOrigin.current = true;
    if (route.params?.roomFocus) navigation.setParams({ roomFocus: undefined });
    navigation.popTo(value.groupId ? 'Groups' : sessionOrigin.current);
  }, [navigation, route.params?.roomFocus]);

  const navigateToCompletion = useCallback((payload: FocusCompletionPayload) => {
    if (navigatingAwayRef.current) return;
    navigatingAwayRef.current = true;
    returningToOrigin.current = true;
    navigation.replace('FocusCompletion', payload);
  }, [navigation]);

  useFocusEffect(useCallback(() => {
    isScreenFocusedRef.current = true;
    navigatingAwayRef.current = false;
    leaveInFlightRef.current = false;
    if (sessionRef.current || route.params?.focusSession) {
      returningToOrigin.current = false;
    }
    registerCompletionHandler(navigateToCompletion);
    return () => {
      isScreenFocusedRef.current = false;
      registerCompletionHandler(null);
    };
  }, [navigateToCompletion, registerCompletionHandler, route.params?.focusSession, sessionRef]));

  useFocusEffect(useCallback(() => {
    refreshJoinedGroups();
    return undefined;
  }, [refreshJoinedGroups]));

  useEffect(() => {
    if (route.params?.roomFocus) {
      setActiveRoomContext(route.params.roomFocus);
      sessionOrigin.current = 'Groups';
    }
  }, [route.params?.roomFocus, setActiveRoomContext]);

  useEffect(() => {
    if (session?.groupId) {
      sessionOrigin.current = 'Groups';
    }
  }, [session?.groupId]);

  useEffect(() => {
    const incoming = route.params?.focusSession;
    if (!sessionStorageReady || !incoming) return;
    if (consumedSetupRef.current === incoming) return;
    consumedSetupRef.current = incoming;
    if (!isValidFocusSessionSetup(incoming)) {
      navigation.setParams({ focusSession: undefined });
      return;
    }
    const current = sessionRef.current;
    const sameTaskActive = Boolean(
      current &&
      incoming.task &&
      (current.scheduleOccurrenceId === incoming.scheduleOccurrenceId ||
        current.taskId === incoming.task.id)
    );
    if (current || sameTaskActive || startInFlightRef.current) {
      navigation.setParams({ focusSession: undefined });
      return;
    }
    const startUnifiedSession = async () => {
      if (startInFlightRef.current) return;
      startInFlightRef.current = true;
      const setup = {
        ...incoming,
        sessionId: incoming.sessionId ?? createFocusSessionId(),
      };
      try {
        const started = await startProtectedSession(setup, route.params?.roomFocus ?? null);
        if (!started) throw new Error('Focus Timer could not be started.');
        returningToOrigin.current = false;
        navigation.setParams({ focusSession: undefined });
      } catch (error) {
        console.error('Focus session could not be started:', error);
        const detail = error instanceof Error && error.message ? error.message : 'Please try again.';
        Alert.alert('Focus session unavailable', `This focus session could not be started. ${detail}`);
      } finally {
        startInFlightRef.current = false;
      }
    };
    void startUnifiedSession();
  }, [navigation, route.params?.focusSession, route.params?.roomFocus, sessionStorageReady, startProtectedSession, sessionRef]);

  useEffect(() => {
    if (
      !sessionStorageReady ||
      !isScreenFocusedRef.current ||
      sessionRef.current ||
      route.params?.focusSession ||
      isFinalizing ||
      returningToOrigin.current ||
      navigatingAwayRef.current
    ) return;
    navigation.popTo(route.params?.roomFocus ? 'Groups' : sessionOrigin.current);
  }, [isFinalizing, navigation, route.params?.focusSession, route.params?.roomFocus, session, sessionRef, sessionStorageReady]);

  const leaveFocusCenterTo = useCallback((targetRoute?: AppStackRouteName) => {
    if (!targetRoute) {
      if (navigatingAwayRef.current) return;
      navigatingAwayRef.current = true;
      returningToOrigin.current = true;
      if (route.params?.roomFocus) navigation.setParams({ roomFocus: undefined });
      if (typeof navigation.canGoBack === 'function' && navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.popTo(sessionRef.current?.groupId || route.params?.roomFocus ? 'Groups' : sessionOrigin.current);
      }
      return;
    }
    if (targetRoute) {
      navigation.navigate(targetRoute as never);
      return;
    }
  }, [navigation, route.params?.roomFocus, sessionRef]);

  useFocusEffect(useCallback(() => {
    logFocusDiagnostic('focus_center.exit_listeners.registered', {
      sessionId: sessionRef.current?.id ?? null,
      sessionStatus: sessionRef.current?.phase ?? null,
    });
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      logFocusDiagnostic('focus_center.hardware_back.received', {
        sessionId: sessionRef.current?.id ?? null,
        sessionStatus: sessionRef.current?.phase ?? null,
        earlyExitConfirmationVisible,
        endConfirmationVisible,
      });
      if (musicSelectionVisible) {
        setMusicSelectionVisible(false);
        return true;
      }
      if (earlyExitConfirmationVisible) {
        stayInSession();
        return true;
      }
      if (endConfirmationVisible) {
        cancelEndSession();
        return true;
      }
      if (isGroupOverlayOpen) {
        closeGroupOverlay();
        return true;
      }
      requestEndSession();
      return true;
    });
    const removeBeforeRemove = navigation.addListener('beforeRemove', (event) => {
      logFocusDiagnostic('focus_center.before_remove.received', {
        sessionId: sessionRef.current?.id ?? null,
        sessionStatus: sessionRef.current?.phase ?? null,
        action: event.data.action.type,
        earlyExitConfirmationVisible,
        endConfirmationVisible,
      });
      if (returningToOrigin.current) return;
      const actionType = event.data.action.type;
      if (!['POP', 'GO_BACK', 'POP_TO', 'POP_TO_TOP'].includes(actionType)) return;
      if (!sessionRef.current) return;
      event.preventDefault();
      if (earlyExitConfirmationVisible) {
        stayInSession();
      } else if (endConfirmationVisible) {
        cancelEndSession();
      } else {
        event.preventDefault();
        requestEndSession();
      }
    });
    return () => {
      logFocusDiagnostic('focus_center.exit_listeners.removed', {
        sessionId: sessionRef.current?.id ?? null,
        sessionStatus: sessionRef.current?.phase ?? null,
      });
      subscription.remove();
      removeBeforeRemove();
    };
  }, [
    cancelEndSession,
    closeGroupOverlay,
    earlyExitConfirmationVisible,
    endConfirmationVisible,
    isGroupOverlayOpen,
    leaveFocusCenterTo,
    musicSelectionVisible,
    navigation,
    requestEndSession,
    sessionRef,
    stayInSession,
  ]));

  const currentSession = session;

  const focusTimerController: FocusTimerController | null = currentSession ? {
    totalSeconds: isOnBreak
      ? currentSession.breakDurationSeconds ?? breakSeconds
      : currentSession.mode === 'stopwatch'
        ? Math.max(1, secondsRemaining)
        : currentSession.plannedSeconds ?? 0,
    remainingSeconds: secondsRemaining,
    running: currentSession.phase === 'focus' || currentSession.phase === 'break',
    isBreak: Boolean(isOnBreak),
    sessionLabel: currentSession.sessionLabel,
    modeLabel: currentSession.mode.toUpperCase(),
  } : null;

  const activeSubject = currentSession
    ? currentSession.tagType === 'activity'
      ? currentSession.activity || 'No subject or activity selected'
      : [currentSession.topic, currentSession.subject].filter(Boolean).join(' · ') || 'No subject or activity selected'
    : '';

  const handleBrowseGroups = useCallback(() => {
    closeGroupOverlay();
    navigation.navigate('Groups');
  }, [closeGroupOverlay, navigation]);

  const renderGroupOverlay = useCallback(({ isDark, zenMode }: { isDark: boolean; zenMode: boolean }) => (
    <FocusCentreGroupHallOverlay
      isOpen={isGroupOverlayOpen}
      isExpanded={isHallSheetExpanded}
      isDark={isDark}
      zenMode={zenMode}
      groups={joinedGroups}
      groupsLoading={overlayGroupsLoading}
      groupsError={overlayGroupsError}
      selectedGroupId={selectedGroupId}
      groupMemberCounts={groupMemberCounts}
      statusFilter={statusFilter}
      counts={overlayCounts}
      filteredSeats={filteredSeats}
      currentUserId={yourSeat.id}
      selectedMember={selectedMember}
      realtimeConnected={realtimeConnected}
      realtimeError={realtimeError}
      lastReaction={lastReaction}
      nodFeedback={nodFeedback}
      onSelectGroup={handleSelectGroup}
      onSelectFilter={handleSelectFilter}
      onToggleSheetExpanded={handleToggleSheetExpanded}
      onSelectMember={handleSelectMember}
      onClearSelectedMember={clearSelectedMember}
      onSendSilentNod={(member) => { void handleSendSilentNod(member); }}
      onBrowseGroups={handleBrowseGroups}
    />
  ), [
    clearSelectedMember,
    filteredSeats,
    groupMemberCounts,
    handleBrowseGroups,
    handleSelectFilter,
    handleSelectGroup,
    handleSelectMember,
    handleSendSilentNod,
    handleToggleSheetExpanded,
    isGroupOverlayOpen,
    isHallSheetExpanded,
    joinedGroups,
    lastReaction,
    nodFeedback,
    overlayCounts,
    overlayGroupsError,
    overlayGroupsLoading,
    realtimeConnected,
    realtimeError,
    selectedGroupId,
    selectedMember,
    statusFilter,
    yourSeat.id,
  ]);

  const toggleUnifiedPause = useCallback(async () => {
    const current = sessionRef.current;
    if (!current || nativeActionRef.current) return;
    if (!current.focusLock?.enabled || Platform.OS !== 'android') {
      togglePause();
      return;
    }
    nativeActionRef.current = true;
    try {
      await toggleProtectedPause();
    } catch (error) {
      console.error('Focus session pause state could not be updated:', error);
      Alert.alert('Focus session error', 'The focus session could not be updated. Please try again.');
    } finally {
      nativeActionRef.current = false;
    }
  }, [sessionRef, togglePause, toggleProtectedPause]);

  const toggleUnifiedBreak = useCallback(async () => {
    const current = sessionRef.current;
    if (!current || nativeActionRef.current) return;
    if (!current.focusLock?.enabled || Platform.OS !== 'android') {
      toggleBreak();
      return;
    }
    nativeActionRef.current = true;
    try {
      await toggleProtectedBreak();
    } catch (error) {
      console.error('Focus session break state could not be updated:', error);
      Alert.alert('Focus session error', 'The focus session could not be updated. Please try again.');
    } finally {
      nativeActionRef.current = false;
    }
  }, [sessionRef, toggleBreak, toggleProtectedBreak]);

  if (currentSession && focusTimerController) {
    const _keepUnusedImport = getFocusedMilliseconds;
    void _keepUnusedImport;

    return (
      <>
        {__DEV__ && <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open realtime diagnostics"
          onPress={() => setShowDiagnosticPanel((visible) => !visible)}
          style={[styles.diagnosticButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Txt size={11} weight="700">Realtime diagnostics</Txt>
        </Pressable>}
        {__DEV__ && showDiagnosticPanel ? (
          <View style={[styles.diagnosticPanel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Txt size={11}>Session user: {diagnosticState.sessionId ?? 'none'}</Txt>
            <Txt size={11}>Verified user: {diagnosticState.verifiedUserId ?? 'none'}</Txt>
            <Txt size={11}>Session/token: {diagnosticState.sessionExists ? 'yes' : 'no'} / {diagnosticState.authTokenPresent ? 'present' : 'missing'}</Txt>
            <Txt size={11}>Membership/topic: {diagnosticState.activeGroupMembershipMatch ? 'match' : 'no match'} / {diagnosticState.topic ?? 'none'}</Txt>
            <Txt size={11}>Subscription: {diagnosticState.subscriptionStatus}</Txt>
            {diagnosticState.authorizationError ? <Txt size={11} color={colors.danger}>Error: {diagnosticState.authorizationError}</Txt> : null}
          </View>
        ) : null}
        <GeminiFocusTimer
          timer={focusTimerController}
          subject={activeSubject}
          groupName="Group"
          onPause={() => { void toggleUnifiedPause(); }}
          onStop={() => requestEndSession(Date.now(), { onCompleted: navigateToCompletion })}
          onBreak={() => { void toggleUnifiedBreak(); }}
          onReset={resetSession}
          onGroupPress={handleToggleGroupOverlay}
          groupOverlayOpen={isGroupOverlayOpen}
          hasActiveGroupPartners={hasActivePartners}
          hideBottomControls={hideBottomControls}
          renderGroupOverlay={renderGroupOverlay}
          onMusicPress={() => setMusicSelectionVisible(true)}
          onNavigateApp={leaveFocusCenterTo}
        />
        <FocusMusicSelection
          visible={musicSelectionVisible}
          selectedId={selectedMusicId}
          volume={storeState.settings?.focusMusicVolume ?? 0.65}
          sessionRunning={currentSession.phase === 'focus'}
          onSelect={(id) => dispatch({ type: 'settings', patch: { focusMusicId: id } })}
          onClose={() => setMusicSelectionVisible(false)}
        />

        <Modal
          visible={earlyExitConfirmationVisible}
          transparent
          animationType="fade"
          statusBarTranslucent
          onRequestClose={stayInSession}
        >
          <View style={[styles.modalBackdrop, { paddingTop: Math.max(20, insets.top), paddingBottom: Math.max(20, insets.bottom) }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss leave confirmation"
              style={StyleSheet.absoluteFill}
              onPress={stayInSession}
            />
            <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border, padding: 20 }]}>
              <View style={styles.popupHeaderRow}>
                <Txt size={17} weight="800" style={{ flex: 1 }}>Are you sure you want to leave?</Txt>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close leave confirmation"
                  hitSlop={8}
                  onPress={stayInSession}
                  style={({ pressed }) => [styles.popupCloseButton, { backgroundColor: pressed ? colors.surfaceAlt : 'transparent' }]}
                >
                  <Ionicons name="close" size={20} color={colors.textMuted} />
                </Pressable>
              </View>
              <Txt size={13} color={colors.textMuted} style={{ marginTop: 6 }}>
                {actualFocusedSeconds > 0
                  ? 'Your focused time will be saved before you leave.'
                  : 'No focused time has been recorded yet.'}
              </Txt>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Cancel and continue focus"
                  onPress={stayInSession}
                  style={({ pressed }) => ({
                    minHeight: 46,
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
                  })}
                >
                  <Txt size={13} weight="700">Stay</Txt>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={isFinalizing}
                  onPress={() => {
                    if (leaveInFlightRef.current || navigatingAwayRef.current) return;
                    const current = sessionRef.current;
                    if (!current) {
                      stayInSession();
                      navigateToSessionOrigin({});
                      return;
                    }
                    leaveInFlightRef.current = true;
                    const focusedSeconds = Math.floor(getFocusedMilliseconds({
                      accumulatedMilliseconds: current.focusedMilliseconds,
                      startedAtMilliseconds: current.focusSegmentStartedAt,
                      plannedSeconds: current.plannedSeconds,
                      mode: current.mode,
                      phase: current.phase,
                    }, Date.now()) / 1000);
                    const finalize = focusedSeconds > 0
                      ? completeSession(current, 'saved_early', current.pendingRecord, {
                          onCompleted: () => navigateToSessionOrigin(current),
                        })
                      : discardSession(current, () => navigateToSessionOrigin(current));
                    void finalize.finally(() => {
                      if (!navigatingAwayRef.current) {
                        leaveInFlightRef.current = false;
                      }
                    });
                  }}
                  style={({ pressed }) => ({
                    minHeight: 46,
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 12,
                    backgroundColor: colors.danger,
                    opacity: isFinalizing ? 0.6 : pressed ? 0.85 : 1,
                  })}
                >
                  <Txt size={13} weight="700" color="#FFFFFF">Leave</Txt>
                </Pressable>
              </View>
              {saveError ? <Txt size={12} color={colors.danger} style={{ marginTop: 10 }}>{saveError}</Txt> : null}
            </View>
          </View>
        </Modal>

        <Modal
          visible={endConfirmationVisible}
          transparent
          animationType={isTabletOrLarger ? 'fade' : 'slide'}
          statusBarTranslucent
          onRequestClose={cancelEndSession}
        >
          <View
            style={[
              styles.bottomSheetBackdrop,
              isTabletOrLarger && {
                justifyContent: 'center',
                alignItems: 'center',
                paddingHorizontal: Math.max(20, insets.left, insets.right),
              },
              { paddingTop: insets.top },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss stop confirmation"
              style={StyleSheet.absoluteFill}
              onPress={cancelEndSession}
            />
            <View
              style={[
                styles.bottomSheetCard,
                isTabletOrLarger && {
                  maxWidth: 540,
                  borderRadius: 24,
                  borderBottomWidth: 1,
                },
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  maxHeight: Math.max(320, (height - insets.top - insets.bottom) * 0.9),
                  paddingBottom: isTabletOrLarger ? 22 : Math.max(24, insets.bottom + 16),
                },
              ]}
            >
              <View style={styles.sheetTopBar}>
                <View style={styles.sheetTopSpacer} />
                <View style={styles.sheetHandle} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close stop confirmation"
                  hitSlop={8}
                  onPress={cancelEndSession}
                  style={({ pressed }) => [styles.popupCloseButton, { backgroundColor: pressed ? colors.surfaceAlt : 'transparent' }]}
                >
                  <Ionicons name="close" size={20} color={colors.textMuted} />
                </Pressable>
              </View>
              <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
                <View style={{ alignItems: 'center', marginBottom: 18 }}>
                  <View style={[styles.endIcon, { backgroundColor: `${colors.amber}20` }]}>
                    <Ionicons name="hourglass-outline" size={24} color={colors.amber} />
                  </View>
                  <Txt size={20} weight="800" style={{ marginTop: 12 }}>End Focus Session?</Txt>
                  <Txt size={13} color={colors.textMuted} style={{ textAlign: 'center', marginTop: 5 }}>
                    Your focused time is ready to save or discard.
                  </Txt>
                </View>
                <View style={[styles.sessionSummary, { backgroundColor: colors.surfaceAlt }]}>
                  <View style={styles.summaryRow}>
                    <Txt size={12} color={colors.textMuted}>Actual focused time</Txt>
                    <Txt size={15} weight="800" style={{ fontVariant: ['tabular-nums'] }}>{formatFocusClock(actualFocusedSeconds)}</Txt>
                  </View>
                  <View style={styles.summaryRow}>
                    <Txt size={12} color={colors.textMuted}>Planned duration</Txt>
                    <Txt size={13} weight="700">
                      {currentSession?.plannedSeconds === null ? 'Open-ended' : formatFocusClock(currentSession?.plannedSeconds ?? 0)}
                    </Txt>
                  </View>
                  {currentSession?.topic || currentSession?.subject || currentSession?.activity ? (
                    <View style={styles.summaryRow}>
                      <Txt size={12} color={colors.textMuted}>
                        {currentSession.tagType === 'activity' ? 'Activity' : 'Subject / task'}
                      </Txt>
                      <Txt size={13} weight="700" numberOfLines={2} style={{ maxWidth: '60%', textAlign: 'right' }}>
                        {currentSession.tagType === 'activity'
                          ? currentSession.activity
                          : [currentSession.topic, currentSession.subject].filter(Boolean).join(' · ')}
                      </Txt>
                    </View>
                  ) : null}
                  <View style={styles.summaryRow}>
                    <Txt size={12} color={colors.textMuted}>Mode</Txt>
                    <Txt size={13} weight="700">{currentSession?.mode.charAt(0).toUpperCase()}{currentSession?.mode.slice(1)}</Txt>
                  </View>
                </View>
                {saveError ? <Txt size={12} color={colors.danger} style={{ marginVertical: 10 }}>{saveError}</Txt> : null}
              </ScrollView>
              <View style={{ gap: 10, marginTop: 16 }}>
                <Button
                  label="Save Session"
                  icon="checkmark"
                  full
                  disabled={isFinalizing}
                  onPress={() => {
                    if (leaveInFlightRef.current || navigatingAwayRef.current) return;
                    const current = sessionRef.current;
                    if (!current) return;
                    leaveInFlightRef.current = true;
                    const focusedSeconds = Math.floor(getFocusedMilliseconds({
                      accumulatedMilliseconds: current.focusedMilliseconds,
                      startedAtMilliseconds: current.focusSegmentStartedAt,
                      plannedSeconds: current.plannedSeconds,
                      mode: current.mode,
                      phase: current.phase,
                    }, Date.now()) / 1000);
                    const status = focusedSeconds >= 120 ? 'completed' : 'saved_early';
                    void completeSession(current, status, current.pendingRecord, {
                      onCompleted: navigateToCompletion,
                    }).finally(() => {
                      if (!navigatingAwayRef.current) {
                        leaveInFlightRef.current = false;
                      }
                    });
                  }}
                />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Cancel and continue focus"
                    disabled={isFinalizing}
                    onPress={cancelEndSession}
                    style={({ pressed }) => ({
                      minHeight: 48,
                      flex: 1,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 12,
                      backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
                      borderWidth: 1,
                      borderColor: colors.border,
                    })}
                  >
                    <Txt size={13} weight="700" color={colors.text}>Continue Focus</Txt>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={isFinalizing}
                    onPress={() => {
                      if (leaveInFlightRef.current || navigatingAwayRef.current) return;
                      const current = sessionRef.current;
                      if (!current) return;
                      leaveInFlightRef.current = true;
                      void discardSession(current, () => navigateToSessionOrigin(current)).finally(() => {
                        if (!navigatingAwayRef.current) {
                          leaveInFlightRef.current = false;
                        }
                      });
                    }}
                    style={({ pressed }) => ({
                      minHeight: 48,
                      flex: 1,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 12,
                      backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
                      borderWidth: 1,
                      borderColor: colors.border,
                    })}
                  >
                    <Txt size={13} weight="700" color={colors.danger}>Delete Session</Txt>
                  </Pressable>
                </View>
              </View>
            </View>
          </View>
        </Modal>
        {saveError && !endConfirmationVisible ? (
          <View pointerEvents="none" style={[styles.errorBanner, { backgroundColor: colors.surface, borderColor: colors.danger }]}>
            <Txt size={12} color={colors.danger}>{saveError}</Txt>
          </View>
        ) : null}
      </>
    );
  }

  return null;
}

function StandaloneFocusCenter() {
  const focus = useFocusSession();
  return <FocusCenterContent focus={focus} />;
}

export default function FocusCenterScreen() {
  const existing = useOptionalFocusSession();
  if (existing) {
    return <FocusCenterContent focus={existing} />;
  }
  return (
    <FocusSessionProvider>
      <StandaloneFocusCenter />
    </FocusSessionProvider>
  );
}

const styles = StyleSheet.create({
  diagnosticButton: { position: 'absolute', top: 12, right: 16, zIndex: 6, minHeight: 36, paddingHorizontal: 10, justifyContent: 'center', borderWidth: 1, borderRadius: 10 },
  diagnosticPanel: { position: 'absolute', top: 54, right: 16, zIndex: 6, width: 280, padding: 12, gap: 4, borderWidth: 1, borderRadius: 12 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 420, maxHeight: '90%', borderRadius: 20, padding: 20, borderWidth: 1 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  closeButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  optionRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12, marginBottom: 8 },
  textInput: { flex: 1, minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 13.5 },
  addButton: { minWidth: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 10, paddingHorizontal: 14 },
  menuRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, marginBottom: 10 },
  menuLabel: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, marginRight: 8 },
  menuAction: { minHeight: 40, minWidth: 56, alignItems: 'center', justifyContent: 'center' },
  bottomSheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  bottomSheetCard: { width: '100%', maxWidth: 620, alignSelf: 'center', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, paddingBottom: 30, borderWidth: 1, borderBottomWidth: 0 },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#CBD5E1', alignSelf: 'center', marginBottom: 4 },
  sheetTopBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  sheetTopSpacer: { width: 36, height: 36 },
  popupHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  popupCloseButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  endIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  sessionSummary: { padding: 14, borderRadius: 16, gap: 12 },
  summaryRow: { minHeight: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  errorBanner: { position: 'absolute', top: 24, left: 16, right: 16, padding: 12, borderWidth: 1, borderRadius: 12 },
});
