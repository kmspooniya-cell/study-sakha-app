import React from 'react';
import { Keyboard, Platform, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '../lib/theme';
import { ChatBackground } from '../components/groups/ChatBackground';
import { ChatComposer } from '../components/groups/ChatComposer';
import { ChatMessageList } from '../components/groups/ChatMessageList';
import { DEFAULT_CHAT_WALLPAPER_SETTINGS } from '../components/groups/chatWallpaper';
import { useChatKeyboard, type ChatKeyboardState } from '../components/groups/useChatKeyboard';
import type { ChatMessageItem } from '../components/groups/types';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-linear-gradient', () => {
  const ReactLocal = require('react');
  const { View: RNView } = require('react-native');
  return {
    LinearGradient: ({ children, ...props }: { children?: React.ReactNode }) =>
      ReactLocal.createElement(RNView, props, children),
  };
});

jest.mock('react-native-svg', () => {
  const ReactLocal = require('react');
  const { View: RNView } = require('react-native');
  const MockSvg = ({ children, ...props }: { children?: React.ReactNode }) =>
    ReactLocal.createElement(RNView, props, children);
  return {
    __esModule: true,
    default: MockSvg,
    Svg: MockSvg,
    Defs: MockSvg,
    Pattern: MockSvg,
    G: MockSvg,
    Path: MockSvg,
    Circle: MockSvg,
    Ellipse: MockSvg,
    Line: MockSvg,
    Rect: MockSvg,
  };
});

jest.mock('lucide-react-native', () =>
  new Proxy(
    {},
    {
      get: () => () => null,
    }
  )
);

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => {}),
  ImpactFeedbackStyle: { Light: 'light' },
}));

const INITIAL_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function wrap(ui: React.ReactElement) {
  return (
    <SafeAreaProvider initialMetrics={INITIAL_METRICS}>
      <ThemeProvider mode="light">{ui}</ThemeProvider>
    </SafeAreaProvider>
  );
}

function makeMessages(count: number, startId = 1): ChatMessageItem[] {
  return Array.from({ length: count }, (_, i) => {
    const idx = startId + i;
    return {
      id: `m-${idx}`,
      createdAt: new Date(2026, 0, 1, 10, idx).toISOString(),
      sender: idx % 2 === 0 ? 'Aarav (You)' : 'Priya',
      initials: idx % 2 === 0 ? 'AA' : 'PR',
      role: 'Member',
      time: `10:${idx < 10 ? `0${idx}` : idx} AM`,
      text: `Message number ${idx}`,
      reactions: [],
      replies: 0,
    };
  });
}

