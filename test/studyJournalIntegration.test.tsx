import React from 'react';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SSDSThemeProvider } from '../lib/ssds';
import { ThemeProvider } from '../lib/theme';
import { StudyJournalModule } from '../screens/StudyJournal';

const mockDispatch = jest.fn();
const mockGoBack = jest.fn();
let mockScheme: 'light' | 'dark' = 'light';

jest.mock(
  '@react-native-async-storage/async-storage',
  () => require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: mockGoBack }),
}));
jest.mock('../lib/store', () => ({
  dayKey: () => '2026-11-28',
  getUserScopedStorageKey: (key: string, userId: string) => `${key}:user:${encodeURIComponent(userId)}`,
  useStore: () => ({
    state: {
      user: { id: 'journal-user' },
      plannerTasks: [
        { targetDate: '2026-11-28', completed: true },
        { targetDate: '2026-11-28', completed: false },
      ],
      focusHistory: [
        { id: 'study-1', date: '2026-11-28', sessionType: 'study', status: 'completed' },
        { id: 'break-1', date: '2026-11-28', sessionType: 'break', status: 'completed' },
        { id: 'interrupted-1', date: '2026-11-28', sessionType: 'study', status: 'interrupted' },
      ],
      settings: {
        dailyGoalMin: 100,
        themeMode: mockScheme,
        accentColor: 'indigo',
        customAccentHex: null,
        textScale: 1,
        displayScaling: 100,
        reduceMotion: false,
        animationIntensity: 'balanced',
        layoutDensity: 'comfortable',
        highContrast: false,
        backgroundId: 'none',
        backgroundOpacity: 100,
        overlayIntensity: 0,
      },
    },
    todayMinutes: 90,
    dispatch: mockDispatch,
  }),
}));
const entriesKey = 'study_sakha_journal_entries_v1:user:journal-user';

function renderJournal() {
  return render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 44, right: 0, bottom: 34, left: 0 } }}>
      <ThemeProvider mode={mockScheme}>
        <SSDSThemeProvider>
          <StudyJournalModule />
        </SSDSThemeProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

describe('Study Journal integration', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    mockScheme = 'light';
    await AsyncStorage.clear();
  });

  it('uses live study data and persists draft edits without duplicating the entry', async () => {
    let view = renderJournal();
    await waitFor(async () => {
      expect(await AsyncStorage.getItem(entriesKey)).toBe('[]');
    });

    expect(view.getByText('1h 30m')).toBeTruthy();
    expect(view.getByText('1/2')).toBeTruthy();
    expect(view.getByText('1 (90%)')).toBeTruthy();

    fireEvent.press(view.getByText(/Write Today's Reflection/));
    fireEvent.press(view.getByText('Save as Draft'));
    await waitFor(async () => {
      const saved = await AsyncStorage.getItem(entriesKey);
      expect(saved).not.toBeNull();
      expect(JSON.parse(saved ?? '[]')).toHaveLength(1);
    });
    const firstSave = JSON.parse((await AsyncStorage.getItem(entriesKey)) ?? '[]') as { id: string }[];
    view.unmount();
    view = renderJournal();

    fireEvent.press(await view.findByText(/Continue Draft/));
    fireEvent.press(view.getByText('Good'));
    fireEvent.press(view.getByText('Save as Draft'));

    await waitFor(async () => {
      const saved = JSON.parse((await AsyncStorage.getItem(entriesKey)) ?? '[]') as {
        id: string;
        mood: number | null;
      }[];
      expect(saved).toHaveLength(1);
      expect(saved[0].id).toBe(firstSave[0].id);
      expect(saved[0].mood).toBe(4);
    });

    fireEvent.press(view.getByText('Daily study reflection recorded.'));
    fireEvent.press(view.getByText(/Delete Entry/));
    fireEvent.press(view.getByText('Delete'));
    await waitFor(async () => {
      expect(await AsyncStorage.getItem(entriesKey)).toBe('[]');
    });
  });

  it('navigates to Calendar and Insights and uses the app dark theme', async () => {
    mockScheme = 'dark';
    const view = renderJournal();
    await view.findByText('My Learning Journey');
    await waitFor(async () => {
      expect(await AsyncStorage.getItem(entriesKey)).toBe('[]');
    });

    const title = view.getByText('My Learning Journey');
    expect(StyleSheet.flatten(title.props.style).color).toBe('#F1F5F9');

    fireEvent.press(view.getByText('View Calendar'));
    expect(await view.findByText('Mood Calendar')).toBeTruthy();
    fireEvent.press(view.getByText('Insights'));
    expect(await view.findByText('Mood Trends')).toBeTruthy();
  });

  it('returns to Dashboard through the screen Back button', async () => {
    const view = renderJournal();
    await view.findByText('My Learning Journey');
    fireEvent.press(view.getByLabelText('Back to Study Sakha'));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });
});
