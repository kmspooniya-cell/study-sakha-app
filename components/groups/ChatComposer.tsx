import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  LayoutAnimation,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TextInputKeyPressEventData,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Camera,
  FileText,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Send,
  Smile,
  X,
} from 'lucide-react-native';
import { useTheme } from '../../lib/theme';
import { ReplyPreviewBar, type ReplyPreviewData } from './ReplyPreviewBar';
import { QuickEmojiTray } from './QuickEmojiTray';
import { VoiceRecordingBar } from './VoiceRecordingBar';
import { StudyAttachmentSheet } from './StudyAttachmentSheet';
import { useVoiceRecorder } from './useVoiceRecorder';
import type { ChatAttachment } from './types';

export type { ReplyPreviewData } from './ReplyPreviewBar';

export interface ChatComposerProps {
  chatType?: 'group' | 'direct';
  channelName?: string;
  placeholder?: string;
  replyTo?: ReplyPreviewData | null;
  onCancelReply?: () => void;
  onSendMessage: (text: string, replyTo?: ReplyPreviewData | null) => void | Promise<void>;
  onSendVoiceNote?: (audioUri: string, durationSec: number) => void | Promise<void>;
  onPressCamera?: () => void;
  onPressAttachPdf?: () => void;
  onPressCreateQuiz?: () => void;
  onPressStudyInvite?: () => void;
  onPressGoalUpdate?: () => void;
  isKeyboardVisible: boolean;
  // Optional controlled integration props (used for draft persistence, edits, and attachment chips)
  value?: string;
  onChangeText?: (text: string) => void;
  editingPreview?: ReplyPreviewData | null;
  onCancelEdit?: () => void;
  pendingAttachment?: ChatAttachment | null;
  onClearAttachment?: () => void;
  sending?: boolean;
  disabled?: boolean;
  onVoiceError?: (message: string) => void;
  onScrollToBottom?: () => void;
  sendButtonTestID?: string;
  sendAccessibilityLabel?: string;
}

