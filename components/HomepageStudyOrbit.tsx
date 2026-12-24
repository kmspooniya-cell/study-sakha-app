import React, { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { BlurView } from 'expo-blur';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { AlarmClock, BookOpen, Plus, ShieldCheck, Sunrise, Timer } from 'lucide-react-native';

type ThemeMode = 'light' | 'dark';
export type OwlMood = 'IDLE' | 'CURIOUS' | 'HAPPY' | 'FOCUS' | 'CELEBRATION' | 'SLEEPY';
export type OrbitActionId = 'alarm' | 'boost' | 'add-task' | 'focus-lock' | 'focus-timer' | 'journal';
type SemanticKey = 'warmAmber' | 'sunrise' | 'primaryBlue' | 'tealBlue' | 'coolBlue' | 'softTeal';

export interface ThemeTokens {
  mode: ThemeMode;
  bg: string;
  surface: string;
  surfaceSubtle: string;
  primary: string;
  primaryLight: string;
  secondary: string;
  secondaryLight: string;
  accent: string;
  accentLight: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  success: string;
  successLight: string;
  warning: string;
  warningLight: string;
  danger: string;
  dangerLight: string;
  orbitRing: string;
  owlGlowInner: string;
  owlGlowMid: string;
  owlGlowOuter: string;
  navBg: string;
}

interface OrbitActionConfig {
  id: OrbitActionId;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; color?: string }>;
  semantic: SemanticKey;
}

interface OrbitPosition extends OrbitActionConfig {
  angleDeg: number;
  x: number;
  y: number;
}

interface RadialLayoutMetrics {
  safeWidth: number;
  containerHeight: number;
  centerX: number;
  centerY: number;
  radius: number;
  buttonSize: number;
  owlSize: number;
  positions: OrbitPosition[];
}

const THEMES: Record<ThemeMode, ThemeTokens> = {
  light: {
    mode: 'light',
    bg: '#F7F8FA',
    surface: '#FFFFFF',
    surfaceSubtle: '#F1F4F9',
    primary: '#2B4C7E',
    primaryLight: '#EBF1FA',
    secondary: '#2E6F6B',
    secondaryLight: '#E7F3F2',
    accent: '#B87314',
    accentLight: '#FDF4E6',
    textPrimary: '#111827',
    textSecondary: '#4B5563',
    textMuted: '#6B7280',
    border: '#E2E7EF',
    success: '#1E7E4E',
    successLight: '#E8F6EE',
    warning: '#B4690E',
    warningLight: '#FEF5E7',
    danger: '#B42318',
    dangerLight: '#FDECEC',
    orbitRing: 'rgba(43, 76, 126, 0.12)',
    owlGlowInner: 'rgba(46, 111, 107, 0.16)',
    owlGlowMid: 'rgba(43, 76, 126, 0.06)',
    owlGlowOuter: 'rgba(247, 248, 250, 0)',
    navBg: 'rgba(255, 255, 255, 0.96)',
  },
  dark: {
    mode: 'dark',
    bg: '#0E141E',
    surface: '#17202E',
    surfaceSubtle: '#1E2A3B',
    primary: '#5B8AD0',
    primaryLight: 'rgba(91, 138, 208, 0.16)',
    secondary: '#4FB3AE',
    secondaryLight: 'rgba(79, 179, 174, 0.16)',
    accent: '#E39D3B',
    accentLight: 'rgba(227, 157, 59, 0.16)',
    textPrimary: '#F3F6FA',
    textSecondary: '#CBD5E1',
    textMuted: '#8B9BB4',
    border: '#273449',
    success: '#38B276',
    successLight: 'rgba(56, 178, 118, 0.16)',
    warning: '#E59A38',
    warningLight: 'rgba(229, 154, 56, 0.16)',
    danger: '#EF5B51',
    dangerLight: 'rgba(239, 91, 81, 0.16)',
    orbitRing: 'rgba(148, 163, 184, 0.16)',
    owlGlowInner: 'rgba(79, 179, 174, 0.22)',
    owlGlowMid: 'rgba(91, 138, 208, 0.09)',
    owlGlowOuter: 'rgba(14, 20, 30, 0)',
    navBg: 'rgba(23, 32, 46, 0.96)',
  },
};

/**
 * Soft platform-aware elevation helper matching the web prototype's soft shadows.
 */
function getSoftShadow(isDark: boolean): ViewStyle {
  return Platform.select<ViewStyle>({
    ios: {
      shadowColor: isDark ? '#000000' : '#111827',
      shadowOffset: { width: 0, height: isDark ? 8 : 6 },
      shadowOpacity: isDark ? 0.34 : 0.08,
      shadowRadius: isDark ? 12 : 10,
    },
    android: {
      elevation: isDark ? 8 : 4,
    },
    default: {},
  }) as ViewStyle;
}
export const HOMEPAGE_THEMES = THEMES;

function getFrostedSurfaceColor(color: string) {
  const rgba = color.match(/^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/);
  if (rgba) {
    return `rgba(${rgba[1]}, ${rgba[2]}, ${rgba[3]}, ${Number(rgba[4]) * 0.72})`;
  }
  const hex = color.match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i);
  if (hex) {
    return `rgba(${parseInt(hex[1], 16)}, ${parseInt(hex[2], 16)}, ${parseInt(hex[3], 16)}, 0.76)`;
  }
  return color;
}

const ORBIT_ACTIONS: OrbitActionConfig[] = [
  { id: 'alarm', label: 'Alarm', icon: AlarmClock, semantic: 'warmAmber' },
  { id: 'boost', label: 'Boost', icon: Sunrise, semantic: 'sunrise' },
  { id: 'add-task', label: 'Add Task', icon: Plus, semantic: 'primaryBlue' },
  { id: 'focus-lock', label: 'Focus Lock', icon: ShieldCheck, semantic: 'tealBlue' },
  { id: 'focus-timer', label: 'Focus Timer', icon: Timer, semantic: 'coolBlue' },
  { id: 'journal', label: 'Journal', icon: BookOpen, semantic: 'softTeal' },
];

/**
 * Resolves coordinated semantic colours for each circular button.
 */
function getActionColors(semantic: SemanticKey, isDark: boolean) {
  const map: Record<SemanticKey, { icon: string; tint: string; border: string }> = {
    warmAmber: isDark
      ? { icon: '#E3A44E', tint: 'rgba(227, 164, 78, 0.14)', border: 'rgba(227, 164, 78, 0.28)' }
      : { icon: '#B4690E', tint: '#FCF5E8', border: '#EFE1C6' },
    sunrise: isDark
      ? { icon: '#F09D46', tint: 'rgba(240, 157, 70, 0.16)', border: 'rgba(240, 157, 70, 0.32)' }
      : { icon: '#B87314', tint: '#FEF3E2', border: '#F3DFBE' },
    primaryBlue: isDark
      ? { icon: '#6EA0E8', tint: 'rgba(110, 160, 232, 0.16)', border: 'rgba(110, 160, 232, 0.30)' }
      : { icon: '#2B4C7E', tint: '#EBF1FA', border: '#D4E1F4' },
    tealBlue: isDark
      ? { icon: '#52BEB8', tint: 'rgba(82, 190, 184, 0.15)', border: 'rgba(82, 190, 184, 0.30)' }
      : { icon: '#28666E', tint: '#E7F3F4', border: '#CBE4E6' },
    coolBlue: isDark
      ? { icon: '#7DA2D8', tint: 'rgba(125, 162, 216, 0.15)', border: 'rgba(125, 162, 216, 0.28)' }
      : { icon: '#35588A', tint: '#EEF3FA', border: '#D7E2F1' },
    softTeal: isDark
      ? { icon: '#4FB3AE', tint: 'rgba(79, 179, 174, 0.16)', border: 'rgba(79, 179, 174, 0.30)' }
      : { icon: '#2E6F6B', tint: '#E7F3F2', border: '#CCE4E2' },
  };
  return map[semantic] || map.primaryBlue;
}

/**
 * ============================================================================
 * RESPONSIVE RADIAL POSITIONING UTILITY
 * Exact mathematical parity with the approved prototype across 320–430dp widths.
 * ============================================================================
 */
