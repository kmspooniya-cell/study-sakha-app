import './mocks/native';
import React from 'react';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render } from '@testing-library/react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Modal, processColor, StyleSheet } from 'react-native';
import Svg from 'react-native-svg';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('@shopify/react-native-skia', () => {
  const { View } = require('react-native');
  return {
    BlendMode: { SrcOver: 0, Plus: 1, DstOut: 2, SrcATop: 3, Multiply: 4, Screen: 5, Overlay: 6, Lighten: 7 },
    TileMode: { Clamp: 0, Repeat: 1, Mirror: 2, Decal: 3 },
    StrokeCap: { Butt: 0, Round: 1, Square: 2 },
    StrokeJoin: { Miter: 0, Round: 1, Bevel: 2 },
    PaintStyle: { Fill: 0, Stroke: 1 },
    BlurMask: View,
    Canvas: View,
    Circle: View,
    Path: View,
    Picture: View,
    Skia: {
      Path: { Make: () => ({ addArc: jest.fn() }) },
      XYWHRect: jest.fn(),
    },
  };
});
jest.mock('expo-blur', () => {
  const { View } = require('react-native');
  return { BlurTargetView: View, BlurView: View };
});
jest.mock('../hooks/useProceduralPicture', () => ({
  useProceduralPicture: () => null,
}));

import GeminiFocusTimer, { resolveFocusTimerOwlMood } from '../components/GeminiFocusTimer';
import { HOMEPAGE_THEMES } from '../components/HomepageStudyOrbit';
import { StoreProvider } from '../lib/store';
import { ThemeProvider } from '../lib/theme';
import { themeById } from '../themes';

const SAFE_AREA_METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 24, left: 0, right: 0, bottom: 24 },
};

function renderTimer(
  overrides: Partial<React.ComponentProps<typeof GeminiFocusTimer>> = {},
  mode: 'light' | 'dark' = 'dark',
) {
  const props: React.ComponentProps<typeof GeminiFocusTimer> = {
    timer: {
      totalSeconds: 1500,
      remainingSeconds: 1500,
      running: true,
      isBreak: false,
      sessionLabel: '25-minute Focus',
      modeLabel: 'TIMER',
    },
    subject: 'Polity',
    groupName: 'Group',
    onPause: jest.fn(),
    onStop: jest.fn(),
    onBreak: jest.fn(),
    onReset: jest.fn(),
    onGroupPress: jest.fn(),
    onMusicPress: jest.fn(),
    blockedAppsCount: 5,
    onManageBlockedApps: jest.fn(),
    ...overrides,
  };

  const view = render(
    <SafeAreaProvider initialMetrics={SAFE_AREA_METRICS}>
      <StoreProvider>
        <ThemeProvider mode={mode}>
          <GeminiFocusTimer {...props} />
        </ThemeProvider>
      </StoreProvider>
    </SafeAreaProvider>,
  );

  return { view, props };
}

