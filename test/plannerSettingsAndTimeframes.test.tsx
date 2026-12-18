import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  REMINDER_OPTIONS,
  SUBJECT_COLORS,
  calculateTimeDuration,
  formatTime12h,
} from '../src/features/planner/plannerSettings.types';

jest.mock('../lib/ssds', () => {
  const ReactActual = require('react');
  const { View, Text, TouchableOpacity } = require('react-native');
  const actual = require('./ssdsScreenMocks');
  return {
    ...actual,
    SSDSScreenHeader: ({ title, subtitle, onBackPress, rightActions }: any) =>
      ReactActual.createElement(
        View,
        { testID: 'mock-ssds-header' },
        onBackPress
          ? ReactActual.createElement(
              TouchableOpacity,
              { accessibilityLabel: 'Go back', onPress: onBackPress },
              ReactActual.createElement(Text, null, 'Back')
            )
          : null,
        ReactActual.createElement(Text, { accessibilityRole: 'header' }, title),
        subtitle ? ReactActual.createElement(Text, null, subtitle) : null,
        rightActions ?? null
      ),
  };
});

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  scheduleNotificationAsync: jest.fn(async () => 'notif-1'),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  AndroidImportance: { HIGH: 4 },
}));

jest.mock('expo-linear-gradient', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  return {
    LinearGradient: ({ children, ...props }: any) => ReactActual.createElement(View, props, children),
  };
});

jest.mock('@expo/vector-icons', () => {
  const ReactActual = require('react');
  const { Text } = require('react-native');
  return {
    Ionicons: ({ name }: { name: string }) => ReactActual.createElement(Text, null, name),
  };
});

jest.mock('@expo/vector-icons/Ionicons', () => {
  const ReactActual = require('react');
  const { Text } = require('react-native');
  return {
    __esModule: true,
    default: ({ name }: { name: string }) => ReactActual.createElement(Text, null, name),
  };
});

jest.mock('lucide-react-native', () =>
  new Proxy(
    {},
    {
      get: (_target, prop) => {
        const ReactActual = require('react');
        const { Text } = require('react-native');
        return () => ReactActual.createElement(Text, null, String(prop));
      },
    }
  )
);

jest.mock('react-native-svg', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  const Comp = ({ children, ...props }: any) => ReactActual.createElement(View, props, children);
  return {
    __esModule: true,
    default: Comp,
    Svg: Comp,
    Defs: Comp,
    LinearGradient: Comp,
    RadialGradient: Comp,
    Stop: Comp,
    Rect: Comp,
    Circle: Comp,
    Path: Comp,
    Ellipse: Comp,
    G: Comp,
  };
});

jest.mock('../lib/supabase', () => ({
  supabaseConfigured: false,
  supabase: {
    auth: {
      getSession: jest.fn(async () => ({ data: { session: null } })),
      onAuthStateChange: jest.fn(() => ({ data: { subscription: { unsubscribe: jest.fn() } } })),
    },
  },
}));

jest.mock('../components/Shell', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  return {
    Shell: ({ children, customHeader }: { children: React.ReactNode; customHeader?: React.ReactNode }) =>
      ReactActual.createElement(View, null, customHeader, children),
    useLayout: () => ({ isMobile: true, isTablet: false, isDesktop: false }),
  };
});

jest.mock('@react-navigation/native', () => {
  const ReactActual = require('react');
  const nav = { navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => false, setParams: jest.fn() };
  return {
    NavigationContext: ReactActual.createContext(nav),
    useNavigation: () => nav,
    useRoute: () => ({ params: {} }),
  };
});

const { StoreProvider } = require('../lib/store') as typeof import('../lib/store');
const StudyPlannerScreen = require('../screens/StudyPlannerScreen').default as typeof import('../screens/StudyPlannerScreen').default;

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 24, right: 0, bottom: 20, left: 0 },
};

