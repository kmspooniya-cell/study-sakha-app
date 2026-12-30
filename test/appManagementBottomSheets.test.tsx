import React from 'react';
import { Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { DailyLimitBottomSheet } from '../components/DailyLimitBottomSheet';
import {
  NormalSchedulesBottomSheet,
  type StudyPlannerTimePickerBridgeProps,
} from '../components/NormalSchedulesBottomSheet';

jest.mock('lucide-react-native', () => ({
  Pencil: () => null,
  Trash2: () => null,
}));

describe('App Management bottom sheets', () => {
  it('reuses one Study Planner picker for both schedule times without closing the parent sheet', () => {
    const onSaveSchedule = jest.fn();
    let pickerProps: StudyPlannerTimePickerBridgeProps | undefined;
    const view = render(
      <NormalSchedulesBottomSheet
        visible
        schedules={[]}
        onClose={jest.fn()}
        onToggleSchedule={jest.fn()}
        onSaveSchedule={onSaveSchedule}
        onDeleteSchedule={jest.fn()}
        renderStudyPlannerTimePicker={(props) => {
          pickerProps = props;
          return (
            <View testID="planner-picker-bridge">
              <Text>{props.visible ? props.title : 'Picker closed'}</Text>
              <Pressable testID="confirm-planner-time" onPress={() => props.onConfirmHHMM('08:15')} />
            </View>
          );
        }}
      />,
    );

    fireEvent.press(view.getByText('+ Add Schedule'));
    fireEvent.press(view.getByLabelText('Choose start time'));
    expect(pickerProps?.visible).toBe(true);
    expect(pickerProps?.title).toBe('Start Time (Block)');
    fireEvent.press(view.getByTestId('confirm-planner-time'));
    expect(view.getByText('8:15 AM')).toBeTruthy();
    expect(view.UNSAFE_getByType(Modal).props.visible).toBe(true);

    fireEvent.press(view.getByLabelText('Choose end time'));
    expect(pickerProps?.title).toBe('End Time (Unblock)');
    act(() => pickerProps?.onConfirmHHMM('17:45'));
    expect(view.getByText('5:45 PM')).toBeTruthy();
    expect(view.UNSAFE_getByType(Modal).props.visible).toBe(true);
    expect(onSaveSchedule).not.toHaveBeenCalled();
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
        renderStudyPlannerTimePicker={() => null}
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
