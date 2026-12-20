import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Animated, Dimensions, Modal, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { FocusSessionSetupModal, type FocusSessionSetup } from '../components/FocusSessionSetupModal';
import type { State } from '../lib/store';

let mockState: Partial<State>;

jest.mock('../lib/store', () => ({
  useStore: () => ({ state: mockState }),
}));

jest.mock('../lib/focusLockSnapshot', () => ({
  readFocusLockSnapshot: jest.fn(async () => null),
}));

jest.mock('../lib/focusLockNative', () => ({
  focusLockNative: null,
}));

jest.mock('../lib/theme', () => ({
  useTheme: () => ({
    scheme: 'light',
    colors: {
      text: '#111111',
      textMuted: '#666666',
      surface: '#FFFFFF',
      surfaceAlt: '#F3F4F6',
      blue: '#2563EB',
      border: '#DDDDDD',
    },
  }),
}));

jest.mock('../components/ui', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Button: ({ label, onPress }: { label: string; onPress: () => void }) =>
      React.createElement(Pressable, { accessibilityRole: 'button', onPress }, React.createElement(Text, null, label)),
    Txt: ({ children }: { children: React.ReactNode }) => React.createElement(Text, null, children),
  };
});

jest.mock('@expo/vector-icons/Ionicons', () => ({ __esModule: true, default: () => null }));

function dateOffset(offset: number) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function setupModal(onClose = jest.fn(), onChange = jest.fn()) {
  const value = {
    mode: 'timer' as const,
    durationMinutes: 25,
    selection: null,
    tag: '',
    task: null,
  };
  return render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 24, right: 0, bottom: 20, left: 0 } }}>
      <FocusSessionSetupModal
        visible
        value={value}
        onChange={onChange}
        onClose={onClose}
        onContinue={jest.fn()}
      />
    </SafeAreaProvider>,
  );
}

function InteractiveSetupHarness({
  onContinue,
}: {
  onContinue: (value: FocusSessionSetup) => void;
}) {
  const [value, setValue] = React.useState<FocusSessionSetup>({
    mode: 'timer' as const,
    durationMinutes: 25,
    selection: null,
    tag: '',
    task: null,
  });
  return (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 24, right: 0, bottom: 20, left: 0 } }}>
      <FocusSessionSetupModal
        visible
        value={value}
        onChange={setValue}
        onClose={jest.fn()}
        onContinue={onContinue}
      />
    </SafeAreaProvider>
  );
}

function PomodoroSetupHarness({ onContinue }: { onContinue: (value: unknown) => void }) {
  const [value, setValue] = React.useState({
    mode: 'timer' as 'timer' | 'pomodoro',
    durationMinutes: 25,
    selection: null,
    tag: '',
    task: null,
  });
  return (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 24, right: 0, bottom: 20, left: 0 } }}>
      <FocusSessionSetupModal
        visible
        value={value}
        onChange={setValue as never}
        onClose={jest.fn()}
        onContinue={onContinue as never}
      />
    </SafeAreaProvider>
  );
}

