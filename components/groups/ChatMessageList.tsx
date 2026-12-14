import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Keyboard,
  Platform,
  Pressable,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import {
  AlertCircle,
  Bookmark,
  Check,
  ChevronDown,
  Clock,
  Download,
  Eye,
  FileText,
  MessageCircle,
  RefreshCw,
  Search,
  WifiOff,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../../lib/theme';
import type { ChatMessageItem } from './types';

const NEAR_BOTTOM_THRESHOLD_PX = 150;

function formatDayLabel(iso?: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfMsg = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfMsg) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function getDayKey(iso?: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

interface MessageRowProps {
  message: ChatMessageItem;
  showSenderMeta: boolean;
  showSenderHeader: boolean;
  showDateSeparator: string | null;
  showUnreadDivider: boolean;
  onLongPress: (msg: ChatMessageItem) => void;
  onVotePoll?: (msgId: string, optionId: string) => void;
  onToggleReaction?: (msgId: string, reactionIndex: number) => void;
  onPreviewAttachment?: (msg: ChatMessageItem) => void;
  onSaveAttachment?: (msg: ChatMessageItem) => void;
  onDownloadAttachment?: (msg: ChatMessageItem) => void;
  onRetryFailed?: (msg: ChatMessageItem) => void;
}

const MessageBubbleRow = React.memo(function MessageBubbleRow({
  message,
  showSenderMeta,
  showSenderHeader,
  showDateSeparator,
  showUnreadDivider,
  onLongPress,
  onVotePoll,
  onToggleReaction,
  onPreviewAttachment,
  onSaveAttachment,
  onDownloadAttachment,
  onRetryFailed,
}: MessageRowProps) {
  const { colors, scheme, f } = useTheme();
  const isMine = message.sender.endsWith(' (You)');
  const displaySender = isMine ? 'You' : message.sender;
  const isFailed = message.status === 'failed';
  const isSending = message.status === 'sending';
  const isDark = scheme === 'dark';

  const blueColor = colors.blue ?? colors.brandPrimary ?? '#2563EB';
  const greenColor = colors.green ?? '#16A34A';
  const warningColor = colors.warning ?? '#F59E0B';
  const purpleColor = colors.purple ?? '#8B5CF6';
  const navyColor = colors.navy ?? colors.brandPrimary ?? '#1E3A8A';
  const borderSubtle = colors.borderSubtle ?? colors.border ?? '#E2E8F0';

  const handleLongPress = useCallback(() => {
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    onLongPress(message);
  }, [message, onLongPress]);

  const roleColors = useMemo(() => {
    switch (message.role) {
      case 'Owner':
        return { bg: isDark ? 'rgba(99,102,241,0.22)' : '#EEF2FF', fg: isDark ? '#A5B4FC' : '#4338CA' };
      case 'Mentor':
        return { bg: isDark ? 'rgba(43,214,155,0.16)' : 'rgba(52,199,89,0.12)', fg: greenColor };
      case 'Admin':
        return { bg: isDark ? 'rgba(255,184,77,0.16)' : 'rgba(255,149,0,0.12)', fg: warningColor };
      case 'Moderator':
        return { bg: isDark ? 'rgba(154,130,255,0.18)' : 'rgba(175,82,222,0.12)', fg: purpleColor };
      default:
        return null;
    }
  }, [greenColor, isDark, message.role, purpleColor, warningColor]);

  const bubbleBg = isFailed
    ? isDark ? 'rgba(255,107,112,0.14)' : 'rgba(255,59,48,0.08)'
    : isMine
      ? isDark ? '#1D4ED8' : '#EEF2F7'
      : isDark ? '#1E293B' : '#FFFFFF';
  const bubbleBorder = isFailed
    ? colors.danger
    : isMine
      ? isDark ? '#3B82F666' : '#E2E8F0'
      : isDark ? '#334155' : '#E2E8F0';
  const outgoingTextColor = isMine && isDark && !isFailed ? '#FFFFFF' : colors.textPrimary;
  const outgoingMetaColor = isMine && isDark && !isFailed ? 'rgba(255,255,255,0.78)' : colors.textMuted;
  const outgoingCheckColor = isMine && isDark && !isFailed ? '#DBEAFE' : blueColor;

  return (
    <View style={{ marginTop: showSenderHeader ? 12 : 4 }}>
      {showDateSeparator ? (
        <View style={{ alignItems: 'center', marginVertical: 10 }}>
          <View
            style={{
              paddingHorizontal: 12,
              paddingVertical: 4,
              borderRadius: 999,
              backgroundColor: isDark ? 'rgba(30, 41, 59, 0.95)' : 'rgba(241, 245, 249, 0.95)',
              borderWidth: 1,
              borderColor: isDark ? '#334155' : 'rgba(226, 232, 240, 0.8)',
            }}
          >
            <Text style={{ fontSize: f(11), fontWeight: '600', color: isDark ? '#CBD5E1' : '#475569' }}>
              {showDateSeparator}
            </Text>
          </View>
        </View>
      ) : null}

      {showUnreadDivider ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 8 }}>
          <View style={{ flex: 1, height: 1, backgroundColor: `${blueColor}55` }} />
          <Text style={{ fontSize: f(11), fontWeight: '700', color: blueColor }}>
            Unread messages
          </Text>
          <View style={{ flex: 1, height: 1, backgroundColor: `${blueColor}55` }} />
        </View>
      ) : null}

      <View
        style={{
          flexDirection: isMine ? 'row-reverse' : 'row',
          alignItems: 'flex-end',
          gap: 8,
          paddingHorizontal: 12,
        }}
      >
        {showSenderMeta && !isMine ? (
          showSenderHeader ? (
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: message.role === 'Mentor' ? '#0D9488' : navyColor,
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Text style={{ fontSize: f(11), fontWeight: '700', color: '#FFFFFF' }}>
                {message.initials}
              </Text>
            </View>
          ) : (
            <View style={{ width: 32, flexShrink: 0 }} />
          )
        ) : null}

        <Pressable
          onLongPress={handleLongPress}
          delayLongPress={260}
          accessibilityRole="button"
          accessibilityLabel={`Message from ${displaySender}: ${message.text}. Long press for actions.`}
          style={({ pressed }) => ({
            maxWidth: '82%',
            minWidth: 84,
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderTopLeftRadius: 16,
            borderTopRightRadius: 16,
            borderBottomLeftRadius: isMine ? 16 : 4,
            borderBottomRightRadius: isMine ? 4 : 16,
            backgroundColor: bubbleBg,
            borderWidth: 1,
            borderColor: bubbleBorder,
            shadowColor: '#0F172A',
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: isDark ? 0.16 : isMine ? 0.05 : 0.06,
            shadowRadius: isMine ? 2 : 3,
            elevation: 1,
            opacity: pressed ? 0.92 : isSending ? 0.78 : 1,
          })}
        >
          {showSenderMeta && !isMine && showSenderHeader && (
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 3 }}>
              <Text style={{ fontSize: f(12), fontWeight: '700', color: blueColor }}>
                {message.sender}
              </Text>
              {roleColors && (
                <View
                  style={{
                    paddingHorizontal: 6,
                    paddingVertical: 1.5,
                    borderRadius: 6,
                    backgroundColor: roleColors.bg,
                  }}
                >
                  <Text style={{ fontSize: f(10), fontWeight: '700', color: roleColors.fg }}>
                    {message.role}
                  </Text>
                </View>
              )}
            </View>
          )}

          {message.replyTo && (
            <View
              style={{
                borderLeftWidth: 3,
                borderLeftColor: isMine && isDark && !isFailed ? '#93C5FD' : blueColor,
                backgroundColor: isMine && isDark && !isFailed
                  ? 'rgba(255,255,255,0.12)'
                  : isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)',
                borderRadius: 8,
                paddingHorizontal: 8,
                paddingVertical: 5,
                marginBottom: 6,
              }}
            >
              <Text numberOfLines={1} style={{ fontSize: f(11), fontWeight: '700', color: isMine && isDark && !isFailed ? '#DBEAFE' : blueColor }}>
                {message.replyTo.sender}
              </Text>
              <Text numberOfLines={2} style={{ fontSize: f(11.5), color: isMine && isDark && !isFailed ? 'rgba(255,255,255,0.84)' : colors.textSecondary, marginTop: 1 }}>
                {message.replyTo.text}
              </Text>
            </View>
          )}

          <Text
            selectable
            style={{
              fontSize: f(14.5),
              lineHeight: f(20.5),
              color: outgoingTextColor,
            }}
          >
            {message.text}
          </Text>

          {message.attachment && (
            message.attachment.kind === 'image' && message.attachment.uri ? (
              <Pressable
                onPress={() => onPreviewAttachment?.(message)}
                style={{ marginTop: 8, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: borderSubtle }}
              >
                <Image
                  source={{ uri: message.attachment.uri }}
                  style={{ width: 220, height: 150, backgroundColor: colors.surfaceAlt }}
                  resizeMode="cover"
                />
                <View style={{ paddingHorizontal: 8, paddingVertical: 5, backgroundColor: colors.surfaceAlt }}>
                  <Text numberOfLines={1} style={{ fontSize: f(11), color: colors.textSecondary }}>
                    {message.attachment.name} · {message.attachment.size}
                  </Text>
                </View>
              </Pressable>
            ) : (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  marginTop: 8,
                  padding: 8,
                  borderRadius: 12,
                  backgroundColor: colors.surfaceAlt,
                  borderWidth: 1,
                  borderColor: borderSubtle,
                }}
              >
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    backgroundColor: isDark ? 'rgba(255,107,112,0.14)' : 'rgba(255,59,48,0.10)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <FileText size={16} color={colors.danger} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text numberOfLines={1} style={{ fontSize: f(12), fontWeight: '600', color: colors.textPrimary }}>
                    {message.attachment.name}
                  </Text>
                  <Text style={{ fontSize: f(10.5), color: colors.textSecondary }}>
                    {message.attachment.size}
                    {message.attachment.pages ? ` · ${message.attachment.pages} pages` : ''}
                  </Text>
                </View>
                {onPreviewAttachment ? (
                  <Pressable
                    onPress={() => onPreviewAttachment(message)}
                    hitSlop={6}
                    accessibilityLabel="Preview attachment"
                    style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Eye size={15} color={colors.textSecondary} />
                  </Pressable>
                ) : null}
                {onSaveAttachment ? (
                  <Pressable
                    onPress={() => onSaveAttachment(message)}
                    hitSlop={6}
                    accessibilityLabel="Save attachment to resources"
                    style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Bookmark size={15} color={colors.textSecondary} />
                  </Pressable>
                ) : null}
                {onDownloadAttachment ? (
                  <Pressable
                    onPress={() => onDownloadAttachment(message)}
                    hitSlop={6}
                    accessibilityLabel="Download attachment"
                    style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Download size={15} color={colors.textSecondary} />
                  </Pressable>
                ) : null}
              </View>
            )
          )}

          {message.poll && onVotePoll && (
            <View
              style={{
                marginTop: 8,
                padding: 10,
                borderRadius: 12,
                backgroundColor: colors.surfaceAlt,
                borderWidth: 1,
                borderColor: borderSubtle,
                gap: 6,
              }}
            >
              <Text style={{ fontSize: f(12.5), fontWeight: '700', color: colors.textPrimary }}>
                {message.poll.question}
              </Text>
              <Text style={{ fontSize: f(10.5), color: colors.textSecondary }}>
                {message.poll.options.reduce((total, option) => total + option.votes, 0)} votes
              </Text>
              {message.poll.options.map((opt) => {
                const total = message.poll!.options.reduce((s, o) => s + o.votes, 0);
                const pct = Math.round((opt.votes / Math.max(1, total)) * 100);
                const picked = message.poll!.votedId === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => onVotePoll(message.id, opt.id)}
                    style={{
                      minHeight: 38,
                      position: 'relative',
                      overflow: 'hidden',
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: picked ? blueColor : borderSubtle,
                      backgroundColor: colors.surface,
                      gap: 8,
                    }}
                  >
                    <View
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        bottom: 0,
                        width: `${pct}%`,
                        backgroundColor: picked ? colors.selectedSurface : colors.surfaceAlt,
                      }}
                    />
                    <Text style={{ fontSize: f(12), fontWeight: picked ? '700' : '500', color: colors.textPrimary, flex: 1 }}>
                      {opt.label}
                    </Text>
                    {picked && <Check size={13} color={blueColor} />}
                    <Text style={{ fontSize: f(11.5), fontWeight: '700', color: blueColor, fontVariant: ['tabular-nums'] }}>
                      {pct}%
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {message.reactions.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
              {message.reactions.map((r, i) => (
                <Pressable
                  key={`${r.emoji}-${i}`}
                  onPress={() => onToggleReaction?.(message.id, i)}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 999,
                    backgroundColor: r.reacted ? colors.selectedSurface : colors.surfaceAlt,
                    borderWidth: 1,
                    borderColor: r.reacted ? `${blueColor}44` : borderSubtle,
                  }}
                >
                  <Text style={{ fontSize: f(11.5), color: r.reacted ? blueColor : colors.textPrimary }}>
                    {r.emoji} {r.count}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 5,
              marginTop: 4,
            }}
          >
            {message.edited && (
              <Text style={{ fontSize: f(10), color: outgoingMetaColor }}>
                edited
              </Text>
            )}
            <Text style={{ fontSize: f(10.5), color: outgoingMetaColor }}>
              {message.time}
            </Text>
            {isMine && (
              isFailed ? (
                <Pressable
                  onPress={() => onRetryFailed?.(message)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Message failed to send. Tap to retry."
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
                >
                  <AlertCircle size={12} color={colors.danger} />
                  <Text style={{ fontSize: f(10.5), fontWeight: '700', color: colors.danger }}>
                    Retry
                  </Text>
                </Pressable>
              ) : isSending ? (
                <Clock size={11} color={outgoingMetaColor} />
              ) : (
                <Check size={12} color={outgoingCheckColor} />
              )
            )}
          </View>
        </Pressable>
      </View>
    </View>
  );
});

