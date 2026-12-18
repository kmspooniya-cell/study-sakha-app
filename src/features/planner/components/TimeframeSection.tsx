import React, { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { CheckIcon, ClockIcon, PlusIcon } from './PlannerIcons';
import { PlannerTimeframe, formatTime12h } from '../plannerSettings.types';

interface TimeframeSectionProps {
  visible: boolean;
  timeframes: PlannerTimeframe[];
  selectedTimeframeId: string | null;
  onSelectTimeframe: (tf: PlannerTimeframe) => void;
  onPressManage: () => void;
  isDark?: boolean;
}

export const TimeframeSection: React.FC<TimeframeSectionProps> = ({
  visible,
  timeframes,
  selectedTimeframeId,
  onSelectTimeframe,
  onPressManage,
  isDark = false,
}) => {
  const [contentHeight, setContentHeight] = useState<number>(112);
  const [anim] = useState(() => new Animated.Value(visible ? 1 : 0));

  useEffect(() => {
    Animated.timing(anim, {
      toValue: visible ? 1 : 0,
      duration: visible ? 300 : 240,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: false,
    }).start();
  }, [visible, anim]);

  const handleMeasure = (e: LayoutChangeEvent) => {
    const h = Math.ceil(e.nativeEvent.layout.height);
    if (h > 0 && Math.abs(h - contentHeight) > 1) {
      setContentHeight(h);
    }
  };

  const animatedHeight = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, contentHeight],
  });

  const animatedTranslateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [-6, 0],
  });

  const dividerColor = isDark ? '#1E2634' : '#F1F5F9';
  const titleColor = isDark ? '#E2E8F0' : '#334155';
  const manageBg = isDark ? '#1E293B' : '#F1F5F9';
  const manageTextColor = isDark ? '#CBD5E1' : '#475569';
  const chipBg = isDark ? '#1B222E' : '#F3F5F9';
  const chipBorder = isDark ? '#334155' : '#E2E8F0';
  const chipNameColor = isDark ? '#F1F5F9' : '#1E293B';
  const chipRangeColor = isDark ? '#94A3B8' : '#64748B';
  const selectedChipBg = isDark ? '#FFFFFF' : '#18181B';
  const selectedChipBorder = isDark ? '#FFFFFF' : '#18181B';
  const selectedChipNameColor = isDark ? '#0F172A' : '#FFFFFF';
  const selectedChipRangeColor = isDark ? '#475569' : '#CBD5E1';

  return (
    <Animated.View
      testID="planner-timeframe-section"
      pointerEvents={visible ? 'auto' : 'none'}
      style={[
        styles.wrapper,
        {
          height: animatedHeight,
          opacity: anim,
        },
      ]}
    >
      <Animated.View
        onLayout={handleMeasure}
        style={[
          styles.inner,
          { transform: [{ translateY: animatedTranslateY }] },
        ]}
      >
        <View style={[styles.divider, { backgroundColor: dividerColor }]} />

        {/* Header Row: Timeframe + Auto-filled badge + "+ Manage" */}
        <View style={styles.headerRow}>
          <View style={styles.titleCluster}>
            <ClockIcon size={16} color={isDark ? '#94A3B8' : '#64748B'} strokeWidth={2} />
            <Text style={[styles.title, { color: titleColor }]}>Timeframe</Text>
            {Boolean(selectedTimeframeId) && visible && (
              <View style={styles.autoFilledBadge}>
                <Text style={styles.autoFilledText}>Auto-filled</Text>
              </View>
            )}
          </View>

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={onPressManage}
            accessibilityRole="button"
            accessibilityLabel="Manage timeframes"
            style={[styles.manageBtn, { backgroundColor: manageBg }]}
          >
            <PlusIcon size={12} color={manageTextColor} strokeWidth={2.5} />
            <Text style={[styles.manageBtnText, { color: manageTextColor }]}>Manage</Text>
          </TouchableOpacity>
        </View>

        {/* Single-Line Horizontally Scrollable Timeframe Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.stripContent}
        >
          {timeframes.length === 0 ? (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={onPressManage}
              style={styles.emptyChip}
            >
              <Text style={styles.emptyChipText}>
                + Create your first readymade timeframe
              </Text>
            </TouchableOpacity>
          ) : (
            timeframes.map((tf) => {
              const isSelected = selectedTimeframeId === tf.id && visible;
              return (
                <TouchableOpacity
                  key={tf.id}
                  activeOpacity={0.85}
                  onPress={() => onSelectTimeframe(tf)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: isSelected ? selectedChipBg : chipBg,
                      borderColor: isSelected ? selectedChipBorder : chipBorder,
                    },
                  ]}
                >
                  <View style={styles.chipTitleRow}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.chipName,
                        { color: isSelected ? selectedChipNameColor : chipNameColor },
                      ]}
                    >
                      {tf.name}
                    </Text>
                    {isSelected && <CheckIcon size={14} color="#34D399" strokeWidth={2.5} />}
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.chipRange,
                      { color: isSelected ? selectedChipRangeColor : chipRangeColor },
                    ]}
                  >
                    {formatTime12h(tf.start)} – {formatTime12h(tf.end)}
                  </Text>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    overflow: 'hidden',
  },
  inner: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    paddingBottom: 14,
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  titleCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  autoFilledBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#ECFDF5',
    borderTopWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderLeftWidth: 1,
    borderColor: '#A7F3D0',
  },
  autoFilledText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#047857',
  },
  manageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  manageBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#475569',
  },
  stripContent: {
    gap: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 16,
    backgroundColor: '#F3F5F9',
    borderTopWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderLeftWidth: 1,
    borderColor: '#E2E8F0',
  },
  chipTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipName: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#1E293B',
  },
  chipRange: {
    fontSize: 10.5,
    color: '#64748B',
    marginTop: 2,
  },
  emptyChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderTopWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderLeftWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
  },
  emptyChipText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
});
