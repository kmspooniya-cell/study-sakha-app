import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  TextInput,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
  View,
} from 'react-native';
import { Camera, Mic, Paperclip, Plus, Send, Smile } from 'lucide-react-native';
import { useTheme } from '../../lib/theme';

const MIN_INPUT_HEIGHT = 48;
const MAX_INPUT_HEIGHT = 120;

export interface WhatsAppComposerProps {
  value: string;
  onTextChange: (text: string) => void;
  onSendMessage: (text: string) => void | Promise<void>;
  onAttachPress?: () => void;
  onCameraPress?: () => void;
  onMicPress?: () => void;
  onEmojiPress?: () => void;
  emojiActive?: boolean;
  attachmentActive?: boolean;
  attachmentIcon?: 'plus' | 'paperclip';
  submitOnEnter?: boolean;
  onInputHeightChange?: (height: number) => void;
  placeholder?: string;
  primaryColor?: string;
  disabled?: boolean;
  sendDisabled?: boolean;
  sending?: boolean;
  hasPendingContent?: boolean;
  maxLength?: number;
  returnKeyType?: TextInputProps['returnKeyType'];
  sendAccessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export const WhatsAppComposer = React.memo(function WhatsAppComposer({
  value,
  onTextChange,
  onSendMessage,
  onAttachPress,
  onCameraPress,
  onMicPress,
  onEmojiPress,
  emojiActive = false,
  attachmentActive = false,
  attachmentIcon = 'paperclip',
  submitOnEnter = false,
  onInputHeightChange,
  placeholder = 'Message',
  primaryColor,
  disabled = false,
  sendDisabled = false,
  sending = false,
  hasPendingContent = false,
  maxLength = 2000,
  returnKeyType,
  sendAccessibilityLabel = 'Send message',
  testID,
  style,
}: WhatsAppComposerProps) {
  const { colors, f, reduceMotion } = useTheme();
  const [inputHeight, setInputHeight] = useState(MIN_INPUT_HEIGHT);
  const sendingRef = useRef(false);
  const isTyping = value.trim().length > 0;
  const canSend = isTyping || hasPendingContent;
  const hasCamera = Boolean(onCameraPress);
  const [cameraProgress] = useState(
    () => new Animated.Value(onCameraPress && !isTyping ? 1 : 0),
  );

  useEffect(() => {
    if (!hasCamera) return undefined;
    const animation = Animated.timing(cameraProgress, {
      toValue: isTyping ? 0 : 1,
      duration: reduceMotion ? 0 : 140,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [cameraProgress, hasCamera, isTyping, reduceMotion]);

  useEffect(() => {
    if (!value) setInputHeight(MIN_INPUT_HEIGHT);
  }, [value]);

  const handleSend = useCallback(async () => {
    if (!canSend || disabled || sendDisabled || sending || sendingRef.current) return;
    sendingRef.current = true;
    try {
      await onSendMessage(value.trim());
    } finally {
      sendingRef.current = false;
    }
  }, [canSend, disabled, onSendMessage, sending, sendDisabled, value]);

  const handleActionPress = useCallback(() => {
    if (canSend) {
      void handleSend();
    } else {
      onMicPress?.();
    }
  }, [canSend, handleSend, onMicPress]);

  const actionVisible = canSend || Boolean(onMicPress) || sending;
  const actionDisabled = disabled || sendDisabled || sending;
  const actionColor = primaryColor ?? colors.brandPrimary;

  return (
    <View style={[styles.container, style]}>
      <View
        style={[
          styles.pill,
          {
            backgroundColor: colors.surfaceAlt,
            borderColor: colors.borderSubtle ?? colors.border,
          },
        ]}
      >
        {onEmojiPress && (
          <Pressable
            onPress={onEmojiPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel="Open emoji picker"
            style={styles.iconButton}
          >
            <Smile size={21} color={emojiActive ? colors.blue : colors.textSecondary} />
          </Pressable>
        )}

        {onAttachPress && (
          <Pressable
            onPress={onAttachPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel="Add attachment"
            style={styles.iconButton}
          >
            {attachmentIcon === 'plus' ? <Plus size={22} color={attachmentActive ? colors.blue : colors.textSecondary} /> : <Paperclip size={21} color={attachmentActive ? colors.blue : colors.textSecondary} />}
          </Pressable>
        )}

        <TextInput
          value={value}
          onChangeText={onTextChange}
          onContentSizeChange={(event) => {
            const nextHeight = Math.ceil(event.nativeEvent.contentSize.height + 16);
            const boundedHeight = Math.min(MAX_INPUT_HEIGHT, Math.max(MIN_INPUT_HEIGHT, nextHeight));
            setInputHeight(boundedHeight);
            onInputHeightChange?.(boundedHeight);
          }}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          multiline
          scrollEnabled={inputHeight >= MAX_INPUT_HEIGHT}
          maxLength={maxLength}
          returnKeyType={returnKeyType ?? (submitOnEnter ? 'send' : 'default')}
          submitBehavior={submitOnEnter ? 'submit' : 'newline'}
          onSubmitEditing={submitOnEnter ? () => void handleSend() : undefined}
          editable={!disabled}
          accessibilityLabel="Message input"
          style={[
            styles.input,
            {
              color: colors.textPrimary,
              fontSize: f(14.5),
              height: inputHeight,
              maxHeight: MAX_INPUT_HEIGHT,
            },
          ]}
        />

        {onCameraPress && (
          <Animated.View
            pointerEvents={isTyping ? 'none' : 'auto'}
            accessibilityElementsHidden={isTyping}
            importantForAccessibility={isTyping ? 'no-hide-descendants' : 'auto'}
            style={{
              width: cameraProgress.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 40],
              }),
              opacity: cameraProgress,
              overflow: 'hidden',
            }}
          >
            <Pressable
              onPress={onCameraPress}
              disabled={disabled || isTyping}
              accessibilityRole="button"
              accessibilityLabel="Choose photo"
              style={styles.iconButton}
            >
              <Camera size={21} color={colors.textSecondary} />
            </Pressable>
          </Animated.View>
        )}
      </View>

      {actionVisible && (
        <Pressable
          onPress={handleActionPress}
          disabled={actionDisabled}
          accessibilityRole="button"
          accessibilityLabel={sending ? 'Sending message' : canSend ? sendAccessibilityLabel : 'Start voice message'}
          accessibilityState={{ disabled: actionDisabled, busy: sending }}
          testID={testID}
          style={({ pressed }) => [
            styles.action,
            { backgroundColor: actionColor, opacity: pressed ? 0.86 : 1 },
          ]}
        >
          {sending ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : canSend ? (
            <Send size={19} color="#FFFFFF" />
          ) : (
            <Mic size={21} color="#FFFFFF" />
          )}
        </Pressable>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  pill: {
    flex: 1,
    minHeight: MIN_INPUT_HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderWidth: 1,
    borderRadius: 26,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  iconButton: {
    width: 40,
    height: MIN_INPUT_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    minHeight: MIN_INPUT_HEIGHT,
    lineHeight: 20,
    paddingHorizontal: 5,
    paddingTop: 13,
    paddingBottom: 9,
    textAlignVertical: 'center',
  },
  action: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
