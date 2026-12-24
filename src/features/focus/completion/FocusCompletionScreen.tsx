/* eslint-disable react-hooks/immutability -- Reanimated shared values coordinate UI-thread animations without re-renders. */
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import Reanimated, {
  Easing as ReanimatedEasing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getResponsiveLayoutInfo,
  useResponsiveLayout,
} from '../../../../study-sakha-design-system-native/src/theme/tokens/dimensions';
import { ResponsiveContainer, SplitView } from '../../../../components/layout';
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

export interface CompletionLayoutMetrics {
  medallionSize: number;
  outerRingOverhang: number;
  horizontalPadding: number;
  contentMaxWidth: number;
  scrollPaddingTop: number;
  scrollPaddingBottom: number;
  heroToGreetingGap: number;
  sectionGap: number;
  isTablet: boolean;
  isCompactHeight: boolean;
}

export function computeCompletionLayoutMetrics({
  screenWidth,
  screenHeight,
  insetTop,
  insetBottom,
  showTestControls,
}: {
  screenWidth: number;
  screenHeight: number;
  insetTop: number;
  insetBottom: number;
  showTestControls: boolean;
}): CompletionLayoutMetrics {
  const safeScreenWidth = Number.isFinite(screenWidth) && screenWidth > 0 ? screenWidth : 360;
  const safeScreenHeight = Number.isFinite(screenHeight) && screenHeight > 0 ? screenHeight : 780;
  const safeInsetTop = Number.isFinite(insetTop) && insetTop >= 0 ? insetTop : 0;
  const safeInsetBottom = Number.isFinite(insetBottom) && insetBottom >= 0 ? insetBottom : 0;

  const testBarReserve = showTestControls ? 82 : 0;
  const usableHeight = Math.max(480, safeScreenHeight - safeInsetTop - safeInsetBottom - testBarReserve);
  const responsive = getResponsiveLayoutInfo(safeScreenWidth, safeScreenHeight);
  const isTablet = responsive.isTabletOrLarger;
  const isCompactHeight = usableHeight < 640;

  const horizontalPadding = isTablet
    ? Math.min(48, Math.round(safeScreenWidth * 0.06))
    : safeScreenWidth < 360
      ? 14
      : 18;
  const contentMaxWidth = Math.max(
    240,
    isTablet
      ? Math.min(580, safeScreenWidth - horizontalPadding * 2)
      : safeScreenWidth - horizontalPadding * 2,
  );

  const scrollPaddingTop = isCompactHeight ? 8 : isTablet ? 22 : 12;
  const scrollPaddingBottom = isCompactHeight ? 10 : isTablet ? 22 : 14;
  const heroToGreetingGap = isCompactHeight ? 10 : isTablet ? 20 : 14;
  const sectionGap = isCompactHeight ? 12 : isTablet ? 20 : 16;

  // Vertical reserve for greeting, metric cards, two action rows, gaps, and outer padding
  const estimatedChromeHeight = isCompactHeight ? 352 : isTablet ? 416 : 386;
  const availableHeroFootprint = usableHeight - estimatedChromeHeight;

  // Outer orbital ring & percentage badge extend ~14/208 beyond medallionSize on top & bottom
  const maxByHeight = Math.floor(availableHeroFootprint / 1.135);
  const maxOuterWidth = Math.min(safeScreenWidth - 24, isTablet ? 520 : safeScreenWidth - 24);
  const maxByWidth = Math.floor(maxOuterWidth * (208 / 236));
  const maxCap = isTablet ? 400 : 340;
  const medallionSize = Math.max(196, Math.min(maxCap, maxByHeight, maxByWidth));
  const outerRingOverhang = Math.ceil((medallionSize * 28) / 208 / 2);

  return {
    medallionSize,
    outerRingOverhang,
    horizontalPadding,
    contentMaxWidth,
    scrollPaddingTop,
    scrollPaddingBottom,
    heroToGreetingGap,
    sectionGap,
    isTablet,
    isCompactHeight,
  };
}

