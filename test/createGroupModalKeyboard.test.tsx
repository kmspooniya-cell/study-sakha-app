import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider as SSDSRawThemeProvider } from '../study-sakha-design-system-native/src/theme/ThemeProvider';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-linear-gradient', () => {
  const ReactActual = require('react');
  const { View: RNView } = require('react-native');
  return {
    LinearGradient: ({ children, ...rest }: { children?: React.ReactNode }) =>
      ReactActual.createElement(RNView, rest, children),
  };
});

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true })),
}));

jest.mock('react-native-svg', () => {
  const ReactActual = require('react');
  const { View: RNView } = require('react-native');
  const Stub = ({ children, ...rest }: { children?: React.ReactNode }) =>
    ReactActual.createElement(RNView, rest, children);
  return {
    __esModule: true,
    default: Stub,
    Svg: Stub,
    Defs: Stub,
    LinearGradient: Stub,
    RadialGradient: Stub,
    Stop: Stub,
    Ellipse: Stub,
    Path: Stub,
    Circle: Stub,
    Rect: Stub,
  };
});

jest.mock('lucide-react-native', () => {
  const ReactActual = require('react');
  const { Text } = require('react-native');
  return new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === '__esModule') return true;
        return (props: Record<string, unknown>) =>
          ReactActual.createElement(
            Text,
            { accessibilityLabel: props.accessibilityLabel ?? String(prop) },
            String(prop)
          );
      },
    }
  );
});

jest.mock('react-native-safe-area-context', () => {
  const ReactActual = require('react');
  const { View: RNView } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
    SafeAreaView: RNView,
    SafeAreaInsetsContext: ReactActual.createContext({ top: 0, right: 0, bottom: 12, left: 0 }),
    useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 12, left: 0 }),
  };
});

import { CreateGroupModal } from '../src/features/groups/components/CreateGroupModal';

const safeMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 12 },
};

