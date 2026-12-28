import React, { useContext, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type ViewStyle,
} from 'react-native';
import {
  SafeAreaInsetsContext,
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { isValidTime24 } from '../constants';
import { styles } from '../styles';
import { getToneColors } from '../theme';
import type { BadgeTone, IconName, Student, ThemeTokens, ToastItem } from '../types';
import { AppIcon } from './AppIcon';

export const Avatar: React.FC<{ student: Student | null; size?: 'sm' | 'md' | 'lg' }> = ({
  student,
  size = 'md',
}) => {
  const initials = student?.initials || 'SS';
  const bg = student?.avatarBg || '#2B4C7E';
  const dims =
    size === 'lg'
      ? { width: 48, height: 48, borderRadius: 14, fontSize: 15 }
      : size === 'sm'
        ? { width: 36, height: 36, borderRadius: 10, fontSize: 12 }
        : { width: 44, height: 44, borderRadius: 12, fontSize: 13.5 };

  return (
    <View
      style={[
        styles.avatarBase,
        {
          width: dims.width,
          height: dims.height,
          borderRadius: dims.borderRadius,
          backgroundColor: bg,
        },
      ]}
    >
      <Text style={[styles.avatarText, { fontSize: dims.fontSize }]}>{initials}</Text>
    </View>
  );
};

export const Badge: React.FC<{
  theme: ThemeTokens;
  tone: BadgeTone;
  label: string;
  small?: boolean;
  dot?: boolean;
  icon?: IconName;
}> = ({ theme, tone, label, small = false, dot = false, icon }) => {
  const c = getToneColors(theme, tone);
  return (
    <View style={[small ? styles.badgeSm : styles.badge, { backgroundColor: c.bg }]}>
      {dot && <View style={[styles.badgeDot, { backgroundColor: c.fg }]} />}
      {icon && <AppIcon name={icon} size={small ? 10.5 : 12} color={c.fg} />}
      <Text
        style={[small ? styles.badgeSmText : styles.badgeText, { color: c.fg }]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
};

export const AnimatedSwitch: React.FC<{
  theme: ThemeTokens;
  checked: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
  locked?: boolean;
  accessibilityLabel?: string;
  onToggle: () => void;
}> = ({
  theme,
  checked,
  variant = 'primary',
  locked = false,
  accessibilityLabel,
  onToggle,
}) => {
  const anim = useRef(new Animated.Value(checked ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: checked ? 1 : 0,
      duration: 190,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  }, [checked, anim]);

  const activeColor =
    variant === 'danger'
      ? theme.danger
      : variant === 'secondary'
        ? theme.secondary
        : theme.primary;

  const translateX = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 20],
  });

  return (
    <Pressable
      onPress={locked ? undefined : onToggle}
      disabled={locked}
      accessibilityRole="switch"
      accessibilityState={{ checked, disabled: locked }}
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.switchTrack,
        {
          backgroundColor: checked ? activeColor : theme.switchOffTrack,
          opacity: locked ? 0.55 : 1,
        },
      ]}
    >
      <Animated.View style={[styles.switchKnob, { transform: [{ translateX }] }]} />
    </Pressable>
  );
};

export const PulseClockRing: React.FC<{ theme: ThemeTokens }> = ({ theme }) => {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] });
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.92, 0.52] });

  return (
    <Animated.View
      style={[
        styles.pulseClock,
        {
          backgroundColor: theme.warningLight,
          transform: [{ scale }],
          opacity,
        },
      ]}
    >
      <AppIcon name="clock" size={24} color={theme.warning} />
    </Animated.View>
  );
};

export const ScreenAnimatedView: React.FC<{
  animKey: string;
  children: React.ReactNode;
  style?: ViewStyle;
}> = ({ animKey, children, style }) => {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(6)).current;

  useEffect(() => {
    opacity.setValue(0);
    translateY.setValue(6);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 200,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 200,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }),
    ]).start();
  }, [animKey, opacity, translateY]);

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
};

