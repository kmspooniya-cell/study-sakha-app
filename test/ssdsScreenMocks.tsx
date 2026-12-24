import React from 'react';
import { Pressable, Switch, Text, TextInput, useWindowDimensions, View } from 'react-native';
import {
  BREAKPOINTS,
  getResponsiveLayoutInfo,
} from '../study-sakha-design-system-native/src/theme/tokens/dimensions';

export { BREAKPOINTS, getResponsiveLayoutInfo };

export function useResponsiveLayout() {
  const { width, height } = useWindowDimensions();
  return getResponsiveLayoutInfo(width, height);
}

export const SSDSText = ({
  children,
  variant: _variant,
  color: _color,
  align: _align,
  ...props
}: React.ComponentProps<typeof Text> & { variant?: string; color?: string; align?: string }) => (
  <Text {...props}>{children}</Text>
);
export const SSDSSurface = ({ children, variant: _variant, ...props }: React.ComponentProps<typeof View> & { variant?: string }) => (
  <View {...props}>{children}</View>
);
export const SSDSCard = ({ children, compact: _compact, variant: _variant, ...props }: React.ComponentProps<typeof View> & { compact?: boolean; variant?: string }) => (
  <View {...props}>{children}</View>
);
export const SSDSButton = ({
  children,
  variant: _variant,
  size: _size,
  leadingIcon: _leadingIcon,
  trailingIcon: _trailingIcon,
  fullWidth: _fullWidth,
  loading: _loading,
  textStyle: _textStyle,
  ...props
}: React.ComponentProps<typeof Pressable> & {
  variant?: string;
  size?: string;
  leadingIcon?: unknown;
  trailingIcon?: unknown;
  fullWidth?: boolean;
  loading?: boolean;
  textStyle?: unknown;
}) => {
  const content = typeof children === 'function'
    ? children({ pressed: false })
    : <Text>{children}</Text>;

  return <Pressable {...props}>{content}</Pressable>;
};
export const SSDSIconButton = ({
  icon: _icon,
  label,
  variant: _variant,
  size: _size,
  ...props
}: React.ComponentProps<typeof Pressable> & {
  icon?: unknown;
  label: string;
  variant?: string;
  size?: string;
}) => (
  <Pressable {...props} accessibilityLabel={label} />
);
export const useSSDSTheme = () => ({
  tokens: {
    isDark: false,
    colors: {
      background: '#F7F8FA',
      surface: '#FFFFFF',
      surfaceSecondary: '#F9FAFC',
      surfaceTertiary: '#F1F4F8',
      border: '#E2E7EF',
      borderSelected: '#2B4C7E',
      divider: '#EAEFF5',
      textPrimary: '#111827',
      textSecondary: '#374151',
      textTertiary: '#6B7280',
      primary: '#2B4C7E',
      primaryLight: '#EBF1FA',
      secondary: '#2E6F6B',
      accent: '#B87314',
      success: '#1E7E4E',
      successBackground: '#EAF7F0',
      warning: '#B4690E',
      warningBackground: '#FEF6E7',
      info: '#1F639B',
      danger: '#C63636',
      dangerBackground: '#FDECEC',
    },
    radius: {
      xs: 6,
      sm: 10,
      md: 14,
      lg: 18,
      xl: 24,
      '2xl': 28,
      full: 999,
    },
    motion: {
      reducedMotion: true,
    },
    shadows: {
      elevation1: {},
      elevation2: {},
      elevation3: {},
    },
  },
});

const passthrough = ({ children, ...props }: React.ComponentProps<typeof View>) => (
  <View {...props}>{children}</View>
);
export const SSDSIcon = () => null;
export const SSDSAvatar = passthrough;
export const SSDSBadge = ({
  children,
  variant: _variant,
  size: _size,
  dot: _dot,
  ...props
}: React.ComponentProps<typeof View> & {
  variant?: string;
  size?: string;
  dot?: boolean;
}) => (
  <View {...props}><Text>{children}</Text></View>
);
export const SSDSConfirmationPattern = passthrough;
export const SSDSEmptyState = passthrough;
export const SSDSRow = passthrough;
export const SSDSStack = passthrough;
export const SSDSDivider = passthrough;
export const SSDSSegmentedControl = passthrough;
export const SSDSToast = passthrough;
export const SSDSProgressBar = passthrough;
export const SSDSSectionHeader = passthrough;
export const SSDSScreenHeader = ({
  title,
  subtitle,
  onBackPress,
  onBack,
  rightActions,
  safeTop: _safeTop,
  ...props
}: React.ComponentProps<typeof View> & {
  title: string;
  subtitle?: string;
  onBackPress?: () => void;
  onBack?: () => void;
  rightActions?: React.ReactNode;
  safeTop?: boolean;
}) => {
  const handleBack = onBackPress ?? onBack;
  return (
    <View {...props}>
      {handleBack ? (
        <Pressable onPress={handleBack} accessibilityRole="button" accessibilityLabel="Go back" />
      ) : null}
      <Text accessibilityRole="header">{title}</Text>
      {subtitle ? <Text>{subtitle}</Text> : null}
      {rightActions}
    </View>
  );
};
export const SSDSSwitch = ({
  value,
  onValueChange,
  disabled,
  label: _label,
  ...props
}: React.ComponentProps<typeof Switch> & { label?: string }) => (
  <Switch value={value} onValueChange={onValueChange} disabled={disabled} {...props} />
);
export const SSDSSearchInput = passthrough;
export const SSDSTextInput = ({
  label: _label,
  type: _type,
  helperText: _helperText,
  errorText: _errorText,
  successText: _successText,
  required: _required,
  disabled: _disabled,
  readOnly: _readOnly,
  rows: _rows,
  leadingIcon: _leadingIcon,
  trailingIcon: _trailingIcon,
  style: _style,
  inputStyle: _inputStyle,
  ...props
}: React.ComponentProps<typeof TextInput> & {
  label?: string;
  type?: string;
  helperText?: string;
  errorText?: string;
  successText?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  rows?: number;
  leadingIcon?: unknown;
  trailingIcon?: unknown;
  inputStyle?: unknown;
}) => <TextInput {...props} />;
