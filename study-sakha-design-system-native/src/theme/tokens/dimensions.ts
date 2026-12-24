/**
 * Study Sakha Design System (SSDS v1.0)
 * File: src/theme/tokens/dimensions.ts
 * Target: Expo SDK 57 / React Native 0.86.3 / TypeScript
 */

import { useWindowDimensions } from 'react-native';

export const DIMENSIONS = {
  screenHeaderHeight: 56,
  bottomNavigationHeight: 64,
  buttonHeightSmall: 34,
  buttonHeightMedium: 42,
  buttonHeightLarge: 50,
  inputHeight: 44,
  iconSize: 20,
  avatarSize: 40,
  touchTargetSize: 44,
  cardMinHeight: 72,
  contentMaxWidth: 1120,
  modalMaxWidth: 480,
} as const;

export type DimensionTokens = typeof DIMENSIONS;

export const BREAKPOINTS = {
  compactMax: 600,
  mediumMax: 840,
  expandedMax: 1200,
} as const;

export type SizeClass = 'compact' | 'medium' | 'expanded' | 'large';
export type DeviceBreakpoint = 'smallPhone' | 'phone' | 'largePhone' | 'tablet' | 'desktop';

export interface ResponsiveLayoutInfo {
  width: number;
  height: number;
  sizeClass: SizeClass;
  isCompact: boolean;
  isMedium: boolean;
  isExpanded: boolean;
  isLarge: boolean;
  isTabletOrLarger: boolean;
  isExpandedOrLarger: boolean;
  isLandscape: boolean;
  isShortViewport: boolean;
  gridColumns: 1 | 2 | 3 | 4;
  contentPadding: 16 | 24 | 28 | 32;
  gutter: 12 | 16 | 20 | 24;
  /** @deprecated Prefer sizeClass / isCompact / isTabletOrLarger / isLarge */
  breakpoint: DeviceBreakpoint;
  /** @deprecated Prefer gridColumns */
  columns: number;
}

export function getResponsiveLayoutInfo(width: number, height: number): ResponsiveLayoutInfo {
  const isLandscape = width > height;
  const isShortViewport = height < 520;

  let sizeClass: SizeClass = 'compact';
  if (width < BREAKPOINTS.compactMax) {
    sizeClass = 'compact';
  } else if (width < BREAKPOINTS.mediumMax) {
    sizeClass = 'medium';
  } else if (width < BREAKPOINTS.expandedMax) {
    sizeClass = 'expanded';
  } else {
    sizeClass = 'large';
  }

  const isCompact = sizeClass === 'compact';
  const isMedium = sizeClass === 'medium';
  const isExpanded = sizeClass === 'expanded';
  const isLarge = sizeClass === 'large';
  const isTabletOrLarger = width >= BREAKPOINTS.compactMax;
  const isExpandedOrLarger = width >= BREAKPOINTS.mediumMax;

  const gridColumns: 1 | 2 | 3 | 4 = isLarge ? 4 : isExpanded ? 3 : isMedium ? 2 : 1;
  const contentPadding: 16 | 24 | 28 | 32 = isLarge ? 32 : isExpanded ? 28 : isMedium ? 24 : 16;
  const gutter: 12 | 16 | 20 | 24 = isLarge ? 24 : isExpanded ? 20 : isMedium ? 16 : 12;

  let breakpoint: DeviceBreakpoint = 'phone';
  if (width < 375) {
    breakpoint = 'smallPhone';
  } else if (width < 415) {
    breakpoint = 'phone';
  } else if (width < BREAKPOINTS.compactMax) {
    breakpoint = 'largePhone';
  } else if (width < BREAKPOINTS.expandedMax) {
    breakpoint = 'tablet';
  } else {
    breakpoint = 'desktop';
  }

  return {
    width,
    height,
    sizeClass,
    isCompact,
    isMedium,
    isExpanded,
    isLarge,
    isTabletOrLarger,
    isExpandedOrLarger,
    isLandscape,
    isShortViewport,
    gridColumns,
    contentPadding,
    gutter,
    breakpoint,
    columns: gridColumns,
  };
}

export function useResponsiveLayout(): ResponsiveLayoutInfo {
  const { width, height } = useWindowDimensions();
  return getResponsiveLayoutInfo(width, height);
}
