import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Check, Palette, RotateCcw } from 'lucide-react-native';
import { BottomSheet } from '../BottomSheet';
import { useTheme } from '../../lib/theme';
import {
  MAX_WALLPAPER_OPACITY,
  WALLPAPER_OPACITY_PRESETS,
  WALLPAPER_PATTERNS,
  WALLPAPER_THEMES,
  WALLPAPER_THEME_ORDER,
  clampWallpaperOpacity,
  type ChatWallpaperSettings,
} from './chatWallpaper';

export interface ChatWallpaperStudioSheetProps {
  visible: boolean;
  settings: ChatWallpaperSettings;
  onChange: (next: ChatWallpaperSettings) => void;
  onReset: () => void;
  onClose: () => void;
}

export const ChatWallpaperStudioSheet = React.memo(function ChatWallpaperStudioSheet({
  visible,
  settings,
  onChange,
  onReset,
  onClose,
}: ChatWallpaperStudioSheetProps) {
  const { colors, scheme, f } = useTheme();
  const isDark = scheme === 'dark';
  const [sliderWidth, setSliderWidth] = useState(260);
  const sliderWidthRef = useRef(260);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const updateOpacityFromX = useCallback((locationX: number) => {
    const width = Math.max(1, sliderWidthRef.current);
    const ratio = Math.min(1, Math.max(0, locationX / width));
    const nextOpacity = clampWallpaperOpacity(ratio * MAX_WALLPAPER_OPACITY);
    onChangeRef.current({ ...settingsRef.current, opacity: nextOpacity });
  }, []);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (event: GestureResponderEvent) => {
          updateOpacityFromX(event.nativeEvent.locationX);
        },
        onPanResponderMove: (event: GestureResponderEvent) => {
          updateOpacityFromX(event.nativeEvent.locationX);
        },
      }),
    [updateOpacityFromX]
  );

  const handleSliderLayout = useCallback((event: LayoutChangeEvent) => {
    const w = Math.max(1, event.nativeEvent.layout.width);
    sliderWidthRef.current = w;
    setSliderWidth(w);
  }, []);

  const opacityPct = Math.round(clampWallpaperOpacity(settings.opacity) * 100);
  const fillRatio = Math.min(1, Math.max(0, clampWallpaperOpacity(settings.opacity) / MAX_WALLPAPER_OPACITY));

  return (
    <BottomSheet isOpen={visible} onClose={onClose} isDark={isDark}>
      <View testID="chat-wallpaper-studio-sheet" style={styles.container}>
        {/* Header */}
        <View style={[styles.header, { borderBottomColor: colors.borderSubtle }]}>
          <View style={styles.headerTitleRow}>
            <View
              style={[
                styles.headerIconBadge,
                { backgroundColor: isDark ? 'rgba(37, 99, 235, 0.18)' : '#EFF6FF' },
              ]}
            >
              <Palette size={17} color="#2563EB" />
            </View>
            <View>
              <Text style={[styles.title, { fontSize: f(16), color: colors.textPrimary }]}>
                Chat Wallpaper Studio
              </Text>
              <Text style={{ fontSize: f(12), color: colors.textSecondary, marginTop: 1 }}>
                Distraction-free studio tones & monochrome textures
              </Text>
            </View>
          </View>

          <Pressable
            onPress={onReset}
            accessibilityRole="button"
            accessibilityLabel="Reset wallpaper defaults"
            testID="wallpaper-reset-btn"
            style={({ pressed }) => [
              styles.resetBtn,
              {
                backgroundColor: pressed ? colors.surfaceInteractive : colors.surfaceAlt,
                borderColor: colors.borderSubtle,
              },
            ]}
          >
            <RotateCcw size={13} color={colors.textSecondary} />
            <Text style={{ fontSize: f(11.5), fontWeight: '600', color: colors.textSecondary }}>
              Reset
            </Text>
          </Pressable>
        </View>

        {/* 3x2 Studio Tones Grid */}
        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { fontSize: f(12), color: colors.textSecondary }]}>
            Studio Tone
          </Text>
          <View style={styles.swatchGrid}>
            {WALLPAPER_THEME_ORDER.map((themeId) => {
              const item = WALLPAPER_THEMES[themeId];
              const active = settings.theme === themeId;
              const previewColors = isDark ? item.dark : item.light;

              return (
                <Pressable
                  key={themeId}
                  onPress={() => onChange({ ...settings, theme: themeId })}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Wallpaper tone ${item.label}`}
                  testID={`wallpaper-theme-${themeId}`}
                  style={({ pressed }) => [
                    styles.swatchCard,
                    {
                      backgroundColor: isDark ? '#1E293B' : '#F8FAFC',
                      borderColor: active ? '#2563EB' : colors.borderSubtle,
                      borderWidth: active ? 2 : 1,
                      opacity: pressed ? 0.88 : 1,
                    },
                  ]}
                >
                  <LinearGradient
                    colors={previewColors}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 0, y: 1 }}
                    style={[
                      styles.swatchPreview,
                      { borderColor: isDark ? '#334155' : '#E2E8F0' },
                    ]}
                  >
                    {active ? (
                      <View style={styles.swatchCheckBadge}>
                        <Check size={12} color="#FFFFFF" strokeWidth={2.5} />
                      </View>
                    ) : null}
                  </LinearGradient>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: f(11.5),
                      fontWeight: active ? '700' : '600',
                      color: active ? '#2563EB' : colors.textPrimary,
                    }}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Monochrome Study Pattern Chips */}
        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { fontSize: f(12), color: colors.textSecondary }]}>
            Monochrome Pattern
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.patternChipsRow}
          >
            {WALLPAPER_PATTERNS.map((pattern) => {
              const active = settings.pattern === pattern.id;
              return (
                <Pressable
                  key={pattern.id}
                  onPress={() => onChange({ ...settings, pattern: pattern.id })}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  testID={`wallpaper-pattern-${pattern.id}`}
                  style={({ pressed }) => [
                    styles.patternChip,
                    {
                      backgroundColor: active
                        ? '#2563EB'
                        : pressed
                          ? colors.surfaceInteractive
                          : colors.surfaceAlt,
                      borderColor: active ? '#2563EB' : colors.borderSubtle,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: f(12.5),
                      fontWeight: active ? '700' : '600',
                      color: active ? '#FFFFFF' : colors.textPrimary,
                    }}
                  >
                    {pattern.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Texture Subtlety Control (0% - 28%) */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionLabel, { fontSize: f(12), color: colors.textSecondary }]}>
              Texture Subtlety
            </Text>
            <Text
              testID="wallpaper-opacity-readout"
              style={{
                fontSize: f(12.5),
                fontWeight: '700',
                color: '#2563EB',
                fontVariant: ['tabular-nums'],
              }}
            >
              {opacityPct}%
            </Text>
          </View>

          {/* Interactive Track Slider */}
          <View
            onLayout={handleSliderLayout}
            {...panResponder.panHandlers}
            accessibilityRole="adjustable"
            accessibilityLabel="Texture subtlety slider"
            accessibilityValue={{ min: 0, max: 28, now: opacityPct }}
            style={styles.sliderTouchArea}
          >
            <View
              style={[
                styles.sliderTrack,
                { backgroundColor: isDark ? '#334155' : '#E2E8F0' },
              ]}
            >
              <View
                style={[
                  styles.sliderFill,
                  { width: `${Math.round(fillRatio * 100)}%` },
                ]}
              />
            </View>
            <View
              style={[
                styles.sliderThumb,
                {
                  left: Math.max(0, Math.min(sliderWidth - 20, fillRatio * sliderWidth - 10)),
                  borderColor: isDark ? '#0F172A' : '#FFFFFF',
                },
              ]}
            />
          </View>

          {/* Quick Precision Step Pills */}
          <View style={styles.presetRow}>
            {WALLPAPER_OPACITY_PRESETS.map((preset) => {
              const presetPct = Math.round(preset * 100);
              const active = Math.abs(settings.opacity - preset) < 0.005;
              return (
                <Pressable
                  key={presetPct}
                  onPress={() => onChange({ ...settings, opacity: preset })}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  testID={`wallpaper-opacity-${presetPct}`}
                  style={({ pressed }) => [
                    styles.presetChip,
                    {
                      backgroundColor: active
                        ? isDark
                          ? 'rgba(37, 99, 235, 0.25)'
                          : '#EFF6FF'
                        : pressed
                          ? colors.surfaceInteractive
                          : colors.surfaceAlt,
                      borderColor: active ? '#2563EB' : colors.borderSubtle,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: f(11.5),
                      fontWeight: active ? '700' : '600',
                      color: active ? '#2563EB' : colors.textSecondary,
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {presetPct}%
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Depth Toggle */}
        <View
          style={[
            styles.depthRow,
            {
              backgroundColor: colors.surfaceAlt,
              borderColor: colors.borderSubtle,
            },
          ]}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: f(13.5), fontWeight: '700', color: colors.textPrimary }}>
              Architectural Edge Depth
            </Text>
            <Text style={{ fontSize: f(11.5), color: colors.textSecondary, marginTop: 1 }}>
              Subtle top and bottom monochrome vignette
            </Text>
          </View>
          <Switch
            value={settings.depthEnabled}
            onValueChange={(depthEnabled) => onChange({ ...settings, depthEnabled })}
            trackColor={{ false: isDark ? '#334155' : '#CBD5E1', true: '#2563EB' }}
            thumbColor="#FFFFFF"
            accessibilityLabel="Toggle edge depth vignette"
            testID="wallpaper-depth-toggle"
          />
        </View>
      </View>
    </BottomSheet>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: 16,
    paddingBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  headerIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontWeight: '800',
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  section: {
    gap: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  swatchCard: {
    width: '31.6%',
    flexGrow: 1,
    borderRadius: 14,
    padding: 8,
    alignItems: 'center',
    gap: 6,
  },
  swatchPreview: {
    width: '100%',
    height: 34,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchCheckBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  patternChipsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingRight: 8,
  },
  patternChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  sliderTouchArea: {
    height: 32,
    justifyContent: 'center',
    position: 'relative',
  },
  sliderTrack: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
    width: '100%',
  },
  sliderFill: {
    height: '100%',
    backgroundColor: '#2563EB',
    borderRadius: 999,
  },
  sliderThumb: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#2563EB',
    borderWidth: 2.5,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 3,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 6,
  },
  presetChip: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  depthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
});
