import React from 'react';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

jest.mock('../lib/ssds', () => require('./ssdsScreenMocks'));
jest.mock(
  '@react-native-async-storage/async-storage',
  () => require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

const mockNavigate = jest.fn();
const mockPopTo = jest.fn();
const mockDispatch = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({
    navigate: mockNavigate,
    dispatch: mockPopTo,
    getState: () => ({ index: 0, routes: [{ key: 'dash-1', name: 'DashboardRoot' }] }),
    getParent: () => undefined,
    addListener: () => () => undefined,
  }),
  useRoute: () => ({ name: 'DashboardRoot', params: undefined }),
  useFocusEffect: (cb: () => void | (() => void)) => {
    const ReactModule = require('react');
    ReactModule.useEffect(() => cb(), [cb]);
  },
  StackActions: {
    popTo: (name: string) => ({ type: 'POP_TO', payload: { name } }),
  },
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 24, bottom: 16, left: 0, right: 0 }),
}));

let mockThemeMode: 'light' | 'dark' = 'light';
let mockPlannerScheduleItems: Array<Record<string, unknown>> = [];
let mockPlannerScheduleCompletions: Record<string, string> = {};
let mockPlannerTasks: Array<Record<string, unknown>> = [
  { id: 't1', label: 'Revise Laxmikanth Ch 4', minutes: 45, category: 'Polity', taskType: 'Revision', priority: 'High', targetDate: '2026-11-28', scope: 'daily', periodKey: '2026-11-28', completed: false, completedOn: null },
  { id: 't2', label: 'CSAT Practice', minutes: 30, category: 'CSAT', taskType: 'PYQ', priority: 'Medium', targetDate: '2026-11-29', scope: 'daily', periodKey: '2026-11-29', completed: false, completedOn: null },
];
let mockExams: Array<{ id: string; name: string; targetDate: string; prepStartDate: string | null }> | undefined;
let mockPrimaryExamId: string | null | undefined;

jest.mock('../lib/store', () => ({
  dayKey: () => '2026-11-28',
  getDisplayName: (user: { name?: string } | null) => user?.name || 'Aarav',
  useStore: () => ({
    state: {
      user: { id: 'u1', name: 'Aarav Sharma', email: 'aarav@example.com' },
      studyLog: { '2026-11-28': 95 },
      plannerTasks: mockPlannerTasks,
      plannerScheduleItems: mockPlannerScheduleItems,
      plannerScheduleCompletions: mockPlannerScheduleCompletions,
      plannerTaskStudySeconds: {},
      settings: {
        themeMode: mockThemeMode,
        dailyGoalMin: 120,
        primaryExamName: 'NEET UG 2027',
        primaryExamDate: '2027-05-02',
        primaryExamPrepStartDate: null,
        ...(mockExams !== undefined ? { exams: mockExams } : {}),
        ...(mockPrimaryExamId !== undefined ? { primaryExamId: mockPrimaryExamId } : {}),
        focusDurationMinutes: 25,
        language: 'en',
        dashboardWidgets: { streakCard: true, dailyGoalRing: true },
      },
    },
    streak: 5,
    todayMinutes: 95,
    unread: 2,
    syncStatus: 'synced',
    dispatch: mockDispatch,
  }),
}));

jest.mock('../components/MaterialSchedulePickers', () => {
  const ReactModule = require('react');
  const { Pressable, Text, View } = require('react-native');
  return {
    MaterialDatePickerModal: ({
      visible,
      target,
      onConfirm,
      onCancel,
    }: {
      visible: boolean;
      target: 'start' | 'end';
      onConfirm: (date: Date) => void;
      onCancel: () => void;
    }) =>
      visible ? (
        <View testID="material-date-picker-modal">
          <Text>{target === 'start' ? 'Pick Start Date' : 'Pick Target Date'}</Text>
          <Pressable
            testID="confirm-mock-date"
            onPress={() =>
              onConfirm(new Date(target === 'start' ? '2026-10-01T09:00:00' : '2027-06-15T09:00:00'))
            }
          >
            <Text>Confirm Mock Date</Text>
          </Pressable>
          <Pressable testID="cancel-mock-date" onPress={onCancel}>
            <Text>Cancel Mock Date</Text>
          </Pressable>
        </View>
      ) : null,
  };
});