function calculateRadialLayout(containerWidth: number): RadialLayoutMetrics {
  const safeWidth = Math.max(240, Math.min(containerWidth || 360, 480));

  const buttonSize =
    safeWidth <= 325 ? 60 : safeWidth <= 360 ? 66 : safeWidth <= 395 ? 70 : 72;

  const owlSize =
    safeWidth <= 325 ? 104 : safeWidth <= 360 ? 114 : safeWidth <= 395 ? 120 : 124;

  const horizontalMargin = safeWidth <= 330 ? 12 : 16;
  const maxHorizontalRadius = (safeWidth - buttonSize - horizontalMargin * 2) / 1.732;
  const idealRadius =
    safeWidth <= 325 ? 104 : safeWidth <= 360 ? 116 : safeWidth <= 395 ? 124 : 130;

  const radius = Math.min(idealRadius, maxHorizontalRadius);
  const labelAllowance = 22;
  const topPadding = 10;
  const bottomPadding = 12;

  const centerX = safeWidth / 2;
  const centerY = topPadding + buttonSize / 2 + radius;
  const containerHeight =
    topPadding + buttonSize / 2 + radius * 2 + buttonSize / 2 + labelAllowance + bottomPadding;

  const positions: OrbitPosition[] = ORBIT_ACTIONS.map((action, index) => {
    const angleDeg = index * 60 - 90;
    const angleRad = (angleDeg * Math.PI) / 180;
    return {
      ...action,
      angleDeg,
      x: centerX + radius * Math.cos(angleRad),
      y: centerY + radius * Math.sin(angleRad),
    };
  });

  return {
    safeWidth,
    containerHeight,
    centerX,
    centerY,
    radius,
    buttonSize,
    owlSize,
    positions,
  };
}
function useOwlMotionAnimation(mood: OwlMood, enabled: boolean) {
  const translateY = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const rotateDeg = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!enabled) {
      translateY.stopAnimation();
      scale.stopAnimation();
      rotateDeg.stopAnimation();
      opacity.stopAnimation();
      return;
    }

    let activeAnimation: Animated.CompositeAnimation | null = null;
    const easeInOut = Easing.inOut(Easing.ease);

    if (mood === 'IDLE' || mood === 'CURIOUS' || mood === 'SLEEPY') {
      const halfDur = mood === 'CURIOUS' ? 1400 : mood === 'SLEEPY' ? 2600 : 1800;
      Animated.parallel([
        Animated.timing(scale, { toValue: 1, duration: 220, useNativeDriver: true }),
        Animated.timing(rotateDeg, { toValue: 0, duration: 220, useNativeDriver: true }),
        Animated.timing(opacity, {
          toValue: mood === 'SLEEPY' ? 0.96 : 1,
          duration: 260,
          useNativeDriver: true,
        }),
      ]).start();

      activeAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(translateY, {
            toValue: -5,
            duration: halfDur,
            easing: easeInOut,
            useNativeDriver: true,
          }),
          Animated.timing(translateY, {
            toValue: 0,
            duration: halfDur,
            easing: easeInOut,
            useNativeDriver: true,
          }),
        ])
      );
      activeAnimation.start();
    } else if (mood === 'FOCUS') {
      activeAnimation = Animated.parallel([
        Animated.timing(translateY, {
          toValue: 0,
          duration: 300,
          easing: easeInOut,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1.01,
          duration: 300,
          easing: easeInOut,
          useNativeDriver: true,
        }),
        Animated.timing(rotateDeg, {
          toValue: 0,
          duration: 300,
          easing: easeInOut,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 240,
          useNativeDriver: true,
        }),
      ]);
      activeAnimation.start();
    } else if (mood === 'HAPPY') {
      Animated.parallel([
        Animated.timing(rotateDeg, { toValue: 0, duration: 150, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }),
      ]).start();

      // 0% -> 30% (270ms) -> 60% (270ms) -> 80% (180ms) -> 100% (180ms) = 900ms
      activeAnimation = Animated.loop(
        Animated.sequence([
          Animated.parallel([
            Animated.timing(translateY, { toValue: -9, duration: 270, easing: easeInOut, useNativeDriver: true }),
            Animated.timing(scale, { toValue: 1.03, duration: 270, easing: easeInOut, useNativeDriver: true }),
          ]),
          Animated.parallel([
            Animated.timing(translateY, { toValue: -2, duration: 270, easing: easeInOut, useNativeDriver: true }),
            Animated.timing(scale, { toValue: 0.99, duration: 270, easing: easeInOut, useNativeDriver: true }),
          ]),
          Animated.parallel([
            Animated.timing(translateY, { toValue: -5, duration: 180, easing: easeInOut, useNativeDriver: true }),
            Animated.timing(scale, { toValue: 1.01, duration: 180, easing: easeInOut, useNativeDriver: true }),
          ]),
          Animated.parallel([
            Animated.timing(translateY, { toValue: 0, duration: 180, easing: easeInOut, useNativeDriver: true }),
            Animated.timing(scale, { toValue: 1, duration: 180, easing: easeInOut, useNativeDriver: true }),
          ]),
        ])
      );
      activeAnimation.start();
    } else if (mood === 'CELEBRATION') {
      Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }).start();

      // 4 equal 275ms quarters = 1100ms
      activeAnimation = Animated.loop(
        Animated.sequence([
          Animated.parallel([
            Animated.timing(translateY, { toValue: -10, duration: 275, easing: easeInOut, useNativeDriver: true }),
            Animated.timing(rotateDeg, { toValue: -3, duration: 275, easing: easeInOut, useNativeDriver: true }),
            Animated.timing(scale, { toValue: 1.05, duration: 275, easing: easeInOut, useNativeDriver: true }),
          ]),
          Animated.parallel([
            Animated.timing(translateY, { toValue: -4, duration: 275, easing: easeInOut, useNativeDriver: true }),
            Animated.timing(rotateDeg, { toValue: 3, duration: 275, easing: easeInOut, useNativeDriver: true }),
            Animated.timing(scale, { toValue: 1.03, duration: 275, easing: easeInOut, useNativeDriver: true }),
          ]),
          Animated.parallel([
            Animated.timing(translateY, { toValue: -8, duration: 275, easing: easeInOut, useNativeDriver: true }),
            Animated.timing(rotateDeg, { toValue: -2, duration: 275, easing: easeInOut, useNativeDriver: true }),
            Animated.timing(scale, { toValue: 1.04, duration: 275, easing: easeInOut, useNativeDriver: true }),
          ]),
          Animated.parallel([
            Animated.timing(translateY, { toValue: 0, duration: 275, easing: easeInOut, useNativeDriver: true }),
            Animated.timing(rotateDeg, { toValue: 0, duration: 275, easing: easeInOut, useNativeDriver: true }),
            Animated.timing(scale, { toValue: 1, duration: 275, easing: easeInOut, useNativeDriver: true }),
          ]),
        ])
      );
      activeAnimation.start();
    }

    return () => {
      if (activeAnimation) activeAnimation.stop();
    };
  }, [mood, enabled, translateY, scale, rotateDeg, opacity]);

  const rotateStr = rotateDeg.interpolate({
    inputRange: [-10, 10],
    outputRange: ['-10deg', '10deg'],
  });

  return {
    opacity,
    transform: [{ translateY }, { rotate: rotateStr }, { scale }],
  };
}

/**
 * ============================================================================
 * SUBTLE CELEBRATION SPARKLE & SLEEPY ZZZ INDICATORS (Native Animated)
 * ============================================================================
 */
function CelebrationSparkleDot({
  color,
  size,
  style,
  delayMs,
  active,
}: {
  color: string;
  size: number;
  style: ViewStyle;
  delayMs: number;
  active: boolean;
}) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) return;
    let loop: Animated.CompositeAnimation | null = null;
    const timer = setTimeout(() => {
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue: 1,
            duration: 950,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0,
            duration: 0,
            useNativeDriver: true,
          }),
        ])
      );
      loop.start();
    }, delayMs);

    return () => {
      clearTimeout(timer);
      if (loop) loop.stop();
    };
  }, [active, delayMs, anim]);

  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.85, 2.1] });
  const opacity = anim.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.9, 0.8, 0] });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          transform: [{ scale }],
          opacity,
        },
        style,
      ]}
    />
  );
}

function SleepyZzzIndicator({ isDark, active }: { isDark: boolean; active: boolean }) {
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    if (!active) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.45,
          duration: 1000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [active, pulse]);

  return (
    <Animated.Text
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: -4,
        right: 8,
        fontSize: 11,
        fontWeight: '600',
        letterSpacing: 0.8,
        color: isDark ? '#94A3B8' : '#64748B',
        opacity: pulse,
      }}
    >
      zZz
    </Animated.Text>
  );
}

/**
 * ============================================================================
 * REALISTIC 3D SCHOLARLY STUDY SAKHA OWL MASCOT COMPONENT (Pure RN SVG)
 * Exact 1:1 visual fidelity with the approved prototype:
 * - Multi-layered tawny-brown, soft cream, and slate-grey plumage
 * - Glossy amber-brown eyes with radial iris depth & natural studio catchlights
 * - 3D beveled round spectacles with subtle facial cast shadows & lens glint
 * - Sculpted orange beak, crisp white collar & dimensional navy-blue necktie
 * - Exactly ONE realistic open book with curved pages & visible page thickness
 * - Supports `staticMode` so the header brand logo remains 100% still
 * - Supports `disableRootAnim` when hosted inside `OwlMascotGroup`
 * ============================================================================
 */
interface StudySakhaOwlProps {
  size?: number;
  mood?: OwlMood;
  onTap?: () => void;
  isDark?: boolean;
  interactive?: boolean;
  staticMode?: boolean;
  disableRootAnim?: boolean;
  disableHeadTilt?: boolean;
  isAppActive?: boolean;
}

