import React from 'react';
import { Keyboard, Platform, ScrollView, StyleSheet, UIManager } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';

jest.mock('../lib/ssds', () => require('./ssdsScreenMocks'));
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

jest.mock('@expo/vector-icons/Ionicons', () => {
  const ReactActual = require('react');
  const { Text } = require('react-native');
  return { __esModule: true, default: ({ name }: { name: string }) => ReactActual.createElement(Text, null, name) };
});

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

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

const mockDispatch = jest.fn();

jest.mock('../lib/store', () => ({
  useStore: () => ({
    state: {
      storageReady: true,
      user: { id: 'user-1', name: 'Aspirant', email: 'aspirant@example.com', exam: 'upsc' },
      settings: {
        focusDurationMinutes: 25,
        dailyGoalMin: 120,
        themeMode: 'light',
      },
      plannerTasks: [],
      plannerSettings: { recurringTasksEnabled: true },
      plannerScheduleItems: [],
      plannerScheduleCompletions: {},
      plannerScheduleRecovery: [],
      plannerTaskStudySeconds: {},
      studyLogs: [],
      notifications: [],
    },
    dispatch: mockDispatch,
    badges: [{ id: 'b1', earned: true }],
    todayMinutes: 45,
    streak: 3,
    saveProfile: jest.fn(async () => ({ ok: true })),
    signOut: jest.fn(async () => ({ ok: true })),
  }),
  dayKey: () => '2026-12-14',
  getUserScopedStorageKey: (key: string, userId?: string | null) => `${key}:user:${userId ?? 'local'}`,
}));

jest.mock('../lib/theme', () => ({
  shadow: () => ({}),
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  radii: { card: 16, dialog: 20, pill: 999 },
  useTheme: () => ({
    scheme: 'light',
    mode: 'light',
    colors: {
      bg: '#F7F8FA',
      surface: '#FFFFFF',
      surfaceAlt: '#F1F4F8',
      text: '#111827',
      textPrimary: '#111827',
      textSecondary: '#4B5563',
      textMuted: '#6B7280',
      border: '#E2E8F0',
      borderSubtle: '#F1F5F9',
      blue: '#2563EB',
      teal: '#14B8A6',
      warning: '#F59E0B',
      danger: '#EF4444',
      overlay: 'rgba(0,0,0,0.5)',
    },
  }),
}));

