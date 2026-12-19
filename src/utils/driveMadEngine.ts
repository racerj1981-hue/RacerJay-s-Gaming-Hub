export type VehicleStyle = 'monster-red' | 'baja-orange' | 'heavy-crimson';

export interface TerrainSegment {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  surface: 'grass' | 'sand' | 'stone' | 'wood';
}

export interface BridgeSpec {
  x0: number;
  x1: number;
  y: number;
  planks: number;
}

export interface BridgePlankState {
  x0: number;
  x1: number;
  baseY: number;
  sagY: number;
  sagVel: number;
}

export interface SeesawSpec {
  pivotX: number;
  pivotY: number;
  halfLen: number;
  maxAngle?: number;
}

export interface SeesawState {
  pivotX: number;
  pivotY: number;
  halfLen: number;
  maxAngle: number;
  angle: number;
  angVel: number;
}

export interface StageDefinition {
  id: number;
  name: string;
  subtitle: string;
  vehicle: VehicleStyle;
  skyTop: string;
  skyBottom: string;
  waterY: number;
  startX: number;
  startY: number;
  finishX: number;
  finishY: number;
  segments: TerrainSegment[];
  bridges: BridgeSpec[];
  seesaws: SeesawSpec[];
}

export interface TruckState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angVel: number;
  wheelBase: number;
  wheelOffsetY: number;
  wheelRadius: number;
  wheelSpin: number;
  rearCompression: number;
  frontCompression: number;
  groundedWheels: number;
  maxSpeed: number;
  engineForce: number;
  pitchTorque: number;
  airTime: number;
}

export interface DriveMadDebris {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angVel: number;
  size: number;
  color: string;
  life: number;
}

export interface DriveMadWorld {
  stageIndex: number;
  stage: StageDefinition;
  truck: TruckState;
  bridgePlanks: BridgePlankState[];
  seesaws: SeesawState[];
  status: 'playing' | 'cleared' | 'wrecked';
  wreckReason: 'flipped' | 'water' | null;
  elapsed: number;
  clearDelay: number;
  wreckDelay: number;
  hitstop: number;
  shake: number;
  debris: DriveMadDebris[];
  highestX: number;
}

export interface DriveMadInput {
  throttle: number; // -1 reverse, 0 idle, +1 gas
}

export interface SurfaceHit {
  y: number;
  nx: number;
  ny: number;
  kind: 'solid' | 'bridge' | 'seesaw';
  index: number;
}