export function StudySakhaOwl({
  size = 120,
  mood = 'IDLE',
  onTap,
  isDark = false,
  interactive = true,
  staticMode = false,
  disableRootAnim = false,
  disableHeadTilt = false,
  isAppActive = true,
}: StudySakhaOwlProps) {
  const AnimatedG = useMemo(() => Animated.createAnimatedComponent(G), []);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [isBlinking, setIsBlinking] = useState(false);

  // Internal SVG Animations (head tilt for CURIOUS, wing flutter for HAPPY/CELEBRATION)
  const headTilt = useRef(new Animated.Value(0)).current;
  const wingProgress = useRef(new Animated.Value(0)).current;

  // Root motion (used only when NOT staticMode and NOT hosted inside OwlMascotGroup)
  const rootAnimEnabled = !staticMode && !disableRootAnim && isAppActive;
  const rootMotionStyle = useOwlMotionAnimation(mood, rootAnimEnabled);

  // Natural autonomous blinking (disabled in SLEEPY, staticMode, or background)
  useEffect(() => {
    if (staticMode || mood === 'SLEEPY' || !isAppActive) {
      setIsBlinking(false);
      return;
    }
    let timeoutId: ReturnType<typeof setTimeout>;
    let closeTimeoutId: ReturnType<typeof setTimeout>;
    const scheduleBlink = () => {
      const delay = 2800 + Math.random() * 2800;
      timeoutId = setTimeout(() => {
        setIsBlinking(true);
        closeTimeoutId = setTimeout(() => setIsBlinking(false), 160);
        scheduleBlink();
      }, delay);
    };
    scheduleBlink();
    return () => {
      clearTimeout(timeoutId);
      clearTimeout(closeTimeoutId);
    };
  }, [mood, staticMode, isAppActive]);

  // Head tilt (-6deg over 300ms with spring-like cubic-bezier(0.34, 1.56, 0.64, 1))
  useEffect(() => {
    if (staticMode || disableHeadTilt) {
      headTilt.setValue(0);
      return;
    }
    Animated.timing(headTilt, {
      toValue: mood === 'CURIOUS' ? -6 : 0,
      duration: 300,
      easing: Easing.bezier(0.34, 1.56, 0.64, 1),
      useNativeDriver: false,
    }).start();
  }, [mood, staticMode, disableHeadTilt, headTilt]);

  // Wing flutter (450ms loop: Left 0->8->0, Right 0->-9->0)
  useEffect(() => {
    if (staticMode || !isAppActive || (mood !== 'HAPPY' && mood !== 'CELEBRATION')) {
      wingProgress.stopAnimation();
      wingProgress.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(wingProgress, {
          toValue: 1,
          duration: 225,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }),
        Animated.timing(wingProgress, {
          toValue: 0,
          duration: 225,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [mood, staticMode, isAppActive, wingProgress]);

  const leftWingRotation = wingProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 8],
  });
  const rightWingRotation = wingProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -9],
  });

  // Subtle pupil offset for CURIOUS / FOCUS expressions (frozen when staticMode)
  const pupilShiftX = staticMode ? 0 : mood === 'CURIOUS' ? 2.4 : 0;
  const pupilShiftY = staticMode ? 0 : mood === 'CURIOUS' ? -1.1 : mood === 'FOCUS' ? 0.7 : 0;

  const id = (name: string) => `${name}-${uid}`;

  const owlShadowStyle: ViewStyle = staticMode
    ? {}
    : Platform.select<ViewStyle>({
        ios: {
          shadowColor: isDark ? '#000000' : '#1C2C44',
          shadowOffset: { width: 0, height: isDark ? 10 : 8 },
          shadowOpacity: isDark ? 0.45 : 0.18,
          shadowRadius: isDark ? 12 : 10,
        },
        android: {},
        default: {},
      }) || {};

  const svgElement = (
    <Svg viewBox="0 0 220 220" width={size} height={size}>
      <Defs>
        {/* Ambient ground contact shadow under the single open book */}
        <RadialGradient id={id('groundShadow')} cx="50%" cy="50%" r="50%">
          <Stop
            offset="0%"
            stopColor={isDark ? '#000000' : '#1E2F46'}
            stopOpacity={isDark ? 0.52 : 0.26}
          />
          <Stop
            offset="65%"
            stopColor={isDark ? '#000000' : '#1E2F46'}
            stopOpacity={isDark ? 0.2 : 0.09}
          />
          <Stop offset="100%" stopColor="#000000" stopOpacity={0} />
        </RadialGradient>

        {/* 3D Warm tawny-brown crown plumage */}
        <RadialGradient id={id('crownGrad')} cx="42%" cy="28%" r="72%">
          <Stop offset="0%" stopColor="#E4AD7E" />
          <Stop offset="42%" stopColor="#C18355" />
          <Stop offset="80%" stopColor="#8E5D3E" />
          <Stop offset="100%" stopColor="#624130" />
        </RadialGradient>

        {/* Soft grey-brown outer ruff framing the facial disc */}
        <RadialGradient id={id('ruffGrad')} cx="50%" cy="42%" r="58%">
          <Stop offset="0%" stopColor="#D8CFC5" />
          <Stop offset="55%" stopColor="#9FA6AE" />
          <Stop offset="100%" stopColor="#656D78" />
        </RadialGradient>

        {/* Realistic cream & ivory facial feathers with top-left studio lighting */}
        <RadialGradient id={id('faceGrad')} cx="45%" cy="38%" r="60%">
          <Stop offset="0%" stopColor="#FFFFFF" />
          <Stop offset="56%" stopColor="#FBF5EE" />
          <Stop offset="84%" stopColor="#E8DDD0" />
          <Stop offset="100%" stopColor="#C7B9AC" />
        </RadialGradient>

        {/* Natural mottled grey-brown & warm cream chest depth */}
        <RadialGradient id={id('chestGrad')} cx="46%" cy="30%" r="74%">
          <Stop offset="0%" stopColor="#F6EDE2" />
          <Stop offset="40%" stopColor="#D6C2AF" />
          <Stop offset="74%" stopColor="#8F969F" />
          <Stop offset="100%" stopColor="#526071" />
        </RadialGradient>

        {/* Layered warm chestnut-brown wing gradients */}
        <LinearGradient id={id('wingLeft')} x1="15%" y1="5%" x2="88%" y2="95%">
          <Stop offset="0%" stopColor="#E6AE7D" />
          <Stop offset="40%" stopColor="#BC7C4E" />
          <Stop offset="78%" stopColor="#7C533B" />
          <Stop offset="100%" stopColor="#4A3832" />
        </LinearGradient>
        <LinearGradient id={id('wingRight')} x1="85%" y1="5%" x2="12%" y2="95%">
          <Stop offset="0%" stopColor="#DFA370" />
          <Stop offset="42%" stopColor="#B17246" />
          <Stop offset="78%" stopColor="#724B36" />
          <Stop offset="100%" stopColor="#42322D" />
        </LinearGradient>

        {/* Rich silk navy-blue necktie */}
        <LinearGradient id={id('tieGrad')} x1="18%" y1="0%" x2="88%" y2="100%">
          <Stop offset="0%" stopColor="#487FB3" />
          <Stop offset="42%" stopColor="#264F7D" />
          <Stop offset="82%" stopColor="#163354" />
          <Stop offset="100%" stopColor="#0D2038" />
        </LinearGradient>

        {/* Glossy amber-brown owl iris with dimensional inner warmth */}
        <RadialGradient id={id('irisGrad')} cx="46%" cy="44%" r="54%">
          <Stop offset="0%" stopColor="#FFE699" />
          <Stop offset="48%" stopColor="#EC9C2A" />
          <Stop offset="78%" stopColor="#B86212" />
          <Stop offset="94%" stopColor="#693109" />
          <Stop offset="100%" stopColor="#2A1508" />
        </RadialGradient>

        {/* Deep glossy pupil */}
        <RadialGradient id={id('pupilGrad')} cx="38%" cy="35%" r="65%">
          <Stop offset="0%" stopColor="#232A38" />
          <Stop offset="55%" stopColor="#0D1119" />
          <Stop offset="100%" stopColor="#05070B" />
        </RadialGradient>

        {/* Sculpted 3D orange beak */}
        <LinearGradient id={id('beakGrad')} x1="25%" y1="5%" x2="78%" y2="95%">
          <Stop offset="0%" stopColor="#FFD97D" />
          <Stop offset="42%" stopColor="#EC921C" />
          <Stop offset="82%" stopColor="#BD5F0C" />
          <Stop offset="100%" stopColor="#7C3906" />
        </LinearGradient>

        {/* Single Open Book: Leather hardcover & arched natural parchment pages */}
        <LinearGradient id={id('bookCover')} x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor="#5C3B2B" />
          <Stop offset="50%" stopColor="#3B251B" />
          <Stop offset="100%" stopColor="#251610" />
        </LinearGradient>
        <LinearGradient id={id('pageLeftGrad')} x1="0%" y1="30%" x2="100%" y2="65%">
          <Stop offset="0%" stopColor="#F5ECE0" />
          <Stop offset="55%" stopColor="#FFFDF8" />
          <Stop offset="86%" stopColor="#E7DCCB" />
          <Stop offset="100%" stopColor="#BAA994" />
        </LinearGradient>
        <LinearGradient id={id('pageRightGrad')} x1="100%" y1="30%" x2="0%" y2="65%">
          <Stop offset="0%" stopColor="#EFE4D6" />
          <Stop offset="48%" stopColor="#FFFBF4" />
          <Stop offset="85%" stopColor="#E3D7C5" />
          <Stop offset="100%" stopColor="#B3A18B" />
        </LinearGradient>
        <LinearGradient id={id('pageEdgeGrad')} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor="#EFE6D8" />
          <Stop offset="50%" stopColor="#D7C8B5" />
          <Stop offset="100%" stopColor="#B7A58F" />
        </LinearGradient>
      </Defs>

      {/* Ground Ambient Shadow beneath the single open book */}
      <Ellipse cx={106} cy={202} rx={68} ry={9} fill={`url(#${id('groundShadow')})`} />

      {/* ================= REALISTIC BODY & LAYERED PLUMAGE ================= */}
      <Ellipse cx={108} cy={134} rx={46} ry={44} fill={`url(#${id('chestGrad')})`} />

      {/* Warm tawny chest flank transitions */}
      <Path
        d="M71 112 C79 127 81 146 77 166 C63 154 61 128 71 112 Z"
        fill="#CE9162"
        opacity={0.78}
      />
      <Path
        d="M145 112 C137 127 135 146 139 166 C153 154 155 128 145 112 Z"
        fill="#C48658"
        opacity={0.72}
      />

      {/* Detailed layered chest down-feathers (natural scalloped texture) */}
      <G opacity={0.46}>
        <Path d="M84 126 Q89 134 94 126" fill="none" stroke="#685E58" strokeWidth={1.2} strokeLinecap="round" />
        <Path d="M122 126 Q127 134 132 126" fill="none" stroke="#685E58" strokeWidth={1.2} strokeLinecap="round" />
        <Path d="M79 138 Q85 147 91 138" fill="none" stroke="#5B616C" strokeWidth={1.25} strokeLinecap="round" />
        <Path d="M92 142 Q98 151 104 142" fill="none" stroke="#5B616C" strokeWidth={1.25} strokeLinecap="round" />
        <Path d="M112 142 Q118 151 124 142" fill="none" stroke="#5B616C" strokeWidth={1.25} strokeLinecap="round" />
        <Path d="M125 138 Q131 147 137 138" fill="none" stroke="#5B616C" strokeWidth={1.25} strokeLinecap="round" />
        <Path d="M86 154 Q93 163 100 154" fill="none" stroke="#485566" strokeWidth={1.3} strokeLinecap="round" />
        <Path d="M101 157 Q108 166 115 157" fill="none" stroke="#485566" strokeWidth={1.3} strokeLinecap="round" />
        <Path d="M116 154 Q123 163 130 154" fill="none" stroke="#485566" strokeWidth={1.3} strokeLinecap="round" />
      </G>

      {/* Fine directional feather barbs on torso */}
      <G stroke="#FAF2E8" strokeWidth={0.9} strokeLinecap="round" opacity={0.48}>
        <Line x1={87} y1={122} x2={84} y2={132} />
        <Line x1={94} y1={133} x2={91} y2={143} />
        <Line x1={122} y1={133} x2={125} y2={143} />
        <Line x1={129} y1={122} x2={132} y2={132} />
        <Line x1={100} y1={149} x2={98} y2={160} />
        <Line x1={116} y1={149} x2={118} y2={160} />
      </G>

      {/* Left Wing with Individual Layered Covert Feathers */}
      <AnimatedG rotation={leftWingRotation} originX={65} originY={115}>
        <Path
          d="M70 104 C50 113 46 144 60 166 C66 168 72 159 75 144 C78 128 77 112 70 104 Z"
          fill={`url(#${id('wingLeft')})`}
        />
        <Path d="M57 122 C63 125 69 124 73 120" fill="none" stroke="#533728" strokeWidth={1.1} opacity={0.65} />
        <Path d="M54 134 C61 138 68 137 73 132" fill="none" stroke="#4A3226" strokeWidth={1.15} opacity={0.68} />
        <Path d="M55 147 C61 151 67 149 71 144" fill="none" stroke="#3B2922" strokeWidth={1.15} opacity={0.65} />
        <Ellipse cx={64} cy={117} rx={4.2} ry={2.1} rotation={-22} originX={64} originY={117} fill="#F9E8D6" opacity={0.82} />
        <Ellipse cx={61} cy={129} rx={4.5} ry={2.2} rotation={-16} originX={61} originY={129} fill="#F6DFC8" opacity={0.76} />
        <Ellipse cx={60} cy={142} rx={4.1} ry={2} rotation={-10} originX={60} originY={142} fill="#EED4BA" opacity={0.68} />
      </AnimatedG>

      {/* Right Wing with Individual Layered Covert Feathers */}
      <AnimatedG rotation={rightWingRotation} originX={140} originY={115}>
        <Path
          d="M146 104 C166 113 170 144 156 166 C150 168 144 159 141 144 C138 128 139 112 146 104 Z"
          fill={`url(#${id('wingRight')})`}
        />
        <Path d="M159 122 C153 125 147 124 143 120" fill="none" stroke="#4D3326" strokeWidth={1.1} opacity={0.65} />
        <Path d="M162 134 C155 138 148 137 143 132" fill="none" stroke="#432D23" strokeWidth={1.15} opacity={0.68} />
        <Path d="M161 147 C155 151 149 149 145 144" fill="none" stroke="#36251F" strokeWidth={1.15} opacity={0.65} />
        <Ellipse cx={152} cy={117} rx={4.2} ry={2.1} rotation={22} originX={152} originY={117} fill="#F6E2CE" opacity={0.78} />
        <Ellipse cx={155} cy={129} rx={4.5} ry={2.2} rotation={16} originX={155} originY={129} fill="#F0D8C0" opacity={0.72} />
        <Ellipse cx={156} cy={142} rx={4.1} ry={2} rotation={10} originX={156} originY={142} fill="#E6CBB0" opacity={0.64} />
      </AnimatedG>

      {/* Soft ambient shadow under chin onto collar */}
      <Ellipse cx={108} cy={109} rx={30} ry={7} fill="#322C2A" opacity={0.18} />

      {/* Crisp Scholar White Shirt Collar with Dimensional Fold */}
      <Path
        d="M83 102 L107 111 L96 122 L78 109 Z"
        fill="#FFFFFF"
        stroke="#63768A"
        strokeWidth={1.1}
        strokeLinejoin="round"
      />
      <Path d="M83 105 L102 112 L96 120 Z" fill="#E5ECF3" opacity={0.7} />
      <Path
        d="M133 102 L109 111 L120 122 L138 109 Z"
        fill="#FFFFFF"
        stroke="#63768A"
        strokeWidth={1.1}
        strokeLinejoin="round"
      />
      <Path d="M133 105 L114 112 L120 120 Z" fill="#DCE5EE" opacity={0.7} />

      {/* Elegant Silk Navy-Blue Necktie with Cast Shadow */}
      <G>
        <Path
          d="M107 119 L114 119 L119 144 L110 153 L102 144 Z"
          fill="#141F2D"
          opacity={0.22}
          translateX={1.5}
          translateY={2}
        />
        <Path
          d="M105 117 L111 117 L116 142 L108 151 L100 142 Z"
          fill={`url(#${id('tieGrad')})`}
          stroke="#0D1F34"
          strokeWidth={1}
          strokeLinejoin="round"
        />
        <Path
          d="M107 120 L104.8 140.5"
          stroke="#84B1D9"
          strokeWidth={1.25}
          strokeLinecap="round"
          opacity={0.6}
        />
        <Path
          d="M109.5 123 L112 138"
          stroke="#0E2238"
          strokeWidth={0.9}
          strokeLinecap="round"
          opacity={0.45}
        />
        <Path
          d="M102.5 109.5 L113.5 109.5 L111.5 118.5 L104.5 118.5 Z"
          fill="#2E5E8E"
          stroke="#0D1F34"
          strokeWidth={1}
          strokeLinejoin="round"
        />
        <Path
          d="M104.5 111.5 Q108 113.5 111.5 111.5"
          fill="none"
          stroke="#8CB8DF"
          strokeWidth={0.9}
          opacity={0.7}
        />
      </G>

      {/* ================= EXACTLY ONE REALISTIC OPEN BOOK ================= */}
      <G>
        <Path
          d="M42 183 L101 196 Q107 199 113 196 L172 183 L168 178 L107 190 L46 178 Z"
          fill={`url(#${id('bookCover')})`}
          stroke="#1E120C"
          strokeWidth={1.15}
          strokeLinejoin="round"
        />
        <Path
          d="M100 194 Q107 200 114 194 L112 190 Q107 194 102 190 Z"
          fill="#4B2F21"
          stroke="#1E120C"
          strokeWidth={0.9}
        />

        {/* Visible Page Block Thickness (Left Side Strata) */}
        <Path
          d="M46 179 L105 191 L105 184 L48 171 Z"
          fill={`url(#${id('pageEdgeGrad')})`}
          stroke="#8D7C69"
          strokeWidth={0.85}
          strokeLinejoin="round"
        />
        <Path d="M47 174 L103 186.5" fill="none" stroke="#A69581" strokeWidth={0.65} />
        <Path d="M47 176.8 L103 189" fill="none" stroke="#9B8974" strokeWidth={0.65} />

        {/* Visible Page Block Thickness (Right Side Strata) */}
        <Path
          d="M168 179 L109 191 L109 184 L166 171 Z"
          fill={`url(#${id('pageEdgeGrad')})`}
          stroke="#8D7C69"
          strokeWidth={0.85}
          strokeLinejoin="round"
        />
        <Path d="M167 174 L111 186.5" fill="none" stroke="#A69581" strokeWidth={0.65} />
        <Path d="M167 176.8 L111 189" fill="none" stroke="#9B8974" strokeWidth={0.65} />

        {/* Naturally Arched Left Reading Page */}
        <Path
          d="M107 187 C92 167 68 160 47 171 L55 158 C76 150 96 161 107 183 Z"
          fill={`url(#${id('pageLeftGrad')})`}
          stroke="#877867"
          strokeWidth={0.95}
          strokeLinejoin="round"
        />
        <Path
          d="M106.5 184 C93 162 74 152 57 151 L63 145 C81 148 97 160 106.5 182 Z"
          fill="#FFFDF9"
          stroke="#9B8D7C"
          strokeWidth={0.8}
          strokeLinejoin="round"
        />

        {/* Naturally Arched Right Reading Page */}
        <Path
          d="M107 187 C122 167 146 160 167 171 L159 158 C138 150 118 161 107 183 Z"
          fill={`url(#${id('pageRightGrad')})`}
          stroke="#877867"
          strokeWidth={0.95}
          strokeLinejoin="round"
        />
        <Path
          d="M107.5 184 C121 162 140 152 157 151 L151 145 C133 148 117 160 107.5 182 Z"
          fill="#FFFDF9"
          stroke="#9B8D7C"
          strokeWidth={0.8}
          strokeLinejoin="round"
        />

        {/* Subtle Printed Page Lines & Natural Page Curvature Shading */}
        <G stroke="#B8AA99" strokeWidth={0.7} fill="none" opacity={0.72} strokeLinecap="round">
          <Path d="M58 164 Q79 158 98 175" />
          <Path d="M55 168 Q78 163 99 180" />
          <Path d="M156 164 Q135 158 116 175" />
          <Path d="M159 168 Q136 163 115 180" />
        </G>

        {/* Deep Central Book Gutter Shadow */}
        <Path
          d="M104 184 Q107 190 110 184 L108.5 177 Q107 181 105.5 177 Z"
          fill="#5C4D3E"
          opacity={0.45}
        />
      </G>

      {/* ================= HEAD GROUP (preserves subtle CURIOUS tilt) ================= */}
      <AnimatedG rotation={headTilt} originX={108} originY={95}>
        {/* Fluffy Layered Ear Tufts (Left & Right) */}
        <Path
          d="M68 46 C53 41 42 33 37 23 C48 27 60 28 72 33 C64 26 59 22 56 19 C67 23 79 28 87 35 Z"
          fill="#AD7149"
        />
        <Path
          d="M66 43 C54 39 46 33 41 26 C51 29 61 31 71 35 Z"
          fill="#E3B186"
          opacity={0.75}
        />
        <Path
          d="M148 46 C163 41 174 33 179 23 C168 27 156 28 144 33 C152 26 157 22 160 19 C149 23 137 28 129 35 Z"
          fill="#A66B45"
        />
        <Path
          d="M150 43 C162 39 170 33 175 26 C165 29 155 31 145 35 Z"
          fill="#DDA77A"
          opacity={0.72}
        />

        {/* Dimensional Speckled Warm Brown Crown */}
        <Ellipse cx={108} cy={57} rx={47} ry={38} fill={`url(#${id('crownGrad')})`} />

        {/* Realistic Cream Crown Feather Speckles */}
        <G fill="#FFF5E9" opacity={0.82}>
          <Ellipse cx={94} cy={28} rx={2.5} ry={1.35} rotation={-12} originX={94} originY={28} />
          <Ellipse cx={107} cy={25} rx={2.7} ry={1.4} />
          <Ellipse cx={120} cy={29} rx={2.5} ry={1.35} rotation={12} originX={120} originY={29} />
          <Ellipse cx={85} cy={35} rx={2.1} ry={1.15} rotation={-18} originX={85} originY={35} />
          <Ellipse cx={100} cy={34} rx={2.3} ry={1.25} />
          <Ellipse cx={114} cy={35} rx={2.3} ry={1.25} />
          <Ellipse cx={128} cy={36} rx={2.1} ry={1.15} rotation={18} originX={128} originY={36} />
          <Ellipse cx={107} cy={40} rx={2.1} ry={1.15} opacity={0.65} />
        </G>

        {/* Fluffy Slate-Grey & Cream Outer Cheek Feathers */}
        <Path
          d="M61 46 C51 63 53 86 66 99 C76 107 90 110 108 110 C126 110 140 107 150 99 C163 86 165 63 155 46 C145 55 129 55 108 55 C87 55 71 55 61 46 Z"
          fill={`url(#${id('ruffGrad')})`}
          opacity={0.78}
        />

        {/* Fluffy Heart-Shaped Cream Facial Disc */}
        <Path
          d="M64 55 C76 42 94 43 108 53 C122 43 140 42 152 55 C160 72 154 96 136 104 C124 109 92 109 80 104 C62 96 56 72 64 55 Z"
          fill={`url(#${id('faceGrad')})`}
        />

        {/* Refined Feathered Eyebrows */}
        <Path d="M68 54 C79 44 95 45 106 54" fill="none" stroke="#FFFDF9" strokeWidth={3.2} strokeLinecap="round" opacity={0.92} />
        <Path d="M148 54 C137 44 121 45 110 54" fill="none" stroke="#FFFDF9" strokeWidth={3.2} strokeLinecap="round" opacity={0.92} />
        <Path d="M71 51 C82 43 96 44 106 52" fill="none" stroke="#9C7A63" strokeWidth={1.2} strokeLinecap="round" opacity={0.55} />
        <Path d="M145 51 C134 43 120 44 110 52" fill="none" stroke="#9C7A63" strokeWidth={1.2} strokeLinecap="round" opacity={0.55} />

        {/* Subtle Radial Facial Feather Texture & Soft Eye Socket Shading */}
        <Ellipse cx={85} cy={75} rx={22} ry={18.5} fill="#DFC9B4" opacity={0.46} />
        <Ellipse cx={131} cy={75} rx={22} ry={18.5} fill="#DFC9B4" opacity={0.46} />
        <G stroke="#B8A492" strokeWidth={0.85} strokeLinecap="round" opacity={0.45}>
          <Line x1={62} y1={74} x2={57} y2={76} />
          <Line x1={65} y1={84} x2={60} y2={87} />
          <Line x1={72} y1={94} x2={68} y2={98} />
          <Line x1={154} y1={74} x2={159} y2={76} />
          <Line x1={151} y1={84} x2={156} y2={87} />
          <Line x1={144} y1={94} x2={148} y2={98} />
        </G>

        {/* Subtle Cast Shadow of Spectacles onto Facial Feathers (3D Realism) */}
        <G opacity={0.22}>
          <Circle cx={84.5} cy={75.5} r={20.2} fill="none" stroke="#3D2B22" strokeWidth={2.8} />
          <Circle cx={132.5} cy={75.5} r={20.2} fill="none" stroke="#3D2B22" strokeWidth={2.8} />
        </G>

        {/* ================= GLOSSY REALISTIC AMBER-BROWN EYES ================= */}
        {/* Left Eye */}
        <G>
          <Circle cx={86} cy={73} r={14.5} fill="#261913" />
          <Circle cx={86} cy={73} r={13.2} fill={`url(#${id('irisGrad')})`} />
          <Path
            d="M78 81 Q86 86 94 81"
            fill="none"
            stroke="#FFD87A"
            strokeWidth={1.5}
            strokeLinecap="round"
            opacity={0.72}
          />
          <Circle
            cx={86 + pupilShiftX}
            cy={72.5 + pupilShiftY}
            r={!staticMode && mood === 'FOCUS' ? 9.4 : 10.2}
            fill={`url(#${id('pupilGrad')})`}
          />
          <Ellipse
            cx={82 + pupilShiftX * 0.5}
            cy={67.8 + pupilShiftY * 0.5}
            rx={3.7}
            ry={2.9}
            rotation={-22}
            originX={82 + pupilShiftX * 0.5}
            originY={67.8 + pupilShiftY * 0.5}
            fill="#FFFFFF"
            opacity={0.96}
          />
          <Circle
            cx={90.5 + pupilShiftX * 0.5}
            cy={76.8 + pupilShiftY * 0.5}
            r={1.45}
            fill="#FFF7E6"
            opacity={0.88}
          />
        </G>

        {/* Right Eye */}
        <G>
          <Circle cx={130} cy={73} r={14.5} fill="#261913" />
          <Circle cx={130} cy={73} r={13.2} fill={`url(#${id('irisGrad')})`} />
          <Path
            d="M122 81 Q130 86 138 81"
            fill="none"
            stroke="#FFD87A"
            strokeWidth={1.5}
            strokeLinecap="round"
            opacity={0.72}
          />
          <Circle
            cx={130 + pupilShiftX}
            cy={72.5 + pupilShiftY}
            r={!staticMode && mood === 'FOCUS' ? 9.4 : 10.2}
            fill={`url(#${id('pupilGrad')})`}
          />
          <Ellipse
            cx={126 + pupilShiftX * 0.5}
            cy={67.8 + pupilShiftY * 0.5}
            rx={3.7}
            ry={2.9}
            rotation={-22}
            originX={126 + pupilShiftX * 0.5}
            originY={67.8 + pupilShiftY * 0.5}
            fill="#FFFFFF"
            opacity={0.96}
          />
          <Circle
            cx={134.5 + pupilShiftX * 0.5}
            cy={76.8 + pupilShiftY * 0.5}
            r={1.45}
            fill="#FFF7E6"
            opacity={0.88}
          />
        </G>

        {/* Animated Eyelids for Blink / Sleepy (rendered naturally under glasses) */}
        {!staticMode && (isBlinking || mood === 'SLEEPY') && (
          <G>
            <Path
              d={
                mood === 'SLEEPY'
                  ? 'M70 71 Q86 82 102 71 L102 56 L70 56 Z'
                  : 'M70 74 Q86 78 102 74 L102 56 L70 56 Z'
              }
              fill="#EFE5DA"
            />
            <Path
              d={
                mood === 'SLEEPY'
                  ? 'M114 71 Q130 82 146 71 L146 56 L114 56 Z'
                  : 'M114 74 Q130 78 146 74 L146 56 L114 56 Z'
              }
              fill="#EFE5DA"
            />
            <Path
              d={mood === 'SLEEPY' ? 'M72 72 Q86 82 100 72' : 'M72 74 Q86 78 100 74'}
              fill="none"
              stroke="#4A362B"
              strokeWidth={2}
              strokeLinecap="round"
            />
            <Path
              d={mood === 'SLEEPY' ? 'M116 72 Q130 82 144 72' : 'M116 74 Q130 78 144 74'}
              fill="none"
              stroke="#4A362B"
              strokeWidth={2}
              strokeLinecap="round"
            />
          </G>
        )}

        {/* Subtle Calm Attentive Upper Lid for FOCUS state */}
        {!staticMode && mood === 'FOCUS' && !isBlinking && (
          <G>
            <Path d="M71 63 Q86 67 101 63 L101 56 L71 56 Z" fill="#EFE5DA" />
            <Path d="M115 63 Q130 67 145 63 L145 56 L115 56 Z" fill="#EFE5DA" />
          </G>
        )}

        {/* ================= ELEGANT 3D ROUND SCHOLAR SPECTACLES ================= */}
        <G>
          <Circle cx={84} cy={73} r={19.6} fill="#FFFFFF" opacity={0.06} />
          <Circle cx={132} cy={73} r={19.6} fill="#FFFFFF" opacity={0.06} />
          <Path d="M71 63 Q77 56 86 56" fill="none" stroke="#FFFFFF" strokeWidth={1.5} strokeLinecap="round" opacity={0.48} />
          <Path d="M119 63 Q125 56 134 56" fill="none" stroke="#FFFFFF" strokeWidth={1.5} strokeLinecap="round" opacity={0.48} />

          <Circle cx={84} cy={73} r={20.2} fill="none" stroke="#281A15" strokeWidth={3.3} />
          <Circle cx={132} cy={73} r={20.2} fill="none" stroke="#281A15" strokeWidth={3.3} />
          <Circle cx={84} cy={73} r={19} fill="none" stroke="#855A44" strokeWidth={0.85} opacity={0.78} />
          <Circle cx={132} cy={73} r={19} fill="none" stroke="#855A44" strokeWidth={0.85} opacity={0.78} />

          <Path d="M103.8 72 Q108 67.2 112.2 72" fill="none" stroke="#281A15" strokeWidth={3.2} strokeLinecap="round" />
          <Path d="M104.5 71.2 Q108 68 111.5 71.2" fill="none" stroke="#855A44" strokeWidth={0.8} opacity={0.7} />
          <Rect x={59.2} y={69.5} width={5.2} height={5} rx={1.4} fill="#281A15" />
          <Circle cx={61.5} cy={72} r={0.9} fill="#C4966C" />
          <Rect x={151.6} y={69.5} width={5.2} height={5} rx={1.4} fill="#281A15" />
          <Circle cx={154.5} cy={72} r={0.9} fill="#C4966C" />
        </G>

        {/* Sculpted 3D Orange Beak with Occlusion Shadow */}
        <Ellipse cx={108} cy={100.5} rx={4.5} ry={2} fill="#594133" opacity={0.22} />
        <Path
          d="M108 77 C112.2 78 113.8 84 112.2 90.5 C110.8 95.5 109.2 98.5 108 99.5 C106.8 98.5 105.2 95.5 103.8 90.5 C102.2 84 103.8 78 108 77 Z"
          fill={`url(#${id('beakGrad')})`}
          stroke="#853E08"
          strokeWidth={0.95}
        />
        <Path
          d="M107 80.5 C106 85.5 106.2 90.5 107.6 95"
          fill="none"
          stroke="#FFECB8"
          strokeWidth={1.45}
          strokeLinecap="round"
          opacity={0.88}
        />
      </AnimatedG>
    </Svg>
  );

  const innerContent = (
    <View style={[styles.centered, { width: size, height: size }]}>
      {/* Subtle Celebration Sparkles */}
      {!staticMode && mood === 'CELEBRATION' && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <CelebrationSparkleDot
            color="#F5A623"
            size={8}
            style={{ top: 4, left: 8 }}
            delayMs={0}
            active={isAppActive}
          />
          <CelebrationSparkleDot
            color="#4FB3AE"
            size={8}
            style={{ top: 12, right: 4 }}
            delayMs={180}
            active={isAppActive}
          />
          <CelebrationSparkleDot
            color="#5B8AD0"
            size={6}
            style={{ bottom: 24, right: 0 }}
            delayMs={320}
            active={isAppActive}
          />
        </View>
      )}

      {/* Subtle Sleepy Zzz Indicator */}
      {!staticMode && mood === 'SLEEPY' && (
        <SleepyZzzIndicator isDark={isDark} active={isAppActive} />
      )}

      {staticMode || disableRootAnim ? (
        <View style={owlShadowStyle}>{svgElement}</View>
      ) : (
        <Animated.View style={[owlShadowStyle, rootMotionStyle]}>
          {svgElement}
        </Animated.View>
      )}
    </View>
  );

  if (interactive && !staticMode && onTap) {
    return (
      <Pressable
        onPress={onTap}
        accessibilityRole="button"
        accessibilityLabel="Study Sakha Owl Mascot"
        style={({ pressed }) => [
          styles.centered,
          { width: size, height: size },
          pressed && { transform: [{ scale: 0.95 }] },
        ]}
      >
        {innerContent}
      </Pressable>
    );
  }

  return innerContent;
}

