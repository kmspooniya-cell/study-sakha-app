import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { CelebrationShower, CelebrationShowerHandle } from './CelebrationShower';
import {
  clampPercentage,
  DAY_LABELS,
  formatFocusedDuration,
  getTierForCompletion,
  PLANNED_MINUTE_PRESETS,
  TIER_GREETINGS,
  UI_LABELS,
} from './constants';
import { DynamicFlowBackground } from './DynamicFlowBackground';
import { FocusMedallion } from './FocusMedallion';
import { CompletionLanguage, FocusCompletionScreenProps } from './types';

export const FocusCompletionScreen: React.FC<FocusCompletionScreenProps> = (props) => {
  const merged = { ...props.route?.params, ...props };

  const initialCompletion = clampPercentage(merged.initialCompletion ?? 100);
  const initialPlannedMinutes = merged.plannedMinutes ?? 45;
  const baseStreakDays = merged.currentStreakDays ?? 12;
  const weeklyHistory = merged.weeklyStreakHistory ?? [
    true,
    true,
    true,
    true,
    true,
    true,
    false,
  ];
  const showTestControls = merged.showTestControls ?? false;

  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  const [isDark, setIsDark] = useState<boolean>(merged.isDark ?? false);
  const [language, setLanguage] = useState<CompletionLanguage>(
    merged.initialLanguage ?? 'hinglish'
  );
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [targetCompletion, setTargetCompletion] = useState<number>(initialCompletion);
  const [displayCompletion, setDisplayCompletion] = useState<number>(1);
  const [plannedMinutes, setPlannedMinutes] = useState<number>(initialPlannedMinutes);
  const [replayTrigger, setReplayTrigger] = useState<number>(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showerRef = useRef<CelebrationShowerHandle>(null);
  const medallionCenterRef = useRef<{ x: number; y: number }>({
    x: screenWidth / 2,
    y: 175,
  });
  const growthRafRef = useRef<number | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastAnim = useRef(new Animated.Value(0)).current;

  // Staggered entrance animation values
  const greetingAnim = useRef(new Animated.Value(0)).current;
  const cardsAnim = useRef(new Animated.Value(0)).current;
  const actionsAnim = useRef(new Animated.Value(0)).current;
  const primarySheen = useRef(new Animated.Value(-1)).current;
  const streakDotAnims = useRef(DAY_LABELS.map(() => new Animated.Value(0))).current;
  const flamePulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (typeof merged.isDark === 'boolean') {
      setIsDark(merged.isDark);
    }
  }, [merged.isDark]);

  // Subtle flame pulse & primary button sheen loop
  useEffect(() => {
    const flameLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(flamePulse, {
          toValue: 1.12,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(flamePulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const sheenLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(2200),
        Animated.timing(primarySheen, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(primarySheen, {
          toValue: -1,
          duration: 0,
          useNativeDriver: true,
        }),
        Animated.delay(3200),
      ])
    );

    flameLoop.start();
    sheenLoop.start();
    return () => {
      flameLoop.stop();
      sheenLoop.stop();
    };
  }, [flamePulse, primarySheen]);

  const showToast = useCallback(
    (msg: string) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToastMessage(msg);
      toastAnim.setValue(0);
      Animated.spring(toastAnim, {
        toValue: 1,
        friction: 7,
        tension: 120,
        useNativeDriver: true,
      }).start();

      toastTimerRef.current = setTimeout(() => {
        Animated.timing(toastAnim, {
          toValue: 0,
          duration: 220,
          useNativeDriver: true,
        }).start(() => setToastMessage(null));
      }, 2200);
    },
    [toastAnim]
  );

  // Smooth real-growth animation (from startPct -> endPct) crossing 4 color tiers live
  const animateCompletionGrowth = useCallback(
    (
      fromPct: number,
      toPct: number,
      durationMs: number,
      onComplete?: () => void
    ) => {
      if (growthRafRef.current !== null) {
        cancelAnimationFrame(growthRafRef.current);
        growthRafRef.current = null;
      }

      const startVal = clampPercentage(fromPct);
      const endVal = clampPercentage(toPct);
      const startTime = Date.now();

      const step = () => {
        const elapsed = Date.now() - startTime;
        const t = Math.min(1, elapsed / durationMs);
        // Cubic ease-out for organic ring growth
        const eased = 1 - Math.pow(1 - t, 3);
        const current = startVal + (endVal - startVal) * eased;
        setDisplayCompletion(current);

        if (t < 1) {
          growthRafRef.current = requestAnimationFrame(step);
        } else {
          growthRafRef.current = null;
          setDisplayCompletion(endVal);
          onComplete?.();
        }
      };

      growthRafRef.current = requestAnimationFrame(step);
    },
    []
  );

  const runChoreographedEntrance = useCallback(
    (targetPct: number, launchShower: boolean) => {
      greetingAnim.setValue(0);
      cardsAnim.setValue(0);
      actionsAnim.setValue(0);
      streakDotAnims.forEach((a) => a.setValue(0));

      Animated.stagger(95, [
        Animated.timing(greetingAnim, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(cardsAnim, {
          toValue: 1,
          duration: 440,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(actionsAnim, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();

      Animated.stagger(
        55,
        streakDotAnims.map((a) =>
          Animated.spring(a, {
            toValue: 1,
            friction: 6,
            tension: 120,
            useNativeDriver: true,
          })
        )
      ).start();

      animateCompletionGrowth(1, targetPct, 950);

      if (launchShower) {
        const tier = getTierForCompletion(targetPct);
        setTimeout(() => {
          const { x, y } = medallionCenterRef.current;
          showerRef.current?.launchFullCelebration(x, y, tier.ringStops);
          if (soundEnabled) {
            merged.onPlayChime?.();
          }
        }, 260);
      }
    },
    [
      actionsAnim,
      animateCompletionGrowth,
      cardsAnim,
      greetingAnim,
      merged,
      soundEnabled,
      streakDotAnims,
    ]
  );

  useEffect(() => {
    runChoreographedEntrance(initialCompletion, true);
    return () => {
      if (growthRafRef.current !== null) cancelAnimationFrame(growthRafRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleReplay = useCallback(() => {
    setReplayTrigger((n) => n + 1);
    runChoreographedEntrance(targetCompletion, true);
  }, [runChoreographedEntrance, targetCompletion]);

  const handleSetCompletionInstant = useCallback(
    (pct: number, withCelebration = false) => {
      const clamped = clampPercentage(pct);
      if (growthRafRef.current !== null) {
        cancelAnimationFrame(growthRafRef.current);
        growthRafRef.current = null;
      }
      setTargetCompletion(clamped);
      setDisplayCompletion(clamped);

      if (withCelebration) {
        const tier = getTierForCompletion(clamped);
        const { x, y } = medallionCenterRef.current;
        showerRef.current?.launchFullCelebration(x, y, tier.ringStops);
      }
    },
    []
  );

  const handleCircleTap = useCallback(() => {
    const tier = getTierForCompletion(displayCompletion);
    const { x, y } = medallionCenterRef.current;
    showerRef.current?.launchMedallionBurst(x, y, tier.ringStops);
    if (soundEnabled) {
      merged.onPlayChime?.();
    }
  }, [displayCompletion, merged, soundEnabled]);

  const handleMedallionContainerLayout = useCallback((event: LayoutChangeEvent) => {
    const { x, y, width, height } = event.nativeEvent.layout;
    medallionCenterRef.current = {
      x: x + width / 2,
      y: y + height / 2,
    };
  }, []);

  const handleCyclePlannedMinutes = useCallback(() => {
    const idx = PLANNED_MINUTE_PRESETS.indexOf(
      plannedMinutes as (typeof PLANNED_MINUTE_PRESETS)[number]
    );
    const nextVal = PLANNED_MINUTE_PRESETS[(idx + 1) % PLANNED_MINUTE_PRESETS.length];
    setPlannedMinutes(nextVal);
    showToast(`${UI_LABELS[language].toastPlanUpdated}: ${nextVal}m`);
  }, [language, plannedMinutes, showToast]);

  const handleMarkAsCompleted = useCallback(() => {
    const startPct = Math.round(displayCompletion);
    setTargetCompletion(100);
    animateCompletionGrowth(startPct, 100, 760, () => {
      const tier = getTierForCompletion(100);
      const { x, y } = medallionCenterRef.current;
      showerRef.current?.launchFullCelebration(x, y, tier.ringStops);
      if (soundEnabled) {
        merged.onPlayChime?.();
      }
      if (merged.onMarkCompleted) {
        merged.onMarkCompleted(plannedMinutes * 60);
      } else {
        showToast(UI_LABELS[language].toastMarked);
      }
    });
  }, [
    animateCompletionGrowth,
    displayCompletion,
    language,
    merged,
    plannedMinutes,
    showToast,
    soundEnabled,
  ]);

  const liveTier = useMemo(
    () => getTierForCompletion(displayCompletion),
    [displayCompletion]
  );
  const roundedCompletion = Math.round(displayCompletion);
  const isFullComplete = targetCompletion >= 100 && roundedCompletion >= 100;

  const greetingCopy = TIER_GREETINGS[language][liveTier.key];
  const labels = UI_LABELS[language];

  const derivedFocusedSeconds = useMemo(() => {
    if (
      typeof merged.focusedSeconds === 'number' &&
      targetCompletion === initialCompletion &&
      plannedMinutes === initialPlannedMinutes
    ) {
      return merged.focusedSeconds;
    }
    return Math.round((plannedMinutes * 60 * roundedCompletion) / 100);
  }, [
    initialCompletion,
    initialPlannedMinutes,
    merged.focusedSeconds,
    plannedMinutes,
    roundedCompletion,
    targetCompletion,
  ]);

  const displayedStreakDays = isFullComplete ? baseStreakDays + 1 : baseStreakDays;

  const palette = useMemo(
    () => ({
      bg: isDark ? '#0B1020' : '#F8F9FD',
      title: isDark ? '#F8FAFC' : '#0F172A',
      subtitle: isDark ? '#94A3B8' : '#64748B',
      cardBg: isDark ? 'rgba(18, 26, 46, 0.86)' : 'rgba(255, 255, 255, 0.90)',
      cardBorder: isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(226, 232, 240, 0.92)',
      mutedLabel: isDark ? '#94A3B8' : '#64748B',
      barTrack: isDark ? 'rgba(255,255,255,0.10)' : '#E2E8F0',
      secBtnBg: isDark ? 'rgba(22, 31, 56, 0.92)' : 'rgba(255, 255, 255, 0.94)',
      secBtnBorder: isDark ? 'rgba(255, 255, 255, 0.11)' : '#E2E8F0',
      secBtnText: isDark ? '#E2E8F0' : '#1E293B',
      controlBarBg: isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.92)',
    }),
    [isDark]
  );

  const primarySheenTranslate = primarySheen.interpolate({
    inputRange: [-1, 1],
    outputRange: [-180, 360],
  });

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: palette.bg }]}
      edges={['top', 'bottom']}
    >
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={palette.bg}
      />

      <View
        style={[styles.screenRoot, { backgroundColor: palette.bg }]}
        onTouchMove={(e) => {
          showerRef.current?.applyTouchWind(
            e.nativeEvent.pageX,
            e.nativeEvent.pageY
          );
        }}
        onTouchEnd={() => showerRef.current?.resetTouchWind()}
        onTouchCancel={() => showerRef.current?.resetTouchWind()}
      >
        {/* Static 5-Layer "Dynamic Flow State" Background */}
        <DynamicFlowBackground isDark={isDark} haloColor={liveTier.haloColor} />

        {/* Optional Prototype Test Control Bar */}
        {showTestControls && (
          <View
            style={[
              styles.testControlWrap,
              {
                backgroundColor: palette.controlBarBg,
                borderBottomColor: palette.cardBorder,
              },
            ]}
          >
            <View style={styles.testControlRow}>
              <Pressable
                onPress={() => setIsDark((d) => !d)}
                style={[styles.testChip, { borderColor: palette.cardBorder }]}
              >
                <Text style={[styles.testChipText, { color: palette.title }]}>
                  {isDark ? 'Light' : 'Dark'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  setLanguage((l) => (l === 'hinglish' ? 'english' : 'hinglish'))
                }
                style={[styles.testChip, { borderColor: palette.cardBorder }]}
              >
                <Text style={[styles.testChipText, { color: palette.title }]}>
                  {language === 'hinglish' ? 'Hinglish' : 'English'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setSoundEnabled((s) => !s)}
                style={[styles.testChip, { borderColor: palette.cardBorder }]}
              >
                <Text style={[styles.testChipText, { color: palette.title }]}>
                  {soundEnabled ? 'Sound On' : 'Muted'}
                </Text>
              </Pressable>

              <Pressable
                onPress={handleReplay}
                style={[styles.testChip, styles.replayChip]}
              >
                <Text style={styles.replayChipText}>Replay</Text>
              </Pressable>
            </View>

            <View style={styles.tierPresetRow}>
              <Text style={[styles.tierLabel, { color: palette.mutedLabel }]}>
                Focus: {roundedCompletion}%
              </Text>
              <View style={styles.tierBtnGroup}>
                {[
                  { label: '1-25%', val: 18 },
                  { label: '26-50%', val: 42 },
                  { label: '51-75%', val: 68 },
                  { label: '76-100%', val: 100 },
                ].map((item) => {
                  const active =
                    roundedCompletion >= getTierForCompletion(item.val).min &&
                    roundedCompletion <= getTierForCompletion(item.val).max;
                  const itemTier = getTierForCompletion(item.val);
                  return (
                    <Pressable
                      key={item.label}
                      onPress={() => handleSetCompletionInstant(item.val, true)}
                      style={[
                        styles.tierPresetBtn,
                        active && { backgroundColor: itemTier.sliderFill },
                      ]}
                    >
                      <Text
                        style={[
                          styles.tierPresetText,
                          { color: active ? '#FFFFFF' : palette.mutedLabel },
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        )}

        {/* Main Scrollable Content (No Top Header) */}
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {/* Centered 3D Medallion + Lotus + Overlapping Badge */}
          <View
            style={styles.heroMedallionSlot}
            onLayout={handleMedallionContainerLayout}
          >
            <FocusMedallion
              displayCompletion={displayCompletion}
              tier={liveTier}
              isDark={isDark}
              replayTrigger={replayTrigger}
              onCircleTap={handleCircleTap}
            />
          </View>

          {/* Dynamic Tier-Synced Greeting Lines */}
          <Animated.View
            style={[
              styles.greetingWrap,
              {
                opacity: greetingAnim,
                transform: [
                  {
                    translateY: greetingAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [14, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <Text style={[styles.greetingTitle, { color: palette.title }]}>
              {greetingCopy.title}
            </Text>
            <Text style={[styles.greetingSubtitle, { color: palette.subtitle }]}>
              {greetingCopy.subtitle}
            </Text>
          </Animated.View>

          {/* 2 Innovative Cards: Focused Time & Streak */}
          <Animated.View
            style={[
              styles.cardsRow,
              {
                opacity: cardsAnim,
                transform: [
                  {
                    translateY: cardsAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [18, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            {/* Card 1: Focused Time (Single-line Focused Time / Planned Time) */}
            <Pressable
              onPress={handleCyclePlannedMinutes}
              style={({ pressed }) => [
                styles.metricCard,
                {
                  backgroundColor: palette.cardBg,
                  borderColor: palette.cardBorder,
                  transform: [{ scale: pressed ? 0.985 : 1 }],
                },
              ]}
            >
              <LinearGradient
                colors={
                  isDark
                    ? ['rgba(52,211,153,0.10)', 'rgba(18,26,46,0)']
                    : ['rgba(204,244,238,0.42)', 'rgba(255,255,255,0)']
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />

              <Text style={[styles.cardHeaderLabel, { color: palette.mutedLabel }]}>
                {labels.focusedTime}
              </Text>

              {/* Exact Single-Line Focused Time / Planned Time preserving original font sizes */}
              <View style={styles.focusedInlineRow}>
                <Text
                  style={[styles.focusedValueText, { color: palette.title }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {formatFocusedDuration(derivedFocusedSeconds)}
                </Text>
                <Text
                  style={[styles.plannedInlineText, { color: palette.mutedLabel }]}
                  numberOfLines={1}
                >
                  {' '}
                  / {plannedMinutes}m ↻
                </Text>
              </View>

              <View style={styles.cardMetaRow}>
                <Text
                  style={[
                    styles.paceLabelText,
                    { color: isDark ? liveTier.pillTextDark : liveTier.pillTextLight },
                  ]}
                  numberOfLines={1}
                >
                  {greetingCopy.paceLabel}
                </Text>
                <Text style={[styles.cardPctText, { color: palette.mutedLabel }]}>
                  {roundedCompletion}%
                </Text>
              </View>

              <View style={[styles.microBarTrack, { backgroundColor: palette.barTrack }]}>
                <View
                  style={[
                    styles.microBarFill,
                    {
                      width: `${roundedCompletion}%`,
                      backgroundColor: liveTier.barColor,
                    },
                  ]}
                />
              </View>
            </Pressable>

            {/* Card 2: Streak (No "Almost locked" badge; "+1 Today" only at 100%) */}
            <View
              style={[
                styles.metricCard,
                {
                  backgroundColor: palette.cardBg,
                  borderColor: palette.cardBorder,
                },
              ]}
            >
              <LinearGradient
                colors={
                  isDark
                    ? ['rgba(251,146,60,0.10)', 'rgba(18,26,46,0)']
                    : ['rgba(254,243,199,0.52)', 'rgba(255,255,255,0)']
                }
                start={{ x: 1, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={StyleSheet.absoluteFill}
              />

              <View style={styles.streakTopRow}>
                <Text style={[styles.cardHeaderLabel, { color: palette.mutedLabel }]}>
                  {labels.streak}
                </Text>
                {isFullComplete && (
                  <View
                    style={[
                      styles.plusTodayPill,
                      {
                        backgroundColor: isDark
                          ? 'rgba(16,185,129,0.22)'
                          : '#DCFCE7',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.plusTodayText,
                        { color: isDark ? '#6EE7B7' : '#047857' },
                      ]}
                    >
                      {labels.plusOneToday}
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.streakValueRow}>
                <Animated.View style={{ transform: [{ scale: flamePulse }] }}>
                  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                    <Path
                      d="M12.3 2.4C12.3 2.4 7 7.6 7 13.2a5.2 5.2 0 0 0 10.4 0c0-2.6-1.3-4.8-2.6-6.5-.2 1.8-1.1 2.8-2.3 2.8-1.1 0-1.4-1.5-.2-7.1Z"
                      fill="#F97316"
                    />
                    <Path
                      d="M12.2 10.2c-.8 1.5-2.2 2.7-2.2 4.5a2.3 2.3 0 0 0 4.6 0c0-1.4-.9-2.8-2.4-4.5Z"
                      fill="#FDE047"
                    />
                  </Svg>
                </Animated.View>
                <Text style={[styles.streakValueText, { color: palette.title }]}>
                  {displayedStreakDays} {labels.days}
                </Text>
              </View>

              {/* 7-Day Micro Dot Tracker */}
              <View style={styles.weekDotsRow}>
                {DAY_LABELS.map((day, index) => {
                  const isToday = index === 6;
                  const activePast = !isToday && weeklyHistory[index];
                  const todayCompleted = isToday && isFullComplete;

                  const dotColor = todayCompleted
                    ? '#10B981'
                    : activePast
                    ? '#F59E0B'
                    : isToday
                    ? '#FBBF24'
                    : isDark
                    ? 'rgba(255,255,255,0.16)'
                    : '#CBD5E1';

                  return (
                    <Animated.View
                      key={`${day}-${index}`}
                      style={[
                        styles.dayDotCol,
                        {
                          opacity: streakDotAnims[index],
                          transform: [{ scale: streakDotAnims[index] }],
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.dayDot,
                          { backgroundColor: dotColor },
                          todayCompleted && styles.todayDotGlow,
                        ]}
                      />
                      <Text style={[styles.dayDotLabel, { color: palette.mutedLabel }]}>
                        {day}
                      </Text>
                    </Animated.View>
                  );
                })}
              </View>
            </View>
          </Animated.View>

          {/* Action Buttons Block */}
          <Animated.View
            style={[
              styles.actionsWrap,
              {
                opacity: actionsAnim,
                transform: [
                  {
                    translateY: actionsAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [18, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            {/* Row 1: Conditional Primary Action(s) */}
            {isFullComplete ? (
              <Pressable
                onPress={() => {
                  if (merged.onStartAnotherSession) {
                    merged.onStartAnotherSession();
                  } else {
                    showToast(labels.toastStarting);
                  }
                }}
                style={({ pressed }) => [
                  styles.primaryBtnShadow,
                  { transform: [{ scale: pressed ? 0.985 : 1 }] },
                ]}
              >
                <LinearGradient
                  colors={['#6366F1', '#5B4CE6', '#4F46E5']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.primaryFullBtn}
                >
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.btnSheenStrip,
                      {
                        transform: [
                          { translateX: primarySheenTranslate },
                          { rotate: '20deg' },
                        ],
                      },
                    ]}
                  />
                  <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
                    <Path
                      d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10Z"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                    />
                    <Path d="M10 8.5l6 3.5-6 3.5v-7Z" fill="#FFFFFF" />
                  </Svg>
                  <Text style={styles.primaryBtnText} numberOfLines={1}>
                    {labels.startAnother}
                  </Text>
                </LinearGradient>
              </Pressable>
            ) : (
              <View style={styles.conditionalTwoBtnRow}>
                {/* Resume Button */}
                <Pressable
                  onPress={() => {
                    if (merged.onResumeSession) {
                      merged.onResumeSession(roundedCompletion);
                    } else {
                      showToast(labels.toastResuming);
                    }
                  }}
                  style={({ pressed }) => [
                    styles.halfBtnFlex,
                    styles.primaryBtnShadow,
                    { transform: [{ scale: pressed ? 0.98 : 1 }] },
                  ]}
                >
                  <LinearGradient
                    colors={['#6366F1', '#5B4CE6', '#4F46E5']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.primaryHalfBtn}
                  >
                    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                      <Path d="M7 5.5l12 6.5-12 6.5v-13Z" fill="#FFFFFF" />
                    </Svg>
                    <Text
                      style={styles.primaryHalfBtnText}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {labels.resume}
                    </Text>
                  </LinearGradient>
                </Pressable>

                {/* Mark as Completed Button */}
                <Pressable
                  onPress={handleMarkAsCompleted}
                  style={({ pressed }) => [
                    styles.halfBtnFlex,
                    styles.completeBtnShadow,
                    { transform: [{ scale: pressed ? 0.98 : 1 }] },
                  ]}
                >
                  <LinearGradient
                    colors={['#10B981', '#059669']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.primaryHalfBtn}
                  >
                    <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                      <Path
                        d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10Z"
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                      <Path
                        d="M8.5 12.2l2.3 2.3 4.8-5"
                        stroke="#FFFFFF"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </Svg>
                    <Text
                      style={styles.primaryHalfBtnText}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {labels.markCompleted}
                    </Text>
                  </LinearGradient>
                </Pressable>
              </View>
            )}

            {/* Row 2: Exact Sequence — Statistics | Share | Home (No Modals/Popups) */}
            <View style={styles.secondaryThreeRow}>
              {/* 1. Statistics */}
              <Pressable
                onPress={() => {
                  if (merged.onPressStatistics) {
                    merged.onPressStatistics();
                  } else {
                    showToast(labels.toastStats);
                  }
                }}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  {
                    backgroundColor: palette.secBtnBg,
                    borderColor: palette.secBtnBorder,
                    transform: [{ scale: pressed ? 0.97 : 1 }],
                  },
                ]}
              >
                <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                  <Rect x="4" y="13" width="3.5" height="7" rx="1" stroke="#6366F1" strokeWidth="1.9" />
                  <Rect x="10.25" y="9" width="3.5" height="11" rx="1" stroke="#6366F1" strokeWidth="1.9" />
                  <Rect x="16.5" y="5" width="3.5" height="15" rx="1" stroke="#6366F1" strokeWidth="1.9" />
                </Svg>
                <Text
                  style={[styles.secondaryBtnText, { color: palette.secBtnText }]}
                  numberOfLines={1}
                >
                  {labels.statistics}
                </Text>
              </Pressable>

              {/* 2. Share */}
              <Pressable
                onPress={() => {
                  if (merged.onPressShare) {
                    merged.onPressShare();
                  } else {
                    showToast(labels.toastShare);
                  }
                }}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  {
                    backgroundColor: palette.secBtnBg,
                    borderColor: palette.secBtnBorder,
                    transform: [{ scale: pressed ? 0.97 : 1 }],
                  },
                ]}
              >
                <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98"
                    stroke="#7C3AED"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
                <Text
                  style={[styles.secondaryBtnText, { color: palette.secBtnText }]}
                  numberOfLines={1}
                >
                  {labels.share}
                </Text>
              </Pressable>

              {/* 3. Home */}
              <Pressable
                onPress={() => {
                  if (merged.onPressHome) {
                    merged.onPressHome();
                  } else {
                    showToast(labels.toastHome);
                  }
                }}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  {
                    backgroundColor: palette.secBtnBg,
                    borderColor: palette.secBtnBorder,
                    transform: [{ scale: pressed ? 0.97 : 1 }],
                  },
                ]}
              >
                <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5Z"
                    stroke="#059669"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
                <Text
                  style={[styles.secondaryBtnText, { color: palette.secBtnText }]}
                  numberOfLines={1}
                >
                  {labels.home}
                </Text>
              </Pressable>
            </View>
          </Animated.View>
        </ScrollView>

        {/* 60/120fps Celebration Shower Overlay (Non-blocking pointerEvents="none") */}
        <CelebrationShower
          ref={showerRef}
          width={screenWidth}
          height={screenHeight}
        />

        {/* Lightweight Floating Toast */}
        {toastMessage && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.toastContainer,
              {
                opacity: toastAnim,
                transform: [
                  {
                    translateY: toastAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [14, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <Text style={styles.toastText}>{toastMessage}</Text>
          </Animated.View>
        )}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  screenRoot: {
    flex: 1,
  },
  testControlWrap: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
    zIndex: 10,
  },
  testControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  testChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  testChipText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  replayChip: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  replayChipText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#B45309',
  },
  tierPresetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  tierLabel: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  tierBtnGroup: {
    flexDirection: 'row',
    gap: 4,
  },
  tierPresetBtn: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(148,163,184,0.14)',
  },
  tierPresetText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingTop: 28,
    paddingBottom: 24,
  },
  heroMedallionSlot: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  greetingWrap: {
    alignItems: 'center',
    paddingHorizontal: 10,
    marginBottom: 24,
  },
  greetingTitle: {
    fontSize: 26,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.4,
    lineHeight: 32,
  },
  greetingSubtitle: {
    marginTop: 8,
    fontSize: 13.5,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 310,
  },
  cardsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 18,
  },
  metricCard: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 3,
  },
  cardHeaderLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  focusedInlineRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: 10,
  },
  focusedValueText: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  plannedInlineText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  cardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  paceLabelText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardPctText: {
    fontSize: 11,
    fontWeight: '700',
  },
  microBarTrack: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  microBarFill: {
    height: '100%',
    borderRadius: 999,
  },
  streakTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  plusTodayPill: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 999,
    marginTop: -6,
  },
  plusTodayText: {
    fontSize: 9.5,
    fontWeight: '800',
  },
  streakValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 12,
  },
  streakValueText: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  weekDotsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dayDotCol: {
    alignItems: 'center',
    gap: 4,
  },
  dayDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
  },
  todayDotGlow: {
    borderWidth: 2,
    borderColor: '#A7F3D0',
  },
  dayDotLabel: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  actionsWrap: {
    gap: 11,
  },
  primaryBtnShadow: {
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 5,
  },
  completeBtnShadow: {
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 14,
    elevation: 5,
  },
  primaryFullBtn: {
    height: 48,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    overflow: 'hidden',
  },
  btnSheenStrip: {
    position: 'absolute',
    top: -12,
    bottom: -12,
    width: 56,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  conditionalTwoBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  halfBtnFlex: {
    flex: 1,
  },
  primaryHalfBtn: {
    height: 48,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  primaryHalfBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  secondaryThreeRow: {
    flexDirection: 'row',
    gap: 9,
  },
  secondaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  secondaryBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  toastContainer: {
    position: 'absolute',
    bottom: 24,
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    zIndex: 40,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
  },
});

export default FocusCompletionScreen;
