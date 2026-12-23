import { getHttportalPreset, HttpCubeMeta } from './httportal';

export const CHAMBER_WIDTH = 960;
export const CHAMBER_HEIGHT = 540;

export type SurfaceType = 'portalable' | 'metal' | 'acid' | 'glass' | 'fizzler';
export type PortalColor = 'blue' | 'orange';
export type PortalNormal = 'up' | 'down' | 'left' | 'right';

export interface ChamberBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  type: SurfaceType;
}

export interface FloorButtonDef {
  id: string;
  x: number;
  y: number; // floor Y where base rests
  w: number;
  targetDoorId: string;
}

export interface ExitDoorDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  requiredButtonIds: string[];
}

export interface CubeSpawnDef {
  id: string;
  x: number;
  y: number;
  httpMeta?: HttpCubeMeta;
}

export interface ChamberDef {
  number: number;
  title: string;
  subtitle: string;
  hint: string;
  playerSpawn: { x: number; y: number };
  blocks: ChamberBlock[];
  buttons: FloorButtonDef[];
  door: ExitDoorDef;
  cubes: CubeSpawnDef[];
  isHttportalChamber?: boolean;
}

export interface PortalInstance {
  color: PortalColor;
  x: number; // center along surface
  y: number;
  normal: PortalNormal;
  span: number;
  openAnim: number; // 0..1 pop-in
}

export interface CubeState {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  spawnX: number;
  spawnY: number;
  held: boolean;
  teleportCooldown: number;
  httpMeta?: HttpCubeMeta;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  onGround: boolean;
  facing: 1 | -1;
  teleportCooldown: number;
  holdingCubeId: string | null;
}

export interface SparkEffect {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface PortalShotBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  accepted: boolean;
  life: number;
}

export interface Portal2Input {
  left: boolean;
  right: boolean;
  jump: boolean;
}

export interface Portal2State {
  chamberIndex: number; // 0-indexed
  chamber: ChamberDef;
  player: PlayerState;
  cubes: CubeState[];
  portals: { blue: PortalInstance | null; orange: PortalInstance | null };
  pressedButtonIds: string[];
  doorOpen: boolean;
  doorOpenProgress: number; // 0..1
  chamberCleared: boolean;
  portalsFired: number;
  deaths: number;
  elapsedSec: number;
  sparks: SparkEffect[];
  beams: PortalShotBeam[];
  statusMessage: string | null;
  statusTimer: number;
}

export const PORTAL_SPAN = 64;
const GRAVITY = 1080;
const MOVE_ACCEL_GROUND = 2200;
const MOVE_ACCEL_AIR = 1050;
const MAX_RUN_SPEED = 275;
const JUMP_SPEED = 455;
const MIN_EXIT_SPEED = 265;
const MAX_FLING_SPEED = 940;