export interface ChatMessageListProps {
  listRef?: React.RefObject<FlatList<ChatMessageItem> | null>;
  chatType?: 'group' | 'direct';
  channelId: string;
  listKey?: string;
  messages: ChatMessageItem[];
  isLoading: boolean;
  isLoadingOlder?: boolean;
  hasMoreOlder?: boolean;
  loadError: string | null;
  isOffline?: boolean;
  searchQuery: string;
  firstUnreadId?: string | null;
  isKeyboardVisible?: boolean;
  emptyTitle?: string;
  emptySubtitle?: string;
  onRetryLoad?: () => void;
  onLoadOlder?: () => void;
  onLongPressMessage: (msg: ChatMessageItem) => void;
  onVotePoll?: (msgId: string, optionId: string) => void;
  onToggleReaction?: (msgId: string, reactionIndex: number) => void;
  onPreviewAttachment?: (msg: ChatMessageItem) => void;
  onSaveAttachment?: (msg: ChatMessageItem) => void;
  onDownloadAttachment?: (msg: ChatMessageItem) => void;
  onRetryFailedMessage?: (msg: ChatMessageItem) => void;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onContentSizeChange?: (width: number, height: number) => void;
}

/**
 * Unified bottom-anchored (`inverted`) virtualized message list for Group Chat and Friend Chat.
 * Mounts immediately at offset 0 (the newest message) with zero top-to-bottom scroll flash,
 * preserves scroll anchor while reading older history or loading older pages,
 * and shows a floating Scroll-to-Bottom FAB when scrolled up.
 */
