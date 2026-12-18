export type ParticleKind = 'foil' | 'petal' | 'ribbon' | 'star';

export interface Particle {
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

export interface Shockwave {
  id: number;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  opacity: number;
  strokeWidth: number;
}

export const MAX_PARTICLES = 78;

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

const PETAL_PALETTE: readonly (readonly [string, string])[] = [
  ['#F472B6', '#FCE7F3'],
  ['#FB7185', '#FFE4E6'],
  ['#FBBF24', '#FEF3C7'],
  ['#F9A8D4', '#FFF1F2'],
];

export function createParticleData(
  id: number,
  x: number,
  y: number,
  vx: number,
  vy: number,
  accentColors: string[],
  forcedKind?: ParticleKind
): Particle {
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
    id,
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
}

export function buildShockwavePair(
  x: number,
  y: number,
  accentColors: string[],
  allocId: () => number
): Shockwave[] {
  const primary = accentColors[1] || '#10B981';
  const secondary = accentColors[0] || '#FDE047';
  return [
    {
      id: allocId(),
      x,
      y,
      radius: 78,
      maxRadius: 176,
      color: primary,
      opacity: 0.65,
      strokeWidth: 3.2,
    },
    {
      id: allocId(),
      x,
      y,
      radius: 62,
      maxRadius: 152,
      color: secondary,
      opacity: 0.52,
      strokeWidth: 2.2,
    },
  ];
}

export function buildRadialBurstParticles(
  ox: number,
  oy: number,
  count: number,
  accentColors: string[],
  allocId: () => number
): Particle[] {
  const out: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
    const speed = 3.2 + Math.random() * 4.8;
    out.push(
      createParticleData(
        allocId(),
        ox + Math.cos(angle) * 20,
        oy + Math.sin(angle) * 20,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 1.6,
        accentColors
      )
    );
  }
  return out;
}

export function buildSideCannonParticles(
  width: number,
  height: number,
  accentColors: string[],
  allocId: () => number
): Particle[] {
  const out: Particle[] = [];
  const cannonY = Math.min(height * 0.34, 240);
  for (let i = 0; i < 10; i++) {
    const leftAngle = -Math.PI * (0.18 + Math.random() * 0.24);
    const leftSpeed = 4.6 + Math.random() * 3.8;
    out.push(
      createParticleData(
        allocId(),
        10,
        cannonY + (Math.random() - 0.5) * 30,
        Math.cos(leftAngle) * leftSpeed,
        Math.sin(leftAngle) * leftSpeed,
        accentColors
      )
    );

    const rightAngle = -Math.PI * (0.58 + Math.random() * 0.24);
    const rightSpeed = 4.6 + Math.random() * 3.8;
    out.push(
      createParticleData(
        allocId(),
        width - 10,
        cannonY + (Math.random() - 0.5) * 30,
        Math.cos(rightAngle) * rightSpeed,
        Math.sin(rightAngle) * rightSpeed,
        accentColors
      )
    );
  }
  return out;
}

export function buildCanopyShowerParticles(
  width: number,
  count: number,
  accentColors: string[],
  allocId: () => number
): Particle[] {
  const out: Particle[] = [];
  const sliceWidth = Math.max(1, (width - 24) / count);
  for (let i = 0; i < count; i++) {
    const x = 12 + sliceWidth * (i + Math.random() * 0.85);
    const y = -12 - Math.random() * 64;
    const vx = (Math.random() - 0.5) * 0.8;
    const vy = 0.7 + Math.random() * 1.4;
    out.push(createParticleData(allocId(), x, y, vx, vy, accentColors));
  }
  return out;
}

export function stepParticlesPhysics(
  particles: Particle[],
  waves: Shockwave[],
  dtMs: number,
  width: number,
  height: number
): boolean {
  'worklet';
  const dt = dtMs / 16.6667;

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dtMs;
    if (p.age >= p.maxLife || p.y > height + 64 || p.x < -70 || p.x > width + 70) {
      particles.splice(i, 1);
      continue;
    }

    const dragFactor = Math.pow(p.drag, dt);
    p.vx *= dragFactor;
    p.vy = p.vy * dragFactor + p.gravity * dt;

    p.swayPhase += p.swayFreq * dt;
    const swayStepX = Math.cos(p.swayPhase) * p.swayAmp * dt;

    p.x += p.vx * dt + swayStepX;
    p.y += p.vy * dt;
    p.rotation += p.rotSpeed * dt;
    p.tilt += p.tiltSpeed * dt;

    const fadeIn = Math.min(1, p.age / 160);
    const lifeRemaining = Math.max(0, (p.maxLife - p.age) / 720);
    const bottomFade = p.y > height - 95 ? Math.max(0, (height + 25 - p.y) / 120) : 1;
    p.opacity = Math.min(fadeIn, Math.min(1, lifeRemaining), bottomFade);
  }

  for (let i = waves.length - 1; i >= 0; i--) {
    const w = waves[i];
    w.radius += (w.maxRadius - w.radius) * 0.14 * dt + 1.8 * dt;
    w.opacity -= 0.032 * dt;
    w.strokeWidth = Math.max(0.6, w.strokeWidth * Math.pow(0.97, dt));
    if (w.opacity <= 0.01 || w.radius >= w.maxRadius) {
      waves.splice(i, 1);
    }
  }

  return particles.length > 0 || waves.length > 0;
}
