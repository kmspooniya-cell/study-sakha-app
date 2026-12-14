import { useEffect, useRef, useState } from 'react';
import { Platform, type View } from 'react-native';

export interface VisualViewportMetrics {
  height: number | null;
  width: number | null;
  offsetTop: number;
  offsetLeft: number;
  isKeyboardOpen: boolean;
}

export interface UseVisualViewportOptions {
  enabled?: boolean;
  containerRef: React.RefObject<View | null>;
  onKeyboardShow?: () => void;
}

function readViewportMetrics(): {
  height: number | null;
  width: number | null;
  offsetTop: number;
  offsetLeft: number;
} {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return { height: null, width: null, offsetTop: 0, offsetLeft: 0 };
  }
  const vv = window.visualViewport;
  const visibleH = vv ? vv.height : window.innerHeight;
  const visibleW = vv ? vv.width : window.innerWidth;
  return {
    height: Number.isFinite(visibleH) && visibleH > 0 ? Math.floor(visibleH) : null,
    width: Number.isFinite(visibleW) && visibleW > 0 ? Math.floor(visibleW) : null,
    offsetTop: vv && Number.isFinite(vv.offsetTop) ? Math.max(0, Math.round(vv.offsetTop)) : 0,
    offsetLeft: vv && Number.isFinite(vv.offsetLeft) ? Math.max(0, Math.round(vv.offsetLeft)) : 0,
  };
}

function isWebTextInputFocused(): boolean {
  if (typeof document === 'undefined') return false;
  const active = document.activeElement as HTMLElement | null;
  if (!active) return false;
  const tag = active.tagName?.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || Boolean(active.isContentEditable);
}

/**
 * Resets outer document/root/ancestor scroll offsets caused by browser focus-into-view,
 * as well as the shell's own non-list wrapper nodes, without touching the message list scroller.
 */
export function resetWebChatScrollOffsets(containerNode: View | null): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.scrollY !== 0 || window.scrollX !== 0) {
    window.scrollTo?.(0, 0);
  }
  if (document.documentElement) {
    if (document.documentElement.scrollTop !== 0) document.documentElement.scrollTop = 0;
    if (document.documentElement.scrollLeft !== 0) document.documentElement.scrollLeft = 0;
  }
  if (document.body) {
    if (document.body.scrollTop !== 0) document.body.scrollTop = 0;
    if (document.body.scrollLeft !== 0) document.body.scrollLeft = 0;
  }

  const rootEl = containerNode as unknown as HTMLElement | null;
  if (!rootEl) return;

  if (rootEl.scrollTop !== 0) rootEl.scrollTop = 0;
  if (rootEl.scrollLeft !== 0) rootEl.scrollLeft = 0;

  const columnFrame = rootEl.firstElementChild as HTMLElement | null;
  if (columnFrame) {
    if (columnFrame.scrollTop !== 0) columnFrame.scrollTop = 0;
    if (columnFrame.scrollLeft !== 0) columnFrame.scrollLeft = 0;
  }

  let cursor = rootEl.parentElement;
  while (cursor && cursor !== document.body && cursor !== document.documentElement) {
    if (cursor.scrollTop !== 0) cursor.scrollTop = 0;
    if (cursor.scrollLeft !== 0) cursor.scrollLeft = 0;
    cursor = cursor.parentElement;
  }
}

function isInsideChatBody(target: EventTarget | null, containerNode: View | null): boolean {
  if (!target || typeof (target as HTMLElement).closest !== 'function') return false;
  const el = target as HTMLElement;
  const rootEl = containerNode as unknown as HTMLElement | null;
  const bodyEl =
    (rootEl?.firstElementChild?.children?.[1] as HTMLElement | undefined) ??
    rootEl?.querySelector?.(
      '[data-testid="chat-shell-body"], [data-testid="chat-canvas-wrapper"], [data-testid="direct-chat-canvas-wrapper"]'
    );
  if (bodyEl && (bodyEl === el || bodyEl.contains(el))) {
    return true;
  }
  return Boolean(el.closest('[data-testid="chat-shell-body"], [data-testid="chat-canvas-wrapper"], [data-testid="direct-chat-canvas-wrapper"]'));
}

