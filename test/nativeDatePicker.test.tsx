import React from 'react';
import { act, render } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Platform } from 'react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { NativeDatePicker } from '../components/NativeSchedulePickers';

jest.mock('@react-native-community/datetimepicker', () => ({
  DateTimePickerAndroid: { open: jest.fn() },
}));

beforeEach(() => {
  jest.mocked(DateTimePickerAndroid.open).mockReset();
});

describe('Android native calendar picker', () => {
  it('opens the system Android calendar and saves a selected date across the year boundary', () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
    const onSave = jest.fn();
    const onCancel = jest.fn();

    try {
      render(
        <NativeDatePicker
          visible
          value="2026-12-31"
          parseDate={(value) => {
            const [year, month, day] = value.split('-').map(Number);
            return new Date(year, month - 1, day);
          }}
          formatDate={(date) =>
            `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
          }
          onSave={onSave}
          onCancel={onCancel}
        />,
      );

      expect(DateTimePickerAndroid.open).toHaveBeenCalledWith(
        expect.objectContaining({
          value: new Date(2026, 11, 31),
          mode: 'date',
          design: 'default',
          positiveButton: { label: 'OK' },
          negativeButton: { label: 'Cancel' },
        }),
      );

      const options = jest.mocked(DateTimePickerAndroid.open).mock.calls[0][0];
      act(() =>
        options.onChange?.(
          { type: 'set', nativeEvent: { timestamp: new Date(2027, 0, 1).getTime(), utcOffset: 0 } },
          new Date(2027, 0, 1),
        ),
      );
      expect(onSave).toHaveBeenCalledWith('2027-01-01');
      expect(onCancel).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
    }
  });

  it('uses today when a saved or new alarm date does not parse to a valid Date', () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });

    try {
      render(
        <NativeDatePicker
          visible
          value="invalid-date"
          parseDate={() => new Date(Number.NaN)}
          formatDate={(date) => date.toISOString()}
          onSave={jest.fn()}
          onCancel={jest.fn()}
        />,
      );

      const initialDate = jest.mocked(DateTimePickerAndroid.open).mock.calls[0][0].value;
      expect(initialDate).toBeInstanceOf(Date);
      expect(Number.isFinite(initialDate.getTime())).toBe(true);
    } finally {
      Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
    }
  });

  it('does not save a date when the Android picker is dismissed', () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
    const onSave = jest.fn();
    const onCancel = jest.fn();

    try {
      render(
        <NativeDatePicker
          visible
          value="2026-12-31"
          parseDate={(value) => {
            const [year, month, day] = value.split('-').map(Number);
            return new Date(year, month - 1, day);
          }}
          formatDate={(date) => date.toISOString()}
          onSave={onSave}
          onCancel={onCancel}
        />,
      );

      const options = jest.mocked(DateTimePickerAndroid.open).mock.calls[0][0];
      act(() => options.onChange?.({ type: 'dismissed', nativeEvent: { timestamp: 0, utcOffset: 0 } }));

      expect(onSave).not.toHaveBeenCalled();
      expect(onCancel).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
    }
  });

  it('does not reopen the native dialog during rerenders while it is still visible', () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });

    try {
      const picker = render(
        <NativeDatePicker
          visible
          value="2026-12-31"
          parseDate={(value) => new Date(`${value}T00:00:00`)}
          formatDate={(date) => date.toISOString()}
          onSave={jest.fn()}
          onCancel={jest.fn()}
        />,
      );

      picker.rerender(
        <NativeDatePicker
          visible
          value="2026-12-31"
          parseDate={(value) => new Date(`${value}T00:00:00`)}
          formatDate={(date) => date.toISOString()}
          onSave={jest.fn()}
          onCancel={jest.fn()}
        />,
      );

      expect(DateTimePickerAndroid.open).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
    }
  });

  it('reports a synchronous native open failure and dismisses the picker flow', () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
    const onError = jest.fn();
    const onCancel = jest.fn();
    jest.mocked(DateTimePickerAndroid.open).mockImplementationOnce(() => {
      throw new Error('Native picker failed');
    });

    try {
      render(
        <NativeDatePicker
          visible
          value="2026-12-31"
          parseDate={(value) => new Date(`${value}T00:00:00`)}
          formatDate={(date) => date.toISOString()}
          onSave={jest.fn()}
          onCancel={onCancel}
          onError={onError}
        />,
      );

      expect(onError).toHaveBeenCalledWith(new Error('Native picker failed'));
      expect(onCancel).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(Platform, 'OS', { configurable: true, value: originalOS });
    }
  });
});
