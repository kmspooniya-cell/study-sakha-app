import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import {
  ChevronLeft,
  Copy,
  Flag,
  Pencil,
  Pin,
  Reply,
  ShieldAlert,
  Search,
  Smile,
  Trash2,
  X,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChatBackground } from './ChatBackground';
import { ChatComposer, type ReplyPreviewData } from './ChatComposer';
import { ChatKeyboardShell } from './ChatKeyboardShell';
import { ChatMessageList } from './ChatMessageList';
import { useChatWallpaperSettings } from './chatWallpaper';
import { useChatKeyboard } from './useChatKeyboard';
import type { ChatAttachment, ChatMessageItem, ChatMessageReaction } from './types';
import { useTheme } from '../../lib/theme';
import { useSSDSTheme, SSDSAvatar } from '../../lib/ssds';
import { supabase } from '../../lib/supabase';
import { useStore } from '../../lib/store';
import {
  blockStudyUser,
  getStudyDirectConversation,
  getStudyDirectMessages,
  reportStudyChat,
  sendStudyDirectMessage,
  toggleStudyDirectReaction,
  updateStudyDirectMessage,
  type StudyDirectMessage,
  type StudyFriendRecord,
} from '../../lib/studyFriends';

export type DirectChatViewProps = {
  friend: StudyFriendRecord;
  onBack: () => void;
  onToast: (message: string) => void;
};

function initialsForName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function parseAttachment(raw: unknown): ChatAttachment | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const candidate = raw as Partial<ChatAttachment>;
  if (typeof candidate.name !== 'string' || !candidate.name.trim()) return undefined;
  return {
    name: candidate.name,
    size: typeof candidate.size === 'string' ? candidate.size : 'File',
    pages: typeof candidate.pages === 'number' ? candidate.pages : undefined,
    uri: typeof candidate.uri === 'string' ? candidate.uri : undefined,
    mimeType: typeof candidate.mimeType === 'string' ? candidate.mimeType : undefined,
    kind: candidate.kind === 'image' || candidate.kind === 'document' ? candidate.kind : undefined,
  };
}

function mapReactions(
  raw: Record<string, string[]> | undefined,
  myUserId?: string
): ChatMessageReaction[] {
  if (!raw || typeof raw !== 'object') return [];
  return Object.entries(raw)
    .filter(([, userIds]) => Array.isArray(userIds) && userIds.length > 0)
    .map(([emoji, userIds]) => ({
      emoji,
      count: userIds.length,
      reacted: Boolean(myUserId && userIds.includes(myUserId)),
    }));
}

