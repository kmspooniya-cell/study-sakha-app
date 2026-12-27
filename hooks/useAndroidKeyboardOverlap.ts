import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, type View } from 'react-native';

/**
 * Measures actual overlap between a Modal/screen root container and the Android
 * soft keyboard using `measureInWindow`. This avoids `KeyboardAvoidingView`
 * `behavior="height"` layout oscillation loops under `adjustResize`.
 */
export function useAndroidKeyboardOverlap(active = true) {
  const containerRef = useRef<View | null>(null);
  const [keyboardOverlap, setKeyboardOverlap] = useState(0);
  const overlapRef = useRef(0);

  const updateOverlap = useCallback((next: number) => {
    const normalized = Math.max(0, Math.round(next));
    if (overlapRef.current !== normalized) {
      overlapRef.current = normalized;
      setKeyboardOverlap(normalized);
    }
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    if (!active) {
      updateOverlap(0);
      return undefined;
    }

    let rafId: number | null = null;
    const showSub = Keyboard.addListener('keyboardDidShow', (event) => {
      const keyboardTopY = event?.endCoordinates?.screenY;
      const keyboardHeight = event?.endCoordinates?.height;
      const node = containerRef.current;

      if (typeof keyboardTopY === 'number' && node && typeof node.measureInWindow === 'function') {
        if (rafId !== null) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          rafId = null;
          node.measureInWindow((_x, y, _w, h) => {
            if (typeof y === 'number' && typeof h === 'number' && h > 0) {
              const overlap = Math.max(0, y + h - keyboardTopY);
              updateOverlap(overlap);
            } else if (typeof keyboardHeight === 'number') {
              updateOverlap(keyboardHeight);
            }
          });
        });
      } else if (typeof keyboardHeight === 'number') {
        updateOverlap(keyboardHeight);
      }
    });

    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      updateOverlap(0);
    });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      showSub.remove();
      hideSub.remove();
    };
  }, [active, updateOverlap]);

  return { containerRef, keyboardOverlap };
}
