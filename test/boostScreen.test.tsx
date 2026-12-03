import React from 'react';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { BoostCentreModule } from '../screens/BoostScreen';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(),
    removeItem: jest.fn(),
  },
}));

function createStorageAdapter() {
  const values = new Map<string, string>();
  return {
    getItem: jest.fn(async (key: string) => values.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      values.set(key, value);
    }),
    values,
  };
}

afterEach(() => {
    jest.useRealTimers();
});

async function renderBoost(storageAdapter?: ReturnType<typeof createStorageAdapter>) {
  const view = render(<BoostCentreModule storageAdapter={storageAdapter} />);
  await act(async () => {
    await Promise.resolve();
  });
  return view;
}

describe('Boost Centre', () => {
  it('opens each wellness module and returns to the centre with Back', async () => {
    const view = await renderBoost();

    fireEvent.press(view.getByText('Hydration Tracker', { exact: true }));
    expect(view.getByText('Daily Water Companion')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Go Back'));

    fireEvent.press(view.getByText('Body Movement', { exact: true }));
    fireEvent.press(view.getByText('Morning Movement', { exact: true }));
    expect(view.getByText('Gentle Start to Your Day')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Go Back'));
    fireEvent.press(view.getByLabelText('Go Back'));

    fireEvent.press(view.getAllByText('Meditation', { exact: true })[0]);
    fireEvent.press(view.getByText('Morning Meditation', { exact: true }));
    expect(view.getByText('Clarity & Positivity')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Go Back'));
    fireEvent.press(view.getByLabelText('Go Back'));

    fireEvent.press(view.getByText('Eye Care Centre', { exact: true }));
    expect(view.getByText('Visual Comfort & Rest')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Go Back'));

    fireEvent.press(view.getByText('Sleep Wellness', { exact: true }));
    expect(view.getByText('Sleep Wellness Insights')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Go Back'));
    expect(view.getByText('WELLNESS MODULES')).toBeTruthy();
  });

  it('adds, edits, and deletes hydration entries and persists the resulting state', async () => {
    const storageAdapter = createStorageAdapter();
    const view = await renderBoost(storageAdapter);

    fireEvent.press(view.getByText('Hydration Tracker'));
    fireEvent.press(view.getByText('+150ml'));
    fireEvent.press(view.getAllByLabelText('Edit hydration entry')[0]);
    fireEvent.changeText(view.getByLabelText('Water amount in ml'), '500');
    fireEvent.press(view.getByText('Save Entry'));

    fireEvent.press(view.getAllByLabelText('Delete hydration entry')[0]);

    await waitFor(() => expect(storageAdapter.setItem).toHaveBeenCalled());
    const savedState = JSON.parse(
      storageAdapter.values.get('study_sakha_boost_centre_v1') ?? '{}',
    );
    expect(savedState.hydration.logsByDate[savedState.hydration.selectedDate]).toHaveLength(3);
    expect(
      savedState.hydration.logsByDate[savedState.hydration.selectedDate].reduce(
        (total: number, entry: { amountMl: number }) => total + entry.amountMl,
        0,
      ),
    ).toBe(750);

    view.unmount();
    const restoredView = await renderBoost(storageAdapter);
    fireEvent.press(restoredView.getByText('Hydration Tracker', { exact: true }));
    expect(restoredView.getAllByLabelText('Edit hydration entry')).toHaveLength(3);
  });

  it('calculates overnight sleep duration and supports editing and deleting the record', async () => {
    const storageAdapter = createStorageAdapter();
    const view = await renderBoost(storageAdapter);

    fireEvent.press(view.getByText('Sleep Wellness'));
    fireEvent.press(view.getByText('Log Sleep'));
    fireEvent.changeText(view.getByDisplayValue('23:00'), '23:30');
    fireEvent.changeText(view.getByDisplayValue('06:30'), '07:00');
    expect(view.getAllByText('7h 30m').length).toBeGreaterThan(0);
    fireEvent.press(view.getByText('Save Record'));

    await waitFor(() => {
      const savedState = JSON.parse(
        storageAdapter.values.get('study_sakha_boost_centre_v1') ?? '{}',
      );
      expect(savedState.sleep.logs[0].durationMins).toBe(450);
    });

    fireEvent.press(view.getAllByLabelText('Edit sleep record')[0]);
    fireEvent.changeText(view.getByDisplayValue('07:00'), '07:15');
    fireEvent.press(view.getByText('Save Record'));
    fireEvent.press(view.getAllByLabelText('Delete sleep record')[0]);
    fireEvent.press(view.getByText('Delete'));

    await waitFor(() => {
      const savedState = JSON.parse(
        storageAdapter.values.get('study_sakha_boost_centre_v1') ?? '{}',
      );
      expect(savedState.sleep.logs).toHaveLength(7);
    });
  });

  it('switches theme and retains the selection', async () => {
    const storageAdapter = createStorageAdapter();
    const view = await renderBoost(storageAdapter);

    fireEvent.press(view.getByLabelText('Switch Theme'));
    fireEvent.press(view.getByLabelText('Wellness Profile'));
    expect(view.getByText('dark')).toBeTruthy();

    await waitFor(() => expect(storageAdapter.setItem).toHaveBeenCalled());
    view.unmount();
    const restoredView = await renderBoost(storageAdapter);
    fireEvent.press(restoredView.getByLabelText('Wellness Profile'));
    expect(restoredView.getByText('dark')).toBeTruthy();
  });

  it('runs and pauses a guided movement session', async () => {
    jest.useFakeTimers();
    const view = await renderBoost();

    fireEvent.press(view.getByText('Body Movement', { exact: true }));
    fireEvent.press(view.getByText('Morning Movement', { exact: true }));
    fireEvent.press(view.getAllByText('Start')[0]);
    expect(view.getByText('01:00')).toBeTruthy();

    fireEvent.press(view.getByLabelText('Pause session'));
    act(() => jest.advanceTimersByTime(1000));
    expect(view.getByText('01:00')).toBeTruthy();

    fireEvent.press(view.getByLabelText('Resume session'));
    act(() => jest.advanceTimersByTime(1000));
    expect(view.getByText('00:59')).toBeTruthy();
    fireEvent.press(view.getByText('Next'));
    expect(view.getByText('Side Body Lengthening')).toBeTruthy();
    expect(view.getByText('01:15')).toBeTruthy();

    view.unmount();
  });

  it('runs and pauses a guided meditation session', async () => {
    jest.useFakeTimers();
    const view = await renderBoost();

    fireEvent.press(view.getAllByText('Meditation', { exact: true })[0]);
    fireEvent.press(view.getByText('Morning Meditation', { exact: true }));
    fireEvent.press(view.getAllByText('Begin')[0]);
    expect(view.getByText('05:00')).toBeTruthy();

    fireEvent.press(view.getByLabelText('Pause session'));
    act(() => jest.advanceTimersByTime(1000));
    expect(view.getByText('05:00')).toBeTruthy();

    fireEvent.press(view.getByLabelText('Resume session'));
    act(() => jest.advanceTimersByTime(1000));
    expect(view.getByText('04:59')).toBeTruthy();

    view.unmount();
  });

  it('completes the timed eye-care activity and records it', async () => {
    jest.useFakeTimers();
    const storageAdapter = createStorageAdapter();
    const view = await renderBoost(storageAdapter);

    fireEvent.press(view.getByText('Eye Care Centre', { exact: true }));
    fireEvent.press(view.getByText('Start 20-Second Visual Guide'));
    expect(view.getByText('00:20')).toBeTruthy();
    act(() => jest.advanceTimersByTime(20_000));
    expect(view.getByText('VISUAL BREAK COMPLETE')).toBeTruthy();

    await waitFor(() => {
      const savedState = JSON.parse(
        storageAdapter.values.get('study_sakha_boost_centre_v1') ?? '{}',
      );
      expect(savedState.eyecare.completedToday).toHaveLength(1);
    });

    view.unmount();
  });
});