describe('Planner Settings, Timeframes & Reminder Integration', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 14, 9, 0, 0));
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('provides accurate time formatting and overnight duration helpers', () => {
    expect(REMINDER_OPTIONS).toHaveLength(11);
    expect(SUBJECT_COLORS).toHaveLength(18);
    expect(formatTime12h('06:00')).toBe('06:00 AM');
    expect(formatTime12h('14:30')).toBe('02:30 PM');
    expect(calculateTimeDuration('06:00', '08:00')).toEqual({
      label: '2h 00m',
      isOvernight: false,
      diff: 120,
    });
    expect(calculateTimeDuration('22:00', '01:00')).toEqual({
      label: '3h 00m',
      isOvernight: true,
      diff: 180,
    });
  });

  it('renders top-right circular settings gear button and opens scalable Planner Settings menu', async () => {
    const view = render(
      <SafeAreaProvider initialMetrics={metrics}>
        <StoreProvider>
          <StudyPlannerScreen />
        </StoreProvider>
      </SafeAreaProvider>,
    );

    await waitFor(() => expect(view.getByLabelText('Planner Settings')).toBeTruthy());
    const gearBtn = view.getByLabelText('Planner Settings');
    expect(StyleSheet.flatten(gearBtn.props.style)).toMatchObject({
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: '#F1F5F9',
    });

    fireEvent.press(gearBtn);
    await waitFor(() => expect(view.getByText('Planner Settings')).toBeTruthy());
    expect(view.getByText('Subject Preference')).toBeTruthy();
    expect(view.getByText('Create Timeframe')).toBeTruthy();
    expect(view.getByText('5 readymade slots')).toBeTruthy();
    expect(view.getByText('Reminder')).toBeTruthy();
    expect(view.getByText('Not set')).toBeTruthy();
    view.unmount();
  });

  it('manages subjects with 18 colors, prevents duplicates, has no Default button, and confirms delete', async () => {
    const view = render(
      <SafeAreaProvider initialMetrics={metrics}>
        <StoreProvider>
          <StudyPlannerScreen />
        </StoreProvider>
      </SafeAreaProvider>,
    );

    await waitFor(() => expect(view.getByLabelText('Planner Settings')).toBeTruthy());
    fireEvent.press(view.getByLabelText('Planner Settings'));
    fireEvent.press(view.getByText('Subject Preference'));

    await waitFor(() => expect(view.getByText('0 active')).toBeTruthy());
    expect(view.queryByText(/Set Default/i)).toBeNull();

    const input = view.getByPlaceholderText('Add subject (e.g., Economics, Coding)');
    fireEvent.changeText(input, 'Economics');
    fireEvent.press(view.getByLabelText('Select emerald color'));
    fireEvent.press(view.getByLabelText('Add subject'));

    await waitFor(() => expect(view.getByText('1 active')).toBeTruthy());
    expect(view.getByText('Economics')).toBeTruthy();
    expect(view.queryByText(/Set Default/i)).toBeNull();

    // Prevent case-insensitive duplicate
    fireEvent.changeText(view.getByPlaceholderText('Add subject (e.g., Economics, Coding)'), 'economics');
    fireEvent.press(view.getByLabelText('Add subject'));
    expect(view.getByText('"economics" is already in your subjects.')).toBeTruthy();

    // Delete requires confirmation modal
    fireEvent.press(view.getByLabelText('Delete Economics'));
    expect(view.getByText('Delete Subject?')).toBeTruthy();
    fireEvent.press(view.getByText('Cancel'));
    expect(view.getByText('Economics')).toBeTruthy();

    fireEvent.press(view.getByLabelText('Delete Economics'));
    fireEvent.press(view.getByText('Delete'));
    await waitFor(() => expect(view.getByText('0 active')).toBeTruthy());
    view.unmount();
  });

  it('creates, edits, and deletes timeframes using the existing Watch/Time Picker with overnight +1d support', async () => {
    const view = render(
      <SafeAreaProvider initialMetrics={metrics}>
        <StoreProvider>
          <StudyPlannerScreen />
        </StoreProvider>
      </SafeAreaProvider>,
    );

    await waitFor(() => expect(view.getByLabelText('Planner Settings')).toBeTruthy());
    fireEvent.press(view.getByLabelText('Planner Settings'));
    fireEvent.press(view.getByText('Create Timeframe'));

    await waitFor(() => expect(view.getByText('5 slots')).toBeTruthy());
    expect(view.getByText('Duration: 2h 00m')).toBeTruthy();

    // Open Start Time via existing MaterialTimePickerModal and set 10:00 PM
    fireEvent.press(view.getByLabelText('Timeframe start time'));
    expect(view.getByText(/Start Time •/)).toBeTruthy();
    fireEvent.press(view.getByLabelText('Enter time manually'));
    fireEvent.changeText(view.getByLabelText('Manual hour'), '10');
    fireEvent.changeText(view.getByLabelText('Manual minute'), '00');
    fireEvent.press(view.getByText('PM'));
    fireEvent.press(view.getByText('OK'));

    // Open End Time via existing MaterialTimePickerModal and set 01:00 AM -> overnight +1d
    fireEvent.press(view.getByLabelText('Timeframe end time'));
    expect(view.getByText(/End Time •/)).toBeTruthy();
    fireEvent.press(view.getByLabelText('Enter time manually'));
    fireEvent.changeText(view.getByLabelText('Manual hour'), '1');
    fireEvent.changeText(view.getByLabelText('Manual minute'), '00');
    fireEvent.press(view.getByText('AM'));
    fireEvent.press(view.getByText('OK'));

    expect(view.getByText('Duration: 3h 00m (+1d)')).toBeTruthy();

    fireEvent.changeText(view.getByPlaceholderText('Slot name (e.g., Morning Focus, Coaching)'), 'Late Night Drill');
    fireEvent.press(view.getByLabelText('Create Timeframe'));

    await waitFor(() => expect(view.getByText('6 slots')).toBeTruthy());
    expect(view.getByText('Late Night Drill')).toBeTruthy();
    expect(view.getByText('3h 00m +1d')).toBeTruthy();

    // Edit timeframe
    fireEvent.press(view.getByLabelText('Edit Late Night Drill'));
    expect(view.getByText('EDIT TIMEFRAME')).toBeTruthy();
    expect(view.getByText('Cancel edit')).toBeTruthy();
    fireEvent.changeText(view.getByPlaceholderText('Slot name (e.g., Morning Focus, Coaching)'), 'Midnight Drill');
    fireEvent.press(view.getByLabelText('Update Slot'));
    expect(view.getByText('Midnight Drill')).toBeTruthy();

    // Delete timeframe
    fireEvent.press(view.getByLabelText('Delete Midnight Drill'));
    await waitFor(() => expect(view.getByText('5 slots')).toBeTruthy());
    expect(view.queryByText('Midnight Drill')).toBeNull();
    view.unmount();
  });

  it('syncs Timeframes, All day collapse, Reminder default/override, and Customize/+ Manage Done return in Planner Popup', async () => {
    const view = render(
      <SafeAreaProvider initialMetrics={metrics}>
        <StoreProvider>
          <StudyPlannerScreen />
        </StoreProvider>
      </SafeAreaProvider>,
    );

    // 1. Set default reminder in Planner Settings
    await waitFor(() => expect(view.getByLabelText('Planner Settings')).toBeTruthy());
    fireEvent.press(view.getByLabelText('Planner Settings'));
    fireEvent.press(view.getByText('Reminder'));
    for (const opt of REMINDER_OPTIONS) {
      expect(view.getAllByText(opt).length).toBeGreaterThanOrEqual(1);
    }
    fireEvent.press(view.getByText('15 minutes before'));
    fireEvent.press(view.getByLabelText('Back'));

    // 2. Open Planner Popup for a new plan
    await waitFor(() => expect(view.getByText('Add Plan')).toBeTruthy());
    fireEvent.press(view.getByText('Add Plan'));

    // Reminder initialized from Planner Settings default
    expect(view.getByText('15 minutes before')).toBeTruthy();

    // Timeframe strip sits inside schedule card and auto-fills Start/End times
    expect(view.getByText('Timeframe')).toBeTruthy();
    fireEvent.press(view.getByText('Morning Focus'));
    expect(view.getByText('Auto-filled')).toBeTruthy();
    expect(view.getByText('06:00 AM')).toBeTruthy();
    expect(view.getByText('08:00 AM')).toBeTruthy();

    // Changing Start time manually to non-matching clears Auto-filled badge
    fireEvent.press(view.getByLabelText('Start time'));
    fireEvent.press(view.getByLabelText('Enter time manually'));
    fireEvent.changeText(view.getByLabelText('Manual hour'), '7');
    fireEvent.changeText(view.getByLabelText('Manual minute'), '15');
    fireEvent.press(view.getByText('AM'));
    fireEvent.press(view.getByText('OK'));
    expect(view.queryByText('Auto-filled')).toBeNull();

    // Toggling All day collapses TimeframeSection
    fireEvent.press(view.getByLabelText('Toggle All day'));
    expect(view.getByTestId('planner-timeframe-section').props.pointerEvents).toBe('none');
    fireEvent.press(view.getByLabelText('Toggle All day'));
    expect(view.getByTestId('planner-timeframe-section').props.pointerEvents).toBe('auto');

    // Override reminder just for this plan
    fireEvent.press(view.getByLabelText('Reminder'));
    fireEvent.press(view.getByText('1 hour before'));
    expect(view.getByText('1 hour before')).toBeTruthy();

    // "Customize" shortcut jumps to Subject Preference with Done pill and live syncs back
    fireEvent.press(view.getByText('Customize'));
    expect(view.getByText('Subject Preference')).toBeTruthy();
    expect(view.getByLabelText('Done')).toBeTruthy();
    fireEvent.changeText(view.getByPlaceholderText('Add subject (e.g., Economics, Coding)'), 'Polity');
    fireEvent.press(view.getByLabelText('Add subject'));
    fireEvent.press(view.getByLabelText('Done'));

    // Back in open Planner Popup: select the newly added subject
    fireEvent.press(view.getByText('Select subject'));
    expect(view.getByText('Polity')).toBeTruthy();
    fireEvent.press(view.getByText('Polity'));

    // "+ Manage" shortcut jumps to Create Timeframe with Done pill and live syncs back
    fireEvent.press(view.getByLabelText('Manage timeframes'));
    expect(view.getByText('YOUR READYMADE TIMEFRAMES')).toBeTruthy();
    expect(view.getByLabelText('Done')).toBeTruthy();
    fireEvent.changeText(view.getByPlaceholderText('Slot name (e.g., Morning Focus, Coaching)'), 'Dawn Sprint');
    fireEvent.press(view.getByLabelText('Create Timeframe'));
    fireEvent.press(view.getByLabelText('Done'));

    expect(view.getByText('Dawn Sprint')).toBeTruthy();

    // Save plan with overridden reminder
    fireEvent.changeText(view.getByPlaceholderText('Task Title'), 'Constitutional Bodies');
    fireEvent.press(view.getByText(/^Save \(/));

    await waitFor(() => expect(view.getByText('Task saved to calendar')).toBeTruthy());

    // Open new plan again -> defaultReminder ("15 minutes before") is still preserved!
    fireEvent.press(view.getByText('Add Plan'));
    expect(view.getByText('15 minutes before')).toBeTruthy();
    view.unmount();
  });
});