/**
 * Live `window.visualViewport` sync hook for Web (Android Chrome phone/tablet, iOS Safari, WebViews).
 * Tracks exact visible viewport dimensions and offsets so the chat shell shrinks flush above the IME.
 */
export function useVisualViewport({
  enabled = true,
  containerRef,
  onKeyboardShow,
}: UseVisualViewportOptions): VisualViewportMetrics {
  const initial = enabled ? readViewportMetrics() : { height: null, width: null, offsetTop: 0, offsetLeft: 0 };
  const [height, setHeight] = useState<number | null>(initial.height);
  const [width, setWidth] = useState<number | null>(initial.width);
  const [offsetTop, setOffsetTop] = useState<number>(initial.offsetTop);
  const [offsetLeft, setOffsetLeft] = useState<number>(initial.offsetLeft);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState<boolean>(false);

  const baselineHeightRef = useRef<number | null>(null);
  const lastWidthRef = useRef<number | null>(null);
  const keyboardOpenRef = useRef<boolean>(false);
  const onKeyboardShowRef = useRef(onKeyboardShow);

  useEffect(() => {
    onKeyboardShowRef.current = onKeyboardShow;
  }, [onKeyboardShow]);

  useEffect(() => {
    if (!enabled || Platform.OS !== 'web' || typeof window === 'undefined' || typeof document === 'undefined') {
      keyboardOpenRef.current = false;
      return undefined;
    }

    const vv = window.visualViewport;
    const viewportMeta = document.querySelector?.('meta[name="viewport"]');
    const prevViewportContent = viewportMeta?.getAttribute('content') ?? null;
    let nextViewportContent = prevViewportContent;
    if (nextViewportContent != null) {
      if (!nextViewportContent.includes('viewport-fit=')) {
        nextViewportContent = `${nextViewportContent}, viewport-fit=cover`;
      }
      if (!nextViewportContent.includes('interactive-widget=')) {
        nextViewportContent = `${nextViewportContent}, interactive-widget=resizes-content`;
      }
      if (nextViewportContent !== prevViewportContent) {
        viewportMeta?.setAttribute('content', nextViewportContent);
      }
    }

    const docEl = document.documentElement;
    const body = document.body;
    const prevDocOverflow = docEl?.style?.overflow ?? '';
    const prevDocOverscroll = docEl?.style?.overscrollBehavior ?? '';
    const prevBodyOverflow = body?.style?.overflow ?? '';
    const prevBodyOverscroll = body?.style?.overscrollBehavior ?? '';

    if (docEl?.style && body?.style) {
      docEl.style.overflow = 'hidden';
      docEl.style.overscrollBehavior = 'none';
      body.style.overflow = 'hidden';
      body.style.overscrollBehavior = 'none';
    }

    const initialMetrics = readViewportMetrics();
    baselineHeightRef.current = initialMetrics.height;
    lastWidthRef.current = initialMetrics.width;

    const scheduledTimers = new Set<ReturnType<typeof setTimeout>>();
    let rafId: number | null = null;

    const syncViewport = () => {
      const currentVv = window.visualViewport;
      const layoutH = window.innerHeight;
      const metrics = readViewportMetrics();
      const visibleH = metrics.height ?? layoutH;
      const visibleW = metrics.width ?? window.innerWidth;
      const nextOffsetTop = metrics.offsetTop;
      const nextOffsetLeft = metrics.offsetLeft;
      const focused = isWebTextInputFocused();

      const inset = currentVv
        ? Math.max(0, Math.floor(layoutH - (currentVv.height ?? layoutH) - (currentVv.offsetTop ?? 0)))
        : 0;

      // Only reset baseline height on real orientation/layout-width changes (> 40px)
      // when unfocused, or when the viewport grows back to full height.
      if (
        lastWidthRef.current == null ||
        (Math.abs(lastWidthRef.current - visibleW) > 40 && !focused)
      ) {
        lastWidthRef.current = visibleW;
        baselineHeightRef.current = visibleH;
      } else {
        lastWidthRef.current = visibleW;
        if (
          baselineHeightRef.current == null ||
          visibleH > baselineHeightRef.current ||
          (!focused && inset <= 20 && nextOffsetTop === 0)
        ) {
          baselineHeightRef.current = visibleH;
        }
      }

      const heightDrop = baselineHeightRef.current
        ? Math.max(0, Math.floor(baselineHeightRef.current - visibleH))
        : 0;
      const nextKbOpen =
        inset > 80 || (heightDrop > 100 && (focused || keyboardOpenRef.current));

      if (keyboardOpenRef.current !== nextKbOpen) {
        keyboardOpenRef.current = nextKbOpen;
        setIsKeyboardOpen(nextKbOpen);
        if (nextKbOpen) {
          onKeyboardShowRef.current?.();
        }
      }

      setHeight((prev) => (prev === visibleH ? prev : visibleH));
      setWidth((prev) => (prev === visibleW ? prev : visibleW));
      setOffsetTop((prev) => (prev === nextOffsetTop ? prev : nextOffsetTop));
      setOffsetLeft((prev) => (prev === nextOffsetLeft ? prev : nextOffsetLeft));

      resetWebChatScrollOffsets(containerRef.current);
    };

    const scheduleResync = (delays: readonly number[]) => {
      resetWebChatScrollOffsets(containerRef.current);
      if (typeof requestAnimationFrame === 'function') {
        if (rafId !== null && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(rafId);
        }
        rafId = requestAnimationFrame(() => {
          rafId = null;
          syncViewport();
        });
      }
      for (const delayMs of delays) {
        const timer = setTimeout(() => {
          scheduledTimers.delete(timer);
          syncViewport();
        }, delayMs);
        scheduledTimers.add(timer);
      }
    };

    const handleFocusIn = () => {
      scheduleResync([50, 140, 260, 420, 650]);
    };

    const handleFocusOut = () => {
      scheduleResync([50, 160, 320]);
    };

    const handleScrollReset = (event: Event) => {
      if (isInsideChatBody(event.target, containerRef.current)) return;
      resetWebChatScrollOffsets(containerRef.current);
    };

    syncViewport();
    vv?.addEventListener?.('resize', syncViewport);
    vv?.addEventListener?.('scroll', syncViewport);
    window.addEventListener?.('resize', syncViewport);
    window.addEventListener?.('orientationchange', handleFocusOut);
    window.addEventListener?.('scroll', handleScrollReset, { passive: true });
    document.addEventListener?.('focusin', handleFocusIn);
    document.addEventListener?.('focusout', handleFocusOut);
    document.addEventListener?.('scroll', handleScrollReset, true);

    return () => {
      vv?.removeEventListener?.('resize', syncViewport);
      vv?.removeEventListener?.('scroll', syncViewport);
      if (typeof window !== 'undefined') {
        window.removeEventListener?.('resize', syncViewport);
        window.removeEventListener?.('orientationchange', handleFocusOut);
        window.removeEventListener?.('scroll', handleScrollReset);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener?.('focusin', handleFocusIn);
        document.removeEventListener?.('focusout', handleFocusOut);
        document.removeEventListener?.('scroll', handleScrollReset, true);
      }
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      for (const timer of scheduledTimers) {
        clearTimeout(timer);
      }
      scheduledTimers.clear();
      if (docEl?.style && body?.style) {
        docEl.style.overflow = prevDocOverflow;
        docEl.style.overscrollBehavior = prevDocOverscroll;
        body.style.overflow = prevBodyOverflow;
        body.style.overscrollBehavior = prevBodyOverscroll;
      }
      if (viewportMeta && prevViewportContent !== null && nextViewportContent !== prevViewportContent) {
        viewportMeta.setAttribute('content', prevViewportContent);
      }
      keyboardOpenRef.current = false;
      setIsKeyboardOpen(false);
      setHeight(null);
      setWidth(null);
      setOffsetTop(0);
      setOffsetLeft(0);
    };
  }, [containerRef, enabled]);

  return {
    height: enabled ? height : null,
    width: enabled ? width : null,
    offsetTop: enabled ? offsetTop : 0,
    offsetLeft: enabled ? offsetLeft : 0,
    isKeyboardOpen: enabled ? isKeyboardOpen : false,
  };
}