interface ScreenPalette {
  bg: string;
  title: string;
  subtitle: string;
  cardBg: string;
  cardBorder: string;
  mutedLabel: string;
  barTrack: string;
  secBtnBg: string;
  secBtnBorder: string;
  secBtnText: string;
  controlBarBg: string;
}

const DEFAULT_WEEKLY_HISTORY: [boolean, boolean, boolean, boolean, boolean, boolean, boolean] = [
  true,
  true,
  true,
  true,
  true,
  true,
  false,
];

const CardBackdropGradient = memo<{ isDark: boolean; variant: 'focused' | 'streak' }>(
  ({ isDark, variant }) => (
    <LinearGradient
      colors={
        variant === 'focused'
          ? isDark
            ? ['rgba(52,211,153,0.10)', 'rgba(18,26,46,0)']
            : ['rgba(204,244,238,0.42)', 'rgba(255,255,255,0)']
          : isDark
            ? ['rgba(251,146,60,0.10)', 'rgba(18,26,46,0)']
            : ['rgba(254,243,199,0.52)', 'rgba(255,255,255,0)']
      }
      start={variant === 'focused' ? { x: 0, y: 0 } : { x: 1, y: 0 }}
      end={variant === 'focused' ? { x: 1, y: 1 } : { x: 0, y: 1 }}
      style={StyleSheet.absoluteFill}
    />
  )
);

CardBackdropGradient.displayName = 'CardBackdropGradient';

interface GreetingSectionProps {
  greetingAnim: Animated.Value;
  title: string;
  subtitle: string;
  palette: ScreenPalette;
}

const GreetingSection: React.FC<GreetingSectionProps> = memo(
  ({ greetingAnim, title, subtitle, palette }) => (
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
      <Text style={[styles.greetingTitle, { color: palette.title }]}>{title}</Text>
      <Text style={[styles.greetingSubtitle, { color: palette.subtitle }]}>{subtitle}</Text>
    </Animated.View>
  )
);

GreetingSection.displayName = 'GreetingSection';

interface FocusedTimeCardProps {
  isDark: boolean;
  palette: ScreenPalette;
  focusedTimeLabel: string;
  derivedFocusedSeconds: number;
  plannedMinutes: number;
  paceLabel: string;
  pillTextColor: string;
  roundedCompletion: number;
  barColor: string;
  progressSV: SharedValue<number>;
  onCyclePlannedMinutes: () => void;
}

const FocusedTimeCard: React.FC<FocusedTimeCardProps> = memo(
  ({
    isDark,
    palette,
    focusedTimeLabel,
    derivedFocusedSeconds,
    plannedMinutes,
    paceLabel,
    pillTextColor,
    roundedCompletion,
    barColor,
    progressSV,
    onCyclePlannedMinutes,
  }) => {
    const barWidthSV = useSharedValue(120);

    const handleBarTrackLayout = useCallback(
      (event: LayoutChangeEvent) => {
        const w = event.nativeEvent.layout.width;
        if (Number.isFinite(w) && w > 0) {
          barWidthSV.value = w;
        }
      },
      [barWidthSV]
    );

    const microBarAnimatedStyle = useAnimatedStyle(() => {
      'worklet';
      const rawPct = Number.isFinite(progressSV.value) ? progressSV.value : 1;
      const scale = Math.max(0.01, Math.min(1, rawPct / 100));
      const trackW = Number.isFinite(barWidthSV.value) && barWidthSV.value > 0 ? barWidthSV.value : 120;
      return {
        transform: [{ translateX: -trackW * (1 - scale) * 0.5 }, { scaleX: scale }],
      };
    });

    return (
      <Pressable
        onPress={onCyclePlannedMinutes}
        style={({ pressed }) => [
          styles.metricCard,
          {
            backgroundColor: palette.cardBg,
            borderColor: palette.cardBorder,
            transform: [{ scale: pressed ? 0.985 : 1 }],
          },
        ]}
      >
        <CardBackdropGradient isDark={isDark} variant="focused" />

        <Text style={[styles.cardHeaderLabel, { color: palette.mutedLabel }]}>
          {focusedTimeLabel}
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
          <Text style={[styles.plannedInlineText, { color: palette.mutedLabel }]} numberOfLines={1}>
            {' '}
            / {plannedMinutes}m ↻
          </Text>
        </View>

        <View style={styles.cardMetaRow}>
          <Text style={[styles.paceLabelText, { color: pillTextColor }]} numberOfLines={1}>
            {paceLabel}
          </Text>
          <Text style={[styles.cardPctText, { color: palette.mutedLabel }]}>
            {roundedCompletion}%
          </Text>
        </View>

        <View
          style={[styles.microBarTrack, { backgroundColor: palette.barTrack }]}
          onLayout={handleBarTrackLayout}
        >
          <Reanimated.View
            style={[
              styles.microBarFill,
              { backgroundColor: barColor },
              microBarAnimatedStyle,
            ]}
          />
        </View>
      </Pressable>
    );
  }
);

