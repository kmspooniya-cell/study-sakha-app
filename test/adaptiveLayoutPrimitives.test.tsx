import React from 'react';
import { Dimensions, FlatList, StyleSheet, Text, View } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  AdaptiveModal,
  ResponsiveContainer,
  ResponsiveFlatList,
  ResponsiveGrid,
  SplitView,
} from '../components/layout';
import { ThemeProvider } from '../lib/theme';

jest.mock('@expo/vector-icons/Ionicons', () => ({ __esModule: true, default: () => null }));

function setViewport(width: number, height: number) {
  const originalWindow = Dimensions.get('window');
  const originalScreen = Dimensions.get('screen');
  act(() => {
    Dimensions.set({
      window: { ...originalWindow, width, height },
      screen: { ...originalScreen, width, height },
    });
  });
}

function withProviders(node: React.ReactElement, width = 390, height = 844) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width, height },
        insets: { top: 24, right: 0, bottom: 20, left: 0 },
      }}
    >
      <ThemeProvider mode="light" reduceMotion>
        {node}
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

describe('Adaptive Layout Primitives', () => {
  const originalWindow = Dimensions.get('window');
  const originalScreen = Dimensions.get('screen');

  afterEach(() => {
    act(() => {
      Dimensions.set({ window: originalWindow, screen: originalScreen });
    });
  });

  describe('ResponsiveContainer', () => {
    it('applies maxWidth presets and responsive padding across compact and expanded viewports', () => {
      setViewport(390, 844);
      const readingCompact = render(
        withProviders(
          <ResponsiveContainer testID="rc" variant="reading">
            <Text>Reading</Text>
          </ResponsiveContainer>,
          390,
          844,
        ),
      );
      const compactStyle = StyleSheet.flatten(readingCompact.getByTestId('rc').props.style);
      expect(compactStyle.maxWidth).toBe(720);
      expect(compactStyle.paddingLeft).toBe(16);
      expect(compactStyle.paddingRight).toBe(16);

      setViewport(1024, 768);
      const formExpanded = render(
        withProviders(
          <ResponsiveContainer testID="rc-form" variant="form">
            <Text>Form</Text>
          </ResponsiveContainer>,
          1024,
          768,
        ),
      );
      const formStyle = StyleSheet.flatten(formExpanded.getByTestId('rc-form').props.style);
      expect(formStyle.maxWidth).toBe(680);
      expect(formStyle.paddingLeft).toBe(28);

      const wideExpanded = render(
        withProviders(
          <ResponsiveContainer testID="rc-wide" variant="wide">
            <Text>Wide</Text>
          </ResponsiveContainer>,
          1024,
          768,
        ),
      );
      expect(StyleSheet.flatten(wideExpanded.getByTestId('rc-wide').props.style).maxWidth).toBe(1240);
    });
  });

  describe('SplitView', () => {
    it('shows only activePaneOnCompact on 390dp unless stackOnCompact is true', () => {
      setViewport(390, 844);
      const single = render(
        withProviders(
          <SplitView
            testID="split-single"
            leftPane={<Text>Master</Text>}
            rightPane={<Text>Detail</Text>}
            activePaneOnCompact="left"
          />,
          390,
          844,
        ),
      );
      expect(single.getByText('Master')).toBeTruthy();
      expect(single.queryByText('Detail')).toBeNull();

      const stacked = render(
        withProviders(
          <SplitView
            testID="split-stack"
            leftPane={<Text>Top</Text>}
            rightPane={<Text>Bottom</Text>}
            stackOnCompact
          />,
          390,
          844,
        ),
      );
      expect(stacked.getByText('Top')).toBeTruthy();
      expect(stacked.getByText('Bottom')).toBeTruthy();
      expect(StyleSheet.flatten(stacked.getByTestId('split-stack').props.style).flexDirection).not.toBe('row');
    });

    it('renders both panes side-by-side with divider on 1024dp expanded viewport', () => {
      setViewport(1024, 768);
      const view = render(
        withProviders(
          <SplitView
            testID="split-expanded"
            leftPane={<Text>Left Pane</Text>}
            rightPane={<Text>Right Pane</Text>}
          />,
          1024,
          768,
        ),
      );
      expect(view.getByText('Left Pane')).toBeTruthy();
      expect(view.getByText('Right Pane')).toBeTruthy();
      expect(StyleSheet.flatten(view.getByTestId('split-expanded').props.style).flexDirection).toBe('row');
    });
  });

  describe('ResponsiveGrid and ResponsiveFlatList', () => {
    it.each([
      [390, 1],
      [720, 2],
      [1024, 3],
      [1280, 4],
    ])('switches ResponsiveFlatList numColumns at %idp to %i columns', (width, expectedCols) => {
      setViewport(width, 900);
      const view = render(
        withProviders(
          <ResponsiveFlatList
            data={['A', 'B', 'C', 'D']}
            keyExtractor={(item) => item}
            renderItem={({ item }) => <Text>{item}</Text>}
          />,
          width,
          900,
        ),
      );
      const flatList = view.UNSAFE_getByType(FlatList);
      expect(flatList.props.numColumns).toBe(expectedCols);
    });

    it('renders ResponsiveGrid with balanced rows', () => {
      setViewport(720, 900);
      const view = render(
        withProviders(
          <ResponsiveGrid
            testID="grid"
            items={['One', 'Two', 'Three']}
            renderItem={(item) => <Text>{item}</Text>}
          />,
          720,
          900,
        ),
      );
      expect(view.getByText('One')).toBeTruthy();
      expect(view.getByText('Two')).toBeTruthy();
      expect(view.getByText('Three')).toBeTruthy();
    });
  });

  describe('AdaptiveModal', () => {
    it('renders bottom-anchored sheet on compact (390dp)', () => {
      setViewport(390, 844);
      const view = render(
        withProviders(
          <AdaptiveModal visible onClose={() => undefined} title="Filter" testID="adaptive-modal">
            <Text>Body</Text>
          </AdaptiveModal>,
          390,
          844,
        ),
      );
      const cardStyle = StyleSheet.flatten(view.getByTestId('adaptive-modal').props.style);
      expect(cardStyle.borderTopLeftRadius).toBe(24);
      expect(cardStyle.borderRadius).toBeUndefined();
    });

    it('renders centered dialog with maxWidth on tablet (900dp)', () => {
      setViewport(900, 1200);
      const view = render(
        withProviders(
          <AdaptiveModal visible onClose={() => undefined} title="Details" size="md" testID="adaptive-modal">
            <Text>Body</Text>
          </AdaptiveModal>,
          900,
          1200,
        ),
      );
      const cardStyle = StyleSheet.flatten(view.getByTestId('adaptive-modal').props.style);
      expect(cardStyle.maxWidth).toBe(520);
      expect(cardStyle.borderRadius).toBe(24);
    });

    it('renders right-docked sideSheet on tablet when tabletPresentation="sideSheet"', () => {
      setViewport(900, 1200);
      const view = render(
        withProviders(
          <AdaptiveModal
            visible
            onClose={() => undefined}
            title="Palette"
            tabletPresentation="sideSheet"
            testID="adaptive-side"
          >
            <Text>Questions</Text>
          </AdaptiveModal>,
          900,
          1200,
        ),
      );
      const cardStyle = StyleSheet.flatten(view.getByTestId('adaptive-side').props.style);
      expect(cardStyle.width).toBe(405);
      expect(cardStyle.height).toBe('100%');
    });

    it('clamps maxHeight on short viewports (800x420)', () => {
      setViewport(800, 420);
      const view = render(
        withProviders(
          <AdaptiveModal visible onClose={() => undefined} title="Short" testID="adaptive-short">
            <Text>Body</Text>
          </AdaptiveModal>,
          800,
          420,
        ),
      );
      const cardStyle = StyleSheet.flatten(view.getByTestId('adaptive-short').props.style);
      expect(cardStyle.maxHeight).toBeLessThanOrEqual(Math.round(420 * 0.92));
    });
  });
});