export const ChatMessageList = React.memo(function ChatMessageList({
  listRef: externalListRef,
  chatType = 'group',
  channelId,
  listKey,
  messages,
  isLoading,
  isLoadingOlder = false,
  hasMoreOlder = false,
  loadError,
  isOffline = false,
  searchQuery,
  firstUnreadId = null,
  isKeyboardVisible = false,
  emptyTitle,
  emptySubtitle,
  onRetryLoad,
  onLoadOlder,
  onLongPressMessage,
  onVotePoll,
  onToggleReaction,
  onPreviewAttachment,
  onSaveAttachment,
  onDownloadAttachment,
  onRetryFailedMessage,
  onScroll,
  onContentSizeChange,
}: ChatMessageListProps) {
  const { colors, scheme, f } = useTheme();
  const isDark = scheme === 'dark';
  const blueColor = colors.blue ?? colors.brandPrimary ?? '#2563EB';
  const warningColor = colors.warning ?? '#F59E0B';
  const borderSubtle = colors.borderSubtle ?? colors.border ?? '#E2E8F0';

  const internalListRef = useRef<FlatList<ChatMessageItem> | null>(null);
  const resolvedListRef = externalListRef ?? internalListRef;

  const isNearBottomRef = useRef(true);
  const scrollOffsetRef = useRef(0);
  const contentHeightRef = useRef(0);
  const listHeightRef = useRef(0);
  const hasScrolledRef = useRef(false);
  const prevListKeyRef = useRef(listKey ?? channelId);
  const prevLatestIdRef = useRef<string | null>(null);
  const prevOldestIdRef = useRef<string | null>(null);
  const pendingWebAnchorAdjustRef = useRef(false);
  const prevKeyboardVisibleRef = useRef(isKeyboardVisible);

  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [unseenCount, setUnseenCount] = useState(0);

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        m.text.toLowerCase().includes(q) ||
        m.sender.toLowerCase().includes(q) ||
        (m.attachment?.name.toLowerCase().includes(q) ?? false)
    );
  }, [messages, searchQuery]);

  // Inverted FlatList renders index 0 at the visual bottom (latest message).
  const invertedMessages = useMemo(
    () => filteredMessages.slice().reverse(),
    [filteredMessages]
  );

  const scrollToLatest = useCallback(
    (animated = true) => {
      isNearBottomRef.current = true;
      setShowScrollToBottom(false);
      setUnseenCount(0);
      resolvedListRef.current?.scrollToOffset({ offset: 0, animated });
    },
    [resolvedListRef]
  );

  const activeListKey = listKey ?? channelId;

  // Reset scroll tracking when switching channels or conversations.
  useEffect(() => {
    if (prevListKeyRef.current !== activeListKey) {
      prevListKeyRef.current = activeListKey;
      isNearBottomRef.current = true;
      scrollOffsetRef.current = 0;
      contentHeightRef.current = 0;
      hasScrolledRef.current = false;
      prevLatestIdRef.current = null;
      prevOldestIdRef.current = null;
      pendingWebAnchorAdjustRef.current = false;
      setShowScrollToBottom(false);
      setUnseenCount(0);
    }
  }, [activeListKey]);

  // Smart auto-scroll for newly sent or received messages.
  useEffect(() => {
    const latest = filteredMessages[filteredMessages.length - 1] ?? null;
    const oldest = filteredMessages[0] ?? null;
    const latestId = latest?.id ?? null;
    const oldestId = oldest?.id ?? null;

    if (!latestId) {
      prevLatestIdRef.current = null;
      prevOldestIdRef.current = null;
      return;
    }

    const prevLatestId = prevLatestIdRef.current;
    prevLatestIdRef.current = latestId;
    prevOldestIdRef.current = oldestId;

    if (!prevLatestId || prevLatestId === latestId) {
      return;
    }

    const isMine = latest.sender.endsWith(' (You)') || latest.status === 'sending';
    if (isMine) {
      requestAnimationFrame(() => scrollToLatest(true));
      return;
    }

    if (isNearBottomRef.current) {
      requestAnimationFrame(() => scrollToLatest(true));
    } else {
      pendingWebAnchorAdjustRef.current = Platform.OS === 'web';
      setUnseenCount((count) => count + 1);
    }
  }, [filteredMessages, scrollToLatest]);

  // Keep latest message visible right above the composer when the keyboard opens.
  useEffect(() => {
    const wasVisible = prevKeyboardVisibleRef.current;
    prevKeyboardVisibleRef.current = isKeyboardVisible;
    if (!wasVisible && isKeyboardVisible && isNearBottomRef.current) {
      requestAnimationFrame(() => {
        resolvedListRef.current?.scrollToOffset({ offset: 0, animated: false });
      });
    }
  }, [isKeyboardVisible, resolvedListRef]);

  const handleListLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const nextHeight = event.nativeEvent.layout.height;
      const prevHeight = listHeightRef.current;
      listHeightRef.current = nextHeight;
      if (prevHeight > 0 && nextHeight > 0 && nextHeight < prevHeight - 4 && isNearBottomRef.current) {
        requestAnimationFrame(() => {
          resolvedListRef.current?.scrollToOffset({ offset: 0, animated: false });
        });
      }
    },
    [resolvedListRef]
  );

  const handleWebContainerClick = useCallback(
    (event: { target?: unknown }) => {
      if (Platform.OS !== 'web' || !isKeyboardVisible) return;
      const target = event?.target as HTMLElement | null;
      if (target && typeof target.closest === 'function') {
        if (target.closest('[role="button"], button, a, input, textarea, [contenteditable="true"]')) {
          return;
        }
      }
      Keyboard.dismiss();
    },
    [isKeyboardVisible]
  );

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize } = event.nativeEvent;
      // In an inverted FlatList, contentOffset.y IS the distance from the visual bottom.
      const distanceFromBottom = Math.max(0, contentOffset.y);
      scrollOffsetRef.current = distanceFromBottom;
      contentHeightRef.current = contentSize.height;
      hasScrolledRef.current = true;

      const nearBottom = distanceFromBottom <= NEAR_BOTTOM_THRESHOLD_PX;
      isNearBottomRef.current = nearBottom;
      setShowScrollToBottom(!nearBottom);
      if (nearBottom) {
        setUnseenCount(0);
      }
      onScroll?.(event);
    },
    [onScroll]
  );

  const handleContentSizeChange = useCallback(
    (width: number, height: number) => {
      const prevHeight = contentHeightRef.current;
      contentHeightRef.current = height;

      if (pendingWebAnchorAdjustRef.current && prevHeight > 0 && height > prevHeight && !isNearBottomRef.current) {
        pendingWebAnchorAdjustRef.current = false;
        const nextOffset = scrollOffsetRef.current + (height - prevHeight);
        scrollOffsetRef.current = nextOffset;
        resolvedListRef.current?.scrollToOffset({ offset: nextOffset, animated: false });
      } else if (isNearBottomRef.current && scrollOffsetRef.current > 0) {
        resolvedListRef.current?.scrollToOffset({ offset: 0, animated: false });
      }

      onContentSizeChange?.(width, height);
    },
    [onContentSizeChange, resolvedListRef]
  );

  const handleEndReached = useCallback(() => {
    if (
      hasScrolledRef.current &&
      hasMoreOlder &&
      !isLoadingOlder &&
      !searchQuery.trim() &&
      onLoadOlder
    ) {
      onLoadOlder();
    }
  }, [hasMoreOlder, isLoadingOlder, onLoadOlder, searchQuery]);

  const keyExtractor = useCallback((item: ChatMessageItem) => item.id, []);

  const renderItem = useCallback(
    ({ item, index }: { item: ChatMessageItem; index: number }) => {
      // In invertedMessages (newest -> oldest), the chronologically older item is index + 1.
      const prev = index + 1 < invertedMessages.length ? invertedMessages[index + 1] : null;
      const curDay = getDayKey(item.createdAt);
      const prevDay = prev ? getDayKey(prev.createdAt) : null;
      const showDateSeparator = curDay && curDay !== prevDay ? formatDayLabel(item.createdAt) : null;
      const showSenderHeader = !prev || prev.sender !== item.sender || Boolean(showDateSeparator);
      const showUnreadDivider = firstUnreadId !== null && item.id === firstUnreadId;

      return (
        <MessageBubbleRow
          message={item}
          showSenderMeta={chatType === 'group'}
          showSenderHeader={showSenderHeader}
          showDateSeparator={showDateSeparator}
          showUnreadDivider={showUnreadDivider}
          onLongPress={onLongPressMessage}
          onVotePoll={onVotePoll}
          onToggleReaction={onToggleReaction}
          onPreviewAttachment={onPreviewAttachment}
          onSaveAttachment={onSaveAttachment}
          onDownloadAttachment={onDownloadAttachment}
          onRetryFailed={onRetryFailedMessage}
        />
      );
    },
    [
      chatType,
      firstUnreadId,
      invertedMessages,
      onDownloadAttachment,
      onLongPressMessage,
      onPreviewAttachment,
      onRetryFailedMessage,
      onSaveAttachment,
      onToggleReaction,
      onVotePoll,
    ]
  );

  if (isLoading && messages.length === 0) {
    return (
      <View testID="chat-loading-skeleton" style={{ flex: 1, minHeight: 0, overflow: 'hidden', padding: 16, gap: 14, justifyContent: 'flex-end' }}>
        {[false, true, false, true, false].map((mine, idx) => (
          <View
            key={idx}
            style={{
              flexDirection: mine ? 'row-reverse' : 'row',
              alignItems: 'flex-end',
              gap: 8,
            }}
          >
            {chatType === 'group' && !mine && (
              <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surfaceAlt }} />
            )}
            <View
              style={{
                width: idx % 2 === 0 ? '68%' : '54%',
                height: idx === 2 ? 64 : 46,
                borderRadius: 16,
                backgroundColor: colors.surfaceAlt,
              }}
            />
          </View>
        ))}
      </View>
    );
  }

  if (loadError && messages.length === 0) {
    return (
      <View testID="chat-error-state" style={{ flex: 1, minHeight: 0, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }}>
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: 26,
            backgroundColor: colors.surfaceAlt,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <WifiOff size={22} color={colors.danger} />
        </View>
        <Text style={{ fontSize: f(15), fontWeight: '700', color: colors.textPrimary, textAlign: 'center' }}>
          Unable to load messages
        </Text>
        <Text style={{ fontSize: f(13), color: colors.textSecondary, textAlign: 'center', maxWidth: 280 }}>
          {loadError}
        </Text>
        {onRetryLoad ? (
          <Pressable
            onPress={onRetryLoad}
            accessibilityRole="button"
            accessibilityLabel="Retry loading messages"
            style={({ pressed }) => ({
              minHeight: 44,
              paddingHorizontal: 18,
              borderRadius: 12,
              backgroundColor: blueColor,
              opacity: pressed ? 0.85 : 1,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
            })}
          >
            <RefreshCw size={15} color="#FFFFFF" />
            <Text style={{ fontSize: f(13.5), fontWeight: '700', color: '#FFFFFF' }}>
              Retry
            </Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  if (filteredMessages.length === 0) {
    const isSearchEmpty = Boolean(searchQuery.trim());
    const resolvedEmptyTitle = isSearchEmpty
      ? 'No matching messages'
      : emptyTitle ?? (chatType === 'direct' ? 'Start the conversation.' : `No messages in #${channelId} yet`);
    const resolvedEmptySubtitle = isSearchEmpty
      ? 'Try a different keyword or sender name.'
      : emptySubtitle ??
        (chatType === 'direct'
          ? 'Send a study update, ask a doubt, or share notes.'
          : 'Start a focused discussion, share a study resource, or ask a question.');

    return (
      <Pressable
        testID="chat-empty-state"
        accessible={false}
        onPress={() => {
          if (isKeyboardVisible) Keyboard.dismiss();
        }}
        style={{ flex: 1, minHeight: 0, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', padding: 28, gap: 10 }}
      >
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: 26,
            backgroundColor: colors.surfaceAlt,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {isSearchEmpty ? (
            <Search size={22} strokeWidth={1.9} color={colors.textMuted} />
          ) : (
            <MessageCircle size={22} strokeWidth={1.9} color={colors.textMuted} />
          )}
        </View>
        <Text style={{ fontSize: f(15), fontWeight: '700', color: colors.textPrimary, textAlign: 'center' }}>
          {resolvedEmptyTitle}
        </Text>
        <Text style={{ fontSize: f(13), color: colors.textSecondary, textAlign: 'center', maxWidth: 280 }}>
          {resolvedEmptySubtitle}
        </Text>
      </Pressable>
    );
  }

  return (
    <View
      {...(Platform.OS === 'web'
        ? ({ onClick: handleWebContainerClick } as Record<string, unknown>)
        : {})}
      style={{ flex: 1, minHeight: 0, overflow: 'hidden', backgroundColor: 'transparent', zIndex: 10, position: 'relative' }}
    >
      {isOffline && (
        <View
          style={{
            paddingHorizontal: 14,
            paddingVertical: 6,
            backgroundColor: colors.surfaceAlt,
            borderBottomWidth: 1,
            borderBottomColor: borderSubtle,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          <WifiOff size={13} color={warningColor} />
          <Text style={{ fontSize: f(11.5), fontWeight: '600', color: warningColor }}>
            Offline — messages will send when reconnected
          </Text>
        </View>
      )}

      <FlatList
        key={activeListKey}
        ref={resolvedListRef}
        data={invertedMessages}
        inverted
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        style={{ flex: 1, minHeight: 0, backgroundColor: 'transparent' }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        onScroll={handleScroll}
        onLayout={handleListLayout}
        scrollEventThrottle={16}
        onContentSizeChange={handleContentSizeChange}
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.25}
        maintainVisibleContentPosition={
          Platform.OS !== 'web'
            ? { minIndexForVisible: 0, autoscrollToTopThreshold: NEAR_BOTTOM_THRESHOLD_PX }
            : undefined
        }
        initialNumToRender={20}
        maxToRenderPerBatch={15}
        windowSize={9}
        removeClippedSubviews={Platform.OS === 'android'}
        alwaysBounceVertical={false}
        contentContainerStyle={{ paddingTop: 14, paddingBottom: 12 }}
        showsVerticalScrollIndicator={false}
        ListFooterComponent={
          hasMoreOlder && !searchQuery.trim() && onLoadOlder ? (
            <View style={{ alignItems: 'center', paddingVertical: 8 }}>
              <Pressable
                onPress={onLoadOlder}
                disabled={isLoadingOlder}
                accessibilityRole="button"
                accessibilityLabel="Load older messages"
                style={({ pressed }) => ({
                  minHeight: 36,
                  paddingHorizontal: 14,
                  borderRadius: 999,
                  backgroundColor: pressed ? (colors.surfaceInteractive ?? colors.surfaceAlt) : colors.surfaceAlt,
                  borderWidth: 1,
                  borderColor: borderSubtle,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                })}
              >
                {isLoadingOlder ? (
                  <ActivityIndicator size="small" color={blueColor} />
                ) : (
                  <Text style={{ fontSize: f(12), fontWeight: '600', color: blueColor }}>
                    Load older messages
                  </Text>
                )}
              </Pressable>
            </View>
          ) : null
        }
      />

      {showScrollToBottom ? (
        <Pressable
          testID="chat-scroll-to-bottom-btn"
          onPress={() => scrollToLatest(true)}
          accessibilityRole="button"
          accessibilityLabel={
            unseenCount > 0
              ? `Jump to latest messages, ${unseenCount} new`
              : 'Scroll to bottom'
          }
          style={({ pressed }) => ({
            position: 'absolute',
            right: 14,
            bottom: 12,
            minWidth: 40,
            height: 40,
            borderRadius: 20,
            paddingHorizontal: unseenCount > 0 ? 12 : 0,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 5,
            backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
            borderWidth: 1,
            borderColor: isDark ? '#334155' : '#E2E8F0',
            shadowColor: '#0F172A',
            shadowOffset: { width: 0, height: 3 },
            shadowOpacity: 0.16,
            shadowRadius: 8,
            elevation: 5,
            opacity: pressed ? 0.85 : 1,
            zIndex: 25,
          })}
        >
          {unseenCount > 0 ? (
            <View
              style={{
                minWidth: 20,
                height: 20,
                borderRadius: 10,
                paddingHorizontal: 5,
                backgroundColor: blueColor,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontSize: f(11), fontWeight: '700', color: '#FFFFFF' }}>
                {unseenCount > 99 ? '99+' : unseenCount}
              </Text>
            </View>
          ) : null}
          <ChevronDown size={19} color={isDark ? '#E2E8F0' : '#334155'} />
        </Pressable>
      ) : null}
    </View>
  );
});