FocusedTimeCard.displayName = 'FocusedTimeCard';

interface StreakCardProps {
  isDark: boolean;
  palette: ScreenPalette;
  streakLabel: string;
  plusOneTodayLabel: string;
  daysLabel: string;
  isFullComplete: boolean;
  displayedStreakDays: number;
  weeklyHistory: [boolean, boolean, boolean, boolean, boolean, boolean, boolean];
  flamePulse: Animated.Value;
  streakDotAnims: Animated.Value[];
}

const StreakCard: React.FC<StreakCardProps> = memo(
  ({
    isDark,
    palette,
    streakLabel,
    plusOneTodayLabel,
    daysLabel,
    isFullComplete,
    displayedStreakDays,
    weeklyHistory,
    flamePulse,
    streakDotAnims,
  }) => (
    <View
      style={[
        styles.metricCard,
        {
          backgroundColor: palette.cardBg,
          borderColor: palette.cardBorder,
        },
      ]}
    >
      <CardBackdropGradient isDark={isDark} variant="streak" />

      <View style={styles.streakTopRow}>
        <Text style={[styles.cardHeaderLabel, { color: palette.mutedLabel }]}>{streakLabel}</Text>
        {isFullComplete && (
          <View
            style={[
              styles.plusTodayPill,
              {
                backgroundColor: isDark ? 'rgba(16,185,129,0.22)' : '#DCFCE7',
              },
            ]}
          >
            <Text
              style={[
                styles.plusTodayText,
                { color: isDark ? '#6EE7B7' : '#047857' },
              ]}
            >
              {plusOneTodayLabel}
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
          {displayedStreakDays} {daysLabel}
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
              <Text style={[styles.dayDotLabel, { color: palette.mutedLabel }]}>{day}</Text>
            </Animated.View>
          );
        })}
      </View>
    </View>
  )
);

StreakCard.displayName = 'StreakCard';

interface ActionsSectionProps {
  actionsAnim: Animated.Value;
  primarySheen: Animated.Value;
  isFullComplete: boolean;
  palette: ScreenPalette;
  labels: (typeof UI_LABELS)['english'];
  onStartAnother: () => void;
  onResume: () => void;
  onMarkAsCompleted: () => void;
  onStatistics: () => void;
  onShare: () => void;
  onHome: () => void;
}

