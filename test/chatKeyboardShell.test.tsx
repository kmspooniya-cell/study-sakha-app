import fs from 'fs';
import path from 'path';
import React from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, StyleSheet, Text } from 'react-native';
import { act, cleanup, render } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ChatKeyboardShell } from '../components/groups/ChatKeyboardShell';
import { useChatKeyboard, type ChatKeyboardState } from '../components/groups/useChatKeyboard';

const INITIAL_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, left: 0, right: 0, bottom: 34 },
};

function wrap(ui: React.ReactElement) {
  return <SafeAreaProvider initialMetrics={INITIAL_METRICS}>{ui}</SafeAreaProvider>;
}

describe('ChatKeyboardShell & Viewport Engine', () => {
  const originalOS = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    (Platform as any).OS = originalOS;
    delete (globalThis as any).window;
    delete (globalThis as any).document;
  });

  it('provides public/index.html with interactive-widget=resizes-content, viewport-fit=cover, and 100dvh flex reset', () => {
    const htmlPath = path.resolve(__dirname, '../public/index.html');
    const html = fs.readFileSync(htmlPath, 'utf8');

    expect(html).toContain('interactive-widget=resizes-content');
    expect(html).toContain('viewport-fit=cover');
    expect(html).toContain('height: 100dvh;');
    expect(html).toContain('overflow: hidden;');
    expect(html).toContain('min-height: 0;');
    expect(html).toContain('overscroll-behavior: none;');
  });

  it('uses ChatKeyboardShell in both DirectChatView and GroupsScreen without inner KeyboardAvoidingView composer hacks', () => {
    const directChatSource = fs.readFileSync(
      path.resolve(__dirname, '../components/groups/DirectChatView.tsx'),
      'utf8'
    );
    const groupsScreenSource = fs.readFileSync(
      path.resolve(__dirname, '../screens/GroupsScreen.tsx'),
      'utf8'
    );

    expect(directChatSource).toContain('<ChatKeyboardShell');
    expect(directChatSource).not.toContain('<KeyboardAvoidingView');

    expect(groupsScreenSource).toContain('<ChatKeyboardShell');
    expect(groupsScreenSource).not.toContain('topChromeHeight');
  });

  it('renders strict 3-section flex layout (fixed header, flex:1 minHeight:0 overflow:hidden body, flexShrink:0 composer)', () => {
    (Platform as any).OS = 'android';
    const { getByTestId } = render(
      wrap(
        <ChatKeyboardShell
          backgroundColor="#FFFFFF"
          header={<Text>Header</Text>}
          composer={<Text>Composer</Text>}
        >
          <Text>Messages</Text>
        </ChatKeyboardShell>
      )
    );

    const headerStyle = StyleSheet.flatten(getByTestId('chat-shell-header').props.style);
    const bodyStyle = StyleSheet.flatten(getByTestId('chat-shell-body').props.style);
    const composerStyle = StyleSheet.flatten(getByTestId('chat-shell-composer').props.style);

    expect(headerStyle.flexShrink).toBe(0);
    expect(bodyStyle.flex).toBe(1);
    expect(bodyStyle.minHeight).toBe(0);
    expect(bodyStyle.overflow).toBe('hidden');
    expect(composerStyle.flexShrink).toBe(0);
  });

  it('tracks visualViewport across phones AND tablets (>= 1024px) including Safari offsetTop panning on Web', () => {
    (Platform as any).OS = 'web';

    const vvListeners: Record<string, Set<() => void>> = {
      resize: new Set(),
      scroll: new Set(),
    };
    const winListeners: Record<string, Set<() => void>> = {
      resize: new Set(),
    };
    const docListeners: Record<string, Set<() => void>> = {
      focusin: new Set(),
    };

    const mockVv = {
      width: 1180,
      height: 820,
      offsetTop: 0,
      offsetLeft: 0,
      scale: 1,
      addEventListener: (type: string, cb: () => void) => vvListeners[type]?.add(cb),
      removeEventListener: (type: string, cb: () => void) => vvListeners[type]?.delete(cb),
    };

    const mockMeta = {
      content: 'width=device-width, initial-scale=1, interactive-widget=resizes-content',
      getAttribute(name: string) {
        return name === 'content' ? this.content : null;
      },
      setAttribute(name: string, val: string) {
        if (name === 'content') this.content = val;
      },
    };

    const mockWindow = {
      innerWidth: 1180,
      innerHeight: 820,
      scrollX: 0,
      scrollY: 0,
      scrollTo: jest.fn(),
      visualViewport: mockVv,
      addEventListener: (type: string, cb: () => void) => winListeners[type]?.add(cb),
      removeEventListener: (type: string, cb: () => void) => winListeners[type]?.delete(cb),
    };

    const mockDocument = {
      documentElement: { style: { overflow: '' }, scrollTop: 0, scrollLeft: 0 },
      body: { style: { overflow: '', overscrollBehavior: '' }, scrollTop: 0, scrollLeft: 0 },
      activeElement: { tagName: 'TEXTAREA', isContentEditable: false },
      querySelector: (selector: string) => (selector === 'meta[name="viewport"]' ? mockMeta : null),
      addEventListener: (type: string, cb: () => void) => docListeners[type]?.add(cb),
      removeEventListener: (type: string, cb: () => void) => docListeners[type]?.delete(cb),
    };

    (globalThis as any).window = mockWindow;
    (globalThis as any).document = mockDocument;

    const kbRef: { current: ChatKeyboardState | null } = { current: null };
    function Harness() {
      const kb = useChatKeyboard({ enabled: true });
      kbRef.current = kb;
      return (
        <ChatKeyboardShell
          keyboardState={kb}
          header={<Text>Header</Text>}
          composer={<Text>Composer</Text>}
        >
          <Text>Messages</Text>
        </ChatKeyboardShell>
      );
    }

    const { getByTestId } = render(wrap(<Harness />));

    // Tablet landscape (>= 1024px): must still lock to visualViewport height (NOT null)
    let shellStyle = StyleSheet.flatten(getByTestId('chat-keyboard-shell').props.style) as any;
    expect(shellStyle.position).toBe('fixed');
    expect(shellStyle.height).toBe(820);
    expect(shellStyle.width).toBe(1180);
    expect(kbRef.current?.isKeyboardVisible).toBe(false);

    // Simulate Android Chrome tablet keyboard opening (resizes-content shrinks both innerHeight & visualViewport)
    act(() => {
      mockWindow.innerHeight = 460;
      mockVv.height = 460;
      vvListeners.resize.forEach((cb) => cb());
    });

    shellStyle = StyleSheet.flatten(getByTestId('chat-keyboard-shell').props.style) as any;
    expect(kbRef.current?.isKeyboardVisible).toBe(true);
    expect(shellStyle.height).toBe(460);
    expect(shellStyle.top).toBe(0);

    // Simulate iOS Safari / resizes-visual where layout innerHeight stays 820, vv.height shrinks to 440, and vv.offsetTop pans by 120
    act(() => {
      mockWindow.innerHeight = 820;
      mockVv.height = 440;
      mockVv.offsetTop = 120;
      vvListeners.scroll.forEach((cb) => cb());
    });

    shellStyle = StyleSheet.flatten(getByTestId('chat-keyboard-shell').props.style) as any;
    expect(kbRef.current?.isKeyboardVisible).toBe(true);
    expect(shellStyle.height).toBe(440);
    expect(shellStyle.top).toBe(120);

    // Simulate keyboard closing
    act(() => {
      mockVv.height = 820;
      mockVv.offsetTop = 0;
      vvListeners.resize.forEach((cb) => cb());
    });

    shellStyle = StyleSheet.flatten(getByTestId('chat-keyboard-shell').props.style) as any;
    expect(kbRef.current?.isKeyboardVisible).toBe(false);
    expect(shellStyle.height).toBe(820);
    expect(shellStyle.top).toBe(0);
  });

  it('re-evaluates Android overlap on shell layout so adjustResize never double-pads', () => {
    (Platform as any).OS = 'android';
    const listeners: Record<string, (e: any) => void> = {};
    const addListenerSpy = jest
      .spyOn(Keyboard, 'addListener')
      .mockImplementation((eventName: any, cb: any) => {
        listeners[eventName] = cb;
        return { remove: jest.fn() } as any;
      });

    let measuredHeight = 844;
    const kbRef: { current: ChatKeyboardState | null } = { current: null };
    function Harness() {
      const kb = useChatKeyboard({ enabled: true, reduceMotion: true });
      kbRef.current = kb;
      return (
        <ChatKeyboardShell
          keyboardState={kb}
          header={<Text>Header</Text>}
          composer={<Text>Composer</Text>}
        >
          <Text>Messages</Text>
        </ChatKeyboardShell>
      );
    }

    const { getByTestId } = render(wrap(<Harness />));
    if (kbRef.current?.containerRef.current) {
      (kbRef.current.containerRef.current as any).measureInWindow = (
        cb: (x: number, y: number, w: number, h: number) => void
      ) => {
        cb(0, 0, 390, measuredHeight);
      };
    }

    // Keyboard opens with top at y=544 while container is still 844 (before adjustResize settles)
    act(() => {
      listeners.keyboardDidShow?.({ endCoordinates: { screenY: 544 } });
    });

    // Wait for rAF overlap measurement
    act(() => {
      kbRef.current?.recomputeAndroidOverlap();
    });
    expect(StyleSheet.flatten(getByTestId('chat-keyboard-shell').props.style).paddingBottom).toBe(300);

    // Now Android adjustResize completes and shrinks the container to 544 -> onLayout clears paddingBottom to 0
    act(() => {
      measuredHeight = 544;
      getByTestId('chat-keyboard-shell').props.onLayout?.({
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 544 } },
      });
    });
    expect(StyleSheet.flatten(getByTestId('chat-keyboard-shell').props.style).paddingBottom).toBe(0);

    addListenerSpy.mockRestore();
  });

  it('wraps the full iOS shell in a single root KeyboardAvoidingView with padding behavior', () => {
    (Platform as any).OS = 'ios';
    const { UNSAFE_getByType } = render(
      wrap(
        <ChatKeyboardShell
          header={<Text>Header</Text>}
          composer={<Text>Composer</Text>}
        >
          <Text>Messages</Text>
        </ChatKeyboardShell>
      )
    );

    const kav = UNSAFE_getByType(KeyboardAvoidingView);
    expect(kav.props.behavior).toBe('padding');
    expect(kav.props.keyboardVerticalOffset).toBe(0);
  });

  it('handles focusout, fractional DPR floor rounding, scale changes, and ancestor scroll reset on Web', () => {
    (Platform as any).OS = 'web';
    jest.useFakeTimers();

    const vvListeners: Record<string, Set<() => void>> = {
      resize: new Set(),
      scroll: new Set(),
    };
    const winListeners: Record<string, Set<(e?: any) => void>> = {
      resize: new Set(),
      orientationchange: new Set(),
      scroll: new Set(),
    };
    const docListeners: Record<string, Set<(e?: any) => void>> = {
      focusin: new Set(),
      focusout: new Set(),
      scroll: new Set(),
    };

    const mockVv = {
      width: 800.7,
      height: 1200.8,
      offsetTop: 0,
      offsetLeft: 0,
      scale: 1,
      addEventListener: (type: string, cb: () => void) => vvListeners[type]?.add(cb),
      removeEventListener: (type: string, cb: () => void) => vvListeners[type]?.delete(cb),
    };

    const mockWindow = {
      innerWidth: 800,
      innerHeight: 1200,
      scrollX: 0,
      scrollY: 0,
      scrollTo: jest.fn(() => {
        mockWindow.scrollX = 0;
        mockWindow.scrollY = 0;
      }),
      visualViewport: mockVv,
      addEventListener: (type: string, cb: (e?: any) => void) => winListeners[type]?.add(cb),
      removeEventListener: (type: string, cb: (e?: any) => void) => winListeners[type]?.delete(cb),
    };

    const mockDocument = {
      documentElement: { style: { overflow: '', overscrollBehavior: '' }, scrollTop: 0, scrollLeft: 0 },
      body: { style: { overflow: '', overscrollBehavior: '' }, scrollTop: 0, scrollLeft: 0 },
      activeElement: { tagName: 'TEXTAREA', isContentEditable: false },
      querySelector: () => null,
      addEventListener: (type: string, cb: (e?: any) => void) => docListeners[type]?.add(cb),
      removeEventListener: (type: string, cb: (e?: any) => void) => docListeners[type]?.delete(cb),
    };

    (globalThis as any).window = mockWindow;
    (globalThis as any).document = mockDocument;

    const kbRef: { current: ChatKeyboardState | null } = { current: null };
    function Harness() {
      const kb = useChatKeyboard({ enabled: true });
      kbRef.current = kb;
      return (
        <ChatKeyboardShell
          keyboardState={kb}
          header={<Text>Header</Text>}
          composer={<Text>Composer</Text>}
        >
          <Text>Messages</Text>
        </ChatKeyboardShell>
      );
    }

    const { getByTestId } = render(wrap(<Harness />));

    // Fractional DPR floors height (1200.8 -> 1200) so composer never overflows 1px under IME
    let shellStyle = StyleSheet.flatten(getByTestId('chat-keyboard-shell').props.style) as any;
    expect(shellStyle.height).toBe(1200);
    expect(shellStyle.width).toBe(800);

    // Even if scale shifts slightly (1.12) and browser scrolls document on focusin, viewport still updates and resets scroll
    act(() => {
      mockVv.scale = 1.12;
      mockVv.height = 740.6;
      mockWindow.scrollY = 140;
      mockDocument.documentElement.scrollTop = 90;
      docListeners.focusin.forEach((cb) => cb());
      jest.advanceTimersByTime(700);
    });

    shellStyle = StyleSheet.flatten(getByTestId('chat-keyboard-shell').props.style) as any;
    expect(kbRef.current?.isKeyboardVisible).toBe(true);
    expect(shellStyle.height).toBe(740);
    expect(mockWindow.scrollTo).toHaveBeenCalledWith(0, 0);
    expect(mockDocument.documentElement.scrollTop).toBe(0);

    // focusout + keyboard dismiss restores full height cleanly
    act(() => {
      mockDocument.activeElement = { tagName: 'BODY', isContentEditable: false };
      mockVv.scale = 1;
      mockVv.height = 1200.8;
      docListeners.focusout.forEach((cb) => cb());
      jest.advanceTimersByTime(400);
    });

    shellStyle = StyleSheet.flatten(getByTestId('chat-keyboard-shell').props.style) as any;
    expect(kbRef.current?.isKeyboardVisible).toBe(false);
    expect(shellStyle.height).toBe(1200);

    jest.useRealTimers();
  });

  it('uses Android endCoordinates.height fallback when screenY is absent (Edge-to-Edge)', () => {
    (Platform as any).OS = 'android';
    const listeners: Record<string, (e: any) => void> = {};
    const addListenerSpy = jest
      .spyOn(Keyboard, 'addListener')
      .mockImplementation((eventName: any, cb: any) => {
        listeners[eventName] = cb;
        return { remove: jest.fn() } as any;
      });

    let measuredHeight = 844;
    const kbRef: { current: ChatKeyboardState | null } = { current: null };
    function Harness() {
      const kb = useChatKeyboard({ enabled: true, reduceMotion: true });
      kbRef.current = kb;
      return (
        <ChatKeyboardShell
          keyboardState={kb}
          header={<Text>Header</Text>}
          composer={<Text>Composer</Text>}
        >
          <Text>Messages</Text>
        </ChatKeyboardShell>
      );
    }

    const { getByTestId } = render(wrap(<Harness />));
    if (kbRef.current?.containerRef.current) {
      (kbRef.current.containerRef.current as any).measureInWindow = (
        cb: (x: number, y: number, w: number, h: number) => void
      ) => {
        cb(0, 0, 390, measuredHeight);
      };
    }

    // Record baseline closed layout
    act(() => {
      getByTestId('chat-keyboard-shell').props.onLayout?.({
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 844 } },
      });
    });

    // Edge-to-Edge event without screenY: height=310, container stayed 844 -> overlap=310
    act(() => {
      listeners.keyboardDidShow?.({ endCoordinates: { height: 310 } });
    });
    act(() => {
      kbRef.current?.recomputeAndroidOverlap();
    });
    expect(StyleSheet.flatten(getByTestId('chat-keyboard-shell').props.style).paddingBottom).toBe(310);

    // If native resize shrinks container by 310 -> overlap clears to 0
    act(() => {
      measuredHeight = 534;
      getByTestId('chat-keyboard-shell').props.onLayout?.({
        nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 534 } },
      });
    });
    expect(StyleSheet.flatten(getByTestId('chat-keyboard-shell').props.style).paddingBottom).toBe(0);

    addListenerSpy.mockRestore();
  });
});