jest.mock('../components/FocusSessionSetupModal', () => {
  const ReactModule = require('react');
  const { Pressable, Text, View } = require('react-native');
  return {
    FocusSessionSetupModal: ({
      visible,
      value,
      onChange,
      onContinue,
      onClose,
    }: {
      visible: boolean;
        value: { mode: string; durationMinutes: number; selection: string | null; tag: string; task: unknown };
        onChange: (setup: typeof value) => void;
      onContinue: (setup: unknown) => void;
      onClose: () => void;
    }) =>
      visible ? (
        <View testID="focus-setup-modal">
            <Pressable
              testID="focus-setup-select-15"
              onPress={() => onChange({ ...value, durationMinutes: 15 })}
            >
              <Text>Select 15</Text>
            </Pressable>
          <Pressable
            testID="focus-setup-continue"
              onPress={() => onContinue(value)}
          >
            <Text>Start Focus</Text>
          </Pressable>
          <Pressable onPress={onClose}>
            <Text>Cancel</Text>
          </Pressable>
        </View>
      ) : null,
  };
});

import { ThemeProvider } from '../lib/theme';
import DashboardScreen from '../screens/DashboardScreen';

function renderDashboard(mode: 'light' | 'dark' = 'light') {
  mockThemeMode = mode;
  return render(
    <ThemeProvider mode={mode}>
      <DashboardScreen />
    </ThemeProvider>
  );
}

