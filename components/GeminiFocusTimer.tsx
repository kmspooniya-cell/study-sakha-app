/* eslint-disable react-hooks/refs, react-hooks/immutability -- Animated values and web canvas nodes synchronize with native/web rendering APIs. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurTargetView, BlurView } from 'expo-blur';
import {
  Canvas,
  Picture,
} from '@shopify/react-native-skia';
import React, { useEffect, useRef, useState } from 'react';
import {
  AppState,
  AppStateStatus,
  Animated,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useResponsiveLayout } from '../study-sakha-design-system-native/src/theme/tokens/dimensions';
import { useProceduralPicture } from '../hooks/useProceduralPicture';
import { themeById } from '../themes';
import type { ThemeId } from '../types';
import { useStore } from '../lib/store';
import type { AppStackRouteName } from '../lib/navigation';
import { FocusSettingsSheet } from './FocusSettingsSheet';
import { FocusTimerCircle, HOMEPAGE_THEMES, type OwlMood } from './HomepageStudyOrbit';
import { useTheme } from '../lib/theme';

export type FocusTimerController = {
  totalSeconds: number;
  remainingSeconds: number;
  running: boolean;
  isBreak: boolean;
  sessionLabel: string;
  modeLabel: string;
};

export function resolveFocusTimerOwlMood(
  timer: Pick<FocusTimerController, 'running' | 'isBreak'>,
  isCurious: boolean,
): OwlMood {
  return isCurious ? 'CURIOUS' : timer.running && !timer.isBreak ? 'FOCUS' : 'IDLE';
}

type Props = {
  timer: FocusTimerController;
  subject: string;
  groupName: string;
  onPause: () => void;
  onStop: () => void;
  onBreak: () => void;
  onReset: () => void;
  onGroupPress: () => void;
  onMusicPress: () => void;
  onNavigateApp?: (route?: AppStackRouteName) => void;
  groupOverlayOpen?: boolean;
  hasActiveGroupPartners?: boolean;
  hideBottomControls?: boolean;
  zenMode?: boolean;
  onToggleZenMode?: () => void;
  renderGroupOverlay?: (options: { isDark: boolean; zenMode: boolean }) => React.ReactNode;
};

function formatTime(seconds: number) {
  const clamped = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

function WebThemeCanvas({ canvas, width, height }: { canvas: HTMLCanvasElement | null; width: number; height: number }) {
  const host = useRef<View | null>(null);

  useEffect(() => {
    const element = host.current as unknown as HTMLElement | null;
    if (!element) return;
    if (canvas) {
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      canvas.style.display = 'block';
      element.replaceChildren(canvas);
    } else {
      element.replaceChildren();
    }
  }, [canvas, height, width]);

  return <View ref={host} style={{ width, height, overflow: 'hidden' }} />;
}

const MainArtwork = React.memo(function MainArtwork({ themeId, width, height, motion }: {
  themeId: ThemeId;
  width: number;
  height: number;
  motion: boolean;
}) {
  const { scheme } = useTheme();
  if (themeId === 'gemini') {
    return (
      <View
        testID="gemini-focus-background"
        style={{
          width,
          height,
          backgroundColor: HOMEPAGE_THEMES[scheme === 'dark' ? 'dark' : 'light'].bg,
        }}
      />
    );
  }
  return <ProceduralArtwork themeId={themeId} width={width} height={height} motion={motion} />;
});

const ProceduralArtwork = React.memo(function ProceduralArtwork({ themeId, width, height, motion }: {
  themeId: ThemeId;
  width: number;
  height: number;
  motion: boolean;
}) {
  const picture = useProceduralPicture(themeId, width, height, true, motion);
  if (typeof document !== 'undefined') {
    return <WebThemeCanvas canvas={picture as unknown as HTMLCanvasElement | null} width={width} height={height} />;
  }
  return (
    <Canvas style={{ width, height }} pointerEvents="none">
      {picture ? <Picture picture={picture as never} /> : null}
    </Canvas>
  );
});

function IconButton({
  icon,
  label,
  onPress,
  accent,
  border,
  blurTarget,
  surface,
  blurTint = 'dark',
  size = 44,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  accent: string;
  border: string;
  blurTarget: React.RefObject<View | null>;
  surface: string;
  blurTint?: 'light' | 'dark';
  size?: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, { width: size, height: size, borderColor: border, backgroundColor: surface, opacity: pressed ? 0.78 : 1 }]}
    >
      <GlassLayer target={blurTarget} tint={surface} blurTint={blurTint} />
      <Ionicons name={icon} size={20} color={accent} />
    </Pressable>
  );
}

function GlassLayer({
  target,
  tint,
  intensity = 24,
  blurTint = 'dark',
}: {
  target: React.RefObject<View | null>;
  tint: string;
  intensity?: number;
  blurTint?: 'light' | 'dark';
}) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <BlurView blurTarget={target} blurMethod="dimezisBlurView" intensity={intensity} tint={blurTint} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} />
    </View>
  );
}

export default function GeminiFocusTimer({
  timer,
  onPause,
  onStop,
  onBreak,
  onReset,
  onGroupPress,
  onMusicPress,
  onNavigateApp,
  groupOverlayOpen = false,
  hasActiveGroupPartners = false,
  hideBottomControls = false,
  zenMode: zenModeProp,
  onToggleZenMode,
  renderGroupOverlay,
}: Props) {
  const {
    width,
    height,
    isCompact,
    isMedium,
    isLandscape,
    isExpandedOrLarger,
    isShortViewport,
  } = useResponsiveLayout();
  const insets = useSafeAreaInsets();
  const isTwoPaneFocus = isExpandedOrLarger || (isMedium && isLandscape);
  const foregroundMaxWidth = isTwoPaneFocus ? 1120 : isCompact ? 430 : 640;
  const usableHeight = Math.max(260, height - insets.top - insets.bottom - 90);
  const leftPaneEstWidth = Math.min(width - insets.left - insets.right - 48, 1120) * 0.55;
  const dynamicCircleSize = isTwoPaneFocus
    ? Math.max(150, Math.min(240, Math.round(Math.min(leftPaneEstWidth * 0.78, usableHeight * 0.68) - 44)))
    : 210;
  const { state, dispatch } = useStore();
  const { scheme } = useTheme();
  const focusSettings = state.settings ?? ({ focusThemeId: 'gemini', focusAnimationIntensity: 'balanced', reduceFocusMotion: false, focusDurationMinutes: 25 } as const);
  const themeId = Object.prototype.hasOwnProperty.call(themeById, focusSettings.focusThemeId)
    ? focusSettings.focusThemeId as ThemeId
    : 'gemini';
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [zenModeState, setZenModeState] = useState(false);
  const effectiveZenMode = zenModeProp ?? zenModeState;
  const motionEnabled = !focusSettings.reduceFocusMotion && focusSettings.focusAnimationIntensity !== 'minimal';
  const [toast, setToast] = useState('');
  const toastTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const transitionTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingThemeRef = useRef<ThemeId | null>(null);
  const blurTarget = useRef<View | null>(null);
  const fade = useRef(new Animated.Value(0)).current;
  const theme = themeById[themeId];
  const isGeminiLight = themeId === 'gemini' && scheme === 'light';
  const isOverlayDark = !isGeminiLight;
  const zenChromeOpacity = useRef(new Animated.Value(effectiveZenMode ? 0 : 1)).current;
  useEffect(() => {
    zenChromeOpacity.stopAnimation();
    Animated.timing(zenChromeOpacity, {
      toValue: effectiveZenMode ? 0 : 1,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [effectiveZenMode, zenChromeOpacity]);
  const controlSurface = isGeminiLight ? 'rgba(255,255,255,0.88)' : theme.pill;
  const controlBorder = isGeminiLight ? '#E2E7EF' : theme.pillBorder;
  const controlText = isGeminiLight ? '#1F2937' : '#FFFFFF';
  const controlAccent = isGeminiLight ? '#2B4C7E' : '#FFFFFF';
  const stopBackground = isGeminiLight ? '#FDECEC' : theme.stopBackground;
  const stopText = isGeminiLight ? '#B42318' : theme.stopText;
  const pauseBackground = isGeminiLight ? controlSurface : theme.pauseBackground;
  const pauseBorder = isGeminiLight ? controlBorder : theme.pauseBorder;
  const timerVisualTheme = themeId === 'gemini'
    ? {
        ...HOMEPAGE_THEMES[scheme === 'dark' ? 'dark' : 'light'],
        ...(scheme === 'light' ? { surfaceSubtle: HOMEPAGE_THEMES.light.border } : {}),
      }
    : {
        ...HOMEPAGE_THEMES.dark,
        surface: theme.timerBackdrop,
        surfaceSubtle: theme.ringTrack,
        primary: theme.ringProgress,
        textPrimary: theme.secondary,
        border: theme.pillBorder,
      };
  const artWidth = Math.max(1, Math.ceil(width));
  const artHeight = Math.max(1, Math.ceil(height));

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimeout.current) clearTimeout(toastTimeout.current);
    toastTimeout.current = setTimeout(() => setToast(''), 2400);
  };

  const progress = timer.totalSeconds > 0
    ? (timer.totalSeconds - timer.remainingSeconds) / timer.totalSeconds
    : 0;
  const [isTimerOwlCurious, setIsTimerOwlCurious] = useState(false);
  const [isAppActive, setIsAppActive] = useState(AppState.currentState === 'active');
  const curiousTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleTimerMascotTap = () => {
    if (curiousTimeoutRef.current) clearTimeout(curiousTimeoutRef.current);
    setIsTimerOwlCurious(true);
    curiousTimeoutRef.current = setTimeout(() => setIsTimerOwlCurious(false), 2200);
  };
  const timerOwlMood = resolveFocusTimerOwlMood(timer, isTimerOwlCurious);

  useEffect(() => () => {
    if (toastTimeout.current) clearTimeout(toastTimeout.current);
    if (transitionTimeout.current) clearTimeout(transitionTimeout.current);
    if (curiousTimeoutRef.current) clearTimeout(curiousTimeoutRef.current);
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      setIsAppActive(nextState === 'active');
    });
    return () => subscription.remove();
  }, []);

  const applyTheme = (nextTheme: ThemeId) => {
    if (nextTheme === themeId && pendingThemeRef.current === null) return;
    if (pendingThemeRef.current === nextTheme) return;
    pendingThemeRef.current = nextTheme;
    if (transitionTimeout.current) {
      clearTimeout(transitionTimeout.current);
      transitionTimeout.current = null;
    }
    fade.stopAnimation();
    Animated.timing(fade, { toValue: 0.58, duration: 120, useNativeDriver: true }).start(({ finished }) => {
      if (!finished || pendingThemeRef.current !== nextTheme) return;
      pendingThemeRef.current = null;
      dispatch({ type: 'settings', patch: { focusThemeId: nextTheme } });
      transitionTimeout.current = setTimeout(() => {
        transitionTimeout.current = null;
        Animated.timing(fade, { toValue: 0, duration: 280, useNativeDriver: true }).start();
      }, 30);
    });
    showToast(`Theme changed to ${themeById[nextTheme].name}`);
  };


  const resetTimer = () => {
    onReset();
    setSettingsOpen(false);
    showToast('Session reset to 25:00');
  };

  return (
    <View style={styles.root}>
      <StatusBar
        barStyle={themeId === 'gemini' && scheme === 'light' ? 'dark-content' : 'light-content'}
        translucent
        backgroundColor="transparent"
      />
      <BlurTargetView ref={blurTarget} style={StyleSheet.absoluteFill}>
        <MainArtwork themeId={themeId} width={artWidth} height={artHeight} motion={motionEnabled} />
      </BlurTargetView>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.fadeCurtain, { opacity: fade }]} />

      {isTwoPaneFocus ? (
        <SafeAreaView
          pointerEvents="box-none"
          style={styles.safeArea}
          edges={['top', 'bottom', 'left', 'right']}
        >
          <View
            testID="focus-studio-split"
            pointerEvents="box-none"
            style={[
              styles.splitShell,
              {
                maxWidth: foregroundMaxWidth,
                paddingTop: Math.max(8, isShortViewport ? 8 : 16),
                paddingBottom: isShortViewport ? 8 : 16,
              },
            ]}
          >
            <View pointerEvents="box-none" style={styles.header}>
              <Animated.View
                pointerEvents={effectiveZenMode ? 'none' : 'auto'}
                style={{ opacity: zenChromeOpacity }}
              >
                <Pressable
                  onPress={onGroupPress}
                  accessibilityRole="button"
                  accessibilityLabel="Select study group"
                  accessibilityState={{ expanded: groupOverlayOpen }}
                  style={[
                    styles.groupPill,
                    groupOverlayOpen
                      ? styles.groupPillActive
                      : { backgroundColor: controlSurface, borderColor: controlBorder },
                  ]}
                >
                  {!groupOverlayOpen ? (
                    <GlassLayer target={blurTarget} tint={controlSurface} blurTint={isGeminiLight ? 'light' : 'dark'} />
                  ) : null}
                  <Ionicons name="people-outline" size={15} color={groupOverlayOpen ? '#FFFFFF' : controlAccent} />
                  <Text numberOfLines={1} style={[styles.groupText, { color: groupOverlayOpen ? '#FFFFFF' : controlText }]}>Group</Text>
                  {!groupOverlayOpen && hasActiveGroupPartners ? (
                    <View testID="group-live-dot" style={styles.groupLiveDot} />
                  ) : null}
                </Pressable>
              </Animated.View>

              {effectiveZenMode ? (
                <Pressable
                  onPress={() => {
                    if (onToggleZenMode) onToggleZenMode();
                    else setZenModeState(false);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Show timer UI"
                  style={[styles.groupPill, { backgroundColor: controlSurface, borderColor: controlBorder }]}
                >
                  <GlassLayer target={blurTarget} tint={controlSurface} blurTint={isGeminiLight ? 'light' : 'dark'} />
                  <Ionicons name="eye-outline" size={15} color={controlAccent} />
                  <Text numberOfLines={1} style={[styles.groupText, { color: controlText }]}>Show</Text>
                </Pressable>
              ) : onNavigateApp ? (
                <Pressable
                  onPress={() => onNavigateApp()}
                  accessibilityRole="button"
                  accessibilityLabel="Minimize Focus Centre"
                  style={[styles.groupPill, { backgroundColor: controlSurface, borderColor: controlBorder }]}
                >
                  <GlassLayer target={blurTarget} tint={controlSurface} blurTint={isGeminiLight ? 'light' : 'dark'} />
                  <Ionicons name="chevron-down" size={15} color={controlAccent} />
                  <Text numberOfLines={1} style={[styles.groupText, { color: controlText }]}>Hide</Text>
                </Pressable>
              ) : onToggleZenMode ? (
                <Pressable
                  onPress={onToggleZenMode}
                  accessibilityRole="button"
                  accessibilityLabel="Hide timer UI"
                  style={[styles.groupPill, { backgroundColor: controlSurface, borderColor: controlBorder }]}
                >
                  <GlassLayer target={blurTarget} tint={controlSurface} blurTint={isGeminiLight ? 'light' : 'dark'} />
                  <Ionicons name="eye-off-outline" size={15} color={controlAccent} />
                  <Text numberOfLines={1} style={[styles.groupText, { color: controlText }]}>Hide</Text>
                </Pressable>
              ) : (
                <View style={styles.headerSpacer} />
              )}
            </View>

            {groupOverlayOpen && renderGroupOverlay ? (
              <View pointerEvents="box-none" style={styles.overlaySlot}>
                {renderGroupOverlay({ isDark: isOverlayDark, zenMode: effectiveZenMode })}
              </View>
            ) : (
              <View pointerEvents="box-none" style={styles.splitBody}>
                <View pointerEvents="box-none" style={styles.splitLeftPane}>
                  <FocusTimerCircle
                    size={dynamicCircleSize}
                    theme={timerVisualTheme}
                    blurTarget={blurTarget}
                    progress={progress}
                    remainingTime={formatTime(timer.remainingSeconds)}
                    isAppActive={isAppActive}
                    owlMood={timerOwlMood}
                    onOwlTap={handleTimerMascotTap}
                    breakControl={(
                      <Pressable
                        testID="focus-timer-break-button"
                        accessibilityRole="button"
                        accessibilityLabel={timer.isBreak ? 'Back to focus' : 'Take a break'}
                        hitSlop={11}
                        onPress={() => {
                          onBreak();
                          showToast(timer.isBreak ? 'Focus session resumed' : '5-minute break started');
                        }}
                        style={[styles.breakPill, {
                          backgroundColor: isGeminiLight ? controlSurface : theme.pill,
                          borderColor: isGeminiLight ? controlBorder : theme.pillBorder,
                        }]}
                      >
                        <GlassLayer target={blurTarget} tint={isGeminiLight ? controlSurface : theme.pill} blurTint={isGeminiLight ? 'light' : 'dark'} />
                        <Text style={[styles.breakText, { color: isGeminiLight ? controlText : '#FFFFFF' }]}>
                          {timer.isBreak ? 'Back to focus' : 'Take a break'}
                        </Text>
                      </Pressable>
                    )}
                  />
                </View>

                <Animated.View
                  pointerEvents={effectiveZenMode ? 'none' : 'auto'}
                  style={[styles.splitRightPane, { opacity: zenChromeOpacity }]}
                >
                  <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={[
                      styles.splitRightContent,
                      { gap: isShortViewport ? 10 : 16 },
                    ]}
                  >
                    <View
                      style={[
                        styles.splitInfoCard,
                        {
                          backgroundColor: controlSurface,
                          borderColor: controlBorder,
                          padding: isShortViewport ? 12 : 16,
                        },
                      ]}
                    >
                      <GlassLayer target={blurTarget} tint={controlSurface} blurTint={isGeminiLight ? 'light' : 'dark'} />
                      <Text numberOfLines={1} style={[styles.splitModeLabel, { color: controlAccent }]}>
                        {timer.modeLabel}
                      </Text>
                      <Text numberOfLines={2} style={[styles.splitSessionTitle, { color: controlText }]}>
                        {timer.sessionLabel || 'Focus Session'}
                      </Text>
                      <Text numberOfLines={1} style={[styles.splitThemeMeta, { color: isGeminiLight ? '#6B7280' : 'rgba(255,255,255,0.72)' }]}>
                        Atmosphere · {theme.name}
                      </Text>
                    </View>

                    {!hideBottomControls ? (
                      <View testID="focus-bottom-controls" style={{ gap: isShortViewport ? 8 : 12 }}>
                        <View style={styles.splitPrimaryRow}>
                          <Pressable
                            testID="focus-stop-button"
                            onPress={onStop}
                            style={[
                              styles.actionButton,
                              { backgroundColor: stopBackground, height: isShortViewport ? 46 : 54 },
                              isGeminiLight && { borderWidth: 1, borderColor: '#F5C2C7' },
                            ]}
                          >
                            <Text style={[styles.actionText, { color: stopText, fontWeight: '700' }]}>Stop Focus</Text>
                          </Pressable>
                          <Pressable
                            testID="focus-pause-button"
                            onPress={() => {
                              onPause();
                              showToast(timer.running ? 'Timer paused' : 'Timer resumed');
                            }}
                            style={[
                              styles.actionButton,
                              {
                                backgroundColor: pauseBackground,
                                borderColor: pauseBorder,
                                borderWidth: 1,
                                overflow: 'hidden',
                                height: isShortViewport ? 46 : 54,
                              },
                            ]}
                          >
                            <GlassLayer target={blurTarget} tint={pauseBackground} blurTint={isGeminiLight ? 'light' : 'dark'} />
                            <Text style={[styles.actionText, { color: controlText }]}>
                              {timer.running ? 'Pause' : 'Resume'}
                            </Text>
                          </Pressable>
                        </View>

                        <View style={styles.splitQuickRow}>
                          <Pressable
                            onPress={() => setSettingsOpen(true)}
                            style={[styles.splitQuickBtn, { backgroundColor: controlSurface, borderColor: controlBorder }]}
                          >
                            <GlassLayer target={blurTarget} tint={controlSurface} blurTint={isGeminiLight ? 'light' : 'dark'} />
                            <Ionicons name="options-outline" size={16} color={controlAccent} />
                            <Text style={[styles.splitQuickText, { color: controlText }]}>Themes & Settings</Text>
                          </Pressable>
                          {onMusicPress ? (
                            <Pressable
                              onPress={onMusicPress}
                              style={[styles.splitQuickBtn, { backgroundColor: controlSurface, borderColor: controlBorder }]}
                            >
                              <GlassLayer target={blurTarget} tint={controlSurface} blurTint={isGeminiLight ? 'light' : 'dark'} />
                              <Ionicons name="musical-notes-outline" size={16} color={controlAccent} />
                              <Text style={[styles.splitQuickText, { color: controlText }]}>Sound</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      </View>
                    ) : null}
                  </ScrollView>
                </Animated.View>
              </View>
            )}
          </View>
        </SafeAreaView>
      ) : (
        <>
          {/* Layer 0 — Background Focus Centre (Always Mounted & Live) */}
          <View pointerEvents="box-none" style={styles.layerZero}>
            <SafeAreaView pointerEvents="box-none" style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
              <View pointerEvents="box-none" style={[styles.shell, { maxWidth: foregroundMaxWidth, paddingTop: Math.max(8, Math.min(insets.top, 20)), paddingBottom: 12 }]}>
                <View pointerEvents="none" style={styles.headerSpacerBar} />
                <View pointerEvents="box-none" style={styles.centerSection}>
                  <FocusTimerCircle
                    size={dynamicCircleSize}
                    theme={timerVisualTheme}
                    blurTarget={blurTarget}
                    progress={progress}
                    remainingTime={formatTime(timer.remainingSeconds)}
                    isAppActive={isAppActive}
                    owlMood={timerOwlMood}
                    onOwlTap={handleTimerMascotTap}
                    breakControl={(
                      <Pressable
                        testID="focus-timer-break-button"
                        accessibilityRole="button"
                        accessibilityLabel={timer.isBreak ? 'Back to focus' : 'Take a break'}
                        hitSlop={11}
                        onPress={() => {
                          onBreak();
                          showToast(timer.isBreak ? 'Focus session resumed' : '5-minute break started');
                        }}
                        style={[styles.breakPill, {
                          backgroundColor: isGeminiLight ? controlSurface : theme.pill,
                          borderColor: isGeminiLight ? controlBorder : theme.pillBorder,
                        }]}
                      >
                        <GlassLayer target={blurTarget} tint={isGeminiLight ? controlSurface : theme.pill} blurTint={isGeminiLight ? 'light' : 'dark'} />
                        <Text style={[styles.breakText, { color: isGeminiLight ? controlText : '#FFFFFF' }]}>
                          {timer.isBreak ? 'Back to focus' : 'Take a break'}
                        </Text>
                      </Pressable>
                    )}
                  />
                </View>
                <View pointerEvents="none" style={styles.footerSpacerBar} />
              </View>
            </SafeAreaView>
          </View>

          {/* Layers 1, 2, 3 — Header Bar, Group Strip & Translucent Hall Sheet, Bottom Control Bar */}
          <SafeAreaView pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.chromeLayer]} edges={['top', 'bottom', 'left', 'right']}>
            <View pointerEvents="box-none" style={[styles.overlayShell, { maxWidth: foregroundMaxWidth, paddingTop: Math.max(8, Math.min(insets.top, 20)), paddingBottom: 12 }]}>
              <View pointerEvents="box-none" style={styles.header}>
                <Animated.View
                  pointerEvents={effectiveZenMode ? 'none' : 'auto'}
                  style={{ opacity: zenChromeOpacity }}
                >
                  <Pressable
                    onPress={onGroupPress}
                    accessibilityRole="button"
                    accessibilityLabel="Select study group"
                    accessibilityState={{ expanded: groupOverlayOpen }}
                    style={[
                      styles.groupPill,
                      groupOverlayOpen
                        ? styles.groupPillActive
                        : { backgroundColor: controlSurface, borderColor: controlBorder },
                    ]}
                  >
                    {!groupOverlayOpen ? (
                      <GlassLayer target={blurTarget} tint={controlSurface} blurTint={isGeminiLight ? 'light' : 'dark'} />
                    ) : null}
                    <Ionicons name="people-outline" size={15} color={groupOverlayOpen ? '#FFFFFF' : controlAccent} />
                    <Text numberOfLines={1} style={[styles.groupText, { color: groupOverlayOpen ? '#FFFFFF' : controlText }]}>Group</Text>
                    {!groupOverlayOpen && hasActiveGroupPartners ? (
                      <View testID="group-live-dot" style={styles.groupLiveDot} />
                    ) : null}
                  </Pressable>
                </Animated.View>

                {effectiveZenMode ? (
                  <Pressable
                    onPress={() => {
                      if (onToggleZenMode) onToggleZenMode();
                      else setZenModeState(false);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Show timer UI"
                    style={[styles.groupPill, { backgroundColor: controlSurface, borderColor: controlBorder }]}
                  >
                    <GlassLayer target={blurTarget} tint={controlSurface} blurTint={isGeminiLight ? 'light' : 'dark'} />
                    <Ionicons name="eye-outline" size={15} color={controlAccent} />
                    <Text numberOfLines={1} style={[styles.groupText, { color: controlText }]}>Show</Text>
                  </Pressable>
                ) : onNavigateApp ? (
                  <Pressable
                    onPress={() => onNavigateApp()}
                    accessibilityRole="button"
                    accessibilityLabel="Minimize Focus Centre"
                    style={[styles.groupPill, { backgroundColor: controlSurface, borderColor: controlBorder }]}
                  >
                    <GlassLayer target={blurTarget} tint={controlSurface} blurTint={isGeminiLight ? 'light' : 'dark'} />
                    <Ionicons name="chevron-down" size={15} color={controlAccent} />
                    <Text numberOfLines={1} style={[styles.groupText, { color: controlText }]}>Hide</Text>
                  </Pressable>
                ) : onToggleZenMode ? (
                  <Pressable
                    onPress={onToggleZenMode}
                    accessibilityRole="button"
                    accessibilityLabel="Hide timer UI"
                    style={[styles.groupPill, { backgroundColor: controlSurface, borderColor: controlBorder }]}
                  >
                    <GlassLayer target={blurTarget} tint={controlSurface} blurTint={isGeminiLight ? 'light' : 'dark'} />
                    <Ionicons name="eye-off-outline" size={15} color={controlAccent} />
                    <Text numberOfLines={1} style={[styles.groupText, { color: controlText }]}>Hide</Text>
                  </Pressable>
                ) : (
                  <View style={styles.headerSpacer} />
                )}
              </View>

              <View pointerEvents="box-none" style={styles.overlaySlot}>
                {renderGroupOverlay ? renderGroupOverlay({ isDark: isOverlayDark, zenMode: effectiveZenMode }) : null}
              </View>

              {!hideBottomControls ? (
                <Animated.View
                  testID="focus-bottom-controls"
                  pointerEvents={effectiveZenMode ? 'none' : 'auto'}
                  style={[styles.footer, { opacity: zenChromeOpacity }]}
                >
                  <IconButton icon="menu-outline" label="Options" onPress={() => setSettingsOpen(true)} accent={controlAccent} border={controlBorder} blurTarget={blurTarget} surface={controlSurface} blurTint={isGeminiLight ? 'light' : 'dark'} size={52} />
                  <Pressable testID="focus-stop-button" onPress={onStop} style={[styles.actionButton, { backgroundColor: stopBackground }, isGeminiLight && { borderWidth: 1, borderColor: '#F5C2C7' }]}>
                    <Text style={[styles.actionText, { color: stopText, fontWeight: '700' }]}>Stop Focus</Text>
                  </Pressable>
                  <Pressable testID="focus-pause-button" onPress={() => { onPause(); showToast(timer.running ? 'Timer paused' : 'Timer resumed'); }} style={[styles.actionButton, { backgroundColor: pauseBackground, borderColor: pauseBorder, borderWidth: 1, overflow: 'hidden' }]}>
                    <GlassLayer target={blurTarget} tint={pauseBackground} blurTint={isGeminiLight ? 'light' : 'dark'} />
                    <Text style={[styles.actionText, { color: controlText }]}>{timer.running ? 'Pause' : 'Resume'}</Text>
                  </Pressable>
                </Animated.View>
              ) : null}
            </View>
          </SafeAreaView>
        </>
      )}

      {toast ? (
        <View pointerEvents="none" style={[styles.toast, { top: insets.top + 10 }]}>
          <View style={[styles.toastDot, { backgroundColor: theme.accent }]} />
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}

      <FocusSettingsSheet
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        themeId={themeId}
        onSelectTheme={applyTheme}
        onMusicPress={onMusicPress}
        motionEnabled={motionEnabled}
        onToggleMotion={(value) => {
          dispatch({ type: 'settings', patch: { reduceFocusMotion: !value } });
          showToast(value ? 'Living atmosphere enabled' : 'Static artwork mode');
        }}
        focusDurationMinutes={focusSettings.focusDurationMinutes}
        onResetTimer={resetTimer}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b0c10' },
  safeArea: { flex: 1 },
  layerZero: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 0 },
  chromeLayer: { zIndex: 20 },
  shell: { flex: 1, width: '100%', alignSelf: 'center', paddingHorizontal: 20, justifyContent: 'space-between' },
  overlayShell: { flex: 1, width: '100%', alignSelf: 'center' },
  splitShell: { flex: 1, width: '100%', alignSelf: 'center', paddingHorizontal: 24 },
  splitBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 32, minHeight: 0, paddingHorizontal: 20 },
  splitLeftPane: { flex: 1.15, alignItems: 'center', justifyContent: 'center', minHeight: 0 },
  splitRightPane: { flex: 0.95, maxWidth: 420, maxHeight: '100%', minHeight: 0 },
  splitRightContent: { justifyContent: 'center', paddingVertical: 8 },
  splitInfoCard: { borderRadius: 20, borderWidth: 1, overflow: 'hidden', gap: 4 },
  splitModeLabel: { fontSize: 11, fontFamily: 'Inter_700Bold', letterSpacing: 0.8, textTransform: 'uppercase' },
  splitSessionTitle: { fontSize: 18, fontFamily: 'Inter_700Bold' },
  splitThemeMeta: { fontSize: 12, fontFamily: 'Inter_500Medium' },
  splitPrimaryRow: { flexDirection: 'row', gap: 10 },
  splitQuickRow: { flexDirection: 'row', gap: 10 },
  splitQuickBtn: { flex: 1, minHeight: 44, borderRadius: 16, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 12, overflow: 'hidden' },
  splitQuickText: { fontSize: 12.5, fontFamily: 'Inter_600SemiBold' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 20, zIndex: 30 },
  headerSpacerBar: { minHeight: 44 },
  footerSpacerBar: { height: 62 },
  overlaySlot: { flex: 1, zIndex: 20, minHeight: 0 },
  headerSpacer: { width: 82, minHeight: 44 },
  headerCenter: { flex: 1, alignItems: 'center', position: 'relative', zIndex: 6 },
  groupPill: { minWidth: 82, minHeight: 44, paddingHorizontal: 11, borderRadius: 24, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, overflow: 'hidden' },
  groupPillActive: { backgroundColor: '#2B4C7E', borderColor: '#1E3A63' },
  groupLiveDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#16A34A' },
  groupText: { color: '#fff', fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  iconButton: { borderWidth: 1, borderRadius: 28, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  sessionPill: { minHeight: 42, maxWidth: '100%', paddingHorizontal: 14, borderRadius: 28, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 9, overflow: 'hidden' },
  sessionText: { color: '#fff', fontSize: 13, fontFamily: 'Inter_500Medium', flexShrink: 1 },
  statusDot: { width: 9, height: 9, borderRadius: 5, shadowColor: '#fff', shadowOpacity: 0.55, shadowRadius: 5 },
  paletteFrame: { borderWidth: 1, borderRadius: 24, position: 'relative', shadowColor: '#34c769', shadowOpacity: 0.4, shadowRadius: 10 },
  paletteDot: { position: 'absolute', width: 9, height: 9, right: -1, bottom: -1, borderRadius: 5, borderColor: '#0e1017', borderWidth: 2 },
  sessionDropdown: { position: 'absolute', top: 50, width: 240, padding: 7, borderRadius: 16, borderColor: 'rgba(255,255,255,0.14)', borderWidth: 1, backgroundColor: 'rgba(20,23,34,0.97)', zIndex: 20, elevation: 12 },
  dropdownHeading: { color: 'rgba(255,255,255,0.46)', fontSize: 10, fontFamily: 'Inter_700Bold', paddingHorizontal: 10, paddingVertical: 6, letterSpacing: 1 },
  dropdownRow: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, borderRadius: 10 },
  dropdownText: { color: 'rgba(255,255,255,0.9)', fontSize: 13, fontFamily: 'Inter_500Medium' },
  dropdownHint: { color: 'rgba(255,255,255,0.48)', fontSize: 12, fontFamily: 'Inter_400Regular' },
  centerSection: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 0 },
  breakPill: { marginTop: 1, borderRadius: 24, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 5, overflow: 'hidden' },
  breakText: { fontSize: 11, fontFamily: 'Inter_500Medium' },
  themePill: { marginTop: 22, borderWidth: 1, borderRadius: 24, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 9, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 8, overflow: 'hidden' },
  themeLabel: { fontSize: 12, fontFamily: 'Inter_500Medium' },
  themeName: { color: '#fff', fontSize: 12, fontFamily: 'Inter_700Bold', maxWidth: 190 },
  footer: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 8, paddingHorizontal: 20, zIndex: 15 },
  actionButton: { height: 54, flex: 1, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  actionText: { color: '#fff', fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  fadeCurtain: { backgroundColor: '#06070c', zIndex: 2 },
  toast: { position: 'absolute', zIndex: 50, alignSelf: 'center', maxWidth: '92%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 15, paddingVertical: 9, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.78)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  toastDot: { width: 7, height: 7, borderRadius: 4 },
  toastText: { color: '#fff', fontFamily: 'Inter_500Medium', fontSize: 11 },
  zenSafeArea: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  zenRestore: { flexDirection: 'row', gap: 8, alignItems: 'center', borderWidth: 1, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 10, elevation: 8 },
  zenRestoreText: { color: '#fff', fontSize: 12, fontFamily: 'Inter_500Medium' },
  modalRoot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.62)' },
  gallerySheet: { backgroundColor: 'rgba(16,19,28,0.98)', borderColor: 'rgba(255,255,255,0.14)', borderTopWidth: 1, borderTopLeftRadius: 26, borderTopRightRadius: 26, overflow: 'hidden' },
  sheetHeader: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)' },
  sheetHandle: { width: 40, height: 4, borderRadius: 3, alignSelf: 'center', backgroundColor: 'rgba(255,255,255,0.22)', marginBottom: 12 },
  sheetHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  galleryTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sheetTitle: { color: '#fff', fontSize: 18, fontFamily: 'Inter_700Bold' },
  themeCount: { color: 'rgba(255,255,255,0.78)', fontSize: 9, fontFamily: 'Inter_600SemiBold', backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 15 },
  sheetSubtitle: { color: 'rgba(255,255,255,0.52)', fontSize: 11, fontFamily: 'Inter_400Regular', marginTop: 3 },
  closeButton: { width: 34, height: 34, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  galleryList: { padding: 16, gap: 14, alignItems: 'center' },
  themeCard: { borderRadius: 15, borderWidth: 1, overflow: 'hidden' },
  moodTag: { position: 'absolute', top: 11, left: 11, borderWidth: 1, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 15, paddingHorizontal: 9, paddingVertical: 5 },
  moodText: { color: 'rgba(255,255,255,0.95)', fontSize: 9, fontFamily: 'Inter_500Medium' },
  activeBadge: { position: 'absolute', top: 11, right: 11, borderWidth: 1, borderRadius: 16, paddingHorizontal: 9, paddingVertical: 5, flexDirection: 'row', alignItems: 'center', gap: 6 },
  badgeDot: { width: 6, height: 6, borderRadius: 4 },
  badgeText: { fontSize: 10, fontFamily: 'Inter_600SemiBold' },
  themeCardBody: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 14, paddingTop: 11, paddingBottom: 14 },
  themeCopy: { flex: 1 },
  themeTitle: { color: '#fff', fontSize: 14, fontFamily: 'Inter_700Bold' },
  themeDescription: { color: 'rgba(255,255,255,0.68)', fontSize: 10, lineHeight: 15, fontFamily: 'Inter_400Regular', marginTop: 4 },
  applyText: { color: '#fff', fontFamily: 'Inter_600SemiBold', fontSize: 10, backgroundColor: 'rgba(255,255,255,0.15)', paddingHorizontal: 11, paddingVertical: 7, borderRadius: 16 },
  galleryFooter: { paddingHorizontal: 18, paddingVertical: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)', backgroundColor: 'rgba(0,0,0,0.3)', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  previewButton: { flexDirection: 'row', gap: 6, alignItems: 'center', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: 'rgba(255,255,255,0.1)' },
  previewButtonText: { color: '#fff', fontSize: 11, fontFamily: 'Inter_500Medium' },
  doneButton: { borderRadius: 18, backgroundColor: '#fff', paddingHorizontal: 19, paddingVertical: 9 },
  doneText: { color: '#0d0f15', fontFamily: 'Inter_700Bold', fontSize: 11 },
  settingsSheet: { backgroundColor: 'rgba(18,21,32,0.98)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', borderRadius: 24, padding: 18, marginBottom: 12 },
  settingsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionLabel: { color: 'rgba(255,255,255,0.48)', fontSize: 10, fontFamily: 'Inter_700Bold', letterSpacing: 1, marginTop: 10, marginBottom: 6 },
  menuRow: { minHeight: 46, borderRadius: 13, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', backgroundColor: 'rgba(255,255,255,0.05)', paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  settingsTitle: { color: '#fff', fontSize: 15, fontFamily: 'Inter_700Bold' },
  settingRow: { minHeight: 72, borderRadius: 15, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', backgroundColor: 'rgba(255,255,255,0.05)', paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  settingCopy: { flex: 1 },
  settingTitle: { color: '#fff', fontSize: 13, fontFamily: 'Inter_500Medium' },
  settingDescription: { color: 'rgba(255,255,255,0.54)', fontSize: 10, fontFamily: 'Inter_400Regular', marginTop: 4 },
  resetButton: { marginTop: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.08)', minHeight: 46, alignItems: 'center', justifyContent: 'center' },
  resetText: { color: '#fff', fontFamily: 'Inter_500Medium', fontSize: 13 },
  moreOptionsButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  moreOptionsText: { color: 'rgba(255,255,255,0.72)', fontFamily: 'Inter_500Medium', fontSize: 12 },
});
