import React, { useCallback, useEffect, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import { useChatKeyboard, type ChatKeyboardState } from './useChatKeyboard';

export interface ChatKeyboardShellProps {
  /** Fixed top chrome (header, tabs, channel bar). Never moves or shrinks when the keyboard opens. */
  header: React.ReactNode;
  /** Scrollable message area + background wallpaper. Only this region shrinks/expands. */
  children: React.ReactNode;
  /** Bottom composer (sits naturally as the last flex child flush above the keyboard). */
  composer?: React.ReactNode;
  /** Optional modals, sheets, or portals rendered outside the clipped message viewport. */
  overlays?: React.ReactNode;
  /** Optional shared keyboard state from `useChatKeyboard`. */
  keyboardState?: ChatKeyboardState;
  /** Used when `keyboardState` is not passed externally. */
  keyboardEnabled?: boolean;
  /** Disable LayoutAnimation on Android when user prefers reduced motion. */
  reduceMotion?: boolean;
  /** Callback fired when keyboard opens (used when `keyboardState` is not passed). */
  onKeyboardShow?: () => void;
  /** Shell background color. */
  backgroundColor?: string;
  /** Optional maxWidth for centering wide tablet/desktop layouts (e.g. 1120 in Group Chat). */
  maxWidth?: number;
  testID?: string;
  headerTestID?: string;
  bodyTestID?: string;
  composerTestID?: string;
}

/**
 * Unified, viewport-locked chat shell for Group Chat and Friend Chat.
 *
 * Enforces a strict non-scrolling flex column filling the exact visible area above the keyboard:
 * 1. Top (`flexShrink: 0`): fixed header / tabs / channel bar
 * 2. Middle (`flex: 1, minHeight: 0, overflow: 'hidden'`): wallpaper + scrollable message list
 * 3. Bottom (`flexShrink: 0`): shared composer flush with the keyboard or bottom safe area
 */
export function ChatKeyboardShell({
  header,
  children,
  composer,
  overlays,
  keyboardState,
  keyboardEnabled = true,
  reduceMotion = false,
  onKeyboardShow,
  backgroundColor,
  maxWidth,
  testID = 'chat-keyboard-shell',
  headerTestID = 'chat-shell-header',
  bodyTestID = 'chat-shell-body',
  composerTestID = 'chat-shell-composer',
}: ChatKeyboardShellProps) {
  const internalKeyboard = useChatKeyboard({
    enabled: !keyboardState && keyboardEnabled,
    reduceMotion,
    onKeyboardShow,
  });
  const {
    androidKeyboardOverlap,
    recomputeAndroidOverlap,
    webViewportHeight,
    webViewportWidth,
    webViewportOffsetTop,
    webViewportOffsetLeft,
    containerRef,
  } = keyboardState ?? internalKeyboard;

  const [iosTopOffset, setIosTopOffset] = useState(0);

  const measureIosTopOffset = useCallback(() => {
    if (Platform.OS !== 'ios') return;
    const node = containerRef.current;
    if (node && typeof node.measureInWindow === 'function') {
      node.measureInWindow((_x, y) => {
        if (typeof y === 'number' && Number.isFinite(y)) {
          const clamped = Math.max(0, Math.round(y));
          setIosTopOffset((prev) => (prev === clamped ? prev : clamped));
        }
      });
    }
  }, [containerRef]);

  useEffect(() => {
    if (Platform.OS !== 'ios') return undefined;
    const sub = Keyboard.addListener('keyboardWillShow', measureIosTopOffset);
    return () => sub.remove();
  }, [measureIosTopOffset]);

  const handleShellLayout = useCallback(() => {
    if (Platform.OS === 'android') {
      recomputeAndroidOverlap();
      return;
    }
    if (Platform.OS === 'ios') {
      measureIosTopOffset();
    }
  }, [measureIosTopOffset, recomputeAndroidOverlap]);

  const shellColumns = (
    <View
      style={[
        styles.columnFrame,
        maxWidth !== undefined ? { maxWidth, alignSelf: 'center' } : null,
      ]}
    >
      <View testID={headerTestID} style={styles.headerSection}>
        {header}
      </View>

      <View testID={bodyTestID} style={styles.bodySection}>
        {children}
      </View>

      {composer ? (
        <View testID={composerTestID} style={styles.composerSection}>
          {composer}
        </View>
      ) : null}
    </View>
  );

  if (Platform.OS === 'web') {
    const webContainerStyle: ViewStyle =
      webViewportHeight !== null
        ? ({
            position: 'fixed',
            top: webViewportOffsetTop,
            left: webViewportOffsetLeft,
            width: webViewportWidth ?? '100%',
            height: webViewportHeight,
            overflow: 'hidden',
            zIndex: 1,
            backgroundColor,
          } as unknown as ViewStyle)
        : ({
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            overflow: 'hidden',
            zIndex: 1,
            backgroundColor,
          } as unknown as ViewStyle);

    return (
      <View ref={containerRef} testID={testID} style={webContainerStyle}>
        {shellColumns}
        {overlays}
      </View>
    );
  }

  if (Platform.OS === 'ios') {
    return (
      <View
        ref={containerRef}
        testID={testID}
        onLayout={handleShellLayout}
        style={[styles.nativeRoot, { backgroundColor }]}
      >
        <KeyboardAvoidingView
          behavior="padding"
          keyboardVerticalOffset={iosTopOffset}
          style={styles.iosAvoiding}
        >
          {shellColumns}
        </KeyboardAvoidingView>
        {overlays}
      </View>
    );
  }

  return (
    <View
      ref={containerRef}
      testID={testID}
      onLayout={handleShellLayout}
      style={[
        styles.nativeRoot,
        {
          backgroundColor,
          paddingBottom: androidKeyboardOverlap,
        },
      ]}
    >
      {shellColumns}
      {overlays}
    </View>
  );
}

const styles = StyleSheet.create({
  nativeRoot: {
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
  },
  iosAvoiding: {
    flex: 1,
    minHeight: 0,
  },
  columnFrame: {
    flex: 1,
    minHeight: 0,
    width: '100%',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  headerSection: {
    flexShrink: 0,
    zIndex: 20,
  },
  bodySection: {
    flex: 1,
    minHeight: 0,
    position: 'relative',
    overflow: 'hidden',
  },
  composerSection: {
    flexShrink: 0,
    width: '100%',
    zIndex: 20,
  },
});