/**
 * ============================================================================
 * MINIATURE REALISTIC DECORATIVE LANTERN COMPONENT (Pure RN SVG + Animated)
 * Exact 1:1 visual and animation fidelity:
 * - Antique bronze filigree dome, hanging ring & faceted frame
 * - Warm amber-gold illuminated interior with tiny warm sparkle accents
 * - 920ms two-peak warm blinking glow triggered externally via `blinkTrigger`
 *   (Reproduces exact brightness peaks + soft dip using native Animated opacity
 *   + warm bright-core illumination overlay + expanding radial amber halo)
 * ============================================================================
 */
interface ScholarLanternProps {
  height?: number;
  isDark?: boolean;
  blinkTrigger?: number;
}

function ScholarLantern({
  height = 42,
  isDark = false,
  blinkTrigger = 0,
}: ScholarLanternProps) {
  const AnimatedG = useMemo(() => Animated.createAnimatedComponent(G), []);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const isAndroid = Platform.OS === 'android';
  const restHaloOpacity = isDark ? 0.52 : 0.34;

  const haloScale = useRef(new Animated.Value(1)).current;
  const haloOpacity = useRef(new Animated.Value(restHaloOpacity)).current;
  const glassOpacity = useRef(new Animated.Value(1)).current;
  const brightenOverlayOpacity = useRef(new Animated.Value(0)).current;
  const prevTriggerRef = useRef(blinkTrigger);
  const runningAnimRef = useRef<Animated.CompositeAnimation | null>(null);

  // Sync idle halo opacity with theme switches
  useEffect(() => {
    haloOpacity.setValue(restHaloOpacity);
  }, [restHaloOpacity, haloOpacity]);

  // Trigger the exact 920ms blinking sequence whenever the shared mascot circle is tapped
  useEffect(() => {
    if (blinkTrigger > 0 && blinkTrigger !== prevTriggerRef.current) {
      prevTriggerRef.current = blinkTrigger;
      if (runningAnimRef.current) {
        runningAnimRef.current.stop();
      }

      haloScale.setValue(0.94);
      haloOpacity.setValue(0.4);
      glassOpacity.setValue(1);
      brightenOverlayOpacity.setValue(0);

      const ease = Easing.inOut(Easing.ease);

      // Exact keyframe timings matching CSS 920ms:
      // Light: 0% -> 18% (166ms) -> 38% (184ms) -> 62% (220ms) -> 100% (350ms)
      // Halo:  0% -> 20% (184ms) -> 40% (184ms) -> 64% (221ms) -> 100% (331ms)
      const blinkSequence = Animated.parallel([
        Animated.sequence([
          Animated.parallel([
            Animated.timing(haloScale, { toValue: 1.24, duration: 184, easing: ease, useNativeDriver: true }),
            Animated.timing(haloOpacity, { toValue: 1, duration: 184, easing: ease, useNativeDriver: true }),
          ]),
          Animated.parallel([
            Animated.timing(haloScale, { toValue: 1.0, duration: 184, easing: ease, useNativeDriver: true }),
            Animated.timing(haloOpacity, { toValue: 0.45, duration: 184, easing: ease, useNativeDriver: true }),
          ]),
          Animated.parallel([
            Animated.timing(haloScale, { toValue: 1.18, duration: 221, easing: ease, useNativeDriver: true }),
            Animated.timing(haloOpacity, { toValue: 0.92, duration: 221, easing: ease, useNativeDriver: true }),
          ]),
          Animated.parallel([
            Animated.timing(haloScale, { toValue: 1.0, duration: 331, easing: ease, useNativeDriver: true }),
            Animated.timing(haloOpacity, { toValue: restHaloOpacity, duration: 331, easing: ease, useNativeDriver: true }),
          ]),
        ]),
        Animated.sequence([
          Animated.parallel([
            Animated.timing(glassOpacity, { toValue: 1, duration: 166, easing: ease, useNativeDriver: false }),
            Animated.timing(brightenOverlayOpacity, { toValue: isAndroid ? 0.68 : 0.56, duration: 166, easing: ease, useNativeDriver: false }),
          ]),
          Animated.parallel([
            Animated.timing(glassOpacity, { toValue: 0.72, duration: 184, easing: ease, useNativeDriver: false }),
            Animated.timing(brightenOverlayOpacity, { toValue: 0, duration: 184, easing: ease, useNativeDriver: false }),
          ]),
          Animated.parallel([
            Animated.timing(glassOpacity, { toValue: 1, duration: 220, easing: ease, useNativeDriver: false }),
            Animated.timing(brightenOverlayOpacity, { toValue: isAndroid ? 0.54 : 0.42, duration: 220, easing: ease, useNativeDriver: false }),
          ]),
          Animated.parallel([
            Animated.timing(glassOpacity, { toValue: 1, duration: 350, easing: ease, useNativeDriver: false }),
            Animated.timing(brightenOverlayOpacity, { toValue: 0, duration: 350, easing: ease, useNativeDriver: false }),
          ]),
        ]),
      ]);

      runningAnimRef.current = blinkSequence;
      blinkSequence.start();
    }
  }, [blinkTrigger, haloScale, haloOpacity, glassOpacity, brightenOverlayOpacity, restHaloOpacity, isAndroid]);

  useEffect(() => {
    return () => {
      if (runningAnimRef.current) runningAnimRef.current.stop();
    };
  }, []);

  const { width: viewportWidth } = useWindowDimensions();
  const [measuredWidth, setMeasuredWidth] = useState(Math.max(240, viewportWidth || 360));
  const width = Math.min(Math.round(height * 0.6), Math.max(24, Math.round(measuredWidth * 0.72)));
  const haloSize = Math.min(Math.round(height * (isAndroid ? 1.3 : 1.15)), Math.max(36, measuredWidth));
  const id = (name: string) => `${name}-${uid}`;

  return (
    <View
      pointerEvents="none"
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0 && w !== measuredWidth) setMeasuredWidth(w);
      }}
      style={[styles.centered, { width, height }]}
    >
      {/* Subtle warm ambient radial halo (brightens softly only when triggered) */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: haloSize,
          height: haloSize,
          opacity: haloOpacity,
          transform: [{ scale: haloScale }],
        }}
      >
        <Svg width={haloSize} height={haloSize} viewBox="0 0 100 100">
          <Defs>
            <RadialGradient id={id('haloGrad')} cx="50%" cy="50%" r="50%">
              <Stop
                offset="0%"
                stopColor={isDark ? '#FFBE48' : '#F5A82E'}
                stopOpacity={isDark ? (isAndroid ? 0.58 : 0.42) : (isAndroid ? 0.5 : 0.34)}
              />
              <Stop
                offset="48%"
                stopColor={isDark ? '#EB861A' : '#DC7C18'}
                stopOpacity={isDark ? (isAndroid ? 0.25 : 0.16) : (isAndroid ? 0.2 : 0.12)}
              />
              <Stop offset="74%" stopColor="#EB861A" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={50} cy={50} r={50} fill={`url(#${id('haloGrad')})`} />
        </Svg>
      </Animated.View>

      <Svg viewBox="0 0 64 106" width={width} height={height}>
        <Defs>
          {/* Antique dark bronze metallic frame */}
          <LinearGradient id={id('bronzeFrame')} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#1A130F" />
            <Stop offset="28%" stopColor="#3D2C22" />
            <Stop offset="52%" stopColor="#261B15" />
            <Stop offset="78%" stopColor="#4A3629" />
            <Stop offset="100%" stopColor="#16100C" />
          </LinearGradient>

          {/* Warm amber-gold illuminated lantern glass */}
          <RadialGradient id={id('lanternGlass')} cx="50%" cy="54%" r="60%">
            <Stop offset="0%" stopColor="#FFF7CC" />
            <Stop offset="32%" stopColor="#FFD15C" />
            <Stop offset="68%" stopColor="#E67A17" />
            <Stop offset="100%" stopColor="#943408" />
          </RadialGradient>

          {/* Warm amber side panel glass */}
          <LinearGradient id={id('sideGlass')} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#C9520E" />
            <Stop offset="48%" stopColor="#F59E2D" />
            <Stop offset="100%" stopColor="#A63D0A" />
          </LinearGradient>

          {/* Ground reflection glow */}
          <RadialGradient id={id('baseGlow')} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#F59E2D" stopOpacity={isDark ? 0.45 : 0.28} />
            <Stop offset="100%" stopColor="#F59E2D" stopOpacity={0} />
          </RadialGradient>
        </Defs>

        {/* Soft warm reflection beneath the base */}
        <Ellipse cx={32} cy={100} rx={22} ry={5} fill={`url(#${id('baseGlow')})`} />

        {/* Top Hanging Ring & Finial Knob */}
        <Circle cx={32} cy={8.5} r={5.2} fill="none" stroke="#2D211A" strokeWidth={2.1} />
        <Circle cx={32} cy={8.5} r={4.8} fill="none" stroke="#6E513F" strokeWidth={0.6} opacity={0.65} />
        <Ellipse cx={32} cy={13.5} rx={3.4} ry={2.6} fill={`url(#${id('bronzeFrame')})`} />

        {/* Ornate Filigree Domed Cupola */}
        <Path
          d="M21 31 C21 20 26 14 32 14 C38 14 43 20 43 31 Z"
          fill={`url(#${id('bronzeFrame')})`}
          stroke="#140E0B"
          strokeWidth={0.9}
        />
        {/* Warm light peeking through cupola scrollwork */}
        <AnimatedG opacity={glassOpacity}>
          <G opacity={0.82}>
            <Path d="M26 28 Q27.5 21 30 22 Q29 26 28 28 Z" fill="#F29B30" />
            <Path d="M38 28 Q36.5 21 34 22 Q35 26 36 28 Z" fill="#F29B30" />
            <Ellipse cx={32} cy={24.5} rx={1.6} ry={3.2} fill="#FFD978" />
          </G>
        </AnimatedG>
        <AnimatedG opacity={brightenOverlayOpacity}>
          <Ellipse cx={32} cy={24.5} rx={2.2} ry={3.8} fill="#FFFDE4" />
        </AnimatedG>

        {/* Sloped Pierced Metal Shoulder */}
        <Path
          d="M14 38 L20 31 L44 31 L50 38 Z"
          fill={`url(#${id('bronzeFrame')})`}
          stroke="#140E0B"
          strokeWidth={0.9}
          strokeLinejoin="round"
        />
        {/* Tiny shoulder ventilation cutouts */}
        <AnimatedG opacity={glassOpacity}>
          <G fill="#F5A638" opacity={0.75}>
            <Rect x={21} y={33.2} width={3.2} height={2.4} rx={0.6} />
            <Rect x={26.8} y={33.2} width={3.8} height={2.4} rx={0.6} />
            <Rect x={33.4} y={33.2} width={3.8} height={2.4} rx={0.6} />
            <Rect x={39.8} y={33.2} width={3.2} height={2.4} rx={0.6} />
          </G>
        </AnimatedG>

        {/* ================= ILLUMINATED AMBER GLASS BODY ================= */}
        <AnimatedG opacity={glassOpacity}>
          <Rect x={16.5} y={40.5} width={7} height={51} fill={`url(#${id('sideGlass')})`} />
          <Rect x={40.5} y={40.5} width={7} height={51} fill={`url(#${id('sideGlass')})`} />
          <Rect x={24} y={40.5} width={16} height={51} fill={`url(#${id('lanternGlass')})`} />

          {/* Tiny warm internal fairy-light sparkles */}
          <G fill="#FFFCE0">
            <Circle cx={31.5} cy={52} r={2.1} opacity={0.92} />
            <Circle cx={28} cy={61} r={1.6} opacity={0.88} />
            <Circle cx={35.2} cy={66} r={2.2} opacity={0.95} />
            <Circle cx={30} cy={75} r={1.9} opacity={0.92} />
            <Circle cx={34} cy={82} r={2.3} opacity={0.95} />
            <Circle cx={20} cy={59} r={1.2} opacity={0.75} />
            <Circle cx={44} cy={70} r={1.2} opacity={0.75} />
          </G>
        </AnimatedG>

        {/* Warm bright-core blink peak overlay (reproduces CSS brightness(1.48) smoothly) */}
        <AnimatedG opacity={brightenOverlayOpacity}>
          <Rect x={16.5} y={40.5} width={7} height={51} fill="#FFE99A" />
          <Rect x={40.5} y={40.5} width={7} height={51} fill="#FFE99A" />
          <Rect x={24} y={40.5} width={16} height={51} fill="#FFFBE0" />
        </AnimatedG>

        {/* Subtle Dark-Bronze Decorative Fretwork & Frame Pillars */}
        <G stroke="#1C130E" strokeLinecap="round" fill="none">
          <Path d="M24.5 46 Q32 41.5 39.5 46" strokeWidth={1.2} opacity={0.85} />
          <Path d="M24.5 87 Q32 91.5 39.5 87" strokeWidth={1.2} opacity={0.85} />
          <Path d="M25 56 L32 64 L39 56" strokeWidth={0.65} opacity={0.35} />
          <Path d="M25 76 L32 68 L39 76" strokeWidth={0.65} opacity={0.35} />
        </G>

        {/* Sturdy Vertical Bronze Corner Pillars & Horizontal Caps */}
        <Rect x={14} y={38} width={36} height={3.2} rx={1} fill={`url(#${id('bronzeFrame')})`} />
        <Rect x={14.5} y={40} width={2.8} height={53} fill={`url(#${id('bronzeFrame')})`} />
        <Rect x={22.8} y={40} width={2.6} height={53} fill={`url(#${id('bronzeFrame')})`} />
        <Rect x={38.6} y={40} width={2.6} height={53} fill={`url(#${id('bronzeFrame')})`} />
        <Rect x={46.7} y={40} width={2.8} height={53} fill={`url(#${id('bronzeFrame')})`} />

        {/* Subtle metallic vertical edge catchlights */}
        <Line x1={23.8} y1={42} x2={23.8} y2={91} stroke="#6E5240" strokeWidth={0.6} opacity={0.65} />
        <Line x1={40.2} y1={42} x2={40.2} y2={91} stroke="#6E5240" strokeWidth={0.6} opacity={0.65} />

        {/* Grounded Octagonal Antique Bronze Base */}
        <Path
          d="M13 92.5 L51 92.5 L53 98.5 L11 98.5 Z"
          fill={`url(#${id('bronzeFrame')})`}
          stroke="#120C09"
          strokeWidth={0.9}
          strokeLinejoin="round"
        />
        <Line x1={15} y1={94.5} x2={49} y2={94.5} stroke="#6B503F" strokeWidth={0.7} opacity={0.6} />
      </Svg>
    </View>
  );
}