export function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export const DRIVE_MAD_STAGES: StageDefinition[] = [
  {
    id: 1,
    name: 'Wooden Bridge',
    subtitle: 'Cross the sagging plank bridge without flipping',
    vehicle: 'monster-red',
    skyTop: '#38bdf8',
    skyBottom: '#bae6fd',
    waterY: 430,
    startX: 140,
    startY: 266,
    finishX: 1460,
    finishY: 310,
    segments: [
      { x0: -120, y0: 310, x1: 360, y1: 310, surface: 'grass' },
      { x0: 360, y0: 310, x1: 520, y1: 280, surface: 'grass' },
      { x0: 520, y0: 280, x1: 640, y1: 310, surface: 'grass' },
      { x0: 1120, y0: 310, x1: 1680, y1: 310, surface: 'grass' },
    ],
    bridges: [{ x0: 640, x1: 1120, y: 312, planks: 12 }],
    seesaws: [],
  },
  {
    id: 2,
    name: 'Twin Moguls',
    subtitle: 'Feather the gas over bouncy hills to stay level',
    vehicle: 'monster-red',
    skyTop: '#2563eb',
    skyBottom: '#93c5fd',
    waterY: 435,
    startX: 130,
    startY: 276,
    finishX: 1620,
    finishY: 300,
    segments: [
      { x0: -120, y0: 320, x1: 340, y1: 320, surface: 'grass' },
      { x0: 340, y0: 320, x1: 470, y1: 256, surface: 'grass' },
      { x0: 470, y0: 256, x1: 600, y1: 320, surface: 'grass' },
      { x0: 600, y0: 320, x1: 740, y1: 320, surface: 'grass' },
      { x0: 740, y0: 320, x1: 880, y1: 244, surface: 'grass' },
      { x0: 880, y0: 244, x1: 1020, y1: 314, surface: 'grass' },
      { x0: 1340, y0: 300, x1: 1840, y1: 300, surface: 'grass' },
    ],
    bridges: [{ x0: 1020, x1: 1340, y: 308, planks: 8 }],
    seesaws: [],
  },
  {
    id: 3,
    name: 'Seesaw River',
    subtitle: 'Creep past the center pivot to tip the balance beam',
    vehicle: 'monster-red',
    skyTop: '#0284c7',
    skyBottom: '#bae6fd',
    waterY: 435,
    startX: 130,
    startY: 266,
    finishX: 1520,
    finishY: 310,
    segments: [
      { x0: -120, y0: 310, x1: 460, y1: 310, surface: 'grass' },
      { x0: 1040, y0: 310, x1: 1740, y1: 310, surface: 'grass' },
    ],
    bridges: [],
    seesaws: [{ pivotX: 750, pivotY: 318, halfLen: 270, maxAngle: 0.34 }],
  },
  {
    id: 4,
    name: 'Broken Span',
    subtitle: 'Carry clean speed across the missing bridge planks',
    vehicle: 'baja-orange',
    skyTop: '#0ea5e9',
    skyBottom: '#fde68a',
    waterY: 440,
    startX: 120,
    startY: 266,
    finishX: 1640,
    finishY: 310,
    segments: [
      { x0: -120, y0: 310, x1: 420, y1: 310, surface: 'sand' },
      { x0: 420, y0: 310, x1: 560, y1: 278, surface: 'sand' },
      { x0: 960, y0: 312, x1: 1120, y1: 312, surface: 'sand' },
      { x0: 1120, y0: 312, x1: 1260, y1: 282, surface: 'sand' },
      { x0: 1460, y0: 310, x1: 1860, y1: 310, surface: 'sand' },
    ],
    bridges: [{ x0: 560, x1: 810, y: 284, planks: 6 }],
    seesaws: [],
  },
  {
    id: 5,
    name: 'Canyon Launch',
    subtitle: 'Soar across the chasm and pitch flat before landing',
    vehicle: 'baja-orange',
    skyTop: '#ea580c',
    skyBottom: '#fed7aa',
    waterY: 455,
    startX: 120,
    startY: 276,
    finishX: 1660,
    finishY: 315,
    segments: [
      { x0: -120, y0: 320, x1: 420, y1: 320, surface: 'sand' },
      { x0: 420, y0: 320, x1: 680, y1: 220, surface: 'sand' },
      { x0: 980, y0: 270, x1: 1180, y1: 315, surface: 'sand' },
      { x0: 1180, y0: 315, x1: 1880, y1: 315, surface: 'sand' },
    ],
    bridges: [],
    seesaws: [],
  },
  {
    id: 6,
    name: 'Voxel Stairs',
    subtitle: 'Climb chunky stone steps without backflipping',
    vehicle: 'heavy-crimson',
    skyTop: '#1d4ed8',
    skyBottom: '#bfdbfe',
    waterY: 445,
    startX: 130,
    startY: 286,
    finishX: 1660,
    finishY: 250,
    segments: [
      { x0: -120, y0: 330, x1: 380, y1: 330, surface: 'stone' },
      { x0: 380, y0: 330, x1: 440, y1: 304, surface: 'stone' },
      { x0: 440, y0: 304, x1: 580, y1: 304, surface: 'stone' },
      { x0: 580, y0: 304, x1: 640, y1: 276, surface: 'stone' },
      { x0: 640, y0: 276, x1: 790, y1: 276, surface: 'stone' },
      { x0: 790, y0: 276, x1: 850, y1: 248, surface: 'stone' },
      { x0: 850, y0: 248, x1: 1020, y1: 248, surface: 'stone' },
      { x0: 1420, y0: 250, x1: 1880, y1: 250, surface: 'stone' },
    ],
    bridges: [{ x0: 1020, x1: 1420, y: 250, planks: 10 }],
    seesaws: [],
  },
  {
    id: 7,
    name: 'Twin Seesaws',
    subtitle: 'Balance across two tipping bridges back-to-back',
    vehicle: 'monster-red',
    skyTop: '#0369a1',
    skyBottom: '#7dd3fc',
    waterY: 445,
    startX: 130,
    startY: 266,
    finishX: 1820,
    finishY: 310,
    segments: [
      { x0: -120, y0: 310, x1: 360, y1: 310, surface: 'grass' },
      { x0: 880, y0: 310, x1: 1060, y1: 310, surface: 'grass' },
      { x0: 1580, y0: 310, x1: 2040, y1: 310, surface: 'grass' },
    ],
    bridges: [],
    seesaws: [
      { pivotX: 620, pivotY: 316, halfLen: 245, maxAngle: 0.34 },
      { pivotX: 1320, pivotY: 316, halfLen: 245, maxAngle: 0.34 },
    ],
  },
  {
    id: 8,
    name: 'Timber Rumble',
    subtitle: 'Absorb rhythmic bumps and leap the river gap',
    vehicle: 'baja-orange',
    skyTop: '#0f766e',
    skyBottom: '#99f6e4',
    waterY: 445,
    startX: 120,
    startY: 276,
    finishX: 1760,
    finishY: 310,
    segments: [
      { x0: -120, y0: 320, x1: 340, y1: 320, surface: 'grass' },
      { x0: 340, y0: 320, x1: 420, y1: 288, surface: 'wood' },
      { x0: 420, y0: 288, x1: 500, y1: 320, surface: 'wood' },
      { x0: 500, y0: 320, x1: 580, y1: 284, surface: 'wood' },
      { x0: 580, y0: 284, x1: 660, y1: 320, surface: 'wood' },
      { x0: 660, y0: 320, x1: 750, y1: 278, surface: 'wood' },
      { x0: 750, y0: 278, x1: 860, y1: 316, surface: 'wood' },
      { x0: 860, y0: 316, x1: 1020, y1: 252, surface: 'grass' },
      { x0: 1260, y0: 295, x1: 1420, y1: 310, surface: 'grass' },
      { x0: 1420, y0: 310, x1: 1960, y1: 310, surface: 'grass' },
    ],
    bridges: [],
    seesaws: [],
  },
  {
    id: 9,
    name: 'Skyway Arch',
    subtitle: 'Scale the steep stone arch and stick the descent',
    vehicle: 'heavy-crimson',
    skyTop: '#7c2d12',
    skyBottom: '#fdba74',
    waterY: 455,
    startX: 120,
    startY: 286,
    finishX: 1840,
    finishY: 310,
    segments: [
      { x0: -120, y0: 330, x1: 360, y1: 330, surface: 'stone' },
      { x0: 360, y0: 330, x1: 640, y1: 215, surface: 'stone' },
      { x0: 640, y0: 215, x1: 840, y1: 195, surface: 'stone' },
      { x0: 840, y0: 195, x1: 1100, y1: 278, surface: 'stone' },
      { x0: 1480, y0: 310, x1: 2040, y1: 310, surface: 'stone' },
    ],
    bridges: [{ x0: 1100, x1: 1480, y: 296, planks: 9 }],
    seesaws: [],
  },
  {
    id: 10,
    name: 'Mad Gauntlet',
    subtitle: 'Seesaw, canyon ramp & final wooden bridge showdown',
    vehicle: 'monster-red',
    skyTop: '#991b1b',
    skyBottom: '#fb923c',
    waterY: 460,
    startX: 120,
    startY: 266,
    finishX: 2220,
    finishY: 300,
    segments: [
      { x0: -120, y0: 310, x1: 350, y1: 310, surface: 'stone' },
      { x0: 840, y0: 310, x1: 1020, y1: 310, surface: 'stone' },
      { x0: 1020, y0: 310, x1: 1230, y1: 228, surface: 'stone' },
      { x0: 1470, y0: 276, x1: 1620, y1: 302, surface: 'stone' },
      { x0: 1980, y0: 300, x1: 2440, y1: 300, surface: 'stone' },
    ],
    bridges: [{ x0: 1620, x1: 1980, y: 302, planks: 9 }],
    seesaws: [{ pivotX: 595, pivotY: 316, halfLen: 235, maxAngle: 0.34 }],
  },
];

