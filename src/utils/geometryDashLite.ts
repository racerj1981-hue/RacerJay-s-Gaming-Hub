export type GdObstacleKind = 'spike' | 'block' | 'pad' | 'orb' | 'ship-portal' | 'cube-portal' | 'gravity-flip' | 'gravity-normal';

export interface GdObstacle {
  id: number;
  kind: GdObstacleKind;
  /** World X in grid tiles (1 tile = 44px) */
  x: number;
  /** Grid tile height above ground floor (0 = resting on floor) */
  y: number;
  /** Width in grid tiles */
  w: number;
  /** Height in grid tiles */
  h: number;
}

export interface GdLiteLevel {
  index: number;
  name: string;
  difficulty: 'Easy' | 'Normal' | 'Hard' | 'Harder';
  stars: number;
  speed: number; // tiles per second
  lengthTiles: number;
  accentHex: string;
  bgTop: string;
  bgBottom: string;
  floorHex: string;
  bpm: number;
  obstacles: GdObstacle[];
}

export interface GdLitePlayer {
  x: number; // world tile X
  y: number; // height above ground in tiles (0 = on floor)
  vy: number; // tiles / sec
  rotation: number; // radians
  mode: 'cube' | 'ship';
  gravityDir: 1 | -1; // 1 = normal down, -1 = inverted up
  onGround: boolean;
  dead: boolean;
  won: boolean;
  orbConsumedIds: Set<number>;
}

export interface GdLiteState {
  levelIndex: number;
  level: GdLiteLevel;
  player: GdLitePlayer;
  attempt: number;
  progressPct: number;
  bestPct: number;
  practiceMode: boolean;
  checkpoints: Array<{ x: number; y: number; mode: 'cube' | 'ship'; gravityDir: 1 | -1 }>;
  deathTimer: number;
  trail: Array<{ x: number; y: number; alpha: number }>;
  particles: Array<{ x: number; y: number; vx: number; vy: number; life: number; color: string }>;
  lastEvent: 'none' | 'jump' | 'pad' | 'orb' | 'portal' | 'crash' | 'win';
}

export const GD_CEILING_TILES = 9.5;
export const GD_CUBE_GRAVITY = 56;
export const GD_CUBE_JUMP_VY = 16.8;
export const GD_PAD_BOOST_VY = 22.8;
export const GD_ORB_BOOST_VY = 17.6;
export const GD_SHIP_GRAVITY = 28;
export const GD_SHIP_THRUST = 62;
export const GD_SHIP_MAX_VY = 12.5;

function buildObstacles(specs: Array<[GdObstacleKind, number, number, number?, number?]>): GdObstacle[] {
  return specs.map(([kind, x, y, w = 1, h = 1], idx) => ({
    id: idx + 1,
    kind,
    x,
    y,
    w,
    h,
  }));
}

