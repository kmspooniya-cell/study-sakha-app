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

export type StudyChairCardVariant = 'default' | 'translucentOverlay';

export interface StudyChairCardProps {
  member: StudyMember;
  isCurrentUser: boolean;
  isDark: boolean;
  metrics: ResponsiveMetrics;
  cardWidth: number;
  onSelect: (member: StudyMember) => void;
  variant?: StudyChairCardVariant;
  isSelected?: boolean;
  renderSelfStatus?: React.ComponentType<{
    isDark: boolean;
    fontSize: number;
    fallbackState: StudyMember['state'];
    fallbackSeconds: number;
  }>;
}

const DefaultSelfStatus: React.FC<{
  fallbackState: StudyMember['state'];
  fallbackSeconds: number;
  isDark: boolean;
  fontSize: number;
}> = ({ fallbackState, fallbackSeconds, isDark, fontSize }) => {
  const label = fallbackState === 'focusing'
    ? `Focus · ${formatDuration(fallbackSeconds)}`
    : fallbackState === 'paused'
      ? 'Paused'
      : 'Ready';
  const toneColor = fallbackState === 'focusing'
    ? (isDark ? '#34D399' : '#16A34A')
    : fallbackState === 'paused'
      ? (isDark ? '#FBBF24' : '#D97706')
      : (isDark ? '#94A3B8' : '#475569');

  return (
    <Text
      numberOfLines={1}
      style={[
        styles.chairTimer,
        {
          fontSize,
          marginTop: 2,
          color: toneColor,
          fontVariant: ['tabular-nums'],
        },
      ]}
    >
      {label}
    </Text>
  );
};

