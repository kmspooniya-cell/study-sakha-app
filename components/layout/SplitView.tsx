import React from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { useResponsiveLayout } from '../../study-sakha-design-system-native/src/theme/tokens/dimensions';
import { useTheme } from '../../lib/theme';

export type SplitThreshold = 'medium' | 'expanded' | 'large';

export interface SplitViewProps {
  leftPane: React.ReactNode;
  rightPane: React.ReactNode;
  splitAt?: SplitThreshold;
  splitInLandscapeMedium?: boolean;
  leftWidth?: number;
  leftRatio?: number;
  minLeftWidth?: number;
  maxLeftWidth?: number;
  showDivider?: boolean;
  gap?: number;
  activePaneOnCompact?: 'left' | 'right';
  stackOnCompact?: boolean;
  style?: StyleProp<ViewStyle>;
  leftPaneStyle?: StyleProp<ViewStyle>;
  rightPaneStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Master-Detail and 2-Pane adaptive workspace primitive.
 * Keeps panes as flex containers so inner ScrollViews/FlatLists manage their own scrolling.
 */
export function SplitView({
  leftPane,
  rightPane,
  splitAt = 'expanded',
  splitInLandscapeMedium = false,
  leftWidth,
  leftRatio = 0.38,
  minLeftWidth = 280,
  maxLeftWidth = 440,
  showDivider = true,
  gap = 0,
  activePaneOnCompact = 'left',
  stackOnCompact = false,
  style,
  leftPaneStyle,
  rightPaneStyle,
  testID,
}: SplitViewProps) {
  const { isMedium, isExpanded, isLarge, isExpandedOrLarger, isTabletOrLarger, isLandscape } =
    useResponsiveLayout();
  const { colors } = useTheme();

  const meetsThreshold =
    splitAt === 'medium'
      ? isTabletOrLarger
      : splitAt === 'large'
        ? isLarge
        : isExpandedOrLarger;

  const shouldSplit =
    meetsThreshold || (splitInLandscapeMedium && isMedium && isLandscape);

  if (!shouldSplit) {
    if (stackOnCompact) {
      return (
        <View testID={testID} style={[{ flex: 1, gap }, style]}>
          <View style={[{ width: '100%' }, leftPaneStyle]}>{leftPane}</View>
          <View style={[{ flex: 1, width: '100%', minHeight: 0 }, rightPaneStyle]}>
            {rightPane}
          </View>
        </View>
      );
    }

    return (
      <View testID={testID} style={[{ flex: 1, minHeight: 0 }, style]}>
        {activePaneOnCompact === 'left' ? (
          <View style={[{ flex: 1, minHeight: 0 }, leftPaneStyle]}>{leftPane}</View>
        ) : (
          <View style={[{ flex: 1, minHeight: 0 }, rightPaneStyle]}>{rightPane}</View>
        )}
      </View>
    );
  }

  const clampedLeftWidth =
    leftWidth !== undefined
      ? Math.min(maxLeftWidth, Math.max(minLeftWidth, leftWidth))
      : undefined;

  const leftSizingStyle: ViewStyle =
    clampedLeftWidth !== undefined
      ? { width: clampedLeftWidth, flexShrink: 0 }
      : {
          flex: leftRatio,
          minWidth: minLeftWidth,
          maxWidth: maxLeftWidth,
        };

  const rightSizingStyle: ViewStyle =
    clampedLeftWidth !== undefined
      ? { flex: 1, minWidth: 0 }
      : { flex: Math.max(0.1, 1 - leftRatio), minWidth: 0 };

  return (
    <View
      testID={testID}
      style={[
        {
          flex: 1,
          flexDirection: 'row',
          minHeight: 0,
          gap: showDivider ? 0 : gap,
        },
        style,
      ]}
    >
      <View style={[{ minHeight: 0 }, leftSizingStyle, leftPaneStyle]}>
        {leftPane}
      </View>
      {showDivider ? (
        <View
          style={{
            width: 1,
            backgroundColor: colors.borderSubtle,
            marginHorizontal: gap > 0 ? gap / 2 : 0,
          }}
        />
      ) : null}
      <View style={[{ minHeight: 0 }, rightSizingStyle, rightPaneStyle]}>
        {rightPane}
      </View>
    </View>
  );
}
