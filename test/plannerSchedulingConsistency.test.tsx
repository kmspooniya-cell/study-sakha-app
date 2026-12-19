import React from 'react';
import { Keyboard, Platform, ScrollView, StyleSheet } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const mockStorage = new Map<string, string>();
const mockAuthListeners = new Set<(event: string, session: { access_token: string } | null) => void>();

const mockUser = {
  id: 'planner-consistency-user',
  email: 'aspirant@example.test',
  created_at: '2026-01-01T00:00:00.000Z',
  user_metadata: { display_name: 'Aspirant', exam_id: 'upsc' },
};

const mockSupabase = {
  auth: {
    getSession: jest.fn(async () => ({ data: { session: { access_token: 'user-token' } }, error: null })),
    getUser: jest.fn(async () => ({ data: { user: mockUser }, error: null })),
    onAuthStateChange: jest.fn((listener: (event: string, session: { access_token: string } | null) => void) => {
      mockAuthListeners.add(listener);
      return { data: { subscription: { unsubscribe: () => mockAuthListeners.delete(listener) } } };
    }),
    signOut: jest.fn(async () => ({ error: null })),
  },
  from: jest.fn(() => {
    const query = {
      select: jest.fn(() => query),
      eq: jest.fn(() => query),
      order: jest.fn(async () => ({ data: [], error: null })),
      maybeSingle: jest.fn(async () => ({ data: null, error: null })),
    };
    return query;
  }),
  rpc: jest.fn(async () => ({ data: false, error: null })),
};

jest.mock('../lib/ssds', () => require('./ssdsScreenMocks'));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => { mockStorage.set(key, value); }),
    removeItem: jest.fn(async (key: string) => { mockStorage.delete(key); }),
    getAllKeys: jest.fn(async () => [...mockStorage.keys()]),
  },
  getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => { mockStorage.set(key, value); }),
  removeItem: jest.fn(async (key: string) => { mockStorage.delete(key); }),
  getAllKeys: jest.fn(async () => [...mockStorage.keys()]),
}));

jest.mock('../lib/supabase', () => ({
  STUDENT_CONTENT_BUCKET: 'Student-content',
  supabase: mockSupabase,
  supabaseConfigured: true,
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

jest.mock('@expo/vector-icons', () => {
  const ReactActual = require('react');
  const { Text } = require('react-native');
  return {
    Ionicons: ({ name }: { name: string }) => ReactActual.createElement(Text, null, name),
  };
});

jest.mock('react-native-svg', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  const Comp = ({ children, ...props }: any) => ReactActual.createElement(View, props, children);
  return {
    __esModule: true,
    default: Comp,
    Svg: Comp,
    Path: Comp,
    Circle: Comp,
    Rect: Comp,
    Ellipse: Comp,
  };
});

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => false, setParams: jest.fn() }),
  useRoute: () => ({ params: {} }),
}));

jest.mock('../lib/theme', () => ({
  useTheme: () => ({ scheme: 'light' }),
}));

jest.mock('../components/Shell', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  return {
    Shell: ({ children }: { children: React.ReactNode }) => ReactActual.createElement(View, null, children),
  };
});

jest.mock('../components/FocusSessionSetupModal', () => ({
  FocusSessionSetupModal: () => null,
}));

const { StoreProvider, getUserScopedStorageKey } = require('../lib/store') as typeof import('../lib/store');
const StudyPlannerScreen = require('../screens/StudyPlannerScreen').default as typeof import('../screens/StudyPlannerScreen').default;
const scheduleModule = require('../components/GeminiPlannerSchedule') as typeof import('../components/GeminiPlannerSchedule');
const GeminiPlannerSchedule = scheduleModule.default;

const mobileMetrics = {
  frame: { x: 0, y: 0, width: 360, height: 740 },
  insets: { top: 24, right: 0, bottom: 20, left: 0 },
};

