import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Easing,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ListRenderItemInfo,
} from 'react-native';
import { useResponsiveLayout } from '../study-sakha-design-system-native/src/theme/tokens/dimensions';
import type { HallStatusFilter } from '../hooks/useFocusCentreGroupOverlay';
import { formatFocusClock, useOptionalFocusSession } from '../lib/focusSession';
import type { ActiveStudyGroup } from '../lib/groupRooms';
import type { StudyRoomReaction } from '../lib/groupRoomRealtime';
import type { ResponsiveMetrics, StudyMember } from '../lib/smartStudyRoomTypes';
import { formatDuration } from '../lib/smartStudyRoom';
import { StudyChairCard } from './StudyChairCard';

const YourChairLiveStatus: React.FC<{
  fallbackState: StudyMember['state'];
  fallbackSeconds: number;
  isDark: boolean;
  fontSize: number;
}> = ({ fallbackState, fallbackSeconds, isDark, fontSize }) => {
  const focus = useOptionalFocusSession();
  const session = focus?.session ?? null;

  let label: string;
  let toneColor: string;

  if (session) {
    if (focus?.isOnBreak) {
      label = `Break · ${formatFocusClock(focus.secondsRemaining)}`;
      toneColor = isDark ? '#FBBF24' : '#D97706';
    } else if (session.phase === 'paused') {
      label = 'Paused';
      toneColor = isDark ? '#FBBF24' : '#D97706';
    } else {
      label = `Focus · ${formatFocusClock(focus?.secondsRemaining ?? 0)}`;
      toneColor = isDark ? '#34D399' : '#16A34A';
    }
  } else if (fallbackState === 'focusing') {
    label = `Focus · ${formatDuration(fallbackSeconds)}`;
    toneColor = isDark ? '#34D399' : '#16A34A';
  } else if (fallbackState === 'paused') {
    label = 'Paused';
    toneColor = isDark ? '#FBBF24' : '#D97706';
  } else {
    label = 'Ready';
    toneColor = isDark ? '#94A3B8' : '#475569';
  }

  return (
    <Text
      numberOfLines={1}
      style={{
        fontWeight: '700',
        textAlign: 'center',
        fontSize,
        marginTop: 2,
        color: toneColor,
        fontVariant: ['tabular-nums'],
      }}
    >
      {label}
    </Text>
  );
};

export type FocusCentreGroupHallOverlayProps = {
  isOpen: boolean;
  isExpanded: boolean;
  isDark: boolean;
  zenMode?: boolean;
  groups: ActiveStudyGroup[];
  groupsLoading: boolean;
  groupsError: string;
  selectedGroupId: string | null;
  groupMemberCounts: Record<string, number>;
  statusFilter: HallStatusFilter;
  counts: {
    allCount: number;
    focusingCount: number;
    pausedCount: number;
  };
  filteredSeats: StudyMember[];
  currentUserId: string;
  selectedMember: StudyMember | null;
  realtimeConnected: boolean;
  realtimeError: string | null;
  lastReaction: StudyRoomReaction | null;
  nodFeedback: string | null;
  onSelectGroup: (groupId: string) => void;
  onSelectFilter: (filter: HallStatusFilter) => void;
  onToggleSheetExpanded: () => void;
  onSelectMember: (member: StudyMember) => void;
  onClearSelectedMember: () => void;
  onSendSilentNod: (member: StudyMember) => void;
  onBrowseGroups: () => void;
};

const BRAND_NAVY = '#2B4C7E';
const BRAND_NAVY_BORDER = '#1E3A63';

const FILTER_OPTIONS: readonly {
  key: HallStatusFilter;
  label: string;
  dotColor?: string;
}[] = [
  { key: 'all', label: 'All' },
  { key: 'focusing', label: 'Focusing', dotColor: '#16A34A' },
  { key: 'paused', label: 'Paused', dotColor: '#D97706' },
];