/**
 * ============================================================================
 * REUSABLE SYNCHRONIZED OWL & LANTERN MASCOT GROUP
 * Used identically on both Homepage central circle and Focus Timer circle:
 * - Single shared Animated.View drives vertical floating & mood transforms
 *   for both Owl and miniature lantern in exact lockstep (zero drift)
 * - Single unified Pressable triggers Owl tap response & lantern blink together
 * ============================================================================
 */
interface OwlMascotGroupProps {
  owlSize?: number;
  lanternHeight?: number;
  owlOffsetX?: number;
  lanternOffsetX?: number;
  lanternOffsetY?: number;
  interactionWidth?: number;
  interactionHeight?: number;
  mood?: OwlMood;
  disableHeadTilt?: boolean;
  onTap?: () => void;
  isDark?: boolean;
  interactive?: boolean;
  isAppActive?: boolean;
  ariaLabel?: string;
}

export function OwlMascotGroup({
  owlSize = 120,
  lanternHeight,
  owlOffsetX,
  lanternOffsetX,
  lanternOffsetY,
  interactionWidth,
  interactionHeight,
  mood = 'IDLE',
  disableHeadTilt = false,
  onTap,
  isDark = false,
  interactive = true,
  isAppActive = true,
  ariaLabel = 'Study Sakha Owl and lantern — tap to interact',
}: OwlMascotGroupProps) {
  const [lanternBlinkTrigger, setLanternBlinkTrigger] = useState(0);

  const resolvedLanternHeight = lanternHeight ?? Math.round(owlSize * 0.28);
  const resolvedLanternWidth = Math.round(resolvedLanternHeight * 0.6);
  const resolvedOwlOffsetX = owlOffsetX ?? -Math.round(owlSize * 0.045);
  const resolvedLanternOffsetX = lanternOffsetX ?? Math.round(owlSize * 0.335);
  const resolvedLanternOffsetY = lanternOffsetY ?? Math.round(owlSize * 0.135);
  const resolvedWidth = interactionWidth ?? Math.round(owlSize * 1.12);
  const resolvedHeight = interactionHeight ?? Math.round(owlSize * 1.12);

  // Shared floating & mood animation applied to the parent container
  const sharedMotionStyle = useOwlMotionAnimation(mood, isAppActive);

  const handleUnifiedTap = useCallback(() => {
    setLanternBlinkTrigger((c) => c + 1);
    if (onTap) onTap();
  }, [onTap]);

  const sharedAnimatedComposition = (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.centered,
        { width: owlSize, height: owlSize },
        sharedMotionStyle,
      ]}
    >
      {/* Scholarly Owl Character (internal expressions active; root float delegated to parent) */}
      <View
        pointerEvents="none"
        style={[
          styles.centered,
          { transform: [{ translateX: resolvedOwlOffsetX }] },
        ]}
      >
        <StudySakhaOwl
          size={owlSize}
          mood={mood}
          isDark={isDark}
          interactive={false}
          disableRootAnim={true}
          disableHeadTilt={disableHeadTilt}
          isAppActive={isAppActive}
        />
      </View>

      {/* Miniature Lantern locked to the same animated parent container */}
      <View
        pointerEvents="none"
        style={[
          styles.centered,
          {
            position: 'absolute',
            left: owlSize / 2 + resolvedLanternOffsetX - resolvedLanternWidth / 2,
            top: owlSize / 2 + resolvedLanternOffsetY - resolvedLanternHeight / 2,
            width: resolvedLanternWidth,
            height: resolvedLanternHeight,
          },
        ]}
      >
        <ScholarLantern
          height={resolvedLanternHeight}
          isDark={isDark}
          blinkTrigger={lanternBlinkTrigger}
        />
      </View>
    </Animated.View>
  );

  if (!interactive) {
    return (
      <View style={[styles.centered, { width: resolvedWidth, height: resolvedHeight }]}>
        {sharedAnimatedComposition}
      </View>
    );
  }

  return (
    <Pressable
      onPress={handleUnifiedTap}
      accessibilityRole="button"
      accessibilityLabel={ariaLabel}
      style={({ pressed }) => [
        styles.centered,
        {
          width: resolvedWidth,
          height: resolvedHeight,
          borderRadius: Math.max(resolvedWidth, resolvedHeight) / 2,
        },
        pressed && { transform: [{ scale: 0.95 }] },
      ]}
    >
      {sharedAnimatedComposition}
    </Pressable>
  );
}