describe('DashboardScreen Gemini Homepage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPlannerScheduleItems = [];
    mockPlannerScheduleCompletions = {};
    mockPlannerTasks = [
      { id: 't1', label: 'Revise Laxmikanth Ch 4', minutes: 45, category: 'Polity', taskType: 'Revision', priority: 'High', targetDate: '2026-11-28', scope: 'daily', periodKey: '2026-11-28', completed: false, completedOn: null },
      { id: 't2', label: 'CSAT Practice', minutes: 30, category: 'CSAT', taskType: 'PYQ', priority: 'Medium', targetDate: '2026-11-29', scope: 'daily', periodKey: '2026-11-29', completed: false, completedOn: null },
    ];
    mockExams = undefined;
    mockPrimaryExamId = undefined;
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 390, height: 844, scale: 2, fontScale: 1 });
  });

  it('renders production greeting, stats, the six-action orbit, and Shell navigation', () => {
    const view = renderDashboard('light');

    expect(view.getByText('Aarav')).toBeTruthy();
    expect(view.getByText('1 task remaining today')).toBeTruthy();
    expect(view.getByText('EXAM IN')).toBeTruthy();
    expect(view.getByText('DAYS')).toBeTruthy();
    expect(view.getByText('Primary exam countdown.\nTap circle to edit.')).toBeTruthy();
    expect(view.getByText('1h 35m')).toBeTruthy();
    expect(view.getByText(/79%/)).toBeTruthy();
    expect(view.getByText('Studied today')).toBeTruthy();
    expect(view.getByText('5 days')).toBeTruthy();
    expect(view.getByText('Study streak')).toBeTruthy();

    expect(view.queryByText('Study Planner')).toBeNull();
    expect(view.queryByText('Your daily study companion')).toBeNull();
    expect(view.queryByText('Tap Owl or orb')).toBeNull();
    expect(view.getByText('Add Task')).toBeTruthy();
    expect(view.getByLabelText('Add Task')).toBeTruthy();
    expect(view.getByText('Focus Lock')).toBeTruthy();
    expect(view.getByText('Focus Timer')).toBeTruthy();
    expect(view.getByLabelText('Focus Timer')).toBeTruthy();
    expect(view.getByText('Alarm')).toBeTruthy();
    expect(view.getByText('Boost')).toBeTruthy();
    expect(view.getByText('Journal')).toBeTruthy();
    expect(view.getByLabelText('Alarm')).toBeTruthy();
    expect(view.getByLabelText('Focus Lock')).toBeTruthy();
    expect(view.getByLabelText('Boost')).toBeTruthy();
    expect(view.getByLabelText('Journal')).toBeTruthy();

    // The pending-task badge comes from the current production planner data.
    expect(view.getByText('1')).toBeTruthy();
    expect(view.queryByText('Revise Laxmikanth Ch 4')).toBeNull();
    expect(view.queryByText('Plan your next topic')).toBeNull();
    expect(view.queryByText('25:00')).toBeNull();
    expect(view.queryByText('Running now')).toBeNull();
    expect(view.queryByText('Tap to open timer')).toBeNull();

    // Shell bottom nav & header controls present without duplicates
    expect(view.getByTestId('app-bottom-nav')).toBeTruthy();
    expect(view.getByTestId('header-more-button')).toBeTruthy();
    expect(view.getByText('Home')).toBeTruthy();
    expect(view.getByText('Library')).toBeTruthy();
    expect(view.getByText('Groups')).toBeTruthy();
    expect(view.getByText('Sakha AI')).toBeTruthy();
    expect(view.getByText('Profile')).toBeTruthy();
  });

  it('connects hero tasks pill, countdown editor, stats row, and orbit navigation', () => {
    const view = renderDashboard('light');

    fireEvent.press(view.getByTestId('hero-tasks-pill'));
    expect(mockNavigate).toHaveBeenCalledWith('StudyPlanner');

    mockNavigate.mockClear();
    fireEvent.press(view.getByTestId('stats-streak-button'));
    expect(mockNavigate).toHaveBeenCalledWith('Statistics');

    fireEvent.press(view.getByTestId('stats-studied-today-button'));
    expect(view.getByTestId('focus-setup-modal')).toBeTruthy();
    fireEvent.press(view.getByTestId('focus-setup-continue'));
    expect(mockNavigate).toHaveBeenCalledWith('FocusCenter', {
      focusSession: { mode: 'timer', durationMinutes: 25, selection: null, tag: '', task: null },
    });

    fireEvent.press(view.getByTestId('primary-exam-countdown-circle'));
    expect(view.getByText('Primary Exam Countdown')).toBeTruthy();
    expect(view.getByText('LIVE REMAINING TIME • NEET UG 2027')).toBeTruthy();
    expect(view.getByTestId('live-remaining-time-value')).toBeTruthy();
    expect(view.queryByText('Quick Exam Presets')).toBeNull();
    expect(view.getByText('Your Exams')).toBeTruthy();

    fireEvent.changeText(view.getByTestId('exam-name-input'), 'UPSC CSE');
    fireEvent.press(view.getByTestId('exam-date-field'));
    expect(view.getByTestId('material-date-picker-modal')).toBeTruthy();
    fireEvent.press(view.getByTestId('confirm-mock-date'));

    fireEvent.press(view.getByTestId('prep-start-date-field'));
    expect(view.getByTestId('material-date-picker-modal')).toBeTruthy();
    fireEvent.press(view.getByTestId('confirm-mock-date'));

    fireEvent.press(view.getByTestId('add-exam-button'));
    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'settings',
        patch: expect.objectContaining({
          primaryExamName: 'NEET UG 2027',
          exams: expect.arrayContaining([
            expect.objectContaining({ name: 'NEET UG 2027', targetDate: '2027-05-02' }),
            expect.objectContaining({
              name: 'UPSC CSE',
              targetDate: '2027-06-15',
              prepStartDate: '2026-10-01',
            }),
          ]),
        }),
      }),
    );

    // Dismiss via close button
    fireEvent.press(view.getByTestId('close-primary-exam-sheet'));
  });

  it('connects Study Planner today task status for completed, empty, and tomorrow-only states', () => {
    mockPlannerTasks = [];
    mockPlannerScheduleItems = [
      { id: 's1', category: 'task', title: 'Polity Revision', date: '2026-11-28', completed: false },
      { id: 's2', category: 'task', title: 'Tomorrow Mock', date: '2026-11-29', completed: false },
    ];
    mockPlannerScheduleCompletions = { 's1::2026-11-28': '2026-11-28T10:00:00Z' };

    const completedView = renderDashboard('light');
    expect(completedView.getByText('All tasks completed!')).toBeTruthy();
    completedView.unmount();

    mockPlannerScheduleItems = [
      { id: 's2', category: 'task', title: 'Tomorrow Mock', date: '2026-11-29', completed: false },
    ];
    mockPlannerScheduleCompletions = {};
    const emptyTodayView = renderDashboard('light');
    expect(emptyTodayView.getByText('No tasks planned today')).toBeTruthy();
  });

  it('switches Primary Exam immediately when another exam is selected under Your Exams', () => {
    mockExams = [
      { id: 'e1', name: 'NEET UG 2027', targetDate: '2027-05-02', prepStartDate: null },
      { id: 'e2', name: 'JEE Main', targetDate: '2027-01-24', prepStartDate: '2026-09-01' },
    ];
    mockPrimaryExamId = 'e1';

    const view = renderDashboard('light');
    fireEvent.press(view.getByTestId('primary-exam-countdown-circle'));
    fireEvent.press(view.getByTestId('exam-item-e2'));

    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'settings',
      patch: {
        exams: mockExams,
        primaryExamId: 'e2',
        primaryExamName: 'JEE Main',
        primaryExamDate: '2027-01-24',
        primaryExamPrepStartDate: '2026-09-01',
      },
    });
  });

  it('connects Boost and Journal navigation', () => {
    const view = renderDashboard('light');

    fireEvent.press(view.getByLabelText('Add Task'));
    expect(mockNavigate).toHaveBeenCalledWith('StudyPlanner');

    fireEvent.press(view.getByLabelText('Focus Lock'));
    expect(mockNavigate).toHaveBeenCalledWith('FocusLock');

    fireEvent.press(view.getByLabelText('Alarm'));
    expect(mockNavigate).toHaveBeenCalledWith('Alarm');

    fireEvent.press(view.getByLabelText('Focus Timer'));
    expect(view.getByTestId('focus-setup-modal')).toBeTruthy();
    fireEvent.press(view.getByTestId('focus-setup-continue'));
    expect(mockNavigate).toHaveBeenCalledWith('FocusCenter', {
      focusSession: { mode: 'timer', durationMinutes: 25, selection: null, tag: '', task: null },
    });

    mockNavigate.mockClear();
    fireEvent.press(view.getByLabelText('Boost'));
    expect(mockNavigate).toHaveBeenCalledWith('Boost');

    mockNavigate.mockClear();
    fireEvent.press(view.getByText('Journal'));
    expect(mockNavigate).toHaveBeenCalledWith('StudyJournal');
  });

  it('passes the selected duration through instead of replacing it with the saved preference', () => {
    const view = renderDashboard();

    fireEvent.press(view.getByLabelText('Focus Timer'));
    fireEvent.press(view.getByTestId('focus-setup-select-15'));
    fireEvent.press(view.getByTestId('focus-setup-continue'));

    expect(mockNavigate).toHaveBeenCalledWith('FocusCenter', {
      focusSession: { mode: 'timer', durationMinutes: 15, selection: null, tag: '', task: null },
    });
  });

  it('keeps the Owl and lantern interaction synchronized', () => {
    const view = renderDashboard('light');

    fireEvent.press(view.getByLabelText('Study Sakha Owl and lantern — tap to interact'));

    expect(view.getByText('Tap any orb around me to begin!')).toBeTruthy();
  });

  it('renders the orbit and production navigation in dark mode', () => {
    const view = renderDashboard('dark');

    expect(view.getByText('Add Task')).toBeTruthy();
    expect(view.getByText('Focus Lock')).toBeTruthy();
    expect(view.getByText('Focus Timer')).toBeTruthy();
    expect(view.getByText('Alarm')).toBeTruthy();
    expect(view.getByText('Boost')).toBeTruthy();
    expect(view.getByText('Journal')).toBeTruthy();
    expect(view.getByTestId('app-bottom-nav')).toBeTruthy();
  });
});