export function createTruckForStyle(style: VehicleStyle, x: number, y: number): TruckState {
  if (style === 'baja-orange') {
    return {
      x,
      y,
      vx: 0,
      vy: 0,
      angle: 0,
      angVel: 0,
      wheelBase: 66,
      wheelOffsetY: 22,
      wheelRadius: 17,
      wheelSpin: 0,
      rearCompression: 0,
      frontCompression: 0,
      groundedWheels: 0,
      maxSpeed: 390,
      engineForce: 540,
      pitchTorque: 4.9,
      airTime: 0,
    };
  }
  if (style === 'heavy-crimson') {
    return {
      x,
      y,
      vx: 0,
      vy: 0,
      angle: 0,
      angVel: 0,
      wheelBase: 78,
      wheelOffsetY: 26,
      wheelRadius: 21,
      wheelSpin: 0,
      rearCompression: 0,
      frontCompression: 0,
      groundedWheels: 0,
      maxSpeed: 325,
      engineForce: 490,
      pitchTorque: 3.7,
      airTime: 0,
    };
  }
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: 0,
    angVel: 0,
    wheelBase: 72,
    wheelOffsetY: 24,
    wheelRadius: 19,
    wheelSpin: 0,
    rearCompression: 0,
    frontCompression: 0,
    groundedWheels: 0,
    maxSpeed: 355,
    engineForce: 515,
    pitchTorque: 4.3,
    airTime: 0,
  };
}