const ActionsSection: React.FC<ActionsSectionProps> = memo(
  ({
    actionsAnim,
    primarySheen,
    isFullComplete,
    palette,
    labels,
    onStartAnother,
    onResume,
    onMarkAsCompleted,
    onStatistics,
    onShare,
    onHome,
  }) => {
    const primarySheenTranslate = primarySheen.interpolate({
      inputRange: [-1, 1],
      outputRange: [-180, 360],
    });

    return (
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
            onPress={onStartAnother}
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
                    transform: [{ translateX: primarySheenTranslate }, { rotate: '20deg' }],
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
              onPress={onResume}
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
                <Text style={styles.primaryHalfBtnText} numberOfLines={1} adjustsFontSizeToFit>
                  {labels.resume}
                </Text>
              </LinearGradient>
            </Pressable>

            {/* Mark as Completed Button */}
            <Pressable
              onPress={onMarkAsCompleted}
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
                <Text style={styles.primaryHalfBtnText} numberOfLines={1} adjustsFontSizeToFit>
                  {labels.markCompleted}
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
        )}

        {/* Row 2: Exact Sequence — Statistics | Share | Home */}
        <View style={styles.secondaryThreeRow}>
          {/* 1. Statistics */}
          <Pressable
            onPress={onStatistics}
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
            <Text style={[styles.secondaryBtnText, { color: palette.secBtnText }]} numberOfLines={1}>
              {labels.statistics}
            </Text>
          </Pressable>

          {/* 2. Share */}
          <Pressable
            onPress={onShare}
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
            <Text style={[styles.secondaryBtnText, { color: palette.secBtnText }]} numberOfLines={1}>
              {labels.share}
            </Text>
          </Pressable>

          {/* 3. Home */}
          <Pressable
            onPress={onHome}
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
            <Text style={[styles.secondaryBtnText, { color: palette.secBtnText }]} numberOfLines={1}>
              {labels.home}
            </Text>
          </Pressable>
        </View>
      </Animated.View>
    );
  }
);

ActionsSection.displayName = 'ActionsSection';

