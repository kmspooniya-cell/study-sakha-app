import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAndroidKeyboardOverlap } from '../../hooks/useAndroidKeyboardOverlap';
import { useResponsiveLayout } from '../../study-sakha-design-system-native/src/theme/tokens/dimensions';
import { radii, shadow, spacing, useTheme } from '../../lib/theme';

export type AdaptiveModalSize = 'sm' | 'md' | 'lg' | 'xl';

const SIZE_MAX_WIDTH: Record<AdaptiveModalSize, number> = {
  sm: 420,
  md: 520,
  lg: 680,
  xl: 840,
};

export interface AdaptiveModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  size?: AdaptiveModalSize;
  compactPresentation?: 'bottomSheet' | 'center';
  tabletPresentation?: 'center' | 'sideSheet';
  scrollable?: boolean;
  dismissOnBackdropPress?: boolean;
  testID?: string;
}

/**
 * Unified adaptive modal primitive:
 * - Compact (<600dp): bottom sheet (or centered dialog)
 * - Tablet/Large (>=600dp): centered floating dialog or right-docked sideSheet
 * - Clamps height safely for short landscape/split-screen viewports.
 */
export function AdaptiveModal({
  visible,
  onClose,
  title,
  subtitle,
  headerRight,
  footer,
  children,
  size = 'md',
  compactPresentation = 'bottomSheet',
  tabletPresentation = 'center',
  scrollable = true,
  dismissOnBackdropPress = true,
  testID,
}: AdaptiveModalProps) {
  const { width, height, isCompact, isTabletOrLarger, isShortViewport } = useResponsiveLayout();
  const insets = useSafeAreaInsets();
  const { colors, f } = useTheme();
  const { containerRef, keyboardOverlap } = useAndroidKeyboardOverlap(visible);

  const isSideSheet = isTabletOrLarger && tabletPresentation === 'sideSheet';
  const isBottomSheet = isCompact && compactPresentation === 'bottomSheet';

  const androidOverlap = Platform.OS === 'android' ? keyboardOverlap : 0;
  const usableHeight = Math.max(240, height - insets.top - insets.bottom - androidOverlap);
  const clampedMaxHeight = Math.min(
    usableHeight,
    Math.round(Math.max(240, height - androidOverlap) * (isShortViewport ? 0.92 : 0.85)),
  );
  const targetMaxWidth = SIZE_MAX_WIDTH[size];
  const sideSheetWidth = Math.min(440, Math.round(width * 0.45));

  const bodyContent = scrollable ? (
    <ScrollView
      style={styles.bodyScroll}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      bounces={false}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={styles.nonScrollBody}>{children}</View>
  );

  const rootStyle = isSideSheet
    ? styles.sideSheetRoot
    : isBottomSheet
      ? styles.bottomSheetRoot
      : [
          styles.centerRoot,
          {
            paddingTop: Math.max(spacing?.md ?? 16, insets.top),
            paddingBottom: Math.max(spacing?.md ?? 16, insets.bottom, androidOverlap),
            paddingLeft: Math.max(spacing?.md ?? 16, insets.left),
            paddingRight: Math.max(spacing?.md ?? 16, insets.right),
          },
        ];

  const cardStyle = isSideSheet
    ? [
        styles.sideSheetCard,
        {
          width: sideSheetWidth,
          paddingTop: insets.top,
          paddingBottom: Math.max(16, insets.bottom),
          paddingRight: insets.right,
          backgroundColor: colors.surfaceRaised,
          borderLeftColor: colors.borderSubtle,
        },
        shadow(colors, 3),
      ]
    : isBottomSheet
      ? [
          styles.bottomSheetCard,
          {
            maxHeight: clampedMaxHeight,
            paddingBottom: Math.max(16, insets.bottom),
            paddingLeft: insets.left,
            paddingRight: insets.right,
            backgroundColor: colors.surfaceRaised,
            borderColor: colors.borderSubtle,
          },
          shadow(colors, 3),
        ]
      : [
          styles.centerCard,
          {
            maxWidth: targetMaxWidth,
            maxHeight: clampedMaxHeight,
            backgroundColor: colors.surfaceRaised,
            borderColor: colors.borderSubtle,
          },
          shadow(colors, 3),
        ];

  return (
    <Modal
      visible={visible}
      transparent
      animationType={isBottomSheet ? 'slide' : 'fade'}
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          ref={containerRef}
          style={[
            styles.flex,
            rootStyle,
            (isBottomSheet || isSideSheet) && androidOverlap > 0 ? { paddingBottom: androidOverlap } : null,
          ]}
        >
        <Pressable
          accessible={false}
          style={[styles.backdrop, { backgroundColor: colors.overlay }]}
          onPress={dismissOnBackdropPress ? onClose : undefined}
        />

        <View testID={testID} accessibilityViewIsModal style={cardStyle}>
          {isBottomSheet ? (
            <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />
          ) : null}

          {title || subtitle || headerRight ? (
            <View style={[styles.header, { borderBottomColor: colors.borderSubtle }]}>
              <View style={styles.headerCopy}>
                {title ? (
                  <Text
                    accessibilityRole="header"
                    style={[styles.title, { color: colors.textPrimary, fontSize: f(18) }]}
                  >
                    {title}
                  </Text>
                ) : null}
                {subtitle ? (
                  <Text style={[styles.subtitle, { color: colors.textSecondary, fontSize: f(13) }]}>
                    {subtitle}
                  </Text>
                ) : null}
              </View>
              <View style={styles.headerActions}>
                {headerRight}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={title ? `Close ${title}` : 'Close'}
                  hitSlop={8}
                  onPress={onClose}
                  style={({ pressed }) => [
                    styles.closeButton,
                    { backgroundColor: pressed ? colors.surfaceInteractive : 'transparent' },
                  ]}
                >
                  <Ionicons name="close" size={22} color={colors.textSecondary} />
                </Pressable>
              </View>
            </View>
          ) : null}

          {bodyContent}

          {footer ? (
            <View style={[styles.footer, { borderTopColor: colors.borderSubtle }]}>
              {footer}
            </View>
          ) : null}
        </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFill },
  bottomSheetRoot: {
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  centerRoot: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  sideSheetRoot: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'stretch',
  },
  bottomSheetCard: {
    width: '100%',
    borderTopLeftRadius: radii?.dialog ?? 24,
    borderTopRightRadius: radii?.dialog ?? 24,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    overflow: 'hidden',
  },
  centerCard: {
    width: '100%',
    borderRadius: radii?.dialog ?? 24,
    borderWidth: 1,
    overflow: 'hidden',
  },
  sideSheetCard: {
    height: '100%',
    borderLeftWidth: 1,
    overflow: 'hidden',
  },
  handle: {
    width: 44,
    height: 5,
    borderRadius: 999,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing?.sm ?? 12,
    paddingHorizontal: spacing?.lg ?? 20,
    paddingTop: spacing?.md ?? 16,
    paddingBottom: spacing?.sm ?? 12,
    borderBottomWidth: 1,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing?.xs ?? 8,
  },
  title: {
    fontWeight: '800',
  },
  subtitle: {
    marginTop: 4,
    lineHeight: 18,
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyScroll: {
    flexShrink: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing?.lg ?? 20,
    paddingVertical: spacing?.md ?? 16,
  },
  nonScrollBody: {
    flexShrink: 1,
    paddingHorizontal: spacing?.lg ?? 20,
    paddingVertical: spacing?.md ?? 16,
  },
  footer: {
    paddingHorizontal: spacing?.lg ?? 20,
    paddingVertical: spacing?.md ?? 16,
    borderTopWidth: 1,
  },
});