jest.mock('../components/Shell', () => {
  const ReactActual = require('react');
  const { View } = require('react-native');
  return {
    Shell: ({ children }: { children: React.ReactNode }) => ReactActual.createElement(View, null, children),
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

const StudyPlannerScreen = require('../screens/StudyPlannerScreen').default;
const GeminiPlannerSchedule = require('../components/GeminiPlannerSchedule').default;

const mobileMetrics360 = {
  frame: { x: 0, y: 0, width: 360, height: 740 },
  insets: { top: 24, right: 0, bottom: 20, left: 0 },
};

describe('Planner Bottom Sheet & Date/Time Card Redesign', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 14, 9, 0, 0));
    mockDispatch.mockClear();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('renders a single outer border (no nested inner border), subtle dividers, and normalized typography for Date & Time', () => {
    const view = render(
      <SafeAreaProvider initialMetrics={mobileMetrics360}>
        <GeminiPlannerSchedule initialDate={new Date(2026, 11, 14)} availableContentWidth={320} />
      </SafeAreaProvider>,
    );

    const allDayLabel = view.getByText('All day');
    expect(StyleSheet.flatten(allDayLabel.props.style)).toMatchObject({
      fontSize: 15,
      fontWeight: '400',
      color: '#334155',
    });

    const startLabel = view.getByText('Start');
    const endLabel = view.getByText('End');
    expect(StyleSheet.flatten(startLabel.props.style)).toMatchObject({
      fontSize: 13,
      fontWeight: '500',
      color: '#64748B',
    });
    expect(StyleSheet.flatten(endLabel.props.style)).toMatchObject({
      fontSize: 13,
      fontWeight: '500',
      color: '#64748B',
    });

    const microLabels = view.getAllByText(/^(DATE|TIME)$/);
    expect(microLabels).toHaveLength(4);
    microLabels.forEach((node) => {
      expect(StyleSheet.flatten(node.props.style)).toMatchObject({
        fontSize: 10.5,
        fontWeight: '500',
        textTransform: 'uppercase',
        color: '#94A3B8',
      });
    });

    const dateValues = view.getAllByText('14 Dec 2026');
    expect(dateValues).toHaveLength(2);
    dateValues.forEach((node) => {
      expect(node.props.numberOfLines).toBe(1);
      expect(StyleSheet.flatten(node.props.style)).toMatchObject({
        fontSize: 14,
        fontWeight: '400',
        color: '#334155',
        fontVariant: ['tabular-nums'],
      });
    });

    const startTimeValue = view.getByText('09:00 AM');
    const endTimeValue = view.getByText('10:00 AM');
    expect(StyleSheet.flatten(startTimeValue.props.style)).toMatchObject({
      fontSize: 14,
      fontWeight: '400',
      color: '#334155',
      fontVariant: ['tabular-nums'],
    });
    expect(StyleSheet.flatten(endTimeValue.props.style)).toMatchObject({
      fontSize: 14,
      fontWeight: '400',
      color: '#334155',
      fontVariant: ['tabular-nums'],
    });

    // Ensure GeminiPlannerSchedule itself has NO outer card border or horizontal padding
    const allViews = view.UNSAFE_getAllByType(require('react-native').View);
    const borderedInnerViews = allViews.filter((node: any) => {
      const flat = StyleSheet.flatten(node.props.style);
      return flat && typeof flat.borderWidth === 'number' && flat.borderWidth > 0;
    });
    expect(borderedInnerViews).toHaveLength(0);

    // Ensure subtle dividers (#F1F5F9) are present between All day, Start, End, and Repeat
    const dividers = allViews.filter((node: any) => {
      const flat = StyleSheet.flatten(node.props.style);
      return flat && flat.height === 1 && flat.backgroundColor === '#F1F5F9';
    });
    expect(dividers.length).toBeGreaterThanOrEqual(3);

    // Ensure Date & Time picker tiles share #F1F4F8 fill and 12px borderRadius
    const tileTouchables = view.UNSAFE_getAllByType(require('react-native').TouchableOpacity).filter((node: any) => {
      const flat = StyleSheet.flatten(node.props.style);
      return flat && flat.backgroundColor === '#F1F4F8' && flat.borderRadius === 12;
    });
    expect(tileTouchables).toHaveLength(4);
  });

  it('uses a single #E2E8F0 outer border card inside StudyPlannerScreen and places Save & Cancel at the bottom of the scrollable form', () => {
    const view = render(
      <SafeAreaProvider initialMetrics={mobileMetrics360}>
        <StudyPlannerScreen />
      </SafeAreaProvider>,
    );

    fireEvent.press(view.getByText('Add Plan'));

    // Single outer card surrounding Date & Time has #E2E8F0 border, #FFFFFF background, 16px radius & padding
    const allViews = view.UNSAFE_getAllByType(require('react-native').View);
    const scheduleOuterCards = allViews.filter((node: any) => {
      const flat = StyleSheet.flatten(node.props.style);
      return (
        flat &&
        flat.borderWidth === 1 &&
        flat.borderColor === '#E2E8F0' &&
        flat.borderRadius === 16 &&
        flat.backgroundColor === '#FFFFFF' &&
        flat.padding === 16
      );
    });
    expect(scheduleOuterCards).toHaveLength(1);

    // ScrollView must contain Save and Cancel as the final section (no separate sticky footer)
    const formScrollView = view.getByTestId('planner-form-scroll-view');
    expect(formScrollView).toBeTruthy();

    const saveBtn = view.getByText(/^Save \(/);
    const cancelBtn = view.getByText('Cancel');
    for (const btn of [saveBtn, cancelBtn]) {
      let cursor = btn.parent;
      let insideScrollView = false;
      while (cursor) {
        if (cursor === formScrollView) {
          insideScrollView = true;
          break;
        }
        cursor = cursor.parent;
      }
      expect(insideScrollView).toBe(true);
    }

    const actionsSection = view.getByTestId('planner-form-actions');
    expect(actionsSection).toBeTruthy();
    // Verify planner-form-actions is inside formScrollView and is the final section in the form container
    let actionsCursor = actionsSection.parent;
    let actionsInsideScrollView = false;
    while (actionsCursor) {
      if (actionsCursor === formScrollView) {
        actionsInsideScrollView = true;
        break;
      }
      actionsCursor = actionsCursor.parent;
    }
    expect(actionsInsideScrollView).toBe(true);
    const siblings = actionsSection.parent?.children ?? [];
    expect((siblings[siblings.length - 1] as any)?.props?.testID).toBe('planner-form-actions');

    // Simulate keyboard open, verify sticky Save button remains accessible & submits cleanly
    const listeners: Record<string, Array<(e: any) => void>> = {};
    const addListenerSpy = jest.spyOn(Keyboard, 'addListener').mockImplementation(((eventName: string, cb: (e: any) => void) => {
      listeners[eventName] = listeners[eventName] ?? [];
      listeners[eventName].push(cb);
      return { remove: jest.fn() } as any;
    }) as any);

    const scrollToSpy = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(jest.fn());
    const originalMeasureInWindow = (UIManager as any).measureInWindow;
    (UIManager as any).measureInWindow = jest.fn((_node: unknown, cb: (x: number, y: number, w: number, h: number) => void) => {
      cb(0, 620, 320, 48);
    });

    const titleInput = view.getByPlaceholderText('Task Title');
    fireEvent.changeText(titleInput, 'Revise Polity Notes');
    fireEvent(titleInput, 'focus', { nativeEvent: { target: 101 } });

    act(() => {
      jest.advanceTimersByTime(200);
    });

    // Save works directly while keyboard is active without dismissing keyboard first
    fireEvent.press(saveBtn);
    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'addPlannerScheduleItem',
        item: expect.objectContaining({
          title: 'Revise Polity Notes',
        }),
      }),
    );

    (UIManager as any).measureInWindow = originalMeasureInWindow;
    addListenerSpy.mockRestore();
    scrollToSpy.mockRestore();
  });

  it('keeps a single #E2E8F0 outer border across Classes, Exams, Vacations, and Activities tabs', () => {
    const view = render(
      <SafeAreaProvider initialMetrics={mobileMetrics360}>
        <StudyPlannerScreen />
      </SafeAreaProvider>,
    );

    fireEvent.press(view.getByText('Add Plan'));

    for (const tabLabel of ['Classes', 'Exams', 'Vacations', 'Activities']) {
      fireEvent.press(view.getAllByText(tabLabel).at(-1)!);
      const scheduleInstance = view.UNSAFE_getByType(GeminiPlannerSchedule);
      // Parent card has the single #E2E8F0 outer border, and GeminiPlannerSchedule has no nested bordered view
      const parentCardStyle = StyleSheet.flatten(scheduleInstance.parent?.props.style);
      expect(parentCardStyle).toMatchObject({
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 16,
        backgroundColor: '#FFFFFF',
        padding: 16,
      });
      const innerViews = scheduleInstance.findAllByType(require('react-native').View);
      const nestedBordered = innerViews.filter((node: any) => {
        const flat = StyleSheet.flatten(node.props.style);
        return flat && typeof flat.borderWidth === 'number' && flat.borderWidth > 0;
      });
      expect(nestedBordered).toHaveLength(0);
    }
  });

  it('locks background scroll and responds smoothly to visualViewport keyboard changes on web', () => {
    const originalOS = Platform.OS;
    const originalWindow = (globalThis as any).window;
    const originalDocument = (globalThis as any).document;

    const vvListeners: Record<string, Array<() => void>> = {};
    const mockVisualViewport = {
      height: 740,
      offsetTop: 0,
      scale: 1,
      addEventListener: jest.fn((evt: string, cb: () => void) => {
        vvListeners[evt] = vvListeners[evt] ?? [];
        vvListeners[evt].push(cb);
      }),
      removeEventListener: jest.fn(),
    };
    const mockViewportMeta = {
      content: 'width=device-width, initial-scale=1',
      getAttribute: jest.fn(() => mockViewportMeta.content),
      setAttribute: jest.fn((_name: string, val: string) => {
        mockViewportMeta.content = val;
      }),
    };
    const mockDocEl = { style: { overflow: '' } };
    const mockBody = { style: { overflow: '', overscrollBehavior: '' } };

    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    (globalThis as any).window = {
      innerWidth: 360,
      innerHeight: 740,
      visualViewport: mockVisualViewport,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    };
    const docListeners: Record<string, Array<(e: any) => void>> = {};
    (globalThis as any).document = {
      documentElement: mockDocEl,
      body: mockBody,
      querySelector: jest.fn(() => mockViewportMeta),
      addEventListener: jest.fn((evt: string, cb: (e: any) => void) => {
        docListeners[evt] = docListeners[evt] ?? [];
        docListeners[evt].push(cb);
      }),
      removeEventListener: jest.fn(),
    };

    let view: ReturnType<typeof render> | null = null;
    try {
      view = render(
        <SafeAreaProvider initialMetrics={mobileMetrics360}>
          <StudyPlannerScreen />
        </SafeAreaProvider>,
      );

      fireEvent.press(view.getByText('Add Plan'));

      // Background page scroll is locked while sheet is open
      expect(mockDocEl.style.overflow).toBe('hidden');
      expect(mockBody.style.overflow).toBe('hidden');
      expect(mockBody.style.overscrollBehavior).toBe('none');
      expect(mockViewportMeta.content).toContain('interactive-widget=resizes-content');

      // Simulate mobile keyboard opening via visualViewport resize
      act(() => {
        mockVisualViewport.height = 440;
        (vvListeners.resize ?? []).forEach((fn) => fn());
      });

      const scrollIntoViewMock = jest.fn();
      act(() => {
        (docListeners.focusin ?? []).forEach((fn) =>
          fn({ target: { tagName: 'INPUT', scrollIntoView: scrollIntoViewMock } }),
        );
        jest.advanceTimersByTime(220);
      });
      expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' });

      // Simulate keyboard dismissal restoring full height
      act(() => {
        mockVisualViewport.height = 740;
        (vvListeners.resize ?? []).forEach((fn) => fn());
      });

      // Closing the sheet restores background scroll and viewport meta
      fireEvent.press(view.getByLabelText('Close'));
      act(() => {
        jest.advanceTimersByTime(350);
      });
      expect(mockDocEl.style.overflow).toBe('');
      expect(mockBody.style.overflow).toBe('');
    } finally {
      view?.unmount();
      Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
      (globalThis as any).window = originalWindow;
      (globalThis as any).document = originalDocument;
    }
  });
});