describe('Focus Session Setup schedule picker', () => {
  beforeEach(() => {
    mockState = {
      storageReady: true,
      plannerScheduleItems: [
        { id: 'missed', category: 'Tasks', title: 'Missed Plan', date: dateOffset(-1) },
        { id: 'upcoming', category: 'Classes', title: 'Upcoming Plan', subject: 'Science', date: dateOffset(1), startTime: '07:30', endTime: '08:15' },
        { id: 'completed', category: 'Tasks', title: 'Completed Plan', date: dateOffset(-1) },
      ],
      plannerScheduleCompletions: {
        [`completed::${dateOffset(-1)}`]: dateOffset(-1),
      },
      plannerTaskStudySeconds: {},
    } as Partial<State>;
  });

  it('opens the schedule bottom sheet with only the selected Missed or Upcoming plans', () => {
    const view = setupModal();
    fireEvent.press(view.getByText('From Schedule'));

    expect(view.getByRole('tab', { name: 'Upcoming' })).toBeTruthy();
    expect(view.getByText('Upcoming Plan')).toBeTruthy();
    expect(view.queryByText('Missed Plan')).toBeNull();

    fireEvent.press(view.getByRole('tab', { name: 'Missed' }));
    expect(view.getByText('Missed Plan')).toBeTruthy();
    expect(view.queryByText('Upcoming Plan')).toBeNull();
  });

  it('includes persisted planner tasks that have not yet been migrated to calendar entries', () => {
    mockState = {
      storageReady: true,
      plannerScheduleItems: [],
      plannerTasks: [{
        id: 'planner-task-1',
        label: 'Rajasthan Geography',
        minutes: 385,
        category: 'Geography',
        completed: false,
        completedOn: null,
        targetDate: dateOffset(1),
        taskType: 'Study',
        priority: 'High',
        scope: 'daily',
        periodKey: dateOffset(1),
      }],
      plannerScheduleCompletions: {},
      plannerTaskStudySeconds: {},
    } as Partial<State>;

    const view = setupModal();
    fireEvent.press(view.getByText('From Schedule'));

    expect(view.getByText('Rajasthan Geography')).toBeTruthy();
    expect(view.getByText('Upcoming')).toBeTruthy();
  });

  it('shows the exact rendered Study Planner records for an active timed task and a future all-day task', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-20T09:18:00'));
    try {
      mockState = {
        storageReady: true,
        plannerScheduleItems: [
          {
            id: 'ras',
            category: 'Tasks',
            title: 'ras',
            subject: 'history',
            date: '2026-12-20',
            startTime: '09:00',
            endTime: '12:00',
            durationMinutes: 180,
            durationLabel: '180 min',
            recurrence: 'none',
            allDay: false,
          },
          {
            id: 'all',
            category: 'Tasks',
            title: 'all',
            subject: 'history',
            date: '2026-12-21',
            recurrence: 'none',
            allDay: true,
          },
        ],
        plannerTasks: [],
        plannerScheduleCompletions: {},
        plannerTaskStudySeconds: {},
      } as Partial<State>;

      const view = render(<InteractiveSetupHarness onContinue={jest.fn()} />);
      fireEvent.press(view.getByText('From Schedule'));

      expect(view.getByText('ras')).toBeTruthy();
      expect(view.getByText('all')).toBeTruthy();
      fireEvent.press(view.getByText('ras'));
      expect(view.getByText('ras')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('refreshes the shared Planner records when an already-mounted modal opens', () => {
    mockState = {
      storageReady: true,
      plannerScheduleItems: [
        {
          id: 'ras',
          category: 'Tasks',
          title: 'ras',
          subject: 'history',
          date: dateOffset(0),
          startTime: '09:00',
          endTime: '12:00',
          durationMinutes: 180,
          recurrence: 'none',
          allDay: false,
        },
        {
          id: 'all',
          category: 'Tasks',
          title: 'all',
          subject: 'history',
          date: dateOffset(1),
          recurrence: 'none',
          allDay: true,
        },
      ],
      plannerTasks: [],
      plannerScheduleCompletions: {},
      plannerTaskStudySeconds: {},
    } as Partial<State>;
    const value = {
      mode: 'timer' as const,
      durationMinutes: 25,
      selection: null,
      tag: '',
      task: null,
    };
    const view = render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 24, right: 0, bottom: 20, left: 0 } }}>
        <FocusSessionSetupModal
          visible={false}
          value={value}
          onChange={jest.fn()}
          onClose={jest.fn()}
          onContinue={jest.fn()}
        />
      </SafeAreaProvider>,
    );

    view.rerender(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 24, right: 0, bottom: 20, left: 0 } }}>
        <FocusSessionSetupModal
          visible
          value={value}
          onChange={jest.fn()}
          onClose={jest.fn()}
          onContinue={jest.fn()}
        />
      </SafeAreaProvider>,
    );
    fireEvent.press(view.getByText('From Schedule'));

    expect(view.getByText('ras')).toBeTruthy();
    expect(view.getByText('all')).toBeTruthy();
  });

  it('keeps the schedule subview at the expanded sheet height', () => {
    const view = setupModal();
    fireEvent.press(view.getByText('From Schedule'));

    const sheet = view.getByTestId('focus-session-sheet');
    const sheetStyle = StyleSheet.flatten(sheet.props.style);
    expect(sheetStyle.height).toBe(sheetStyle.maxHeight);
  });

  it('shows an explicit empty state for a tab with no matching plans', () => {
    mockState = {
      storageReady: true,
      plannerScheduleItems: [],
      plannerScheduleCompletions: {},
      plannerTaskStudySeconds: {},
    } as Partial<State>;
    const view = setupModal();
    fireEvent.press(view.getByText('From Schedule'));

    expect(view.getByText('No upcoming plans')).toBeTruthy();
    expect(view.getByText('Add a plan in Study Planner to see it here.')).toBeTruthy();

    fireEvent.press(view.getByRole('tab', { name: 'Missed' }));
    expect(view.getByText('No missed plans')).toBeTruthy();
    expect(view.getByText('You’re all caught up with past plans.')).toBeTruthy();
  });

  it('does not read planner schedules before store hydration completes', () => {
    mockState = { storageReady: false } as Partial<State>;
    const view = setupModal();

    fireEvent.press(view.getByText('From Schedule'));

    expect(view.getByText('Loading scheduled plans...')).toBeTruthy();
  });

  it('searches schedule times and maps a selected plan to its subject and occurrence', () => {
    const onChange = jest.fn();
    const view = setupModal(jest.fn(), onChange);
    fireEvent.press(view.getByText('From Schedule'));
    fireEvent.changeText(view.getByPlaceholderText('Search subject, topic or time...'), '07:30');

    expect(view.getByText('Upcoming Plan')).toBeTruthy();
    fireEvent.press(view.getByText('Upcoming Plan'));

    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      selection: 'schedule',
      tag: 'Science',
      tagType: 'subject',
      scheduleOccurrenceId: `upcoming::${dateOffset(1)}`,
      task: expect.objectContaining({ id: 'upcoming', subject: 'Science' }),
      durationMinutes: 45,
    }));
    expect(mockState.plannerScheduleItems?.find((item) => item.id === 'upcoming')?.durationMinutes).toBeUndefined();
  });

  it('keeps the empty task area content-sized through repeated schedule selection and clearing', () => {
    const onContinue = jest.fn();
    const view = render(<InteractiveSetupHarness onContinue={onContinue} />);
    const expectSetupScrollNotToGrow = () => {
      const setupScroll = view.UNSAFE_getAllByType(ScrollView).find((node) => {
        const style = StyleSheet.flatten(node.props.style);
        return style?.flexShrink === 1;
      });
      expect(StyleSheet.flatten(setupScroll?.props.style)).toMatchObject({
        flexGrow: 0,
        flexShrink: 1,
      });
    };

    expect(view.queryByLabelText('Remove scheduled plan')).toBeNull();
    expectSetupScrollNotToGrow();

    for (let attempt = 0; attempt < 3; attempt += 1) {
      fireEvent.press(view.getByText('From Schedule'));
      fireEvent.press(view.getByText('Upcoming Plan'));
      expect(view.getByLabelText('Remove scheduled plan')).toBeTruthy();
      expect(view.getByText('Upcoming Plan')).toBeTruthy();
      expectSetupScrollNotToGrow();

      fireEvent.press(view.getByLabelText('Remove scheduled plan'));
      expect(view.queryByLabelText('Remove scheduled plan')).toBeNull();
      expectSetupScrollNotToGrow();
      fireEvent.press(view.getByText('Continue to Full Focus'));
      expect(onContinue).toHaveBeenLastCalledWith(expect.objectContaining({
        selection: null,
        tag: '',
        tagType: undefined,
        task: null,
        scheduleOccurrenceId: undefined,
      }));
    }
  });

  it('shows completed plans, dismisses only the active subview, and resets its filters when reopened', () => {
    const onClose = jest.fn();
    const view = setupModal(onClose);
    fireEvent.press(view.getByText('From Schedule'));
    fireEvent.press(view.getByRole('tab', { name: 'Done' }));
    expect(view.getByText('Completed Plan')).toBeTruthy();

    fireEvent.press(view.getByLabelText('Close focus session setup backdrop'));
    expect(onClose).not.toHaveBeenCalled();
    expect(view.getByText('Focus Session')).toBeTruthy();

    fireEvent.press(view.getByText('Tag Manually'));
    fireEvent.press(view.getByLabelText('Close focus session setup backdrop'));
    expect(onClose).not.toHaveBeenCalled();
    expect(view.getByText('Focus Session')).toBeTruthy();

    fireEvent.press(view.getByText('Tag Manually'));
    fireEvent.press(view.getByLabelText('Close tag manually'));
    expect(onClose).not.toHaveBeenCalled();
    expect(view.getByText('Focus Session')).toBeTruthy();

    fireEvent.press(view.getByText('From Schedule'));
    expect(view.getByRole('tab', { name: 'Upcoming' }).props.accessibilityState.selected).toBe(true);
    expect(view.getByText('Upcoming Plan')).toBeTruthy();
    const sheetStyle = view.UNSAFE_getAllByType(Animated.View)
      .map((node) => StyleSheet.flatten(node.props.style))
      .find((style) => typeof style?.maxHeight === 'number');
    expect(sheetStyle?.maxHeight).toBeLessThan(Dimensions.get('window').height);
    fireEvent.press(view.getByLabelText('Close scheduled task list'));
    expect(view.getByText('Focus Session')).toBeTruthy();

    fireEvent.press(view.getByText('From Schedule'));
    const modal = view.UNSAFE_getByType(Modal);
    act(() => modal.props.onRequestClose());
    expect(onClose).not.toHaveBeenCalled();
    expect(view.getByText('Focus Session')).toBeTruthy();
  });

  it('passes custom Pomodoro focus, break and round values when continuing', () => {
    const onContinue = jest.fn();
    const view = render(<PomodoroSetupHarness onContinue={onContinue} />);
    fireEvent.press(view.getByText('Pomodoro'));
    fireEvent.press(view.getByText('50 / 10'));
    fireEvent.press(view.getByText('6×'));
    fireEvent.press(view.getByText('Continue to Full Focus'));
    expect(onContinue).toHaveBeenCalledWith(expect.objectContaining({
      mode: 'pomodoro',
      pomodoro: { focusMinutes: 50, breakMinutes: 10, rounds: 6 },
      durationMinutes: 300,
    }));
  });
});