export const PORTAL_CHAMBERS: ChamberDef[] = [
  // CHAMBER 01 — Portal Basics
  {
    number: 1,
    title: 'Chamber 01 · Dual Aperture',
    subtitle: 'Place Blue (Left-Click) and Orange (Right-Click / E) portals on white panels.',
    hint: 'Shoot Blue on the left white wall and Orange on the far right white wall, then walk through!',
    playerSpawn: { x: 110, y: 420 },
    blocks: [
      { x: 0, y: 0, w: 960, h: 32, type: 'metal' },
      { x: 0, y: 32, w: 32, h: 508, type: 'metal' },
      { x: 928, y: 32, w: 32, h: 508, type: 'metal' },
      // Left floor & portalable wall
      { x: 32, y: 468, w: 300, h: 72, type: 'metal' },
      { x: 32, y: 240, w: 28, h: 228, type: 'portalable' },
      // Central chasm with acid
      { x: 332, y: 508, w: 296, h: 32, type: 'acid' },
      // Right floor & portalable wall
      { x: 628, y: 468, w: 300, h: 72, type: 'metal' },
      { x: 900, y: 240, w: 28, h: 228, type: 'portalable' },
      // Ceiling divider
      { x: 455, y: 32, w: 50, h: 240, type: 'metal' },
    ],
    buttons: [],
    door: { id: 'exit-1', x: 790, y: 388, w: 54, h: 80, requiredButtonIds: [] },
    cubes: [],
  },

  // CHAMBER 02 — Vertical Ascension
  {
    number: 2,
    title: 'Chamber 02 · Elevated Access',
    subtitle: 'Exit chamberlock sits above jump height. Portal onto the upper white panel.',
    hint: 'Place one portal at ground level and the other on the upper white wall next to the exit.',
    playerSpawn: { x: 120, y: 420 },
    blocks: [
      { x: 0, y: 0, w: 960, h: 32, type: 'metal' },
      { x: 0, y: 32, w: 32, h: 508, type: 'metal' },
      { x: 928, y: 32, w: 32, h: 508, type: 'metal' },
      { x: 32, y: 468, w: 896, h: 72, type: 'metal' },
      // Ground portalable pillar
      { x: 32, y: 310, w: 28, h: 158, type: 'portalable' },
      // High mezzanine platform
      { x: 520, y: 256, w: 408, h: 32, type: 'metal' },
      // Upper portalable wall
      { x: 900, y: 96, w: 28, h: 160, type: 'portalable' },
      // Support pillar
      { x: 520, y: 288, w: 36, h: 180, type: 'metal' },
    ],
    buttons: [],
    door: { id: 'exit-2', x: 740, y: 176, w: 54, h: 80, requiredButtonIds: [] },
    cubes: [],
  },

  // CHAMBER 03 — Weighted Storage Cube
  {
    number: 3,
    title: 'Chamber 03 · Weighted Storage Cube',
    subtitle: 'Press F (or Q) near the Weighted Cube to carry it onto the red Floor Button.',
    hint: 'Portal up to the left ledge, grab the cube (F), bring it down onto the red floor button to unlock the exit.',
    playerSpawn: { x: 470, y: 420 },
    blocks: [
      { x: 0, y: 0, w: 960, h: 32, type: 'metal' },
      { x: 0, y: 32, w: 32, h: 508, type: 'metal' },
      { x: 928, y: 32, w: 32, h: 508, type: 'metal' },
      { x: 32, y: 468, w: 896, h: 72, type: 'metal' },
      // Cube ledge on upper left
      { x: 32, y: 248, w: 290, h: 30, type: 'metal' },
      { x: 32, y: 100, w: 28, h: 148, type: 'portalable' },
      // Ground portalable wall on right-center
      { x: 900, y: 310, w: 28, h: 158, type: 'portalable' },
      // Portalable floor patch under ledge
      { x: 360, y: 468, w: 140, h: 24, type: 'portalable' },
    ],
    buttons: [{ id: 'btn-3', x: 580, y: 468, w: 72, targetDoorId: 'exit-3' }],
    door: { id: 'exit-3', x: 785, y: 388, w: 54, h: 80, requiredButtonIds: ['btn-3'] },
    cubes: [{ id: 'cube-3', x: 175, y: 210 }],
  },

  // CHAMBER 04 — Glass Observation
  {
    number: 4,
    title: 'Chamber 04 · Aperture Glass',
    subtitle: 'Transparent glass blocks people, but Portal shots pass straight through it.',
    hint: 'Aim through the glass wall at the white panel on the far side, place your other portal near you, and step across!',
    playerSpawn: { x: 120, y: 420 },
    blocks: [
      { x: 0, y: 0, w: 960, h: 32, type: 'metal' },
      { x: 0, y: 32, w: 32, h: 508, type: 'metal' },
      { x: 928, y: 32, w: 32, h: 508, type: 'metal' },
      { x: 32, y: 468, w: 896, h: 72, type: 'metal' },
      // Left room portalable wall
      { x: 32, y: 290, w: 28, h: 178, type: 'portalable' },
      // Full-height glass barrier dividing room
      { x: 460, y: 32, w: 24, h: 436, type: 'glass' },
      // Far right portalable wall visible through glass
      { x: 900, y: 260, w: 28, h: 208, type: 'portalable' },
      // Elevated cube alcove in left room
      { x: 160, y: 240, w: 220, h: 28, type: 'metal' },
      { x: 200, y: 32, w: 160, h: 26, type: 'portalable' },
    ],
    buttons: [{ id: 'btn-4', x: 600, y: 468, w: 72, targetDoorId: 'exit-4' }],
    door: { id: 'exit-4', x: 785, y: 388, w: 54, h: 80, requiredButtonIds: ['btn-4'] },
    cubes: [{ id: 'cube-4', x: 260, y: 200 }],
  },

  // CHAMBER 05 — Conservation of Momentum (Classic Fling!)
  {
    number: 5,
    title: 'Chamber 05 · Momentum Fling',
    subtitle: 'Speedy thing goes in, speedy thing comes out. Fall into a floor portal to launch!',
    hint: 'Put Blue on the white floor at the bottom of the pit and Orange on the tall central white wall, then drop into Blue!',
    playerSpawn: { x: 105, y: 220 },
    blocks: [
      { x: 0, y: 0, w: 960, h: 32, type: 'metal' },
      { x: 0, y: 32, w: 32, h: 508, type: 'metal' },
      { x: 928, y: 32, w: 32, h: 508, type: 'metal' },
      // High starting balcony on left
      { x: 32, y: 268, w: 180, h: 28, type: 'metal' },
      // Deep drop pit bottom (portalable floor!)
      { x: 32, y: 486, w: 280, h: 54, type: 'metal' },
      { x: 160, y: 486, w: 140, h: 24, type: 'portalable' },
      // Left wall portalable panel for climbing back up if needed
      { x: 32, y: 120, w: 28, h: 148, type: 'portalable' },
      // Central launch pillar facing right across the wide acid pit
      { x: 312, y: 190, w: 46, h: 350, type: 'metal' },
      { x: 342, y: 210, w: 22, h: 150, type: 'portalable' },
      // Wide acid pit
      { x: 358, y: 508, w: 330, h: 32, type: 'acid' },
      // Far landing platform (no portalable surfaces — MUST fling to reach!)
      { x: 688, y: 360, w: 240, h: 180, type: 'metal' },
    ],
    buttons: [],
    door: { id: 'exit-5', x: 820, y: 280, w: 54, h: 80, requiredButtonIds: [] },
    cubes: [],
  },

  // CHAMBER 06 — High Drop Delivery
  {
    number: 6,
    title: 'Chamber 06 · Aerial Cube Drop',
    subtitle: 'Use ceiling and floor portals to transport both yourself and the cube over the hazard.',
    hint: 'Carry the cube across via portals, or drop it from the ceiling portal straight onto the floor button!',
    playerSpawn: { x: 100, y: 420 },
    blocks: [
      { x: 0, y: 0, w: 960, h: 32, type: 'metal' },
      { x: 0, y: 32, w: 32, h: 508, type: 'metal' },
      { x: 928, y: 32, w: 32, h: 508, type: 'metal' },
      // Left floor
      { x: 32, y: 468, w: 290, h: 72, type: 'metal' },
      { x: 140, y: 468, w: 140, h: 24, type: 'portalable' },
      // Acid pit in middle
      { x: 322, y: 508, w: 220, h: 32, type: 'acid' },
      // Right floor
      { x: 542, y: 468, w: 386, h: 72, type: 'metal' },
      // Ceiling portalable strip right above button
      { x: 580, y: 32, w: 160, h: 26, type: 'portalable' },
      // Right portalable wall
      { x: 900, y: 280, w: 28, h: 188, type: 'portalable' },
      // Left portalable wall
      { x: 32, y: 280, w: 28, h: 188, type: 'portalable' },
      // Central glass wall above acid
      { x: 422, y: 32, w: 22, h: 340, type: 'glass' },
    ],
    buttons: [{ id: 'btn-6', x: 625, y: 468, w: 72, targetDoorId: 'exit-6' }],
    door: { id: 'exit-6', x: 805, y: 388, w: 54, h: 80, requiredButtonIds: ['btn-6'] },
    cubes: [{ id: 'cube-6', x: 205, y: 426 }],
  },

  // CHAMBER 07 — Emancipation Grill
  {
    number: 7,
    title: 'Chamber 07 · Emancipation Grill',
    subtitle: 'Blue Fizzlers wipe your active portals and vaporize cubes — bypass it with clever angles.',
    hint: 'Walk past the Fizzler first, then shoot through the upper glass window to bring yourself and the cube around it!',
    playerSpawn: { x: 100, y: 420 },
    blocks: [
      { x: 0, y: 0, w: 960, h: 32, type: 'metal' },
      { x: 0, y: 32, w: 32, h: 508, type: 'metal' },
      { x: 928, y: 32, w: 32, h: 508, type: 'metal' },
      { x: 32, y: 468, w: 896, h: 72, type: 'metal' },
      // Mid divider: metal header, glass window, fizzler doorway
      { x: 460, y: 32, w: 28, h: 100, type: 'metal' },
      { x: 464, y: 132, w: 20, h: 196, type: 'glass' },
      { x: 466, y: 328, w: 16, h: 140, type: 'fizzler' },
      // Left upper platform with cube
      { x: 32, y: 240, w: 240, h: 28, type: 'metal' },
      { x: 32, y: 95, w: 28, h: 145, type: 'portalable' },
      // Left lower portalable wall
      { x: 32, y: 320, w: 28, h: 148, type: 'portalable' },
      // Right upper portalable wall & shelf
      { x: 660, y: 260, w: 268, h: 28, type: 'metal' },
      { x: 900, y: 100, w: 28, h: 160, type: 'portalable' },
      // Right lower portalable floor
      { x: 540, y: 468, w: 140, h: 24, type: 'portalable' },
    ],
    buttons: [{ id: 'btn-7', x: 750, y: 468, w: 72, targetDoorId: 'exit-7' }],
    door: { id: 'exit-7', x: 790, y: 180, w: 54, h: 80, requiredButtonIds: ['btn-7'] },
    cubes: [{ id: 'cube-7', x: 150, y: 200 }],
  },

  // CHAMBER 08 — Aperture Finale
  {
    number: 8,
    title: 'Chamber 08 · Aperture Finale',
    subtitle: 'Master flinging, glass shots, and Weighted Cube delivery to reach the final elevator!',
    hint: 'Fling from the left pit out of the tall center pillar to reach the upper cube, deliver it to the button, then portal to the exit!',
    playerSpawn: { x: 96, y: 190 },
    blocks: [
      { x: 0, y: 0, w: 960, h: 32, type: 'metal' },
      { x: 0, y: 32, w: 32, h: 508, type: 'metal' },
      { x: 928, y: 32, w: 32, h: 508, type: 'metal' },
      // Left high ledge
      { x: 32, y: 240, w: 150, h: 28, type: 'metal' },
      { x: 32, y: 96, w: 28, h: 144, type: 'portalable' },
      // Pit bottom with portalable launch pad
      { x: 32, y: 486, w: 230, h: 54, type: 'metal' },
      { x: 112, y: 486, w: 140, h: 24, type: 'portalable' },
      // Tall center launcher tower
      { x: 262, y: 170, w: 46, h: 370, type: 'metal' },
      { x: 292, y: 190, w: 22, h: 150, type: 'portalable' },
      // Acid trench below
      { x: 308, y: 508, w: 240, h: 32, type: 'acid' },
      // Mid-right cube platform
      { x: 548, y: 340, w: 170, h: 28, type: 'metal' },
      // Right floor for button
      { x: 548, y: 468, w: 380, h: 72, type: 'metal' },
      { x: 560, y: 468, w: 130, h: 24, type: 'portalable' },
      // Right upper exit balcony
      { x: 750, y: 210, w: 178, h: 28, type: 'metal' },
      { x: 900, y: 66, w: 28, h: 144, type: 'portalable' },
      // Glass guard separating cube ledge from exit balcony
      { x: 730, y: 32, w: 20, h: 180, type: 'glass' },
    ],
    buttons: [{ id: 'btn-8', x: 760, y: 468, w: 72, targetDoorId: 'exit-8' }],
    door: { id: 'exit-8', x: 810, y: 130, w: 54, h: 80, requiredButtonIds: ['btn-8'] },
    cubes: [{ id: 'cube-8', x: 632, y: 300 }],
  },
];