describe('CreateGroupModal Smooth Keyboard & Bottom-Sheet Responsiveness', () => {
  const originalOS = Platform.OS;
  let listeners: Record<string, Array<(event: unknown) => void>> = {};

  beforeEach(() => {
    jest.clearAllMocks();
    listeners = {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((
      eventName: string,
      cb: (event: unknown) => void
    ) => {
      if (!listeners[eventName]) listeners[eventName] = [];
      listeners[eventName].push(cb);
      return {
        remove: () => {
          listeners[eventName] = (listeners[eventName] || []).filter((fn) => fn !== cb);
        },
      };
    }) as typeof Keyboard.addListener);
    jest.spyOn(Keyboard, 'dismiss').mockImplementation(jest.fn());
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    jest.restoreAllMocks();
  });

  const emitKeyboard = (eventName: string, payload: unknown = {}) => {
    act(() => {
      for (const cb of listeners[eventName] ?? []) {
        cb(payload);
      }
    });
  };

  it('anchors sheet flush to the bottom without KeyboardAvoidingView and places CTA inline inside ScrollView', () => {
    const view = render(
      <SafeAreaProvider initialMetrics={safeMetrics}>
        <SSDSRawThemeProvider disablePersistence>
          <CreateGroupModal visible={true} onClose={jest.fn()} onCreateGroup={jest.fn<() => void>()} isDark={false} />
        </SSDSRawThemeProvider>
      </SafeAreaProvider>
    );

    expect(view.UNSAFE_queryAllByType(KeyboardAvoidingView)).toHaveLength(0);

    const scrollView = view.UNSAFE_getByType(ScrollView);
    expect(scrollView.props.keyboardShouldPersistTaps).toBe('handled');
    expect(scrollView.props.keyboardDismissMode).toBe(
      Platform.OS === 'ios' ? 'interactive' : 'on-drag'
    );

    // Next 1/3 CTA is inside the ScrollView (not a fixed external footer) with marginTop: 20
    const nextBtn = view.getByLabelText('Next 1/3');
    let parent = nextBtn.parent;
    let foundInsideScroll = false;
    let foundMarginTop20 = false;
    while (parent) {
      if (parent.type === View && parent.props?.style?.marginTop === 20) {
        foundMarginTop20 = true;
      }
      if (parent.type === ScrollView) {
        foundInsideScroll = true;
        break;
      }
      parent = parent.parent;
    }
    expect(foundInsideScroll).toBe(true);
    expect(foundMarginTop20).toBe(true);

    // No autoFocus on Group Name
    const nameInput = view.getByPlaceholderText('Enter group name');
    expect(nameInput.props.autoFocus).toBeFalsy();
  });

  it('tracks keyboard height dynamically on Android and collapses spacer immediately on hide', () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });

    const view = render(
      <SafeAreaProvider initialMetrics={safeMetrics}>
        <SSDSRawThemeProvider disablePersistence>
          <CreateGroupModal visible={true} onClose={jest.fn()} onCreateGroup={jest.fn<() => void>()} isDark={false} />
        </SSDSRawThemeProvider>
      </SafeAreaProvider>
    );

    const scrollView = view.UNSAFE_getByType(ScrollView);
    expect(scrollView.props.keyboardDismissMode).toBe('on-drag');
    expect(scrollView.props.contentContainerStyle.paddingBottom).toBe(20);

    emitKeyboard('keyboardDidShow', { endCoordinates: { height: 320 } });
    expect(view.UNSAFE_getByType(ScrollView).props.contentContainerStyle.paddingBottom).toBe(344);

    emitKeyboard('keyboardDidHide');
    expect(view.UNSAFE_getByType(ScrollView).props.contentContainerStyle.paddingBottom).toBe(20);
  });

  it('tracks keyboardWillShow/keyboardWillHide on iOS with interactive dismiss mode', () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });

    const view = render(
      <SafeAreaProvider initialMetrics={safeMetrics}>
        <SSDSRawThemeProvider disablePersistence>
          <CreateGroupModal visible={true} onClose={jest.fn()} onCreateGroup={jest.fn<() => void>()} isDark={false} />
        </SSDSRawThemeProvider>
      </SafeAreaProvider>
    );

    const scrollView = view.UNSAFE_getByType(ScrollView);
    expect(scrollView.props.keyboardDismissMode).toBe('interactive');

    emitKeyboard('keyboardWillShow', { endCoordinates: { height: 336 } });
    expect(view.UNSAFE_getByType(ScrollView).props.contentContainerStyle.paddingBottom).toBe(360);

    emitKeyboard('keyboardWillHide');
    expect(view.UNSAFE_getByType(ScrollView).props.contentContainerStyle.paddingBottom).toBe(20);
  });

  it('wires returnKeyType next -> Password and done -> blur & dismiss', () => {
    const view = render(
      <SafeAreaProvider initialMetrics={safeMetrics}>
        <SSDSRawThemeProvider disablePersistence>
          <CreateGroupModal visible={true} onClose={jest.fn()} onCreateGroup={jest.fn<() => void>()} isDark={false} />
        </SSDSRawThemeProvider>
      </SafeAreaProvider>
    );

    const nameInput = view.getByPlaceholderText('Enter group name');
    const passwordInput = view.getByPlaceholderText('Optional password');

    expect(nameInput.props.returnKeyType).toBe('next');
    expect(nameInput.props.submitBehavior).toBe('submit');
    expect(passwordInput.props.returnKeyType).toBe('done');

    const textInputs = view.UNSAFE_getAllByType(TextInput);
    expect(textInputs.length).toBeGreaterThanOrEqual(3);

    fireEvent(nameInput, 'submitEditing');
    fireEvent(passwordInput, 'submitEditing');
    expect(Keyboard.dismiss).toHaveBeenCalled();
  });

  it('scrolls Group Introduction and Bitmoji Search into view on focus & multiline growth', () => {
    jest.useFakeTimers();
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });

    const view = render(
      <SafeAreaProvider initialMetrics={safeMetrics}>
        <SSDSRawThemeProvider disablePersistence>
          <CreateGroupModal visible={true} onClose={jest.fn()} onCreateGroup={jest.fn<() => void>()} isDark={false} />
        </SSDSRawThemeProvider>
      </SafeAreaProvider>
    );

    const scrollToSpy = jest
      .spyOn(ScrollView.prototype, 'scrollTo')
      .mockImplementation(jest.fn());

    const measureSpy = jest
      .spyOn(View.prototype, 'measureLayout')
      .mockImplementation((_ancestor, onSuccess) => {
        onSuccess(0, 340, 320, 120);
      });

    const introInput = view.getByPlaceholderText('Write a short introduction for your group...');
    fireEvent(introInput, 'focus');

    expect(measureSpy).toHaveBeenCalled();
    expect(scrollToSpy).toHaveBeenCalledWith({ y: 320, animated: true });

    scrollToSpy.mockClear();
    fireEvent(introInput, 'contentSizeChange', {
      nativeEvent: { contentSize: { width: 300, height: 110 } },
    });
    expect(scrollToSpy).toHaveBeenCalledWith({ y: 320, animated: true });

    // Re-aligns via rAF + 110ms timer once keyboardHeight settles
    scrollToSpy.mockClear();
    emitKeyboard('keyboardDidShow', { endCoordinates: { height: 300 } });
    act(() => {
      jest.advanceTimersByTime(150);
    });
    expect(scrollToSpy).toHaveBeenCalledWith({ y: 320, animated: true });

    // Advance to Step 3 and test Bitmoji Search focus scrolling
    fireEvent.changeText(view.getByPlaceholderText('Enter group name'), 'Focus Squad');
    fireEvent.press(view.getByLabelText('Select Category'));
    fireEvent.press(view.getByText('RPSC · RAS & Allied Services'));
    fireEvent.press(view.getByLabelText('Select Daily goal time'));
    fireEvent.press(view.getByText('6h'));
    fireEvent.press(view.getByLabelText('Done'));
    fireEvent.press(view.getByLabelText('Select Capacity'));
    fireEvent.press(view.getByText('10'));
    fireEvent.press(view.getByLabelText('Done'));
    fireEvent.press(view.getByLabelText('Next 1/3'));
    fireEvent.press(view.getByText('Join now'));
    fireEvent.press(view.getByLabelText('Next 2/3'));

    scrollToSpy.mockClear();
    const searchInput = view.getByPlaceholderText('Search for a bitmoji (e.g. Owl, RAS, Chai)...');
    fireEvent(searchInput, 'focus');
    expect(scrollToSpy).toHaveBeenCalledWith({ y: 320, animated: true });

    measureSpy.mockRestore();
    scrollToSpy.mockRestore();
    jest.useRealTimers();
  });

  it('dismisses keyboard when tapping header, opening sub-picker, or switching steps', () => {
    const view = render(
      <SafeAreaProvider initialMetrics={safeMetrics}>
        <SSDSRawThemeProvider disablePersistence>
          <CreateGroupModal visible={true} onClose={jest.fn()} onCreateGroup={jest.fn<() => void>()} isDark={false} />
        </SSDSRawThemeProvider>
      </SafeAreaProvider>
    );

    const dismissMock = Keyboard.dismiss as jest.Mock;

    // Tapping header title / drag handle dismisses keyboard
    dismissMock.mockClear();
    fireEvent.press(view.getByText('Create Study Group'));
    expect(dismissMock).toHaveBeenCalled();

    // Opening a sub-picker dismisses keyboard
    dismissMock.mockClear();
    fireEvent.press(view.getByLabelText('Select Category'));
    expect(dismissMock).toHaveBeenCalled();
    fireEvent.press(view.getByText('RPSC · RAS & Allied Services'));

    // Fill remaining required fields & advance to Step 2 -> dismisses keyboard
    fireEvent.changeText(view.getByPlaceholderText('Enter group name'), 'Focus Squad');
    dismissMock.mockClear();
    fireEvent.press(view.getByLabelText('Select Daily goal time'));
    expect(dismissMock).toHaveBeenCalled();
    fireEvent.press(view.getByText('6h'));
    fireEvent.press(view.getByLabelText('Done'));

    dismissMock.mockClear();
    fireEvent.press(view.getByLabelText('Select Capacity'));
    expect(dismissMock).toHaveBeenCalled();
    fireEvent.press(view.getByText('10'));
    fireEvent.press(view.getByLabelText('Done'));

    dismissMock.mockClear();
    fireEvent.press(view.getByLabelText('Next 1/3'));
    expect(dismissMock).toHaveBeenCalled();
    expect(view.getByText('Step 2 of 3 • Join Privacy')).toBeTruthy();

    // Going back to Step 1 dismisses keyboard
    dismissMock.mockClear();
    fireEvent.press(view.getByLabelText('Back to previous step'));
    expect(dismissMock).toHaveBeenCalled();
    expect(view.getByText('Step 1 of 3 • Circle Details')).toBeTruthy();
  });

  it('keeps Step 1 TextInputs free of ancestor Pressable dismiss wrappers and accepts text input', () => {
    const view = render(
      <SafeAreaProvider initialMetrics={safeMetrics}>
        <SSDSRawThemeProvider disablePersistence>
          <CreateGroupModal visible={true} onClose={jest.fn()} onCreateGroup={jest.fn<() => void>()} isDark={false} />
        </SSDSRawThemeProvider>
      </SafeAreaProvider>
    );

    const dismissMock = Keyboard.dismiss as jest.Mock;
    const placeholders = [
      'Enter group name',
      'Optional password',
      'Write a short introduction for your group...',
    ];

    for (const placeholder of placeholders) {
      const input = view.getByPlaceholderText(placeholder);
      let parent = input.parent;
      while (parent) {
        expect(typeof parent.props?.onPress).not.toBe('function');
        parent = parent.parent;
      }
      dismissMock.mockClear();
      fireEvent(input, 'focus');
      fireEvent.press(input);
      expect(dismissMock).not.toHaveBeenCalled();
    }

    fireEvent.changeText(view.getByPlaceholderText('Enter group name'), 'UPSC Morning Circle');
    fireEvent.changeText(view.getByPlaceholderText('Optional password'), 'pass123');
    fireEvent.changeText(
      view.getByPlaceholderText('Write a short introduction for your group...'),
      'Daily 6h focus'
    );

    expect(view.getByPlaceholderText('Enter group name').props.value).toBe('UPSC Morning Circle');
    expect(view.getByPlaceholderText('Optional password').props.value).toBe('pass123');
    expect(
      view.getByPlaceholderText('Write a short introduction for your group...').props.value
    ).toBe('Daily 6h focus');
  });
});
