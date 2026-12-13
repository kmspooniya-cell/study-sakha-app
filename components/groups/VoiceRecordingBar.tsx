import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Send, Trash2 } from 'lucide-react-native';
import { useTheme } from '../../lib/theme';

export interface VoiceRecordingBarProps {
  durationSec: number;
  onCancel: () => void;
  onSend: () => void;
  sending?: boolean;
}

function formatRecordingTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

const WAVE_BAR_TARGETS = [14, 22, 18, 24, 12];

export const VoiceRecordingBar = React.memo(function VoiceRecordingBar({
  durationSec,
  onCancel,
  onSend,
  sending = false,
}: VoiceRecordingBarProps) {
  const { scheme, f, reduceMotion } = useTheme();
  const isDark = scheme === 'dark';

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const barAnims = useRef(WAVE_BAR_TARGETS.map(() => new Animated.Value(0.45))).current;

  useEffect(() => {
    if (reduceMotion) return undefined;

    const dotLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.3,
          duration: 550,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 550,
          useNativeDriver: true,
        }),
      ])
    );

    const barLoops = barAnims.map((anim, idx) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue: 1,
            duration: 280 + idx * 70,
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0.35,
            duration: 280 + idx * 70,
            useNativeDriver: true,
          }),
        ])
      )
    );

    dotLoop.start();
    barLoops.forEach((loop) => loop.start());

    return () => {
      dotLoop.stop();
      barLoops.forEach((loop) => loop.stop());
    };
  }, [barAnims, pulseAnim, reduceMotion]);

  return (
    <View testID="voice-recording-bar" style={styles.row}>
      {/* Recording Status Pill */}
      <View
        style={[
          styles.pill,
          {
            backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
            borderColor: isDark ? '#881337' : '#FECDD3',
          },
        ]}
      >
        <View style={styles.leftGroup}>
          <Animated.View style={[styles.redDot, { opacity: pulseAnim }]} />
          <Text
            testID="voice-recording-timer"
            style={[
              styles.timerText,
              {
                fontSize: f(14),
                color: isDark ? '#F1F5F9' : '#0F172A',
              },
            ]}
          >
            {formatRecordingTimer(durationSec)}
          </Text>
        </View>

        {/* 5 Animated Waveform Bars */}
        <View style={styles.waveform}>
          {WAVE_BAR_TARGETS.map((maxH, index) => (
            <Animated.View
              key={index}
              style={[
                styles.waveBar,
                {
                  height: maxH,
                  backgroundColor: isDark ? '#FB7185' : '#E11D48',
                  transform: [{ scaleY: barAnims[index] }],
                },
              ]}
            />
          ))}
        </View>

        <Pressable
          onPress={onCancel}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Cancel voice recording"
          testID="voice-recording-cancel-btn"
          style={({ pressed }) => [
            styles.cancelBtn,
            {
              backgroundColor: pressed
                ? isDark
                  ? 'rgba(244, 63, 94, 0.2)'
                  : '#FFE4E6'
                : 'transparent',
            },
          ]}
        >
          <Trash2 size={16} color={isDark ? '#FB7185' : '#E11D48'} />
          <Text
            style={{
              fontSize: f(12.5),
              fontWeight: '600',
              color: isDark ? '#FB7185' : '#E11D48',
            }}
          >
            Cancel
          </Text>
        </Pressable>
      </View>

      {/* Circular Blue Send FAB */}
      <Pressable
        onPress={onSend}
        disabled={sending}
        accessibilityRole="button"
        accessibilityLabel="Send voice note"
        testID="voice-recording-send-btn"
        style={({ pressed }) => [
          styles.sendFab,
          {
            opacity: sending ? 0.65 : 1,
            transform: [{ scale: pressed ? 0.94 : 1 }],
          },
        ]}
      >
        <Send size={19} color="#FFFFFF" />
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    width: '100%',
    minWidth: 0,
  },
  pill: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 6,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  leftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  redDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#E11D48',
  },
  timerText: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  waveform: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 24,
    flexShrink: 1,
  },
  waveBar: {
    width: 3,
    borderRadius: 2,
  },
  cancelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 14,
    flexShrink: 0,
  },
  sendFab: {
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