export function FocusTimerCircle({
  theme,
  blurTarget,
  progress,
  remainingTime,
  isAppActive,
  owlMood,
  onOwlTap,
  breakControl,
  size = 210,
}: {
  theme: ThemeTokens;
  blurTarget: React.RefObject<View | null>;
  progress: number;
  remainingTime: string;
  isAppActive: boolean;
  owlMood: OwlMood;
  onOwlTap: () => void;
  breakControl: ReactNode;
  size?: number;
}) {
  const AnimatedCircle = useMemo(() => Animated.createAnimatedComponent(Circle), []);
  const surfaceSize = size + 18;
  const ringSize = surfaceSize + 26;
  const stroke = 3.5;
  const radius = (ringSize - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference * (1 - Math.max(0, Math.min(1, progress)));
  const animatedOffset = useRef(new Animated.Value(targetOffset)).current;
  const animatedStroke = useMemo(
    () => animatedOffset.interpolate({
      inputRange: [0, circumference * 0.05, circumference * 0.25, circumference],
      outputRange: [theme.success, theme.danger, theme.warning, theme.primary],
    }),
    [animatedOffset, circumference, theme.danger, theme.primary, theme.success, theme.warning],
  );

  useEffect(() => {
    Animated.timing(animatedOffset, {
      toValue: targetOffset,
      duration: 500,
      easing: Easing.out(Easing.ease),
      useNativeDriver: false,
    }).start();
  }, [targetOffset, animatedOffset]);

  return (
    <View
      testID="focus-timer-progress-ring-container"
      style={{ width: ringSize, height: ringSize, alignItems: 'center', justifyContent: 'center' }}
    >
      <Svg width={ringSize} height={ringSize} pointerEvents="none" style={StyleSheet.absoluteFill}>
        <G rotation={-90} originX={ringSize / 2} originY={ringSize / 2}>
          <Circle
            testID="focus-timer-progress-ring-track"
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={radius}
            fill="none"
            stroke={theme.surfaceSubtle}
            strokeWidth={stroke}
          />
          <AnimatedCircle
            testID="focus-timer-progress-ring-value"
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={radius}
            fill="none"
            stroke={animatedStroke}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={animatedOffset}
          />
        </G>
      </Svg>
      <View
        testID="focus-timer-circle-surface"
        style={[
          styles.centered,
          getSoftShadow(theme.mode === 'dark'),
          {
            width: surfaceSize,
            height: surfaceSize,
            borderRadius: surfaceSize / 2,
            backgroundColor: 'transparent',
            borderWidth: 1,
            borderColor: theme.border,
          },
        ]}
      >
        <View
          testID="focus-timer-circle-frosted-surface"
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              borderRadius: surfaceSize / 2,
              overflow: 'hidden',
              backgroundColor: getFrostedSurfaceColor(theme.surface),
            },
          ]}
        >
          <BlurView
            testID="focus-timer-circle-blur"
            blurTarget={blurTarget}
            blurMethod="dimezisBlurView"
            intensity={32}
            tint={theme.mode === 'dark' ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
        </View>
        <View
          style={[
            StyleSheet.absoluteFill,
            styles.centered,
            { width: '100%', gap: 0 },
          ]}
        >
          <OwlMascotGroup
            owlSize={72}
            lanternHeight={25}
            owlOffsetX={-8}
            lanternOffsetX={29}
            lanternOffsetY={10}
            interactionWidth={110}
            interactionHeight={75}
            mood={owlMood}
            onTap={onOwlTap}
            isDark={theme.mode === 'dark'}
            isAppActive={isAppActive}
            ariaLabel="Focus Centre Owl and lantern — tap to interact"
          />
          <Text
            adjustsFontSizeToFit
            numberOfLines={1}
            style={{
              fontSize: 36,
              fontWeight: '800',
              letterSpacing: -0.6,
              marginTop: 4,
              color: theme.textPrimary,
              fontVariant: ['tabular-nums'],
            }}
          >
            {remainingTime}
          </Text>
          <View style={{ marginTop: 4 }}>{breakControl}</View>
        </View>
      </View>
    </View>
  );
}