export function createDriveMadWorld(stageIndex: number): DriveMadWorld {
  const safeIdx = Math.max(0, Math.min(DRIVE_MAD_STAGES.length - 1, stageIndex));
  const stage = DRIVE_MAD_STAGES[safeIdx];

  const bridgePlanks: BridgePlankState[] = [];
  for (const b of stage.bridges) {
    const w = (b.x1 - b.x0) / b.planks;
    for (let i = 0; i < b.planks; i += 1) {
      bridgePlanks.push({
        x0: b.x0 + i * w,
        x1: b.x0 + (i + 1) * w,
        baseY: b.y,
        sagY: 0,
        sagVel: 0,
      });
    }
  }

  const seesaws: SeesawState[] = stage.seesaws.map((s) => ({
    pivotX: s.pivotX,
    pivotY: s.pivotY,
    halfLen: s.halfLen,
    maxAngle: s.maxAngle ?? 0.34,
    angle: -0.08, // slightly tilted toward approach side for smooth entry
    angVel: 0,
  }));

  return {
    stageIndex: safeIdx,
    stage,
    truck: createTruckForStyle(stage.vehicle, stage.startX, stage.startY),
    bridgePlanks,
    seesaws,
    status: 'playing',
    wreckReason: null,
    elapsed: 0,
    clearDelay: 0,
    wreckDelay: 0,
    hitstop: 0,
    shake: 0,
    debris: [],
    highestX: stage.startX,
  };
}

