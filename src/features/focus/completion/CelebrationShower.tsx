import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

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

type ParticleKind = 'foil' | 'petal' | 'ribbon' | 'star';

interface Particle {
  id: number;
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  secondaryColor: string;
  rotation: number;
  rotSpeed: number;
  tilt: number;
  tiltSpeed: number;
  swayPhase: number;
  swayFreq: number;
  swayAmp: number;
  gravity: number;
  drag: number;
  opacity: number;
  age: number;
  maxLife: number;
}

interface Shockwave {
  id: number;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  opacity: number;
  strokeWidth: number;
}

const MAX_PARTICLES = 78;
const BASE_PALETTE = [
  '#F472B6',
  '#FBBF24',
  '#34D399',
  '#818CF8',
  '#FB7185',
  '#38BDF8',
  '#FDE047',
  '#C084FC',
];

const PETAL_PALETTE = [
  ['#F472B6', '#FCE7F3'],
  ['#FB7185', '#FFE4E6'],
  ['#FBBF24', '#FEF3C7'],
  ['#F9A8D4', '#FFF1F2'],
];

export const CelebrationShower = forwardRef<CelebrationShowerHandle, CelebrationShowerProps>(
  ({ width, height }, ref) => {
    const particlesRef = useRef<Particle[]>([]);
    const shockwavesRef = useRef<Shockwave[]>([]);
    const rafRef = useRef<number | null>(null);
    const lastTimeRef = useRef<number>(0);
    const nextIdRef = useRef<number>(1);
    const pendingTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
    const lastTouchRef = useRef<{ x: number; y: number } | null>(null);
    const [, setTick] = useState(0);

    const stopLoopIfIdle = useCallback(() => {
      if (particlesRef.current.length === 0 && shockwavesRef.current.length === 0) {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        lastTimeRef.current = 0;
      }
    }, []);

    const stepPhysics = useCallback(
      (now: number) => {
        if (!lastTimeRef.current) {
          lastTimeRef.current = now;
        }
        // Frame-rate independent delta time normalized to 60fps, clamped against tab spikes
        const dtMs = Math.min(34, Math.max(4, now - lastTimeRef.current));
        const dt = dtMs / 16.6667;
        lastTimeRef.current = now;

        const particles = particlesRef.current;
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.age += dtMs;
          if (p.age >= p.maxLife || p.y > height + 64 || p.x < -70 || p.x > width + 70) {
            particles.splice(i, 1);
            continue;
          }

          // Aerodynamic drag & gentle gravity
          const dragFactor = Math.pow(p.drag, dt);
          p.vx *= dragFactor;
          p.vy = p.vy * dragFactor + p.gravity * dt;

          // Zero-mean natural left-right sinusoidal flutter (eliminates rightward drift)
          p.swayPhase += p.swayFreq * dt;
          const swayStepX = Math.cos(p.swayPhase) * p.swayAmp * dt;

          p.x += p.vx * dt + swayStepX;
          p.y += p.vy * dt;
          p.rotation += p.rotSpeed * dt;
          p.tilt += p.tiltSpeed * dt;

          // Smooth fade-in and smooth bottom fade-out
          const fadeIn = Math.min(1, p.age / 160);
          const lifeRemaining = Math.max(0, (p.maxLife - p.age) / 720);
          const bottomFade = p.y > height - 95 ? Math.max(0, (height + 25 - p.y) / 120) : 1;
          p.opacity = Math.min(fadeIn, Math.min(1, lifeRemaining), bottomFade);
        }

        const waves = shockwavesRef.current;
        for (let i = waves.length - 1; i >= 0; i--) {
          const w = waves[i];
          w.radius += (w.maxRadius - w.radius) * 0.14 * dt + 1.8 * dt;
          w.opacity -= 0.032 * dt;
          w.strokeWidth = Math.max(0.6, w.strokeWidth * Math.pow(0.97, dt));
          if (w.opacity <= 0.01 || w.radius >= w.maxRadius) {
            waves.splice(i, 1);
          }
        }

        setTick((t) => (t + 1) % 100000);

        if (particles.length > 0 || waves.length > 0) {
          rafRef.current = requestAnimationFrame(stepPhysics);
        } else {
          stopLoopIfIdle();
        }
      },
      [height, width, stopLoopIfIdle]
    );

    const ensureLoopRunning = useCallback(() => {
      if (rafRef.current === null) {
        lastTimeRef.current = 0;
        rafRef.current = requestAnimationFrame(stepPhysics);
      }
    }, [stepPhysics]);

    const pushParticle = useCallback((p: Omit<Particle, 'id'>) => {
      const list = particlesRef.current;
      if (list.length >= MAX_PARTICLES) {
        list.shift();
      }
      list.push({ ...p, id: nextIdRef.current++ });
    }, []);

    const spawnShockwaves = useCallback((x: number, y: number, accentColors: string[]) => {
      const primary = accentColors[1] || '#10B981';
      const secondary = accentColors[0] || '#FDE047';
      shockwavesRef.current.push(
        {
          id: nextIdRef.current++,
          x,
          y,
          radius: 78,
          maxRadius: 176,
          color: primary,
          opacity: 0.65,
          strokeWidth: 3.2,
        },
        {
          id: nextIdRef.current++,
          x,
          y,
          radius: 62,
          maxRadius: 152,
          color: secondary,
          opacity: 0.52,
          strokeWidth: 2.2,
        }
      );
    }, []);

    const createParticle = useCallback(
      (
        x: number,
        y: number,
        vx: number,
        vy: number,
        accentColors: string[],
        forcedKind?: ParticleKind
      ): Omit<Particle, 'id'> => {
        const rand = Math.random();
        const kind: ParticleKind =
          forcedKind ??
          (rand < 0.34 ? 'petal' : rand < 0.66 ? 'foil' : rand < 0.84 ? 'ribbon' : 'star');

        const palette = [...accentColors, ...BASE_PALETTE];
        const color = palette[Math.floor(Math.random() * palette.length)];
        const petalPair = PETAL_PALETTE[Math.floor(Math.random() * PETAL_PALETTE.length)];

        const isPetal = kind === 'petal';
        const isStar = kind === 'star';

        return {
          kind,
          x,
          y,
          vx,
          vy,
          size: isPetal
            ? 8 + Math.random() * 5.5
            : isStar
            ? 5.5 + Math.random() * 4.5
            : 6.5 + Math.random() * 5,
          color: isPetal ? petalPair[0] : color,
          secondaryColor: isPetal ? petalPair[1] : '#FFFFFF',
          rotation: Math.random() * 360,
          rotSpeed: (Math.random() - 0.5) * (isPetal ? 3.2 : 6.4),
          tilt: Math.random() * Math.PI * 2,
          tiltSpeed: 0.08 + Math.random() * 0.14,
          swayPhase: Math.random() * Math.PI * 2,
          swayFreq: isPetal ? 0.045 + Math.random() * 0.025 : 0.055 + Math.random() * 0.035,
          swayAmp: isPetal ? 0.65 + Math.random() * 0.55 : 0.35 + Math.random() * 0.45,
          gravity: isPetal ? 0.055 + Math.random() * 0.035 : 0.085 + Math.random() * 0.05,
          drag: isPetal ? 0.978 : 0.984,
          opacity: 0,
          age: 0,
          maxLife: 2900 + Math.random() * 1700,
        };
      },
      []
    );

    const spawnRadialBurst = useCallback(
      (ox: number, oy: number, count: number, accentColors: string[]) => {
        for (let i = 0; i < count; i++) {
          const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
          const speed = 3.2 + Math.random() * 4.8;
          pushParticle(
            createParticle(
              ox + Math.cos(angle) * 20,
              oy + Math.sin(angle) * 20,
              Math.cos(angle) * speed,
              Math.sin(angle) * speed - 1.6,
              accentColors
            )
          );
        }
      },
      [createParticle, pushParticle]
    );

    const spawnSideCannons = useCallback(
      (accentColors: string[]) => {
        const cannonY = Math.min(height * 0.34, 240);
        for (let i = 0; i < 10; i++) {
          // Left cannon
          const leftAngle = -Math.PI * (0.18 + Math.random() * 0.24);
          const leftSpeed = 4.6 + Math.random() * 3.8;
          pushParticle(
            createParticle(
              10,
              cannonY + (Math.random() - 0.5) * 30,
              Math.cos(leftAngle) * leftSpeed,
              Math.sin(leftAngle) * leftSpeed,
              accentColors
            )
          );
          // Right cannon (mirrored symmetrically)
          const rightAngle = -Math.PI * (0.58 + Math.random() * 0.24);
          const rightSpeed = 4.6 + Math.random() * 3.8;
          pushParticle(
            createParticle(
              width - 10,
              cannonY + (Math.random() - 0.5) * 30,
              Math.cos(rightAngle) * rightSpeed,
              Math.sin(rightAngle) * rightSpeed,
              accentColors
            )
          );
        }
      },
      [createParticle, height, pushParticle, width]
    );

    const spawnCanopyShower = useCallback(
      (count: number, accentColors: string[]) => {
        const sliceWidth = Math.max(1, (width - 24) / count);
        for (let i = 0; i < count; i++) {
          // Stratified horizontal placement guarantees balanced left-center-right coverage
          const x = 12 + sliceWidth * (i + Math.random() * 0.85);
          const y = -12 - Math.random() * 64;
          const vx = (Math.random() - 0.5) * 0.8;
          const vy = 0.7 + Math.random() * 1.4;
          pushParticle(createParticle(x, y, vx, vy, accentColors));
        }
      },
      [createParticle, pushParticle, width]
    );

    const clearPendingTimers = useCallback(() => {
      pendingTimersRef.current.forEach((timer) => clearTimeout(timer));
      pendingTimersRef.current = [];
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        launchFullCelebration: (originX, originY, accentColors) => {
          clearPendingTimers();
          spawnShockwaves(originX, originY, accentColors);
          spawnRadialBurst(originX, originY, 24, accentColors);
          ensureLoopRunning();

          const t1 = setTimeout(() => {
            spawnSideCannons(accentColors);
            ensureLoopRunning();
          }, 170);

          const t2 = setTimeout(() => {
            spawnCanopyShower(18, accentColors);
            ensureLoopRunning();
          }, 420);

          const t3 = setTimeout(() => {
            spawnCanopyShower(14, accentColors);
            ensureLoopRunning();
          }, 860);

          pendingTimersRef.current.push(t1, t2, t3);
        },

        launchMedallionBurst: (originX, originY, accentColors) => {
          spawnShockwaves(originX, originY, accentColors);
          spawnRadialBurst(originX, originY, 28, accentColors);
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
      [
        clearPendingTimers,
        ensureLoopRunning,
        spawnCanopyShower,
        spawnRadialBurst,
        spawnShockwaves,
        spawnSideCannons,
      ]
    );

    useEffect(() => {
      return () => {
        clearPendingTimers();
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
        }
      };
    }, [clearPendingTimers]);

    const particles = particlesRef.current;
    const shockwaves = shockwavesRef.current;

    if (particles.length === 0 && shockwaves.length === 0) {
      return null;
    }

    return (
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
          {/* Dual Expanding Shockwave Rings */}
          {shockwaves.map((w) => (
            <Circle
              key={`sw-${w.id}`}
              cx={w.x}
              cy={w.y}
              r={w.radius}
              fill="none"
              stroke={w.color}
              strokeWidth={w.strokeWidth}
              opacity={w.opacity}
            />
          ))}

          {/* Realistic Particles */}
          {particles.map((p) => {
            const tumbleScaleX = Math.max(0.22, Math.abs(Math.cos(p.tilt)));
            const glintAlpha = Math.max(0, Math.sin(p.tilt)) * 0.52;
            const transform = `translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)}) rotate(${p.rotation.toFixed(1)}) scale(${tumbleScaleX.toFixed(2)}, 1)`;

            if (p.kind === 'petal') {
              const s = p.size;
              return (
                <G key={p.id} transform={transform} opacity={p.opacity}>
                  <Path
                    d={`M 0 ${-s} C ${s * 0.72} ${-s * 0.35}, ${s * 0.56} ${s * 0.65}, 0 ${s} C ${-s * 0.56} ${s * 0.65}, ${-s * 0.72} ${-s * 0.35}, 0 ${-s} Z`}
                    fill={p.color}
                  />
                  <Path
                    d={`M 0 ${-s * 0.78} C ${s * 0.34} ${-s * 0.2}, ${s * 0.26} ${s * 0.4}, 0 ${s * 0.72}`}
                    stroke={p.secondaryColor}
                    strokeWidth="0.9"
                    strokeOpacity="0.72"
                    fill="none"
                  />
                </G>
              );
            }

            if (p.kind === 'ribbon') {
              const s = p.size * 1.15;
              return (
                <G key={p.id} transform={transform} opacity={p.opacity}>
                  <Path
                    d={`M ${-s} ${-s * 0.3} Q ${-s * 0.3} ${s * 0.55} 0 0 T ${s} ${s * 0.25}`}
                    fill="none"
                    stroke={p.color}
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  />
                  <Path
                    d={`M ${-s} ${-s * 0.3} Q ${-s * 0.3} ${s * 0.55} 0 0 T ${s} ${s * 0.25}`}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth="0.8"
                    strokeLinecap="round"
                    opacity={glintAlpha}
                  />
                </G>
              );
            }

            if (p.kind === 'star') {
              const s = p.size;
              return (
                <G
                  key={p.id}
                  transform={`translate(${p.x.toFixed(1)}, ${p.y.toFixed(1)}) rotate(${p.rotation.toFixed(1)})`}
                  opacity={p.opacity}
                >
                  {/* Pass 1: Soft Bokeh Halo */}
                  <Circle cx="0" cy="0" r={s * 1.1} fill={p.color} opacity="0.24" />
                  {/* Pass 2: Crisp 4-Point Luminous Star */}
                  <Path
                    d={`M 0 ${-s} L ${s * 0.28} ${-s * 0.28} L ${s} 0 L ${s * 0.28} ${s * 0.28} L 0 ${s} L ${-s * 0.28} ${s * 0.28} L ${-s} 0 L ${-s * 0.28} ${-s * 0.28} Z`}
                    fill="#FFFBEB"
                  />
                </G>
              );
            }

            // 3D Tumbling Metallic Foil with Specular Glint
            const w = p.size * 1.05;
            const h = p.size * 0.62;
            return (
              <G key={p.id} transform={transform} opacity={p.opacity}>
                <Rect x={-w / 2} y={-h / 2} width={w} height={h} rx={1.6} fill={p.color} />
                <Rect
                  x={-w / 2}
                  y={-h / 2}
                  width={w}
                  height={h * 0.45}
                  rx={1.2}
                  fill="#FFFFFF"
                  opacity={glintAlpha}
                />
              </G>
            );
          })}
        </Svg>
      </View>
    );
  }
);
