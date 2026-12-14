import React from 'react';
import { Platform, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Lock } from 'lucide-react-native';
import { useTheme } from '../../lib/theme';
import { ChatComposer, type ReplyPreviewData } from './ChatComposer';
import type { ChatAttachment, ChatMessageItem } from './types';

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
  onSendVoiceNote?: (audioUri: string, durationSec: number) => void | Promise<void>;
  onPressCreateQuiz?: () => void;
  onPressStudyInvite?: () => void;
  onPressGoalUpdate?: () => void;
  onVoiceError?: (message: string) => void;
  onScrollToBottom?: () => void;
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
  onSendVoiceNote,
  onPressCreateQuiz,
  onPressStudyInvite,
  onPressGoalUpdate,
  onVoiceError,
  onScrollToBottom,
}: GroupChatComposerProps) {
  const { colors, scheme, f } = useTheme();
  const isDark = scheme === 'dark';
  const insets = useSafeAreaInsets();

  if (lockedWrite) {
    return (
      <View
        testID="chat-readonly-banner"
        style={{
          width: '100%',
          flexShrink: 0,
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom:
            Platform.OS === 'web'
              ? ('max(12px, env(safe-area-inset-bottom))' as unknown as number)
              : Math.max(insets.bottom, 12),
          borderTopWidth: 1,
          borderTopColor: isDark ? '#334155' : '#E2E8F0',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          position: 'relative',
          zIndex: 20,
        }}
      >
        <LinearGradient
          pointerEvents="none"
          colors={
            isDark
              ? ['rgba(15, 23, 42, 0.88)', 'rgba(15, 23, 42, 0.96)']
              : ['rgba(255, 255, 255, 0.88)', 'rgba(255, 255, 255, 0.96)']
          }
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
        />
        <Lock size={15} color={colors.textMuted} />
        <Text style={{ fontSize: f(12.5), fontWeight: '600', color: colors.textMuted }}>
          Only Admins & Mentors can post in #{channelName}
        </Text>
      </View>
    );
  }

  const replyData: ReplyPreviewData | null = replyingTo
    ? {
        id: replyingTo.id,
        senderName: replyingTo.sender.replace(' (You)', ''),
        text: replyingTo.text,
      }
    : null;

  const editingData: ReplyPreviewData | null = editingMessage
    ? {
        id: editingMessage.id,
        senderName: editingMessage.sender.replace(' (You)', ''),
        text: editingMessage.text,
      }
    : null;

  return (
    <ChatComposer
      chatType="group"
      channelName={channelName}
      value={value}
      onChangeText={onChangeText}
      replyTo={replyData}
      onCancelReply={onClearReply}
      editingPreview={editingData}
      onCancelEdit={onClearReply}
      pendingAttachment={pendingAttachment}
      onClearAttachment={onClearAttachment}
      onSendMessage={() => onSend()}
      onSendVoiceNote={onSendVoiceNote}
      onPressCamera={onPickImage}
      onPressAttachPdf={onPickDocument}
      onPressCreateQuiz={onPressCreateQuiz}
      onPressStudyInvite={onPressStudyInvite}
      onPressGoalUpdate={onPressGoalUpdate}
      onVoiceError={onVoiceError}
      onScrollToBottom={onScrollToBottom}
      isKeyboardVisible={keyboardVisible}
      sending={sending}
      sendButtonTestID="group-chat-send-btn"
    />
  );
});