const ALL_CATEGORIES = [
  { tab: 'Tasks', heading: 'New Task', placeholder: 'Task Title', storeCategory: 'Tasks' },
  { tab: 'Classes', heading: 'New Class', placeholder: 'Class Name', storeCategory: 'Classes' },
  { tab: 'Exams', heading: 'New Exam', placeholder: 'Exam Name', storeCategory: 'Exams' },
  { tab: 'Vacations', heading: 'New Vacation', placeholder: 'Vacation Name', storeCategory: 'Vacations' },
  { tab: 'Activities', heading: 'New Activity', placeholder: 'Activity Name', storeCategory: 'Activities' },
] as const;

function localTodayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function sameMonthOffsetDay(offset: number) {
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const targetDay = now.getDate() + offset <= daysInMonth ? now.getDate() + offset : Math.max(1, now.getDate() - offset);
  const dt = new Date(now.getFullYear(), now.getMonth(), targetDay);
  const fullMonths = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return {
    date: dt,
    iso: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`,
    label: `${dt.getDate()} ${fullMonths[dt.getMonth()]} ${dt.getFullYear()}`,
    short: `${dt.getDate()} ${shortMonths[dt.getMonth()]} ${dt.getFullYear()}`,
  };
}

describe('Planner UI consistency across all five categories', () => {
  beforeEach(() => {
    mockStorage.clear();
    mockAuthListeners.clear();
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('renders an identical scheduling section in Tasks, Classes, Exams, Vacations, and Activities', async () => {
    const view = render(
      <SafeAreaProvider initialMetrics={mobileMetrics}>
        <StoreProvider>
          <StudyPlannerScreen />
        </StoreProvider>
      </SafeAreaProvider>,
    );

    await waitFor(() => expect(view.getByText('Add Plan')).toBeTruthy());
    fireEvent.press(view.getByText('Add Plan'));

    for (const cat of ALL_CATEGORIES) {
      fireEvent.press(view.getAllByText(cat.tab).at(-1)!);
      expect(view.getByText(cat.heading)).toBeTruthy();

      const scheduleInstance = view.UNSAFE_getByType(GeminiPlannerSchedule);
      expect(scheduleInstance.props.pickerOnly).toBeFalsy();

      // Exact same card wrapper styling, border, background, and padding
      expect(StyleSheet.flatten(scheduleInstance.parent?.props.style)).toMatchObject({
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        padding: 16,
      });

      // Must contain All day toggle, Start Date/Time, End Date/Time, and Repeat
      expect(view.getByLabelText('Toggle All day')).toBeTruthy();
      expect(view.getByText('All day')).toBeTruthy();
      expect(view.getByText('Start')).toBeTruthy();
      expect(view.getByText('End')).toBeTruthy();
      expect(view.getByLabelText('Start date')).toBeTruthy();
      expect(view.getByLabelText('Start time')).toBeTruthy();
      expect(view.getByLabelText('End date')).toBeTruthy();
      expect(view.getByLabelText('End time')).toBeTruthy();
      expect(view.getAllByText(/^(DATE|TIME)$/)).toHaveLength(4);
      expect(view.getByText('Repeat')).toBeTruthy();
      expect(view.getAllByText('Not set').length).toBeGreaterThanOrEqual(2);

      // Should not render old category-specific extra scheduling headers/presets
      expect(view.queryByText('WHEN')).toBeNull();
      expect(view.queryByText('DATE & TIME')).toBeNull();
      expect(view.queryByText('1 week')).toBeNull();
    }

    view.unmount();
  });

  it('opens Alarm Calendar on date tap and Alarm Analog Clock on time tap individually without auto-opening clock after Calendar OK across all 5 categories', async () => {
    const now = new Date();
    const startTarget = sameMonthOffsetDay(1);
    const endTarget = sameMonthOffsetDay(2);
    const repeatEndTarget = scheduleModule.getNextRepeatOccurrence(
      startTarget.date,
      'Every week',
      { every: 1, unit: 'week', weekdays: [now.getDay()] },
      now,
    );
    if (endTarget.iso < startTarget.iso) {
      throw new Error('Test helper expects endTarget >= startTarget');
    }

    const view = render(
      <SafeAreaProvider initialMetrics={mobileMetrics}>
        <StoreProvider>
          <StudyPlannerScreen />
        </StoreProvider>
      </SafeAreaProvider>,
    );

    await waitFor(() => expect(view.getByText('Add Plan')).toBeTruthy());

    fireEvent.press(view.getByText('Add Plan'));

    for (const cat of ALL_CATEGORIES) {
      fireEvent.press(view.getAllByText(cat.tab).at(-1)!);

      // 1) Tap Start Date -> opens Alarm Calendar (START DATE); Calendar OK does NOT auto-open Clock
      fireEvent.press(view.getByLabelText('Start date'));
      expect(view.getByText('START DATE')).toBeTruthy();
      fireEvent.press(view.getByLabelText(startTarget.label));
      fireEvent.press(view.getByText('OK'));

      expect(view.queryByText(/Start Time/)).toBeNull();
      expect(view.queryByText(/End Time/)).toBeNull();
      expect(view.getAllByText(startTarget.short).length).toBeGreaterThanOrEqual(1);

      // 2) Tap Start Time individually -> opens Alarm Analog Clock (Start Time)
      fireEvent.press(view.getByLabelText('Start time'));
      expect(view.getByText(/Start Time/)).toBeTruthy();
      fireEvent.press(view.getByLabelText('Enter time manually'));
      fireEvent.changeText(view.getByLabelText('Manual hour'), '8');
      fireEvent.changeText(view.getByLabelText('Manual minute'), '30');
      fireEvent.press(view.getByText('AM'));
      fireEvent.press(view.getByText('OK'));

      expect(view.getByText('08:30 AM')).toBeTruthy();

      // 3) Tap End Date -> opens Alarm Calendar (END DATE); Calendar OK does NOT auto-open Clock
      fireEvent.press(view.getByLabelText('End date'));
      expect(view.getByText('END DATE')).toBeTruthy();
      fireEvent.press(view.getByLabelText(endTarget.label));
      fireEvent.press(view.getByText('OK'));

      expect(view.queryByText(/End Time/)).toBeNull();

      // 4) Tap End Time individually -> opens Alarm Analog Clock (End Time)
      fireEvent.press(view.getByLabelText('End time'));
      expect(view.getByText(/End Time/)).toBeTruthy();
      fireEvent.press(view.getByLabelText('Enter time manually'));
      fireEvent.changeText(view.getByLabelText('Manual hour'), '5');
      fireEvent.changeText(view.getByLabelText('Manual minute'), '45');
      fireEvent.press(view.getByText('PM'));
      fireEvent.press(view.getByText('OK'));

      // Start & End maintain separate date/time values
      expect(view.getByText(startTarget.short)).toBeTruthy();
      expect(view.getByText('08:30 AM')).toBeTruthy();
      expect(view.getByText(endTarget.short)).toBeTruthy();
      expect(view.getByText('05:45 PM')).toBeTruthy();

      // 5) Independent Time Selection again (tap End time directly without Calendar)
      fireEvent.press(view.getByLabelText('End time'));
      expect(view.getByText(/End Time/)).toBeTruthy();
      fireEvent.press(view.getByLabelText('Enter time manually'));
      fireEvent.changeText(view.getByLabelText('Manual hour'), '6');
      fireEvent.changeText(view.getByLabelText('Manual minute'), '15');
      fireEvent.press(view.getByText('PM'));
      fireEvent.press(view.getByText('OK'));

      expect(view.getByText('08:30 AM')).toBeTruthy();
      expect(view.getByText('06:15 PM')).toBeTruthy();

      // 6) Repeat & Repeat end appear identically in every category
      fireEvent.press(view.getByText('Repeat'));
      fireEvent.press(view.getByText('Every week'));
      expect(view.getByText('Repeat end')).toBeTruthy();
      expect(view.getByText('Never')).toBeTruthy();
      fireEvent.press(view.getByText('Repeat end'));
      expect(view.getByText('REPEAT END DATE')).toBeTruthy();
      const repeatEndCalendarLabel = `${repeatEndTarget.getDate()} ${[
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December',
      ][repeatEndTarget.getMonth()]} ${repeatEndTarget.getFullYear()}`;
      fireEvent.press(view.getByLabelText(repeatEndCalendarLabel));
      fireEvent.press(view.getByText('OK'));
      expect(view.getByText(`${repeatEndTarget.getMonth() + 1}/${repeatEndTarget.getDate()}/${repeatEndTarget.getFullYear()}`)).toBeTruthy();
      expect(view.getByText(endTarget.short)).toBeTruthy();
    }

    view.unmount();
  });

  it('saves and reloads schedule values and category-specific fields independently for all five categories', async () => {
    const todayIso = localTodayISO();
    const targetEnd = sameMonthOffsetDay(2);
    const storageKey = getUserScopedStorageKey('sakha-store-v1', mockUser.id);

    const view = render(
      <SafeAreaProvider initialMetrics={mobileMetrics}>
        <StoreProvider>
          <StudyPlannerScreen />
        </StoreProvider>
      </SafeAreaProvider>,
    );

    await waitFor(() => expect(view.getByText('Add Plan')).toBeTruthy());

    for (const [idx, cat] of ALL_CATEGORIES.entries()) {
      fireEvent.press(view.getByText('Add Plan'));
      fireEvent.press(view.getAllByText(cat.tab).at(-1)!);

      const title = `${cat.tab} Plan ${idx}`;
      fireEvent.changeText(view.getByPlaceholderText(cat.placeholder), title);

      // Category-specific fields preserved
      if (cat.tab === 'Classes') {
        fireEvent.changeText(view.getByPlaceholderText('Teacher'), 'Prof. Sharma');
        fireEvent.changeText(view.getByPlaceholderText('Room 204, Building A'), 'Room 101');
      } else if (cat.tab === 'Exams') {
        fireEvent.changeText(view.getByPlaceholderText('Room'), 'Hall B');
        fireEvent.changeText(view.getByPlaceholderText('Seat #'), 'A-12');
      } else if (cat.tab === 'Vacations') {
        fireEvent.changeText(view.getByPlaceholderText('Vacation notes'), 'Family trip');
      } else if (cat.tab === 'Activities') {
        fireEvent.changeText(view.getByPlaceholderText('Add notes...'), 'Evening practice');
      }

      // Set independent Start Time (08:15 AM) and End Date (+2 days) & End Time (04:45 PM)
      fireEvent.press(view.getByLabelText('Start time'));
      fireEvent.press(view.getByLabelText('Enter time manually'));
      fireEvent.changeText(view.getByLabelText('Manual hour'), '8');
      fireEvent.changeText(view.getByLabelText('Manual minute'), '15');
      fireEvent.press(view.getByText('AM'));
      fireEvent.press(view.getByText('OK'));

      fireEvent.press(view.getByLabelText('End date'));
      fireEvent.press(view.getByLabelText(targetEnd.label));
      fireEvent.press(view.getByText('OK'));
      expect(view.queryByText(/End Time/)).toBeNull();

      fireEvent.press(view.getByLabelText('End time'));
      expect(view.getByText(/End Time/)).toBeTruthy();
      fireEvent.press(view.getByLabelText('Enter time manually'));
      fireEvent.changeText(view.getByLabelText('Manual hour'), '4');
      fireEvent.changeText(view.getByLabelText('Manual minute'), '45');
      fireEvent.press(view.getByText('PM'));
      fireEvent.press(view.getByText('OK'));

      // Set Repeat = Every day
      fireEvent.press(view.getByText('Repeat'));
      fireEvent.press(view.getByText('Every day'));

      const saveBtn = cat.tab === 'Tasks'
        ? view.getByText(/^Save \(/)
        : view.getByText(`Save ${cat.heading.replace('New ', '')}`);
      fireEvent.press(saveBtn);

      await waitFor(() => {
        const saved = JSON.parse(mockStorage.get(storageKey) ?? '{}');
        const created = (saved.plannerScheduleItems ?? []).find((item: any) => item.title === title);
        expect(created).toBeTruthy();
        expect(created).toMatchObject({
          category: cat.storeCategory,
          title,
          date: todayIso,
          endDate: targetEnd.iso,
          startTime: '08:15',
          endTime: '16:45',
          allDay: false,
          recurrence: 'daily',
        });
      });
    }

    // Reopen an Activity and Exam in Edit mode and confirm saved scheduling values reload cleanly
    fireEvent.press(view.getByText('List'));
    fireEvent.press(view.getByText('Exams Plan 2'));
    fireEvent.press(view.getByText('Edit Plan'));
    expect(view.getByText('Edit Exam')).toBeTruthy();
    expect(view.getByText('08:15 AM')).toBeTruthy();
    expect(view.getByText('04:45 PM')).toBeTruthy();
    expect(view.getByText(targetEnd.short)).toBeTruthy();
    expect(view.getByText('Every day')).toBeTruthy();
    expect(view.getByDisplayValue('Hall B')).toBeTruthy();
    expect(view.getByDisplayValue('A-12')).toBeTruthy();
    fireEvent.press(view.getByText('Cancel'));

    // Also verify All Day toggle saves and reloads
    await waitFor(() => expect(view.getByText('Vacations Plan 3')).toBeTruthy());
    fireEvent.press(view.getByText('Vacations Plan 3'));
    fireEvent.press(view.getByText('Edit Plan'));
    fireEvent.press(view.getByLabelText('Toggle All day'));
    expect(view.queryByLabelText('Start time')).toBeNull();
    expect(view.queryByLabelText('End time')).toBeNull();
    fireEvent.press(view.getByText('Update Vacation'));

    await waitFor(() => {
      const saved = JSON.parse(mockStorage.get(storageKey) ?? '{}');
      const updated = (saved.plannerScheduleItems ?? []).find((item: any) => item.title === 'Vacations Plan 3');
      expect(updated.allDay).toBe(true);
      expect(updated.startTime).toBeUndefined();
      expect(updated.endTime).toBeUndefined();
    });

    view.unmount();
  });

  it('keeps Android keyboard scrolling and scrollable bottom Save/Cancel placement intact across categories', async () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
    const listeners: Record<string, ((e: any) => void)[]> = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((eventName: string, cb: (e: any) => void) => {
      listeners[eventName] = listeners[eventName] ?? [];
      listeners[eventName].push(cb);
      return { remove: jest.fn() } as any;
    }) as any);

    const view = render(
      <SafeAreaProvider initialMetrics={mobileMetrics}>
        <StoreProvider>
          <StudyPlannerScreen />
        </StoreProvider>
      </SafeAreaProvider>,
    );

    try {
      await waitFor(() => expect(view.getByText('Add Plan')).toBeTruthy());
      fireEvent.press(view.getByText('Add Plan'));
      fireEvent.press(view.getAllByText('Activities').at(-1)!);

      const formScrollView = view.getByTestId('planner-form-scroll-view');
      expect(formScrollView).toBeTruthy();

      const saveBtn = view.getByText('Save Activity');
      const cancelBtn = view.getByText('Cancel');

      for (const btn of [saveBtn, cancelBtn]) {
        let cursor = btn.parent;
        let insideScroll = false;
        while (cursor) {
          if (cursor === formScrollView) {
            insideScroll = true;
            break;
          }
          cursor = cursor.parent;
        }
        expect(insideScroll).toBe(true);
      }

      act(() => {
        (listeners.keyboardDidShow ?? []).forEach((fn) => fn({ endCoordinates: { screenY: 420 } }));
      });

      fireEvent.changeText(view.getByPlaceholderText('Activity Name'), 'Morning Run');
      fireEvent.press(saveBtn);

      await waitFor(() => {
        expect(view.getByText('Morning Run')).toBeTruthy();
      });
    } finally {
      view.unmount();
      Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
    }
  });
});
