import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, LayoutAnimation, Platform, type View } from 'react-native';
import { useVisualViewport } from './useVisualViewport.web';

export interface UseChatKeyboardOptions {
  /** Whether the chat view is currently mounted/active (defaults to true). */
  enabled?: boolean;
  /** Disable LayoutAnimation transitions when the user prefers reduced motion. */
  reduceMotion?: boolean;
  /** Optional callback fired when keyboard transitions open. */
  onKeyboardShow?: () => void;
}

export interface ChatKeyboardState {
  isKeyboardVisible: boolean;
  keyboardVisibleRef: React.MutableRefObject<boolean>;
  /** Exact residual pixel overlap on Android if adjustResize leaves part of the container behind the IME. */
  androidKeyboardOverlap: number;
  /** Re-measures Android container overlap after layout changes (prevents adjustResize race/double-padding). */
  recomputeAndroidOverlap: () => void;
  /** Exact visualViewport height on Web (null on native or when visualViewport is unavailable). */
  webViewportHeight: number | null;
  /** Exact visualViewport width on Web (null on native). */
  webViewportWidth: number | null;
  /** VisualViewport vertical offset on Web (non-zero when iOS Safari / Chrome pans visual viewport). */
  webViewportOffsetTop: number;
  /** VisualViewport horizontal offset on Web. */
  webViewportOffsetLeft: number;
  /** Attach to the outer root View of ChatKeyboardShell for native measurement and ancestor scroll reset. */
  containerRef: React.RefObject<View | null>;
}

/**
 * Unified cross-platform keyboard & viewport hook for Group Chat and Friend Chat:
 * - Web (phones, Android tablets, iPads, desktop): delegates to `useVisualViewport`
 *   (`height`, `width`, `offsetTop`, `offsetLeft`) on ALL screen widths, ensures
 *   `interactive-widget=resizes-content`, locks body scroll, and resets focus scroll.
 * - iOS: tracks `keyboardWillShow` / `keyboardWillHide` synchronously with keyboard animations.
 * - Android: relies on `adjustResize` (`softwareKeyboardLayoutMode: "resize"`) and re-measures
 *   residual window overlap on show + `onLayout` so there is never double-padding or overlap.
 */
export function useChatKeyboard({
  enabled = true,
  reduceMotion = false,
  onKeyboardShow,
}: UseChatKeyboardOptions = {}): ChatKeyboardState {
  const [nativeKeyboardVisible, setNativeKeyboardVisible] = useState(false);
  const keyboardVisibleRef = useRef(false);
  const [androidKeyboardOverlap, setAndroidKeyboardOverlap] = useState(0);

  const containerRef = useRef<View | null>(null);
  const keyboardTopYRef = useRef<number | null>(null);
  const keyboardHeightRef = useRef<number>(0);
  const androidBaselineBottomRef = useRef<number | null>(null);
  const onKeyboardShowRef = useRef(onKeyboardShow);

  useEffect(() => {
    onKeyboardShowRef.current = onKeyboardShow;
  }, [onKeyboardShow]);

  const webViewport = useVisualViewport({
    enabled: enabled && Platform.OS === 'web',
    containerRef,
    onKeyboardShow,
  });

  useEffect(() => {
    if (Platform.OS === 'web') {
      keyboardVisibleRef.current = webViewport.isKeyboardOpen;
    }
  }, [webViewport.isKeyboardOpen]);

  // Native iOS + Android keyboard listeners
  const animateIfAllowed = useCallback(() => {
    if (Platform.OS === 'android' && !reduceMotion && typeof LayoutAnimation?.configureNext === 'function') {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
  }, [reduceMotion]);

  const recomputeAndroidOverlap = useCallback(() => {
    if (!enabled || Platform.OS !== 'android') return;
    const containerNode = containerRef.current;
    if (!containerNode || typeof containerNode.measureInWindow !== 'function') return;

    containerNode.measureInWindow((_x, y, _w, height) => {
      if (!Number.isFinite(y) || !Number.isFinite(height)) return;
      const containerBottom = y + height;

      if (!keyboardVisibleRef.current) {
        if (height > 0) {
          androidBaselineBottomRef.current = containerBottom;
        }
        setAndroidKeyboardOverlap((prev) => (prev === 0 ? prev : 0));
        return;
      }

      const keyboardTopY = keyboardTopYRef.current;
      const keyboardHeight = keyboardHeightRef.current;
      let overlap = 0;

      if (typeof keyboardTopY === 'number' && keyboardTopY > 0) {
        overlap = Math.max(0, Math.round(containerBottom - keyboardTopY));
      } else if (keyboardHeight > 0) {
        const baselineBottom = androidBaselineBottomRef.current ?? containerBottom;
        const nativeShrink = Math.max(0, baselineBottom - containerBottom);
        overlap = Math.max(0, Math.round(keyboardHeight - nativeShrink));
      }

      setAndroidKeyboardOverlap((prev) => {
        if (prev === overlap) return prev;
        animateIfAllowed();
        return overlap;
      });
    });
  }, [animateIfAllowed, enabled]);

  useEffect(() => {
    if (!enabled || Platform.OS === 'web') {
      keyboardVisibleRef.current = false;
      keyboardTopYRef.current = null;
      keyboardHeightRef.current = 0;
      return undefined;
    }

    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    let rafId: number | null = null;

    const showSub = Keyboard.addListener(showEvent, (event) => {
      keyboardVisibleRef.current = true;
      setNativeKeyboardVisible(true);
      onKeyboardShowRef.current?.();

      if (Platform.OS === 'android') {
        const keyboardTopY = event?.endCoordinates?.screenY;
        const keyboardHeight = event?.endCoordinates?.height;
        keyboardTopYRef.current = typeof keyboardTopY === 'number' && keyboardTopY > 0 ? keyboardTopY : null;
        keyboardHeightRef.current = typeof keyboardHeight === 'number' && keyboardHeight > 0 ? keyboardHeight : 0;
        if (typeof requestAnimationFrame === 'function') {
          rafId = requestAnimationFrame(() => {
            rafId = null;
            recomputeAndroidOverlap();
          });
        } else {
          recomputeAndroidOverlap();
        }
      }
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      keyboardVisibleRef.current = false;
      keyboardTopYRef.current = null;
      keyboardHeightRef.current = 0;
      setNativeKeyboardVisible(false);
      if (Platform.OS === 'android') {
        setAndroidKeyboardOverlap((prev) => {
          if (prev === 0) return prev;
          animateIfAllowed();
          return 0;
        });
      }
    });

    return () => {
      showSub.remove();
      hideSub.remove();
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      keyboardVisibleRef.current = false;
      keyboardTopYRef.current = null;
      keyboardHeightRef.current = 0;
      setNativeKeyboardVisible(false);
      setAndroidKeyboardOverlap(0);
    };
  }, [animateIfAllowed, enabled, recomputeAndroidOverlap]);

  const isKeyboardVisible = !enabled
    ? false
    : Platform.OS === 'web'
      ? webViewport.isKeyboardOpen
      : nativeKeyboardVisible;

  return {
    isKeyboardVisible,
    keyboardVisibleRef,
    androidKeyboardOverlap: enabled ? androidKeyboardOverlap : 0,
    recomputeAndroidOverlap,
    webViewportHeight: enabled ? webViewport.height : null,
    webViewportWidth: enabled ? webViewport.width : null,
    webViewportOffsetTop: enabled ? webViewport.offsetTop : 0,
    webViewportOffsetLeft: enabled ? webViewport.offsetLeft : 0,
    containerRef,
  };
}
