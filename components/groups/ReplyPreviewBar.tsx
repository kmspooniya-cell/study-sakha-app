import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { useTheme } from '../../lib/theme';

export interface ReplyPreviewData {
  id: string;
  senderName: string;
  text: string;
}

export interface ReplyPreviewBarProps {
  replyTo: ReplyPreviewData;
  mode?: 'reply' | 'edit';
  onCancel: () => void;
}

export const ReplyPreviewBar = React.memo(function ReplyPreviewBar({
  replyTo,
  mode = 'reply',
  onCancel,
}: ReplyPreviewBarProps) {
  const { scheme, f } = useTheme();
  const isDark = scheme === 'dark';
  const accentColor = mode === 'edit' ? '#F59E0B' : '#2563EB';
  const labelText =
    mode === 'edit' ? 'Editing message' : `Replying to ${replyTo.senderName}`;

  return (
    <View
      testID={mode === 'edit' ? 'edit-preview-bar' : 'reply-preview-bar'}
      style={[
        styles.container,
        {
          backgroundColor: isDark
            ? 'rgba(30, 41, 59, 0.96)'
            : 'rgba(255, 255, 255, 0.96)',
          borderColor: isDark ? '#334155' : 'rgba(226, 232, 240, 0.9)',
        },
      ]}
    >
      <View style={[styles.accentBar, { backgroundColor: accentColor }]} />
      <View style={styles.textColumn}>
        <Text
          numberOfLines={1}
          style={{
            fontSize: f(11.5),
            fontWeight: '600',
            color: accentColor,
          }}
        >
          {labelText}
        </Text>
        <Text
          numberOfLines={1}
          style={{
            fontSize: f(12),
            color: isDark ? '#94A3B8' : '#64748B',
            marginTop: 1,
          }}
        >
          {replyTo.text}
        </Text>
      </View>
      <Pressable
        onPress={onCancel}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={mode === 'edit' ? 'Cancel edit' : 'Cancel reply'}
        testID={mode === 'edit' ? 'cancel-edit-btn' : 'cancel-reply-btn'}
        style={({ pressed }) => [
          styles.closeBtn,
          {
            backgroundColor: pressed
              ? isDark
                ? 'rgba(148, 163, 184, 0.16)'
                : 'rgba(15, 23, 42, 0.06)'
              : 'transparent',
          },
        ]}
      >
        <X size={16} color={isDark ? '#94A3B8' : '#64748B'} />
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 6,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  accentBar: {
    width: 4,
    height: 30,
    borderRadius: 2,
    flexShrink: 0,
  },
  textColumn: {
    flex: 1,
    minWidth: 0,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
