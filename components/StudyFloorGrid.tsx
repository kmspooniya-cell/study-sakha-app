import React from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { StudyChairCard } from './StudyChairCard';
import type { ResponsiveMetrics, StudyMember } from '../lib/smartStudyRoomTypes';
import { useTheme } from '../lib/theme';

export interface StudyFloorGridProps {
  chairs: StudyMember[];
  currentUserId: string;
  isDark: boolean;
  metrics: ResponsiveMetrics;
  onSelectChair: (member: StudyMember) => void;
}

export const StudyFloorGrid: React.FC<StudyFloorGridProps> = ({
  chairs,
  currentUserId,
  isDark,
  metrics,
  onSelectChair,
}) => {
  const { colors } = useTheme();
  const maxContentWidth = Math.min(metrics.width, 896);
  const availableWidth = maxContentWidth - metrics.containerPaddingX * 2;
  const cardWidth = Math.floor((availableWidth - metrics.gridGap * 3) / 4);

  return (
    <View
      style={[
        styles.floorContainer,
        {
          paddingHorizontal: metrics.containerPaddingX,
          paddingTop: metrics.isMobile ? 16 : 20,
        },
      ]}
    >
      <View
        testID="study-floor-banner"
        style={[
          styles.floorBanner,
          {
            backgroundColor: colors.surface,
            borderColor: colors.borderSubtle,
          },
        ]}
      >
        <Text
          style={[
            styles.floorBannerTitle,
            { color: colors.textMuted },
          ]}
        >
          STUDY FLOOR
        </Text>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.success }]} />
            <Text style={[styles.legendLabel, { color: colors.textMuted }]}>
              Focusing
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.warning }]} />
            <Text style={[styles.legendLabel, { color: colors.textMuted }]}>
              Paused
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.textMuted }]} />
            <Text style={[styles.legendLabel, { color: colors.textMuted }]}>
              Available
            </Text>
          </View>
        </View>
      </View>
      <View style={[styles.gridWrap, { gap: metrics.gridGap }]}>
        {chairs.map((member) => (
          <StudyChairCard
            key={member.id}
            member={member}
            isCurrentUser={member.id === currentUserId}
            isDark={isDark}
            metrics={metrics}
            cardWidth={cardWidth}
            onSelect={onSelectChair}
          />
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  floorContainer: {
    width: '100%',
    maxWidth: 896,
  },
  floorBanner: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  floorBannerTitle: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1.7,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
  },
});