/**
 * ============================================================================
 * REUSABLE CIRCULAR RADIAL ACTION BUTTON
 * Perfect circle, soft elevation, controlled border, label cleanly aligned below.
 * ============================================================================
 */
interface CircularOrbitButtonProps {
  action: OrbitActionConfig;
  x: number;
  y: number;
  size: number;
  theme: ThemeTokens;
  onSelect: (id: OrbitActionId) => void;
  badgeText: string | null;
}

function CircularOrbitButton({
  action,
  x,
  y,
  size,
  theme,
  onSelect,
  badgeText,
}: CircularOrbitButtonProps) {
  const Icon = action.icon;
  const isDark = theme.mode === 'dark';
  const colors = getActionColors(action.semantic, isDark);
  const iconSize = size <= 62 ? 21 : 24;
  const wrapperWidth = Math.max(size, 84);
  const labelHeight = 18;
  const buttonStyle = [
    styles.centered,
    getSoftShadow(isDark),
    {
      width: size,
      height: size,
      minWidth: 48,
      minHeight: 48,
      borderRadius: size / 2,
      backgroundColor: theme.surface,
      borderWidth: 1.5,
      borderColor: colors.border,
    },
  ];
  const buttonContent = (
    <>
      <View
        style={[
          styles.centered,
          {
            width: size - 14,
            height: size - 14,
            borderRadius: (size - 14) / 2,
            backgroundColor: colors.tint,
          },
        ]}
      >
        <Icon size={iconSize} strokeWidth={2.1} color={colors.icon} />
      </View>
      {badgeText && (
        <View style={[styles.orbitBadge, { backgroundColor: colors.icon }]}>
          <Text style={styles.orbitBadgeText}>{badgeText}</Text>
        </View>
      )}
    </>
  );
  const label = (
    <Text
      numberOfLines={1}
      style={{
        marginTop: 6,
        height: labelHeight,
        fontSize: 11,
        fontWeight: '600',
        letterSpacing: -0.2,
        color: theme.textPrimary,
        textAlign: 'center',
      }}
    >
      {action.label}
    </Text>
  );

  return (
    <View
      style={{
        position: 'absolute',
        left: x - wrapperWidth / 2,
        top: y - size / 2,
        width: wrapperWidth,
        alignItems: 'center',
        zIndex: 10,
      }}
    >
      <Pressable
        onPress={() => onSelect(action.id)}
        accessibilityRole="button"
        accessibilityLabel={action.label}
        style={{ alignItems: 'center' }}
      >
        {({ pressed }) => (
          <>
            <View style={[buttonStyle, pressed && { transform: [{ scale: 0.9 }] }]}>
              {buttonContent}
            </View>
            {label}
          </>
        )}
      </Pressable>
    </View>
  );
}