export function createChamberState(chamberIndex: number): Portal2State {
  const safeIdx = Math.max(0, Math.min(PORTAL_CHAMBERS.length - 1, Math.floor(chamberIndex)));
  const chamber = PORTAL_CHAMBERS[safeIdx];
  const doorInitiallyOpen = chamber.door.requiredButtonIds.length === 0;

  return {
    chamberIndex: safeIdx,
    chamber,
    player: {
      x: chamber.playerSpawn.x,
      y: chamber.playerSpawn.y,
      vx: 0,
      vy: 0,
      w: 24,
      h: 42,
      onGround: false,
      facing: 1,
      teleportCooldown: 0,
      holdingCubeId: null,
    },
    cubes: chamber.cubes.map((c) => ({
      id: c.id,
      x: c.x,
      y: c.y,
      vx: 0,
      vy: 0,
      size: c.httpMeta ? 32 : 28,
      spawnX: c.x,
      spawnY: c.y,
      held: false,
      teleportCooldown: 0,
      httpMeta: c.httpMeta,
    })),
    portals: { blue: null, orange: null },
    pressedButtonIds: [],
    doorOpen: doorInitiallyOpen,
    doorOpenProgress: doorInitiallyOpen ? 1 : 0,
    chamberCleared: false,
    portalsFired: 0,
    deaths: 0,
    elapsedSec: 0,
    sparks: [],
    beams: [],
    statusMessage: chamber.title,
    statusTimer: 2.8,
  };
}