export const GD_LITE_LEVELS: readonly GdLiteLevel[] = [
  {
    index: 0,
    name: 'Stereo Madness',
    difficulty: 'Easy',
    stars: 1,
    speed: 9.8,
    lengthTiles: 168,
    accentHex: '#38bdf8',
    bgTop: '#071b4d',
    bgBottom: '#0d3b91',
    floorHex: '#0a2563',
    bpm: 160,
    obstacles: buildObstacles([
      // Warmup single spikes
      ['spike', 14, 0],
      ['spike', 23, 0],
      ['spike', 24, 0],
      // Staircase blocks
      ['block', 33, 0, 1, 1],
      ['spike', 34, 0],
      ['block', 37, 0, 1, 2],
      ['spike', 38, 0],
      ['block', 41, 0, 2, 3],
      ['spike', 44, 0],
      ['spike', 45, 0],
      // Yellow jump pad launch over triple spike
      ['pad', 53, 0, 1, 0.35],
      ['spike', 55, 0],
      ['spike', 56, 0],
      ['spike', 57, 0],
      ['block', 61, 0, 4, 1],
      ['spike', 66, 0],
      // Elevated platform rhythm run
      ['block', 72, 0, 2, 1],
      ['block', 77, 1, 2, 1],
      ['spike', 77, 0],
      ['spike', 78, 0],
      ['block', 82, 2, 3, 1],
      ['spike', 82, 0],
      ['spike', 83, 0],
      ['spike', 84, 0],
      // Ship flight segment
      ['ship-portal', 92, 0, 1, 4],
      ['block', 102, 0, 2, 2.5],
      ['block', 108, 6.2, 2, 3.3],
      ['block', 115, 0, 2, 3.2],
      ['block', 121, 5.8, 2, 3.7],
      ['block', 128, 0, 2, 2.4],
      ['block', 128, 6.8, 2, 2.7],
      // Back to Cube finale
      ['cube-portal', 135, 0, 1, 4],
      ['spike', 144, 0],
      ['block', 148, 0, 1, 1],
      ['orb', 151.5, 2.2, 0.9, 0.9],
      ['spike', 151, 0],
      ['spike', 152, 0],
      ['block', 155, 1, 3, 1],
      ['spike', 161, 0],
    ]),
  },
  {
    index: 1,
    name: 'Back On Track',
    difficulty: 'Easy',
    stars: 2,
    speed: 10.4,
    lengthTiles: 184,
    accentHex: '#d946ef',
    bgTop: '#2b0945',
    bgBottom: '#5b1387',
    floorHex: '#3c0b5e',
    bpm: 142,
    obstacles: buildObstacles([
      ['pad', 14, 0, 1, 0.35],
      ['spike', 16, 0],
      ['spike', 17, 0],
      ['block', 21, 1, 3, 1],
      ['pad', 23, 2, 1, 0.35],
      ['block', 29, 3, 3, 1],
      ['spike', 26, 0],
      ['spike', 27, 0],
      ['spike', 36, 0],
      ['block', 41, 0, 1, 1],
      ['orb', 44.5, 2.1, 0.9, 0.9],
      ['spike', 44, 0],
      ['spike', 45, 0],
      ['block', 48, 1, 3, 1],
      ['spike', 53, 0],
      ['spike', 54, 0],
      ['pad', 60, 0, 1, 0.35],
      ['block', 65, 2, 3, 1],
      ['orb', 70.5, 3.4, 0.9, 0.9],
      ['block', 74, 3, 4, 1],
      ['spike', 82, 0],
      ['spike', 83, 0],
      // Ship corridor
      ['ship-portal', 90, 0, 1, 4],
      ['block', 99, 0, 2, 3.0],
      ['block', 106, 5.8, 2, 3.7],
      ['block', 113, 0, 2, 2.5],
      ['block', 113, 6.8, 2, 2.7],
      ['block', 122, 0, 2, 3.6],
      ['block', 130, 5.4, 2, 4.1],
      ['cube-portal', 138, 0, 1, 4],
      ['pad', 146, 0, 1, 0.35],
      ['spike', 148, 0],
      ['spike', 149, 0],
      ['spike', 150, 0],
      ['block', 155, 0, 2, 1],
      ['spike', 159, 0],
      ['orb', 164, 1.8, 0.9, 0.9],
      ['spike', 164, 0],
      ['spike', 165, 0],
      ['block', 169, 0, 3, 1],
      ['spike', 175, 0],
    ]),
  },
  {
    index: 2,
    name: 'Polargeist',
    difficulty: 'Normal',
    stars: 3,
    speed: 11.0,
    lengthTiles: 196,
    accentHex: '#22c55e',
    bgTop: '#063321',
    bgBottom: '#0d5e3a',
    floorHex: '#07452a',
    bpm: 150,
    obstacles: buildObstacles([
      ['spike', 13, 0],
      ['orb', 18.5, 1.8, 0.9, 0.9],
      ['spike', 18, 0],
      ['spike', 19, 0],
      ['block', 23, 1, 2, 1],
      ['orb', 27.5, 2.6, 0.9, 0.9],
      ['block', 31, 2, 3, 1],
      ['spike', 36, 0],
      ['spike', 37, 0],
      ['block', 42, 0, 1, 1],
      ['block', 46, 0, 1, 2],
      ['orb', 49.5, 3.2, 0.9, 0.9],
      ['block', 53, 2, 4, 1],
      ['spike', 55, 3],
      ['pad', 62, 0, 1, 0.35],
      ['spike', 64, 0],
      ['spike', 65, 0],
      ['spike', 66, 0],
      ['block', 70, 2, 3, 1],
      ['orb', 75.5, 3.4, 0.9, 0.9],
      ['block', 80, 1, 3, 1],
      ['spike', 86, 0],
      ['spike', 87, 0],
      // High-speed Ship Gauntlet
      ['ship-portal', 94, 0, 1, 4],
      ['block', 103, 0, 2, 2.8],
      ['block', 103, 6.7, 2, 2.8],
      ['block', 112, 0, 2, 3.8],
      ['block', 119, 5.2, 2, 4.3],
      ['block', 127, 0, 2, 2.2],
      ['block', 127, 6.0, 2, 3.5],
      ['block', 135, 0, 2, 3.5],
      ['block', 135, 7.2, 2, 2.3],
      ['cube-portal', 144, 0, 1, 4],
      ['spike', 152, 0],
      ['orb', 157.5, 1.9, 0.9, 0.9],
      ['spike', 157, 0],
      ['spike', 158, 0],
      ['block', 162, 1, 3, 1],
      ['pad', 164, 2, 1, 0.35],
      ['block', 171, 3, 4, 1],
      ['spike', 178, 0],
      ['spike', 179, 0],
      ['orb', 184, 1.8, 0.9, 0.9],
      ['spike', 184, 0],
      ['spike', 185, 0],
    ]),
  },
  {
    index: 3,
    name: 'Dry Out',
    difficulty: 'Hard',
    stars: 4,
    speed: 11.6,
    lengthTiles: 210,
    accentHex: '#f59e0b',
    bgTop: '#3b1506',
    bgBottom: '#7c2d12',
    floorHex: '#4f1b07',
    bpm: 145,
    obstacles: buildObstacles([
      ['spike', 13, 0],
      ['spike', 14, 0],
      ['block', 20, 0, 2, 1],
      ['spike', 23, 0],
      ['block', 26, 0, 2, 2],
      ['orb', 30.5, 3.1, 0.9, 0.9],
      ['block', 34, 2, 3, 1],
      ['spike', 39, 0],
      ['spike', 40, 0],
      ['pad', 46, 0, 1, 0.35],
      ['block', 51, 2, 3, 1],
      ['block', 57, 1, 3, 1],
      ['spike', 62, 0],
      ['spike', 63, 0],
      // Upside-down gravity segment!
      ['gravity-flip', 70, 0, 1, 4],
      ['block', 82, 6.5, 4, 3],
      ['block', 92, 6.5, 3, 3],
      ['block', 102, 7.0, 4, 2.5],
      ['gravity-normal', 112, 0, 1, 9.5],
      ['pad', 120, 0, 1, 0.35],
      ['spike', 122, 0],
      ['spike', 123, 0],
      ['spike', 124, 0],
      // Ship sprint
      ['ship-portal', 130, 0, 1, 4],
      ['block', 139, 0, 2, 3.2],
      ['block', 139, 6.9, 2, 2.6],
      ['block', 148, 0, 2, 2.0],
      ['block', 148, 5.7, 2, 3.8],
      ['block', 157, 0, 2, 3.8],
      ['block', 157, 7.4, 2, 2.1],
      ['block', 166, 0, 2, 2.8],
      ['block', 166, 6.5, 2, 3.0],
      ['cube-portal', 175, 0, 1, 4],
      ['spike', 183, 0],
      ['orb', 188.5, 1.9, 0.9, 0.9],
      ['spike', 188, 0],
      ['spike', 189, 0],
      ['block', 193, 1, 3, 1],
      ['spike', 199, 0],
      ['spike', 200, 0],
    ]),
  },
];

