import React, { useMemo } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { PulsingEmeraldDot } from './PulsingEmeraldDot';
import { StudyDeskIllustration } from './StudyDeskIllustration';
import type { ResponsiveMetrics, StudyMember } from '../lib/smartStudyRoomTypes';
import { formatDuration } from '../lib/smartStudyRoom';
import { shadow, useTheme } from '../lib/theme';

export interface StudyChairCardProps {
  member: StudyMember;
  isCurrentUser: boolean;
  isDark: boolean;
  metrics: ResponsiveMetrics;
  cardWidth: number;
  onSelect: (member: StudyMember) => void;
}

export const StudyChairCard: React.FC<StudyChairCardProps> = ({
  member,
  isCurrentUser,
  isDark,
  metrics,
  cardWidth,
  onSelect,
}) => {
  const { colors } = useTheme();
  const { state, name, initials, avatarBgColor, avatarTextColor, subject, elapsedSeconds } = member;
  const isFocusing = state === 'focusing';
  const isPaused = state === 'paused';
  const isAvailable = state === 'available';

  const cardThemeStyle = useMemo<ViewStyle>(() => {
    if (isFocusing) {
      return { backgroundColor: colors.successBackground, borderColor: colors.success };
    }
    if (isPaused) {
      return { backgroundColor: colors.warningBackground, borderColor: colors.warning };
    }
    return { backgroundColor: colors.surface, borderColor: colors.borderSubtle, ...shadow(colors, 1) };
  }, [colors, isFocusing, isPaused]);

  const currentUserRingStyle = useMemo<ViewStyle | undefined>(() => {
    if (!isCurrentUser) return undefined;
    return {
      borderWidth: 1.5,
      borderColor: isAvailable ? colors.focus : cardThemeStyle.borderColor,
    };
  }, [isCurrentUser, isAvailable, colors.focus, cardThemeStyle.borderColor]);

  const nameFontSize = metrics.isDesktop ? 13 : metrics.isTablet ? 12 : 11;
  const subFontSize = metrics.isMobile ? 9.5 : 11;
  const timerFontSize = metrics.isMobile ? 10 : 12;
  const avatarSize = metrics.isMobile ? 16 : 20;

  return (
    <Pressable
      onPress={() => onSelect(member)}
      accessibilityRole="button"
      accessibilityLabel={`${isCurrentUser ? 'Your chair' : name}, ${isFocusing ? `Focusing on ${subject}` : isPaused ? 'Paused' : 'Available'}`}
      style={({ pressed }) => [
        styles.chairCard,
        cardThemeStyle,
        currentUserRingStyle,
        { width: cardWidth, minHeight: metrics.cardMinHeight, padding: metrics.cardPadding, borderRadius: metrics.cardRadius, transform: [{ scale: pressed ? 0.975 : 1 }] },
      ]}
    >
      <View style={styles.chairTopRow}>
        {isFocusing && (
          <View style={[styles.statePill, { paddingHorizontal: metrics.isMobile ? 5 : 8, backgroundColor: colors.successBackground }]}>
            <PulsingEmeraldDot />
            {!metrics.isMobile && <Text numberOfLines={1} style={[styles.statePillText, { color: colors.success }]}>Focusing</Text>}
          </View>
        )}
        {isPaused && (
          <View style={[styles.statePill, { paddingHorizontal: metrics.isMobile ? 5 : 8, backgroundColor: colors.warningBackground }]}>
            <View style={[styles.staticDot, { backgroundColor: colors.warning }]} />
            {!metrics.isMobile && <Text numberOfLines={1} style={[styles.statePillText, { color: colors.warning }]}>Paused</Text>}
          </View>
        )}
        {isAvailable && (
          <View style={[styles.statePill, { paddingHorizontal: metrics.isMobile ? 5 : 8, backgroundColor: colors.surfaceAlt }]}>
            <View style={[styles.staticDot, { backgroundColor: colors.textMuted }]} />
            {!metrics.isMobile && <Text numberOfLines={1} style={[styles.statePillText, { color: colors.textMuted }]}>{isCurrentUser ? 'Your Chair' : 'Available'}</Text>}
          </View>
        )}
        {!isAvailable ? (
          <View style={[styles.compactAvatar, { width: avatarSize, height: avatarSize, borderRadius: avatarSize / 2, backgroundColor: avatarBgColor }]}>
            <Text style={[styles.compactAvatarText, { fontSize: metrics.isMobile ? 8 : 9, color: avatarTextColor || '#FFFFFF' }]}>{initials}</Text>
          </View>
        ) : (
          isCurrentUser && (
            <View style={[styles.youMiniTag, { backgroundColor: colors.selectedSurface, paddingHorizontal: metrics.isMobile ? 4 : 6 }]}>
              <Text style={[styles.youMiniTagText, { fontSize: metrics.isMobile ? 9 : 10, color: colors.focus }]}>You</Text>
            </View>
          )
        )}
      </View>
      <View style={styles.chairIllustrationWrap}>
        <StudyDeskIllustration state={state} isDark={isDark} width={metrics.svgWidth} height={metrics.svgHeight} />
      </View>
      <View style={styles.chairBottomMeta}>
        {isAvailable ? (
          <>
            <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.chairName, { fontSize: nameFontSize, color: colors.textPrimary }]}>{isCurrentUser ? 'Your Chair' : name}</Text>
            <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.chairSubtext, { fontSize: subFontSize, color: colors.textMuted }]}>{isCurrentUser ? 'Ready' : 'Not focusing'}</Text>
          </>
        ) : (
          <>
            <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.chairName, { fontSize: nameFontSize, color: colors.textPrimary }]}>{isCurrentUser ? `${name.split(' ')[0]} (You)` : name}</Text>
            {subject && (
              <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.chairSubtext, { fontSize: subFontSize, color: colors.textSecondary }]}>{subject}</Text>
            )}
            <Text numberOfLines={1} style={[styles.chairTimer, { fontSize: timerFontSize, marginTop: metrics.isMobile ? 2 : 4, color: isFocusing ? colors.success : colors.warning }]}>{formatDuration(elapsedSeconds)}</Text>
          </>
        )}
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  chairCard: { borderWidth: 1, justifyContent: 'space-between', overflow: 'hidden' },
  chairTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4, marginBottom: 4 },
  statePill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2, borderRadius: 999 },
  statePillText: { fontSize: 10, fontWeight: '600' },
  staticDot: { width: 6, height: 6, borderRadius: 3 },
  compactAvatar: { alignItems: 'center', justifyContent: 'center' },
  compactAvatarText: { fontWeight: '700' },
  youMiniTag: { paddingVertical: 2, borderRadius: 6 },
  youMiniTagText: { fontWeight: '600' },
  chairIllustrationWrap: { alignItems: 'center', justifyContent: 'center', marginVertical: 2 },
  chairBottomMeta: { alignItems: 'center', marginTop: 2, width: '100%' },
  chairName: { fontWeight: '600', textAlign: 'center', width: '100%' },
  chairSubtext: { textAlign: 'center', marginTop: 1, width: '100%' },
  chairTimer: { fontWeight: '700', textAlign: 'center' } as TextStyle,
});
