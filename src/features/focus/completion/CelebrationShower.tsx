import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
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
  runOnJS,
  runOnUI,
  useFrameCallback,
  useSharedValue,
} from 'react-native-reanimated';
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

function createEmptyPicture(width: number, height: number): SkPicture {
  const rec = Skia.PictureRecorder();
  rec.beginRecording(Skia.XYWHRect(0, 0, Math.max(1, width), Math.max(1, height)));
  const pic = rec.finishRecordingAsPicture();
  rec.dispose();
  return pic;
}

function disposePictureSafely(pic: SkPicture | null | undefined) {
  if (pic && typeof pic.dispose === 'function') {
    pic.dispose();
  }
}

export const CelebrationShower = forwardRef<CelebrationShowerHandle, CelebrationShowerProps>(
  ({ width, height }, ref) => {
    const nextIdRef = useRef<number>(1);
    const pendingTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
    const lastTouchRef = useRef<{ x: number; y: number } | null>(null);
    const isMountedRef = useRef<boolean>(true);
    const colorCacheRef = useRef<Map<string, SkColor>>(new Map());

    const safeWidth = Math.max(1, width);
    const safeHeight = Math.max(1, height);

    const emptyPicture = useMemo(() => createEmptyPicture(1, 1), []);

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

    const pictureSV = useSharedValue<SkPicture>(emptyPicture);
    const prevPicSV = useSharedValue<SkPicture | null>(null);
    const retiredPicSV = useSharedValue<SkPicture | null>(null);
    const particlesSV = useSharedValue<NativeParticle[]>([]);
    const shockwavesSV = useSharedValue<NativeShockwave[]>([]);
    const boundsSV = useSharedValue<{ width: number; height: number }>({
      width: safeWidth,
      height: safeHeight,
    });

    useEffect(() => {
      boundsSV.value = { width: safeWidth, height: safeHeight };
    }, [boundsSV, safeHeight, safeWidth]);

    const getCachedColor = useCallback((hex: string): SkColor => {
      let cached = colorCacheRef.current.get(hex);
      if (!cached) {
        cached = Skia.Color(hex);
        colorCacheRef.current.set(hex, cached);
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

    const frameCallbackRef = useRef<{ setActive: (active: boolean) => void } | null>(null);

    const handleLoopIdle = useCallback(() => {
      if (!isMountedRef.current) return;
      if (pendingTimersRef.current.length === 0) {
        frameCallbackRef.current?.setActive(false);
      }
    }, []);

    const frameCallback = useFrameCallback((frameInfo) => {
      'worklet';
      const particles = particlesSV.value;
      const waves = shockwavesSV.value;

      if (particles.length === 0 && waves.length === 0) {
        pictureSV.value = emptyPicture;
        runOnJS(handleLoopIdle)();
        return;
      }

      const rawDt = frameInfo.timeSincePreviousFrame;
      const dtMs =
        rawDt === null || rawDt <= 0 ? 16.6667 : Math.min(34, Math.max(1, rawDt));
      const { width: bw, height: bh } = boundsSV.value;

      const hasActive = stepParticlesPhysics(particles, waves, dtMs, bw, bh);

      const staleRetired = retiredPicSV.value;
      if (staleRetired && staleRetired !== emptyPicture) {
        disposePictureSafely(staleRetired);
      }
      retiredPicSV.value = prevPicSV.value;

      if (!hasActive) {
        prevPicSV.value = null;
        pictureSV.value = emptyPicture;
        runOnJS(handleLoopIdle)();
        return;
      }

      const rec = Skia.PictureRecorder();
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
        strokePaint.setColor(w.skColor);
        strokePaint.setAlphaf(Math.max(0, Math.min(1, w.opacity)));
        strokePaint.setStrokeWidth(w.strokeWidth);
        canvas.drawCircle(w.x, w.y, w.radius, strokePaint);
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (p.opacity <= 0.005) continue;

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
          canvas.drawRRect(Skia.RRectXY(Skia.XYWHRect(-w / 2, -h / 2, w, h), 1.6, 1.6), fillPaint);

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
      rec.dispose();
      prevPicSV.value = nextPic;
      pictureSV.value = nextPic;
    }, false);

    useEffect(() => {
      frameCallbackRef.current = frameCallback;
    }, [frameCallback]);

    const pushBurstToUI = useCallback(
      (newParticles: NativeParticle[], newWaves: NativeShockwave[]) => {
        runOnUI((pList: NativeParticle[], wList: NativeShockwave[]) => {
          'worklet';
          const list = particlesSV.value;
          for (let i = 0; i < pList.length; i++) {
            if (list.length >= MAX_PARTICLES) {
              list.shift();
            }
            list.push(pList[i]);
          }
          const waves = shockwavesSV.value;
          for (let i = 0; i < wList.length; i++) {
            waves.push(wList[i]);
          }
        })(newParticles, newWaves);
        frameCallback.setActive(true);
      },
      [frameCallback, particlesSV, shockwavesSV]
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
          clearPendingTimers();
          const waves = toNativeShockwaves(
            buildShockwavePair(originX, originY, accentColors, allocId)
          );
          const burst = toNativeParticles(
            buildRadialBurstParticles(originX, originY, 24, accentColors, allocId)
          );
          pushBurstToUI(burst, waves);

          const t1 = setTimeout(() => {
            pendingTimersRef.current = pendingTimersRef.current.filter((item) => item !== t1);
            if (!isMountedRef.current) return;
            pushBurstToUI(
              toNativeParticles(buildSideCannonParticles(safeWidth, safeHeight, accentColors, allocId)),
              []
            );
          }, 170);

          const t2 = setTimeout(() => {
            pendingTimersRef.current = pendingTimersRef.current.filter((item) => item !== t2);
            if (!isMountedRef.current) return;
            pushBurstToUI(
              toNativeParticles(buildCanopyShowerParticles(safeWidth, 18, accentColors, allocId)),
              []
            );
          }, 420);

          const t3 = setTimeout(() => {
            pendingTimersRef.current = pendingTimersRef.current.filter((item) => item !== t3);
            if (!isMountedRef.current) return;
            pushBurstToUI(
              toNativeParticles(buildCanopyShowerParticles(safeWidth, 14, accentColors, allocId)),
              []
            );
          }, 860);

          pendingTimersRef.current.push(t1, t2, t3);
        },

        launchMedallionBurst: (originX, originY, accentColors) => {
          const waves = toNativeShockwaves(
            buildShockwavePair(originX, originY, accentColors, allocId)
          );
          const burst = toNativeParticles(
            buildRadialBurstParticles(originX, originY, 28, accentColors, allocId)
          );
          pushBurstToUI(burst, waves);
        },

        applyTouchWind: (x, y) => {
          const prev = lastTouchRef.current;
          lastTouchRef.current = { x, y };
          if (!prev) return;

          const moveDx = Math.max(-18, Math.min(18, x - prev.x));
          const moveDy = Math.max(-18, Math.min(18, y - prev.y));

          runOnUI((tx: number, ty: number, dxImpulse: number, dyImpulse: number) => {
            'worklet';
            const list = particlesSV.value;
            for (let i = 0; i < list.length; i++) {
              const p = list[i];
              const dx = p.x - tx;
              const dy = p.y - ty;
              const distSq = dx * dx + dy * dy;
              if (distSq < 115 * 115) {
                const influence = 1 - Math.sqrt(distSq) / 115;
                p.vx += dxImpulse * 0.12 * influence;
                p.vy += dyImpulse * 0.08 * influence;
                p.rotSpeed += dxImpulse * 0.14 * influence;
              }
            }
          })(x, y, moveDx, moveDy);
        },

        resetTouchWind: () => {
          lastTouchRef.current = null;
        },
      }),
      [
        allocId,
        clearPendingTimers,
        particlesSV,
        pushBurstToUI,
        safeHeight,
        safeWidth,
        toNativeParticles,
        toNativeShockwaves,
      ]
    );

    useEffect(() => {
      isMountedRef.current = true;
      return () => {
        isMountedRef.current = false;
        clearPendingTimers();
        frameCallback.setActive(false);
        const prev = prevPicSV.value;
        const retired = retiredPicSV.value;
        pictureSV.value = emptyPicture;
        prevPicSV.value = null;
        retiredPicSV.value = null;
        particlesSV.value = [];
        shockwavesSV.value = [];
        setTimeout(() => {
          disposePictureSafely(prev);
          disposePictureSafely(retired);
          disposePictureSafely(emptyPicture);
        }, 120);
      };
    }, [
      clearPendingTimers,
      emptyPicture,
      frameCallback,
      particlesSV,
      pictureSV,
      prevPicSV,
      retiredPicSV,
      shockwavesSV,
    ]);

    return (
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
          <Picture picture={pictureSV} />
        </Canvas>
      </View>
    );
  }
);

CelebrationShower.displayName = 'CelebrationShower';