export const StudyChairCard: React.FC<StudyChairCardProps> = React.memo(function StudyChairCard({
  member,
  isCurrentUser,
  isDark,
  metrics,
  cardWidth,
  onSelect,
  variant = 'default',
  isSelected = false,
  renderSelfStatus: SelfStatusComponent,
}) {
  const { colors } = useTheme();
  const { state, name, initials, avatarBgColor, avatarTextColor, subject, elapsedSeconds } = member;
  const isTranslucent = variant === 'translucentOverlay';
  const isFocusing = state === 'focusing';
  const isPaused = state === 'paused';
  const isAvailable = state === 'available';

  const cardThemeStyle = useMemo<ViewStyle>(() => {
    if (isTranslucent) {
      return {
        backgroundColor: isDark ? 'rgba(17, 24, 39, 0.44)' : 'rgba(255, 255, 255, 0.44)',
        borderColor: isSelected
          ? '#2B4C7E'
          : isDark
            ? 'rgba(255, 255, 255, 0.18)'
            : 'rgba(43, 76, 126, 0.16)',
      };
    }
    if (isFocusing) {
      return { backgroundColor: colors.successBackground, borderColor: colors.success };
    }
    if (isPaused) {
      return { backgroundColor: colors.warningBackground, borderColor: colors.warning };
    }
    return { backgroundColor: colors.surface, borderColor: colors.borderSubtle, ...shadow(colors, 1) };
  }, [colors, isDark, isFocusing, isPaused, isSelected, isTranslucent]);

  const currentUserRingStyle = useMemo<ViewStyle | undefined>(() => {
    if (!isCurrentUser) return undefined;
    if (isTranslucent) {
      return {
        borderWidth: 1.5,
        borderColor: '#2B4C7E',
      };
    }
    return {
      borderWidth: 1.5,
      borderColor: isAvailable ? colors.focus : cardThemeStyle.borderColor,
    };
  }, [isCurrentUser, isTranslucent, isAvailable, colors.focus, cardThemeStyle.borderColor]);

  const nameFontSize = metrics.isDesktop ? 13 : metrics.isTablet ? 12 : 11;
  const subFontSize = metrics.isMobile ? 9.5 : 11;
  const timerFontSize = metrics.isMobile ? 10 : 12;
  const avatarSize = metrics.isMobile ? 16 : 20;

  const primaryTextColor = isTranslucent ? (isDark ? '#F8FAFC' : '#0F172A') : colors.textPrimary;
  const secondaryTextColor = isTranslucent ? (isDark ? '#CBD5E1' : '#334155') : colors.textSecondary;
  const mutedTextColor = isTranslucent ? (isDark ? '#94A3B8' : '#475569') : colors.textMuted;
  const focusTint = isTranslucent ? (isDark ? '#34D399' : '#16A34A') : colors.success;
  const pauseTint = isTranslucent ? (isDark ? '#FBBF24' : '#D97706') : colors.warning;
  const focusPillBg = isTranslucent ? 'rgba(22, 163, 74, 0.16)' : colors.successBackground;
  const pausePillBg = isTranslucent ? 'rgba(217, 119, 6, 0.16)' : colors.warningBackground;
  const availablePillBg = isTranslucent
    ? (isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(15, 23, 42, 0.08)')
    : colors.surfaceAlt;

  return (
    <Pressable
      onPress={() => onSelect(member)}
      accessibilityRole="button"
      accessibilityLabel={`${isCurrentUser ? 'Your chair' : name}, ${isFocusing ? `Focusing on ${subject || 'Study'}` : isPaused ? 'Paused' : 'Available'}`}
      style={({ pressed }) => [
        styles.chairCard,
        cardThemeStyle,
        currentUserRingStyle,
        {
          width: cardWidth,
          minHeight: metrics.cardMinHeight,
          padding: metrics.cardPadding,
          borderRadius: isTranslucent ? 16 : metrics.cardRadius,
          transform: [{ scale: pressed ? 0.975 : 1 }],
        },
      ]}
    >
      <View style={styles.chairTopRow}>
        {isFocusing && (
          <View style={[styles.statePill, { paddingHorizontal: metrics.isMobile ? 5 : 8, backgroundColor: focusPillBg }]}>
            <PulsingEmeraldDot />
            {!metrics.isMobile && <Text numberOfLines={1} style={[styles.statePillText, { color: focusTint }]}>Focusing</Text>}
          </View>
        )}
        {isPaused && (
          <View style={[styles.statePill, { paddingHorizontal: metrics.isMobile ? 5 : 8, backgroundColor: pausePillBg }]}>
            <View style={[styles.staticDot, { backgroundColor: pauseTint }]} />
            {!metrics.isMobile && <Text numberOfLines={1} style={[styles.statePillText, { color: pauseTint }]}>Paused</Text>}
          </View>
        )}
        {isAvailable && (
          <View style={[styles.statePill, { paddingHorizontal: metrics.isMobile ? 5 : 8, backgroundColor: availablePillBg }]}>
            <View style={[styles.staticDot, { backgroundColor: mutedTextColor }]} />
            {!metrics.isMobile && <Text numberOfLines={1} style={[styles.statePillText, { color: mutedTextColor }]}>{isCurrentUser ? 'Your Chair' : 'Available'}</Text>}
          </View>
        )}
        {isTranslucent && isCurrentUser ? (
          <View style={[styles.youMiniTag, { backgroundColor: '#2B4C7E', paddingHorizontal: 6 }]}>
            <Text style={[styles.youMiniTagText, { fontSize: 9, color: '#FFFFFF' }]}>You</Text>
          </View>
        ) : !isAvailable ? (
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
        {isTranslucent && isCurrentUser ? (
          <>
            <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.chairName, { fontSize: nameFontSize, color: primaryTextColor }]}>
              Your Chair
            </Text>
            {subject ? (
              <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.chairSubtext, { fontSize: subFontSize, color: secondaryTextColor }]}>
                {subject}
              </Text>
            ) : null}
            {SelfStatusComponent ? (
              <SelfStatusComponent
                fallbackState={state}
                fallbackSeconds={elapsedSeconds}
                isDark={isDark}
                fontSize={timerFontSize}
              />
            ) : (
              <DefaultSelfStatus
                fallbackState={state}
                fallbackSeconds={elapsedSeconds}
                isDark={isDark}
                fontSize={timerFontSize}
              />
            )}
          </>
        ) : isAvailable ? (
          <>
            <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.chairName, { fontSize: nameFontSize, color: primaryTextColor }]}>{isCurrentUser ? 'Your Chair' : name}</Text>
            <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.chairSubtext, { fontSize: subFontSize, color: mutedTextColor }]}>{isCurrentUser ? 'Ready' : 'Not focusing'}</Text>
          </>
        ) : (
          <>
            <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.chairName, { fontSize: nameFontSize, color: primaryTextColor }]}>{isCurrentUser ? `${name.split(' ')[0]} (You)` : name}</Text>
            {subject ? (
              <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.chairSubtext, { fontSize: subFontSize, color: secondaryTextColor }]}>{subject}</Text>
            ) : null}
            <Text numberOfLines={1} style={[styles.chairTimer, { fontSize: timerFontSize, marginTop: metrics.isMobile ? 2 : 4, color: isFocusing ? focusTint : pauseTint, fontVariant: ['tabular-nums'] }]}>
              {formatDuration(elapsedSeconds)}
            </Text>
          </>
        )}
      </View>
    </Pressable>
  );
});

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