export function createGdLiteState(levelIndex = 0, practiceMode = false, bestPct = 0): GdLiteState {
  const safeIdx = Math.max(0, Math.min(GD_LITE_LEVELS.length - 1, levelIndex));
  const level = GD_LITE_LEVELS[safeIdx];
  return {
    levelIndex: safeIdx,
    level,
    player: {
      x: 0,
      y: 0,
      vy: 0,
      rotation: 0,
      mode: 'cube',
      gravityDir: 1,
      onGround: true,
      dead: false,
      won: false,
      orbConsumedIds: new Set<number>(),
    },
    attempt: 1,
    progressPct: 0,
    bestPct,
    practiceMode,
    checkpoints: [],
    deathTimer: 0,
    trail: [],
    particles: [],
    lastEvent: 'none',
  };
}

export function respawnGdLite(state: GdLiteState): void {
  const cp = state.practiceMode && state.checkpoints.length > 0
    ? state.checkpoints[state.checkpoints.length - 1]
    : null;
  state.attempt += 1;
  state.deathTimer = 0;
  state.player = {
    x: cp ? cp.x : 0,
    y: cp ? cp.y : 0,
    vy: 0,
    rotation: 0,
    mode: cp ? cp.mode : 'cube',
    gravityDir: cp ? cp.gravityDir : 1,
    onGround: cp ? cp.y <= 0.02 || cp.y >= GD_CEILING_TILES - 1.02 : true,
    dead: false,
    won: false,
    orbConsumedIds: new Set<number>(),
  };
  state.trail = [];
  state.lastEvent = 'none';
}

