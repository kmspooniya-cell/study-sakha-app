import React, { useContext } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useResponsiveLayout } from '../../study-sakha-design-system-native/src/theme/tokens/dimensions';

const ZERO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
const HAS_SAFE_AREA_CONTEXT = Boolean(SafeAreaInsetsContext && typeof SafeAreaInsetsContext === 'object');

export type ResponsiveContainerVariant =
  | 'form'
  | 'reading'
  | 'narrow'
  | 'standard'
  | 'wide'
  | 'full';

const VARIANT_MAX_WIDTH: Record<ResponsiveContainerVariant, number | undefined> = {
  form: 680,
  reading: 720,
  narrow: 840,
  standard: 1080,
  wide: 1240,
  full: undefined,
};

export interface ResponsiveContainerProps {
  children: React.ReactNode;
  variant?: ResponsiveContainerVariant;
  maxWidth?: number;
  padded?: boolean;
  applyHorizontalSafeArea?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Reusable centered, max-width-constrained container powered by useResponsiveLayout().
 */
export function ResponsiveContainer({
  children,
  variant = 'standard',
  maxWidth,
  padded = true,
  applyHorizontalSafeArea = false,
  style,
  contentStyle,
  testID,
}: ResponsiveContainerProps) {
  const { contentPadding } = useResponsiveLayout();
  const insets = HAS_SAFE_AREA_CONTEXT
    ? (useContext(SafeAreaInsetsContext) ?? ZERO_INSETS)
    : useSafeAreaInsets();
  const resolvedMaxWidth = maxWidth ?? VARIANT_MAX_WIDTH[variant];
  const basePad = padded ? contentPadding : 0;
  const paddingLeft = applyHorizontalSafeArea ? Math.max(basePad, insets.left) : basePad;
  const paddingRight = applyHorizontalSafeArea ? Math.max(basePad, insets.right) : basePad;

  return (
    <View style={[{ width: '100%' }, style]}>
      <View
        testID={testID}
        style={[
          {
            width: '100%',
            alignSelf: 'center',
            ...(resolvedMaxWidth !== undefined ? { maxWidth: resolvedMaxWidth } : {}),
            paddingLeft,
            paddingRight,
          },
          contentStyle,
        ]}
      >
        {children}
      </View>
    </View>
  );
}