describe('Focus & Visual Settings tabbed bottom sheet', () => {
  beforeEach(async () => {
    jest.useFakeTimers();
    await AsyncStorage.clear();
  });

  it('uses the Gemini circular timer while preserving production controls and actions', async () => {
    const onNavigateApp = jest.fn();
    const { view, props } = renderTimer({ onNavigateApp });

    expect(view.getByText('25:00')).toBeTruthy();
    expect(view.getByLabelText('Focus Centre Owl and lantern — tap to interact')).toBeTruthy();
    expect(view.getByText('Take a break')).toBeTruthy();
    expect(StyleSheet.flatten(view.getByTestId('focus-timer-break-button').props.style).backgroundColor)
      .toBe(themeById.gemini.pill);
    expect(StyleSheet.flatten(view.getByText('Take a break').props.style).color).toBe('#FFFFFF');
    expect(view.queryByText('Ready to Study')).toBeNull();
    expect(view.queryByText('Start Focus')).toBeNull();
    expect(view.queryByText('Pomodoro 25m')).toBeNull();
    expect(view.queryByLabelText('Reset timer')).toBeNull();

    fireEvent.press(view.getByLabelText('Select study group'));
    fireEvent.press(view.getByLabelText('Minimize Focus Centre'));
    fireEvent.press(view.getByText('Take a break'));
    fireEvent.press(view.getByText('Stop Focus'));
    fireEvent.press(view.getByText('Pause'));

    expect(props.onGroupPress).toHaveBeenCalledTimes(1);
    expect(onNavigateApp).toHaveBeenCalledTimes(1);
    expect(props.onBreak).toHaveBeenCalledTimes(1);
    expect(props.onStop).toHaveBeenCalledTimes(1);
    expect(props.onPause).toHaveBeenCalledTimes(1);
  });

  it('renders the prototype light-theme timer variant', () => {
    const { view } = renderTimer({}, 'light');

    expect(view.getByText('25:00')).toBeTruthy();
    expect(view.getByText('Take a break')).toBeTruthy();
    expect(StyleSheet.flatten(view.getByTestId('focus-timer-break-button').props.style))
      .toMatchObject({
        backgroundColor: 'rgba(255,255,255,0.88)',
        borderColor: '#E2E7EF',
        paddingHorizontal: 14,
        paddingVertical: 5,
      });
    expect(StyleSheet.flatten(view.getByText('Take a break').props.style))
      .toMatchObject({ color: '#1F2937', fontSize: 11 });
    expect(view.getByLabelText('Focus Centre Owl and lantern — tap to interact')).toBeTruthy();
  });

  it('keeps the larger timer visuals inside the same circle and smoothly colors its progress ring', () => {
    const { view } = renderTimer({
      timer: {
        totalSeconds: 1500,
        remainingSeconds: 750,
        running: true,
        isBreak: false,
        sessionLabel: '25-minute Focus',
        modeLabel: 'TIMER',
      },
    }, 'light');

    expect(StyleSheet.flatten(view.getByTestId('focus-timer-progress-ring-container').props.style))
      .toMatchObject({ width: 254, height: 254 });
    expect(StyleSheet.flatten(view.getByTestId('focus-timer-circle-surface').props.style))
      .toMatchObject({ width: 228, height: 228 });
    const svgSizes = view.UNSAFE_getAllByType(Svg).map(({ props }) => [props.width, props.height]);
    expect(svgSizes).toContainEqual([72, 72]);
    expect(svgSizes).toContainEqual([15, 25]);
    expect(StyleSheet.flatten(view.getByText('12:30').props.style).fontSize).toBe(36);
    expect(view.getByTestId('focus-timer-progress-ring-track').props.stroke)
      .toMatchObject({ payload: processColor(HOMEPAGE_THEMES.light.border) });
    expect(view.getByTestId('focus-timer-progress-ring-value').props.stroke)
      .not.toMatchObject({ payload: processColor(HOMEPAGE_THEMES.light.primary) });
    expect(view.getByTestId('focus-timer-progress-ring-value').props.strokeWidth).toBe(3.5);
    expect(view.getByTestId('focus-timer-progress-ring-value').props.strokeDashoffset)
      .toBeCloseTo(Math.PI * 2 * ((254 - 3.5) / 2) / 2);
  });

  it('moves smoothly through theme-aware warning colors and completes with the success color', () => {
    const colorAt = (remainingSeconds: number) => {
      const { view } = renderTimer({
        timer: {
          totalSeconds: 1500,
          remainingSeconds,
          running: true,
          isBreak: false,
          sessionLabel: '25-minute Focus',
          modeLabel: 'TIMER',
        },
      }, 'light');
      const color = view.getByTestId('focus-timer-progress-ring-value').props.stroke;
      view.unmount();
      return color;
    };

    expect(colorAt(1500)).toMatchObject({ payload: processColor(HOMEPAGE_THEMES.light.primary) });
    expect(colorAt(375)).toMatchObject({ payload: processColor(HOMEPAGE_THEMES.light.warning) });
    expect(colorAt(75)).toMatchObject({ payload: processColor(HOMEPAGE_THEMES.light.danger) });
    expect(colorAt(0)).toMatchObject({ payload: processColor(HOMEPAGE_THEMES.light.success) });
  });

  it('uses the Gemini background and circle surfaces by default in both app themes', () => {
    const light = renderTimer({}, 'light');
    expect(StyleSheet.flatten(light.view.getByTestId('gemini-focus-background').props.style).backgroundColor)
      .toBe(HOMEPAGE_THEMES.light.bg);
    expect(StyleSheet.flatten(light.view.getByTestId('focus-timer-circle-frosted-surface').props.style).backgroundColor)
      .toBe('rgba(255, 255, 255, 0.76)');
    expect(light.view.getByTestId('focus-timer-circle-blur').props.intensity).toBe(32);
    fireEvent.press(light.view.getByLabelText('Options'));
    expect(light.view.getByTestId('focus-theme-option-gemini').props.accessibilityState)
      .toEqual({ selected: true });
    light.view.unmount();

    const dark = renderTimer({}, 'dark');
    expect(StyleSheet.flatten(dark.view.getByTestId('gemini-focus-background').props.style).backgroundColor)
      .toBe(HOMEPAGE_THEMES.dark.bg);
    expect(StyleSheet.flatten(dark.view.getByTestId('focus-timer-circle-frosted-surface').props.style).backgroundColor)
      .toBe('rgba(23, 32, 46, 0.76)');
  });

  it('adapts controls only for the Gemini theme and keeps other themes dark', () => {
    const { view } = renderTimer({
      onNavigateApp: jest.fn(),
    }, 'light');
    const lightControl = (testId: string) => StyleSheet.flatten(view.getByTestId(testId).props.style);

    expect(lightControl('focus-stop-button').backgroundColor).toBe('#FDECEC');
    expect(lightControl('focus-pause-button').backgroundColor).toBe('rgba(255,255,255,0.88)');
    expect(StyleSheet.flatten(view.getByText('Group').props.style).color).toBe('#1F2937');
    expect(view.getByLabelText('Select study group').findByType(Ionicons).props.color).toBe('#2B4C7E');
    expect(view.getByLabelText('Options').findByType(Ionicons).props.color).toBe('#2B4C7E');
    expect(StyleSheet.flatten(view.getByText('Stop Focus').props.style).color).toBe('#B42318');
    expect(StyleSheet.flatten(view.getByText('Pause').props.style).color).toBe('#1F2937');

    fireEvent.press(view.getByLabelText('Options'));
    fireEvent.press(view.getByTestId('focus-theme-option-obsidian'));
    act(() => {
      jest.runAllTimers();
    });

    expect(lightControl('focus-stop-button').backgroundColor).toBe(themeById.obsidian.stopBackground);
    expect(lightControl('focus-pause-button').backgroundColor).toBe(themeById.obsidian.pauseBackground);
    expect(StyleSheet.flatten(view.getByText('Group').props.style).color).toBe('#FFFFFF');
    expect(view.getByLabelText('Select study group').findByType(Ionicons).props.color).toBe('#FFFFFF');
    expect(StyleSheet.flatten(view.getByText('Stop Focus').props.style).color).toBe(themeById.obsidian.stopText);
    expect(StyleSheet.flatten(view.getByTestId('focus-timer-break-button').props.style).backgroundColor)
      .toBe(themeById.obsidian.pill);
    expect(StyleSheet.flatten(view.getByText('Take a break').props.style).color).toBe('#FFFFFF');
  });

  it('uses the selected translucent pill styling on colorful focus backgrounds', () => {
    const { view } = renderTimer({}, 'light');

    fireEvent.press(view.getByLabelText('Options'));
    fireEvent.press(view.getByTestId('focus-theme-option-neon-tropical-geometry'));
    act(() => {
      jest.runAllTimers();
    });

    expect(StyleSheet.flatten(view.getByTestId('focus-timer-break-button').props.style).backgroundColor)
      .toBe(themeById['neon-tropical-geometry'].pill);
    expect(StyleSheet.flatten(view.getByTestId('focus-timer-break-button').props.style).borderColor)
      .toBe(themeById['neon-tropical-geometry'].pillBorder);
    expect(StyleSheet.flatten(view.getByText('Take a break').props.style).color).toBe('#FFFFFF');
    expect(view.getByTestId('focus-timer-progress-ring-track').props.stroke)
      .toMatchObject({ payload: processColor(themeById['neon-tropical-geometry'].ringTrack) });
    expect(view.getByTestId('focus-timer-progress-ring-value').props.stroke)
      .toMatchObject({ payload: processColor(themeById['neon-tropical-geometry'].ringProgress) });
  });

  it('matches Gemini Owl motion to idle, active focus, pause, break, and curiosity states', () => {
    expect(resolveFocusTimerOwlMood({ running: false, isBreak: false }, false)).toBe('IDLE');
    expect(resolveFocusTimerOwlMood({ running: true, isBreak: false }, false)).toBe('FOCUS');
    expect(resolveFocusTimerOwlMood({ running: true, isBreak: true }, false)).toBe('IDLE');
    expect(resolveFocusTimerOwlMood({ running: true, isBreak: false }, true)).toBe('CURIOUS');
  });

  it('defaults to Theme tab, renders horizontal single-row tabs, and shows only active tab content', async () => {
    const { view } = renderTimer();
    await act(async () => {});

    fireEvent.press(view.getByLabelText('Options'));

    expect(view.getByText('Focus & Visual Settings')).toBeTruthy();

    const tabBar = view.getByTestId('focus-settings-tab-bar');
    expect(tabBar.props.horizontal).toBe(true);
    expect(tabBar.props.showsHorizontalScrollIndicator).toBe(false);

    // Theme tab is selected by default
    expect(view.getByTestId('focus-settings-tab-theme').props.accessibilityState).toEqual({ selected: true });
    expect(view.getByTestId('focus-settings-tab-audio').props.accessibilityState).toEqual({ selected: false });
    expect(view.getByTestId('focus-settings-panel-theme')).toBeTruthy();
    expect(view.queryByTestId('focus-settings-panel-audio')).toBeNull();
    expect(view.queryByTestId('focus-settings-panel-visual')).toBeNull();
    expect(view.queryByTestId('focus-settings-panel-timer')).toBeNull();
    expect(view.queryByTestId('focus-settings-panel-apps')).toBeNull();

    // Every registered theme is preserved
    for (const def of Object.values(themeById)) {
      expect(view.getByText(def.name)).toBeTruthy();
    }
  });

  it('switches across all 5 tabs without closing the sheet and keeps vertical scroll isolated', async () => {
    const { view } = renderTimer();
    await act(async () => {});

    fireEvent.press(view.getByLabelText('Options'));

    const contentScroll = view.getByTestId('focus-settings-content-scroll');
    expect(contentScroll.props.nestedScrollEnabled).toBe(true);

    // Audio tab
    fireEvent.press(view.getByTestId('focus-settings-tab-audio'));
    expect(view.getByTestId('focus-settings-tab-audio').props.accessibilityState).toEqual({ selected: true });
    expect(view.getByTestId('focus-settings-panel-audio')).toBeTruthy();
    expect(view.getByText('Music')).toBeTruthy();
    expect(view.getByText('Choose')).toBeTruthy();
    expect(view.queryByTestId('focus-settings-panel-theme')).toBeNull();

    // Visual tab
    fireEvent.press(view.getByTestId('focus-settings-tab-visual'));
    expect(view.getByTestId('focus-settings-tab-visual').props.accessibilityState).toEqual({ selected: true });
    expect(view.getByTestId('focus-settings-panel-visual')).toBeTruthy();
    expect(view.getByText('Living Atmosphere')).toBeTruthy();
    expect(view.queryByTestId('focus-settings-panel-audio')).toBeNull();

    // Timer tab
    fireEvent.press(view.getByTestId('focus-settings-tab-timer'));
    expect(view.getByTestId('focus-settings-tab-timer').props.accessibilityState).toEqual({ selected: true });
    expect(view.getByTestId('focus-settings-panel-timer')).toBeTruthy();
    expect(view.getByText('Reset Timer to 25:00')).toBeTruthy();
    expect(view.queryByTestId('focus-settings-panel-visual')).toBeNull();

    // Apps tab
    fireEvent.press(view.getByTestId('focus-settings-tab-apps'));
    expect(view.getByTestId('focus-settings-tab-apps').props.accessibilityState).toEqual({ selected: true });
    expect(view.getByTestId('focus-settings-panel-apps')).toBeTruthy();
    expect(view.getByText('Blocked Apps (5)')).toBeTruthy();
    expect(view.getByText('Manage')).toBeTruthy();
    expect(view.queryByTestId('focus-settings-panel-timer')).toBeNull();
  });

  it('persists theme selection and Living Atmosphere toggle after closing and reopening', async () => {
    const { view } = renderTimer();
    await act(async () => {});

    fireEvent.press(view.getByLabelText('Options'));

    // Select Enchanted Garden
    fireEvent.press(view.getByTestId('focus-theme-option-enchanted-garden'));
    act(() => {
      jest.runAllTimers();
    });
    expect(view.getByTestId('focus-theme-option-enchanted-garden').props.accessibilityState).toEqual({ selected: true });
    expect(view.getByTestId('focus-theme-option-obsidian').props.accessibilityState).toEqual({ selected: false });
    expect(StyleSheet.flatten(view.getByTestId('focus-timer-circle-frosted-surface').props.style).backgroundColor)
      .toBe('rgba(6, 9, 26, 0.2592)');

    // Switch to Visual and toggle Living Atmosphere off
    fireEvent.press(view.getByTestId('focus-settings-tab-visual'));
    const motionSwitch = view.getByLabelText('Living Atmosphere');
    expect(motionSwitch.props.value).toBe(true);
    fireEvent(motionSwitch, 'valueChange', false);
    expect(view.getByLabelText('Living Atmosphere').props.value).toBe(false);

    // Close sheet via close button
    fireEvent.press(view.getByLabelText('Close settings'));
    expect(view.queryByText('Focus & Visual Settings')).toBeNull();

    // Reopen sheet: defaults back to Theme tab, but settings persist
    fireEvent.press(view.getByLabelText('Options'));
    expect(view.getByTestId('focus-settings-tab-theme').props.accessibilityState).toEqual({ selected: true });
    expect(view.getByTestId('focus-theme-option-enchanted-garden').props.accessibilityState).toEqual({ selected: true });

    fireEvent.press(view.getByTestId('focus-settings-tab-visual'));
    expect(view.getByLabelText('Living Atmosphere').props.value).toBe(false);
  });

  it('wires Audio, Timer reset, Blocked Apps Manage, and Android Back dismissal correctly', async () => {
    const onMusicPress = jest.fn();
    const onReset = jest.fn();
    const onManageBlockedApps = jest.fn();

    const { view } = renderTimer({ onMusicPress, onReset, onManageBlockedApps });
    await act(async () => {});

    fireEvent.press(view.getByLabelText('Options'));

    // Audio -> Music Choose
    fireEvent.press(view.getByTestId('focus-settings-tab-audio'));
    fireEvent.press(view.getByText('Music'));
    expect(onMusicPress).toHaveBeenCalledTimes(1);

    // Apps -> Blocked Apps Manage
    fireEvent.press(view.getByTestId('focus-settings-tab-apps'));
    fireEvent.press(view.getByText('Blocked Apps (5)'));
    expect(onManageBlockedApps).toHaveBeenCalledTimes(1);

    // Timer -> Reset Timer to 25:00 (closes sheet & calls onReset)
    fireEvent.press(view.getByTestId('focus-settings-tab-timer'));
    fireEvent.press(view.getByText('Reset Timer to 25:00'));
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(view.queryByText('Focus & Visual Settings')).toBeNull();

    // Reopen and test Android Back (onRequestClose)
    fireEvent.press(view.getByLabelText('Options'));
    expect(view.getByText('Focus & Visual Settings')).toBeTruthy();
    const modal = view.UNSAFE_getByType(Modal);
    act(() => {
      modal.props.onRequestClose();
    });
    expect(view.queryByText('Focus & Visual Settings')).toBeNull();
  });

  it('keeps popup height and bottom position fixed across all 5 categories', async () => {
    const { view } = renderTimer();
    await act(async () => {});

    fireEvent.press(view.getByLabelText('Options'));

    const flattenStyle = (styleProp: unknown) => {
      const list = Array.isArray(styleProp) ? styleProp : [styleProp];
      return Object.assign({}, ...list.filter(Boolean));
    };

    const initialSheetStyle = flattenStyle(view.getByTestId('focus-settings-sheet').props.style);
    expect(typeof initialSheetStyle.height).toBe('number');
    expect(initialSheetStyle.height).toBeGreaterThanOrEqual(280);

    const scrollStyle = flattenStyle(view.getByTestId('focus-settings-content-scroll').props.style);
    expect(scrollStyle.flex).toBe(1);

    for (const tabId of ['audio', 'visual', 'timer', 'apps', 'theme'] as const) {
      fireEvent.press(view.getByTestId(`focus-settings-tab-${tabId}`));
      const nextSheetStyle = flattenStyle(view.getByTestId('focus-settings-sheet').props.style);
      expect(nextSheetStyle.height).toBe(initialSheetStyle.height);
      expect(nextSheetStyle.marginBottom).toBe(initialSheetStyle.marginBottom);
      expect(nextSheetStyle.width).toBe(initialSheetStyle.width);
    }
  });

  it('handles rapid switching across all themes including Enchanted Garden without crashing', async () => {
    const { view } = renderTimer();
    await act(async () => {});

    fireEvent.press(view.getByLabelText('Options'));

    const allThemeIds = Object.keys(themeById);
    for (const id of allThemeIds) {
      fireEvent.press(view.getByTestId(`focus-theme-option-${id}`));
    }
    // Rapidly switch back to Enchanted Garden
    fireEvent.press(view.getByTestId('focus-theme-option-enchanted-garden'));

    act(() => {
      jest.runAllTimers();
    });

    expect(view.getByTestId('focus-theme-option-enchanted-garden').props.accessibilityState).toEqual({ selected: true });
    // Timer remains running and uninterrupted
    expect(view.getByText('25:00')).toBeTruthy();
  });
});
