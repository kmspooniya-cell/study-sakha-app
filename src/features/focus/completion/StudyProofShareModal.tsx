import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import {
  SSDSButton,
  SSDSIcon,
  SSDSIconButton,
  SSDSSurface,
  SSDSText,
  useSSDSTheme,
} from '../../../../lib/ssds';
import {
  Award,
  BadgeCheck,
  BookOpen,
  Check,
  Cloud,
  Download,
  Flame,
  Move,
  Share2,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';

export type MoodType = 'distracted' | 'steady' | 'flow';
type ShareThemeId = 'obsidian' | 'aura' | 'receipt' | 'minimal';

interface ShareThemeMeta {
  id: ShareThemeId;
  label: string;
  dotColors: [string, string, ...string[]];
}

// Export-card templates keep their user-selectable artwork palettes; modal surfaces use SSDS tokens.
const SAKHA = {
  50: '#ecfdf5',
  100: '#d1fae5',
  200: '#a7f3d0',
  300: '#6ee7b7',
  400: '#34d399',
  500: '#10b981',
  600: '#059669',
  700: '#047857',
  950: '#022c22',
};

const SLATE = {
  50: '#f8fafc',
  100: '#f1f5f9',
  200: '#e2e8f0',
  300: '#cbd5e1',
  400: '#94a3b8',
  500: '#64748b',
  600: '#475569',
  700: '#334155',
  800: '#1e293b',
  900: '#0f172a',
  950: '#020617',
  darkBg: '#0B1120',
};

const FONT_MONO = Platform.select({
  ios: 'JetBrainsMono-Bold',
  android: 'monospace',
  default: 'monospace',
});

const MINI_RING_RADIUS = 26;
const MINI_RING_CIRCUMFERENCE = 2 * Math.PI * MINI_RING_RADIUS;
const BARCODE_WIDTHS = [2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 1, 3, 2, 1, 2, 1, 3, 1, 2, 1, 1, 2];
const SHARE_THEMES: ShareThemeMeta[] = [
  { id: 'obsidian', label: 'Obsidian', dotColors: ['#0f172a', '#059669'] },
  { id: 'aura', label: 'Aura', dotColors: ['#4f46e5', '#14b8a6', '#34d399'] },
  { id: 'receipt', label: 'Focus Pass', dotColors: ['#fef3c7', '#d6d3d1'] },
  { id: 'minimal', label: 'Swiss', dotColors: ['#f1f5f9', '#94a3b8'] },
];

const MOOD_META: Record<MoodType, { icon: LucideIcon; label: string; shortLabel: string }> = {
  distracted: { icon: Cloud, label: 'Distracted', shortLabel: 'Distracted' },
  steady: { icon: Target, label: 'Steady Focus', shortLabel: 'Steady' },
  flow: { icon: Zap, label: 'Deep Flow', shortLabel: 'Deep Flow' },
};

export interface StudyProofShareModalProps {
  visible: boolean;
  onClose: () => void;
  onShowToast: (msg: string) => void;
  onPostToGroup: () => void;
  darkMode: boolean;
  sessionType: 'early' | 'complete';
  percent: number;
  focusedTimeText: string;
  dailyPlain: string;
  streak: number;
  weekStreak: { day: string; done: boolean }[];
  selectedSubject: string;
  mood: MoodType;
  sessionMode: 'timer' | 'stopwatch' | 'pomodoro';
  sessionDisplayId: string;
  sessionDateLabel: string;
  sessionTimeLabel: string;
  sessionEndedAt: Date;
}

export function StudyProofShareModal({
  visible,
  onClose,
  onShowToast,
  onPostToGroup,
  darkMode,
  sessionType,
  percent,
  focusedTimeText,
  dailyPlain,
  streak,
  weekStreak,
  selectedSubject,
  mood,
  sessionMode,
  sessionDisplayId,
  sessionDateLabel,
  sessionTimeLabel,
  sessionEndedAt,
}: StudyProofShareModalProps) {
  const { tokens } = useSSDSTheme();
  const { width } = useWindowDimensions();

  const [shareTheme, setShareTheme] = useState<ShareThemeId>('obsidian');
  const [showVerifiedSeal, setShowVerifiedSeal] = useState<boolean>(true);
  const [isExportingCard, setIsExportingCard] = useState<boolean>(false);

  const proofCardRef = useRef<View>(null);
  const [cardLayout, setCardLayout] = useState({ width: 340, height: 320 });

  // Share Modal float-in animation
  const [modalFloatAnim] = useState(() => new Animated.Value(0));

  // Interactive 3D Collectible Card Tilt & Holographic Sheen
  const [tiltXAnim] = useState(() => new Animated.Value(0));
  const [tiltYAnim] = useState(() => new Animated.Value(0));
  const [cardScaleAnim] = useState(() => new Animated.Value(1));
  const [sheenXAnim] = useState(() => new Animated.Value(0.5));
  const [sheenYAnim] = useState(() => new Animated.Value(0.5));
  const [sheenOpacityAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!visible) return;
    modalFloatAnim.setValue(0);
    Animated.timing(modalFloatAnim, {
      toValue: 1,
      duration: 380,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  }, [modalFloatAnim, visible]);

  // --- 3D Card Tilt PanResponder (Exact Match for Mouse/Touch 3D Tilt & Holo Sheen) ---
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          const { locationX, locationY } = evt.nativeEvent;
          const { width: layoutWidth, height: layoutHeight } = cardLayout;
          const nx = Math.max(0, Math.min(1, locationX / (layoutWidth || 340)));
          const ny = Math.max(0, Math.min(1, locationY / (layoutHeight || 320)));

          Animated.parallel([
            Animated.spring(cardScaleAnim, { toValue: 1.015, useNativeDriver: true }),
            Animated.timing(tiltYAnim, { toValue: (nx - 0.5) * 14, duration: 120, useNativeDriver: true }),
            Animated.timing(tiltXAnim, { toValue: (0.5 - ny) * 14, duration: 120, useNativeDriver: true }),
            Animated.timing(sheenXAnim, { toValue: nx, duration: 80, useNativeDriver: true }),
            Animated.timing(sheenYAnim, { toValue: ny, duration: 80, useNativeDriver: true }),
            Animated.timing(sheenOpacityAnim, { toValue: 1, duration: 180, useNativeDriver: true }),
          ]).start();
        },
        onPanResponderMove: (evt) => {
          const { locationX, locationY } = evt.nativeEvent;
          const { width: layoutWidth, height: layoutHeight } = cardLayout;
          const nx = Math.max(0, Math.min(1, locationX / (layoutWidth || 340)));
          const ny = Math.max(0, Math.min(1, locationY / (layoutHeight || 320)));

          tiltYAnim.setValue((nx - 0.5) * 14);
          tiltXAnim.setValue((0.5 - ny) * 14);
          sheenXAnim.setValue(nx);
          sheenYAnim.setValue(ny);
        },
        onPanResponderRelease: () => {
          Animated.parallel([
            Animated.spring(tiltXAnim, { toValue: 0, friction: 6, useNativeDriver: true }),
            Animated.spring(tiltYAnim, { toValue: 0, friction: 6, useNativeDriver: true }),
            Animated.spring(cardScaleAnim, { toValue: 1, friction: 6, useNativeDriver: true }),
            Animated.timing(sheenOpacityAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
          ]).start();
        },
        onPanResponderTerminate: () => {
          Animated.parallel([
            Animated.spring(tiltXAnim, { toValue: 0, useNativeDriver: true }),
            Animated.spring(tiltYAnim, { toValue: 0, useNativeDriver: true }),
            Animated.spring(cardScaleAnim, { toValue: 1, useNativeDriver: true }),
            Animated.timing(sheenOpacityAnim, { toValue: 0, duration: 250, useNativeDriver: true }),
          ]).start();
        },
      }),
    [cardLayout, cardScaleAnim, sheenOpacityAnim, sheenXAnim, sheenYAnim, tiltXAnim, tiltYAnim]
  );

  const rotateXInterpolate = tiltXAnim.interpolate({
    inputRange: [-10, 10],
    outputRange: ['-10deg', '10deg'],
  });
  const rotateYInterpolate = tiltYAnim.interpolate({
    inputRange: [-10, 10],
    outputRange: ['-10deg', '10deg'],
  });
  const sheenTranslateX = sheenXAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-130, 130],
  });
  const sheenTranslateY = sheenYAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-110, 110],
  });

  // --- High-DPI PNG Capture, Native OS Share & Gallery Save ---
  const captureProofCardUri = async (): Promise<string> => {
    if (!proofCardRef.current) throw new Error('The proof card is not ready to export.');
    return captureRef(proofCardRef, {
      format: 'png',
      quality: 1.0,
      result: 'tmpfile',
      width: 900,
    });
  };

  const shareProofCardImage = async () => {
    setIsExportingCard(true);
    try {
      const uri = await captureProofCardUri();
      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) throw new Error('Sharing is not supported on this device.');
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        dialogTitle: 'My Study Sakha Focus Proof',
        UTI: 'public.png',
      });
      onClose();
      onShowToast('Study Proof Card shared!');
    } catch (error) {
      console.error('Study proof card could not be shared:', error);
      onShowToast(error instanceof Error ? error.message : 'Unable to share the Study Proof Card.');
    } finally {
      setIsExportingCard(false);
    }
  };

  const downloadProofCardImage = async () => {
    if (Platform.OS === 'web') {
      onShowToast('Gallery saving is available in the mobile app');
      return;
    }
    try {
      const uri = await captureProofCardUri();
      const { Asset, requestPermissionsAsync } = await import('expo-media-library');
      const { status } = await requestPermissionsAsync(true);
      if (status !== 'granted') {
        onShowToast('Gallery permission needed to save PNG');
        return;
      }
      await Asset.create(uri);
      onShowToast('High-res Proof Card PNG saved!');
    } catch (error) {
      console.error('Study proof card could not be saved:', error);
      onShowToast(error instanceof Error ? error.message : 'Unable to save the Study Proof Card.');
    }
  };

  const postCardToGroup = () => {
    onClose();
    onPostToGroup();
  };

  // --- Proof Card Renderer (All 4 Themes: Obsidian, Aura, Focus Pass / Receipt, Swiss) ---
  const renderProofCardContent = () => {
    const moodInfo = MOOD_META[mood];
    const miniOffset = MINI_RING_CIRCUMFERENCE - (percent / 100) * MINI_RING_CIRCUMFERENCE;

    // THEME 3: Focus Pass (Thermal Receipt / Boarding Pass)
    if (shareTheme === 'receipt') {
      const notchBg = darkMode ? SLATE[900] : '#ffffff';
      return (
        <View style={[styles.proofCardBase, styles.receiptCard]}>
          <View style={styles.proofCardPadding}>
            {/* Ticket Top */}
            <View style={styles.receiptTopRow}>
              <View style={styles.brandRow}>
                <View style={styles.receiptLogoBox}>
                  <SSDSIcon icon={Sparkles} size={14} color={SAKHA[400]} />
                </View>
                <View>
                  <Text style={styles.receiptBrandTitle}>
                    STUDY <Text style={{ color: SAKHA[600] }}>SAKHA</Text>
                  </Text>
                  <Text style={styles.receiptPassCode}>PROOF PASS • #{sessionDisplayId}</Text>
                </View>
              </View>
              <View style={styles.receiptGoalPill}>
                <Text style={styles.receiptGoalText}>{percent}% GOAL</Text>
              </View>
            </View>

            {/* Main Focus Readout */}
            <View style={styles.receiptHeroRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.receiptKicker}>ACTUAL FOCUS</Text>
                <Text style={styles.receiptBigTime}>{focusedTimeText}</Text>
                <View style={styles.receiptChip}>
                  <SSDSIcon icon={BookOpen} size={12} color={SAKHA[700]} />
                  <Text style={styles.receiptChipText}>
                    {selectedSubject}
                  </Text>
                  <View style={styles.receiptChipDivider} />
                  <SSDSIcon icon={moodInfo.icon} size={12} color={SAKHA[700]} />
                  <Text style={styles.receiptChipText}>{moodInfo.label}</Text>
                </View>
              </View>

              {showVerifiedSeal && (
                <View style={styles.receiptStamp}>
                  <Text style={styles.receiptStampTop}>VERIFIED</Text>
                  <SSDSIcon icon={Check} size={12} color={SAKHA[700]} />
                  <Text style={styles.receiptStampDate}>{sessionDateLabel.toUpperCase()}</Text>
                </View>
              )}
            </View>

            {/* Perforated Divider with Semi-Circle Notches */}
            <View style={styles.perforationWrap}>
              <View style={styles.perforationLine} />
              <View
                style={[
                  styles.ticketNotchLeft,
                  { backgroundColor: notchBg, borderColor: '#e7e5e4' },
                ]}
              />
              <View
                style={[
                  styles.ticketNotchRight,
                  { backgroundColor: notchBg, borderColor: '#e7e5e4' },
                ]}
              />
            </View>

            {/* Itemized Breakdown */}
            <View style={styles.receiptStatsGrid}>
              <View style={{ flex: 1 }}>
                <Text style={styles.receiptStatLabel}>TODAY</Text>
                <Text style={styles.receiptStatValue}>{dailyPlain}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.receiptStatLabel}>STREAK</Text>
                <View style={styles.receiptStatIconValue}>
                  <Text style={styles.receiptStatValue}>{streak} days</Text>
                  <SSDSIcon icon={Flame} size={12} color={SAKHA[600]} />
                </View>
              </View>
              <View style={{ flex: 1, alignItems: 'flex-end' }}>
                <Text style={styles.receiptStatLabel}>MODE</Text>
                <Text style={styles.receiptStatValue}>{sessionMode}</Text>
              </View>
            </View>

            {/* Decorative Barcode */}
            <View style={styles.receiptBarcodeRow}>
              <View style={styles.barcodeContainer}>
                {BARCODE_WIDTHS.map((w, idx) => (
                  <View key={idx} style={[styles.barcodeBar, { width: w }]} />
                ))}
              </View>
              <Text style={styles.receiptTimestamp}>{sessionTimeLabel}</Text>
            </View>
          </View>
        </View>
      );
    }

    // THEMES: Obsidian Holo, Sakha Aura, Swiss Minimal
    const isMinimal = shareTheme === 'minimal';
    const isAura = shareTheme === 'aura';

    const gradientColors: [string, string, string] = isMinimal
      ? ['#ffffff', '#f8fafc', '#ecfdf5']
      : isAura
        ? ['#1e1b4b', '#134e4a', '#065f46']
        : ['#070C17', '#0B1726', '#062920'];

    const primaryText = isMinimal ? SLATE[900] : '#ffffff';
    const subText = isMinimal ? SLATE[500] : 'rgba(203, 213, 225, 0.8)';
    const chipBg = isMinimal ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.1)';
    const chipBorder = isMinimal ? SLATE[200] : 'rgba(255, 255, 255, 0.12)';
    const statPanelBg = isMinimal ? 'rgba(255, 255, 255, 0.92)' : 'rgba(255, 255, 255, 0.07)';
    const statPanelBorder = isMinimal ? 'rgba(226, 232, 240, 0.85)' : 'rgba(255, 255, 255, 0.12)';
    const trackStroke = isMinimal ? SLATE[200] : 'rgba(255, 255, 255, 0.14)';
    const arcStroke =
      sessionType === 'complete' ? '#10b981' : isAura ? '#34d399' : '#f59e0b';

    return (
      <LinearGradient
        colors={gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.proofCardBase,
          {
            borderColor: isMinimal
              ? SLATE[200]
              : isAura
                ? 'rgba(255,255,255,0.16)'
                : 'rgba(255,255,255,0.1)',
          },
        ]}
      >
        {/* Top Accent Bar for Swiss Minimal or Ambient Orbs for Dark Themes */}
        {isMinimal ? (
          <LinearGradient
            colors={['#10b981', '#2dd4bf', '#06b6d4']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.minimalTopBar}
          />
        ) : (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <Svg width="100%" height="100%">
              <Defs>
                <RadialGradient id="orbTopRight" cx="92%" cy="8%" r="48%">
                  <Stop
                    offset="0%"
                    stopColor={isAura ? '#22d3ee' : '#10b981'}
                    stopOpacity={isAura ? '0.28' : '0.24'}
                  />
                  <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
                </RadialGradient>
                <RadialGradient id="orbBottomLeft" cx="10%" cy="94%" r="46%">
                  <Stop
                    offset="0%"
                    stopColor={isAura ? '#8b5cf6' : '#14b8a6'}
                    stopOpacity={isAura ? '0.32' : '0.18'}
                  />
                  <Stop offset="100%" stopColor="#000000" stopOpacity="0" />
                </RadialGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" fill="url(#orbTopRight)" />
              <Rect x="0" y="0" width="100%" height="100%" fill="url(#orbBottomLeft)" />
            </Svg>
          </View>
        )}

        <View style={styles.proofCardPadding}>
          {/* Header Row */}
          <View style={styles.proofHeaderRow}>
            <View style={styles.brandRow}>
              <View
                style={[
                  styles.proofLogoBox,
                  {
                    backgroundColor: isMinimal ? SLATE[900] : 'rgba(16, 185, 129, 0.2)',
                    borderColor: isMinimal ? 'transparent' : 'rgba(52, 211, 153, 0.3)',
                    borderWidth: isMinimal ? 0 : 1,
                  },
                ]}
              >
                <SSDSIcon icon={Sparkles} size={14} color={isMinimal ? SAKHA[400] : '#6ee7b7'} />
              </View>
              <View>
                <Text style={[styles.proofBrandName, { color: primaryText }]}>
                  Study{' '}
                  <Text style={{ color: isMinimal ? SAKHA[600] : SAKHA[400] }}>Sakha</Text>
                </Text>
                <Text style={[styles.proofBrandSub, { color: subText }]}>FOCUS PROOF</Text>
              </View>
            </View>

            {showVerifiedSeal ? (
              <View
                style={[
                  styles.verifiedPill,
                  {
                    backgroundColor: isMinimal ? SAKHA[50] : 'rgba(52, 211, 153, 0.15)',
                    borderColor: isMinimal ? SAKHA[200] : 'rgba(52, 211, 153, 0.25)',
                  },
                ]}
              >
                <SSDSIcon icon={BadgeCheck} size={12} color={isMinimal ? SAKHA[700] : SAKHA[300]} />
                <Text
                  style={[
                    styles.verifiedPillText,
                    { color: isMinimal ? SAKHA[700] : SAKHA[300] },
                  ]}
                >
                  Verified
                </Text>
              </View>
            ) : (
              <View
                style={[
                  styles.verifiedPill,
                  { backgroundColor: chipBg, borderColor: chipBorder },
                ]}
              >
                <SSDSIcon icon={Flame} size={12} color={primaryText} />
                <Text style={[styles.verifiedPillText, { color: primaryText }]}>
                  {streak} Day Streak
                </Text>
              </View>
            )}
          </View>

          {/* Center Hero: Focus Time + Mini Circular Progress Ring */}
          <View style={styles.proofHeroRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.proofHeroKicker, { color: subText }]}>FOCUSED TIME</Text>
              <Text style={[styles.proofBigTime, { color: primaryText, fontSize: width < 360 ? 34 : 40 }]}>{focusedTimeText}</Text>
              <View style={styles.proofChipsWrap}>
                <View
                  style={[styles.proofChip, { backgroundColor: chipBg, borderColor: chipBorder }]}
                >
                  <View style={styles.proofChipContent}>
                    <SSDSIcon icon={BookOpen} size={12} color={primaryText} />
                    <Text style={[styles.proofChipTextBold, { color: primaryText }]}>{selectedSubject}</Text>
                  </View>
                </View>
                <View
                  style={[styles.proofChip, { backgroundColor: chipBg, borderColor: chipBorder }]}
                >
                  <View style={styles.proofChipContent}>
                    <SSDSIcon icon={moodInfo.icon} size={12} color={primaryText} />
                    <Text style={[styles.proofChipText, { color: primaryText }]}>{moodInfo.label}</Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Mini Circular Progress Ring */}
            <View style={styles.miniRingContainer}>
              <Svg width={68} height={68} viewBox="0 0 64 64">
                <Circle
                  cx="32"
                  cy="32"
                  r={MINI_RING_RADIUS}
                  fill="none"
                  stroke={trackStroke}
                  strokeWidth="5.5"
                />
                <Circle
                  cx="32"
                  cy="32"
                  r={MINI_RING_RADIUS}
                  fill="none"
                  stroke={arcStroke}
                  strokeWidth="5.5"
                  strokeLinecap="round"
                  strokeDasharray={MINI_RING_CIRCUMFERENCE}
                  strokeDashoffset={miniOffset}
                  rotation="-90"
                  origin="32, 32"
                />
              </Svg>
              <View style={styles.miniRingCenter}>
                <Text style={[styles.miniRingPercent, { color: primaryText }]}>
                  {percent}%
                </Text>
                <Text style={[styles.miniRingLabel, { color: subText }]}>GOAL</Text>
              </View>
            </View>
          </View>

          {/* 7-Day Streak Consistency Strip + Metrics */}
          <View
            style={[
              styles.streakPanel,
              { backgroundColor: statPanelBg, borderColor: statPanelBorder },
            ]}
          >
            <View style={{ flex: 1 }}>
              <View style={styles.streakPanelTitleRow}>
                <Text style={[styles.streakPanelLabel, { color: subText }]}>7-DAY STREAK • {streak}D</Text>
                <SSDSIcon icon={Flame} size={12} color={SAKHA[400]} />
              </View>
              <View style={styles.streakSquaresRow}>
                {weekStreak.map((item, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.streakDayBox,
                      {
                        backgroundColor: item.done
                          ? isMinimal
                            ? SAKHA[500]
                            : SAKHA[400]
                          : isMinimal
                            ? SLATE[200]
                            : 'rgba(255, 255, 255, 0.1)',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.streakDayLetter,
                        {
                          color: item.done
                            ? isMinimal
                              ? '#ffffff'
                              : SLATE[950]
                            : isMinimal
                              ? SLATE[400]
                              : 'rgba(255, 255, 255, 0.4)',
                        },
                      ]}
                    >
                      {item.day}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            <View
              style={[
                styles.streakRightMetric,
                { borderLeftColor: isMinimal ? SLATE[200] : 'rgba(255, 255, 255, 0.1)' },
              ]}
            >
              <Text style={[styles.streakPanelLabel, { color: subText, marginBottom: 1 }]}>
                TODAY
              </Text>
              <Text style={[styles.streakTodayVal, { color: primaryText }]}>{dailyPlain}</Text>
            </View>
          </View>

          {/* Footer Stamp */}
          <View style={styles.proofFooterRow}>
            <Text style={[styles.proofFooterText, { color: subText }]}>
              {sessionDateLabel} • {sessionEndedAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
            </Text>
            <Text style={[styles.proofFooterCode, { color: subText }]}>#{sessionDisplayId}</Text>
          </View>
        </View>
      </LinearGradient>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={[styles.modalBackdrop, { backgroundColor: darkMode ? 'rgba(0,0,0,0.72)' : 'rgba(17,24,39,0.52)' }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <Animated.View
          style={[
            styles.shareSheetMotion,
            {
              opacity: modalFloatAnim,
              transform: [
                {
                  translateY: modalFloatAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [14, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <SSDSSurface variant="elevated" style={styles.shareSheet}>
            <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
              {/* Modal Header */}
              <View style={styles.shareHeaderRow}>
                <View>
                  <View style={styles.shareTitleRow}>
                    <SSDSIcon icon={Award} size={18} color={tokens.colors.accent} />
                    <SSDSText variant="CardTitle">
                      Study Proof Card
                    </SSDSText>
                  </View>
                  <SSDSText variant="Caption" color="textSecondary">
                    Pick a vibe &amp; share as a verified image card
                  </SSDSText>
                </View>

                <SSDSIconButton
                  icon={X}
                  onPress={onClose}
                  label="Close Share Modal"
                  variant="outline"
                  size="small"
                />
              </View>

              {/* Card Style Selector Pills */}
              <View style={styles.themePillsGrid}>
                {SHARE_THEMES.map((t) => {
                  const active = shareTheme === t.id;
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => setShareTheme(t.id)}
                      accessibilityRole="radio"
                      accessibilityLabel={`${t.label} card style`}
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.themePillBtn,
                        {
                          backgroundColor: active ? tokens.colors.primaryLight : tokens.colors.surfaceSecondary,
                          borderColor: active ? tokens.colors.borderSelected : tokens.colors.border,
                        },
                      ]}
                    >
                      <LinearGradient
                        colors={t.dotColors}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.themePillDot}
                      />
                      <SSDSText
                        variant="Caption"
                        numberOfLines={1}
                        color={active ? 'primary' : 'textSecondary'}
                        style={styles.themePillLabel}
                      >
                        {t.label}
                      </SSDSText>
                    </Pressable>
                  );
                })}
              </View>

              {/* Interactive 3D Collectible Proof Card Stage */}
              <View style={styles.proofStageWrap}>
                <Animated.View
                  {...panResponder.panHandlers}
                  onLayout={(e) => {
                    setCardLayout({
                      width: e.nativeEvent.layout.width,
                      height: e.nativeEvent.layout.height,
                    });
                  }}
                  style={[
                    styles.proofCard3DContainer,
                    {
                      transform: [
                        { perspective: 900 },
                        { rotateX: rotateXInterpolate },
                        { rotateY: rotateYInterpolate },
                        { scale: cardScaleAnim },
                      ],
                    },
                  ]}
                >
                  {/* Capturable Card Ref */}
                  <View ref={proofCardRef} collapsable={false}>
                    {renderProofCardContent()}
                  </View>

                  {/* Holographic Sheen Overlay */}
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.holoSheenOverlay,
                      {
                        opacity: sheenOpacityAnim,
                        transform: [
                          { translateX: sheenTranslateX },
                          { translateY: sheenTranslateY },
                        ],
                      },
                    ]}
                  >
                    <Svg width={260} height={260} viewBox="0 0 260 260">
                      <Defs>
                        <RadialGradient id="holoSpot" cx="50%" cy="50%" r="50%">
                          <Stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
                          <Stop offset="45%" stopColor="#ffffff" stopOpacity="0.06" />
                          <Stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                        </RadialGradient>
                      </Defs>
                      <Circle cx="130" cy="130" r="130" fill="url(#holoSpot)" />
                    </Svg>
                  </Animated.View>
                </Animated.View>
              </View>

              {/* Quick Customization Toggle Row */}
              <View style={styles.shareCustomizeRow}>
                <View style={styles.tiltHintRow}>
                  <SSDSIcon icon={Move} size={14} color={tokens.colors.textTertiary} />
                  <SSDSText variant="Caption" color="textSecondary" style={styles.tiltHintText}>
                    Move/touch card for 3D sheen
                  </SSDSText>
                </View>

                <SSDSButton
                  variant="text"
                  size="small"
                  leadingIcon={ShieldCheck}
                  onPress={() => setShowVerifiedSeal((prev) => !prev)}
                  accessibilityLabel="Toggle verified seal"
                >
                  Verified seal {showVerifiedSeal ? 'on' : 'off'}
                </SSDSButton>
              </View>

              <SSDSButton
                variant="primary"
                size="large"
                fullWidth
                leadingIcon={Share2}
                disabled={isExportingCard}
                loading={isExportingCard}
                onPress={shareProofCardImage}
                accessibilityLabel="Share Proof Card"
              >
                {isExportingCard ? 'Generating Proof Card...' : 'Share Proof Card'}
              </SSDSButton>

              <View style={styles.shareSecondaryRow}>
                <SSDSButton
                  variant="outline"
                  size="medium"
                  leadingIcon={Download}
                  style={styles.shareSecondaryBtn}
                  onPress={downloadProofCardImage}
                >
                  Save PNG Card
                </SSDSButton>

                <SSDSButton
                  variant="outline"
                  size="medium"
                  leadingIcon={Users}
                  style={styles.shareSecondaryBtn}
                  onPress={postCardToGroup}
                >
                  Post to Group
                </SSDSButton>
              </View>
            </ScrollView>
          </SSDSSurface>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: 12,
  },
  shareSheetMotion: {
    maxHeight: '92%',
  },
  shareSheet: {
    maxHeight: '100%',
    padding: 16,
  },
  shareHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  shareTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  themePillsGrid: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 14,
  },
  themePillBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 6,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
  },
  themePillDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 0.5,
    borderColor: 'rgba(0,0,0,0.12)',
  },
  themePillLabel: {
    fontSize: 11,
    flexShrink: 1,
  },
  proofStageWrap: {
    marginBottom: 14,
  },
  proofCard3DContainer: {
    borderRadius: 22,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.25,
    shadowRadius: 22,
    elevation: 8,
  },
  holoSheenOverlay: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginLeft: -130,
    marginTop: -130,
    width: 260,
    height: 260,
    zIndex: 20,
  },
  proofCardBase: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
  },
  proofCardPadding: {
    padding: 20,
    position: 'relative',
  },
  minimalTopBar: {
    height: 6,
    width: '100%',
  },
  proofHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  proofLogoBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  proofBrandName: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  proofBrandSub: {
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 0.8,
    marginTop: 2,
  },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  verifiedPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  proofHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginVertical: 20,
  },
  proofHeroKicker: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.6,
  },
  proofBigTime: {
    fontFamily: FONT_MONO,
    fontSize: 40,
    lineHeight: 44,
    fontWeight: '700',
    letterSpacing: -1,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  proofChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  proofChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  proofChipContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  proofChipTextBold: {
    fontSize: 11,
    fontWeight: '700',
  },
  proofChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  miniRingContainer: {
    width: 68,
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniRingCenter: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniRingPercent: {
    fontFamily: FONT_MONO,
    fontSize: 12,
    fontWeight: '800',
  },
  miniRingLabel: {
    fontSize: 8,
    fontWeight: '700',
  },
  streakPanel: {
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  streakPanelTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  streakPanelLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.7,
    marginBottom: 6,
  },
  streakSquaresRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  streakDayBox: {
    width: 18,
    height: 18,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  streakDayLetter: {
    fontSize: 8,
    fontWeight: '800',
  },
  streakRightMetric: {
    alignItems: 'flex-end',
    paddingLeft: 10,
    borderLeftWidth: 1,
  },
  streakTodayVal: {
    fontFamily: FONT_MONO,
    fontSize: 14,
    fontWeight: '800',
  },
  proofFooterRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  proofFooterText: {
    fontSize: 10,
    fontWeight: '500',
  },
  proofFooterCode: {
    fontFamily: FONT_MONO,
    fontSize: 10,
    opacity: 0.85,
  },
  receiptCard: {
    backgroundColor: '#FAF7F0',
    borderColor: 'rgba(231, 229, 228, 0.95)',
  },
  receiptTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderBottomColor: '#d6d3d1',
  },
  receiptLogoBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: SLATE[900],
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptBrandTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: SLATE[900],
    letterSpacing: -0.2,
  },
  receiptPassCode: {
    fontFamily: FONT_MONO,
    fontSize: 9,
    color: '#78716c',
    marginTop: 2,
  },
  receiptGoalPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    backgroundColor: SAKHA[100],
    borderWidth: 1,
    borderColor: SAKHA[200],
  },
  receiptGoalText: {
    fontFamily: FONT_MONO,
    fontSize: 10,
    fontWeight: '700',
    color: '#065f46',
  },
  receiptHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
  },
  receiptKicker: {
    fontFamily: FONT_MONO,
    fontSize: 10,
    letterSpacing: 1.5,
    color: '#78716c',
  },
  receiptBigTime: {
    fontFamily: FONT_MONO,
    fontSize: 38,
    lineHeight: 42,
    fontWeight: '700',
    color: SLATE[900],
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  receiptChip: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: 'rgba(231, 229, 228, 0.75)',
  },
  receiptChipDivider: {
    width: 1,
    height: 14,
    backgroundColor: '#a8a29e',
    marginHorizontal: 2,
  },
  receiptChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: SLATE[800],
    flexShrink: 1,
  },
  receiptStamp: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: 'rgba(5, 150, 105, 0.72)',
    backgroundColor: 'rgba(236, 253, 245, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-12deg' }],
  },
  receiptStampTop: {
    fontFamily: FONT_MONO,
    fontSize: 8,
    fontWeight: '800',
    color: SAKHA[700],
    letterSpacing: 0.6,
  },
  receiptStampDate: {
    fontFamily: FONT_MONO,
    fontSize: 7,
    fontWeight: '700',
    color: SAKHA[700],
  },
  perforationWrap: {
    position: 'relative',
    justifyContent: 'center',
    height: 18,
    marginHorizontal: -20,
    marginVertical: 2,
  },
  perforationLine: {
    marginHorizontal: 18,
    borderTopWidth: 2,
    borderStyle: 'dashed',
    borderTopColor: 'rgba(214, 211, 209, 0.95)',
  },
  ticketNotchLeft: {
    position: 'absolute',
    left: -9,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderRightWidth: 1,
  },
  ticketNotchRight: {
    position: 'absolute',
    right: -9,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderLeftWidth: 1,
  },
  receiptStatsGrid: {
    flexDirection: 'row',
    paddingTop: 10,
    gap: 8,
  },
  receiptStatIconValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  receiptStatLabel: {
    fontFamily: FONT_MONO,
    fontSize: 9,
    color: '#a8a29e',
  },
  receiptStatValue: {
    fontFamily: FONT_MONO,
    fontSize: 12,
    fontWeight: '700',
    color: SLATE[900],
    marginTop: 2,
  },
  receiptBarcodeRow: {
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(231, 229, 228, 0.85)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  barcodeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 20,
    opacity: 0.78,
  },
  barcodeBar: {
    height: '100%',
    backgroundColor: SLATE[900],
  },
  receiptTimestamp: {
    fontFamily: FONT_MONO,
    fontSize: 9,
    color: '#78716c',
  },
  shareCustomizeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingHorizontal: 4,
    marginBottom: 14,
    gap: 8,
  },
  tiltHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tiltHintText: {
    fontSize: 11,
    fontWeight: '500',
  },
  shareSecondaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 8,
  },
  shareSecondaryBtn: {
    flex: 1,
    minWidth: 140,
  },
});
