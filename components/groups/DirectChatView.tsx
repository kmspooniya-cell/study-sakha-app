import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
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
  Send,
  ShieldAlert,
  Search,
  Smile,
  Trash2,
  X,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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

export function DirectChatView({ friend, onBack, onToast }: DirectChatViewProps) {
  const { colors, f } = useTheme();
  useSSDSTheme();
  const insets = useSafeAreaInsets();
  const { state } = useStore();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<StudyDirectMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<FlatList<StudyDirectMessage> | null>(null);
  const [blocking, setBlocking] = useState(false);
  const [actionMessage, setActionMessage] = useState<StudyDirectMessage | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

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
        if (!cancelled) setError(chatError instanceof Error ? chatError.message : 'Could not open direct chat.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [friend.user_id]);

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
            current.some((message) => message.id === row.id) ? current : [...current, row],
          );
        },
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
            current.map((message) => (message.id === row.id ? row : message)),
          );
        },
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
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [conversationId]);

  useEffect(() => {
    if (messages.length > 0) {
      requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    }
  }, [messages.length]);

  const handleSend = useCallback(async () => {
    const text = input.trim();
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
              : message,
          ),
        );
        setEditingId(null);
        setInput('');
        return;
      }
      const sent = await sendStudyDirectMessage({ conversationId, message: text });
      setMessages((current) =>
        current.some((message) => message.id === sent.id) ? current : [...current, sent],
      );
      setInput('');
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'Could not send direct message.');
    } finally {
      setSending(false);
    }
  }, [conversationId, editingId, input, sending]);

  const runMessageAction = useCallback(async (action: 'copy' | 'edit' | 'delete' | 'pin' | 'unpin' | 'reaction' | 'report') => {
    if (!actionMessage) return;
    try {
      if (action === 'copy') {
        await Clipboard.setStringAsync(actionMessage.deleted_at ? '' : actionMessage.message);
        onToast('Message copied');
      } else if (action === 'edit') {
        setInput(actionMessage.deleted_at ? '' : actionMessage.message);
        setEditingId(actionMessage.id);
      } else if (action === 'delete') {
        await updateStudyDirectMessage(actionMessage.id, 'delete');
        setMessages((current) =>
          current.map((message) =>
            message.id === actionMessage.id
              ? { ...message, deleted_at: new Date().toISOString(), pinned: false }
              : message,
          ),
        );
        onToast('Message deleted');
      } else if (action === 'pin' || action === 'unpin') {
        await updateStudyDirectMessage(actionMessage.id, action);
        setMessages((current) =>
          current.map((message) =>
            message.id === actionMessage.id
              ? { ...message, pinned: action === 'pin' }
              : message,
          ),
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
      setActionMessage(null);
    }
  }, [actionMessage, friend.user_id, onToast]);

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

  const visibleMessages = searchQuery.trim()
    ? messages.filter((message) =>
        message.deleted_at
          ? false
          : message.message.toLowerCase().includes(searchQuery.trim().toLowerCase()),
      )
    : messages;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: colors.bg }}
    >
      <View
        style={{
          paddingTop: insets.top,
          minHeight: 58 + insets.top,
          paddingHorizontal: 8,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
          backgroundColor: colors.surface,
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
            marginTop: 8,
            minHeight: 42,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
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
            style={{ flex: 1, color: colors.textPrimary, fontSize: f(13), paddingVertical: 8 }}
          />
          {searchQuery.length > 0 ? (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8} accessibilityLabel="Clear message search">
              <X size={15} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <ActivityIndicator color={colors.brandPrimary} />
          <Text style={{ color: colors.textSecondary, fontSize: f(13) }}>Loading conversation…</Text>
        </View>
      ) : error ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 }}>
          <Text style={{ color: colors.danger, fontSize: f(13), textAlign: 'center' }}>{error}</Text>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={visibleMessages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 12, gap: 8 }}
          renderItem={({ item }) => {
            const isMine = item.sender_id === state.user?.id;
            return (
              <View style={{ alignItems: isMine ? 'flex-end' : 'flex-start' }}>
                <Pressable
                  onLongPress={() => setActionMessage(item)}
                  disabled={Boolean(item.deleted_at)}
                  style={{
                    maxWidth: '82%',
                    borderRadius: 16,
                    borderTopRightRadius: isMine ? 4 : 16,
                    borderTopLeftRadius: isMine ? 16 : 4,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    backgroundColor: isMine ? colors.selectedSurface : colors.surface,
                    borderWidth: 1,
                    borderColor: isMine ? `${colors.brandPrimary}55` : colors.border,
                  }}
                >
                  <Text style={{ color: colors.textPrimary, fontSize: f(14), lineHeight: f(20) }}>
                    {item.deleted_at ? 'Message deleted' : item.message}
                  </Text>
                  <Text style={{ color: colors.textMuted, fontSize: f(10), marginTop: 4, alignSelf: 'flex-end' }}>
                    {new Date(item.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                  </Text>
                </Pressable>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', paddingVertical: 32 }}>
              <Text style={{ color: colors.textMuted, fontSize: f(12) }}>Start the conversation.</Text>
            </View>
          }
        />
      )}

      <Modal
        transparent
        visible={Boolean(actionMessage)}
        animationType="slide"
        onRequestClose={() => setActionMessage(null)}
      >
        <Pressable
          style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}
          onPress={() => setActionMessage(null)}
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
                <Pressable onPress={() => setActionMessage(null)} hitSlop={8} accessibilityLabel="Close message actions">
                  <X size={19} color={colors.textSecondary} />
                </Pressable>
              </View>
              {[
                { key: 'copy' as const, label: 'Copy', icon: Copy },
                { key: 'reaction' as const, label: 'React 👍', icon: Smile },
                { key: 'pin' as const, label: actionMessage.pinned ? 'Unpin' : 'Pin', icon: Pin, action: actionMessage.pinned ? 'unpin' : 'pin' },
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
              {actionMessage.sender_id === state.user?.id ? (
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

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-end',
          gap: 8,
          paddingHorizontal: 10,
          paddingTop: 8,
          paddingBottom: Math.max(insets.bottom, 8),
          borderTopWidth: 1,
          borderTopColor: colors.border,
          backgroundColor: colors.surface,
        }}
      >
        <View
          style={{
            flex: 1,
            minHeight: 44,
            maxHeight: 116,
            borderRadius: 22,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surfaceAlt,
            paddingHorizontal: 14,
            justifyContent: 'center',
          }}
        >
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder={`Message ${friend.display_name.split(' ')[0]}…`}
            placeholderTextColor={colors.textMuted}
            multiline
            maxLength={2000}
            style={{ maxHeight: 116, color: colors.textPrimary, fontSize: f(14), paddingVertical: 10 }}
          />
        </View>
        <Pressable
          disabled={!input.trim() || !conversationId || sending}
          onPress={() => void handleSend()}
          accessibilityRole="button"
          accessibilityLabel="Send direct message"
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: input.trim() && conversationId ? colors.brandPrimary : colors.surfaceAlt,
            opacity: sending ? 0.7 : 1,
          }}
        >
          {sending ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Send size={18} color={input.trim() && conversationId ? '#FFFFFF' : colors.textFaint} />
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
