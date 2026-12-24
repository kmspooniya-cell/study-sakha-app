import React from 'react';
import {
  FlatList,
  type FlatListProps,
  type ListRenderItemInfo,
  type StyleProp,
  View,
  type ViewStyle,
} from 'react-native';
import { type SizeClass, useResponsiveLayout } from '../../study-sakha-design-system-native/src/theme/tokens/dimensions';

export interface ResponsiveColumnsConfig {
  compact?: number;
  medium?: number;
  expanded?: number;
  large?: number;
}

const DEFAULT_COLUMNS: Required<ResponsiveColumnsConfig> = {
  compact: 1,
  medium: 2,
  expanded: 3,
  large: 4,
};

export function resolveResponsiveColumns(
  sizeClass: SizeClass,
  columns?: ResponsiveColumnsConfig,
): number {
  const merged = { ...DEFAULT_COLUMNS, ...columns };
  return Math.max(1, merged[sizeClass]);
}

export interface ResponsiveGridProps<T> {
  items: readonly T[];
  columns?: ResponsiveColumnsConfig;
  gap?: number;
  renderItem: (item: T, index: number) => React.ReactNode;
  keyExtractor?: (item: T, index: number) => string;
  style?: StyleProp<ViewStyle>;
  rowStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Balanced multi-column grid for finite collections inside ScrollViews or Bento sections.
 * Pads partial trailing rows with flex spacers so cards never stretch to 100% width.
 */
export function ResponsiveGrid<T>({
  items,
  columns,
  gap,
  renderItem,
  keyExtractor,
  style,
  rowStyle,
  testID,
}: ResponsiveGridProps<T>) {
  const { sizeClass, gutter } = useResponsiveLayout();
  const numCols = resolveResponsiveColumns(sizeClass, columns);
  const resolvedGap = gap ?? gutter;

  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += numCols) {
    rows.push(items.slice(i, i + numCols));
  }

  return (
    <View testID={testID} style={[{ gap: resolvedGap }, style]}>
      {rows.map((rowItems, rowIndex) => {
        const emptySlots = Math.max(0, numCols - rowItems.length);
        return (
          <View
            key={`row-${rowIndex}`}
            style={[{ flexDirection: 'row', gap: resolvedGap }, rowStyle]}
          >
            {rowItems.map((item, colIndex) => {
              const globalIndex = rowIndex * numCols + colIndex;
              const itemKey = keyExtractor
                ? keyExtractor(item, globalIndex)
                : `cell-${globalIndex}`;
              return (
                <View key={itemKey} style={{ flex: 1, minWidth: 0 }}>
                  {renderItem(item, globalIndex)}
                </View>
              );
            })}
            {Array.from({ length: emptySlots }).map((_, spacerIndex) => (
              <View
                key={`spacer-${rowIndex}-${spacerIndex}`}
                style={{ flex: 1, minWidth: 0 }}
              />
            ))}
          </View>
        );
      })}
    </View>
  );
}

export interface ResponsiveFlatListProps<T> extends Omit<FlatListProps<T>, 'numColumns'> {
  columns?: ResponsiveColumnsConfig;
  gap?: number;
}

/**
 * Adaptive FlatList wrapper that switches numColumns cleanly by sizeClass
 * with a dynamic key to prevent React Native's runtime numColumns change crash.
 */
export function ResponsiveFlatList<T>({
  columns,
  gap,
  renderItem,
  contentContainerStyle,
  columnWrapperStyle,
  ...rest
}: ResponsiveFlatListProps<T>) {
  const { sizeClass, gutter } = useResponsiveLayout();
  const numColumns = resolveResponsiveColumns(sizeClass, columns);
  const resolvedGap = gap ?? gutter;

  const wrappedRenderItem = renderItem
    ? (info: ListRenderItemInfo<T>) => (
        <View style={{ flex: 1, minWidth: 0 }}>{renderItem(info)}</View>
      )
    : undefined;

  return (
    <FlatList
      {...rest}
      key={`responsive-grid-cols-${numColumns}`}
      numColumns={numColumns}
      renderItem={wrappedRenderItem}
      contentContainerStyle={[{ gap: resolvedGap }, contentContainerStyle]}
      columnWrapperStyle={
        numColumns > 1 ? [{ gap: resolvedGap }, columnWrapperStyle] : undefined
      }
    />
  );
}
