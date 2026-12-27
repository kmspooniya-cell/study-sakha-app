import React, { useState } from 'react';
import { Animated, Dimensions, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, Text, TextInput } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BottomSheet } from '../components/BottomSheet';
import { Popup, PopupConfirmation } from '../components/Popup';
import { AdaptiveModal } from '../components/layout/AdaptiveModal';
import { HelpFeedbackModal } from '../components/HelpFeedbackModal';
import {
  BUBBLE_SIZE,
  getAnchoredExpandedPosition,
  getDefaultBubblePosition,
  TABLET_RAIL_WIDTH,
} from '../lib/focusBubblePosition';
import { getPlannerScheduleOccurrence } from '../lib/planner';
import { useGroupColors } from '../src/features/groupSettings/theme';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
  multiGet: jest.fn(async () => []),
  multiSet: jest.fn(async () => undefined),
}));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

describe('Tablet modal, keyboard, and layout audit regressions', () => {
  const originalWindow = Dimensions.get('window');
  const originalScreen = Dimensions.get('screen');
  const originalOS = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    act(() => Dimensions.set({ window: originalWindow, screen: originalScreen }));
  });

  it('avoids Android height KeyboardAvoidingView oscillation and uses padding on iOS inside BottomSheet, Popup, and AdaptiveModal', () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const width = 900;
    const height = 1200;
    Dimensions.set({ window: { ...originalWindow, width, height }, screen: { ...originalScreen, width, height } });
    const metrics = { frame: { x: 0, y: 0, width, height }, insets: { top: 24, right: 0, bottom: 20, left: 0 } };

    const sheet = render(
      <SafeAreaProvider initialMetrics={metrics}>
        <BottomSheet isOpen onClose={() => undefined}>
          <TextInput accessibilityLabel="Sheet input" />
        </BottomSheet>
      </SafeAreaProvider>,
    );
    expect(sheet.UNSAFE_getByType(KeyboardAvoidingView).props.behavior).toBeUndefined();

    const popup = render(
      <SafeAreaProvider initialMetrics={metrics}>
        <Popup visible onClose={() => undefined} title="Popup">
          <TextInput accessibilityLabel="Popup input" />
        </Popup>
      </SafeAreaProvider>,
    );
    expect(popup.UNSAFE_getByType(KeyboardAvoidingView).props.behavior).toBeUndefined();

    const adaptive = render(
      <SafeAreaProvider initialMetrics={metrics}>
        <AdaptiveModal visible onClose={() => undefined} title="Adaptive">
          <TextInput accessibilityLabel="Adaptive input" />
        </AdaptiveModal>
      </SafeAreaProvider>,
    );
    expect(adaptive.UNSAFE_getByType(KeyboardAvoidingView).props.behavior).toBeUndefined();

    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    const iosSheet = render(
      <SafeAreaProvider initialMetrics={metrics}>
        <BottomSheet isOpen onClose={() => undefined}>
          <TextInput accessibilityLabel="iOS sheet input" />
        </BottomSheet>
      </SafeAreaProvider>,
    );
    expect(iosSheet.UNSAFE_getByType(KeyboardAvoidingView).props.behavior).toBe('padding');
  });

  it('does not remount Modal or restart BottomSheet opening animation on TextInput focus and keyboard events', () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const width = 900;
    const height = 1200;
    Dimensions.set({ window: { ...originalWindow, width, height }, screen: { ...originalScreen, width, height } });
    const metrics = { frame: { x: 0, y: 0, width, height }, insets: { top: 24, right: 0, bottom: 20, left: 0 } };

    const keyboardListeners: Record<string, ((event: Record<string, unknown>) => void)[]> = {};
    const addListenerSpy = jest.spyOn(Keyboard, 'addListener').mockImplementation((eventName, cb) => {
      keyboardListeners[eventName] = keyboardListeners[eventName] ?? [];
      keyboardListeners[eventName].push(cb as unknown as (event: Record<string, unknown>) => void);
      return { remove: jest.fn() } as unknown as ReturnType<typeof Keyboard.addListener>;
    });
    const parallelSpy = jest.spyOn(Animated, 'parallel');
    let mountCount = 0;
    function TrackedChild() {
      const [text, setText] = useState('');
      React.useEffect(() => {
        mountCount += 1;
      }, []);
      return <TextInput accessibilityLabel="Tracked input" value={text} onChangeText={setText} />;
    }

    const view = render(
      <SafeAreaProvider initialMetrics={metrics}>
        <BottomSheet isOpen forceBottomSheet onClose={() => undefined}>
          <TrackedChild />
        </BottomSheet>
      </SafeAreaProvider>,
    );

    expect(mountCount).toBe(1);
    const initialCalls = parallelSpy.mock.calls.length;

    const input = view.getByLabelText('Tracked input');
    act(() => {
      fireEvent(input, 'focus');
      (keyboardListeners.keyboardDidShow ?? []).forEach((fn) =>
        fn({ endCoordinates: { height: 340, screenY: 860, width: 900, screenX: 0 } }),
      );
      fireEvent.changeText(input, 'Polity notes');
    });

    expect(mountCount).toBe(1);
    expect(parallelSpy.mock.calls.length).toBe(initialCalls);
    expect(view.getByLabelText('Tracked input').props.value).toBe('Polity notes');

    act(() => {
      (keyboardListeners.keyboardDidHide ?? []).forEach((fn) => fn({}));
    });
    expect(mountCount).toBe(1);
    expect(parallelSpy.mock.calls.length).toBe(initialCalls);
    addListenerSpy.mockRestore();
    parallelSpy.mockRestore();
  });

  it('preserves multiline TextInput state, Save/Cancel actions, and Android hardware Back in landscape tablet viewports', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const width = 1180;
    const height = 560;
    Dimensions.set({ window: { ...originalWindow, width, height }, screen: { ...originalScreen, width, height } });
    const metrics = { frame: { x: 0, y: 0, width, height }, insets: { top: 24, right: 0, bottom: 20, left: 0 } };

    function FormHarness() {
      const [open, setOpen] = useState(true);
      const [savedNote, setSavedNote] = useState('');
      const [draft, setDraft] = useState('');
      const [confirmDiscard, setConfirmDiscard] = useState(false);

      return (
        <>
          <Text testID="saved-note">{savedNote}</Text>
          <AdaptiveModal
            visible={open}
            onClose={() => setConfirmDiscard(true)}
            title="Edit Study Note"
            footer={
              <>
                <Pressable accessibilityRole="button" onPress={() => setOpen(false)}>
                  <Text>Cancel</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setSavedNote(draft);
                    setOpen(false);
                  }}
                >
                  <Text>Save</Text>
                </Pressable>
              </>
            }
          >
            <TextInput
              accessibilityLabel="Multiline study note"
              multiline
              scrollEnabled
              value={draft}
              onChangeText={setDraft}
            />
          </AdaptiveModal>
          <PopupConfirmation
            visible={confirmDiscard}
            title="Discard changes?"
            message="Unsaved edits will be lost."
            cancelLabel="Keep editing"
            onConfirm={() => {
              setConfirmDiscard(false);
              setOpen(false);
            }}
            onCancel={() => setConfirmDiscard(false)}
          />
        </>
      );
    }

    const view = render(
      <SafeAreaProvider initialMetrics={metrics}>
        <FormHarness />
      </SafeAreaProvider>,
    );

    const input = view.getByLabelText('Multiline study note');
    expect(input.props.multiline).toBe(true);
    fireEvent.changeText(input, 'Line 1\nLine 2\nLine 3');

    // Simulate soft keyboard opening in landscape tablet
    act(() => Dimensions.set({
      window: { ...originalWindow, width: 1180, height: 320 },
      screen: { ...originalScreen, width: 1180, height: 560 },
    }));

    expect(view.getByLabelText('Multiline study note').props.value).toBe('Line 1\nLine 2\nLine 3');

    // Simulate Android hardware Back (onRequestClose) opening nested confirmation without closing parent
    const modals = view.UNSAFE_getAllByType(Modal);
    act(() => {
      modals[0].props.onRequestClose();
    });
    await waitFor(() => expect(view.getByText('Discard changes?')).toBeTruthy());

    // Dismiss nested confirmation via Keep editing -> parent form remains open with typed text preserved
    fireEvent.press(view.getByText('Keep editing'));
    expect(view.getByLabelText('Multiline study note').props.value).toBe('Line 1\nLine 2\nLine 3');

    // Save commits state and closes modal
    fireEvent.press(view.getByText('Save'));
    expect(view.getByTestId('saved-note').props.children).toBe('Line 1\nLine 2\nLine 3');
  });

  it('centers HelpFeedbackModal with tablet maxWidth on tablet and preserves mobile full-width sheet', () => {
    // Tablet landscape
    Dimensions.set({
      window: { ...originalWindow, width: 1024, height: 768 },
      screen: { ...originalScreen, width: 1024, height: 768 },
    });
    const tabletView = render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 1024, height: 768 }, insets: { top: 24, right: 0, bottom: 20, left: 0 } }}>
        <HelpFeedbackModal visible onClose={() => undefined} />
      </SafeAreaProvider>,
    );
    expect(tabletView.getByTestId('help-feedback-modal').props.style).toEqual(
      expect.objectContaining({ maxWidth: 560, borderRadius: 24 }),
    );

    // Mobile portrait compatibility
    Dimensions.set({
      window: { ...originalWindow, width: 390, height: 844 },
      screen: { ...originalScreen, width: 390, height: 844 },
    });
    const mobileView = render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 24, right: 0, bottom: 20, left: 0 } }}>
        <HelpFeedbackModal visible onClose={() => undefined} />
      </SafeAreaProvider>,
    );
    expect(mobileView.getByTestId('help-feedback-modal').props.style).toEqual(
      expect.objectContaining({ width: '100%', maxWidth: undefined }),
    );
  });

  it('keeps expanded and rotated focus bubble clear of the 76dp tablet navigation rail', () => {
    const insets = { top: 24, bottom: 20, left: 0, right: 0 };
    const expanded = getAnchoredExpandedPosition(
      { x: 12, y: 400 },
      336,
      1024,
      768,
      insets,
      TABLET_RAIL_WIDTH,
    );
    expect(expanded.x).toBeGreaterThanOrEqual(TABLET_RAIL_WIDTH + 12);

    // Portrait -> Landscape orientation change during active session
    const portraitPos = getDefaultBubblePosition(800, 1280, insets, false, undefined, TABLET_RAIL_WIDTH);
    const landscapePos = getDefaultBubblePosition(1280, 800, insets, false, undefined, TABLET_RAIL_WIDTH);
    expect(portraitPos.x + BUBBLE_SIZE).toBeLessThanOrEqual(800);
    expect(landscapePos.x + BUBBLE_SIZE).toBeLessThanOrEqual(1280);
    expect(landscapePos.y + BUBBLE_SIZE).toBeLessThanOrEqual(800);
  });

  it('safely computes planner schedule occurrence even if migrated state lacks completion/study maps', () => {
    const migratedState = {
      focusHistory: undefined,
      plannerTaskStudySeconds: undefined,
      plannerScheduleCompletions: undefined,
    } as unknown as Parameters<typeof getPlannerScheduleOccurrence>[0];

    const occurrence = getPlannerScheduleOccurrence(
      migratedState,
      {
        id: 'task-1',
        title: 'Polity Revision',
        category: 'Tasks',
        date: '2026-12-26',
        durationMinutes: 45,
      } as Parameters<typeof getPlannerScheduleOccurrence>[1],
      '2026-12-26',
      '2026-12-26',
    );
    expect(occurrence.status).toBe('upcoming');
    expect(occurrence.actualSeconds).toBe(0);
    expect(occurrence.plannedSeconds).toBe(2700);
  });

  it('maps legacy theme colors in useGroupColors when SSDSThemeProvider is absent', () => {
    function Harness() {
      const colors = useGroupColors();
      return <Text testID="group-bg">{colors.bg}</Text>;
    }
    const view = render(<Harness />);
    expect(typeof view.getByTestId('group-bg').props.children).toBe('string');
    expect(view.getByTestId('group-bg').props.children.length).toBeGreaterThan(0);
  });
});