export const TimeInputField: React.FC<{
  theme: ThemeTokens;
  label: string;
  value: string;
  onCommit: (validHHMM: string) => void;
  onInvalid: () => void;
}> = ({ theme, label, value, onCommit, onInvalid }) => {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const handleEndEditing = () => {
    setFocused(false);
    const trimmed = draft.trim();
    if (isValidTime24(trimmed)) {
      if (trimmed !== value) {
        onCommit(trimmed);
      }
    } else {
      setDraft(value);
      onInvalid();
    }
  };

  return (
    <View style={styles.flex1}>
      <Text style={[styles.tCaption, { color: theme.textMuted, marginBottom: 6 }]}>
        {label}
      </Text>
      <TextInput
        value={draft}
        onChangeText={setDraft}
        onFocus={() => setFocused(true)}
        onBlur={handleEndEditing}
        onSubmitEditing={handleEndEditing}
        placeholder="HH:MM"
        placeholderTextColor={theme.textMuted}
        keyboardType="numbers-and-punctuation"
        maxLength={5}
        returnKeyType="done"
        style={[
          styles.input,
          styles.tabular,
          {
            backgroundColor: theme.surface,
            borderColor: focused ? theme.primary : theme.border,
            color: theme.textPrimary,
            paddingHorizontal: 12,
          },
        ]}
      />
    </View>
  );
};

export const ActionButton: React.FC<{
  theme: ThemeTokens;
  label: string;
  variant: 'primary' | 'teal' | 'secondary' | 'dangerOutline' | 'dangerSolid';
  size?: 'lg' | 'md' | 'compact';
  icon?: IconName;
  disabled?: boolean;
  fullWidth?: boolean;
  onPress: () => void;
}> = ({
  theme,
  label,
  variant,
  size = 'lg',
  icon,
  disabled = false,
  fullWidth = false,
  onPress,
}) => {
  const bg =
    variant === 'primary'
      ? theme.primary
      : variant === 'teal'
        ? theme.secondary
        : variant === 'dangerSolid'
          ? theme.danger
          : variant === 'dangerOutline'
            ? theme.dangerLight
            : theme.surface;

  const fg =
    variant === 'primary' || variant === 'teal' || variant === 'dangerSolid'
      ? '#FFFFFF'
      : variant === 'dangerOutline'
        ? theme.danger
        : theme.textPrimary;

  const borderColor =
    variant === 'secondary'
      ? theme.border
      : variant === 'dangerOutline'
        ? theme.dangerBorderSoft
        : 'transparent';

  const minHeight = size === 'compact' ? 34 : size === 'md' ? 40 : 44;
  const paddingHorizontal = size === 'compact' ? 12 : size === 'md' ? 14 : 16;
  const borderRadius = size === 'compact' ? 10 : size === 'md' ? 11 : 12;
  const fontSize = size === 'compact' ? 12.5 : 13.5;

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.buttonBase,
        {
          minHeight,
          paddingHorizontal,
          borderRadius,
          backgroundColor: bg,
          borderWidth: borderColor === 'transparent' ? 0 : 1,
          borderColor,
          opacity: disabled ? 0.45 : 1,
          width: fullWidth ? '100%' : undefined,
        },
      ]}
    >
      {icon && <AppIcon name={icon} size={16} color={fg} />}
      <Text style={[styles.buttonText, { color: fg, fontSize }]} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );
};

