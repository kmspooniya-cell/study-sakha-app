import React, {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Canvas,
  PaintStyle,
  Picture,
  Skia,
  StrokeCap,
  type SkColor,
  type SkPaint,
  type SkPath,
  type SkPicture,
} from '@shopify/react-native-skia';
import {
  buildCanopyShowerParticles,
  buildRadialBurstParticles,
  buildShockwavePair,
  buildSideCannonParticles,
  MAX_PARTICLES,
  stepParticlesPhysics,
  type Particle,
  type Shockwave,
} from './celebrationParticles';

export interface CelebrationShowerHandle {
  launchFullCelebration: (originX: number, originY: number, accentColors: string[]) => void;
  launchMedallionBurst: (originX: number, originY: number, accentColors: string[]) => void;
  applyTouchWind: (x: number, y: number) => void;
  resetTouchWind: () => void;
}

interface CelebrationShowerProps {
  width: number;
  height: number;
}

interface NativeParticle extends Particle {
  skColor: SkColor;
  skSecondaryColor: SkColor;
}

interface NativeShockwave extends Shockwave {
  skColor: SkColor;
}

interface SkiaResources {
  fillPaint: SkPaint;
  strokePaint: SkPaint;
  petalPath: SkPath;
  petalVeinPath: SkPath;
  ribbonPath: SkPath;
  starPath: SkPath;
  whiteColor: SkColor;
  starFillColor: SkColor;
}

function disposeResourceSafely(resource: { dispose?: () => void } | null | undefined) {
  if (resource && typeof resource.dispose === 'function') {
    resource.dispose();
  }
}

function toFiniteDimension(value: number, fallback: number): number {
  return Number.isFinite(value) && value > 0 ? Math.max(1, value) : fallback;
}

