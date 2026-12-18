import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import { StyleSheet, View } from 'react-native';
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

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export const CelebrationShower = forwardRef<CelebrationShowerHandle, CelebrationShowerProps>(
  ({ width, height }, ref) => {
    const hostRef = useRef<View | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const particlesRef = useRef<Particle[]>([]);
    const shockwavesRef = useRef<Shockwave[]>([]);
    const rafRef = useRef<number | null>(null);
    const lastTimeRef = useRef<number>(0);
    const nextIdRef = useRef<number>(1);
    const pendingTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
    const lastTouchRef = useRef<{ x: number; y: number } | null>(null);
    const isMountedRef = useRef<boolean>(true);
    const sizeRef = useRef<{ width: number; height: number }>({
      width: Math.max(1, width),
      height: Math.max(1, height),
    });

    sizeRef.current = { width: Math.max(1, width), height: Math.max(1, height) };

    useEffect(() => {
      const host = hostRef.current as unknown as HTMLElement | null;
      if (!host || typeof document === 'undefined') return;

      let canvas = canvasRef.current;
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.style.position = 'absolute';
        canvas.style.top = '0';
        canvas.style.left = '0';
        canvas.style.pointerEvents = 'none';
        canvasRef.current = canvas;
        host.appendChild(canvas);
      }

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, width);
      const h = Math.max(1, height);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }, [height, width]);

    const clearCanvas = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, sizeRef.current.width, sizeRef.current.height);
    }, []);

    const drawFrame = useCallback(
      (now: number) => {
        if (!isMountedRef.current) return;
        if (!lastTimeRef.current) {
          lastTimeRef.current = now;
        }
        const dtMs = Math.min(34, Math.max(1, now - lastTimeRef.current));
        lastTimeRef.current = now;

        const { width: w, height: h } = sizeRef.current;
        const particles = particlesRef.current;
        const waves = shockwavesRef.current;
        const hasActive = stepParticlesPhysics(particles, waves, dtMs, w, h);

        const canvas = canvasRef.current;
        const ctx = canvas ? canvas.getContext('2d') : null;
        if (ctx) {
          ctx.clearRect(0, 0, w, h);

          for (let i = 0; i < waves.length; i++) {
            const wave = waves[i];
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, wave.opacity));
            ctx.strokeStyle = wave.color;
            ctx.lineWidth = wave.strokeWidth;
            ctx.beginPath();
            ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            if (p.opacity <= 0.005) continue;
            const tumbleScaleX = Math.max(0.22, Math.abs(Math.cos(p.tilt)));
            const glintAlpha = Math.max(0, Math.sin(p.tilt)) * 0.52;

            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate((p.rotation * Math.PI) / 180);

            if (p.kind === 'star') {
              const s = p.size;
              ctx.globalAlpha = p.opacity * 0.24;
              ctx.fillStyle = p.color;
              ctx.beginPath();
              ctx.arc(0, 0, s * 1.1, 0, Math.PI * 2);
              ctx.fill();

              ctx.globalAlpha = p.opacity;
              ctx.fillStyle = '#FFFBEB';
              ctx.beginPath();
              ctx.moveTo(0, -s);
              ctx.lineTo(s * 0.28, -s * 0.28);
              ctx.lineTo(s, 0);
              ctx.lineTo(s * 0.28, s * 0.28);
              ctx.lineTo(0, s);
              ctx.lineTo(-s * 0.28, s * 0.28);
              ctx.lineTo(-s, 0);
              ctx.lineTo(-s * 0.28, -s * 0.28);
              ctx.closePath();
              ctx.fill();
            } else if (p.kind === 'petal') {
              const s = p.size;
              ctx.scale(tumbleScaleX, 1);
              ctx.globalAlpha = p.opacity;
              ctx.fillStyle = p.color;
              ctx.beginPath();
              ctx.moveTo(0, -s);
              ctx.bezierCurveTo(s * 0.72, -s * 0.35, s * 0.56, s * 0.65, 0, s);
              ctx.bezierCurveTo(-s * 0.56, s * 0.65, -s * 0.72, -s * 0.35, 0, -s);
              ctx.closePath();
              ctx.fill();

              ctx.globalAlpha = p.opacity * 0.72;
              ctx.strokeStyle = p.secondaryColor;
              ctx.lineWidth = 0.9;
              ctx.beginPath();
              ctx.moveTo(0, -s * 0.78);
              ctx.bezierCurveTo(s * 0.34, -s * 0.2, s * 0.26, s * 0.4, 0, s * 0.72);
              ctx.stroke();
            } else if (p.kind === 'ribbon') {
              const s = p.size * 1.15;
              ctx.scale(tumbleScaleX, 1);
              ctx.lineCap = 'round';
              ctx.globalAlpha = p.opacity;
              ctx.strokeStyle = p.color;
              ctx.lineWidth = 2.6;
              ctx.beginPath();
              ctx.moveTo(-s, -s * 0.3);
              ctx.quadraticCurveTo(-s * 0.3, s * 0.55, 0, 0);
              ctx.quadraticCurveTo(s * 0.3, -s * 0.55, s, s * 0.25);
              ctx.stroke();

              if (glintAlpha > 0.01) {
                ctx.globalAlpha = p.opacity * glintAlpha;
                ctx.strokeStyle = '#FFFFFF';
                ctx.lineWidth = 0.8;
                ctx.stroke();
              }
            } else {
              const fw = p.size * 1.05;
              const fh = p.size * 0.62;
              ctx.scale(tumbleScaleX, 1);
              ctx.globalAlpha = p.opacity;
              ctx.fillStyle = p.color;
              drawRoundedRectPath(ctx, -fw / 2, -fh / 2, fw, fh, 1.6);
              ctx.fill();

              if (glintAlpha > 0.01) {
                ctx.globalAlpha = p.opacity * glintAlpha;
                ctx.fillStyle = '#FFFFFF';
                drawRoundedRectPath(ctx, -fw / 2, -fh / 2, fw, fh * 0.45, 1.2);
                ctx.fill();
              }
            }

            ctx.restore();
          }
        }

        if (hasActive) {
          rafRef.current = requestAnimationFrame(drawFrame);
        } else {
          rafRef.current = null;
          lastTimeRef.current = 0;
        }
      },
      []
    );

    const ensureLoopRunning = useCallback(() => {
      if (rafRef.current === null) {
        lastTimeRef.current = 0;
        rafRef.current = requestAnimationFrame(drawFrame);
      }
    }, [drawFrame]);

    const appendParticles = useCallback((newParticles: Particle[]) => {
      const list = particlesRef.current;
      for (let i = 0; i < newParticles.length; i++) {
        if (list.length >= MAX_PARTICLES) {
          list.shift();
        }
        list.push(newParticles[i]);
      }
    }, []);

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
          shockwavesRef.current.push(...buildShockwavePair(originX, originY, accentColors, allocId));
          appendParticles(buildRadialBurstParticles(originX, originY, 24, accentColors, allocId));
          ensureLoopRunning();

          const t1 = setTimeout(() => {
            pendingTimersRef.current = pendingTimersRef.current.filter((item) => item !== t1);
            if (!isMountedRef.current) return;
            appendParticles(
              buildSideCannonParticles(
                sizeRef.current.width,
                sizeRef.current.height,
                accentColors,
                allocId
              )
            );
            ensureLoopRunning();
          }, 170);

          const t2 = setTimeout(() => {
            pendingTimersRef.current = pendingTimersRef.current.filter((item) => item !== t2);
            if (!isMountedRef.current) return;
            appendParticles(buildCanopyShowerParticles(sizeRef.current.width, 18, accentColors, allocId));
            ensureLoopRunning();
          }, 420);

          const t3 = setTimeout(() => {
            pendingTimersRef.current = pendingTimersRef.current.filter((item) => item !== t3);
            if (!isMountedRef.current) return;
            appendParticles(buildCanopyShowerParticles(sizeRef.current.width, 14, accentColors, allocId));
            ensureLoopRunning();
          }, 860);

          pendingTimersRef.current.push(t1, t2, t3);
        },

        launchMedallionBurst: (originX, originY, accentColors) => {
          shockwavesRef.current.push(...buildShockwavePair(originX, originY, accentColors, allocId));
          appendParticles(buildRadialBurstParticles(originX, originY, 28, accentColors, allocId));
          ensureLoopRunning();
        },

        applyTouchWind: (x, y) => {
          const prev = lastTouchRef.current;
          lastTouchRef.current = { x, y };
          if (!prev || particlesRef.current.length === 0) return;

          const moveDx = Math.max(-18, Math.min(18, x - prev.x));
          const moveDy = Math.max(-18, Math.min(18, y - prev.y));

          for (const p of particlesRef.current) {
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
      [allocId, appendParticles, clearPendingTimers, ensureLoopRunning]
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
        clearCanvas();
        if (canvasRef.current && canvasRef.current.parentNode) {
          canvasRef.current.parentNode.removeChild(canvasRef.current);
          canvasRef.current = null;
        }
      };
    }, [clearCanvas, clearPendingTimers]);

    return <View ref={hostRef} style={StyleSheet.absoluteFill} pointerEvents="none" />;
  }
);

CelebrationShower.displayName = 'CelebrationShower';