export function sampleWorldSurface(
  world: DriveMadWorld,
  wx: number,
  wy: number
): SurfaceHit | null {
  let best: SurfaceHit | null = null;
  let bestDist = Infinity;

  // 1. Solid terrain segments
  for (let i = 0; i < world.stage.segments.length; i += 1) {
    const seg = world.stage.segments[i];
    if (wx >= seg.x0 - 6 && wx <= seg.x1 + 6) {
      const span = Math.max(1, seg.x1 - seg.x0);
      const t = Math.max(0, Math.min(1, (wx - seg.x0) / span));
      const sy = seg.y0 + (seg.y1 - seg.y0) * t;
      // Ignore segments far above the wheel center (prevent snapping from underneath)
      if (wy > sy + 52) continue;
      const dist = Math.abs(sy - wy);
      if (dist < bestDist) {
        const dx = seg.x1 - seg.x0;
        const dy = seg.y1 - seg.y0;
        const len = Math.hypot(dx, dy) || 1;
        bestDist = dist;
        best = { y: sy, nx: dy / len, ny: -dx / len, kind: 'solid', index: i };
      }
    }
  }

  // 2. Sagging wooden bridge planks
  for (let i = 0; i < world.bridgePlanks.length; i += 1) {
    const p = world.bridgePlanks[i];
    if (wx >= p.x0 - 4 && wx <= p.x1 + 4) {
      const sy = p.baseY + p.sagY;
      if (wy > sy + 46) continue;
      const dist = Math.abs(sy - wy);
      if (dist < bestDist) {
        bestDist = dist;
        best = { y: sy, nx: 0, ny: -1, kind: 'bridge', index: i };
      }
    }
  }

  // 3. Tilting seesaw beams
  for (let i = 0; i < world.seesaws.length; i += 1) {
    const s = world.seesaws[i];
    const cos = Math.cos(s.angle);
    const sin = Math.sin(s.angle);
    const relX = wx - s.pivotX;
    const maxSpanX = s.halfLen * Math.max(0.5, Math.abs(cos));
    if (Math.abs(relX) <= maxSpanX + 6) {
      const sy = s.pivotY + Math.tan(s.angle) * relX;
      if (wy > sy + 54) continue;
      const dist = Math.abs(sy - wy);
      if (dist < bestDist) {
        bestDist = dist;
        best = { y: sy, nx: sin, ny: -cos, kind: 'seesaw', index: i };
      }
    }
  }

  return best;
}

function spawnWreckDebris(world: DriveMadWorld, isWater: boolean): void {
  const { truck, stage } = world;
  const bodyColor =
    stage.vehicle === 'baja-orange'
      ? '#fb923c'
      : stage.vehicle === 'heavy-crimson'
      ? '#dc2626'
      : '#ef4444';
  const palette = isWater
    ? ['#38bdf8', '#bae6fd', '#ffffff', bodyColor, '#27272a']
    : [bodyColor, '#f97316', '#27272a', '#e4e4e7', '#facc15'];

  world.debris = [];
  for (let i = 0; i < 20; i += 1) {
    const a = (Math.PI * 2 * i) / 20 + (i % 3) * 0.2;
    const speed = 110 + (i % 5) * 52;
    world.debris.push({
      x: truck.x + Math.cos(a) * 14,
      y: truck.y + Math.sin(a) * 10,
      vx: truck.vx * 0.35 + Math.cos(a) * speed,
      vy: (isWater ? -240 : -190) + Math.sin(a) * speed * 0.7,
      angle: a,
      angVel: (i % 2 === 0 ? 1 : -1) * (4 + (i % 4) * 2),
      size: 7 + (i % 4) * 3,
      color: palette[i % palette.length],
      life: 1.0,
    });
  }
}

export interface StepEvents {
  landedHard: boolean;
  wrecked: boolean;
  cleared: boolean;
}