export const ChatComposer = React.memo(function ChatComposer({
  chatType = 'group',
  channelName = 'general-chat',
  placeholder,
  replyTo = null,
  onCancelReply,
  onSendMessage,
  onSendVoiceNote,
  onPressCamera,
  onPressAttachPdf,
  onPressCreateQuiz,
  onPressStudyInvite,
  onPressGoalUpdate,
  isKeyboardVisible,
  value,
  onChangeText,
  editingPreview = null,
  onCancelEdit,
  pendingAttachment = null,
  onClearAttachment,
  sending = false,
  disabled = false,
  onVoiceError,
  onScrollToBottom,
  sendButtonTestID = 'group-chat-send-btn',
  sendAccessibilityLabel = 'Send message',
}: ChatComposerProps) {
  const { scheme, f, reduceMotion } = useTheme();
  const isDark = scheme === 'dark';
  const insets = useSafeAreaInsets();

  // Use >= 16px on Web so mobile Safari/Chrome never auto-zooms the visual viewport on input focus.
  const fontSize = Platform.OS === 'web' ? Math.max(16, f(15)) : f(15);
  const lineHeight = Math.round(fontSize * 1.33);
  const minInputHeight = Math.max(38, lineHeight + 18);
  const maxInputHeight = Math.max(112, lineHeight * 5 + 12);

  const [internalText, setInternalText] = useState('');
  const isControlled = typeof value === 'string';
  const text = isControlled ? value : internalText;

  const setText = useCallback(
    (next: string) => {
      if (!isControlled) {
        setInternalText(next);
      }
      onChangeText?.(next);
    },
    [isControlled, onChangeText]
  );

  const [inputHeight, setInputHeight] = useState(minInputHeight);
  const [isFocused, setIsFocused] = useState(false);
  const [showEmojiTray, setShowEmojiTray] = useState(false);
  const [showAttachmentSheet, setShowAttachmentSheet] = useState(false);
  const inputRef = useRef<TextInput | null>(null);
  const sendingRef = useRef(false);

  const hasText = text.trim().length > 0;
  const canSend = hasText || Boolean(pendingAttachment);

  const voiceRecorder = useVoiceRecorder(onVoiceError);

  useEffect(() => {
    if (!text) {
      setInputHeight(minInputHeight);
    }
  }, [minInputHeight, text]);

  const animateDrawerTransition = useCallback(() => {
    if (!reduceMotion && Platform.OS !== 'web' && typeof LayoutAnimation?.configureNext === 'function') {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
  }, [reduceMotion]);

  const handleSend = useCallback(async () => {
    if (!canSend || disabled || sending || sendingRef.current) return;
    sendingRef.current = true;
    const trimmed = text.trim();
    const activeReply = replyTo;
    try {
      await onSendMessage(trimmed, activeReply);
      if (!isControlled) {
        setInternalText('');
      }
      setInputHeight(minInputHeight);
      setShowEmojiTray(false);
      onScrollToBottom?.();
    } finally {
      sendingRef.current = false;
    }
  }, [
    canSend,
    disabled,
    isControlled,
    minInputHeight,
    onScrollToBottom,
    onSendMessage,
    replyTo,
    sending,
    text,
  ]);

  const handleActionPress = useCallback(() => {
    if (canSend) {
      void handleSend();
    } else if (!disabled) {
      animateDrawerTransition();
      setShowEmojiTray(false);
      setShowAttachmentSheet(false);
      void voiceRecorder.startRecording();
    }
  }, [animateDrawerTransition, canSend, disabled, handleSend, voiceRecorder]);

  const handleSendVoiceNote = useCallback(async () => {
    const recorded = await voiceRecorder.stopRecording();
    if (!recorded) return;
    await onSendVoiceNote?.(recorded.uri, recorded.durationSec);
    onScrollToBottom?.();
  }, [onScrollToBottom, onSendVoiceNote, voiceRecorder]);

  const handleSelectEmoji = useCallback(
    (emoji: string) => {
      setText(`${text}${emoji}`);
    },
    [setText, text]
  );

  const handleAskDoubt = useCallback(() => {
    const trimmed = text.trimStart();
    const nextValue = trimmed.startsWith('[DOUBT]')
      ? text
      : `[DOUBT] ${trimmed}`;
    setText(nextValue);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  }, [setText, text]);

  const handleWebKeyPress = useCallback(
    (event: NativeSyntheticEvent<TextInputKeyPressEventData>) => {
      if (Platform.OS !== 'web') return;
      const nativeEvent = event.nativeEvent as TextInputKeyPressEventData & {
        shiftKey?: boolean;
      };
      if (nativeEvent.key === 'Enter' && !nativeEvent.shiftKey) {
        (event as { preventDefault?: () => void }).preventDefault?.();
        void handleSend();
      }
    },
    [handleSend]
  );

  const backdropColors: [string, string, string] = isDark
    ? ['rgba(11, 15, 23, 0)', 'rgba(11, 15, 23, 0.88)', 'rgba(15, 23, 42, 0.94)']
    : ['rgba(255, 255, 255, 0)', 'rgba(255, 255, 255, 0.88)', 'rgba(255, 255, 255, 0.94)'];

  const iconTint = isDark ? '#94A3B8' : '#64748B';
  const resolvedPlaceholder =
    placeholder ?? (chatType === 'direct' ? 'Message' : `Message #${channelName}...`);

  const resolvedPaddingBottom =
    Platform.OS === 'web'
      ? ((isKeyboardVisible
          ? 0
          : 'max(10px, env(safe-area-inset-bottom))') as unknown as number)
      : isKeyboardVisible
        ? 8
        : Math.max(10, insets.bottom);

  return (
    <View
      testID="group-chat-composer"
      style={[
        styles.dockWrapper,
        {
          paddingBottom: resolvedPaddingBottom,
        },
      ]}
    >
      {/* Soft Translucent Fade Behind Floating Input */}
      <LinearGradient
        pointerEvents="none"
        colors={backdropColors}
        locations={[0, 0.35, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Edit Mode Banner */}
      {editingPreview ? (
        <ReplyPreviewBar
          replyTo={editingPreview}
          mode="edit"
          onCancel={() => onCancelEdit?.()}
        />
      ) : null}

      {/* Slide-Up Reply / Quote Preview Bar */}
      {replyTo && !editingPreview ? (
        <ReplyPreviewBar
          replyTo={replyTo}
          mode="reply"
          onCancel={() => onCancelReply?.()}
        />
      ) : null}

      {/* Pending Attachment Preview Chip */}
      {pendingAttachment ? (
        <View
          testID="pending-attachment-chip"
          style={[
            styles.attachmentChip,
            {
              backgroundColor: isDark
                ? 'rgba(30, 41, 59, 0.96)'
                : 'rgba(255, 255, 255, 0.96)',
              borderColor: isDark ? '#334155' : '#E2E8F0',
            },
          ]}
        >
          {pendingAttachment.kind === 'image' ? (
            <ImageIcon size={16} color="#2563EB" />
          ) : (
            <FileText size={16} color="#2563EB" />
          )}
          <Text
            numberOfLines={1}
            style={{
              flex: 1,
              minWidth: 0,
              fontSize: f(12.5),
              fontWeight: '600',
              color: isDark ? '#F1F5F9' : '#0F172A',
            }}
          >
            {pendingAttachment.name}
          </Text>
          <Text style={{ fontSize: f(11), color: iconTint }}>
            {pendingAttachment.size}
          </Text>
          <Pressable
            onPress={() => onClearAttachment?.()}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Remove attachment"
            style={styles.attachmentCloseBtn}
          >
            <X size={15} color={iconTint} />
          </Pressable>
        </View>
      ) : null}

      {/* Primary Row: Either VoiceRecordingBar or Split Pill + Circular FAB */}
      {voiceRecorder.isRecording ? (
        <VoiceRecordingBar
          durationSec={voiceRecorder.durationSec}
          onCancel={() => {
            void voiceRecorder.cancelRecording();
          }}
          onSend={() => {
            void handleSendVoiceNote();
          }}
          sending={sending}
        />
      ) : (
        <View style={styles.primaryRow}>
          {/* Left Crisp Pill Container */}
          <View
            style={[
              styles.pill,
              {
                backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
                borderColor: isFocused
                  ? isDark
                    ? '#60A5FA'
                    : '#3B82F6'
                  : isDark
                    ? '#334155'
                    : '#E2E8F0',
              },
            ]}
          >
            {/* Emoji Trigger */}
            <Pressable
              onPress={() => {
                animateDrawerTransition();
                setShowAttachmentSheet(false);
                setShowEmojiTray((open) => {
                  const next = !open;
                  if (next) Keyboard.dismiss();
                  return next;
                });
              }}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel="Open emoji picker"
              testID="chat-emoji-trigger"
              style={styles.iconBtn}
            >
              <Smile
                size={21}
                color={showEmojiTray ? '#2563EB' : iconTint}
              />
            </Pressable>

            {/* Auto-Expanding Multiline Input */}
            <TextInput
              ref={inputRef}
              value={text}
              onChangeText={setText}
              onFocus={() => {
                setIsFocused(true);
                if (showEmojiTray) {
                  animateDrawerTransition();
                  setShowEmojiTray(false);
                }
                setShowAttachmentSheet(false);
              }}
              onBlur={() => setIsFocused(false)}
              onContentSizeChange={(e) => {
                const nextHeight = Math.min(
                  maxInputHeight,
                  Math.max(minInputHeight, Math.ceil(e.nativeEvent.contentSize.height))
                );
                setInputHeight(nextHeight);
              }}
              onKeyPress={handleWebKeyPress}
              placeholder={resolvedPlaceholder}
              placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
              multiline
              scrollEnabled={inputHeight >= maxInputHeight}
              maxLength={2000}
              editable={!disabled}
              textAlignVertical={inputHeight >= maxInputHeight ? 'top' : 'center'}
              accessibilityLabel="Message input"
              testID="chat-message-input"
              style={[
                styles.textInput,
                {
                  height: inputHeight,
                  minHeight: minInputHeight,
                  maxHeight: maxInputHeight,
                  lineHeight,
                  color: isDark ? '#F1F5F9' : '#0F172A',
                  fontSize,
                  paddingTop: Platform.OS === 'ios' ? 8 : 6,
                  paddingBottom: Platform.OS === 'ios' ? 8 : 6,
                },
                Platform.OS === 'web'
                  ? ({ outlineStyle: 'none', outlineWidth: 0 } as Record<string, unknown>)
                  : null,
              ]}
            />

            {/* Paperclip / Study Attachments */}
            <Pressable
              onPress={() => {
                animateDrawerTransition();
                setShowEmojiTray(false);
                Keyboard.dismiss();
                setShowAttachmentSheet(true);
              }}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel="Add attachment"
              testID="chat-attach-trigger"
              style={styles.iconBtn}
            >
              <View style={styles.paperclipRotated}>
                <Paperclip
                  size={20}
                  color={showAttachmentSheet ? '#2563EB' : iconTint}
                />
              </View>
            </Pressable>

            {/* Camera / Book Scan (auto-hides when typing) */}
            {!hasText ? (
              <Pressable
                onPress={() => {
                  setShowEmojiTray(false);
                  setShowAttachmentSheet(false);
                  onPressCamera?.();
                }}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel="Camera or book scan"
                testID="chat-camera-trigger"
                style={styles.iconBtn}
              >
                <Camera size={20} color={iconTint} />
              </Pressable>
            ) : null}
          </View>

          {/* Right Dedicated Circular Action FAB (Mic <-> Send) */}
          <Pressable
            onPress={handleActionPress}
            {...(Platform.OS === 'web'
              ? ({
                  onMouseDown: (event: { preventDefault?: () => void }) => {
                    if (canSend) event.preventDefault?.();
                  },
                } as Record<string, unknown>)
              : {})}
            disabled={disabled || sending}
            accessibilityRole="button"
            accessibilityLabel={
              sending
                ? 'Sending message'
                : canSend
                  ? sendAccessibilityLabel
                  : 'Record voice note'
            }
            accessibilityState={{ disabled: disabled || sending, busy: sending }}
            testID={sendButtonTestID}
            style={({ pressed }) => [
              styles.fab,
              {
                opacity: disabled || sending ? 0.72 : 1,
                transform: [{ scale: pressed ? 0.94 : 1 }],
              },
            ]}
          >
            {sending ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : canSend ? (
              <Send size={19} color="#FFFFFF" />
            ) : (
              <Mic size={20} color="#FFFFFF" />
            )}
          </Pressable>
        </View>
      )}

      {/* Expandable Quick Study Emoji Tray */}
      {showEmojiTray && !voiceRecorder.isRecording ? (
        <QuickEmojiTray onSelectEmoji={handleSelectEmoji} />
      ) : null}

      {/* Study Attachment Bottom Sheet */}
      <StudyAttachmentSheet
        visible={showAttachmentSheet}
        chatType={chatType}
        onClose={() => setShowAttachmentSheet(false)}
        onPressAttachPdf={() => onPressAttachPdf?.()}
        onPressCreateQuiz={onPressCreateQuiz}
        onPressAskDoubt={handleAskDoubt}
        onPressCamera={() => onPressCamera?.()}
        onPressStudyInvite={onPressStudyInvite}
        onPressGoalUpdate={onPressGoalUpdate}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  dockWrapper: {
    width: '100%',
    flexShrink: 0,
    paddingHorizontal: 10,
    paddingTop: 8,
    position: 'relative',
    zIndex: 20,
  },
  attachmentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 6,
  },
  attachmentCloseBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    width: '100%',
    minWidth: 0,
  },
  pill: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 4,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  paperclipRotated: {
    transform: [{ rotate: '-45deg' }],
  },
  textInput: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 6,
    includeFontPadding: false,
  },
  fab: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
});