export function createHttportalChamberState(
  preset: 'starter' | 'card' | 'empty' = 'starter'
): Portal2State {
  const presetCubes = preset === 'empty' ? [] : getHttportalPreset(preset);
  const chamber: ChamberDef = {
    number: 9,
    title: 'HTTPortal · HTTP/1.1 Server Lab',
    subtitle: 'p2r3/HTTPortal — Arrange & stack HTML Weighted Cubes in-chamber, then run GET to serve a live webpage.',
    hint: 'Carry (F), stack modifiers above tags, portal cubes between shelves, or run script newElement(H1) in the console.',
    isHttportalChamber: true,
    playerSpawn: { x: 135, y: 420 },
    blocks: [
      { x: 0, y: 0, w: 960, h: 32, type: 'metal' },
      { x: 0, y: 32, w: 32, h: 508, type: 'metal' },
      { x: 928, y: 32, w: 32, h: 508, type: 'metal' },
      // Solid laboratory floor
      { x: 32, y: 468, w: 896, h: 72, type: 'metal' },
      // Left & right portalable walls (lower + upper tiers)
      { x: 32, y: 284, w: 28, h: 184, type: 'portalable' },
      { x: 900, y: 284, w: 28, h: 184, type: 'portalable' },
      { x: 32, y: 76, w: 28, h: 184, type: 'portalable' },
      { x: 900, y: 76, w: 28, h: 184, type: 'portalable' },
      // Wide upper DOM shelf (Row 1) so HTML cubes sit neatly in top-to-bottom order
      { x: 180, y: 260, w: 600, h: 24, type: 'metal' },
      // Portalable ceiling & floor strips for quick vertical flings
      { x: 360, y: 32, w: 240, h: 24, type: 'portalable' },
      { x: 640, y: 468, w: 160, h: 24, type: 'portalable' },
    ],
    buttons: [],
    door: { id: 'http-sandbox-door', x: -200, y: -200, w: 0, h: 0, requiredButtonIds: ['never'] },
    cubes: presetCubes,
  };

  return {
    chamberIndex: -1,
    chamber,
    player: {
      x: chamber.playerSpawn.x,
      y: chamber.playerSpawn.y,
      vx: 0,
      vy: 0,
      w: 24,
      h: 42,
      onGround: false,
      facing: 1,
      teleportCooldown: 0,
      holdingCubeId: null,
    },
    cubes: presetCubes.map((c) => ({
      id: c.id,
      x: c.x,
      y: c.y,
      vx: 0,
      vy: 0,
      size: 32,
      spawnX: c.x,
      spawnY: c.y,
      held: false,
      teleportCooldown: 0,
      httpMeta: c.httpMeta,
    })),
    portals: { blue: null, orange: null },
    pressedButtonIds: [],
    doorOpen: false,
    doorOpenProgress: 0,
    chamberCleared: false,
    portalsFired: 0,
    deaths: 0,
    elapsedSec: 0,
    sparks: [],
    beams: [],
    statusMessage: 'HTTPortal Server Listening · Port 3000',
    statusTimer: 3.0,
  };
}

let httpCubeCounter = 100;

/**
 * Spawns a new HTTPortal cube in front of the player (auto-picked up if hands are free,
 * matching spawnHeldCube() in p2r3/HTTPortal).
 */
export function spawnHttpCube(state: Portal2State, meta: HttpCubeMeta): CubeState {
  httpCubeCounter += 1;
  const p = state.player;
  const spawnX = Math.max(82, Math.min(CHAMBER_WIDTH - 82, p.x + p.facing * 42));
  const spawnY = Math.max(76, Math.min(444, p.y - 10));
  const autoHold = !p.holdingCubeId;

  const cube: CubeState = {
    id: `http-cube-${httpCubeCounter}`,
    x: spawnX,
    y: spawnY,
    vx: 0,
    vy: 0,
    size: 32,
    spawnX,
    spawnY,
    held: autoHold,
    teleportCooldown: 0,
    httpMeta: meta,
  };

  if (autoHold) {
    p.holdingCubeId = cube.id;
  }
  state.cubes.push(cube);
  addSparks(state, spawnX, spawnY, meta.color, 10);
  state.statusMessage = `Spawned ${meta.label}`;
  state.statusTimer = 2.0;
  return cube;
}