export const FocusCentreGroupHallOverlay: React.FC<FocusCentreGroupHallOverlayProps> = React.memo(function FocusCentreGroupHallOverlay({
  isOpen,
  isExpanded,
  isDark,
  zenMode = false,
  groups,
  groupsLoading,
  groupsError,
  selectedGroupId,
  groupMemberCounts,
  statusFilter,
  counts,
  filteredSeats,
  currentUserId,
  selectedMember,
  realtimeConnected,
  realtimeError,
  lastReaction,
  nodFeedback,
  onSelectGroup,
  onSelectFilter,
  onToggleSheetExpanded,
  onSelectMember,
  onClearSelectedMember,
  onSendSilentNod,
  onBrowseGroups,
}) {
  const { width: windowWidth, isExpanded: isExpandedViewport, isLarge: isLargeViewport } = useResponsiveLayout();
  const hallColumns = isLargeViewport ? 5 : isExpandedViewport ? 4 : 3;
  const [gridContainerWidth, setGridContainerWidth] = useState(0);
  const [stripMounted, setStripMounted] = useState(isOpen);
  const [sheetMounted, setSheetMounted] = useState(isOpen && isExpanded);

  const showSheet = isOpen && isExpanded;
  if (isOpen && !stripMounted) {
    setStripMounted(true);
  }
  if (showSheet && !sheetMounted) {
    setSheetMounted(true);
  }

  const [stripOpacity] = useState(() => new Animated.Value(isOpen ? 1 : 0));
  const [stripTranslateY] = useState(() => new Animated.Value(isOpen ? 0 : -10));
  const [sheetOpacity] = useState(() => new Animated.Value(isOpen && isExpanded ? 1 : 0));
  const [sheetTranslateY] = useState(() => new Animated.Value(isOpen && isExpanded ? 0 : 18));
  const [zenOpacity] = useState(() => new Animated.Value(zenMode ? 0 : 1));

  useEffect(() => {
    if (isOpen) {
      stripOpacity.stopAnimation();
      stripTranslateY.stopAnimation();
      Animated.parallel([
        Animated.timing(stripOpacity, {
          toValue: 1,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(stripTranslateY, {
          toValue: 0,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    } else if (stripMounted) {
      stripOpacity.stopAnimation();
      stripTranslateY.stopAnimation();
      Animated.parallel([
        Animated.timing(stripOpacity, {
          toValue: 0,
          duration: 220,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(stripTranslateY, {
          toValue: -10,
          duration: 220,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) setStripMounted(false);
      });
    }
  }, [isOpen, stripMounted, stripOpacity, stripTranslateY]);

  useEffect(() => {
    if (showSheet) {
      sheetOpacity.stopAnimation();
      sheetTranslateY.stopAnimation();
      Animated.parallel([
        Animated.timing(sheetOpacity, {
          toValue: 1,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(sheetTranslateY, {
          toValue: 0,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    } else if (sheetMounted) {
      sheetOpacity.stopAnimation();
      sheetTranslateY.stopAnimation();
      Animated.parallel([
        Animated.timing(sheetOpacity, {
          toValue: 0,
          duration: 220,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(sheetTranslateY, {
          toValue: 18,
          duration: 220,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) setSheetMounted(false);
      });
    }
  }, [sheetMounted, sheetOpacity, sheetTranslateY, showSheet]);

  useEffect(() => {
    zenOpacity.stopAnimation();
    Animated.timing(zenOpacity, {
      toValue: zenMode ? 0 : 1,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [zenMode, zenOpacity]);

  const fallbackGridWidth = Math.max(240, Math.min(windowWidth, 960) - 32 - 24);
  const effectiveGridWidth = gridContainerWidth > 0 ? gridContainerWidth : fallbackGridWidth;
  const cardWidth = Math.max(78, Math.floor((effectiveGridWidth - (hallColumns - 1) * 10) / hallColumns));

  const cardMetrics = useMemo<ResponsiveMetrics>(() => ({
    width: effectiveGridWidth,
    isMobile: true,
    isTablet: false,
    isDesktop: false,
    gridGap: 10,
    cardPadding: 8,
    cardMinHeight: 112,
    cardRadius: 16,
    containerPaddingX: 12,
    svgWidth: 42,
    svgHeight: 32,
  }), [effectiveGridWidth]);

  const renderGroupPill = useCallback(({ item }: ListRenderItemInfo<ActiveStudyGroup>) => {
    const isSelected = item.id === selectedGroupId;
    const count = groupMemberCounts[item.id] ?? 1;
    return (
      <Pressable
        testID={`group-selector-pill-${item.id}`}
        accessibilityRole="button"
        accessibilityState={{ selected: isSelected }}
        onPress={() => onSelectGroup(item.id)}
        style={({ pressed }) => [
          styles.groupPillItem,
          isSelected
            ? styles.groupPillSelected
            : {
                backgroundColor: isDark ? 'rgba(17, 24, 39, 0.72)' : 'rgba(255, 255, 255, 0.72)',
                borderColor: isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(43, 76, 126, 0.16)',
              },
          pressed ? styles.pressedScale : null,
        ]}
      >
        <View
          style={[
            styles.groupStatusDot,
            { backgroundColor: isSelected ? '#34D399' : '#16A34A' },
          ]}
        />
        <Text
          numberOfLines={1}
          style={[
            styles.groupPillName,
            { color: isSelected ? '#FFFFFF' : isDark ? '#F1F5F9' : '#0F172A' },
          ]}
        >
          {item.name}
        </Text>
        <View
          style={[
            styles.groupCountBadge,
            {
              backgroundColor: isSelected
                ? 'rgba(255, 255, 255, 0.22)'
                : isDark
                  ? 'rgba(255, 255, 255, 0.14)'
                  : 'rgba(43, 76, 126, 0.10)',
            },
          ]}
        >
          <Text
            style={[
              styles.groupCountText,
              { color: isSelected ? '#FFFFFF' : isDark ? '#E2E8F0' : '#1E293B' },
            ]}
          >
            {count}
          </Text>
        </View>
      </Pressable>
    );
  }, [groupMemberCounts, isDark, onSelectGroup, selectedGroupId]);

  const renderSeatItem = useCallback(({ item }: ListRenderItemInfo<StudyMember>) => (
    <StudyChairCard
      member={item}
      isCurrentUser={item.id === currentUserId}
      isDark={isDark}
      metrics={cardMetrics}
      cardWidth={cardWidth}
      onSelect={onSelectMember}
      variant="translucentOverlay"
      isSelected={selectedMember?.id === item.id}
      renderSelfStatus={item.id === currentUserId ? YourChairLiveStatus : undefined}
    />
  ), [cardMetrics, cardWidth, currentUserId, isDark, onSelectMember, selectedMember?.id]);

  const keyExtractorGroup = useCallback((item: ActiveStudyGroup) => item.id, []);
  const keyExtractorSeat = useCallback((item: StudyMember) => item.id, []);

  const shouldRenderStrip = isOpen || stripMounted;
  const shouldRenderSheet = showSheet || sheetMounted;

  if (!shouldRenderStrip && !shouldRenderSheet) {
    return null;
  }

  const sheetFill = Platform.OS === 'android'
    ? (isDark ? 'rgba(17, 24, 39, 0.26)' : 'rgba(255, 255, 255, 0.26)')
    : (isDark ? 'rgba(17, 24, 39, 0.24)' : 'rgba(255, 255, 255, 0.24)');

  const sheetBorder = isDark
    ? 'rgba(255, 255, 255, 0.16)'
    : 'rgba(43, 76, 126, 0.16)';

  const primaryText = isDark ? '#F8FAFC' : '#0F172A';
  const mutedText = isDark ? '#CBD5E1' : '#334155';

  const emptyFilterMessage =
    statusFilter === 'paused'
      ? 'No members paused right now'
      : statusFilter === 'focusing'
        ? 'No members focusing right now'
        : 'No members in the hall right now';

  const filterCountFor = (key: HallStatusFilter): number => {
    if (key === 'all') return counts.allCount;
    if (key === 'focusing') return counts.focusingCount;
    return counts.pausedCount;
  };

  return (
    <Animated.View
      testID="focus-centre-group-overlay"
      pointerEvents={isOpen && !zenMode ? 'box-none' : 'none'}
      style={[
        styles.overlayWrapper,
        { opacity: zenOpacity },
      ]}
    >
      {shouldRenderStrip && groups.length > 0 ? (
        <Animated.View
          testID="group-selector-strip"
          pointerEvents={isOpen && !zenMode ? 'auto' : 'none'}
          style={[
            styles.stripContainer,
            {
              opacity: stripOpacity,
              transform: [{ translateY: stripTranslateY }],
            },
          ]}
        >
          <FlatList
            horizontal
            data={groups}
            keyExtractor={keyExtractorGroup}
            renderItem={renderGroupPill}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.stripContent}
            keyboardShouldPersistTaps="handled"
          />
        </Animated.View>
      ) : null}

      {shouldRenderSheet ? (
        <Animated.View
          testID="translucent-silent-hall-sheet"
          pointerEvents={showSheet && !zenMode ? 'auto' : 'none'}
          style={[
            styles.sheetOuter,
            {
              borderColor: sheetBorder,
              backgroundColor: Platform.OS === 'android' ? sheetFill : 'transparent',
              opacity: sheetOpacity,
              transform: [{ translateY: sheetTranslateY }],
            },
          ]}
        >
          {Platform.OS !== 'android' ? (
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <BlurView
                testID="silent-hall-sheet-blur"
                intensity={15}
                tint={isDark ? 'dark' : 'light'}
                style={StyleSheet.absoluteFill}
              />
              <View style={[StyleSheet.absoluteFill, { backgroundColor: sheetFill }]} />
            </View>
          ) : null}

          <Pressable
            testID="hall-sheet-collapse-handle"
            accessibilityRole="button"
            accessibilityLabel={isExpanded ? 'Collapse study hall sheet' : 'Expand study hall sheet'}
            onPress={onToggleSheetExpanded}
            hitSlop={10}
            style={styles.handleHitArea}
          >
            <View
              style={[
                styles.collapseHandlePill,
                {
                  backgroundColor: isDark
                    ? 'rgba(255, 255, 255, 0.45)'
                    : 'rgba(15, 23, 42, 0.45)',
                },
              ]}
            />
          </Pressable>

          {groupsLoading && groups.length === 0 ? (
            <View style={styles.emptyCardWrap}>
              <View
                style={[
                  styles.emptyFrostedCard,
                  {
                    backgroundColor: isDark ? 'rgba(17, 24, 39, 0.48)' : 'rgba(255, 255, 255, 0.48)',
                    borderColor: sheetBorder,
                  },
                ]}
              >
                <Text style={[styles.emptyTitle, { color: primaryText }]}>Loading your study groups…</Text>
              </View>
            </View>
          ) : groupsError && groups.length === 0 ? (
            <View style={styles.emptyCardWrap}>
              <View
                style={[
                  styles.emptyFrostedCard,
                  {
                    backgroundColor: isDark ? 'rgba(17, 24, 39, 0.48)' : 'rgba(255, 255, 255, 0.48)',
                    borderColor: sheetBorder,
                  },
                ]}
              >
                <Text style={[styles.emptyTitle, { color: primaryText }]}>{groupsError}</Text>
              </View>
            </View>
          ) : groups.length === 0 ? (
            <View style={styles.emptyCardWrap}>
              <View
                testID="no-groups-empty-card"
                style={[
                  styles.emptyFrostedCard,
                  {
                    backgroundColor: isDark ? 'rgba(17, 24, 39, 0.52)' : 'rgba(255, 255, 255, 0.52)',
                    borderColor: sheetBorder,
                  },
                ]}
              >
                <Ionicons name="people-outline" size={26} color={BRAND_NAVY} />
                <Text style={[styles.emptyTitle, { color: primaryText }]}>
                  No study groups joined yet
                </Text>
                <Text style={[styles.emptySubtitle, { color: mutedText }]}>
                  Join a study group to share a silent focus hall with peers.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Browse study groups"
                  onPress={onBrowseGroups}
                  style={({ pressed }) => [
                    styles.browseGroupsBtn,
                    { opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <Text style={styles.browseGroupsText}>Browse Groups</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <>
              <View style={styles.filterRow} testID="hall-filter-row">
                {FILTER_OPTIONS.map((option) => {
                  const active = statusFilter === option.key;
                  const count = filterCountFor(option.key);
                  return (
                    <Pressable
                      key={option.key}
                      testID={`hall-filter-${option.key}`}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => onSelectFilter(option.key)}
                      style={({ pressed }) => [
                        styles.filterPill,
                        active
                          ? styles.filterPillActive
                          : {
                              backgroundColor: isDark
                                ? 'rgba(30, 41, 59, 0.48)'
                                : 'rgba(255, 255, 255, 0.46)',
                              borderColor: sheetBorder,
                            },
                        pressed ? styles.pressedScale : null,
                      ]}
                    >
                      {option.dotColor ? (
                        <View
                          style={[
                            styles.filterDot,
                            { backgroundColor: option.dotColor },
                          ]}
                        />
                      ) : null}
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.filterPillText,
                          active
                            ? styles.filterPillTextActive
                            : { color: primaryText },
                        ]}
                      >
                        {option.label} ({count})
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View
                style={styles.gridWrap}
                onLayout={(event) => {
                  const nextWidth = Math.floor(event.nativeEvent.layout.width);
                  if (nextWidth > 0 && nextWidth !== gridContainerWidth) {
                    setGridContainerWidth(nextWidth);
                  }
                }}
              >
                {filteredSeats.length === 0 ? (
                  <View style={styles.filterEmptyWrap}>
                    <Text style={[styles.filterEmptyText, { color: primaryText }]}>
                      {emptyFilterMessage}
                    </Text>
                  </View>
                ) : (
                  <FlatList
                    key={`hall-cols-${hallColumns}`}
                    testID="silent-hall-seats-grid"
                    data={filteredSeats}
                    keyExtractor={keyExtractorSeat}
                    renderItem={renderSeatItem}
                    numColumns={hallColumns}
                    columnWrapperStyle={styles.gridColumnWrapper}
                    contentContainerStyle={styles.gridContent}
                    showsVerticalScrollIndicator={false}
                    removeClippedSubviews={Platform.OS === 'android'}
                  />
                )}
              </View>

              {selectedMember ? (
                <View
                  testID="selected-seat-frosted-bar"
                  style={[
                    styles.selectedBar,
                    {
                      backgroundColor: isDark
                        ? 'rgba(17, 24, 39, 0.68)'
                        : 'rgba(255, 255, 255, 0.68)',
                      borderColor: sheetBorder,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.selectedAvatar,
                      { backgroundColor: selectedMember.avatarBgColor },
                    ]}
                  >
                    <Text style={styles.selectedAvatarText}>{selectedMember.initials}</Text>
                  </View>
                  <View style={styles.selectedMeta}>
                    <Text numberOfLines={1} style={[styles.selectedName, { color: primaryText }]}>
                      {selectedMember.id === currentUserId ? 'Your Chair' : selectedMember.name}
                    </Text>
                    <Text numberOfLines={1} style={[styles.selectedSub, { color: mutedText }]}>
                      {nodFeedback
                        ? nodFeedback
                        : selectedMember.state === 'focusing'
                          ? `Focusing${selectedMember.subject ? ` · ${selectedMember.subject}` : ''}`
                          : selectedMember.state === 'paused'
                            ? `Paused${selectedMember.subject ? ` · ${selectedMember.subject}` : ''}`
                            : 'Ready in the hall'}
                    </Text>
                  </View>
                  {selectedMember.id !== currentUserId ? (
                    <Pressable
                      testID="send-silent-nod-button"
                      accessibilityRole="button"
                      accessibilityLabel={`Send silent nod to ${selectedMember.name}`}
                      disabled={!realtimeConnected}
                      onPress={() => onSendSilentNod(selectedMember)}
                      style={({ pressed }) => [
                        styles.nodButton,
                        { opacity: !realtimeConnected ? 0.5 : pressed ? 0.82 : 1 },
                      ]}
                    >
                      <Text style={styles.nodButtonText}>👋 Nod</Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Close selected member bar"
                    onPress={onClearSelectedMember}
                    hitSlop={8}
                    style={styles.selectedCloseBtn}
                  >
                    <Ionicons name="close" size={16} color={mutedText} />
                  </Pressable>
                </View>
              ) : lastReaction ? (
                <View
                  pointerEvents="none"
                  style={[
                    styles.reactionBanner,
                    {
                      backgroundColor: isDark ? 'rgba(17, 24, 39, 0.56)' : 'rgba(255, 255, 255, 0.58)',
                      borderColor: sheetBorder,
                    },
                  ]}
                >
                  <Text style={[styles.reactionText, { color: primaryText }]}>
                    {lastReaction.emoji} {lastReaction.name} sent a silent nod
                  </Text>
                </View>
              ) : realtimeError ? (
                <View
                  pointerEvents="none"
                  style={[
                    styles.reactionBanner,
                    {
                      backgroundColor: isDark ? 'rgba(17, 24, 39, 0.56)' : 'rgba(255, 255, 255, 0.58)',
                      borderColor: sheetBorder,
                    },
                  ]}
                >
                  <Text numberOfLines={1} style={[styles.reactionText, { color: mutedText }]}>
                    {realtimeError}
                  </Text>
                </View>
              ) : null}
            </>
          )}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  overlayWrapper: {
    position: 'relative',
    flex: 1,
    zIndex: 20,
    marginTop: 10,
  },
  stripContainer: {
    marginBottom: 10,
    zIndex: 20,
  },
  stripContent: {
    paddingHorizontal: 16,
    gap: 8,
    alignItems: 'center',
  },
  groupPillItem: {
    minHeight: 36,
    maxWidth: 210,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  groupPillSelected: {
    backgroundColor: BRAND_NAVY,
    borderColor: BRAND_NAVY_BORDER,
  },
  groupStatusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  groupPillName: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    flexShrink: 1,
  },
  groupCountBadge: {
    minWidth: 22,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupCountText: {
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
    fontVariant: ['tabular-nums'],
  },
  sheetOuter: {
    flex: 1,
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingBottom: 10,
  },
  handleHitArea: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 10,
    paddingBottom: 10,
  },
  collapseHandlePill: {
    width: 40,
    height: 4,
    borderRadius: 999,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  filterPill: {
    flex: 1,
    minHeight: 34,
    paddingHorizontal: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  filterPillActive: {
    backgroundColor: BRAND_NAVY,
    borderColor: BRAND_NAVY_BORDER,
  },
  filterDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  filterPillText: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    fontVariant: ['tabular-nums'],
  },
  filterPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  gridWrap: {
    flex: 1,
    minHeight: 0,
  },
  gridColumnWrapper: {
    gap: 10,
  },
  gridContent: {
    gap: 10,
    paddingBottom: 16,
  },
  filterEmptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  filterEmptyText: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    textAlign: 'center',
  },
  emptyCardWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  emptyFrostedCard: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    lineHeight: 17,
  },
  browseGroupsBtn: {
    marginTop: 6,
    backgroundColor: BRAND_NAVY,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
  },
  browseGroupsText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
  },
  selectedBar: {
    marginTop: 8,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  selectedAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedAvatarText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
  },
  selectedMeta: {
    flex: 1,
    minWidth: 0,
  },
  selectedName: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
  },
  selectedSub: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
    marginTop: 1,
  },
  nodButton: {
    backgroundColor: BRAND_NAVY,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  nodButtonText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
  },
  selectedCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reactionBanner: {
    marginTop: 6,
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  reactionText: {
    fontSize: 11,
    fontFamily: 'Inter_500Medium',
  },
  pressedScale: {
    opacity: 0.85,
  },
});