describe('Chat Unification (Group Chat + Friend Chat)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
  });

  it('renders shared ChatBackground with clipped study doodle pattern', () => {
    const { getByTestId } = render(
      wrap(<ChatBackground settings={DEFAULT_CHAT_WALLPAPER_SETTINGS} isDark={false} />)
    );
    const canvas = getByTestId('chat-wallpaper-canvas');
    expect(canvas).toBeTruthy();
    expect(StyleSheet.flatten(canvas.props.style).overflow).toBe('hidden');
    expect(getByTestId('chat-wallpaper-pattern')).toBeTruthy();
  });

  it('renders unified ChatComposer for direct and group chats without text clipping and removes safe-area padding when keyboard is open', () => {
    const { getByTestId, rerender } = render(
      wrap(
        <ChatComposer
          chatType="direct"
          placeholder="Message Priya…"
          onSendMessage={jest.fn<() => void>()}
          isKeyboardVisible={false}
          sendButtonTestID="direct-chat-send-btn"
          sendAccessibilityLabel="Send direct message"
        />
      )
    );

    expect(getByTestId('chat-emoji-trigger')).toBeTruthy();
    expect(getByTestId('chat-attach-trigger')).toBeTruthy();
    expect(getByTestId('chat-camera-trigger')).toBeTruthy();
    expect(getByTestId('direct-chat-send-btn')).toBeTruthy();

    const inputStyle = StyleSheet.flatten(getByTestId('chat-message-input').props.style);
    expect(inputStyle.lineHeight).toBe(20);
    expect(inputStyle.includeFontPadding).toBe(false);
    expect(inputStyle.paddingBottom).toBeLessThanOrEqual(8);

    const closedDockStyle = StyleSheet.flatten(getByTestId('group-chat-composer').props.style);
    expect(closedDockStyle.paddingBottom).toBe(34);

    rerender(
      wrap(
        <ChatComposer
          chatType="direct"
          placeholder="Message Priya…"
          onSendMessage={jest.fn<() => void>()}
          isKeyboardVisible={true}
          sendButtonTestID="direct-chat-send-btn"
          sendAccessibilityLabel="Send direct message"
        />
      )
    );

    const openDockStyle = StyleSheet.flatten(getByTestId('group-chat-composer').props.style);
    expect(openDockStyle.paddingBottom).toBe(8);
  });

  it('anchors ChatMessageList at the newest message via inverted FlatList and preserves scroll when reading history', () => {
    const messages = makeMessages(5);
    const listRef = React.createRef<any>();
    const scrollToOffsetMock = jest.fn();

    const { UNSAFE_getByType, getByTestId, queryByTestId, rerender } = render(
      wrap(
        <ChatMessageList
          listRef={listRef}
          chatType="direct"
          channelId="dm-1"
          listKey="conv-1"
          messages={messages}
          isLoading={false}
          loadError={null}
          searchQuery=""
          onLongPressMessage={jest.fn()}
        />
      )
    );

    const flatList = UNSAFE_getByType(require('react-native').FlatList);
    expect(flatList.props.inverted).toBe(true);
    // Inverted data puts latest message (m-5) at index 0
    expect(flatList.props.data[0].id).toBe('m-5');
    expect(flatList.props.data[4].id).toBe('m-1');

    // Attach mock scrollToOffset to ref
    listRef.current = { scrollToOffset: scrollToOffsetMock };

    // Simulate user scrolling up 320px to read older messages
    fireEvent.scroll(flatList, {
      nativeEvent: {
        contentOffset: { x: 0, y: 320 },
        contentSize: { width: 390, height: 1400 },
        layoutMeasurement: { width: 390, height: 600 },
      },
    });

    expect(getByTestId('chat-scroll-to-bottom-btn')).toBeTruthy();

    // Another user sends a new message while user is scrolled up -> must NOT force scroll
    const incomingNext: ChatMessageItem = {
      id: 'm-6',
      createdAt: new Date(2026, 0, 1, 10, 6).toISOString(),
      sender: 'Priya',
      initials: 'PR',
      role: 'Member',
      time: '10:06 AM',
      text: 'Incoming while scrolled up',
      reactions: [],
      replies: 0,
    };

    rerender(
      wrap(
        <ChatMessageList
          listRef={listRef}
          chatType="direct"
          channelId="dm-1"
          listKey="conv-1"
          messages={[...messages, incomingNext]}
          isLoading={false}
          loadError={null}
          searchQuery=""
          onLongPressMessage={jest.fn()}
        />
      )
    );

    expect(scrollToOffsetMock).not.toHaveBeenCalled();

    // Tapping floating scroll-to-bottom button jumps smoothly to offset 0
    fireEvent.press(getByTestId('chat-scroll-to-bottom-btn'));
    expect(scrollToOffsetMock).toHaveBeenCalledWith({ offset: 0, animated: true });
    expect(queryByTestId('chat-scroll-to-bottom-btn')).toBeNull();
  });

  it('tracks keyboard visibility and Android overlap via useChatKeyboard without double padding', () => {
    const originalOS = Platform.OS;
    (Platform as any).OS = 'android';
    const listeners: Record<string, (e: any) => void> = {};
    const addListenerSpy = jest
      .spyOn(Keyboard, 'addListener')
      .mockImplementation((eventName: any, cb: any) => {
        listeners[eventName] = cb;
        return { remove: jest.fn() } as any;
      });

    const stateRef: { current: ChatKeyboardState | null } = { current: null };
    function Harness() {
      stateRef.current = useChatKeyboard({ enabled: true });
      return <View ref={stateRef.current.containerRef} />;
    }

    render(wrap(<Harness />));

    act(() => {
      listeners.keyboardDidShow?.({ endCoordinates: { screenY: 500 } });
    });
    expect(stateRef.current?.isKeyboardVisible).toBe(true);

    act(() => {
      listeners.keyboardDidHide?.({});
    });
    expect(stateRef.current?.isKeyboardVisible).toBe(false);
    expect(stateRef.current?.androidKeyboardOverlap).toBe(0);

    addListenerSpy.mockRestore();
    (Platform as any).OS = originalOS;
  });

  it('uses env(safe-area-inset-bottom) when closed and 0 paddingBottom when open on Web, with >=16px input fontSize', () => {
    const originalOS = Platform.OS;
    (Platform as any).OS = 'web';

    const { getByTestId, rerender } = render(
      wrap(
        <ChatComposer
          chatType="group"
          onSendMessage={jest.fn<() => void>()}
          isKeyboardVisible={false}
        />
      )
    );

    const closedDock = StyleSheet.flatten(getByTestId('group-chat-composer').props.style) as any;
    expect(closedDock.paddingBottom).toBe('max(10px, env(safe-area-inset-bottom))');

    const inputStyle = StyleSheet.flatten(getByTestId('chat-message-input').props.style) as any;
    expect(inputStyle.fontSize).toBeGreaterThanOrEqual(16);

    rerender(
      wrap(
        <ChatComposer
          chatType="group"
          onSendMessage={jest.fn<() => void>()}
          isKeyboardVisible={true}
        />
      )
    );

    const openDock = StyleSheet.flatten(getByTestId('group-chat-composer').props.style) as any;
    expect(openDock.paddingBottom).toBe(0);

    (Platform as any).OS = originalOS;
  });

  it('keeps latest messages anchored when list shrinks and dismisses keyboard when tapping empty state', async () => {
    const dismissSpy = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
    const emptyScreen = render(
      wrap(
        <ChatMessageList
          chatType="direct"
          channelId="dm-empty"
          messages={[]}
          isLoading={false}
          loadError={null}
          searchQuery=""
          isKeyboardVisible={true}
          onLongPressMessage={jest.fn()}
        />
      )
    );

    fireEvent.press(emptyScreen.getByTestId('chat-empty-state'));
    expect(dismissSpy).toHaveBeenCalledTimes(1);

    const messages = makeMessages(5);
    const listRef = React.createRef<any>();
    const scrollToOffsetMock = jest.fn();

    const { UNSAFE_getByType } = render(
      wrap(
        <ChatMessageList
          listRef={listRef}
          chatType="group"
          channelId="general-chat"
          messages={messages}
          isLoading={false}
          loadError={null}
          searchQuery=""
          isKeyboardVisible={true}
          onLongPressMessage={jest.fn()}
        />
      )
    );

    const flatList = UNSAFE_getByType(require('react-native').FlatList);
    listRef.current = { scrollToOffset: scrollToOffsetMock };

    fireEvent(flatList, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 620 } },
    });
    fireEvent(flatList, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 320 } },
    });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });

    expect(scrollToOffsetMock).toHaveBeenCalledWith({ offset: 0, animated: false });
    dismissSpy.mockRestore();
  });
});
