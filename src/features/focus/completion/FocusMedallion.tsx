import React, { memo, useCallback, useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  GestureResponderEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Reanimated, {
  cancelAnimation,
  Easing as ReanimatedEasing,
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient as SvgLinearGradient,
  Path,
  Stop,
} from 'react-native-svg';
import { RealisticLotus } from './RealisticLotus';
import { TierIconName, TierVisualConfig } from './types';

const BASE_MEDALLION_SIZE = 208;
const RING_RADIUS = 84;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const AnimatedCircle = Reanimated.createAnimatedComponent(Circle);

interface FocusMedallionProps {
  /** UI-thread shared completion value (1 to 100) driving smooth 60/120fps arc sweep */
  progressSV: SharedValue<number>;
  /** Integer completion percentage (1 to 100) for badge text */
  roundedCompletion: number;
  tier: TierVisualConfig;
  isDark: boolean;
  replayTrigger: number;
  onCircleTap: () => void;
  /** Responsive medallion diameter (scales all concentric layers proportionally from 208dp base) */
  size?: number;
}

const TierBadgeIcon: React.FC<{ name: TierIconName; size?: number }> = memo(({ name, size = 13 }) => {
  if (name === 'flame') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M12 2.5C12 2.5 7 7.8 7 13a5 5 0 0 0 10 0c0-2.5-1.2-4.6-2.4-6.2-.2 1.7-1.1 2.7-2.2 2.7C11.4 9.5 11 8 12 2.5Z"
          fill="#FFFFFF"
        />
      </Svg>
    );
  }
  if (name === 'bolt') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path d="M13 2L4.5 13.5H11L10 22L19.5 10.5H13L13 2Z" fill="#FFFFFF" />
      </Svg>
    );
  }
  if (name === 'star') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M12 2.6l2.85 5.77 6.37.93-4.61 4.49 1.09 6.35L12 17.14l-5.7 3 1.09-6.35L2.78 9.3l6.37-.93L12 2.6Z"
          fill="#FFFFFF"
        />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 13l4.2 4.2L19 7.4"
        stroke="#FFFFFF"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
});

TierBadgeIcon.displayName = 'TierBadgeIcon';

const BadgePercentageText = memo<{ value: number; fontSize: number }>(({ value, fontSize }) => (
  <Text style={[styles.badgeText, { fontSize }]}>{value}%</Text>
));

BadgePercentageText.displayName = 'BadgePercentageText';

interface MedallionBadgeProps {
  tier: TierVisualConfig;
  roundedCompletion: number;
  badgeScale: Animated.Value;
  medallionScale: number;
}

const MedallionBadge: React.FC<MedallionBadgeProps> = memo(
  ({ tier, roundedCompletion, badgeScale, medallionScale }) => {
    const badgeScaleFactor = Math.min(1.32, Math.max(0.95, medallionScale));
    const iconSize = Math.round(13 * badgeScaleFactor);
    const fontSize = Math.round(13.5 * badgeScaleFactor * 10) / 10;

    return (
      <Animated.View
        pointerEvents="none"
        style={[
          styles.badgeAnchor,
          {
            bottom: -Math.round(14 * medallionScale),
            transform: [{ scale: badgeScale }],
            shadowColor: tier.badgeShadow,
          },
        ]}
      >
        <LinearGradient
          colors={tier.badgeGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.badgePill,
            {
              gap: Math.round(5 * badgeScaleFactor),
              paddingHorizontal: Math.round(15 * badgeScaleFactor),
              paddingVertical: Math.round(6 * badgeScaleFactor),
              borderWidth: 1.4 * Math.min(1.25, badgeScaleFactor),
            },
          ]}
        >
          <View
            style={[
              styles.badgeTopSheen,
              {
                left: Math.round(8 * badgeScaleFactor),
                right: Math.round(8 * badgeScaleFactor),
                height: Math.round(10 * badgeScaleFactor),
              },
            ]}
          />
          <TierBadgeIcon name={tier.icon} size={iconSize} />
          <BadgePercentageText value={roundedCompletion} fontSize={fontSize} />
        </LinearGradient>
      </Animated.View>
    );
  }
);

MedallionBadge.displayName = 'MedallionBadge';

interface ProgressRingSvgProps {
  progressSV: SharedValue<number>;
  tier: TierVisualConfig;
  isDark: boolean;
  size: number;
}

