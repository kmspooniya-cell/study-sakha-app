import React, { memo, useEffect, useRef } from 'react';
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

const MEDALLION_SIZE = 208;
const MEDALLION_RADIUS = MEDALLION_SIZE / 2;
const RING_RADIUS = 84;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface FocusMedallionProps {
  /** Live animated completion value (1 to 100) for real-growth rendering */
  displayCompletion: number;
  tier: TierVisualConfig;
  isDark: boolean;
  replayTrigger: number;
  onCircleTap: () => void;
}

const TierBadgeIcon: React.FC<{ name: TierIconName }> = memo(({ name }) => {
  if (name === 'flame') {
    return (
      <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
        <Path
          d="M12 2.5C12 2.5 7 7.8 7 13a5 5 0 0 0 10 0c0-2.5-1.2-4.6-2.4-6.2-.2 1.7-1.1 2.7-2.2 2.7C11.4 9.5 11 8 12 2.5Z"
          fill="#FFFFFF"
        />
      </Svg>
    );
  }
  if (name === 'bolt') {
    return (
      <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
        <Path d="M13 2L4.5 13.5H11L10 22L19.5 10.5H13L13 2Z" fill="#FFFFFF" />
      </Svg>
    );
  }
  if (name === 'star') {
    return (
      <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
        <Path
          d="M12 2.6l2.85 5.77 6.37.93-4.61 4.49 1.09 6.35L12 17.14l-5.7 3 1.09-6.35L2.78 9.3l6.37-.93L12 2.6Z"
          fill="#FFFFFF"
        />
      </Svg>
    );
  }
  return (
    <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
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

export const FocusMedallion: React.FC<FocusMedallionProps> = memo(
  ({ displayCompletion, tier, isDark, replayTrigger, onCircleTap }) => {
    const entranceScale = useRef(new Animated.Value(0.86)).current;
    const entranceOpacity = useRef(new Animated.Value(0)).current;
    const badgeScale = useRef(new Animated.Value(0.6)).current;
    const breatheAnim = useRef(new Animated.Value(0)).current;
    const tapBounce = useRef(new Animated.Value(1)).current;
    const outerOrbit = useRef(new Animated.Value(0)).current;
    const innerOrbit = useRef(new Animated.Value(0)).current;
    const sheenProgress = useRef(new Animated.Value(-1)).current;

    // Continuous ambient animations (breathing and crystal glass sheen)
    useEffect(() => {
      const breatheLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(breatheAnim, {
            toValue: 1,
            duration: 2400,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(breatheAnim, {
            toValue: 0,
            duration: 2400,
            easing: Easing.inOut(Easing.sin),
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
            useNativeDriver: true,
          }),
          Animated.timing(sheenProgress, {
            toValue: -1,
            duration: 0,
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

    // Dedicated mount-only continuous orbital loops (clockwise outer, counter-clockwise inner)
    useEffect(() => {
      outerOrbit.setValue(0);
      innerOrbit.setValue(0);

      const outerOrbitLoop = Animated.loop(
        Animated.timing(outerOrbit, {
          toValue: 1,
          duration: 24000,
          easing: Easing.linear,
          isInteraction: false,
          useNativeDriver: true,
        }),
        { resetBeforeIteration: true }
      );

      const innerOrbitLoop = Animated.loop(
        Animated.timing(innerOrbit, {
          toValue: 1,
          duration: 32000,
          easing: Easing.linear,
          isInteraction: false,
          useNativeDriver: true,
        }),
        { resetBeforeIteration: true }
      );

      outerOrbitLoop.start();
      innerOrbitLoop.start();

      return () => {
        outerOrbitLoop.stop();
        innerOrbitLoop.stop();
      };
      // Mount-only by design: outerOrbit and innerOrbit are stable Animated.Value refs.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Choreographed spring entrance on mount and Replay
    useEffect(() => {
      entranceScale.setValue(0.84);
      entranceOpacity.setValue(0);
      badgeScale.setValue(0.6);

      Animated.parallel([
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
      ]).start();
    }, [replayTrigger, entranceScale, entranceOpacity, badgeScale]);

    const handlePress = (event: GestureResponderEvent) => {
      // Strictly verify the tap landed inside the circular medallion radius
      const { locationX, locationY } = event.nativeEvent;
      const dx = locationX - MEDALLION_RADIUS;
      const dy = locationY - MEDALLION_RADIUS;
      if (dx * dx + dy * dy > MEDALLION_RADIUS * MEDALLION_RADIUS) {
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
    };

    const clamped = Math.max(1, Math.min(100, displayCompletion));
    const dashOffset = RING_CIRCUMFERENCE * (1 - clamped / 100);

    const breatheScale = breatheAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [1, 1.016],
    });
    const breatheTranslateY = breatheAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0, -3],
    });
    const outerRotate = outerOrbit.interpolate({
      inputRange: [0, 1],
      outputRange: ['0deg', '360deg'],
    });
    const innerRotate = innerOrbit.interpolate({
      inputRange: [0, 1],
      outputRange: ['0deg', '-360deg'],
    });
    const sheenTranslateX = sheenProgress.interpolate({
      inputRange: [-1, 1],
      outputRange: [-160, 160],
    });

    return (
      <Animated.View
        style={[
          styles.rootContainer,
          {
            opacity: entranceOpacity,
            transform: [{ scale: entranceScale }],
          },
        ]}
      >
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
              accessibilityLabel={`Focus completion ${Math.round(clamped)} percent. Tap circle to celebrate.`}
              style={styles.medallionHitCircle}
            >
              {/* Outer Frosted Glass Plate (isolated so Android elevation does not cover orbital/ring layers) */}
              <View pointerEvents="none" style={styles.outerPlateLayer}>
                <View
                  style={[
                    styles.outerFrostedPlate,
                    isDark ? styles.outerFrostedPlateDark : styles.outerFrostedPlateLight,
                  ]}
                />
              </View>

              {/* Clockwise Outer Orbital Dots & Dotted Ring */}
              <Animated.View
                pointerEvents="none"
                collapsable={false}
                renderToHardwareTextureAndroid
                style={[
                  styles.orbitLayer,
                  { transform: [{ rotate: outerRotate }] },
                ]}
              >
                <Svg width={MEDALLION_SIZE + 28} height={MEDALLION_SIZE + 28} viewBox="0 0 236 236">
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
              </Animated.View>

              {/* Progress Ring SVG (Recessed Groove + Bloom Glow + Cylindrical Arc + Specular Highlight) */}
              <Svg
                width={MEDALLION_SIZE}
                height={MEDALLION_SIZE}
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
                  <Circle
                    cx="104"
                    cy="104"
                    r={RING_RADIUS}
                    fill="none"
                    stroke={tier.glowColor}
                    strokeWidth="18"
                    strokeLinecap="round"
                    strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
                    strokeDashoffset={dashOffset}
                    opacity="0.55"
                  />

                  {/* Main Cylindrical Glossy Progress Arc */}
                  <Circle
                    cx="104"
                    cy="104"
                    r={RING_RADIUS}
                    fill="none"
                    stroke="url(#ringMainGrad)"
                    strokeWidth="11.5"
                    strokeLinecap="round"
                    strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
                    strokeDashoffset={dashOffset}
                  />

                  {/* Specular Top Sheen Synced to Progress */}
                  <Circle
                    cx="104"
                    cy="104"
                    r={RING_RADIUS}
                    fill="none"
                    stroke="url(#ringSpecularGrad)"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
                    strokeDashoffset={dashOffset}
                  />
                </G>
              </Svg>

              {/* Counter-Clockwise Inner Chronometer Dotted Ring */}
              <Animated.View
                pointerEvents="none"
                collapsable={false}
                renderToHardwareTextureAndroid
                style={[
                  styles.innerOrbitLayer,
                  { transform: [{ rotate: innerRotate }] },
                ]}
              >
                <Svg width={154} height={154} viewBox="0 0 154 154">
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
              </Animated.View>

              {/* Inner 3D Crystal / Porcelain Medallion Core */}
              <View
                pointerEvents="none"
                style={[
                  styles.innerPorcelainCore,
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
                  style={styles.glassDomeHighlight}
                />

                {/* Periodic Crystal Glass Sheen Sweep */}
                <Animated.View
                  style={[
                    styles.glassSheenWrap,
                    {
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
                <RealisticLotus size={102} replayTrigger={replayTrigger} />
              </View>
            </Pressable>
          </Animated.View>
        </Animated.View>

        {/* Overlapping 3D Glossy Percentage Badge positioned slightly below the ring */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.badgeAnchor,
            {
              transform: [{ scale: badgeScale }],
              shadowColor: tier.badgeShadow,
            },
          ]}
        >
          <LinearGradient
            colors={tier.badgeGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.badgePill}
          >
            <View style={styles.badgeTopSheen} />
            <TierBadgeIcon name={tier.icon} />
            <Text style={styles.badgeText}>{Math.round(clamped)}%</Text>
          </LinearGradient>
        </Animated.View>
      </Animated.View>
    );
  }
);

const styles = StyleSheet.create({
  rootContainer: {
    width: MEDALLION_SIZE,
    height: MEDALLION_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  medallionHitCircle: {
    width: MEDALLION_SIZE,
    height: MEDALLION_SIZE,
    borderRadius: MEDALLION_RADIUS,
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
    width: MEDALLION_SIZE - 4,
    height: MEDALLION_SIZE - 4,
    borderRadius: (MEDALLION_SIZE - 4) / 2,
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
    width: MEDALLION_SIZE + 28,
    height: MEDALLION_SIZE + 28,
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
