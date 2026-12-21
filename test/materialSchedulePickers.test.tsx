import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { MaterialDatePickerModal, MaterialTimePickerModal } from '../components/MaterialSchedulePickers';

describe('Material schedule picker dialogs', () => {
  it('confirms a locally selected calendar date for the requested endpoint', () => {
    const onConfirm = jest.fn();
    const view = render(
      <MaterialDatePickerModal
        visible
        target="end"
        value={new Date(2026, 11, 13)}
        onCancel={jest.fn()}
        onConfirm={onConfirm}
      />,
    );

    fireEvent.press(view.getByLabelText('17 December 2026'));
    fireEvent.press(view.getByText('OK'));

    expect(onConfirm).toHaveBeenCalledWith(new Date(2026, 11, 17));
    expect(view.getByText('END DATE')).toBeTruthy();
  });

  it('disables and clamps dates after maxDate when maxDate is provided', () => {
    const onConfirm = jest.fn();
    const view = render(
      <MaterialDatePickerModal
        visible
        target="start"
        value={new Date(2026, 11, 25)}
        maxDate={new Date(2026, 11, 21)}
        onCancel={jest.fn()}
        onConfirm={onConfirm}
      />,
    );

    fireEvent.press(view.getByLabelText('25 December 2026'));
    fireEvent.press(view.getByText('OK'));
    expect(onConfirm).toHaveBeenCalledWith(new Date(2026, 11, 21));
  });

  it('accepts clamped manual time and AM/PM as minutes after midnight', () => {
    const onConfirm = jest.fn();
    const view = render(
      <MaterialTimePickerModal
        visible
        target="start"
        valueMinutes={9 * 60 + 24}
        onCancel={jest.fn()}
        onConfirm={onConfirm}
      />,
    );

    expect(view.getByText('09')).toBeTruthy();
    expect(view.getByText('24')).toBeTruthy();

    fireEvent.press(view.getByLabelText('Enter time manually'));
    fireEvent.changeText(view.getByLabelText('Manual hour'), '13');
    fireEvent.changeText(view.getByLabelText('Manual minute'), '75');
    fireEvent.press(view.getByText('PM'));
    fireEvent.press(view.getByText('OK'));

    expect(onConfirm).toHaveBeenCalledWith(12 * 60 + 59);
  });
});
