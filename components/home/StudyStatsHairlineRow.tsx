import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Clock, Flame } from 'lucide-react-native';
import type { HomeThemeColors } from './PrimaryExamHeroCard';

interface StudyStatsHairlineRowProps {
  studiedMinutes: number;
  dailyGoalMinutes: number;
  streakDays: number;
  colors: HomeThemeColors;
  onPressStudiedToday: () => void;
  onPressStreak: () => void;
}

function formatStudiedDuration(totalMinutes: number): string {
  const safeMinutes = Math.max(0, Math.floor(totalMinutes));
  if (safeMinutes >= 60) {
    const hrs = Math.floor(safeMinutes / 60);
    const rem = safeMinutes % 60;
    return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
  }
  return `${safeMinutes} min`;
}

export const StudyStatsHairlineRow: React.FC<StudyStatsHairlineRowProps> = ({
  studiedMinutes,
  dailyGoalMinutes,
  streakDays,
  colors,
  onPressStudiedToday,
  onPressStreak,
}) => {
  const safeGoal = Math.max(1, dailyGoalMinutes);
  const goalPercent = Math.round((studiedMinutes / safeGoal) * 100);
  const clampedBarPercent = Math.min(100, Math.max(0, goalPercent));
  const durationLabel = formatStudiedDuration(studiedMinutes);

  const activeBars = Math.min(7, Math.max(0, streakDays));

  return (
    <View
      style={[
        styles.rowContainer,
        {
          borderTopColor: colors.divider,
          borderBottomColor: colors.divider,
        },
      ]}
    >
      {/* Left Half: Studied Today min / goal% */}
      <Pressable
        onPress={onPressStudiedToday}
        testID="stats-studied-today-button"
        style={({ pressed }) => [
          styles.statHalf,
          styles.leftHalf,
          { opacity: pressed ? 0.72 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
        ]}
        accessibilityRole="button"
        accessibilityLabel={`Studied today ${durationLabel}, ${goalPercent} percent of daily goal`}
      >
        <View
          style={[styles.iconCircle, { backgroundColor: colors.surfaceSubtle }]}
        >
          <Clock size={18} color={colors.muted} strokeWidth={2} />
        </View>

        <View style={styles.textBlock}>
          <View style={styles.valueRow}>
            <Text style={[styles.primaryValue, { color: colors.ink }]}>
              {durationLabel}
            </Text>
            <Text style={[styles.goalPercent, { color: colors.primaryTeal }]}>
              {' '}
              / {goalPercent}%
            </Text>
          </View>
          <Text
            style={[styles.statLabel, { color: colors.muted }]}
            numberOfLines={1}
          >
            Studied today
          </Text>

          {/* Subtle mini goal progress bar */}
          <View
            style={[styles.progressTrack, { backgroundColor: colors.ringTrack }]}
          >
            <View
              style={[
                styles.progressFill,
                {
                  width: `${clampedBarPercent}%`,
                  backgroundColor: colors.primaryTeal,
                },
              ]}
            />
          </View>
        </View>
      </Pressable>

      {/* Centered Vertical Hairline Divider */}
      <View
        style={[styles.verticalDivider, { backgroundColor: colors.divider }]}
      />

      {/* Right Half: Study Streak */}
      <Pressable
        onPress={onPressStreak}
        testID="stats-streak-button"
        style={({ pressed }) => [
          styles.statHalf,
          styles.rightHalf,
          { opacity: pressed ? 0.72 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
        ]}
        accessibilityRole="button"
        accessibilityLabel={`Study streak ${streakDays} days`}
      >
        <View
          style={[styles.iconCircle, { backgroundColor: colors.accentAmberSoft }]}
        >
          <Flame size={18} color={colors.accentAmber} strokeWidth={2} />
        </View>

        <View style={styles.textBlock}>
          <Text style={[styles.primaryValue, { color: colors.ink }]}>
            {streakDays} {streakDays === 1 ? 'day' : 'days'}
          </Text>
          <Text
            style={[styles.statLabel, { color: colors.muted }]}
            numberOfLines={1}
          >
            Study streak
          </Text>

          {/* Subtle 7-day active streak mini bars */}
          <View style={styles.streakBarsRow}>
            {Array.from({ length: 7 }).map((_, idx) => {
              const isActive = idx < activeBars;
              const isLatest = idx === activeBars - 1;
              return (
                <View
                  key={idx}
                  style={[
                    styles.streakMiniBar,
                    {
                      backgroundColor: isActive
                        ? isLatest
                          ? colors.accentAmber
                          : '#FBBF24'
                        : colors.ringTrack,
                    },
                  ]}
                />
              );
            })}
          </View>
        </View>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  rowContainer: {
    marginTop: 12,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth * 2,
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
    flexDirection: 'row',
    alignItems: 'center',
  },
  statHalf: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
    paddingHorizontal: 4,
    minWidth: 0,
  },
  leftHalf: {
    paddingRight: 10,
  },
  rightHalf: {
    paddingLeft: 14,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  textBlock: {
    flex: 1,
    minWidth: 0,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
  },
  primaryValue: {
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  goalPercent: {
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 2,
  },
  progressTrack: {
    width: '100%',
    maxWidth: 96,
    height: 4,
    borderRadius: 999,
    marginTop: 6,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  verticalDivider: {
    width: StyleSheet.hairlineWidth * 2,
    height: 40,
    flexShrink: 0,
  },
  streakBarsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  streakMiniBar: {
    width: 8,
    height: 4,
    borderRadius: 999,
  },
});