const ProgressRingSvg: React.FC<ProgressRingSvgProps> = memo(({ progressSV, tier, isDark, size }) => {
  const dashOffsetSV = useDerivedValue(() => {
    'worklet';
    const raw = Number.isFinite(progressSV.value) ? progressSV.value : 1;
    const clamped = Math.max(1, Math.min(100, raw));
    return RING_CIRCUMFERENCE * (1 - clamped / 100);
  });

  const bloomAnimatedProps = useAnimatedProps(() => ({
    strokeDashoffset: dashOffsetSV.value,
  }));
  const mainArcAnimatedProps = useAnimatedProps(() => ({
    strokeDashoffset: dashOffsetSV.value,
  }));
  const sheenAnimatedProps = useAnimatedProps(() => ({
    strokeDashoffset: dashOffsetSV.value,
  }));

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 208 208"
      style={[StyleSheet.absoluteFill, styles.progressRingLayer]}
    >
      <Defs>
        <SvgLinearGradient id="ringMainGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor={tier.ringStops[0]} />
          <Stop offset="50%" stopColor={tier.ringStops[1]} />
          <Stop offset="100%" stopColor={tier.ringStops[2]} />
        </SvgLinearGradient>
        <SvgLinearGradient id="ringSpecularGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.82" />
          <Stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.22" />
          <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.58" />
        </SvgLinearGradient>
      </Defs>

      {/* Recessed 3D Track Groove */}
      <Circle
        cx="104"
        cy="104"
        r={RING_RADIUS}
        fill="none"
        stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(148,163,184,0.18)'}
        strokeWidth="12"
      />
      <Circle
        cx="104"
        cy="104"
        r={RING_RADIUS}
        fill="none"
        stroke={isDark ? 'rgba(0,0,0,0.35)' : 'rgba(15,23,42,0.05)'}
        strokeWidth="9"
      />

      {/* Soft Colored Bloom Under-Glow */}
      <G transform="rotate(-90 104 104)">
        <AnimatedCircle
          cx="104"
          cy="104"
          r={RING_RADIUS}
          fill="none"
          stroke={tier.glowColor}
          strokeWidth="18"
          strokeLinecap="round"
          strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
          animatedProps={bloomAnimatedProps}
          opacity="0.55"
        />

        {/* Main Cylindrical Glossy Progress Arc */}
        <AnimatedCircle
          cx="104"
          cy="104"
          r={RING_RADIUS}
          fill="none"
          stroke="url(#ringMainGrad)"
          strokeWidth="11.5"
          strokeLinecap="round"
          strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
          animatedProps={mainArcAnimatedProps}
        />

        {/* Specular Top Sheen Synced to Progress */}
        <AnimatedCircle
          cx="104"
          cy="104"
          r={RING_RADIUS}
          fill="none"
          stroke="url(#ringSpecularGrad)"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
          animatedProps={sheenAnimatedProps}
        />
      </G>
    </Svg>
  );
});

ProgressRingSvg.displayName = 'ProgressRingSvg';

interface MedallionOrbitalBodyProps {
  progressSV: SharedValue<number>;
  tier: TierVisualConfig;
  isDark: boolean;
  replayTrigger: number;
  onCircleTap: () => void;
  size: number;
}