export function placePracticeCheckpoint(state: GdLiteState): void {
  if (!state.practiceMode || state.player.dead || state.player.won) return;
  state.checkpoints.push({
    x: state.player.x,
    y: state.player.y,
    mode: state.player.mode,
    gravityDir: state.player.gravityDir,
  });
  if (state.checkpoints.length > 24) state.checkpoints.shift();
}

function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export function stepGdLite(
  state: GdLiteState,
  dtRaw: number,
  input: { holdJump: boolean; justPressed: boolean }
): void {
  const dt = Math.min(0.05, Math.max(0, dtRaw));
  state.lastEvent = 'none';

  // Step particles
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy -= 18 * dt;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }

  const player = state.player;
  if (player.won) return;

  if (player.dead) {
    state.deathTimer -= dt;
    if (state.deathTimer <= 0) {
      respawnGdLite(state);
    }
    return;
  }

  const prevX = player.x;
  const prevY = player.y;

  // Horizontal auto-scroll
  player.x += state.level.speed * dt;

  // Vertical motion
  if (player.mode === 'cube') {
    if (input.holdJump && player.onGround) {
      player.vy = GD_CUBE_JUMP_VY * player.gravityDir;
      player.onGround = false;
      state.lastEvent = 'jump';
    }
    player.vy -= GD_CUBE_GRAVITY * player.gravityDir * dt;
    player.y += player.vy * dt;
  } else {
    // Ship flight
    const accel = input.holdJump
      ? GD_SHIP_THRUST * player.gravityDir
      : -GD_SHIP_GRAVITY * player.gravityDir;
    player.vy = Math.max(-GD_SHIP_MAX_VY, Math.min(GD_SHIP_MAX_VY, player.vy + accel * dt));
    player.y += player.vy * dt;
  }

  // Floor and ceiling bounds
  player.onGround = false;
  if (player.y <= 0) {
    player.y = 0;
    if (player.gravityDir === 1) {
      player.vy = 0;
      player.onGround = true;
    } else {
      player.vy = Math.max(0, player.vy);
    }
  }
  const maxY = GD_CEILING_TILES - 1;
  if (player.y >= maxY) {
    player.y = maxY;
    if (player.gravityDir === -1) {
      player.vy = 0;
      player.onGround = true;
    } else {
      player.vy = Math.min(0, player.vy);
    }
  }

  // Obstacle & trigger checks
  const pSize = 0.92;
  const px = player.x + 0.04;
  const py = player.y + 0.04;

  for (const ob of state.level.obstacles) {
    if (ob.x + ob.w < player.x - 2 || ob.x > player.x + 3) continue;

    if (ob.kind === 'pad') {
      if (rectsOverlap(px, py, pSize, pSize, ob.x, ob.y, ob.w, Math.max(0.55, ob.h))) {
        player.vy = GD_PAD_BOOST_VY * player.gravityDir;
        player.onGround = false;
        state.lastEvent = 'pad';
      }
      continue;
    }

    if (ob.kind === 'orb') {
      if (
        (input.justPressed || input.holdJump) &&
        !player.orbConsumedIds.has(ob.id) &&
        rectsOverlap(px - 0.25, py - 0.25, pSize + 0.5, pSize + 0.5, ob.x, ob.y, ob.w, ob.h)
      ) {
        player.orbConsumedIds.add(ob.id);
        player.vy = GD_ORB_BOOST_VY * player.gravityDir;
        player.onGround = false;
        state.lastEvent = 'orb';
      }
      continue;
    }

    if (ob.kind === 'ship-portal' || ob.kind === 'cube-portal' || ob.kind === 'gravity-flip' || ob.kind === 'gravity-normal') {
      if (rectsOverlap(px, py, pSize, pSize, ob.x, ob.y, ob.w, ob.h)) {
        if (ob.kind === 'ship-portal' && player.mode !== 'ship') {
          player.mode = 'ship';
          player.vy *= 0.4;
          state.lastEvent = 'portal';
        } else if (ob.kind === 'cube-portal' && player.mode !== 'cube') {
          player.mode = 'cube';
          state.lastEvent = 'portal';
        } else if (ob.kind === 'gravity-flip' && player.gravityDir !== -1) {
          player.gravityDir = -1;
          player.vy = 6;
          state.lastEvent = 'portal';
        } else if (ob.kind === 'gravity-normal' && player.gravityDir !== 1) {
          player.gravityDir = 1;
          player.vy = -6;
          state.lastEvent = 'portal';
        }
      }
      continue;
    }

    if (ob.kind === 'spike') {
      // Generous inner triangle hitbox (authentic GD forgiving spike hitbox)
      const sx = ob.x + 0.26;
      const sy = ob.y + 0.08;
      const sw = ob.w - 0.52;
      const sh = ob.h - 0.34;
      if (rectsOverlap(px + 0.08, py + 0.08, pSize - 0.16, pSize - 0.16, sx, sy, sw, sh)) {
        triggerCrash(state);
        return;
      }
      continue;
    }

    if (ob.kind === 'block') {
      if (!rectsOverlap(px, py, pSize, pSize, ob.x, ob.y, ob.w, ob.h)) continue;
      const topOfBlock = ob.y + ob.h;
      const bottomOfBlock = ob.y;

      // Landing on top of block (normal gravity)
      if (player.gravityDir === 1 && prevY >= topOfBlock - 0.32 && player.vy <= 0.5) {
        player.y = topOfBlock;
        player.vy = 0;
        player.onGround = true;
        continue;
      }
      // Landing on underside of block (inverted gravity)
      if (player.gravityDir === -1 && prevY + 1 <= bottomOfBlock + 0.32 && player.vy >= -0.5) {
        player.y = bottomOfBlock - 1;
        player.vy = 0;
        player.onGround = true;
        continue;
      }
      // Ship grazing top/bottom slightly
      if (player.mode === 'ship' && prevX + 0.8 > ob.x + 0.15) {
        if (prevY >= topOfBlock - 0.35) {
          player.y = topOfBlock;
          player.vy = Math.max(0, player.vy);
          continue;
        }
        if (prevY + 1 <= bottomOfBlock + 0.35) {
          player.y = bottomOfBlock - 1;
          player.vy = Math.min(0, player.vy);
          continue;
        }
      }
      // Side collision -> crash!
      triggerCrash(state);
      return;
    }
  }

  // Rotation visual
  if (player.mode === 'cube') {
    if (player.onGround) {
      const snap = Math.round(player.rotation / (Math.PI / 2)) * (Math.PI / 2);
      player.rotation += (snap - player.rotation) * Math.min(1, dt * 22);
    } else {
      player.rotation += 6.6 * player.gravityDir * dt;
    }
  } else {
    player.rotation = Math.max(-0.55, Math.min(0.55, -player.vy * 0.045));
  }

  // Trail
  state.trail.push({ x: player.x, y: player.y + 0.5, alpha: 0.9 });
  if (state.trail.length > 26) state.trail.shift();
  for (const t of state.trail) t.alpha = Math.max(0, t.alpha - dt * 2.4);

  // Progress
  const pct = Math.max(0, Math.min(100, Math.round((player.x / state.level.lengthTiles) * 100)));
  state.progressPct = pct;
  if (pct > state.bestPct) state.bestPct = pct;

  if (player.x >= state.level.lengthTiles) {
    player.won = true;
    state.progressPct = 100;
    state.bestPct = 100;
    state.lastEvent = 'win';
  }
}

function triggerCrash(state: GdLiteState): void {
  state.player.dead = true;
  state.deathTimer = 0.65;
  state.lastEvent = 'crash';
  for (let i = 0; i < 18; i++) {
    const angle = (Math.PI * 2 * i) / 18;
    const spd = 4 + (i % 5) * 2.4;
    state.particles.push({
      x: state.player.x + 0.5,
      y: state.player.y + 0.5,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd + 4,
      life: 0.45 + (i % 3) * 0.12,
      color: i % 2 === 0 ? '#facc15' : state.level.accentHex,
    });
  }
}
