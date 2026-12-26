/* eslint-disable react-hooks/refs, react-hooks/set-state-in-effect -- Native animation values and sheet mounting follow the controlled animation lifecycle. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useResponsiveLayout } from '../study-sakha-design-system-native/src/theme/tokens/dimensions';
import { useTheme } from '../lib/theme';

export interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  /** @deprecated Theme is resolved from the app ThemeProvider. */
  isDark?: boolean;
  /** Force bottom-anchored presentation even on tablet/large screens. */
  forceBottomSheet?: boolean;
  children: React.ReactNode;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  isOpen,
  onClose,
  forceBottomSheet = false,
  children,
}) => {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height, isTabletOrLarger, isShortViewport } = useResponsiveLayout();
  const isCenteredDialog = isTabletOrLarger && !forceBottomSheet;
  const usableHeight = Math.max(240, height - insets.top - insets.bottom);
  const clampedMaxHeight = Math.min(
    usableHeight * (isShortViewport ? 0.94 : 0.9),
    Math.round(height * (isShortViewport ? 0.92 : 0.86)),
  );
  const [rendered, setRendered] = useState(isOpen);
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(600)).current;

  useEffect(() => {
    if (isOpen) {
      setRendered(true);
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 240,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: 260,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: true,
        }),
      ]).start();
    } else if (rendered) {
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 600,
          duration: 230,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) setRendered(false);
      });
    }
  }, [isOpen, rendered, backdropOpacity, translateY]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 4,
        onPanResponderMove: (_, gesture) => {
          if (gesture.dy > 0) {
            translateY.setValue(gesture.dy);
          } else {
            translateY.setValue(0);
          }
        },
        onPanResponderRelease: (_, gesture) => {
          if (gesture.dy > 95 || gesture.vy > 0.8) {
            onClose();
          } else {
            Animated.spring(translateY, {
              toValue: 0,
              useNativeDriver: true,
              bounciness: 4,
            }).start();
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(translateY, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
        },
      }),
    [onClose, translateY]
  );

  if (!rendered) return null;

  return (
    <Modal
      visible={rendered}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={[
          styles.sheetRoot,
          isCenteredDialog && {
            justifyContent: 'center',
            paddingTop: Math.max(16, insets.top),
            paddingBottom: Math.max(16, insets.bottom),
            paddingLeft: Math.max(16, insets.left),
            paddingRight: Math.max(16, insets.right),
          },
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
      >
        {/* Dimmed Backdrop */}
        <Animated.View
          style={[
            styles.sheetBackdrop,
            {
              backgroundColor: colors.overlay,
              opacity: backdropOpacity,
            },
          ]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>

        {/* Sheet Container */}
        <Animated.View
          style={[
            styles.sheetContainer,
            isCenteredDialog && styles.centeredContainer,
            {
              backgroundColor: colors.surfaceRaised,
              borderColor: colors.borderSubtle,
              maxHeight: clampedMaxHeight,
              transform: [{ translateY }],
            },
          ]}
        >
          {/* Swipe Drag Handle Zone */}
          {!isCenteredDialog ? (
            <View {...panResponder.panHandlers} style={styles.sheetHandleZone}>
              <View
                style={[
                  styles.sheetHandle,
                  { backgroundColor: colors.borderStrong },
                ]}
              />
            </View>
          ) : null}

          {/* Scrollable Sheet Content with Safe Bottom Area */}
          <ScrollView
            bounces={false}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.sheetContent,
              {
                paddingTop: isCenteredDialog ? 20 : 0,
                paddingBottom: isCenteredDialog ? 20 : Math.max(28, insets.bottom + 16),
              },
            ]}
          >
            {children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  sheetRoot: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheetBackdrop: {
    ...StyleSheet.absoluteFill,
  },
  sheetContainer: {
    width: '100%',
    maxWidth: 512,
    maxHeight: '90%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 16,
  },
  centeredContainer: {
    maxWidth: 540,
    borderRadius: 24,
    borderWidth: 1,
  },
  sheetHandleZone: {
    width: '100%',
    paddingTop: 12,
    paddingBottom: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetHandle: {
    width: 44,
    height: 6,
    borderRadius: 3,
  },
  sheetContent: {
    paddingHorizontal: 20,
  },
});