export function DirectChatView({ friend, onBack, onToast }: DirectChatViewProps) {
  const { colors, scheme, f, reduceMotion } = useTheme();
  const isDark = scheme === 'dark';
  useSSDSTheme();
  const insets = useSafeAreaInsets();
  const { state } = useStore();
  const myUserId = state.user?.id;
  const myDisplayName = state.user?.name?.trim() || 'You';

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<StudyDirectMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const listRef = useRef<FlatList<ChatMessageItem> | null>(null);
  const [blocking, setBlocking] = useState(false);
  const [actionMessageId, setActionMessageId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [replyToMessageId, setReplyToMessageId] = useState<string | null>(null);
  const [pendingAttachment, setPendingAttachment] = useState<ChatAttachment | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const { wallpaperSettings } = useChatWallpaperSettings();
  const keyboardState = useChatKeyboard({
    enabled: true,
    reduceMotion,
  });
  const { isKeyboardVisible } = keyboardState;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const id = await getStudyDirectConversation(friend.user_id);
        if (cancelled) return;
        setConversationId(id);
        const history = await getStudyDirectMessages(id);
        if (!cancelled) setMessages(history);
      } catch (chatError) {
        if (!cancelled) {
          setError(chatError instanceof Error ? chatError.message : 'Could not open direct chat.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [friend.user_id, reloadNonce]);

  useEffect(() => {
    if (!conversationId) return;
    const channel = supabase
      .channel(`study-direct:${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'study_direct_messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const row = payload.new as StudyDirectMessage;
          setMessages((current) =>
            current.some((message) => message.id === row.id) ? current : [...current, row]
          );
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'study_direct_messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const row = payload.new as StudyDirectMessage;
          setMessages((current) =>
            current.map((message) => (message.id === row.id ? row : message))
          );
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'study_direct_messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const oldRow = payload.old as Partial<StudyDirectMessage>;
          if (oldRow.id) {
            setMessages((current) => current.filter((message) => message.id !== oldRow.id));
          }
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [conversationId]);

  const messagesById = useMemo(() => {
    const map = new Map<string, StudyDirectMessage>();
    for (const msg of messages) {
      map.set(msg.id, msg);
    }
    return map;
  }, [messages]);

  const chatItems: ChatMessageItem[] = useMemo(() => {
    const friendInitials = initialsForName(friend.display_name);
    const myInitials = initialsForName(myDisplayName);
    return messages.map((msg) => {
      const isMine = msg.sender_id === myUserId;
      const replyTarget = msg.reply_to_id ? messagesById.get(msg.reply_to_id) : undefined;
      const createdDate = new Date(msg.created_at);
      const timeLabel = Number.isNaN(createdDate.getTime())
        ? ''
        : createdDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

      return {
        id: msg.id,
        createdAt: msg.created_at,
        sender: isMine ? `${myDisplayName} (You)` : friend.display_name,
        initials: isMine ? myInitials : friendInitials,
        role: 'Member',
        time: timeLabel,
        pinned: msg.pinned,
        edited: Boolean(msg.edited_at),
        status: 'sent',
        replyTo: replyTarget
          ? {
              id: replyTarget.id,
              sender:
                replyTarget.sender_id === myUserId ? 'You' : friend.display_name,
              text: replyTarget.deleted_at ? 'Message deleted' : replyTarget.message,
            }
          : undefined,
        text: msg.deleted_at ? 'Message deleted' : msg.message,
        attachment: msg.deleted_at ? undefined : parseAttachment(msg.attachment),
        reactions: mapReactions(msg.reactions, myUserId),
        replies: 0,
      };
    });
  }, [friend.display_name, messages, messagesById, myDisplayName, myUserId]);

  const actionMessage = useMemo(
    () => (actionMessageId ? messagesById.get(actionMessageId) ?? null : null),
    [actionMessageId, messagesById]
  );

  const replyPreview: ReplyPreviewData | null = useMemo(() => {
    if (!replyToMessageId) return null;
    const target = messagesById.get(replyToMessageId);
    if (!target) return null;
    return {
      id: target.id,
      senderName: target.sender_id === myUserId ? 'You' : friend.display_name,
      text: target.deleted_at ? 'Message deleted' : target.message,
    };
  }, [friend.display_name, messagesById, myUserId, replyToMessageId]);

  const editingPreview: ReplyPreviewData | null = useMemo(() => {
    if (!editingId) return null;
    const target = messagesById.get(editingId);
    if (!target) return null;
    return {
      id: target.id,
      senderName: target.sender_id === myUserId ? 'You' : friend.display_name,
      text: target.deleted_at ? 'Message deleted' : target.message,
    };
  }, [editingId, friend.display_name, messagesById, myUserId]);

  const handleSend = useCallback(
    async (submittedText?: string) => {
      const rawText = typeof submittedText === 'string' ? submittedText : input;
      const text = rawText.trim() || (pendingAttachment ? `Shared ${pendingAttachment.name}` : '');
      if (!conversationId || !text || sending) return;
      setSending(true);
      setError(null);
      try {
        if (editingId) {
          await updateStudyDirectMessage(editingId, 'edit', text);
          setMessages((current) =>
            current.map((message) =>
              message.id === editingId
                ? { ...message, message: text, edited_at: new Date().toISOString() }
                : message
            )
          );
          setEditingId(null);
          setInput('');
          return;
        }
        const attachmentPayload = pendingAttachment
          ? {
              name: pendingAttachment.name,
              size: pendingAttachment.size,
              kind: pendingAttachment.kind,
              mimeType: pendingAttachment.mimeType,
            }
          : undefined;
        const sent = await sendStudyDirectMessage({
          conversationId,
          message: text,
          ...(attachmentPayload ? { attachment: attachmentPayload } : {}),
          ...(replyToMessageId ? { replyToId: replyToMessageId } : {}),
        });
        setMessages((current) =>
          current.some((message) => message.id === sent.id) ? current : [...current, sent]
        );
        setInput('');
        setPendingAttachment(null);
        setReplyToMessageId(null);
      } catch (sendError) {
        setError(sendError instanceof Error ? sendError.message : 'Could not send direct message.');
      } finally {
        setSending(false);
      }
    },
    [conversationId, editingId, input, pendingAttachment, replyToMessageId, sending]
  );

  const handleSendVoiceNote = useCallback(
    async (audioUri: string, durationSec: number) => {
      if (!conversationId || sending) return;
      const mins = Math.floor(durationSec / 60);
      const secs = durationSec % 60;
      const durationLabel = `${mins}:${secs < 10 ? '0' : ''}${secs}`;
      const voiceText = `🎙️ Voice note (${durationLabel})`;
      setSending(true);
      try {
        const sent = await sendStudyDirectMessage({
          conversationId,
          message: voiceText,
          attachment: {
            name: `Voice_Note_${durationLabel.replace(':', 'm')}s.m4a`,
            size: `${durationSec}s audio`,
            uri: audioUri,
            mimeType: 'audio/m4a',
            kind: 'document',
          },
          ...(replyToMessageId ? { replyToId: replyToMessageId } : {}),
        });
        setMessages((current) =>
          current.some((message) => message.id === sent.id) ? current : [...current, sent]
        );
        setReplyToMessageId(null);
      } catch (voiceError) {
        onToast(voiceError instanceof Error ? voiceError.message : 'Could not send voice note.');
      } finally {
        setSending(false);
      }
    },
    [conversationId, onToast, replyToMessageId, sending]
  );

  const handlePickImage = useCallback(async () => {
    try {
      // Lazy require keeps unit tests without native image picker mocks safe.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const ImagePicker = require('expo-image-picker') as typeof import('expo-image-picker');
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const sizeBytes = asset.fileSize ?? 0;
      const sizeLabel =
        sizeBytes > 0
          ? sizeBytes > 1048576
            ? `${(sizeBytes / 1048576).toFixed(1)} MB`
            : `${Math.max(1, Math.round(sizeBytes / 1024))} KB`
          : 'Image';
      setPendingAttachment({
        name: asset.fileName || `photo-${Date.now()}.jpg`,
        size: sizeLabel,
        uri: asset.uri,
        mimeType: asset.mimeType ?? 'image/jpeg',
        kind: 'image',
      });
    } catch (pickerError) {
      onToast(pickerError instanceof Error ? pickerError.message : 'Could not open photo library.');
    }
  }, [onToast]);

  const handlePickDocument = useCallback(async () => {
    try {
      // Lazy require keeps unit tests without native document picker mocks safe.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const DocumentPicker = require('expo-document-picker') as typeof import('expo-document-picker');
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          '*/*',
        ],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const sizeBytes = asset.size ?? 0;
      const sizeLabel =
        sizeBytes > 0
          ? sizeBytes > 1048576
            ? `${(sizeBytes / 1048576).toFixed(1)} MB`
            : `${Math.max(1, Math.round(sizeBytes / 1024))} KB`
          : 'File';
      setPendingAttachment({
        name: asset.name || 'Document.pdf',
        size: sizeLabel,
        uri: asset.uri,
        mimeType: asset.mimeType ?? 'application/pdf',
        kind: 'document',
      });
    } catch (docError) {
      onToast(docError instanceof Error ? docError.message : 'Could not open document picker.');
    }
  }, [onToast]);

  const handleToggleReaction = useCallback(
    (msgId: string, reactionIndex: number) => {
      const targetMsg = chatItems.find((item) => item.id === msgId);
      const emoji = targetMsg?.reactions[reactionIndex]?.emoji;
      if (!emoji) return;
      void toggleStudyDirectReaction(msgId, emoji).catch((reactionError) => {
        onToast(
          reactionError instanceof Error ? reactionError.message : 'Could not update reaction.'
        );
      });
    },
    [chatItems, onToast]
  );

  const runMessageAction = useCallback(
    async (action: 'reply' | 'copy' | 'edit' | 'delete' | 'pin' | 'unpin' | 'reaction' | 'report') => {
      if (!actionMessage) return;
      try {
        if (action === 'reply') {
          setEditingId(null);
          setReplyToMessageId(actionMessage.id);
        } else if (action === 'copy') {
          await Clipboard.setStringAsync(actionMessage.deleted_at ? '' : actionMessage.message);
          onToast('Message copied');
        } else if (action === 'edit') {
          setReplyToMessageId(null);
          setInput(actionMessage.deleted_at ? '' : actionMessage.message);
          setEditingId(actionMessage.id);
        } else if (action === 'delete') {
          await updateStudyDirectMessage(actionMessage.id, 'delete');
          setMessages((current) =>
            current.map((message) =>
              message.id === actionMessage.id
                ? { ...message, deleted_at: new Date().toISOString(), pinned: false }
                : message
            )
          );
          onToast('Message deleted');
        } else if (action === 'pin' || action === 'unpin') {
          await updateStudyDirectMessage(actionMessage.id, action);
          setMessages((current) =>
            current.map((message) =>
              message.id === actionMessage.id
                ? { ...message, pinned: action === 'pin' }
                : message
            )
          );
          onToast(action === 'pin' ? 'Message pinned' : 'Message unpinned');
        } else if (action === 'reaction') {
          await toggleStudyDirectReaction(actionMessage.id, '👍');
        } else if (action === 'report') {
          await reportStudyChat({
            context: 'direct',
            reason: 'Unsafe behavior',
            targetUserId: friend.user_id,
            messageId: actionMessage.id,
          });
          onToast('Report submitted');
        }
      } catch (actionError) {
        onToast(actionError instanceof Error ? actionError.message : 'Could not update the message.');
      } finally {
        setActionMessageId(null);
      }
    },
    [actionMessage, friend.user_id, onToast]
  );

  const handleBlock = useCallback(async () => {
    setBlocking(true);
    try {
      await blockStudyUser(friend.user_id);
      onToast(`Blocked ${friend.display_name}`);
      onBack();
    } catch (blockError) {
      onToast(blockError instanceof Error ? blockError.message : 'Could not block this user.');
    } finally {
      setBlocking(false);
    }
  }, [friend.display_name, friend.user_id, onBack, onToast]);

  const borderSubtle = colors.borderSubtle ?? colors.border;

  const headerNode = (
    <View
      style={{
        paddingTop:
          Platform.OS === 'web'
            ? ('env(safe-area-inset-top)' as unknown as number)
            : insets.top,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: borderSubtle,
      }}
    >
      <View
        style={{
          minHeight: 58,
          paddingHorizontal: 8,
          paddingVertical: 6,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back to Friends"
          style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}
        >
          <ChevronLeft size={22} color={colors.textPrimary} />
        </Pressable>
        <SSDSAvatar name={friend.display_name} size={38} variant="primary" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ color: colors.textPrimary, fontSize: f(15), fontWeight: '800' }}>
            {friend.display_name}
          </Text>
          <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: f(11.5), marginTop: 2 }}>
            {friend.exam_id ?? 'Study Sakha learner'}
          </Text>
        </View>
        <Pressable
          onPress={() => setSearchOpen((open) => !open)}
          accessibilityRole="button"
          accessibilityLabel="Search direct messages"
          style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}
        >
          <Search size={19} color={colors.textSecondary} />
        </Pressable>
        <Pressable
          disabled={blocking}
          onPress={() => void handleBlock()}
          accessibilityRole="button"
          accessibilityLabel={`Block ${friend.display_name}`}
          style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}
        >
          <ShieldAlert size={19} color={colors.danger} />
        </Pressable>
      </View>

      {searchOpen ? (
        <View
          style={{
            marginHorizontal: 10,
            marginBottom: 8,
            minHeight: 40,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: borderSubtle,
            backgroundColor: colors.surfaceAlt,
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 12,
            gap: 8,
          }}
        >
          <Search size={16} color={colors.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search messages"
            placeholderTextColor={colors.textMuted}
            style={{ flex: 1, color: colors.textPrimary, fontSize: f(13), paddingVertical: 6 }}
          />
          {searchQuery.length > 0 ? (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8} accessibilityLabel="Clear message search">
              <X size={15} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  const composerNode = (
    <ChatComposer
      chatType="direct"
      value={input}
      onChangeText={setInput}
      placeholder={`Message ${friend.display_name.split(' ')[0]}…`}
      replyTo={replyPreview}
      onCancelReply={() => setReplyToMessageId(null)}
      editingPreview={editingPreview}
      onCancelEdit={() => {
        setEditingId(null);
        setInput('');
      }}
      pendingAttachment={pendingAttachment}
      onClearAttachment={() => setPendingAttachment(null)}
      onSendMessage={(text) => handleSend(text)}
      onSendVoiceNote={handleSendVoiceNote}
      onPressCamera={() => {
        void handlePickImage();
      }}
      onPressAttachPdf={() => {
        void handlePickDocument();
      }}
      onVoiceError={onToast}
      onScrollToBottom={() => {
        requestAnimationFrame(() =>
          listRef.current?.scrollToOffset({ offset: 0, animated: true })
        );
      }}
      isKeyboardVisible={isKeyboardVisible}
      sending={sending}
      disabled={loading && !conversationId}
      sendButtonTestID="direct-chat-send-btn"
      sendAccessibilityLabel="Send direct message"
    />
  );

  const actionModalOverlay = (
    <Modal
      transparent
      visible={Boolean(actionMessage)}
      animationType="slide"
      onRequestClose={() => setActionMessageId(null)}
    >
      <Pressable
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}
        onPress={() => setActionMessageId(null)}
      >
        {actionMessage ? (
          <View
            style={{
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              backgroundColor: colors.surface,
              paddingHorizontal: 16,
              paddingTop: 12,
              paddingBottom: Math.max(insets.bottom, 12),
              gap: 6,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
              <Text style={{ color: colors.textPrimary, fontSize: f(15), fontWeight: '800' }}>Message actions</Text>
              <Pressable onPress={() => setActionMessageId(null)} hitSlop={8} accessibilityLabel="Close message actions">
                <X size={19} color={colors.textSecondary} />
              </Pressable>
            </View>
            {[
              { key: 'reply' as const, label: 'Reply', icon: Reply },
              { key: 'copy' as const, label: 'Copy', icon: Copy },
              { key: 'reaction' as const, label: 'React 👍', icon: Smile },
              {
                key: 'pin' as const,
                label: actionMessage.pinned ? 'Unpin' : 'Pin',
                icon: Pin,
                action: actionMessage.pinned ? ('unpin' as const) : ('pin' as const),
              },
            ].map((entry) => (
              <Pressable
                key={entry.key}
                onPress={() => void runMessageAction(entry.action ?? entry.key)}
                style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}
              >
                <entry.icon size={18} color={colors.textSecondary} />
                <Text style={{ color: colors.textPrimary, fontSize: f(14), fontWeight: '600' }}>{entry.label}</Text>
              </Pressable>
            ))}
            {actionMessage.sender_id === myUserId ? (
              <>
                <Pressable
                  onPress={() => void runMessageAction('edit')}
                  style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}
                >
                  <Pencil size={18} color={colors.textSecondary} />
                  <Text style={{ color: colors.textPrimary, fontSize: f(14), fontWeight: '600' }}>Edit</Text>
                </Pressable>
                <Pressable
                  onPress={() => void runMessageAction('delete')}
                  style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}
                >
                  <Trash2 size={18} color={colors.danger} />
                  <Text style={{ color: colors.danger, fontSize: f(14), fontWeight: '700' }}>Delete</Text>
                </Pressable>
              </>
            ) : (
              <Pressable
                onPress={() => void runMessageAction('report')}
                style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}
              >
                <Flag size={18} color={colors.danger} />
                <Text style={{ color: colors.danger, fontSize: f(14), fontWeight: '700' }}>Report</Text>
              </Pressable>
            )}
          </View>
        ) : null}
      </Pressable>
    </Modal>
  );

  return (
    <ChatKeyboardShell
      testID="direct-chat-root"
      bodyTestID="direct-chat-canvas-wrapper"
      backgroundColor={colors.bg}
      keyboardState={keyboardState}
      header={headerNode}
      composer={composerNode}
      overlays={actionModalOverlay}
    >
      <ChatBackground settings={wallpaperSettings} isDark={isDark} />

      <ChatMessageList
        listRef={listRef}
        chatType="direct"
        channelId={`dm-${friend.user_id}`}
        listKey={conversationId ?? `dm-${friend.user_id}`}
        messages={chatItems}
        isLoading={loading}
        loadError={error}
        searchQuery={searchQuery}
        isKeyboardVisible={isKeyboardVisible}
        emptyTitle="Start the conversation."
        onRetryLoad={() => {
          setLoading(true);
          setError(null);
          setReloadNonce((n) => n + 1);
        }}
        onLongPressMessage={(item) => {
          const target = messagesById.get(item.id);
          if (target && !target.deleted_at) {
            setActionMessageId(target.id);
          }
        }}
        onToggleReaction={handleToggleReaction}
        onPreviewAttachment={(item) =>
          onToast(`Previewing ${item.attachment?.name ?? 'attachment'}`)
        }
      />
    </ChatKeyboardShell>
  );
}
