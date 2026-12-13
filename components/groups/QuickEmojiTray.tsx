import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../lib/theme';

export const QUICK_STUDY_EMOJIS: readonly string[] = [
  '👍',
  '🔥',
  '🎯',
  '📚',
  '✅',
  '💡',
  '🙏',
  '😂',
  '🧠',
  '📝',
  '⏰',
  '❓',
  '👏',
  '💯',
  '💪',
  '❤️',
];

export interface QuickEmojiTrayProps {
  onSelectEmoji: (emoji: string) => void;
}

export const QuickEmojiTray = React.memo(function QuickEmojiTray({
  onSelectEmoji,
}: QuickEmojiTrayProps) {
  const { scheme } = useTheme();
  const isDark = scheme === 'dark';

  return (
    <View
      testID="quick-emoji-tray"
      style={[
        styles.container,
        {
          backgroundColor: isDark
            ? 'rgba(30, 41, 59, 0.96)'
            : 'rgba(255, 255, 255, 0.96)',
          borderColor: isDark ? '#334155' : '#E2E8F0',
        },
      ]}
    >
      <View style={styles.grid}>
        {QUICK_STUDY_EMOJIS.map((emoji) => (
          <Pressable
            key={emoji}
            onPress={() => onSelectEmoji(emoji)}
            accessibilityRole="button"
            accessibilityLabel={`Insert ${emoji}`}
            style={({ pressed }) => [
              styles.emojiCell,
              {
                backgroundColor: pressed
                  ? isDark
                    ? 'rgba(148, 163, 184, 0.16)'
                    : '#F1F5F9'
                  : 'transparent',
              },
            ]}
          >
            <Text style={styles.emojiText}>{emoji}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    marginTop: 8,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 8,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  emojiCell: {
    width: '12.5%',
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiText: {
    fontSize: 20,
  },
});
