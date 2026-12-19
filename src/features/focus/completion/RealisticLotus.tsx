import React, { memo, useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';

interface RealisticLotusProps {
  size?: number;
  replayTrigger: number;
}

export const RealisticLotus: React.FC<RealisticLotusProps> = memo(
  ({ size = 104, replayTrigger }) => {
    const safeSize = Number.isFinite(size) && size > 0 ? size : 104;
    const [bloomScale] = useState(() => new Animated.Value(0.84));
    const [bloomOpacity] = useState(() => new Animated.Value(0));
    const [breatheAnim] = useState(() => new Animated.Value(0));

    useEffect(() => {
      const breatheLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(breatheAnim, {
            toValue: 1,
            duration: 2100,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(breatheAnim, {
            toValue: 0,
            duration: 2100,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ])
      );
      breatheLoop.start();
      return () => breatheLoop.stop();
    }, [breatheAnim]);

    useEffect(() => {
      bloomScale.setValue(0.76);
      bloomOpacity.setValue(0);
      const bloomAnim = Animated.parallel([
        Animated.spring(bloomScale, {
          toValue: 1,
          friction: 6,
          tension: 75,
          useNativeDriver: true,
        }),
        Animated.timing(bloomOpacity, {
          toValue: 1,
          duration: 460,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]);
      bloomAnim.start();
      return () => {
        bloomAnim.stop();
      };
    }, [replayTrigger, bloomScale, bloomOpacity]);

    const lotusScaleY = breatheAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [1, 1.032],
    });
    const lotusScaleX = breatheAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [1, 1.024],
    });
    const lotusTranslateY = breatheAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0, -2.2],
    });
    const shadowScale = breatheAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [1, 0.94],
    });

    return (
      <Animated.View
        style={[
          styles.wrapper,
          {
            width: safeSize,
            height: safeSize,
            opacity: bloomOpacity,
            transform: [{ scale: bloomScale }],
          },
        ]}
      >
        {/* Grounding Shadow */}
        <Animated.View
          style={[
            styles.shadowWrap,
            {
              bottom: Math.round(safeSize * 0.058),
              transform: [{ scaleX: shadowScale }],
            },
          ]}
        >
          <Svg width={safeSize} height={safeSize * 0.25} viewBox="0 0 120 30">
            <Defs>
              <RadialGradient id="lotusShadow" cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0%" stopColor="#312E81" stopOpacity="0.22" />
                <Stop offset="65%" stopColor="#4338CA" stopOpacity="0.08" />
                <Stop offset="100%" stopColor="#4338CA" stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Ellipse cx="60" cy="14" rx="44" ry="8.5" fill="url(#lotusShadow)" />
          </Svg>
        </Animated.View>

        {/* Breathing 6-Layer Lotus SVG */}
        <Animated.View
          collapsable={false}
          renderToHardwareTextureAndroid
          style={{
            transform: [
              { translateY: lotusTranslateY },
              { scaleX: lotusScaleX },
              { scaleY: lotusScaleY },
            ],
          }}
        >
          <Svg width={safeSize} height={safeSize} viewBox="0 0 120 120">
            <Defs>
              {/* Padma-Patra Green Leaves */}
              <LinearGradient id="leafLeft" x1="0%" y1="40%" x2="100%" y2="70%">
                <Stop offset="0%" stopColor="#059669" />
                <Stop offset="55%" stopColor="#10B981" />
                <Stop offset="100%" stopColor="#047857" />
              </LinearGradient>
              <LinearGradient id="leafRight" x1="100%" y1="40%" x2="0%" y2="70%">
                <Stop offset="0%" stopColor="#059669" />
                <Stop offset="55%" stopColor="#10B981" />
                <Stop offset="100%" stopColor="#047857" />
              </LinearGradient>

              {/* Layer 1: Deep Rose-Magenta Back Petals */}
              <LinearGradient id="petalBack" x1="50%" y1="0%" x2="50%" y2="100%">
                <Stop offset="0%" stopColor="#BE185D" />
                <Stop offset="48%" stopColor="#DB2777" />
                <Stop offset="100%" stopColor="#831843" />
              </LinearGradient>

              {/* Layer 2: Outer Spreading Petals */}
              <LinearGradient id="petalOuter" x1="50%" y1="0%" x2="50%" y2="100%">
                <Stop offset="0%" stopColor="#EC4899" />
                <Stop offset="45%" stopColor="#F472B6" />
                <Stop offset="85%" stopColor="#FBCFE8" />
                <Stop offset="100%" stopColor="#FDF2F8" />
              </LinearGradient>

              {/* Layer 3: Mid Translucent Veined Petals */}
              <LinearGradient id="petalMid" x1="50%" y1="0%" x2="50%" y2="100%">
                <Stop offset="0%" stopColor="#F43F5E" />
                <Stop offset="34%" stopColor="#F472B6" />
                <Stop offset="76%" stopColor="#FCE7F3" />
                <Stop offset="100%" stopColor="#FFFBEB" />
              </LinearGradient>

              {/* Layer 4: Inner Pearl-Pink Cupped Petals */}
              <LinearGradient id="petalInner" x1="50%" y1="0%" x2="50%" y2="100%">
                <Stop offset="0%" stopColor="#FB7185" />
                <Stop offset="36%" stopColor="#F9A8D4" />
                <Stop offset="78%" stopColor="#FFF1F2" />
                <Stop offset="100%" stopColor="#FEF3C7" />
              </LinearGradient>

              {/* Layer 5: Central Crown Petal */}
              <LinearGradient id="petalCrown" x1="50%" y1="0%" x2="50%" y2="100%">
                <Stop offset="0%" stopColor="#F43F5E" />
                <Stop offset="30%" stopColor="#F9A8D4" />
                <Stop offset="72%" stopColor="#FFFFFF" />
                <Stop offset="100%" stopColor="#FDE68A" />
              </LinearGradient>

              {/* Golden Center Aura */}
              <RadialGradient id="goldCoreAura" cx="50%" cy="62%" rx="48%" ry="44%">
                <Stop offset="0%" stopColor="#FDE047" stopOpacity="0.9" />
                <Stop offset="55%" stopColor="#FBBF24" stopOpacity="0.35" />
                <Stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
              </RadialGradient>
            </Defs>

            {/* Layer 0: Green Padma-Patra Leaves + Dew Drops */}
            <G>
              <Path
                d="M 60 88 C 36 90, 18 85, 12 78 C 20 74, 38 76, 60 83 Z"
                fill="url(#leafLeft)"
              />
              <Path
                d="M 60 88 C 84 90, 102 85, 108 78 C 100 74, 82 76, 60 83 Z"
                fill="url(#leafRight)"
              />
              <Path
                d="M 60 90 C 42 93, 25 91, 18 86 C 32 84, 46 85, 60 86 C 74 85, 88 84, 102 86 C 95 91, 78 93, 60 90 Z"
                fill="#047857"
                opacity="0.88"
              />
              {/* Refracting Dew Drops */}
              <Circle cx="24" cy="81" r="2.1" fill="#A7F3D0" opacity="0.9" />
              <Circle cx="23.4" cy="80.3" r="0.7" fill="#FFFFFF" />
              <Circle cx="95" cy="80.5" r="1.9" fill="#A7F3D0" opacity="0.88" />
              <Circle cx="94.5" cy="79.9" r="0.65" fill="#FFFFFF" />
            </G>

            {/* Layer 1: Deep Back Crown Petals */}
            <G>
              <Path
                d="M 60 82 C 44 62, 42 36, 60 20 C 78 36, 76 62, 60 82 Z"
                fill="url(#petalBack)"
              />
              <Path
                d="M 56 83 C 34 68, 25 46, 36 28 C 52 38, 60 60, 56 83 Z"
                fill="url(#petalBack)"
                opacity="0.94"
              />
              <Path
                d="M 64 83 C 86 68, 95 46, 84 28 C 68 38, 60 60, 64 83 Z"
                fill="url(#petalBack)"
                opacity="0.94"
              />
            </G>

            {/* Layer 2: Wide Outer Spreading Petals */}
            <G>
              <Path
                d="M 58 84 C 34 84, 15 72, 12 56 C 28 52, 48 64, 58 84 Z"
                fill="url(#petalOuter)"
                stroke="#FFFFFF"
                strokeWidth="0.5"
                strokeOpacity="0.6"
              />
              <Path
                d="M 62 84 C 86 84, 105 72, 108 56 C 92 52, 72 64, 62 84 Z"
                fill="url(#petalOuter)"
                stroke="#FFFFFF"
                strokeWidth="0.5"
                strokeOpacity="0.6"
              />
              {/* Subtle natural petal veins */}
              <Path
                d="M 54 81 C 38 74, 26 66, 16 58"
                stroke="#BE185D"
                strokeWidth="0.45"
                strokeOpacity="0.28"
                fill="none"
              />
              <Path
                d="M 66 81 C 82 74, 94 66, 104 58"
                stroke="#BE185D"
                strokeWidth="0.45"
                strokeOpacity="0.28"
                fill="none"
              />
            </G>

            {/* Layer 3: Mid Layered Petals with Rim Highlights */}
            <G>
              <Path
                d="M 58 85 C 34 78, 20 60, 24 41 C 42 46, 56 64, 58 85 Z"
                fill="url(#petalMid)"
                stroke="#FFFFFF"
                strokeWidth="0.6"
                strokeOpacity="0.72"
              />
              <Path
                d="M 62 85 C 86 78, 100 60, 96 41 C 78 46, 64 64, 62 85 Z"
                fill="url(#petalMid)"
                stroke="#FFFFFF"
                strokeWidth="0.6"
                strokeOpacity="0.72"
              />
              <Path
                d="M 56 82 C 42 68, 32 56, 26 44"
                stroke="#E11D48"
                strokeWidth="0.45"
                strokeOpacity="0.25"
                fill="none"
              />
              <Path
                d="M 64 82 C 78 68, 88 56, 94 44"
                stroke="#E11D48"
                strokeWidth="0.45"
                strokeOpacity="0.25"
                fill="none"
              />
            </G>

            {/* Layer 4: Inner Pearl-Pink Cupped Petals */}
            <G>
              <Path
                d="M 58 86 C 40 76, 34 54, 43 34 C 55 44, 61 64, 58 86 Z"
                fill="url(#petalInner)"
                stroke="#FFFFFF"
                strokeWidth="0.75"
                strokeOpacity="0.85"
              />
              <Path
                d="M 62 86 C 80 76, 86 54, 77 34 C 65 44, 59 64, 62 86 Z"
                fill="url(#petalInner)"
                stroke="#FFFFFF"
                strokeWidth="0.75"
                strokeOpacity="0.85"
              />
            </G>

            {/* Layer 5: Luminous Golden Stamen Glow + Filaments */}
            <G>
              <Ellipse cx="60" cy="70" rx="18" ry="13" fill="url(#goldCoreAura)" />
              <Path
                d="M 52 72 Q 48 56 46 47"
                stroke="#F59E0B"
                strokeWidth="1.15"
                strokeLinecap="round"
                fill="none"
              />
              <Circle cx="46" cy="46.5" r="2.1" fill="#FDE047" />
              <Path
                d="M 56 71 Q 54 52 53 42"
                stroke="#F59E0B"
                strokeWidth="1.15"
                strokeLinecap="round"
                fill="none"
              />
              <Circle cx="53" cy="41.5" r="2.2" fill="#FEF08A" />
              <Path
                d="M 60 70 L 60 40"
                stroke="#F59E0B"
                strokeWidth="1.2"
                strokeLinecap="round"
                fill="none"
              />
              <Circle cx="60" cy="39.5" r="2.3" fill="#FDE047" />
              <Path
                d="M 64 71 Q 66 52 67 42"
                stroke="#F59E0B"
                strokeWidth="1.15"
                strokeLinecap="round"
                fill="none"
              />
              <Circle cx="67" cy="41.5" r="2.2" fill="#FEF08A" />
              <Path
                d="M 68 72 Q 72 56 74 47"
                stroke="#F59E0B"
                strokeWidth="1.15"
                strokeLinecap="round"
                fill="none"
              />
              <Circle cx="74" cy="46.5" r="2.1" fill="#FDE047" />
            </G>

            {/* Layer 6: Central Pearl Crown Petal & Front Cup */}
            <G>
              <Path
                d="M 60 88 C 46 76, 46 50, 60 32 C 74 50, 74 76, 60 88 Z"
                fill="url(#petalCrown)"
                stroke="#FFFFFF"
                strokeWidth="0.9"
                strokeOpacity="0.9"
              />
              <Path
                d="M 60 84 L 60 39"
                stroke="#F43F5E"
                strokeWidth="0.45"
                strokeOpacity="0.22"
              />
              <Path
                d="M 60 86 C 54 74, 52 62, 54 50"
                stroke="#F43F5E"
                strokeWidth="0.35"
                strokeOpacity="0.18"
                fill="none"
              />
              <Path
                d="M 60 86 C 66 74, 68 62, 66 50"
                stroke="#F43F5E"
                strokeWidth="0.35"
                strokeOpacity="0.18"
                fill="none"
              />
            </G>
          </Svg>
        </Animated.View>
      </Animated.View>
    );
  }
);

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  shadowWrap: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

RealisticLotus.displayName = 'RealisticLotus';