const MedallionOrbitalBody: React.FC<MedallionOrbitalBodyProps> = memo(
  ({ progressSV, tier, isDark, replayTrigger, onCircleTap, size }) => {
    const scale = size / BASE_MEDALLION_SIZE;
    const medallionRadius = size / 2;
    const outerPlateSize = Math.round(size * (204 / BASE_MEDALLION_SIZE));
    const outerOrbitSize = Math.round(size * (236 / BASE_MEDALLION_SIZE));
    const innerOrbitSize = Math.round(size * (154 / BASE_MEDALLION_SIZE));
    const innerCoreSize = Math.round(size * (132 / BASE_MEDALLION_SIZE));
    const lotusSize = Math.round(102 * scale);

    const [breatheAnim] = useState(() => new Animated.Value(0));
    const [tapBounce] = useState(() => new Animated.Value(1));
    const [sheenProgress] = useState(() => new Animated.Value(-1));
    const outerOrbitDeg = useSharedValue(0);
    const innerOrbitDeg = useSharedValue(0);

    // Continuous ambient animations (breathing and crystal glass sheen)
    useEffect(() => {
      const breatheLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(breatheAnim, {
            toValue: 1,
            duration: 2400,
            easing: Easing.inOut(Easing.sin),
            isInteraction: false,
            useNativeDriver: true,
          }),
          Animated.timing(breatheAnim, {
            toValue: 0,
            duration: 2400,
            easing: Easing.inOut(Easing.sin),
            isInteraction: false,
            useNativeDriver: true,
          }),
        ])
      );

      const sheenLoop = Animated.loop(
        Animated.sequence([
          Animated.delay(2600),
          Animated.timing(sheenProgress, {
            toValue: 1,
            duration: 1400,
            easing: Easing.inOut(Easing.cubic),
            isInteraction: false,
            useNativeDriver: true,
          }),
          Animated.timing(sheenProgress, {
            toValue: -1,
            duration: 0,
            isInteraction: false,
            useNativeDriver: true,
          }),
          Animated.delay(3400),
        ])
      );

      breatheLoop.start();
      sheenLoop.start();

      return () => {
        breatheLoop.stop();
        sheenLoop.stop();
      };
    }, [breatheAnim, sheenProgress]);

    // Dedicated mount-only continuous orbital loops (UI-thread Reanimated: clockwise outer, counter-clockwise inner)
    useEffect(() => {
      outerOrbitDeg.value = 0;
      innerOrbitDeg.value = 0;

      outerOrbitDeg.value = withRepeat(
        withTiming(360, {
          duration: 24000,
          easing: ReanimatedEasing.linear,
        }),
        -1,
        false
      );

      innerOrbitDeg.value = withRepeat(
        withTiming(-360, {
          duration: 32000,
          easing: ReanimatedEasing.linear,
        }),
        -1,
        false
      );

      return () => {
        cancelAnimation(outerOrbitDeg);
        cancelAnimation(innerOrbitDeg);
        tapBounce.stopAnimation();
      };
      // Mount-only by design: shared values are stable across tier, replay, and ring progress updates.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handlePress = useCallback(
      (event: GestureResponderEvent) => {
        // Strictly verify the tap landed inside the circular medallion radius
        const { locationX, locationY } = event.nativeEvent;
        const dx = locationX - medallionRadius;
        const dy = locationY - medallionRadius;
        if (dx * dx + dy * dy > medallionRadius * medallionRadius) {
          return;
        }

        tapBounce.stopAnimation();
        Animated.sequence([
          Animated.timing(tapBounce, {
            toValue: 0.94,
            duration: 95,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.spring(tapBounce, {
            toValue: 1,
            friction: 4.5,
            tension: 160,
            useNativeDriver: true,
          }),
        ]).start();

        onCircleTap();
      },
      [medallionRadius, onCircleTap, tapBounce]
    );

    const breatheScale = breatheAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [1, 1.016],
    });
    const breatheTranslateY = breatheAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0, -3],
    });
    const outerOrbitAnimatedStyle = useAnimatedStyle(() => {
      'worklet';
      return {
        transform: [{ rotate: `${outerOrbitDeg.value}deg` }],
      };
    });
    const innerOrbitAnimatedStyle = useAnimatedStyle(() => {
      'worklet';
      return {
        transform: [{ rotate: `${innerOrbitDeg.value}deg` }],
      };
    });
    const sheenTranslateX = sheenProgress.interpolate({
      inputRange: [-1, 1],
      outputRange: [-Math.round(160 * scale), Math.round(160 * scale)],
    });

    return (
      <Animated.View
        style={{
          transform: [
            { translateY: breatheTranslateY },
            { scale: breatheScale },
          ],
        }}
      >
        <Animated.View style={{ transform: [{ scale: tapBounce }] }}>
          <Pressable
            onPress={handlePress}
            accessibilityRole="button"
            accessibilityLabel="Focus completion medallion. Tap circle to celebrate."
            style={[
              styles.medallionHitCircle,
              {
                width: size,
                height: size,
                borderRadius: medallionRadius,
              },
            ]}
          >
            {/* Outer Frosted Glass Plate (isolated so Android elevation does not cover orbital/ring layers) */}
            <View pointerEvents="none" collapsable={false} style={styles.outerPlateLayer}>
              <View
                style={[
                  styles.outerFrostedPlate,
                  {
                    width: outerPlateSize,
                    height: outerPlateSize,
                    borderRadius: outerPlateSize / 2,
                  },
                  isDark ? styles.outerFrostedPlateDark : styles.outerFrostedPlateLight,
                ]}
              />
            </View>

            {/* Clockwise Outer Orbital Dots & Dotted Ring */}
            <Reanimated.View
              pointerEvents="none"
              collapsable={false}
              renderToHardwareTextureAndroid
              style={[
                styles.orbitLayer,
                { width: outerOrbitSize, height: outerOrbitSize },
                outerOrbitAnimatedStyle,
              ]}
            >
              <Svg width={outerOrbitSize} height={outerOrbitSize} viewBox="0 0 236 236">
                <Circle
                  cx="118"
                  cy="118"
                  r="112"
                  fill="none"
                  stroke={isDark ? 'rgba(148,163,184,0.22)' : 'rgba(99,102,241,0.18)'}
                  strokeWidth="1.2"
                  strokeDasharray="2 9"
                />
                <Circle cx="118" cy="6" r="3.4" fill={tier.ringStops[1]} opacity="0.9" />
                <Circle cx="222" cy="154" r="2.8" fill="#F59E0B" opacity="0.85" />
                <Circle cx="26" cy="168" r="2.4" fill="#A78BFA" opacity="0.82" />
                <Circle cx="36" cy="54" r="2.1" fill="#34D399" opacity="0.8" />
              </Svg>
            </Reanimated.View>

            {/* Progress Ring SVG driven on UI thread via Reanimated */}
            <ProgressRingSvg progressSV={progressSV} tier={tier} isDark={isDark} size={size} />

            {/* Counter-Clockwise Inner Chronometer Dotted Ring */}
            <Reanimated.View
              pointerEvents="none"
              collapsable={false}
              renderToHardwareTextureAndroid
              style={[
                styles.innerOrbitLayer,
                { width: innerOrbitSize, height: innerOrbitSize },
                innerOrbitAnimatedStyle,
              ]}
            >
              <Svg width={innerOrbitSize} height={innerOrbitSize} viewBox="0 0 154 154">
                <Circle
                  cx="77"
                  cy="77"
                  r="72"
                  fill="none"
                  stroke={isDark ? 'rgba(203,213,225,0.22)' : 'rgba(99,102,241,0.22)'}
                  strokeWidth="1.25"
                  strokeDasharray="1.5 6.5"
                />
                <Circle cx="77" cy="5" r="2.2" fill={isDark ? '#E2E8F0' : '#FFFFFF'} />
                <Circle cx="77" cy="149" r="1.9" fill={tier.ringStops[1]} opacity="0.85" />
              </Svg>
            </Reanimated.View>

            {/* Inner 3D Crystal / Porcelain Medallion Core */}
            <View
              pointerEvents="none"
              style={[
                styles.innerPorcelainCore,
                {
                  width: innerCoreSize,
                  height: innerCoreSize,
                  borderRadius: innerCoreSize / 2,
                },
                isDark ? styles.innerPorcelainDark : styles.innerPorcelainLight,
              ]}
            >
              <LinearGradient
                colors={
                  isDark
                    ? ['#1F2A48', '#151D35', '#10162A']
                    : ['#FFFFFF', '#F6F4FF', '#ECE8FF']
                }
                start={{ x: 0.2, y: 0.1 }}
                end={{ x: 0.85, y: 0.95 }}
                style={StyleSheet.absoluteFill}
              />

              {/* Top Glass Dome Reflection */}
              <LinearGradient
                colors={
                  isDark
                    ? ['rgba(255,255,255,0.14)', 'rgba(255,255,255,0)']
                    : ['rgba(255,255,255,0.92)', 'rgba(255,255,255,0)']
                }
                style={[
                  styles.glassDomeHighlight,
                  {
                    top: Math.round(4 * scale),
                    left: Math.round(16 * scale),
                    right: Math.round(16 * scale),
                    height: Math.round(52 * scale),
                    borderRadius: Math.round(40 * scale),
                  },
                ]}
              />

              {/* Periodic Crystal Glass Sheen Sweep */}
              <Animated.View
                style={[
                  styles.glassSheenWrap,
                  {
                    top: -Math.round(30 * scale),
                    bottom: -Math.round(30 * scale),
                    width: Math.round(44 * scale),
                    transform: [
                      { translateX: sheenTranslateX },
                      { rotate: '24deg' },
                    ],
                  },
                ]}
              >
                <LinearGradient
                  colors={[
                    'rgba(255,255,255,0)',
                    isDark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.58)',
                    'rgba(255,255,255,0)',
                  ]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={styles.glassSheenBand}
                />
              </Animated.View>

              {/* 6-Layer Realistic Breathing Lotus */}
              <RealisticLotus size={lotusSize} replayTrigger={replayTrigger} />
            </View>
          </Pressable>
        </Animated.View>
      </Animated.View>
    );
  }
);