function normalToVec(normal: PortalNormal): { nx: number; ny: number } {
  switch (normal) {
    case 'up':
      return { nx: 0, ny: -1 };
    case 'down':
      return { nx: 0, ny: 1 };
    case 'left':
      return { nx: -1, ny: 0 };
    case 'right':
      return { nx: 1, ny: 0 };
  }
}

export interface RaycastHit {
  x: number;
  y: number;
  normal: PortalNormal;
  block: ChamberBlock;
  distance: number;
}

/**
 * Raycasts a portal shot from (ox, oy) toward (tx, ty).
 * Passes through 'glass' and 'fizzler' surfaces; stops on 'portalable', 'metal', or 'acid'.
 */
export function raycastPortalSurface(
  blocks: ChamberBlock[],
  ox: number,
  oy: number,
  tx: number,
  ty: number
): RaycastHit | null {
  const dx = tx - ox;
  const dy = ty - oy;
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return null;
  const dirX = dx / len;
  const dirY = dy / len;

  let closest: RaycastHit | null = null;

  for (const block of blocks) {
    if (block.type === 'glass' || block.type === 'fizzler') continue;

    // Slab intersection with AABB [block.x, block.x+block.w] x [block.y, block.y+block.h]
    const invX = Math.abs(dirX) > 1e-6 ? 1 / dirX : Infinity;
    const invY = Math.abs(dirY) > 1e-6 ? 1 / dirY : Infinity;

    const tx1 = (block.x - ox) * invX;
    const tx2 = (block.x + block.w - ox) * invX;
    const ty1 = (block.y - oy) * invY;
    const ty2 = (block.y + block.h - oy) * invY;

    const tminX = Math.min(tx1, tx2);
    const tmaxX = Math.max(tx1, tx2);
    const tminY = Math.min(ty1, ty2);
    const tmaxY = Math.max(ty1, ty2);

    const tEnter = Math.max(tminX, tminY);
    const tExit = Math.min(tmaxX, tmaxY);

    if (tExit < 0 || tEnter > tExit || tEnter < 2) continue;

    if (!closest || tEnter < closest.distance) {
      let normal: PortalNormal;
      if (tminX > tminY) {
        normal = dirX > 0 ? 'left' : 'right';
      } else {
        normal = dirY > 0 ? 'up' : 'down';
      }
      closest = {
        x: ox + dirX * tEnter,
        y: oy + dirY * tEnter,
        normal,
        block,
        distance: tEnter,
      };
    }
  }

  return closest;
}

function clampPortalPosition(
  hit: RaycastHit
): { x: number; y: number } | null {
  const half = PORTAL_SPAN / 2;
  const b = hit.block;

  if (hit.normal === 'left' || hit.normal === 'right') {
    if (b.h < PORTAL_SPAN) return null;
    const clampedY = Math.max(b.y + half + 2, Math.min(b.y + b.h - half - 2, hit.y));
    const surfaceX = hit.normal === 'left' ? b.x : b.x + b.w;
    return { x: surfaceX, y: clampedY };
  }

  if (b.w < PORTAL_SPAN) return null;
  const clampedX = Math.max(b.x + half + 2, Math.min(b.x + b.w - half - 2, hit.x));
  const surfaceY = hit.normal === 'up' ? b.y : b.y + b.h;
  return { x: clampedX, y: surfaceY };
}

function addSparks(state: Portal2State, x: number, y: number, color: string, count: number): void {
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.6;
    const speed = 70 + Math.random() * 140;
    state.sparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      color,
      life: 0.35 + Math.random() * 0.2,
      maxLife: 0.55,
    });
  }
}

export function firePortalShot(
  state: Portal2State,
  color: PortalColor,
  targetX: number,
  targetY: number
): { placed: boolean; hitX: number; hitY: number } {
  const ox = state.player.x;
  const oy = state.player.y - 6;
  const hit = raycastPortalSurface(state.chamber.blocks, ox, oy, targetX, targetY);
  const beamColor = color === 'blue' ? '#22d3ee' : '#fb923c';

  if (!hit) {
    return { placed: false, hitX: targetX, hitY: targetY };
  }

  state.portalsFired += 1;

  if (hit.block.type !== 'portalable') {
    state.beams.push({ x1: ox, y1: oy, x2: hit.x, y2: hit.y, color: beamColor, accepted: false, life: 0.16 });
    addSparks(state, hit.x, hit.y, '#94a3b8', 8);
    return { placed: false, hitX: hit.x, hitY: hit.y };
  }

  const pos = clampPortalPosition(hit);
  if (!pos) {
    state.beams.push({ x1: ox, y1: oy, x2: hit.x, y2: hit.y, color: beamColor, accepted: false, life: 0.16 });
    addSparks(state, hit.x, hit.y, '#94a3b8', 6);
    return { placed: false, hitX: hit.x, hitY: hit.y };
  }

  // Prevent exact overlap with opposite portal on the same face
  const otherColor: PortalColor = color === 'blue' ? 'orange' : 'blue';
  const other = state.portals[otherColor];
  if (other && other.normal === hit.normal && Math.hypot(other.x - pos.x, other.y - pos.y) < PORTAL_SPAN * 0.85) {
    state.beams.push({ x1: ox, y1: oy, x2: pos.x, y2: pos.y, color: beamColor, accepted: false, life: 0.16 });
    addSparks(state, pos.x, pos.y, beamColor, 6);
    return { placed: false, hitX: pos.x, hitY: pos.y };
  }

  state.portals[color] = {
    color,
    x: pos.x,
    y: pos.y,
    normal: hit.normal,
    span: PORTAL_SPAN,
    openAnim: 0,
  };
  state.beams.push({ x1: ox, y1: oy, x2: pos.x, y2: pos.y, color: beamColor, accepted: true, life: 0.22 });
  addSparks(state, pos.x, pos.y, beamColor, 12);
  return { placed: true, hitX: pos.x, hitY: pos.y };
}