function toFiniteCoord(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

export const CelebrationShower = memo(
  forwardRef<CelebrationShowerHandle, CelebrationShowerProps>(({ width, height }, ref) => {
    const nextIdRef = useRef<number>(1);
    const pendingTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
    const lastTouchRef = useRef<{ x: number; y: number } | null>(null);
    const isMountedRef = useRef<boolean>(true);
    const colorCacheRef = useRef<Map<string, SkColor>>(new Map());

    const particlesRef = useRef<NativeParticle[]>([]);
    const shockwavesRef = useRef<NativeShockwave[]>([]);
    const rafRef = useRef<number | null>(null);
    const lastFrameTimeRef = useRef<number>(0);

    const activePicRef = useRef<SkPicture | null>(null);
    const prevPicRef = useRef<SkPicture | null>(null);
    const retiredPicRef = useRef<SkPicture | null>(null);

    const [picture, setPicture] = useState<SkPicture | null>(null);

    const safeWidth = toFiniteDimension(width, 360);
    const safeHeight = toFiniteDimension(height, 780);
    const boundsRef = useRef<{ width: number; height: number }>({
      width: safeWidth,
      height: safeHeight,
    });
    boundsRef.current = { width: safeWidth, height: safeHeight };

    const resources = useMemo<SkiaResources>(() => {
      const fillPaint = Skia.Paint();
      fillPaint.setAntiAlias(true);
      fillPaint.setStyle(PaintStyle.Fill);

      const strokePaint = Skia.Paint();
      strokePaint.setAntiAlias(true);
      strokePaint.setStyle(PaintStyle.Stroke);
      strokePaint.setStrokeCap(StrokeCap.Round);

      const petalPath = Skia.Path.Make();
      petalPath.moveTo(0, -1);
      petalPath.cubicTo(0.72, -0.35, 0.56, 0.65, 0, 1);
      petalPath.cubicTo(-0.56, 0.65, -0.72, -0.35, 0, -1);
      petalPath.close();

      const petalVeinPath = Skia.Path.Make();
      petalVeinPath.moveTo(0, -0.78);
      petalVeinPath.cubicTo(0.34, -0.2, 0.26, 0.4, 0, 0.72);

      const ribbonPath = Skia.Path.Make();
      ribbonPath.moveTo(-1, -0.3);
      ribbonPath.quadTo(-0.3, 0.55, 0, 0);
      ribbonPath.quadTo(0.3, -0.55, 1, 0.25);

      const starPath = Skia.Path.Make();
      starPath.moveTo(0, -1);
      starPath.lineTo(0.28, -0.28);
      starPath.lineTo(1, 0);
      starPath.lineTo(0.28, 0.28);
      starPath.lineTo(0, 1);
      starPath.lineTo(-0.28, 0.28);
      starPath.lineTo(-1, 0);
      starPath.lineTo(-0.28, -0.28);
      starPath.close();

      return {
        fillPaint,
        strokePaint,
        petalPath,
        petalVeinPath,
        ribbonPath,
        starPath,
        whiteColor: Skia.Color('#FFFFFF'),
        starFillColor: Skia.Color('#FFFBEB'),
      };
    }, []);

    const getCachedColor = useCallback((hex: string): SkColor => {
      const key = typeof hex === 'string' && hex.length > 0 ? hex : '#FFFFFF';
      let cached = colorCacheRef.current.get(key);
      if (!cached) {
        cached = Skia.Color(key);
        colorCacheRef.current.set(key, cached);
      }
      return cached;
    }, []);

    const toNativeParticles = useCallback(
      (list: Particle[]): NativeParticle[] =>
        list.map((p) => ({
          ...p,
          skColor: getCachedColor(p.color),
          skSecondaryColor: getCachedColor(p.secondaryColor),
        })),
      [getCachedColor]
    );

    const toNativeShockwaves = useCallback(
      (list: Shockwave[]): NativeShockwave[] =>
        list.map((w) => ({
          ...w,
          skColor: getCachedColor(w.color),
        })),
      [getCachedColor]
    );

    const commitPicture = useCallback((nextPic: SkPicture | null) => {
      const staleRetired = retiredPicRef.current;
      if (staleRetired && staleRetired !== nextPic) {
        disposeResourceSafely(staleRetired);
      }
      retiredPicRef.current = prevPicRef.current;
      prevPicRef.current = activePicRef.current;
      activePicRef.current = nextPic;
      setPicture(nextPic);
    }, []);

    const tick = useCallback(
      (timestamp: number) => {
        if (!isMountedRef.current) {
          rafRef.current = null;
          return;
        }

        const particles = particlesRef.current;
        const waves = shockwavesRef.current;

        if (particles.length === 0 && waves.length === 0) {
          rafRef.current = null;
          lastFrameTimeRef.current = 0;
          if (activePicRef.current !== null) {
            commitPicture(null);
          }
          return;
        }

        const rawDt =
          lastFrameTimeRef.current > 0 ? timestamp - lastFrameTimeRef.current : 16.6667;
        lastFrameTimeRef.current = timestamp > 0 ? timestamp : lastFrameTimeRef.current + 16.6667;
        const dtMs =
          !Number.isFinite(rawDt) || rawDt <= 0 ? 16.6667 : Math.min(34, Math.max(1, rawDt));

        const { width: bw, height: bh } = boundsRef.current;
        const hasActive = stepParticlesPhysics(particles, waves, dtMs, bw, bh);

        if (!hasActive) {
          rafRef.current = null;
          lastFrameTimeRef.current = 0;
          if (activePicRef.current !== null) {
            commitPicture(null);
          }
          return;
        }

        const rec = Skia.PictureRecorder();
        try {
          const canvas = rec.beginRecording(Skia.XYWHRect(0, 0, bw, bh));
          const {
            fillPaint,
            strokePaint,
            petalPath,
            petalVeinPath,
            ribbonPath,
            starPath,
            whiteColor,
            starFillColor,
          } = resources;

          for (let i = 0; i < waves.length; i++) {
            const w = waves[i];
            if (
              !Number.isFinite(w.x) ||
              !Number.isFinite(w.y) ||
              !Number.isFinite(w.radius) ||
              w.radius <= 0
            ) {
              continue;
            }
            strokePaint.setColor(w.skColor);
            strokePaint.setAlphaf(Math.max(0, Math.min(1, w.opacity)));
            strokePaint.setStrokeWidth(Math.max(0.5, w.strokeWidth));
            canvas.drawCircle(w.x, w.y, w.radius, strokePaint);
          }

          for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            if (
              p.opacity <= 0.005 ||
              !Number.isFinite(p.x) ||
              !Number.isFinite(p.y) ||
              !Number.isFinite(p.size) ||
              p.size <= 0
            ) {
              continue;
            }

            const tumbleScaleX = Math.max(0.22, Math.abs(Math.cos(p.tilt)));
            const glintAlpha = Math.max(0, Math.sin(p.tilt)) * 0.52;

            canvas.save();
            canvas.translate(p.x, p.y);
            canvas.rotate(p.rotation, 0, 0);

            if (p.kind === 'star') {
              const s = p.size;
              fillPaint.setColor(p.skColor);
              fillPaint.setAlphaf(p.opacity * 0.24);
              canvas.drawCircle(0, 0, s * 1.1, fillPaint);

              canvas.scale(s, s);
              fillPaint.setColor(starFillColor);
              fillPaint.setAlphaf(p.opacity);
              canvas.drawPath(starPath, fillPaint);
            } else if (p.kind === 'petal') {
              const s = p.size;
              canvas.scale(tumbleScaleX * s, s);
              fillPaint.setColor(p.skColor);
              fillPaint.setAlphaf(p.opacity);
              canvas.drawPath(petalPath, fillPaint);

              strokePaint.setColor(p.skSecondaryColor);
              strokePaint.setAlphaf(p.opacity * 0.72);
              strokePaint.setStrokeWidth(0.9 / s);
              canvas.drawPath(petalVeinPath, strokePaint);
            } else if (p.kind === 'ribbon') {
              const s = p.size * 1.15;
              canvas.scale(tumbleScaleX * s, s);
              strokePaint.setColor(p.skColor);
              strokePaint.setAlphaf(p.opacity);
              strokePaint.setStrokeWidth(2.6 / s);
              canvas.drawPath(ribbonPath, strokePaint);

              if (glintAlpha > 0.01) {
                strokePaint.setColor(whiteColor);
                strokePaint.setAlphaf(p.opacity * glintAlpha);
                strokePaint.setStrokeWidth(0.8 / s);
                canvas.drawPath(ribbonPath, strokePaint);
              }
            } else {
              const w = p.size * 1.05;
              const h = p.size * 0.62;
              canvas.scale(tumbleScaleX, 1);
              fillPaint.setColor(p.skColor);
              fillPaint.setAlphaf(p.opacity);
              canvas.drawRRect(
                Skia.RRectXY(Skia.XYWHRect(-w / 2, -h / 2, w, h), 1.6, 1.6),
                fillPaint
              );

              if (glintAlpha > 0.01) {
                fillPaint.setColor(whiteColor);
                fillPaint.setAlphaf(p.opacity * glintAlpha);
                canvas.drawRRect(
                  Skia.RRectXY(Skia.XYWHRect(-w / 2, -h / 2, w, h * 0.45), 1.2, 1.2),
                  fillPaint
                );
              }
            }

            canvas.restore();
          }

          const nextPic = rec.finishRecordingAsPicture();
          commitPicture(nextPic);
        } finally {
          disposeResourceSafely(rec);
        }

        if (isMountedRef.current) {
          rafRef.current = requestAnimationFrame(tick);
        }
      },
      [commitPicture, resources]
    );

    const ensureLoopRunning = useCallback(() => {
      if (!isMountedRef.current) return;
      if (rafRef.current === null) {
        lastFrameTimeRef.current = 0;
        rafRef.current = requestAnimationFrame(tick);
      }
    }, [tick]);

    const pushBurst = useCallback(
      (newParticles: NativeParticle[], newWaves: NativeShockwave[]) => {
        if (!isMountedRef.current) return;
        const list = particlesRef.current;
        for (let i = 0; i < newParticles.length; i++) {
          if (list.length >= MAX_PARTICLES) {
            list.shift();
          }
          list.push(newParticles[i]);
        }
        const waves = shockwavesRef.current;
        for (let i = 0; i < newWaves.length; i++) {
          waves.push(newWaves[i]);
        }
        ensureLoopRunning();
      },
      [ensureLoopRunning]
    );

    const clearPendingTimers = useCallback(() => {
      pendingTimersRef.current.forEach((timer) => clearTimeout(timer));
      pendingTimersRef.current = [];
    }, []);

    const allocId = useCallback(() => nextIdRef.current++, []);

    useImperativeHandle(
      ref,
      () => ({
        launchFullCelebration: (originX, originY, accentColors) => {
          if (!isMountedRef.current) return;
          clearPendingTimers();
          const { width: bw } = boundsRef.current;
          const ox = toFiniteCoord(originX, bw / 2);
          const oy = toFiniteCoord(originY, 175);
          const safeColors = Array.isArray(accentColors) ? accentColors : [];

          const waves = toNativeShockwaves(
            buildShockwavePair(ox, oy, safeColors, allocId)
          );
          const burst = toNativeParticles(
            buildRadialBurstParticles(ox, oy, 24, safeColors, allocId)
          );
          pushBurst(burst, waves);

          const t1 = setTimeout(() => {
            pendingTimersRef.current = pendingTimersRef.current.filter((item) => item !== t1);
            if (!isMountedRef.current) return;
            const curBounds = boundsRef.current;
            pushBurst(
              toNativeParticles(
                buildSideCannonParticles(curBounds.width, curBounds.height, safeColors, allocId)
              ),
              []
            );
          }, 170);

          const t2 = setTimeout(() => {
            pendingTimersRef.current = pendingTimersRef.current.filter((item) => item !== t2);
            if (!isMountedRef.current) return;
            const curBounds = boundsRef.current;
            pushBurst(
              toNativeParticles(
                buildCanopyShowerParticles(curBounds.width, 18, safeColors, allocId)
              ),
              []
            );
          }, 420);

          const t3 = setTimeout(() => {
            pendingTimersRef.current = pendingTimersRef.current.filter((item) => item !== t3);
            if (!isMountedRef.current) return;
            const curBounds = boundsRef.current;
            pushBurst(
              toNativeParticles(
                buildCanopyShowerParticles(curBounds.width, 14, safeColors, allocId)
              ),
              []
            );
          }, 860);

          pendingTimersRef.current.push(t1, t2, t3);
        },

        launchMedallionBurst: (originX, originY, accentColors) => {
          if (!isMountedRef.current) return;
          const { width: bw } = boundsRef.current;
          const ox = toFiniteCoord(originX, bw / 2);
          const oy = toFiniteCoord(originY, 175);
          const safeColors = Array.isArray(accentColors) ? accentColors : [];

          const waves = toNativeShockwaves(
            buildShockwavePair(ox, oy, safeColors, allocId)
          );
          const burst = toNativeParticles(
            buildRadialBurstParticles(ox, oy, 28, safeColors, allocId)
          );
          pushBurst(burst, waves);
        },

        applyTouchWind: (x, y) => {
          if (!Number.isFinite(x) || !Number.isFinite(y)) return;
          const prev = lastTouchRef.current;
          lastTouchRef.current = { x, y };
          if (!prev) return;

          const moveDx = Math.max(-18, Math.min(18, x - prev.x));
          const moveDy = Math.max(-18, Math.min(18, y - prev.y));

          const list = particlesRef.current;
          for (let i = 0; i < list.length; i++) {
            const p = list[i];
            const dx = p.x - x;
            const dy = p.y - y;
            const distSq = dx * dx + dy * dy;
            if (distSq < 115 * 115) {
              const influence = 1 - Math.sqrt(distSq) / 115;
              p.vx += moveDx * 0.12 * influence;
              p.vy += moveDy * 0.08 * influence;
              p.rotSpeed += moveDx * 0.14 * influence;
            }
          }
        },

        resetTouchWind: () => {
          lastTouchRef.current = null;
        },
      }),
      [
        allocId,
        clearPendingTimers,
        pushBurst,
        toNativeParticles,
        toNativeShockwaves,
      ]
    );

    useEffect(() => {
      isMountedRef.current = true;
      return () => {
        isMountedRef.current = false;
        clearPendingTimers();
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        particlesRef.current = [];
        shockwavesRef.current = [];
        const active = activePicRef.current;
        const prev = prevPicRef.current;
        const retired = retiredPicRef.current;
        activePicRef.current = null;
        prevPicRef.current = null;
        retiredPicRef.current = null;
        setTimeout(() => {
          disposeResourceSafely(active);
          disposeResourceSafely(prev);
          disposeResourceSafely(retired);
          disposeResourceSafely(resources.fillPaint);
          disposeResourceSafely(resources.strokePaint);
          disposeResourceSafely(resources.petalPath);
          disposeResourceSafely(resources.petalVeinPath);
          disposeResourceSafely(resources.ribbonPath);
          disposeResourceSafely(resources.starPath);
        }, 150);
      };
    }, [clearPendingTimers, resources]);

    return (
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
          {picture ? <Picture picture={picture} /> : null}
        </Canvas>
      </View>
    );
  })
);

CelebrationShower.displayName = 'CelebrationShower';