MedallionOrbitalBody.displayName = 'MedallionOrbitalBody';

export const FocusMedallion: React.FC<FocusMedallionProps> = memo(
  ({
    progressSV,
    roundedCompletion,
    tier,
    isDark,
    replayTrigger,
    onCircleTap,
    size = BASE_MEDALLION_SIZE,
  }) => {
    const safeSize = Number.isFinite(size) && size > 0 ? size : BASE_MEDALLION_SIZE;
    const safeRoundedCompletion = Number.isFinite(roundedCompletion)
      ? Math.max(1, Math.min(100, Math.round(roundedCompletion)))
      : 1;
    const medallionScale = safeSize / BASE_MEDALLION_SIZE;
    const [entranceScale] = useState(() => new Animated.Value(0.86));
    const [entranceOpacity] = useState(() => new Animated.Value(0));
    const [badgeScale] = useState(() => new Animated.Value(0.6));

    // Choreographed spring entrance on mount and Replay
    useEffect(() => {
      entranceScale.setValue(0.84);
      entranceOpacity.setValue(0);
      badgeScale.setValue(0.6);

      const entranceAnim = Animated.parallel([
        Animated.spring(entranceScale, {
          toValue: 1,
          friction: 6,
          tension: 70,
          useNativeDriver: true,
        }),
        Animated.timing(entranceOpacity, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(180),
          Animated.spring(badgeScale, {
            toValue: 1,
            friction: 5,
            tension: 110,
            useNativeDriver: true,
          }),
        ]),
      ]);
      entranceAnim.start();
      return () => {
        entranceAnim.stop();
      };
    }, [replayTrigger, entranceScale, entranceOpacity, badgeScale]);

    return (
      <Animated.View
        style={[
          styles.rootContainer,
          {
            width: safeSize,
            height: safeSize,
            opacity: entranceOpacity,
            transform: [{ scale: entranceScale }],
          },
        ]}
      >
        <MedallionOrbitalBody
          progressSV={progressSV}
          tier={tier}
          isDark={isDark}
          replayTrigger={replayTrigger}
          onCircleTap={onCircleTap}
          size={safeSize}
        />

        <MedallionBadge
          tier={tier}
          roundedCompletion={safeRoundedCompletion}
          badgeScale={badgeScale}
          medallionScale={medallionScale}
        />
      </Animated.View>
    );
  }
);