export function toggleCarryCube(state: Portal2State): 'picked' | 'dropped' | 'none' {
  const p = state.player;
  if (p.holdingCubeId) {
    const cube = state.cubes.find((c) => c.id === p.holdingCubeId);
    if (cube) {
      cube.held = false;
      if (state.chamber.isHttportalChamber) {
        cube.vx = p.vx * 0.35 + p.facing * 26;
        cube.vy = Math.min(p.vy * 0.3, -15);
      } else {
        cube.vx = p.vx * 0.7 + p.facing * 90;
        cube.vy = Math.min(p.vy * 0.5, -40);
      }
    }
    p.holdingCubeId = null;
    return 'dropped';
  }

  // Find closest cube within reach
  let nearest: CubeState | null = null;
  let bestDist = 78;
  for (const cube of state.cubes) {
    const d = Math.hypot(cube.x - p.x, cube.y - p.y);
    if (d < bestDist) {
      bestDist = d;
      nearest = cube;
    }
  }
  if (nearest) {
    nearest.held = true;
    p.holdingCubeId = nearest.id;
    return 'picked';
  }
  return 'none';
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

function checkPortalOverlap(
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  portal: PortalInstance
): boolean {
  const halfSpan = portal.span * 0.46;
  const depth = 16;
  if (portal.normal === 'left' || portal.normal === 'right') {
    const px = portal.normal === 'left' ? portal.x - depth : portal.x;
    return rectsOverlap(cx - halfW, cy - halfH, halfW * 2, halfH * 2, px, portal.y - halfSpan, depth, halfSpan * 2);
  }
  const py = portal.normal === 'up' ? portal.y - depth : portal.y;
  return rectsOverlap(cx - halfW, cy - halfH, halfW * 2, halfH * 2, portal.x - halfSpan, py, halfSpan * 2, depth);
}

function teleportBody(
  body: { x: number; y: number; vx: number; vy: number; teleportCooldown: number },
  halfW: number,
  halfH: number,
  entry: PortalInstance,
  exit: PortalInstance
): void {
  const exitVec = normalToVec(exit.normal);
  const incomingSpeed = Math.hypot(body.vx, body.vy);
  const outSpeed = Math.min(MAX_FLING_SPEED, Math.max(MIN_EXIT_SPEED, incomingSpeed * 1.06));

  // Position cleanly outside the exit portal surface
  const offsetX = exitVec.nx * (halfW + 14);
  const offsetY = exitVec.ny * (halfH + 14);

  body.x = exit.x + offsetX;
  body.y = exit.y + offsetY;

  if (exit.normal === 'left' || exit.normal === 'right') {
    body.vx = exitVec.nx * outSpeed;
    // Slight upward fling arc when launching horizontally out of a wall portal
    body.vy = incomingSpeed > 360 ? -Math.min(260, outSpeed * 0.28) : -90;
  } else if (exit.normal === 'up') {
    body.vx = Math.abs(body.vx) > 40 ? body.vx * 0.45 : 0;
    body.vy = -Math.max(JUMP_SPEED * 1.05, outSpeed);
  } else {
    // Exits downward from ceiling portal
    body.vx = body.vx * 0.35;
    body.vy = Math.max(180, outSpeed * 0.75);
  }

  body.teleportCooldown = 0.18;
}

function resolveSolidCollisions(
  body: { x: number; y: number; vx: number; vy: number; onGround?: boolean },
  halfW: number,
  halfH: number,
  blocks: ChamberBlock[],
  dt: number
): { hitAcid: boolean; hitFizzler: boolean } {
  let hitAcid = false;
  let hitFizzler = false;

  // Horizontal pass
  body.x += body.vx * dt;
  for (const b of blocks) {
    if (b.type === 'fizzler') {
      if (rectsOverlap(body.x - halfW, body.y - halfH, halfW * 2, halfH * 2, b.x, b.y, b.w, b.h)) {
        hitFizzler = true;
      }
      continue;
    }
    if (b.type === 'acid') {
      if (rectsOverlap(body.x - halfW, body.y - halfH, halfW * 2, halfH * 2, b.x, b.y, b.w, b.h)) {
        hitAcid = true;
      }
      continue;
    }
    if (rectsOverlap(body.x - halfW, body.y - halfH, halfW * 2, halfH * 2, b.x, b.y, b.w, b.h)) {
      if (body.vx > 0) {
        body.x = b.x - halfW;
      } else if (body.vx < 0) {
        body.x = b.x + b.w + halfW;
      }
      body.vx = 0;
    }
  }

  // Vertical pass
  if (body.onGround !== undefined) {
    body.onGround = false;
  }
  body.y += body.vy * dt;
  for (const b of blocks) {
    if (b.type === 'fizzler') {
      if (rectsOverlap(body.x - halfW, body.y - halfH, halfW * 2, halfH * 2, b.x, b.y, b.w, b.h)) {
        hitFizzler = true;
      }
      continue;
    }
    if (b.type === 'acid') {
      if (rectsOverlap(body.x - halfW, body.y - halfH, halfW * 2, halfH * 2, b.x, b.y, b.w, b.h)) {
        hitAcid = true;
      }
      continue;
    }
    if (rectsOverlap(body.x - halfW, body.y - halfH, halfW * 2, halfH * 2, b.x, b.y, b.w, b.h)) {
      if (body.vy > 0) {
        body.y = b.y - halfH;
        if (body.onGround !== undefined) {
          body.onGround = true;
        }
      } else if (body.vy < 0) {
        body.y = b.y + b.h + halfH;
      }
      body.vy = 0;
    }
  }

  return { hitAcid, hitFizzler };
}

export interface StepEvents {
  teleported: boolean;
  died: boolean;
  fizzled: boolean;
  doorToggled: boolean;
  chamberCleared: boolean;
}

export function stepPortal2(state: Portal2State, input: Portal2Input, rawDt: number): StepEvents {
  const events: StepEvents = {
    teleported: false,
    died: false,
    fizzled: false,
    doorToggled: false,
    chamberCleared: false,
  };

  if (state.chamberCleared) return events;

  const dt = Math.min(0.033, Math.max(0.001, rawDt));
  state.elapsedSec += dt;

  // Update visual timers
  if (state.statusTimer > 0) {
    state.statusTimer = Math.max(0, state.statusTimer - dt);
    if (state.statusTimer === 0) state.statusMessage = null;
  }
  if (state.portals.blue && state.portals.blue.openAnim < 1) {
    state.portals.blue.openAnim = Math.min(1, state.portals.blue.openAnim + dt * 5.5);
  }
  if (state.portals.orange && state.portals.orange.openAnim < 1) {
    state.portals.orange.openAnim = Math.min(1, state.portals.orange.openAnim + dt * 5.5);
  }

  for (let i = state.beams.length - 1; i >= 0; i -= 1) {
    state.beams[i].life -= dt;
    if (state.beams[i].life <= 0) state.beams.splice(i, 1);
  }
  for (let i = state.sparks.length - 1; i >= 0; i -= 1) {
    const s = state.sparks[i];
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 320 * dt;
    s.life -= dt;
    if (s.life <= 0) state.sparks.splice(i, 1);
  }

  const p = state.player;
  p.teleportCooldown = Math.max(0, p.teleportCooldown - dt);

  // Horizontal movement (preserve high-speed fling velocity in mid-air!)
  const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (moveDir !== 0) {
    p.facing = moveDir > 0 ? 1 : -1;
    const accel = p.onGround ? MOVE_ACCEL_GROUND : MOVE_ACCEL_AIR;
    if (Math.abs(p.vx) < MAX_RUN_SPEED || Math.sign(p.vx) !== moveDir) {
      p.vx += moveDir * accel * dt;
      if (Math.sign(p.vx) === moveDir && Math.abs(p.vx) > MAX_RUN_SPEED && p.onGround) {
        p.vx = moveDir * MAX_RUN_SPEED;
      }
    }
  } else if (p.onGround) {
    // Crisp ground friction
    const friction = 2100 * dt;
    if (Math.abs(p.vx) <= friction) p.vx = 0;
    else p.vx -= Math.sign(p.vx) * friction;
  } else {
    // Very light air drag so momentum flings soar across chasms
    p.vx *= Math.pow(0.92, dt * 60 * 0.08);
  }

  if (input.jump && p.onGround) {
    p.vy = -JUMP_SPEED;
    p.onGround = false;
  }

  // Gravity
  p.vy = Math.min(920, p.vy + GRAVITY * dt);

  // Check portal teleportation BEFORE solid wall collision stops momentum!
  const blue = state.portals.blue;
  const orange = state.portals.orange;
  const halfW = p.w / 2;
  const halfH = p.h / 2;

  if (blue && orange && p.teleportCooldown <= 0) {
    const pairs: [PortalInstance, PortalInstance][] = [
      [blue, orange],
      [orange, blue],
    ];
    for (const [entry, exit] of pairs) {
      const nextX = p.x + p.vx * dt;
      const nextY = p.y + p.vy * dt;
      if (checkPortalOverlap(nextX, nextY, halfW, halfH, entry)) {
        const ev = normalToVec(entry.normal);
        const approaching = p.vx * -ev.nx + p.vy * -ev.ny;
        if (approaching > 15 || (entry.normal === 'up' && p.vy > 30)) {
          teleportBody(p, halfW, halfH, entry, exit);
          addSparks(state, exit.x, exit.y, exit.color === 'blue' ? '#22d3ee' : '#fb923c', 10);
          events.teleported = true;
          break;
        }
      }
    }
  }

  const pCol = resolveSolidCollisions(p, halfW, halfH, state.chamber.blocks, dt);
  if (pCol.hitFizzler) {
    if (state.portals.blue || state.portals.orange || p.holdingCubeId) {
      state.portals.blue = null;
      state.portals.orange = null;
      if (p.holdingCubeId) {
        const heldCube = state.cubes.find((c) => c.id === p.holdingCubeId);
        if (heldCube) {
          heldCube.held = false;
          heldCube.x = heldCube.spawnX;
          heldCube.y = heldCube.spawnY;
          heldCube.vx = 0;
          heldCube.vy = 0;
        }
        p.holdingCubeId = null;
      }
      state.statusMessage = 'Emancipation Grill cleared active portals';
      state.statusTimer = 2.0;
      events.fizzled = true;
    }
  }

  if (pCol.hitAcid || p.y > CHAMBER_HEIGHT + 80) {
    p.x = state.chamber.playerSpawn.x;
    p.y = state.chamber.playerSpawn.y;
    p.vx = 0;
    p.vy = 0;
    p.holdingCubeId = null;
    for (const c of state.cubes) {
      c.held = false;
    }
    state.deaths += 1;
    state.statusMessage = 'Test Subject respawned';
    state.statusTimer = 1.6;
    events.died = true;
  }

  // Update Weighted Storage Cubes
  for (const cube of state.cubes) {
    cube.teleportCooldown = Math.max(0, cube.teleportCooldown - dt);
    if (cube.held) {
      const targetX = p.x + p.facing * 30;
      const targetY = p.y - 8;
      cube.x += (targetX - cube.x) * Math.min(1, dt * 18);
      cube.y += (targetY - cube.y) * Math.min(1, dt * 18);
      cube.vx = p.vx;
      cube.vy = p.vy;
      continue;
    }

    cube.vy = Math.min(860, cube.vy + GRAVITY * dt);
    cube.vx *= Math.pow(0.84, dt * 60 * 0.25);

    const cHalf = cube.size / 2;
    if (blue && orange && cube.teleportCooldown <= 0) {
      const pairs: [PortalInstance, PortalInstance][] = [
        [blue, orange],
        [orange, blue],
      ];
      for (const [entry, exit] of pairs) {
        if (checkPortalOverlap(cube.x + cube.vx * dt, cube.y + cube.vy * dt, cHalf, cHalf, entry)) {
          teleportBody(cube, cHalf, cHalf, entry, exit);
          addSparks(state, exit.x, exit.y, exit.color === 'blue' ? '#22d3ee' : '#fb923c', 8);
          events.teleported = true;
          break;
        }
      }
    }

    const cCol = resolveSolidCollisions(cube, cHalf, cHalf, state.chamber.blocks, dt);
    if (cCol.hitAcid || cCol.hitFizzler || cube.y > CHAMBER_HEIGHT + 60) {
      cube.x = cube.spawnX;
      cube.y = cube.spawnY;
      cube.vx = 0;
      cube.vy = 0;
      addSparks(state, cube.spawnX, cube.spawnY, '#f472b6', 10);
    }
  }

  // Cube-on-cube stacking support (essential for stacking HTTPortal modifier cubes atop element cubes!)
  if (state.cubes.length > 1) {
    for (let pass = 0; pass < 2; pass += 1) {
      for (let i = 0; i < state.cubes.length; i += 1) {
        const a = state.cubes[i];
        if (a.held) continue;
        for (let j = i + 1; j < state.cubes.length; j += 1) {
          const b = state.cubes[j];
          if (b.held) continue;
          const halfA = a.size / 2;
          const halfB = b.size / 2;
          const minDistX = halfA + halfB;
          const minDistY = halfA + halfB;
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const overlapX = minDistX - Math.abs(dx);
          const overlapY = minDistY - Math.abs(dy);
          if (overlapX > 0 && overlapY > 0) {
            if (overlapY <= overlapX + 4) {
              // Vertical stacking: upper cube rests cleanly on top of lower cube
              if (a.y < b.y) {
                a.y = b.y - minDistY;
                if (a.vy > 0) a.vy = 0;
                a.vx *= 0.8;
              } else {
                b.y = a.y - minDistY;
                if (b.vy > 0) b.vy = 0;
                b.vx *= 0.8;
              }
            } else {
              // Side-by-side separation
              const push = overlapX * 0.5;
              if (dx >= 0) {
                a.x += push;
                b.x -= push;
              } else {
                a.x -= push;
                b.x += push;
              }
            }
          }
        }
      }
    }
  }

  // Evaluate Floor Buttons
  const pressed: string[] = [];
  for (const btn of state.chamber.buttons) {
    const bx = btn.x;
    const by = btn.y - 16;
    const bw = btn.w;
    const bh = 18;
    const playerOn = rectsOverlap(p.x - halfW, p.y - halfH, p.w, p.h, bx, by, bw, bh);
    const cubeOn = state.cubes.some(
      (c) => !c.held && rectsOverlap(c.x - c.size / 2, c.y - c.size / 2, c.size, c.size, bx, by, bw, bh)
    );
    if (playerOn || cubeOn) {
      pressed.push(btn.id);
    }
  }
  state.pressedButtonIds = pressed;

  const wasOpen = state.doorOpen;
  const shouldBeOpen = state.chamber.door.requiredButtonIds.every((id) => pressed.includes(id));
  state.doorOpen = shouldBeOpen;
  if (wasOpen !== shouldBeOpen) {
    events.doorToggled = true;
  }

  const targetDoorAnim = shouldBeOpen ? 1 : 0;
  state.doorOpenProgress += (targetDoorAnim - state.doorOpenProgress) * Math.min(1, dt * 8);

  // Check Chamber Exit Door
  const door = state.chamber.door;
  if (
    state.doorOpen &&
    rectsOverlap(p.x - halfW, p.y - halfH, p.w, p.h, door.x + 8, door.y + 8, door.w - 16, door.h - 8)
  ) {
    state.chamberCleared = true;
    events.chamberCleared = true;
  }

  return events;
}
