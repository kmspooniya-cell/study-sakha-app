import React, { useCallback, useState } from 'react';
import {
  Platform,
  Pressable,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  FileText,
  Image as ImageIcon,
  Lock,
  X,
} from 'lucide-react-native';
import { useTheme } from '../../lib/theme';
import { WhatsAppComposer } from '../chat/WhatsAppComposer';
import type { ChatAttachment, ChatMessageItem } from './types';

const COMMON_EMOJIS = ['👍', '❤️', '🔥', '💡', '👏', '🎯', '📚', '✅', '🙏', '💪', '✍️', '😊'];

export interface GroupChatComposerProps {
  channelName: string;
  lockedWrite: boolean;
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void | Promise<void>;
  sending: boolean;
  keyboardVisible: boolean;
  replyingTo: ChatMessageItem | null;
  onClearReply: () => void;
  editingMessage?: ChatMessageItem | null;
  pendingAttachment: ChatAttachment | null;
  onPickImage: () => void;
  onPickDocument: () => void;
  onClearAttachment: () => void;
}

export const GroupChatComposer = React.memo(function GroupChatComposer({
  channelName,
  lockedWrite,
  value,
  onChangeText,
  onSend,
  sending,
  keyboardVisible,
  replyingTo,
  onClearReply,
  editingMessage,
  pendingAttachment,
  onPickImage,
  onPickDocument,
  onClearAttachment,
}: GroupChatComposerProps) {
  const { colors, f } = useTheme();
  const insets = useSafeAreaInsets();
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showEmojiTray, setShowEmojiTray] = useState(false);

  const handleInsertEmoji = useCallback(
    (emoji: string) => {
      onChangeText(`${value}${emoji}`);
    },
    [onChangeText, value]
  );

  if (lockedWrite) {
    return (
      <View
        testID="chat-readonly-banner"
        style={{
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: Math.max(insets.bottom, 12),
          borderTopWidth: 1,
          borderTopColor: colors.borderSubtle,
          backgroundColor: colors.surface,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
        }}
      >
        <Lock size={15} color={colors.textMuted} />
        <Text style={{ fontSize: f(12.5), fontWeight: '600', color: colors.textMuted }}>
          Only Admins & Mentors can post in #{channelName}
        </Text>
      </View>
    );
  }

  return (
    <View
      testID="group-chat-composer"
      style={{
        borderTopWidth: 1,
        borderTopColor: colors.borderSubtle,
        backgroundColor: colors.surface,
        paddingBottom: keyboardVisible ? 6 : Math.max(insets.bottom, 8),
      }}
    >
      {editingMessage && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            paddingHorizontal: 14,
            paddingVertical: 8,
            backgroundColor: colors.selectedSurface,
            borderBottomWidth: 1,
            borderBottomColor: colors.borderSubtle,
          }}
        >
          <View style={{ width: 3, height: 28, borderRadius: 2, backgroundColor: colors.warning }} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: f(11.5), fontWeight: '700', color: colors.warning }}>
              Editing message
            </Text>
            <Text numberOfLines={1} style={{ fontSize: f(12), color: colors.textSecondary }}>
              {editingMessage.text}
            </Text>
          </View>
          <Pressable
            onPress={onClearReply}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Cancel edit"
            style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}
          >
            <X size={16} color={colors.textSecondary} />
          </Pressable>
        </View>
      )}

      {/* Reply Preview */}
      {replyingTo && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            paddingHorizontal: 14,
            paddingVertical: 8,
            backgroundColor: colors.selectedSurface,
            borderBottomWidth: 1,
            borderBottomColor: colors.borderSubtle,
          }}
        >
          <View style={{ width: 3, height: 28, borderRadius: 2, backgroundColor: colors.blue }} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontSize: f(11.5), fontWeight: '700', color: colors.blue }}>
              Replying to {replyingTo.sender.replace(' (You)', '')}
            </Text>
            <Text numberOfLines={1} style={{ fontSize: f(12), color: colors.textSecondary }}>
              {replyingTo.text}
            </Text>
          </View>
          <Pressable
            onPress={onClearReply}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Cancel reply"
            style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}
          >
            <X size={16} color={colors.textSecondary} />
          </Pressable>
        </View>
      )}

      {/* Pending Attachment Preview */}
      {pendingAttachment && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            marginHorizontal: 12,
            marginTop: 8,
            paddingHorizontal: 10,
            paddingVertical: 7,
            borderRadius: 12,
            backgroundColor: colors.surfaceAlt,
            borderWidth: 1,
            borderColor: colors.borderSubtle,
          }}
        >
          {pendingAttachment.kind === 'image' ? (
            <ImageIcon size={16} color={colors.blue} />
          ) : (
            <FileText size={16} color={colors.blue} />
          )}
          <Text numberOfLines={1} style={{ flex: 1, fontSize: f(12.5), fontWeight: '600', color: colors.textPrimary }}>
            {pendingAttachment.name}
          </Text>
          <Text style={{ fontSize: f(11), color: colors.textMuted }}>
            {pendingAttachment.size}
          </Text>
          <Pressable
            onPress={onClearAttachment}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Remove attachment"
            style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}
          >
            <X size={15} color={colors.textSecondary} />
          </Pressable>
        </View>
      )}

      {/* Attachment Source Bar */}
      {showAttachMenu && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            paddingHorizontal: 14,
            paddingVertical: 8,
            borderBottomWidth: 1,
            borderBottomColor: colors.borderSubtle,
            backgroundColor: colors.surfaceAlt,
          }}
        >
          <Pressable
            onPress={() => {
              setShowAttachMenu(false);
              onPickImage();
            }}
            accessibilityRole="button"
            accessibilityLabel="Attach photo or image"
            style={({ pressed }) => ({
              minHeight: 38,
              paddingHorizontal: 12,
              borderRadius: 10,
              backgroundColor: pressed ? colors.surfaceInteractive : colors.surface,
              borderWidth: 1,
              borderColor: colors.borderSubtle,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            })}
          >
            <ImageIcon size={16} color={colors.blue} />
            <Text style={{ fontSize: f(12.5), fontWeight: '600', color: colors.textPrimary }}>
              Photo
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setShowAttachMenu(false);
              onPickDocument();
            }}
            accessibilityRole="button"
            accessibilityLabel="Attach document or PDF"
            style={({ pressed }) => ({
              minHeight: 38,
              paddingHorizontal: 12,
              borderRadius: 10,
              backgroundColor: pressed ? colors.surfaceInteractive : colors.surface,
              borderWidth: 1,
              borderColor: colors.borderSubtle,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
            })}
          >
            <FileText size={16} color={colors.blue} />
            <Text style={{ fontSize: f(12.5), fontWeight: '600', color: colors.textPrimary }}>
              Document / PDF
            </Text>
          </Pressable>
        </View>
      )}

      {/* Compact Emoji Tray */}
      {showEmojiTray && (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderBottomWidth: 1,
            borderBottomColor: colors.borderSubtle,
            backgroundColor: colors.surfaceAlt,
          }}
        >
          {COMMON_EMOJIS.map((emoji) => (
            <Pressable
              key={emoji}
              onPress={() => handleInsertEmoji(emoji)}
              accessibilityRole="button"
              accessibilityLabel={`Insert ${emoji}`}
              style={({ pressed }) => ({
                width: 38,
                height: 38,
                borderRadius: 10,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: pressed ? colors.surfaceInteractive : 'transparent',
              })}
            >
              <Text style={{ fontSize: 20 }}>{emoji}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <WhatsAppComposer
        value={value}
        onTextChange={onChangeText}
        onSendMessage={() => onSend()}
        onAttachPress={() => {
          setShowEmojiTray(false);
          setShowAttachMenu((open) => !open);
        }}
        onCameraPress={() => {
          setShowEmojiTray(false);
          setShowAttachMenu(false);
          onPickImage();
        }}
        onEmojiPress={() => {
          setShowAttachMenu(false);
          setShowEmojiTray((open) => !open);
        }}
        emojiActive={showEmojiTray}
        attachmentActive={showAttachMenu}
        placeholder={`Message #${channelName}…`}
        primaryColor={colors.blue}
        disabled={lockedWrite}
        sending={sending}
        hasPendingContent={Boolean(pendingAttachment)}
        maxLength={2000}
        submitOnEnter={Platform.OS === 'web'}
        sendAccessibilityLabel="Send message"
        testID="group-chat-send-btn"
      />
    </View>
  );
});
