import React from 'react';
import { Modal, Platform, ScrollView } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { DailyLimitBottomSheet } from '../components/DailyLimitBottomSheet';
import { NormalSchedulesBottomSheet } from '../components/NormalSchedulesBottomSheet';

jest.mock('lucide-react-native', () => ({
  Pencil: () => null,
  Trash2: () => null,
}));

describe('App Management bottom sheets', () => {
  it('uses the Study Planner time picker for both fields without closing the schedule sheet', () => {
    const onSaveSchedule = jest.fn();
    const view = render(
      <NormalSchedulesBottomSheet
        visible
        schedules={[]}
        onClose={jest.fn()}
        onToggleSchedule={jest.fn()}
        onSaveSchedule={onSaveSchedule}
        onDeleteSchedule={jest.fn()}
      />,
    );

    fireEvent.press(view.getByText('+ Add Schedule'));
    fireEvent.press(view.getByLabelText('Choose start time'));
    expect(view.getByText('Start Time • Tap hour (minutes open auto)')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Enter time manually'));
    fireEvent.changeText(view.getByLabelText('Manual hour'), '8');
    fireEvent.changeText(view.getByLabelText('Manual minute'), '15');
    fireEvent.press(view.getByText('AM'));
    fireEvent.press(view.getAllByText('OK').at(-1)!);
    expect(view.getByText('8:15 AM')).toBeTruthy();
    expect(view.UNSAFE_getAllByType(Modal).some((modal) => modal.props.visible)).toBe(true);

    fireEvent.press(view.getByLabelText('Choose end time'));
    expect(view.getByText('End Time • Tap hour (minutes open auto)')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Enter time manually'));
    fireEvent.changeText(view.getByLabelText('Manual hour'), '5');
    fireEvent.changeText(view.getByLabelText('Manual minute'), '45');
    fireEvent.press(view.getByText('PM'));
    fireEvent.press(view.getAllByText('OK').at(-1)!);
    expect(view.getByText('5:45 PM')).toBeTruthy();
    expect(view.UNSAFE_getAllByType(Modal).some((modal) => modal.props.visible)).toBe(true);
    expect(onSaveSchedule).not.toHaveBeenCalled();

    fireEvent.changeText(view.getByLabelText('Schedule label'), 'Evening revision');
    fireEvent.press(view.getByText('Save Schedule'));
    expect(onSaveSchedule).toHaveBeenCalledWith(expect.objectContaining({ startTime: '08:15', endTime: '17:45', label: 'Evening revision' }), undefined);

    view.rerender(
      <NormalSchedulesBottomSheet
        visible
        schedules={[{ id: 'saved', label: 'Evening revision', startTime: '08:15', endTime: '17:45', days: [1, 3, 5], enabled: true }]}
        onClose={jest.fn()}
        onToggleSchedule={jest.fn()}
        onSaveSchedule={onSaveSchedule}
        onDeleteSchedule={jest.fn()}
      />,
    );
    fireEvent.press(view.getByLabelText('Edit Evening revision'));
    fireEvent.press(view.getByLabelText('Choose start time'));
    fireEvent.press(view.getByLabelText('Enter time manually'));
    fireEvent.changeText(view.getByLabelText('Manual hour'), '9');
    fireEvent.changeText(view.getByLabelText('Manual minute'), '30');
    fireEvent.press(view.getByText('AM'));
    fireEvent.press(view.getAllByText('OK').at(-1)!);
    fireEvent.press(view.getByLabelText('Choose end time'));
    fireEvent.press(view.getByLabelText('Enter time manually'));
    fireEvent.changeText(view.getByLabelText('Manual hour'), '6');
    fireEvent.changeText(view.getByLabelText('Manual minute'), '0');
    fireEvent.press(view.getByText('PM'));
    fireEvent.press(view.getAllByText('OK').at(-1)!);
    fireEvent.press(view.getByText('Update'));
    expect(onSaveSchedule).toHaveBeenLastCalledWith(expect.objectContaining({ startTime: '09:30', endTime: '18:00' }), 'saved');
  });

  it('keeps schedule label text and save/cancel controls in a scrollable keyboard-persistent sheet', () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const view = render(
      <NormalSchedulesBottomSheet
        visible
        schedules={[]}
        onClose={jest.fn()}
        onToggleSchedule={jest.fn()}
        onSaveSchedule={jest.fn()}
        onDeleteSchedule={jest.fn()}
      />,
    );
    fireEvent.press(view.getByText('+ Add Schedule'));
    const input = view.getByLabelText('Schedule label');
    fireEvent.changeText(input, 'Morning study');
    expect(view.getByLabelText('Schedule label').props.value).toBe('Morning study');
    expect(view.UNSAFE_getByType(ScrollView).props.keyboardShouldPersistTaps).toBe('handled');
    expect(view.getByText('Save Schedule')).toBeTruthy();
    expect(view.getByText('Cancel')).toBeTruthy();
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
  });

  it('keeps the custom limit input and save action in a scrollable keyboard-persistent sheet', () => {
    const onSave = jest.fn();
    const view = render(
      <DailyLimitBottomSheet
        visible
        appName="Calendar"
        currentLimitMinutes={30}
        onClose={jest.fn()}
        onSave={onSave}
      />,
    );
    const input = view.getByLabelText('Custom minutes');
    expect(input.props.value).toBe('30');
    fireEvent.changeText(input, '75');
    expect(view.UNSAFE_getByType(ScrollView).props.keyboardShouldPersistTaps).toBe('handled');
    fireEvent.press(view.getByText('Save Daily Limit'));
    expect(onSave).toHaveBeenCalledWith(75);
    expect(view.getByLabelText('Custom minutes').props.value).toBe('75');
  });
});