export const IconBox: React.FC<{
  theme: ThemeTokens;
  tone: BadgeTone;
  icon: IconName;
  variant?: 'lg' | 'row' | 'sm';
}> = ({ theme, tone, icon, variant = 'lg' }) => {
  const c = getToneColors(theme, tone);
  const boxSize = variant === 'sm' ? 34 : variant === 'row' ? 40 : 42;
  const radius = variant === 'sm' ? 10 : 12;
  const iconSize = variant === 'sm' ? 16 : variant === 'row' ? 18 : 19;

  return (
    <View
      style={{
        width: boxSize,
        height: boxSize,
        borderRadius: radius,
        backgroundColor: c.bg,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <AppIcon name={icon} size={iconSize} color={c.fg} />
    </View>
  );
};

export const Callout: React.FC<{
  bg: string;
  borderColor: string;
  icon: IconName;
  iconColor: string;
  children: React.ReactNode;
}> = ({ bg, borderColor, icon, iconColor, children }) => (
  <View style={[styles.callout, { backgroundColor: bg, borderColor }]}>
    <View style={{ marginTop: 1 }}>
      <AppIcon name={icon} size={16} color={iconColor} />
    </View>
    <View style={styles.flex1}>{children}</View>
  </View>
);

export const MetaStrip: React.FC<{
  theme: ThemeTokens;
  leftLabel: string;
  leftValue: string;
  rightLabel: string;
  rightValue: string;
  tabular?: boolean;
}> = ({ theme, leftLabel, leftValue, rightLabel, rightValue, tabular = true }) => (
  <View
    style={[
      styles.metaStrip,
      {
        backgroundColor: theme.surfaceSubtle,
        borderColor: theme.divider,
      },
    ]}
  >
    <View style={styles.flex1}>
      <Text style={[styles.tCaption, { color: theme.textMuted }]}>{leftLabel}</Text>
      <Text
        style={[
          styles.tSecondaryBold,
          tabular && styles.tabular,
          { color: theme.textPrimary, marginTop: 2 },
        ]}
        numberOfLines={1}
      >
        {leftValue}
      </Text>
    </View>
    <View style={styles.flex1}>
      <Text style={[styles.tCaption, { color: theme.textMuted }]}>{rightLabel}</Text>
      <Text
        style={[
          styles.tSecondaryBold,
          tabular && styles.tabular,
          { color: theme.textPrimary, marginTop: 2 },
        ]}
        numberOfLines={1}
      >
        {rightValue}
      </Text>
    </View>
  </View>
);

export const ToastOverlay: React.FC<{
  theme: ThemeTokens;
  toast: ToastItem | null;
  opacity: Animated.Value;
  translateY: Animated.Value;
}> = ({ theme, toast, opacity, translateY }) => {
  if (!toast) return null;

  const toastBg =
    toast.tone === 'success'
      ? theme.success
      : toast.tone === 'warning'
        ? theme.warning
        : toast.tone === 'danger'
          ? theme.danger
          : toast.tone === 'primary'
            ? theme.primary
            : '#1E293B';

  return (
    <View pointerEvents="none" style={styles.toastWrapper}>
      <Animated.View
        style={[
          styles.toastPill,
          {
            backgroundColor: toastBg,
            opacity,
            transform: [{ translateY }],
          },
        ]}
      >
        <Text style={styles.toastText}>{toast.message}</Text>
      </Animated.View>
    </View>
  );
};

const ZERO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
const HAS_SAFE_AREA_CONTEXT = Boolean(
  SafeAreaInsetsContext && typeof SafeAreaInsetsContext === 'object'
);

export function useTrustedControlSafeInsets() {
  return HAS_SAFE_AREA_CONTEXT
    ? (useContext(SafeAreaInsetsContext) ?? ZERO_INSETS)
    : useSafeAreaInsets();
}

export const TrustedControlScreenRoot: React.FC<{
  backgroundColor: string;
  children: React.ReactNode;
}> = ({ backgroundColor, children }) => (
  <SafeAreaView
    edges={['left', 'right', 'bottom']}
    style={[styles.safeRoot, { backgroundColor }]}
  >
    {children}
  </SafeAreaView>
);

export const TrustedControlHeader: React.FC<{
  theme: ThemeTokens;
  title: string;
  subtitle?: string | null;
  onBack: () => void;
  backLabel?: string;
  rightSlot?: React.ReactNode;
}> = ({ theme, title, subtitle, onBack, backLabel = 'Back', rightSlot }) => {
  const insets = useTrustedControlSafeInsets();
  const horizontalPad = 16;

  return (
    <View
      testID="trusted-control-header"
      style={[
        styles.appHeaderWrap,
        {
          backgroundColor: theme.surface,
          borderBottomColor: theme.border,
          paddingTop: insets.top,
          paddingLeft: Math.max(horizontalPad, insets.left),
          paddingRight: Math.max(horizontalPad, insets.right),
        },
      ]}
    >
      <View style={styles.appHeaderInner}>
        <View style={[styles.rowGap10, styles.flex1]}>
          <TouchableOpacity
            onPress={onBack}
            style={[styles.headerSquareBtn, { backgroundColor: theme.surfaceMuted }]}
            accessibilityRole="button"
            accessibilityLabel={backLabel}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <AppIcon name="arrowLeft" size={16} color={theme.textPrimary} />
          </TouchableOpacity>
          <View style={styles.flex1}>
            <Text style={[styles.tScreenTitle, { color: theme.textPrimary }]} numberOfLines={1}>
              {title}
            </Text>
            {!!subtitle && (
              <Text
                style={[styles.tCaption, { color: theme.textMuted, marginTop: 2 }]}
                numberOfLines={1}
              >
                {subtitle}
              </Text>
            )}
          </View>
        </View>
        {rightSlot ? <View style={styles.rowGap8}>{rightSlot}</View> : null}
      </View>
    </View>
  );
};