export const FocusCompletionScreen: React.FC<FocusCompletionScreenProps> = (props) => {
  const routeParams = props.route?.params;
  const initialCompletion = clampPercentage(
    props.initialCompletion ?? routeParams?.initialCompletion ?? 100
  );
  const initialPlannedMinutes = props.plannedMinutes ?? routeParams?.plannedMinutes ?? 45;
  const propFocusedSeconds = props.focusedSeconds ?? routeParams?.focusedSeconds;
  const baseStreakDays = props.currentStreakDays ?? routeParams?.currentStreakDays ?? 12;
  const weeklyHistory =
    props.weeklyStreakHistory ?? routeParams?.weeklyStreakHistory ?? DEFAULT_WEEKLY_HISTORY;
  const propInitialLanguage = props.initialLanguage ?? routeParams?.initialLanguage ?? 'hinglish';
  const propIsDark = props.isDark ?? routeParams?.isDark;
  const showTestControls = props.showTestControls ?? routeParams?.showTestControls ?? false;

  const {
    width: rawScreenWidth,
    height: rawScreenHeight,
    isMedium,
    isLandscape,
    isExpandedOrLarger,
  } = useResponsiveLayout();
  const isTwoPaneCompletion = isExpandedOrLarger || (isMedium && isLandscape);
  const screenWidth = Number.isFinite(rawScreenWidth) && rawScreenWidth > 0 ? rawScreenWidth : 360;
  const screenHeight = Number.isFinite(rawScreenHeight) && rawScreenHeight > 0 ? rawScreenHeight : 780;
  const insets = useSafeAreaInsets();
  const layoutMetrics = useMemo(
    () =>
      computeCompletionLayoutMetrics({
        screenWidth,
        screenHeight,
        insetTop: insets.top,
        insetBottom: insets.bottom,
        showTestControls,
      }),
    [insets.bottom, insets.top, screenHeight, screenWidth, showTestControls]
  );

  const [localIsDark, setLocalIsDark] = useState<boolean>(propIsDark ?? false);
  const isDark = typeof propIsDark === 'boolean' ? propIsDark : localIsDark;
  const [language, setLanguage] = useState<CompletionLanguage>(propInitialLanguage);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [targetCompletion, setTargetCompletion] = useState<number>(initialCompletion);
  const [roundedCompletion, setRoundedCompletion] = useState<number>(1);
  const [plannedMinutes, setPlannedMinutes] = useState<number>(initialPlannedMinutes);
  const [replayTrigger, setReplayTrigger] = useState<number>(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showerRef = useRef<CelebrationShowerHandle>(null);
  const medallionCenterRef = useRef<{ x: number; y: number }>({
    x: screenWidth / 2,
    y: 175,
  });
  const growthRafRef = useRef<number | null>(null);
  const entranceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const entranceAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const dotsAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const isMountedRef = useRef<boolean>(true);
  const roundedCompletionRef = useRef<number>(1);
  const soundEnabledRef = useRef<boolean>(soundEnabled);

  const callbacksRef = useRef({
    onStartAnotherSession: props.onStartAnotherSession,
    onResumeSession: props.onResumeSession,
    onMarkCompleted: props.onMarkCompleted,
    onPressStatistics: props.onPressStatistics,
    onPressShare: props.onPressShare,
    onPressHome: props.onPressHome,
    onPlayChime: props.onPlayChime,
  });

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    callbacksRef.current = {
      onStartAnotherSession: props.onStartAnotherSession,
      onResumeSession: props.onResumeSession,
      onMarkCompleted: props.onMarkCompleted,
      onPressStatistics: props.onPressStatistics,
      onPressShare: props.onPressShare,
      onPressHome: props.onPressHome,
      onPlayChime: props.onPlayChime,
    };
  }, [
    props.onMarkCompleted,
    props.onPlayChime,
    props.onPressHome,
    props.onPressShare,
    props.onPressStatistics,
    props.onResumeSession,
    props.onStartAnotherSession,
    soundEnabled,
  ]);

  // UI-thread completion value for silky 60/120fps ring & progress bar sweeps
  const progressSV = useSharedValue(1);

  const [toastAnim] = useState(() => new Animated.Value(0));
  const [greetingAnim] = useState(() => new Animated.Value(0));
  const [cardsAnim] = useState(() => new Animated.Value(0));
  const [actionsAnim] = useState(() => new Animated.Value(0));
  const [primarySheen] = useState(() => new Animated.Value(-1));
  const [streakDotAnims] = useState(() => DAY_LABELS.map(() => new Animated.Value(0)));
  const [flamePulse] = useState(() => new Animated.Value(1));

  // Subtle flame pulse & primary button sheen loop
  useEffect(() => {
    const flameLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(flamePulse, {
          toValue: 1.12,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          isInteraction: false,
          useNativeDriver: true,
        }),
        Animated.timing(flamePulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          isInteraction: false,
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
          isInteraction: false,
          useNativeDriver: true,
        }),
        Animated.timing(primarySheen, {
          toValue: -1,
          duration: 0,
          isInteraction: false,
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
        if (!isMountedRef.current) return;
        Animated.timing(toastAnim, {
          toValue: 0,
          duration: 220,
          useNativeDriver: true,
        }).start(() => {
          if (isMountedRef.current) {
            setToastMessage(null);
          }
        });
      }, 2200);
    },
    [toastAnim]
  );

  // Smooth real-growth animation: ring & bar run on UI thread via progressSV;
  // JS only updates integer readout when Math.round changes.
  const animateCompletionGrowth = useCallback(
    (fromPct: number, toPct: number, durationMs: number, onComplete?: () => void) => {
      if (growthRafRef.current !== null) {
        cancelAnimationFrame(growthRafRef.current);
        growthRafRef.current = null;
      }

      const startVal = clampPercentage(fromPct);
      const endVal = clampPercentage(toPct);
      const safeDurationMs = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 1;

      progressSV.value = startVal;
      progressSV.value = withTiming(endVal, {
        duration: safeDurationMs,
        easing: ReanimatedEasing.out(ReanimatedEasing.cubic),
      });

      if (roundedCompletionRef.current !== startVal) {
        roundedCompletionRef.current = startVal;
        setRoundedCompletion(startVal);
      }

      const startTime = Date.now();
      const step = () => {
        if (!isMountedRef.current) return;
        const elapsed = Date.now() - startTime;
        const t = Math.min(1, Math.max(0, elapsed / safeDurationMs));
        const eased = 1 - Math.pow(1 - t, 3);
        const currentRounded = Math.round(startVal + (endVal - startVal) * eased);

        if (currentRounded !== roundedCompletionRef.current) {
          roundedCompletionRef.current = currentRounded;
          setRoundedCompletion(currentRounded);
        }

        if (t < 1) {
          growthRafRef.current = requestAnimationFrame(step);
        } else {
          growthRafRef.current = null;
          if (roundedCompletionRef.current !== endVal) {
            roundedCompletionRef.current = endVal;
            setRoundedCompletion(endVal);
          }
          onComplete?.();
        }
      };

      growthRafRef.current = requestAnimationFrame(step);
    },
    [progressSV]
  );

  const runChoreographedEntrance = useCallback(
    (targetPct: number, launchShower: boolean) => {
      if (entranceTimerRef.current) {
        clearTimeout(entranceTimerRef.current);
        entranceTimerRef.current = null;
      }
      entranceAnimRef.current?.stop();
      dotsAnimRef.current?.stop();

      greetingAnim.setValue(0);
      cardsAnim.setValue(0);
      actionsAnim.setValue(0);
      streakDotAnims.forEach((a) => a.setValue(0));

      const entranceAnim = Animated.stagger(95, [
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
      ]);
      entranceAnimRef.current = entranceAnim;
      entranceAnim.start();

      const dotsAnim = Animated.stagger(
        55,
        streakDotAnims.map((a) =>
          Animated.spring(a, {
            toValue: 1,
            friction: 6,
            tension: 120,
            useNativeDriver: true,
          })
        )
      );
      dotsAnimRef.current = dotsAnim;
      dotsAnim.start();

      animateCompletionGrowth(1, targetPct, 950);

      if (launchShower) {
        const tier = getTierForCompletion(targetPct);
        entranceTimerRef.current = setTimeout(() => {
          entranceTimerRef.current = null;
          if (!isMountedRef.current) return;
          const { x, y } = medallionCenterRef.current;
          showerRef.current?.launchFullCelebration(x, y, tier.ringStops);
          if (soundEnabledRef.current) {
            callbacksRef.current.onPlayChime?.();
          }
        }, 260);
      }
    },
    [actionsAnim, animateCompletionGrowth, cardsAnim, greetingAnim, streakDotAnims]
  );

  useEffect(() => {
    isMountedRef.current = true;
    runChoreographedEntrance(initialCompletion, true);
    return () => {
      isMountedRef.current = false;
      entranceAnimRef.current?.stop();
      dotsAnimRef.current?.stop();
      toastAnim.stopAnimation();
      if (entranceTimerRef.current) {
        clearTimeout(entranceTimerRef.current);
        entranceTimerRef.current = null;
      }
      if (growthRafRef.current !== null) {
        cancelAnimationFrame(growthRafRef.current);
        growthRafRef.current = null;
      }
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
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
      progressSV.value = clamped;
      roundedCompletionRef.current = clamped;
      setTargetCompletion(clamped);
      setRoundedCompletion(clamped);

      if (withCelebration) {
        const tier = getTierForCompletion(clamped);
        const { x, y } = medallionCenterRef.current;
        showerRef.current?.launchFullCelebration(x, y, tier.ringStops);
      }
    },
    [progressSV]
  );

  const handleCircleTap = useCallback(() => {
    const tier = getTierForCompletion(roundedCompletionRef.current);
    const { x, y } = medallionCenterRef.current;
    showerRef.current?.launchMedallionBurst(x, y, tier.ringStops);
    if (soundEnabledRef.current) {
      callbacksRef.current.onPlayChime?.();
    }
  }, []);

  const handleMedallionContainerLayout = useCallback((event: LayoutChangeEvent) => {
    const { x, y, width, height } = event.nativeEvent.layout;
    if (
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      Number.isFinite(width) &&
      Number.isFinite(height)
    ) {
      medallionCenterRef.current = {
        x: x + width / 2,
        y: y + height / 2,
      };
    }
  }, []);

  const handleCyclePlannedMinutes = useCallback(() => {
    setPlannedMinutes((prev) => {
      const idx = PLANNED_MINUTE_PRESETS.indexOf(
        prev as (typeof PLANNED_MINUTE_PRESETS)[number]
      );
      const nextVal = PLANNED_MINUTE_PRESETS[(idx + 1) % PLANNED_MINUTE_PRESETS.length];
      showToast(`${UI_LABELS[language].toastPlanUpdated}: ${nextVal}m`);
      return nextVal;
    });
  }, [language, showToast]);

  const handleMarkAsCompleted = useCallback(() => {
    const startPct = roundedCompletionRef.current;
    setTargetCompletion(100);
    animateCompletionGrowth(startPct, 100, 760, () => {
      const tier = getTierForCompletion(100);
      const { x, y } = medallionCenterRef.current;
      showerRef.current?.launchFullCelebration(x, y, tier.ringStops);
      if (soundEnabledRef.current) {
        callbacksRef.current.onPlayChime?.();
      }
      if (callbacksRef.current.onMarkCompleted) {
        callbacksRef.current.onMarkCompleted(plannedMinutes * 60);
      } else {
        showToast(UI_LABELS[language].toastMarked);
      }
    });
  }, [animateCompletionGrowth, language, plannedMinutes, showToast]);

  const labels = UI_LABELS[language];

  const handleStartAnother = useCallback(() => {
    if (callbacksRef.current.onStartAnotherSession) {
      callbacksRef.current.onStartAnotherSession();
    } else {
      showToast(labels.toastStarting);
    }
  }, [labels.toastStarting, showToast]);

  const handleResume = useCallback(() => {
    if (callbacksRef.current.onResumeSession) {
      callbacksRef.current.onResumeSession(roundedCompletionRef.current);
    } else {
      showToast(labels.toastResuming);
    }
  }, [labels.toastResuming, showToast]);

  const handleStatistics = useCallback(() => {
    if (callbacksRef.current.onPressStatistics) {
      callbacksRef.current.onPressStatistics();
    } else {
      showToast(labels.toastStats);
    }
  }, [labels.toastStats, showToast]);

  const handleShare = useCallback(() => {
    if (callbacksRef.current.onPressShare) {
      callbacksRef.current.onPressShare();
    } else {
      showToast(labels.toastShare);
    }
  }, [labels.toastShare, showToast]);

  const handleHome = useCallback(() => {
    if (callbacksRef.current.onPressHome) {
      callbacksRef.current.onPressHome();
    } else {
      showToast(labels.toastHome);
    }
  }, [labels.toastHome, showToast]);

  const liveTier = useMemo(() => getTierForCompletion(roundedCompletion), [roundedCompletion]);
  const isFullComplete = targetCompletion >= 100 && roundedCompletion >= 100;
  const greetingCopy = TIER_GREETINGS[language][liveTier.key];

  const derivedFocusedSeconds = useMemo(() => {
    if (
      typeof propFocusedSeconds === 'number' &&
      targetCompletion === initialCompletion &&
      plannedMinutes === initialPlannedMinutes
    ) {
      return propFocusedSeconds;
    }
    return Math.round((plannedMinutes * 60 * roundedCompletion) / 100);
  }, [
    initialCompletion,
    initialPlannedMinutes,
    plannedMinutes,
    propFocusedSeconds,
    roundedCompletion,
    targetCompletion,
  ]);

  const displayedStreakDays = isFullComplete ? baseStreakDays + 1 : baseStreakDays;

  const palette = useMemo<ScreenPalette>(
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

  const handleRootTouchMove = useCallback(
    (e: { nativeEvent: { pageX: number; pageY: number } }) => {
      showerRef.current?.applyTouchWind(e.nativeEvent.pageX, e.nativeEvent.pageY);
    },
    []
  );

  const handleRootTouchEnd = useCallback(() => {
    showerRef.current?.resetTouchWind();
  }, []);

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: palette.bg }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={palette.bg}
      />

      <View
        style={[styles.screenRoot, { backgroundColor: palette.bg }]}
        onTouchMove={handleRootTouchMove}
        onTouchEnd={handleRootTouchEnd}
        onTouchCancel={handleRootTouchEnd}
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
                onPress={() => setLocalIsDark((d) => !d)}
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
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingHorizontal: layoutMetrics.horizontalPadding,
              paddingTop: layoutMetrics.scrollPaddingTop,
              paddingBottom: layoutMetrics.scrollPaddingBottom,
            },
          ]}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {(() => {
            const medallionNode = (
              <View
                style={[
                  styles.heroMedallionSlot,
                  {
                    paddingVertical: layoutMetrics.outerRingOverhang,
                    marginBottom: isTwoPaneCompletion ? 0 : layoutMetrics.heroToGreetingGap,
                  },
                ]}
                onLayout={handleMedallionContainerLayout}
              >
                <FocusMedallion
                  progressSV={progressSV}
                  roundedCompletion={roundedCompletion}
                  tier={liveTier}
                  isDark={isDark}
                  replayTrigger={replayTrigger}
                  onCircleTap={handleCircleTap}
                  size={layoutMetrics.medallionSize}
                />
              </View>
            );

            const detailsNode = (
              <View
                style={[
                  styles.bottomContentStack,
                  {
                    maxWidth: isTwoPaneCompletion ? 520 : layoutMetrics.contentMaxWidth,
                    gap: layoutMetrics.sectionGap,
                  },
                ]}
              >
                {/* Dynamic Tier-Synced Greeting Lines */}
                <GreetingSection
                  greetingAnim={greetingAnim}
                  title={greetingCopy.title}
                  subtitle={greetingCopy.subtitle}
                  palette={palette}
                />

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
                  <FocusedTimeCard
                    isDark={isDark}
                    palette={palette}
                    focusedTimeLabel={labels.focusedTime}
                    derivedFocusedSeconds={derivedFocusedSeconds}
                    plannedMinutes={plannedMinutes}
                    paceLabel={greetingCopy.paceLabel}
                    pillTextColor={isDark ? liveTier.pillTextDark : liveTier.pillTextLight}
                    roundedCompletion={roundedCompletion}
                    barColor={liveTier.barColor}
                    progressSV={progressSV}
                    onCyclePlannedMinutes={handleCyclePlannedMinutes}
                  />

                  <StreakCard
                    isDark={isDark}
                    palette={palette}
                    streakLabel={labels.streak}
                    plusOneTodayLabel={labels.plusOneToday}
                    daysLabel={labels.days}
                    isFullComplete={isFullComplete}
                    displayedStreakDays={displayedStreakDays}
                    weeklyHistory={weeklyHistory}
                    flamePulse={flamePulse}
                    streakDotAnims={streakDotAnims}
                  />
                </Animated.View>

                <ActionsSection
                  actionsAnim={actionsAnim}
                  primarySheen={primarySheen}
                  isFullComplete={isFullComplete}
                  palette={palette}
                  labels={labels}
                  onStartAnother={handleStartAnother}
                  onResume={handleResume}
                  onMarkAsCompleted={handleMarkAsCompleted}
                  onStatistics={handleStatistics}
                  onShare={handleShare}
                  onHome={handleHome}
                />
              </View>
            );

            if (isTwoPaneCompletion) {
              return (
                <ResponsiveContainer
                  maxWidth={1020}
                  padded={false}
                  style={{ flexGrow: 1 }}
                  contentStyle={{ flexGrow: 1, justifyContent: 'center' }}
                >
                  <SplitView
                    testID="completion-split-view"
                    splitAt="expanded"
                    splitInLandscapeMedium
                    showDivider={false}
                    gap={28}
                    leftRatio={0.46}
                    stackOnCompact
                    leftPaneStyle={{ justifyContent: 'center', alignItems: 'center' }}
                    rightPaneStyle={{ justifyContent: 'center' }}
                    leftPane={medallionNode}
                    rightPane={detailsNode}
                  />
                </ResponsiveContainer>
              );
            }

            return (
              <>
                {medallionNode}
                {detailsNode}
              </>
            );
          })()}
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

FocusCompletionScreen.displayName = 'FocusCompletionScreen';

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
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroMedallionSlot: {
    flexGrow: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomContentStack: {
    width: '100%',
    alignSelf: 'center',
  },
  greetingWrap: {
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  greetingTitle: {
    fontSize: 26,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.4,
    lineHeight: 32,
  },
  greetingSubtitle: {
    marginTop: 6,
    fontSize: 13.5,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 320,
  },
  cardsRow: {
    flexDirection: 'row',
    gap: 12,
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
    width: '100%',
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