/**
 * ============================================================================
 * 360° RADIAL ORBIT COMPONENT
 * Dynamically measures width via React Native `onLayout` so it stays
 * mathematically balanced across 320dp, 360dp, 375dp, 390dp, 412dp & 430dp.
 * ============================================================================
 */
interface StudyPlannerOrbitProps {
  theme: ThemeTokens;
  owlMood: OwlMood;
  onOwlTap: () => void;
  onSelectAction: (id: OrbitActionId) => void;
  boostPercent: number;
  focusTimerRunning: boolean;
  focusLockActive: boolean;
  pendingTaskCount: number;
  isAppActive: boolean;
}

export function StudyPlannerOrbit({
  theme,
  owlMood,
  onOwlTap,
  onSelectAction,
  boostPercent,
  focusTimerRunning,
  focusLockActive,
  pendingTaskCount,
  isAppActive,
}: StudyPlannerOrbitProps) {
  const { width: windowWidth } = useWindowDimensions();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [measuredWidth, setMeasuredWidth] = useState(Math.max(240, windowWidth || 360));

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) setMeasuredWidth(w);
  }, []);

  const layout = useMemo(() => calculateRadialLayout(measuredWidth), [measuredWidth]);

  const getBadgeForAction = (id: OrbitActionId): string | null => {
    if (id === 'boost' && boostPercent > 0) return `${boostPercent}%`;
    if (id === 'focus-timer' && focusTimerRunning) return 'ON';
    if (id === 'focus-lock' && focusLockActive) return 'ON';
    if (id === 'add-task' && pendingTaskCount > 0) return `${pendingTaskCount}`;
    return null;
  };

  const glowSize = layout.owlSize * 1.48;
  const mascotInteractionSize = Math.round(layout.owlSize * 1.12);
  const isAndroid = Platform.OS === 'android';

  return (
    <View
      onLayout={handleLayout}
      style={{
        width: '100%',
        height: layout.containerHeight,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          width: layout.safeWidth,
          height: layout.containerHeight,
          position: 'relative',
        }}
      >
        {/* Subtle Geometric Orbit Guide Ring + Ambient Radial Owl Glow */}
        <Svg
          pointerEvents="none"
          width={layout.safeWidth}
          height={layout.containerHeight}
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <RadialGradient id={`owlGlow-${uid}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={theme.owlGlowInner} stopOpacity={isAndroid ? 0.75 : 1} />
              <Stop offset="52%" stopColor={theme.owlGlowMid} stopOpacity={isAndroid ? 0.35 : 1} />
              <Stop offset="75%" stopColor={theme.owlGlowOuter} stopOpacity={0} />
            </RadialGradient>
          </Defs>

          {/* Soft Circular Ambient Glow Behind Owl */}
          <Circle
            cx={layout.centerX}
            cy={layout.centerY}
            r={glowSize / 2}
            fill={`url(#owlGlow-${uid})`}
          />

          {/* Outer fine dashed 360° orbit path */}
          <Circle
            cx={layout.centerX}
            cy={layout.centerY}
            r={layout.radius}
            fill="none"
            stroke={theme.orbitRing}
            strokeWidth={1.25}
            strokeDasharray={[4, 6]}
          />

          {/* Inner delicate halo ring around Owl */}
          <Circle
            cx={layout.centerX}
            cy={layout.centerY}
            r={layout.owlSize * 0.56}
            fill="none"
            stroke={theme.orbitRing}
            strokeWidth={1}
            opacity={0.7}
          />
        </Svg>

        {/* Exact Center Synchronized Owl & Miniature Lantern Mascot Group */}
        <View
          style={[
            styles.centered,
            {
              position: 'absolute',
              left: layout.centerX - mascotInteractionSize / 2,
              top: layout.centerY - mascotInteractionSize / 2,
              width: mascotInteractionSize,
              height: mascotInteractionSize,
              zIndex: 8,
            },
          ]}
        >
          <OwlMascotGroup
            owlSize={layout.owlSize}
            lanternHeight={Math.round(layout.owlSize * 0.28)}
            owlOffsetX={-Math.round(layout.owlSize * 0.045)}
            lanternOffsetX={Math.round(layout.owlSize * 0.335)}
            lanternOffsetY={Math.round(layout.owlSize * 0.135)}
            interactionWidth={mascotInteractionSize}
            interactionHeight={mascotInteractionSize}
            mood={owlMood}
            disableHeadTilt={isAndroid}
            onTap={onOwlTap}
            isDark={theme.mode === 'dark'}
            isAppActive={isAppActive}
          />
        </View>

        {/* Six Perfectly Circular Action Buttons in Exact Clockwise 360° Order */}
        {layout.positions.map((pos) => (
          <CircularOrbitButton
            key={pos.id}
            action={pos}
            x={pos.x}
            y={pos.y}
            size={layout.buttonSize}
            theme={theme}
            onSelect={onSelectAction}
            badgeText={getBadgeForAction(pos.id)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbitBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  orbitBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