export function stepDriveMadWorld(
  world: DriveMadWorld,
  input: DriveMadInput,
  rawDt: number
): StepEvents {
  const dt = Math.min(0.05, Math.max(0.001, rawDt));
  const events: StepEvents = { landedHard: false, wrecked: false, cleared: false };

  // Update visual shake & hitstop in real dt
  world.shake = Math.max(0, world.shake - dt * 2.8);
  if (world.hitstop > 0) {
    world.hitstop = Math.max(0, world.hitstop - dt);
    return events;
  }

  // Update wreck debris regardless of status
  for (const d of world.debris) {
    d.vy += 680 * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.angle += d.angVel * dt;
    d.life = Math.max(0, d.life - dt * 0.72);
  }

  if (world.status === 'wrecked') {
    world.wreckDelay += dt;
    return events;
  }

  if (world.status === 'cleared') {
    world.clearDelay += dt;
    world.truck.vx *= Math.pow(0.15, dt);
    world.truck.x += world.truck.vx * dt;
    return events;
  }

  world.elapsed += dt;

  const subSteps = 4;
  const subDt = dt / subSteps;
  const gravity = 760;
  const truck = world.truck;
  const prevGrounded = truck.groundedWheels;

  for (let s = 0; s < subSteps; s += 1) {
    // 1. Update sagging wooden bridge planks (coupled spring neighbors)
    for (let i = 0; i < world.bridgePlanks.length; i += 1) {
      const p = world.bridgePlanks[i];
      const leftSag = i > 0 ? world.bridgePlanks[i - 1].sagY : 0;
      const rightSag = i < world.bridgePlanks.length - 1 ? world.bridgePlanks[i + 1].sagY : 0;
      const neighborForce = ((leftSag + rightSag) * 0.5 - p.sagY) * 140;
      const restoreForce = -p.sagY * 95 - p.sagVel * 11;
      p.sagVel += (restoreForce + neighborForce) * subDt;
      p.sagY = Math.max(-8, Math.min(34, p.sagY + p.sagVel * subDt));
    }

    // 2. Update seesaw beams (gentle center restoring + damping)
    for (const beam of world.seesaws) {
      const restore = -beam.angle * 1.15 - beam.angVel * 2.6;
      beam.angVel += restore * subDt;
      beam.angle += beam.angVel * subDt;
      if (beam.angle > beam.maxAngle) {
        beam.angle = beam.maxAngle;
        if (beam.angVel > 0) beam.angVel *= -0.2;
      } else if (beam.angle < -beam.maxAngle) {
        beam.angle = -beam.maxAngle;
        if (beam.angVel < 0) beam.angVel *= -0.2;
      }
    }

    // 3. Apply gravity to truck chassis
    truck.vy += gravity * subDt;

    const cos = Math.cos(truck.angle);
    const sin = Math.sin(truck.angle);
    const halfWB = truck.wheelBase * 0.5;

    const wheels = [
      { id: 'rear' as const, lx: -halfWB, ly: truck.wheelOffsetY },
      { id: 'front' as const, lx: halfWB, ly: truck.wheelOffsetY },
    ];

    let groundedCount = 0;
    let rearComp = 0;
    let frontComp = 0;

    for (const w of wheels) {
      const rx = w.lx * cos - w.ly * sin;
      const ry = w.lx * sin + w.ly * cos;
      const wx = truck.x + rx;
      const wy = truck.y + ry;

      const hit = sampleWorldSurface(world, wx, wy);
      if (!hit) continue;

      const bottomY = wy + truck.wheelRadius;
      const pen = bottomY - hit.y;
      if (pen > 0 && pen < 48) {
        groundedCount += 1;
        const comp = Math.min(1, pen / 18);
        if (w.id === 'rear') rearComp = comp;
        else frontComp = comp;

        // Velocity at wheel contact point
        const vpx = truck.vx - truck.angVel * ry;
        const vpy = truck.vy + truck.angVel * rx;

        // Normal velocity (hit.ny is negative upward)
        const vn = vpx * hit.nx + vpy * hit.ny;
        const springK = 148;
        const damperC = 17.5;
        const normalAccel = Math.max(0, pen * springK - vn * damperC);

        // Apply spring-damper force along surface normal
        truck.vx += hit.nx * normalAccel * subDt;
        truck.vy += hit.ny * normalAccel * subDt;

        // Rotational torque from wheel suspension (r x F)
        const torque = (rx * hit.ny - ry * hit.nx) * normalAccel * 0.00046;
        truck.angVel += torque * subDt;

        // Transfer load to interactive bridges / seesaws
        if (hit.kind === 'bridge') {
          world.bridgePlanks[hit.index].sagVel += Math.min(260, normalAccel * 0.24) * subDt;
        } else if (hit.kind === 'seesaw') {
          const beam = world.seesaws[hit.index];
          const lever = (wx - beam.pivotX) / beam.halfLen;
          beam.angVel += lever * Math.min(8.5, normalAccel * 0.0042) * subDt;
        }

        // Tangent vector pointing forward (right) along surface
        const tx = -hit.ny;
        const ty = hit.nx;
        const vt = vpx * tx + vpy * ty;

        if (input.throttle !== 0) {
          const desiredSpeed = input.throttle > 0 ? truck.maxSpeed : -truck.maxSpeed * 0.62;
          const speedDiff = desiredSpeed - vt;
          const driveAccel = Math.max(
            -truck.engineForce,
            Math.min(truck.engineForce, speedDiff * 4.2)
          );
          truck.vx += tx * driveAccel * subDt;
          truck.vy += ty * driveAccel * subDt;
        } else {
          // Gentle rolling resistance when coasting
          const drag = -vt * 1.45;
          truck.vx += tx * drag * subDt;
          truck.vy += ty * drag * subDt;
        }

        // Hard position clamp so wheels never sink visually through terrain
        if (pen > 16) {
          const push = (pen - 16) * 0.45;
          truck.x += hit.nx * push;
          truck.y += hit.ny * push;
        }
      }
    }

    truck.groundedWheels = groundedCount;
    truck.rearCompression = rearComp;
    truck.frontCompression = frontComp;

    // Iconic Drive Mad Pitch Control (wheelie on gas, nose-down on reverse/brake)
    if (input.throttle !== 0) {
      const airFactor = groundedCount === 0 ? 1.15 : groundedCount === 1 ? 0.85 : 0.48;
      // Gas pitches nose UP (-angle in Y-down), Reverse pitches nose DOWN (+angle)
      truck.angVel -= input.throttle * truck.pitchTorque * airFactor * subDt;
    }

    // Smooth angular damping & safe spin cap
    const angDamp = groundedCount > 0 ? 3.8 : 1.5;
    truck.angVel *= Math.max(0, 1 - angDamp * subDt);
    truck.angVel = Math.max(-5.2, Math.min(5.2, truck.angVel));

    // Integrate truck motion
    truck.x += truck.vx * subDt;
    truck.y += truck.vy * subDt;
    truck.angle = normalizeAngle(truck.angle + truck.angVel * subDt);

    // Prevent driving off left edge
    if (truck.x < 40) {
      truck.x = 40;
      if (truck.vx < 0) truck.vx = 0;
    }

    // Spin chunky tires visibly
    const spinRate =
      groundedCount > 0
        ? truck.vx / truck.wheelRadius
        : input.throttle !== 0
        ? input.throttle * 14
        : truck.vx / truck.wheelRadius;
    truck.wheelSpin += spinRate * subDt;

    // Track airborne time for landing juice
    if (groundedCount === 0) {
      truck.airTime += subDt;
    } else {
      if (prevGrounded === 0 && truck.airTime > 0.36) {
        events.landedHard = true;
        world.shake = Math.max(world.shake, 0.35);
      }
      truck.airTime = 0;
    }

    // 4. Roof-flip wreck check
    const roofProbes = [
      { lx: -18, ly: -28 },
      { lx: 16, ly: -24 },
    ];
    let roofHit = false;
    if (Math.abs(truck.angle) > 1.72) {
      for (const rp of roofProbes) {
        const rwx = truck.x + rp.lx * cos - rp.ly * sin;
        const rwy = truck.y + rp.lx * sin + rp.ly * cos;
        const surf = sampleWorldSurface(world, rwx, rwy);
        if (surf && rwy >= surf.y - 6) {
          roofHit = true;
          break;
        }
      }
    }

    if (roofHit) {
      world.status = 'wrecked';
      world.wreckReason = 'flipped';
      world.hitstop = 0.055;
      world.shake = 0.85;
      spawnWreckDebris(world, false);
      events.wrecked = true;
      return events;
    }

    // 5. Water splash wreck check
    if (truck.y > world.stage.waterY + 14) {
      world.status = 'wrecked';
      world.wreckReason = 'water';
      world.hitstop = 0.04;
      world.shake = 0.7;
      spawnWreckDebris(world, true);
      events.wrecked = true;
      return events;
    }

    // 6. Checkered finish gate check
    if (truck.x > world.highestX) {
      world.highestX = truck.x;
    }
    if (truck.x >= world.stage.finishX && Math.abs(truck.angle) < 1.35) {
      world.status = 'cleared';
      world.shake = 0.25;
      events.cleared = true;
      return events;
    }
  }

  return events;
}

export function computeStageProgress(world: DriveMadWorld): number {
  const span = Math.max(1, world.stage.finishX - world.stage.startX);
  const raw = (world.truck.x - world.stage.startX) / span;
  return Math.max(0, Math.min(1, raw));
}
