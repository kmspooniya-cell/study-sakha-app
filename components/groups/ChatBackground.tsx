import React, { useMemo } from 'react';
import { Dimensions, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, Ellipse, G, Line, Path, Pattern, Rect } from 'react-native-svg';
import { WALLPAPER_THEMES, clampWallpaperOpacity, type ChatWallpaperSettings } from './chatWallpaper';

export interface ChatBackgroundProps {
  settings: ChatWallpaperSettings;
  isDark: boolean;
}

/**
 * Shared study-themed doodle and customizable chat wallpaper background.
 * Uses a fixed-height clipped SVG layer so the tiled pattern never stretches,
 * re-tiles, or flickers when the soft keyboard opens or closes.
 */
export const ChatBackground = React.memo(function ChatBackground({
  settings,
  isDark,
}: ChatBackgroundProps) {
  const { height: windowHeight } = useWindowDimensions();
  const themeConfig = WALLPAPER_THEMES[settings.theme] ?? WALLPAPER_THEMES.white;
  const gradientColors = isDark ? themeConfig.dark : themeConfig.light;
  const strokeColor = isDark ? '#94A3B8' : '#64748B';
  const patternOpacity = clampWallpaperOpacity(settings.opacity);
  const patternFillId = `sakha-wp-${settings.pattern}-${isDark ? 'dark' : 'light'}`;

  // Keep SVG canvas height constant across keyboard resize animations so the
  // tiled pattern remains stationary inside the overflow-clipped wrapper.
  const stablePatternHeight = useMemo(() => {
    const screenHeight = Platform.OS === 'web' ? windowHeight : Dimensions.get('screen').height;
    return Math.max(screenHeight || 0, windowHeight || 0, 900);
  }, [windowHeight]);

  return (
    <View
      pointerEvents="none"
      testID="chat-wallpaper-canvas"
      collapsable={false}
      style={[StyleSheet.absoluteFill, styles.root]}
    >
      {/* Layer 1: Clean White / Neutral Studio Base */}
      <LinearGradient
        testID="chat-wallpaper-base"
        colors={gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Layer 2: Monochrome Tiled Vector Study Pattern */}
      {settings.pattern !== 'none' && patternOpacity > 0 ? (
        <View
          pointerEvents="none"
          testID="chat-wallpaper-pattern"
          renderToHardwareTextureAndroid
          style={[StyleSheet.absoluteFill, styles.patternClip, { opacity: patternOpacity }]}
        >
          <View style={[styles.patternFrame, { height: stablePatternHeight }]}>
            <Svg width="100%" height={stablePatternHeight}>
              <Defs>
                {settings.pattern === 'doodles' && (
                  <Pattern
                    id={patternFillId}
                    patternUnits="userSpaceOnUse"
                    width={180}
                    height={180}
                  >
                    <G
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={1.15}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      {/* Open Book */}
                      <Path d="M16 26c6-3 12-3 16 0v14c-4-2.5-10-2.5-16 0V26zm32 0c-6-3-12-3-16 0v14c4-2.5 10-2.5 16 0V26z" />
                      {/* Graduation Cap */}
                      <Path d="M104 24l18-7 18 7-18 7-18-7zm6 3v9c0 3 24 3 24 0v-9m6-3v11" />
                      {/* Lightbulb */}
                      <Path d="M158 76a9 9 0 10-12 8.4V88h6v-3.6A9 9 0 00158 76zm-9 16h6m-5 3h4" />
                      {/* Hourglass */}
                      <Path d="M22 92h14m-14 20h14m-12-20c0 6 5 9 5 10s-5 4-5 10m10-20c0 6-5 9-5 10s5 4 5 10" />
                      {/* Atom */}
                      <Ellipse cx={92} cy={96} rx={13} ry={5.5} rotation={35} origin="92, 96" />
                      <Ellipse cx={92} cy={96} rx={13} ry={5.5} rotation={-35} origin="92, 96" />
                      <Circle cx={92} cy={96} r={2} fill={strokeColor} />
                      {/* Pi Symbol */}
                      <Path d="M62 48h14m-10 0v13m7-13v11c0 2 1.5 2.5 3 2" />
                      {/* Pencil Nib */}
                      <Path d="M36 146l12-12 5 5-12 12-7 2 2-7zm9-9l5 5" />
                      {/* Target / Goals */}
                      <Circle cx={146} cy={144} r={11} />
                      <Circle cx={146} cy={144} r={6} />
                      <Circle cx={146} cy={144} r={1.5} fill={strokeColor} />
                      {/* Sigma & Sparkles */}
                      <Path d="M98 144h-12l7 7-7 7h12" />
                      <Path d="M68 124l1.5 3.5 3.5 1.5-3.5 1.5-1.5 3.5-1.5-3.5-3.5-1.5 3.5-1.5z" />
                      <Path d="M132 54l1.2 2.8 2.8 1.2-2.8 1.2-1.2 2.8-1.2-2.8-2.8-1.2 2.8-1.2z" />
                      {/* Bookmark */}
                      <Path d="M156 18h10v15l-5-3.5-5 3.5V18z" />
                    </G>
                  </Pattern>
                )}

                {settings.pattern === 'dots' && (
                  <Pattern
                    id={patternFillId}
                    patternUnits="userSpaceOnUse"
                    width={20}
                    height={20}
                  >
                    <Circle cx={10} cy={10} r={1.15} fill={strokeColor} />
                  </Pattern>
                )}

                {settings.pattern === 'grid' && (
                  <Pattern
                    id={patternFillId}
                    patternUnits="userSpaceOnUse"
                    width={28}
                    height={28}
                  >
                    <Path
                      d="M 28 0 L 0 0 0 28"
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={0.85}
                    />
                  </Pattern>
                )}

                {settings.pattern === 'notebook' && (
                  <Pattern
                    id={patternFillId}
                    patternUnits="userSpaceOnUse"
                    width={28}
                    height={30}
                  >
                    <Line
                      x1={0}
                      y1={29.5}
                      x2={28}
                      y2={29.5}
                      stroke={strokeColor}
                      strokeWidth={0.9}
                    />
                  </Pattern>
                )}
              </Defs>
              <Rect width="100%" height={stablePatternHeight} fill={`url(#${patternFillId})`} />
            </Svg>
          </View>
        </View>
      ) : null}

      {/* Layer 3: Subtle Monochrome Top & Bottom Edge Depth */}
      {settings.depthEnabled ? (
        <View pointerEvents="none" testID="chat-wallpaper-depth" style={StyleSheet.absoluteFill}>
          <LinearGradient
            colors={
              isDark
                ? ['rgba(2, 6, 23, 0.34)', 'rgba(2, 6, 23, 0)']
                : ['rgba(15, 23, 42, 0.06)', 'rgba(15, 23, 42, 0)']
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={styles.topDepth}
          />
          <LinearGradient
            colors={
              isDark
                ? ['rgba(2, 6, 23, 0)', 'rgba(2, 6, 23, 0.28)']
                : ['rgba(15, 23, 42, 0)', 'rgba(15, 23, 42, 0.05)']
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={styles.bottomDepth}
          />
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    overflow: 'hidden',
  },
  patternClip: {
    overflow: 'hidden',
  },
  patternFrame: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  topDepth: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 14,
  },
  bottomDepth: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 14,
  },
});