FocusMedallion.displayName = 'FocusMedallion';

const styles = StyleSheet.create({
  rootContainer: {
    width: BASE_MEDALLION_SIZE,
    height: BASE_MEDALLION_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medallionHitCircle: {
    width: BASE_MEDALLION_SIZE,
    height: BASE_MEDALLION_SIZE,
    borderRadius: BASE_MEDALLION_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outerPlateLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  outerFrostedPlate: {
    position: 'absolute',
    width: BASE_MEDALLION_SIZE - 4,
    height: BASE_MEDALLION_SIZE - 4,
    borderRadius: (BASE_MEDALLION_SIZE - 4) / 2,
    borderWidth: 1.2,
  },
  outerFrostedPlateLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.54)',
    borderColor: 'rgba(255, 255, 255, 0.86)',
    shadowColor: '#6366F1',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 22,
    elevation: 6,
  },
  outerFrostedPlateDark: {
    backgroundColor: 'rgba(19, 27, 49, 0.62)',
    borderColor: 'rgba(255, 255, 255, 0.12)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.42,
    shadowRadius: 22,
    elevation: 8,
  },
  orbitLayer: {
    position: 'absolute',
    width: BASE_MEDALLION_SIZE + 28,
    height: BASE_MEDALLION_SIZE + 28,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  progressRingLayer: {
    zIndex: 3,
  },
  innerOrbitLayer: {
    position: 'absolute',
    width: 154,
    height: 154,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 4,
  },
  innerPorcelainCore: {
    width: 132,
    height: 132,
    borderRadius: 66,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    zIndex: 5,
  },
  innerPorcelainLight: {
    borderColor: 'rgba(255, 255, 255, 0.96)',
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 5,
  },
  innerPorcelainDark: {
    borderColor: 'rgba(255, 255, 255, 0.16)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 6,
  },
  glassDomeHighlight: {
    position: 'absolute',
    top: 4,
    left: 16,
    right: 16,
    height: 52,
    borderRadius: 40,
  },
  glassSheenWrap: {
    position: 'absolute',
    top: -30,
    bottom: -30,
    width: 44,
  },
  glassSheenBand: {
    flex: 1,
  },
  badgeAnchor: {
    position: 'absolute',
    bottom: -14,
    zIndex: 20,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.34,
    shadowRadius: 12,
    elevation: 7,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 15,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1.4,
    borderColor: 'rgba(255,255,255,0.62)',
    overflow: 'hidden',
  },
  badgeTopSheen: {
    position: 'absolute',
    top: 0,
    left: 8,
    right: 8,
    height: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
});
