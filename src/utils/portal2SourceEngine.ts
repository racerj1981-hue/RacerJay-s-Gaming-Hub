export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type BlockKind = 'portalable' | 'metal' | 'glass' | 'hazard';

export interface Block3D {
  id: string;
  min: Vec3;
  max: Vec3;
  kind: BlockKind;
}

export interface Cube3D {
  id: string;
  pos: Vec3;
  vel: Vec3;
  size: number;
  carried: boolean;
}

export interface Button3D {
  id: string;
  pos: Vec3;
  radius: number;
  pressed: boolean;
}

export interface FaithPlate3D {
  id: string;
  pos: Vec3;
  radius: number;
  launchVel: Vec3;
}

export interface Fizzler3D {
  id: string;
  min: Vec3;
  max: Vec3;
}

export interface ExitDoor3D {
  pos: Vec3;
  normal: Vec3;
  width: number;
  height: number;
  requiresButton: boolean;
  openAmount: number;
}

export interface Portal3D {
  color: 'blue' | 'orange';
  pos: Vec3;
  normal: Vec3;
  up: Vec3;
  right: Vec3;
  blockId: string;
}

export interface SourceChamberDef {
  id: string;
  vmfFile: string;
  chapter: string;
  title: string;
  subtitle: string;
  hint: string;
  spawn: Vec3;
  spawnYaw: number;
  blocks: Block3D[];
  cubes: Array<{ pos: Vec3 }>;
  buttons: Array<{ pos: Vec3 }>;
  faithPlates: Array<{ pos: Vec3; launchVel: Vec3 }>;
  fizzlers: Array<{ min: Vec3; max: Vec3 }>;
  exitDoor: {
    pos: Vec3;
    normal: Vec3;
    requiresButton: boolean;
  };
  vmfSource: string;
}

export interface VmfArchiveEntry {
  filename: string;
  chapter: string;
  mode: 'Single-Player' | 'Co-op';
  sizeKb: number;
  playableIndex: number;
  summary: string;
}

export interface SourceInputState {
  forward: number; // -1..1
  strafe: number; // -1..1
  jump: boolean;
}

export interface SourceChamberState {
  chamber: SourceChamberDef;
  playerPos: Vec3;
  playerVel: Vec3;
  yaw: number;
  pitch: number;
  grounded: boolean;
  portalCooldown: number;
  faithCooldown: number;
  bluePortal: Portal3D | null;
  orangePortal: Portal3D | null;
  cubes: Cube3D[];
  buttons: Button3D[];
  faithPlates: FaithPlate3D[];
  fizzlers: Fizzler3D[];
  exitDoor: ExitDoor3D;
  portalsFired: number;
  teleportsCount: number;
  elapsed: number;
  completed: boolean;
  statusBanner: string;
}

export interface RaycastHit3D {
  t: number;
  point: Vec3;
  normal: Vec3;
  block: Block3D;
}

export interface PortalFireResult {
  placed: boolean;
  reason?: string;
  hit?: RaycastHit3D;
}

export interface SourceStepEvents {
  teleported: boolean;
  faithLaunched: boolean;
  fizzled: boolean;
  buttonChanged: boolean;
  hazardReset: boolean;
  completedNow: boolean;
}

export const PLAYER_HALF_WIDTH = 0.36;
export const PLAYER_HEIGHT = 1.72;
export const PLAYER_EYE_HEIGHT = 1.5;
const GRAVITY = -16.8;
const MOVE_SPEED = 5.8;
const JUMP_SPEED = 6.5;

export function vec3(x: number, y: number, z: number): Vec3 {
  return { x, y, z };
}

export function v3Add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function v3Sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function v3Scale(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

export function v3Dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function v3Cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function v3Len(a: Vec3): number {
  return Math.hypot(a.x, a.y, a.z);
}

export function v3Norm(a: Vec3): Vec3 {
  const len = v3Len(a);
  if (len < 1e-6) return { x: 0, y: 0, z: -1 };
  return { x: a.x / len, y: a.y / len, z: a.z / len };
}

export function v3Dist(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function getCameraForward(yaw: number, pitch: number): Vec3 {
  const cp = Math.cos(pitch);
  return {
    x: -Math.sin(yaw) * cp,
    y: Math.sin(pitch),
    z: -Math.cos(yaw) * cp,
  };
}

export function getCameraEye(state: SourceChamberState): Vec3 {
  return {
    x: state.playerPos.x,
    y: state.playerPos.y + PLAYER_EYE_HEIGHT,
    z: state.playerPos.z,
  };
}

function makeRoomShell(
  width: number,
  height: number,
  depth: number,
  options?: {
    floorKind?: BlockKind;
    ceilingKind?: BlockKind;
    northKind?: BlockKind;
    southKind?: BlockKind;
    eastKind?: BlockKind;
    westKind?: BlockKind;
    skipFloor?: boolean;
  }
): Block3D[] {
  const hw = width / 2;
  const hd = depth / 2;
  const t = 0.6;
  const blocks: Block3D[] = [];
  if (!options?.skipFloor) {
    blocks.push({
      id: 'floor',
      min: vec3(-hw - t, -t, -hd - t),
      max: vec3(hw + t, 0, hd + t),
      kind: options?.floorKind ?? 'metal',
    });
  }
  blocks.push(
    {
      id: 'ceiling',
      min: vec3(-hw - t, height, -hd - t),
      max: vec3(hw + t, height + t, hd + t),
      kind: options?.ceilingKind ?? 'metal',
    },
    {
      id: 'wall-north',
      min: vec3(-hw - t, -4, -hd - t),
      max: vec3(hw + t, height + t, -hd),
      kind: options?.northKind ?? 'portalable',
    },
    {
      id: 'wall-south',
      min: vec3(-hw - t, -4, hd),
      max: vec3(hw + t, height + t, hd + t),
      kind: options?.southKind ?? 'metal',
    },
    {
      id: 'wall-west',
      min: vec3(-hw - t, -4, -hd - t),
      max: vec3(-hw, height + t, hd + t),
      kind: options?.westKind ?? 'portalable',
    },
    {
      id: 'wall-east',
      min: vec3(hw, -4, -hd - t),
      max: vec3(hw + t, height + t, hd + t),
      kind: options?.eastKind ?? 'portalable',
    }
  );
  return blocks;
}

function generateSampleVmf(
  mapName: string,
  blocks: Block3D[],
  spawn: Vec3,
  exitPos: Vec3,
  cubes: Array<{ pos: Vec3 }>,
  buttons: Array<{ pos: Vec3 }>,
  faithPlates: Array<{ pos: Vec3; launchVel: Vec3 }>
): string {
  const lines: string[] = [
    `// Decompiled Source Engine .vmf from SteavenGamerYT/Portal-2-source-code/maps/${mapName}`,
    'versioninfo',
    '{',
    '  "editorversion" "400"',
    '  "editorbuild" "8419"',
    '  "mapversion" "1"',
    '  "formatversion" "100"',
    '}',
    'world',
    '{',
    '  "id" "1"',
    '  "classname" "worldspawn"',
    '  "skyname" "sky_black_nofog"',
  ];

  let id = 2;
  const toHu = (v: Vec3) => ({
    x: Math.round(v.x * 64),
    y: Math.round(-v.z * 64),
    z: Math.round(v.y * 64),
  });

  for (const b of blocks.slice(0, 12)) {
    const p1 = toHu(b.min);
    const p2 = toHu(b.max);
    const minX = Math.min(p1.x, p2.x);
    const maxX = Math.max(p1.x, p2.x);
    const minY = Math.min(p1.y, p2.y);
    const maxY = Math.max(p1.y, p2.y);
    const minZ = Math.min(p1.z, p2.z);
    const maxZ = Math.max(p1.z, p2.z);
    const mat =
      b.kind === 'portalable'
        ? 'TILE/WHITE_WALL_TILE003A'
        : b.kind === 'hazard'
        ? 'NATURE/TOXICSLIME002A'
        : b.kind === 'glass'
        ? 'GLASS/GLASSWINDOW_FROSTED'
        : 'METAL/BLACK_WALL_METAL_002A';

    lines.push('  solid', '  {', `    "id" "${id++}"`);
    lines.push(
      '    side',
      '    {',
      `      "id" "${id++}"`,
      `      "plane" "(${minX} ${minY} ${maxZ}) (${maxX} ${minY} ${maxZ}) (${maxX} ${maxY} ${maxZ})"`,
      `      "material" "${mat}"`,
      '    }',
      '    side',
      '    {',
      `      "id" "${id++}"`,
      `      "plane" "(${minX} ${maxY} ${minZ}) (${maxX} ${maxY} ${minZ}) (${maxX} ${minY} ${minZ})"`,
      `      "material" "${mat}"`,
      '    }'
    );
    lines.push('  }');
  }

  lines.push('}');

  const sHu = toHu(spawn);
  lines.push(
    'entity',
    '{',
    `  "id" "${id++}"`,
    '  "classname" "info_player_start"',
    `  "origin" "${sHu.x} ${sHu.y} ${sHu.z}"`,
    '}'
  );

  for (const c of cubes) {
    const cHu = toHu(c.pos);
    lines.push(
      'entity',
      '{',
      `  "id" "${id++}"`,
      '  "classname" "prop_weighted_cube"',
      `  "origin" "${cHu.x} ${cHu.y} ${cHu.z}"`,
      '}'
    );
  }

  for (const btn of buttons) {
    const bHu = toHu(btn.pos);
    lines.push(
      'entity',
      '{',
      `  "id" "${id++}"`,
      '  "classname" "prop_floor_button"',
      `  "origin" "${bHu.x} ${bHu.y} ${bHu.z}"`,
      '}'
    );
  }

  for (const fp of faithPlates) {
    const fHu = toHu(fp.pos);
    lines.push(
      'entity',
      '{',
      `  "id" "${id++}"`,
      '  "classname" "trigger_catapult"',
      `  "origin" "${fHu.x} ${fHu.y} ${fHu.z}"`,
      `  "launch_velocity" "${fp.launchVel.x.toFixed(1)} ${fp.launchVel.y.toFixed(1)} ${fp.launchVel.z.toFixed(1)}"`,
      '}'
    );
  }

  const eHu = toHu(exitPos);
  lines.push(
    'entity',
    '{',
    `  "id" "${id++}"`,
    '  "classname" "prop_testchamber_door"',
    `  "origin" "${eHu.x} ${eHu.y} ${eHu.z}"`,
    '}'
  );

  return lines.join('\n');
}

function buildChamber(
  cfg: Omit<SourceChamberDef, 'vmfSource'>
): SourceChamberDef {
  return {
    ...cfg,
    vmfSource: generateSampleVmf(
      cfg.vmfFile,
      cfg.blocks,
      cfg.spawn,
      cfg.exitDoor.pos,
      cfg.cubes,
      cfg.buttons,
      cfg.faithPlates
    ),
  };
}

export const SOURCE_CHAMBERS: SourceChamberDef[] = [
  buildChamber({
    id: 'sp_a1_intro1',
    vmfFile: 'sp_a1_intro1_d.vmf',
    chapter: 'Chapter 1 · Courtesy Call',
    title: '01 · Portal Calibration Vault',
    subtitle: 'Place linked Blue and Orange portals on white Aperture panels to reach the upper terrace.',
    hint: 'Left-Click (Blue) on the left white wall, Right-Click or E (Orange) on the white panel above the raised terrace, then step through!',
    spawn: vec3(0, 0.05, 5.2),
    spawnYaw: 0,
    blocks: [
      ...makeRoomShell(14, 7.6, 15, {
        floorKind: 'metal',
        northKind: 'portalable',
        westKind: 'portalable',
        eastKind: 'metal',
        southKind: 'metal',
      }),
      // Elevated exit terrace on North side (too tall to jump)
      {
        id: 'exit-terrace',
        min: vec3(-5.2, 0, -7.5),
        max: vec3(5.2, 3.0, -3.2),
        kind: 'metal',
      },
      // Offset white portal monolith for angled shots while keeping clear sightline to the Exit Door
      {
        id: 'center-pillar',
        min: vec3(2.8, 0, -0.8),
        max: vec3(5.2, 3.8, 1.2),
        kind: 'portalable',
      },
    ],
    cubes: [],
    buttons: [],
    faithPlates: [],
    fizzlers: [],
    exitDoor: {
      pos: vec3(0, 3.0, -7.35),
      normal: vec3(0, 0, 1),
      requiresButton: false,
    },
  }),

  buildChamber({
    id: 'sp_a1_intro4',
    vmfFile: 'sp_a1_intro4_d.vmf',
    chapter: 'Chapter 1 · Courtesy Call',
    title: '02 · Weighted Storage Cube',
    subtitle: 'Retrieve the Weighted Companion Cube from the upper alcove and place it on the Super Button.',
    hint: 'Portal up to the side ledge, press F to carry the Companion Cube, then drop it (F) onto the red floor button to unlock the Aperture exit.',
    spawn: vec3(0, 0.05, 5.6),
    spawnYaw: 0,
    blocks: [
      ...makeRoomShell(15, 7.8, 16, {
        floorKind: 'metal',
        northKind: 'metal',
        westKind: 'portalable',
        eastKind: 'portalable',
        southKind: 'metal',
      }),
      // Upper cube alcove on West side
      {
        id: 'cube-ledge',
        min: vec3(-7.5, 0, -3.4),
        max: vec3(-3.0, 2.8, 2.2),
        kind: 'metal',
      },
      // White portal panel behind the button
      {
        id: 'north-panel',
        min: vec3(-2.6, 0, -7.95),
        max: vec3(2.6, 5.6, -7.5),
        kind: 'metal',
      },
      // Observation glass divider
      {
        id: 'divider-glass',
        min: vec3(1.2, 0, -2.2),
        max: vec3(7.5, 3.8, -1.9),
        kind: 'glass',
      },
    ],
    cubes: [{ pos: vec3(-5.2, 3.3, -0.6) }],
    buttons: [{ pos: vec3(4.2, 0, -4.8) }],
    faithPlates: [],
    fizzlers: [],
    exitDoor: {
      pos: vec3(0, 0, -7.4),
      normal: vec3(0, 0, 1),
      requiresButton: true,
    },
  }),

  buildChamber({
    id: 'sp_a2_catapult_intro',
    vmfFile: 'sp_a2_catapult_intro_d.vmf',
    chapter: 'Chapter 2 · The Cold Boot',
    title: '03 · Aerial Faith Plate',
    subtitle: 'Launch across the toxic Aperture chasm using the Aerial Faith Plate and open the exit lock.',
    hint: 'Step onto the glowing cyan Faith Plate to soar across the acid pit, then place the Companion Cube on the floor button.',
    spawn: vec3(0, 0.05, 7.2),
    spawnYaw: 0,
    blocks: [
      ...makeRoomShell(14, 8.8, 19, {
        skipFloor: true,
        northKind: 'portalable',
        westKind: 'portalable',
        eastKind: 'portalable',
        southKind: 'metal',
      }),
      // South launch deck
      {
        id: 'south-deck',
        min: vec3(-7.4, -0.6, 2.6),
        max: vec3(7.4, 0, 9.8),
        kind: 'metal',
      },
      // Toxic goo pit floor
      {
        id: 'acid-pit',
        min: vec3(-7.4, -2.6, -3.2),
        max: vec3(7.4, -2.0, 2.6),
        kind: 'hazard',
      },
      // North landing platform
      {
        id: 'north-deck',
        min: vec3(-7.4, -0.6, -9.8),
        max: vec3(7.4, 0, -3.2),
        kind: 'metal',
      },
      // Elevated cube perch on East wall
      {
        id: 'east-perch',
        min: vec3(3.4, 0, -8.8),
        max: vec3(7.0, 2.6, -4.4),
        kind: 'metal',
      },
    ],
    cubes: [{ pos: vec3(5.1, 3.1, -6.5) }],
    buttons: [{ pos: vec3(-4.2, 0, -6.4) }],
    faithPlates: [{ pos: vec3(0, 0, 4.4), launchVel: vec3(0, 9.6, -10.8) }],
    fizzlers: [],
    exitDoor: {
      pos: vec3(0, 0, -9.35),
      normal: vec3(0, 0, 1),
      requiresButton: true,
    },
  }),

  buildChamber({
    id: 'sp_a2_pit_flings',
    vmfFile: 'sp_a2_pit_flings_d.vmf',
    chapter: 'Chapter 3 · The Return',
    title: '04 · Momentum Pit Fling',
    subtitle: 'Speedy thing goes in, speedy thing comes out. Fling across the central abyss.',
    hint: 'Fire Blue into the white pit floor below you and Orange onto the tall white wall across from the exit ledge, then drop into Blue to launch!',
    spawn: vec3(-3.8, 2.45, 6.2),
    spawnYaw: 0,
    blocks: [
      ...makeRoomShell(15, 9.4, 19, {
        skipFloor: true,
        northKind: 'metal',
        westKind: 'portalable',
        eastKind: 'portalable',
        southKind: 'portalable',
      }),
      // South starting balcony
      {
        id: 'south-balcony',
        min: vec3(-7.6, -0.6, 3.2),
        max: vec3(7.6, 2.4, 9.8),
        kind: 'metal',
      },
      // Deep white portalable fling pit floor
      {
        id: 'fling-pit-floor',
        min: vec3(-4.6, -3.4, -1.6),
        max: vec3(4.6, -2.8, 3.2),
        kind: 'portalable',
      },
      // Pit outer hazard trench
      {
        id: 'pit-hazard',
        min: vec3(-7.6, -3.5, -4.2),
        max: vec3(7.6, -3.0, -1.6),
        kind: 'hazard',
      },
      // High exit landing across the abyss
      {
        id: 'exit-ledge',
        min: vec3(-4.2, -0.6, -9.8),
        max: vec3(4.2, 3.2, -4.2),
        kind: 'metal',
      },
      // Side launcher pillar facing the exit ledge
      {
        id: 'fling-wall-mount',
        min: vec3(-7.5, 2.0, -4.0),
        max: vec3(-4.8, 7.2, 2.2),
        kind: 'portalable',
      },
    ],
    cubes: [],
    buttons: [],
    faithPlates: [{ pos: vec3(5.2, 2.4, 4.8), launchVel: vec3(-2.0, 9.8, -11.4) }],
    fizzlers: [],
    exitDoor: {
      pos: vec3(0, 3.2, -9.35),
      normal: vec3(0, 0, 1),
      requiresButton: false,
    },
  }),

  buildChamber({
    id: 'sp_a2_fizzler_intro',
    vmfFile: 'sp_a2_fizzler_intro_d.vmf',
    chapter: 'Chapter 3 · The Return',
    title: '05 · Material Emancipation Grill',
    subtitle: 'Passing through the blue Emancipation Grill clears active portals. Plan your cube route.',
    hint: 'Cross the blue fizzler to the far room, place portals on the white walls to climb up to the Companion Cube, and bring it back to the Super Button.',
    spawn: vec3(0, 0.05, 6.8),
    spawnYaw: 0,
    blocks: [
      ...makeRoomShell(14, 7.8, 17, {
        floorKind: 'metal',
        northKind: 'portalable',
        westKind: 'portalable',
        eastKind: 'portalable',
        southKind: 'metal',
      }),
      // Divider frame walls around the Fizzler doorway
      {
        id: 'fizzler-wall-left',
        min: vec3(-7.2, 0, 0.2),
        max: vec3(-2.1, 7.8, 0.8),
        kind: 'metal',
      },
      {
        id: 'fizzler-wall-right',
        min: vec3(2.1, 0, 0.2),
        max: vec3(7.2, 7.8, 0.8),
        kind: 'metal',
      },
      {
        id: 'fizzler-lintel',
        min: vec3(-2.1, 3.4, 0.2),
        max: vec3(2.1, 7.8, 0.8),
        kind: 'metal',
      },
      // High cube vault behind fizzler
      {
        id: 'far-cube-platform',
        min: vec3(-6.8, 0, -8.4),
        max: vec3(-2.0, 3.0, -3.4),
        kind: 'metal',
      },
    ],
    cubes: [{ pos: vec3(-4.4, 3.5, -5.8) }],
    buttons: [{ pos: vec3(4.2, 0, 4.4) }],
    faithPlates: [],
    fizzlers: [{ min: vec3(-2.1, 0, 0.35), max: vec3(2.1, 3.4, 0.65) }],
    exitDoor: {
      pos: vec3(0, 0, -8.35),
      normal: vec3(0, 0, 1),
      requiresButton: true,
    },
  }),

  buildChamber({
    id: 'mp_coop_start',
    vmfFile: 'mp_coop_start_d.vmf',
    chapter: 'Co-op · Calibration Course',
    title: '06 · Co-op Calibration Vault',
    subtitle: 'Combine Aerial Faith Plate flight, portal chaining, and Cube transport to finish the Source course.',
    hint: 'Use the Faith Plate or portals to grab the Companion Cube on the central spire, unlock the upper chamber door, and portal to the summit!',
    spawn: vec3(0, 0.05, 7.6),
    spawnYaw: 0,
    blocks: [
      ...makeRoomShell(16, 9.2, 19, {
        floorKind: 'metal',
        northKind: 'portalable',
        westKind: 'portalable',
        eastKind: 'portalable',
        southKind: 'portalable',
      }),
      // Central spire holding the cube
      {
        id: 'central-spire',
        min: vec3(-2.2, 0, -1.8),
        max: vec3(2.2, 3.2, 2.2),
        kind: 'portalable',
      },
      // High summit deck with the exit door
      {
        id: 'summit-deck',
        min: vec3(-5.0, 0, -9.5),
        max: vec3(5.0, 4.0, -5.2),
        kind: 'metal',
      },
      // Side catwalk
      {
        id: 'east-catwalk',
        min: vec3(4.2, 0, -4.6),
        max: vec3(8.0, 2.2, 3.2),
        kind: 'metal',
      },
    ],
    cubes: [{ pos: vec3(0, 3.7, 0.2) }],
    buttons: [{ pos: vec3(6.0, 2.2, -1.0) }],
    faithPlates: [{ pos: vec3(-5.6, 0, 4.6), launchVel: vec3(4.6, 9.6, -4.8) }],
    fizzlers: [{ min: vec3(-2.4, 0, 4.0), max: vec3(2.4, 3.2, 4.3) }],
    exitDoor: {
      pos: vec3(0, 4.0, -9.35),
      normal: vec3(0, 0, 1),
      requiresButton: true,
    },
  }),
];

/** Authentic decompiled .vmf map catalog from github.com/SteavenGamerYT/Portal-2-source-code/maps */
export const SOURCE_VMF_ARCHIVE: VmfArchiveEntry[] = [
  { filename: 'sp_a1_intro1_d.vmf', chapter: 'Chapter 1 · Courtesy Call', mode: 'Single-Player', sizeKb: 1428, playableIndex: 0, summary: 'Relaxation Vault & initial Aperture portal test' },
  { filename: 'sp_a1_intro2_d.vmf', chapter: 'Chapter 1 · Courtesy Call', mode: 'Single-Player', sizeKb: 1184, playableIndex: 0, summary: 'Portal Carousel & introductory chamber' },
  { filename: 'sp_a1_intro4_d.vmf', chapter: 'Chapter 1 · Courtesy Call', mode: 'Single-Player', sizeKb: 1690, playableIndex: 1, summary: 'Weighted Storage Cube & Heavy Duty Super Button' },
  { filename: 'sp_a1_intro6_d.vmf', chapter: 'Chapter 1 · Courtesy Call', mode: 'Single-Player', sizeKb: 1842, playableIndex: 3, summary: 'Momentum conservation vertical drop chamber' },
  { filename: 'sp_a2_laser_intro_d.vmf', chapter: 'Chapter 2 · The Cold Boot', mode: 'Single-Player', sizeKb: 1510, playableIndex: 1, summary: 'Thermal Discouragement Beam introduction' },
  { filename: 'sp_a2_catapult_intro_d.vmf', chapter: 'Chapter 2 · The Cold Boot', mode: 'Single-Player', sizeKb: 1924, playableIndex: 2, summary: 'Aerial Faith Plate chasm launch test' },
  { filename: 'sp_a2_pit_flings_d.vmf', chapter: 'Chapter 3 · The Return', mode: 'Single-Player', sizeKb: 2110, playableIndex: 3, summary: 'Vertical pit momentum fling across abyss' },
  { filename: 'sp_a2_fizzler_intro_d.vmf', chapter: 'Chapter 3 · The Return', mode: 'Single-Player', sizeKb: 1765, playableIndex: 4, summary: 'Material Emancipation Grill portal cleanser' },
  { filename: 'sp_a2_bridge_intro_d.vmf', chapter: 'Chapter 3 · The Return', mode: 'Single-Player', sizeKb: 2048, playableIndex: 4, summary: 'Hard Light Bridge projection chamber' },
  { filename: 'sp_a2_core_d.vmf', chapter: 'Chapter 5 · The Escape', mode: 'Single-Player', sizeKb: 4210, playableIndex: 5, summary: 'Central AI Chamber & GLaDOS standoff' },
  { filename: 'mp_coop_start_d.vmf', chapter: 'Co-op · Calibration', mode: 'Co-op', sizeKb: 2380, playableIndex: 5, summary: 'ATLAS & P-body calibration testing vault' },
  { filename: 'mp_coop_doors_d.vmf', chapter: 'Co-op · Team Building', mode: 'Co-op', sizeKb: 1960, playableIndex: 1, summary: 'Dual Heavy Duty Super Button gate course' },
  { filename: 'mp_coop_catapult_1_d.vmf', chapter: 'Co-op · Mass & Velocity', mode: 'Co-op', sizeKb: 2195, playableIndex: 2, summary: 'Synchronized Aerial Faith Plate trajectory course' },
  { filename: 'mp_coop_paint_bridge_d.vmf', chapter: 'Co-op · Mobility Gels', mode: 'Co-op', sizeKb: 2640, playableIndex: 3, summary: 'Repulsion & Propulsion Gel momentum track' },
];

/**
 * Real Valve Map Format (.vmf) blueprint parser.
 * Extracts solid brush planes -> 3D AABB blocks, classifies Aperture textures,
 * and spawns Source entities (info_player_start, prop_weighted_cube, prop_floor_button,
 * trigger_catapult, prop_testchamber_door).
 */
export function parseVmfBlueprint(vmfText: string, customName = 'custom_map.vmf'): SourceChamberDef {
  const HU_SCALE = 1 / 64;
  const blocks: Block3D[] = [];
  const cubes: Array<{ pos: Vec3 }> = [];
  const buttons: Array<{ pos: Vec3 }> = [];
  const faithPlates: Array<{ pos: Vec3; launchVel: Vec3 }> = [];
  const fizzlers: Array<{ min: Vec3; max: Vec3 }> = [];

  let spawn: Vec3 = vec3(0, 0.05, 4.5);
  let exitPos: Vec3 = vec3(0, 0, -6.5);
  let foundExit = false;

  // Parse solid blocks
  const solidRegex = /solid\s*\{([\s\S]*?)\n\s*\}/gi;
  let solidMatch: RegExpExecArray | null;
  let solidIdx = 0;

  while ((solidMatch = solidRegex.exec(vmfText)) !== null) {
    const body = solidMatch[1];
    const planePointRegex = /\((-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\)/g;
    let ptMatch: RegExpExecArray | null;
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;
    let count = 0;

    while ((ptMatch = planePointRegex.exec(body)) !== null) {
      const huX = parseFloat(ptMatch[1]);
      const huY = parseFloat(ptMatch[2]);
      const huZ = parseFloat(ptMatch[3]);
      // Source Z-up -> Three.js Y-up
      const wx = huX * HU_SCALE;
      const wy = huZ * HU_SCALE;
      const wz = -huY * HU_SCALE;
      if (wx < minX) minX = wx;
      if (wy < minY) minY = wy;
      if (wz < minZ) minZ = wz;
      if (wx > maxX) maxX = wx;
      if (wy > maxY) maxY = wy;
      if (wz > maxZ) maxZ = wz;
      count++;
    }

    if (count >= 3 && maxX - minX > 0.08 && maxY - minY > 0.08 && maxZ - minZ > 0.08) {
      const matMatch = /"material"\s*"([^"]+)"/i.exec(body);
      const mat = (matMatch?.[1] || '').toLowerCase();
      let kind: BlockKind = 'metal';
      if (mat.includes('white') || mat.includes('tile') || mat.includes('concrete') || mat.includes('portal')) {
        kind = 'portalable';
      } else if (mat.includes('toxic') || mat.includes('slime') || mat.includes('goo')) {
        kind = 'hazard';
      } else if (mat.includes('glass')) {
        kind = 'glass';
      }

      blocks.push({
        id: `vmf-solid-${solidIdx++}`,
        min: vec3(minX, minY, minZ),
        max: vec3(maxX, maxY, maxZ),
        kind,
      });
    }
  }

  // Parse entity blocks
  const entityRegex = /entity\s*\{([\s\S]*?)\}/gi;
  let entMatch: RegExpExecArray | null;

  while ((entMatch = entityRegex.exec(vmfText)) !== null) {
    const body = entMatch[1];
    const classMatch = /"classname"\s*"([^"]+)"/i.exec(body);
    const originMatch = /"origin"\s*"(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)"/i.exec(body);
    if (!classMatch || !originMatch) continue;

    const cls = classMatch[1].toLowerCase();
    const pos = vec3(
      parseFloat(originMatch[1]) * HU_SCALE,
      parseFloat(originMatch[3]) * HU_SCALE,
      -parseFloat(originMatch[2]) * HU_SCALE
    );

    if (cls === 'info_player_start') {
      spawn = vec3(pos.x, Math.max(0.05, pos.y), pos.z);
    } else if (cls.includes('weighted_cube') || cls.includes('cube')) {
      cubes.push({ pos: vec3(pos.x, Math.max(0.45, pos.y), pos.z) });
    } else if (cls.includes('floor_button') || cls.includes('button')) {
      buttons.push({ pos });
    } else if (cls.includes('testchamber_door') || cls.includes('exit')) {
      exitPos = pos;
      foundExit = true;
    } else if (cls.includes('catapult') || cls.includes('faith')) {
      const velMatch = /"launch_velocity"\s*"(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)"/i.exec(body);
      const launchVel = velMatch
        ? vec3(parseFloat(velMatch[1]), parseFloat(velMatch[2]), parseFloat(velMatch[3]))
        : vec3(0, 9.4, -9.5);
      faithPlates.push({ pos, launchVel });
    } else if (cls.includes('cleanser') || cls.includes('fizzler')) {
      fizzlers.push({
        min: vec3(pos.x - 1.8, pos.y, pos.z - 0.15),
        max: vec3(pos.x + 1.8, pos.y + 3.2, pos.z + 0.15),
      });
    }
  }

  // Ensure a playable enclosure exists if the pasted .vmf only specified entities or partial brushes
  const hasEnclosure = blocks.length >= 4;
  const finalBlocks = hasEnclosure
    ? blocks
    : [
        ...makeRoomShell(14, 7.6, 15, {
          floorKind: 'metal',
          northKind: 'portalable',
          westKind: 'portalable',
          eastKind: 'portalable',
          southKind: 'metal',
        }),
        ...blocks,
      ];

  return {
    id: `custom-${customName.replace(/[^a-z0-9]/gi, '_').toLowerCase()}`,
    vmfFile: customName,
    chapter: 'Custom Source .vmf Blueprint',
    title: `Custom · ${customName}`,
    subtitle: `Compiled ${finalBlocks.length} brush solids & ${cubes.length + buttons.length + faithPlates.length + (foundExit ? 1 : 0)} Source entities.`,
    hint: 'Loaded live from Valve Map Format (.vmf). Place portals on white tiles and reach the Aperture Exit Door!',
    spawn,
    spawnYaw: 0,
    blocks: finalBlocks,
    cubes,
    buttons,
    faithPlates,
    fizzlers,
    exitDoor: {
      pos: exitPos,
      normal: vec3(0, 0, 1),
      requiresButton: buttons.length > 0,
    },
    vmfSource: vmfText,
  };
}

export function createSourceChamberState(chamber: SourceChamberDef): SourceChamberState {
  return {
    chamber,
    playerPos: { ...chamber.spawn },
    playerVel: vec3(0, 0, 0),
    yaw: chamber.spawnYaw,
    pitch: 0,
    grounded: false,
    portalCooldown: 0,
    faithCooldown: 0,
    bluePortal: null,
    orangePortal: null,
    cubes: chamber.cubes.map((c, i) => ({
      id: `cube-${i}`,
      pos: { ...c.pos },
      vel: vec3(0, 0, 0),
      size: 0.78,
      carried: false,
    })),
    buttons: chamber.buttons.map((b, i) => ({
      id: `btn-${i}`,
      pos: { ...b.pos },
      radius: 1.05,
      pressed: false,
    })),
    faithPlates: chamber.faithPlates.map((fp, i) => ({
      id: `fp-${i}`,
      pos: { ...fp.pos },
      radius: 1.15,
      launchVel: { ...fp.launchVel },
    })),
    fizzlers: chamber.fizzlers.map((fz, i) => ({
      id: `fz-${i}`,
      min: { ...fz.min },
      max: { ...fz.max },
    })),
    exitDoor: {
      pos: { ...chamber.exitDoor.pos },
      normal: { ...chamber.exitDoor.normal },
      width: 2.1,
      height: 2.9,
      requiresButton: chamber.exitDoor.requiresButton,
      openAmount: chamber.exitDoor.requiresButton ? 0 : 1,
    },
    portalsFired: 0,
    teleportsCount: 0,
    elapsed: 0,
    completed: false,
    statusBanner: chamber.hint,
  };
}

/** 3D AABB slab raycast against all chamber blocks */
export function raycast3DBlocks(
  origin: Vec3,
  dir: Vec3,
  blocks: Block3D[],
  maxDist = 60
): RaycastHit3D | null {
  const d = v3Norm(dir);
  let bestHit: RaycastHit3D | null = null;

  for (const block of blocks) {
    let tmin = 0.02;
    let tmax = maxDist;
    let hitAxis: 'x' | 'y' | 'z' = 'x';
    let hitSign = 1;

    const axes: Array<'x' | 'y' | 'z'> = ['x', 'y', 'z'];
    let missed = false;

    for (const axis of axes) {
      const o = origin[axis];
      const da = d[axis];
      const bMin = block.min[axis];
      const bMax = block.max[axis];

      if (Math.abs(da) < 1e-7) {
        if (o < bMin || o > bMax) {
          missed = true;
          break;
        }
      } else {
        const inv = 1 / da;
        let t1 = (bMin - o) * inv;
        let t2 = (bMax - o) * inv;
        let sign = -1;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
          sign = 1;
        }
        if (t1 > tmin) {
          tmin = t1;
          hitAxis = axis;
          hitSign = sign;
        }
        if (t2 < tmax) {
          tmax = t2;
        }
        if (tmin > tmax) {
          missed = true;
          break;
        }
      }
    }

    if (!missed && tmin > 0.02 && (!bestHit || tmin < bestHit.t)) {
      const normal = vec3(
        hitAxis === 'x' ? hitSign : 0,
        hitAxis === 'y' ? hitSign : 0,
        hitAxis === 'z' ? hitSign : 0
      );
      bestHit = {
        t: tmin,
        point: v3Add(origin, v3Scale(d, tmin)),
        normal,
        block,
      };
    }
  }

  return bestHit;
}

function computePortalBasis(normal: Vec3, playerYaw: number): { up: Vec3; right: Vec3 } {
  if (Math.abs(normal.y) > 0.8) {
    // Floor or ceiling portal: orient "up" along camera look direction on XZ plane
    const lookX = -Math.sin(playerYaw);
    const lookZ = -Math.cos(playerYaw);
    const up = v3Norm(vec3(lookX, 0, lookZ));
    const right = v3Norm(v3Cross(up, normal));
    return { up, right };
  }
  const worldUp = vec3(0, 1, 0);
  const right = v3Norm(v3Cross(worldUp, normal));
  const up = v3Norm(v3Cross(normal, right));
  return { up, right };
}

export function fireSourcePortal(
  state: SourceChamberState,
  color: 'blue' | 'orange'
): PortalFireResult {
  const origin = getCameraEye(state);
  const dir = getCameraForward(state.yaw, state.pitch);
  const hit = raycast3DBlocks(origin, dir, state.chamber.blocks, 65);

  if (!hit) {
    return { placed: false, reason: 'No surface in range' };
  }
  if (hit.block.kind !== 'portalable') {
    return {
      placed: false,
      reason:
        hit.block.kind === 'glass'
          ? 'Portals cannot form on Aperture observation glass'
          : 'Non-portalable metallic surface — aim at white Aperture panels',
      hit,
    };
  }

  // Clamp portal slightly inward from floor/ceiling edges on vertical walls
  const pos = { ...hit.point };
  if (Math.abs(hit.normal.y) < 0.5) {
    const minY = hit.block.min.y + 1.05;
    const maxY = hit.block.max.y - 1.05;
    if (minY <= maxY) {
      pos.y = Math.max(minY, Math.min(maxY, pos.y));
    }
  }

  // Avoid overlapping the opposite portal on the same plane
  const other = color === 'blue' ? state.orangePortal : state.bluePortal;
  if (other && v3Dist(other.pos, pos) < 1.35 && v3Dot(other.normal, hit.normal) > 0.9) {
    return { placed: false, reason: 'Too close to the opposite portal', hit };
  }

  const { up, right } = computePortalBasis(hit.normal, state.yaw);
  const portal: Portal3D = {
    color,
    pos,
    normal: hit.normal,
    up,
    right,
    blockId: hit.block.id,
  };

  if (color === 'blue') {
    state.bluePortal = portal;
  } else {
    state.orangePortal = portal;
  }
  state.portalsFired++;
  return { placed: true, hit };
}

export function toggleSourceCubeCarry(state: SourceChamberState): boolean {
  // Drop if currently carrying one
  const carried = state.cubes.find((c) => c.carried);
  if (carried) {
    carried.carried = false;
    const fwd = getCameraForward(state.yaw, state.pitch);
    carried.vel = v3Add(state.playerVel, v3Scale(fwd, 2.4));
    state.statusBanner = 'Weighted Companion Cube released.';
    return false;
  }

  // Otherwise pick up nearest cube within 3.4m
  const eye = getCameraEye(state);
  const fwd = getCameraForward(state.yaw, state.pitch);
  let bestCube: Cube3D | null = null;
  let bestScore = Infinity;

  for (const cube of state.cubes) {
    const toCube = v3Sub(cube.pos, eye);
    const dist = v3Len(toCube);
    if (dist > 3.5) continue;
    const align = v3Dot(v3Norm(toCube), fwd);
    if (align < 0.35) continue;
    const score = dist - align;
    if (score < bestScore) {
      bestScore = score;
      bestCube = cube;
    }
  }

  if (bestCube) {
    bestCube.carried = true;
    bestCube.vel = vec3(0, 0, 0);
    state.statusBanner = 'Carrying Weighted Companion Cube — press F to drop on button.';
    return true;
  }
  return false;
}

function aabbOverlap(
  aMinX: number,
  aMaxX: number,
  aMinY: number,
  aMaxY: number,
  aMinZ: number,
  aMaxZ: number,
  b: Block3D
): boolean {
  return (
    aMinX < b.max.x &&
    aMaxX > b.min.x &&
    aMinY < b.max.y &&
    aMaxY > b.min.y &&
    aMinZ < b.max.z &&
    aMaxZ > b.min.z
  );
}

function tryPortalTeleport(state: SourceChamberState): boolean {
  if (!state.bluePortal || !state.orangePortal || state.portalCooldown > 0) {
    return false;
  }

  const playerCenter = vec3(
    state.playerPos.x,
    state.playerPos.y + PLAYER_HEIGHT * 0.5,
    state.playerPos.z
  );

  const pairs: Array<[Portal3D, Portal3D]> = [
    [state.bluePortal, state.orangePortal],
    [state.orangePortal, state.bluePortal],
  ];

  for (const [entry, exit] of pairs) {
    const delta = v3Sub(playerCenter, entry.pos);
    const distAlongNormal = v3Dot(delta, entry.normal);
    if (distAlongNormal < -0.55 || distAlongNormal > 0.72) continue;

    // Lateral distance inside portal ellipse
    const lateral = v3Sub(delta, v3Scale(entry.normal, distAlongNormal));
    const lateralDist = v3Len(lateral);
    if (lateralDist > 0.92) continue;

    // Only teleport if moving into the portal (or standing very close into it)
    const approachSpeed = -v3Dot(state.playerVel, entry.normal);
    if (approachSpeed < 0.25 && distAlongNormal > 0.42) continue;

    // Preserve incoming speed (awesome momentum flings!)
    const incomingSpeed = Math.max(v3Len(state.playerVel), Math.abs(approachSpeed));
    const isFloorEntry = entry.normal.y > 0.7;
    const isWallExit = Math.abs(exit.normal.y) < 0.5;
    const minExitSpeed = isFloorEntry && isWallExit ? Math.max(incomingSpeed * 1.08, 8.2) : Math.max(incomingSpeed, 4.2);

    // Position player cleanly outside exit portal
    const offset = isWallExit ? 0.88 : 1.08;
    const exitCenter = v3Add(exit.pos, v3Scale(exit.normal, offset));
    state.playerPos = vec3(
      exitCenter.x,
      exit.normal.y > 0.7 ? exit.pos.y + 0.22 : exitCenter.y - PLAYER_HEIGHT * 0.48,
      exitCenter.z
    );

    // Redirect velocity cleanly out of exit portal normal (+ slight upward lift on wall flings)
    state.playerVel = vec3(
      exit.normal.x * minExitSpeed,
      exit.normal.y * minExitSpeed + (isWallExit ? Math.min(4.2, minExitSpeed * 0.34) : 0),
      exit.normal.z * minExitSpeed
    );

    // Rotate camera yaw to face out of wall exit portals
    if (isWallExit) {
      state.yaw = Math.atan2(-exit.normal.x, -exit.normal.z);
    }

    state.grounded = false;
    state.portalCooldown = 0.38;
    state.teleportsCount++;
    return true;
  }

  return false;
}

export function stepSourcePhysics(
  state: SourceChamberState,
  input: SourceInputState,
  dtRaw: number
): SourceStepEvents {
  const dt = Math.min(Math.max(dtRaw, 0.001), 0.05);
  const events: SourceStepEvents = {
    teleported: false,
    faithLaunched: false,
    fizzled: false,
    buttonChanged: false,
    hazardReset: false,
    completedNow: false,
  };

  if (state.completed) return events;

  state.elapsed += dt;
  state.portalCooldown = Math.max(0, state.portalCooldown - dt);
  state.faithCooldown = Math.max(0, state.faithCooldown - dt);

  // Desired horizontal velocity from yaw + WASD
  const fwdX = -Math.sin(state.yaw);
  const fwdZ = -Math.cos(state.yaw);
  const rightX = Math.cos(state.yaw);
  const rightZ = -Math.sin(state.yaw);

  let wishX = fwdX * input.forward + rightX * input.strafe;
  let wishZ = fwdZ * input.forward + rightZ * input.strafe;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 1e-4) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }

  const accel = state.grounded ? 14 : 4.2;
  const targetVx = wishX * MOVE_SPEED;
  const targetVz = wishZ * MOVE_SPEED;
  state.playerVel.x += (targetVx - state.playerVel.x) * Math.min(1, accel * dt);
  state.playerVel.z += (targetVz - state.playerVel.z) * Math.min(1, accel * dt);

  if (input.jump && state.grounded) {
    state.playerVel.y = JUMP_SPEED;
    state.grounded = false;
  }

  state.playerVel.y += GRAVITY * dt;
  state.playerVel.y = Math.max(-24, state.playerVel.y);

  // Check portal entry BEFORE solid collision blocks us against the portal wall
  if (tryPortalTeleport(state)) {
    events.teleported = true;
  }

  const blocks = state.chamber.blocks;
  const hw = PLAYER_HALF_WIDTH;
  const h = PLAYER_HEIGHT;

  // Move X + resolve
  state.playerPos.x += state.playerVel.x * dt;
  for (const b of blocks) {
    if (b.kind === 'hazard') continue;
    if (
      aabbOverlap(
        state.playerPos.x - hw,
        state.playerPos.x + hw,
        state.playerPos.y + 0.05,
        state.playerPos.y + h - 0.05,
        state.playerPos.z - hw,
        state.playerPos.z + hw,
        b
      )
    ) {
      if (state.playerVel.x > 0) state.playerPos.x = b.min.x - hw;
      else if (state.playerVel.x < 0) state.playerPos.x = b.max.x + hw;
      state.playerVel.x = 0;
    }
  }

  // Move Z + resolve
  state.playerPos.z += state.playerVel.z * dt;
  for (const b of blocks) {
    if (b.kind === 'hazard') continue;
    if (
      aabbOverlap(
        state.playerPos.x - hw,
        state.playerPos.x + hw,
        state.playerPos.y + 0.05,
        state.playerPos.y + h - 0.05,
        state.playerPos.z - hw,
        state.playerPos.z + hw,
        b
      )
    ) {
      if (state.playerVel.z > 0) state.playerPos.z = b.min.z - hw;
      else if (state.playerVel.z < 0) state.playerPos.z = b.max.z + hw;
      state.playerVel.z = 0;
    }
  }

  // Move Y + resolve
  state.grounded = false;
  state.playerPos.y += state.playerVel.y * dt;
  for (const b of blocks) {
    if (b.kind === 'hazard') {
      if (
        aabbOverlap(
          state.playerPos.x - hw,
          state.playerPos.x + hw,
          state.playerPos.y,
          state.playerPos.y + h,
          state.playerPos.z - hw,
          state.playerPos.z + hw,
          b
        )
      ) {
        // Toxic goo reset to spawn
        state.playerPos = { ...state.chamber.spawn };
        state.playerVel = vec3(0, 0, 0);
        state.yaw = state.chamber.spawnYaw;
        state.pitch = 0;
        events.hazardReset = true;
        state.statusBanner = 'Aperture Safety Protocol: Recovered from toxic goo.';
        return events;
      }
      continue;
    }

    if (
      aabbOverlap(
        state.playerPos.x - hw,
        state.playerPos.x + hw,
        state.playerPos.y,
        state.playerPos.y + h,
        state.playerPos.z - hw,
        state.playerPos.z + hw,
        b
      )
    ) {
      if (state.playerVel.y <= 0) {
        state.playerPos.y = b.max.y;
        state.grounded = true;
      } else {
        state.playerPos.y = b.min.y - h;
      }
      state.playerVel.y = 0;
    }
  }

  // Out-of-bounds safety rescue
  if (state.playerPos.y < -12) {
    state.playerPos = { ...state.chamber.spawn };
    state.playerVel = vec3(0, 0, 0);
    events.hazardReset = true;
  }

  // Secondary portal check after step (catches floor portals cleanly)
  if (!events.teleported && tryPortalTeleport(state)) {
    events.teleported = true;
  }

  // Aerial Faith Plates
  if (state.faithCooldown <= 0) {
    for (const fp of state.faithPlates) {
      const dx = state.playerPos.x - fp.pos.x;
      const dz = state.playerPos.z - fp.pos.z;
      const dy = Math.abs(state.playerPos.y - fp.pos.y);
      if (Math.hypot(dx, dz) < fp.radius && dy < 0.75) {
        state.playerVel = { ...fp.launchVel };
        state.grounded = false;
        state.faithCooldown = 0.65;
        events.faithLaunched = true;
        state.statusBanner = 'Aerial Faith Plate engaged!';
        break;
      }
    }
  }

  // Material Emancipation Grills (Fizzlers)
  for (const fz of state.fizzlers) {
    if (
      state.playerPos.x + hw > fz.min.x &&
      state.playerPos.x - hw < fz.max.x &&
      state.playerPos.y + h > fz.min.y &&
      state.playerPos.y < fz.max.y &&
      state.playerPos.z + hw > fz.min.z &&
      state.playerPos.z - hw < fz.max.z
    ) {
      if (state.bluePortal || state.orangePortal) {
        state.bluePortal = null;
        state.orangePortal = null;
        events.fizzled = true;
        state.statusBanner = 'Material Emancipation Grill cleared active portals.';
      }
    }
  }

  // Update Weighted Companion Cubes
  const eye = getCameraEye(state);
  const fwd = getCameraForward(state.yaw, state.pitch);
  for (const cube of state.cubes) {
    const ch = cube.size * 0.5;
    if (cube.carried) {
      const target = v3Add(eye, v3Scale(fwd, 1.85));
      target.y = Math.max(ch + 0.05, target.y - 0.12);
      cube.pos.x += (target.x - cube.pos.x) * Math.min(1, 16 * dt);
      cube.pos.y += (target.y - cube.pos.y) * Math.min(1, 16 * dt);
      cube.pos.z += (target.z - cube.pos.z) * Math.min(1, 16 * dt);
      cube.vel = vec3(0, 0, 0);
      continue;
    }

    cube.vel.y += GRAVITY * dt;
    cube.vel.x *= Math.max(0, 1 - 5.5 * dt);
    cube.vel.z *= Math.max(0, 1 - 5.5 * dt);

    cube.pos.x += cube.vel.x * dt;
    cube.pos.z += cube.vel.z * dt;
    cube.pos.y += cube.vel.y * dt;

    for (const b of blocks) {
      if (b.kind === 'hazard') {
        if (
          aabbOverlap(
            cube.pos.x - ch,
            cube.pos.x + ch,
            cube.pos.y - ch,
            cube.pos.y + ch,
            cube.pos.z - ch,
            cube.pos.z + ch,
            b
          )
        ) {
          // Respawn cube at its original chamber drop point
          const idx = parseInt(cube.id.replace('cube-', ''), 10) || 0;
          const orig = state.chamber.cubes[idx]?.pos ?? state.chamber.spawn;
          cube.pos = { ...orig };
          cube.vel = vec3(0, 0, 0);
        }
        continue;
      }

      if (
        aabbOverlap(
          cube.pos.x - ch,
          cube.pos.x + ch,
          cube.pos.y - ch,
          cube.pos.y + ch,
          cube.pos.z - ch,
          cube.pos.z + ch,
          b
        )
      ) {
        if (cube.vel.y <= 0 && cube.pos.y - ch < b.max.y && cube.pos.y > b.max.y - 0.4) {
          cube.pos.y = b.max.y + ch;
          cube.vel.y = 0;
        } else {
          cube.vel.x = 0;
          cube.vel.z = 0;
        }
      }
    }
  }

  // Check Heavy Duty Super-Colliding Super Buttons
  let allButtonsPressed = state.buttons.length > 0;
  for (const btn of state.buttons) {
    const playerOn =
      Math.hypot(state.playerPos.x - btn.pos.x, state.playerPos.z - btn.pos.z) < btn.radius &&
      Math.abs(state.playerPos.y - btn.pos.y) < 0.65;
    const cubeOn = state.cubes.some(
      (c) =>
        !c.carried &&
        Math.hypot(c.pos.x - btn.pos.x, c.pos.z - btn.pos.z) < btn.radius + 0.15 &&
        Math.abs(c.pos.y - c.size * 0.5 - btn.pos.y) < 0.7
    );
    const nextPressed = playerOn || cubeOn;
    if (nextPressed !== btn.pressed) {
      btn.pressed = nextPressed;
      events.buttonChanged = true;
      state.statusBanner = nextPressed
        ? 'Super Button activated — Aperture Exit Door unlocked!'
        : 'Super Button released — Exit Door closing.';
    }
    if (!btn.pressed) allButtonsPressed = false;
  }

  // Animate Exit Door
  const shouldOpen = !state.exitDoor.requiresButton || allButtonsPressed;
  const targetOpen = shouldOpen ? 1 : 0;
  state.exitDoor.openAmount += (targetOpen - state.exitDoor.openAmount) * Math.min(1, 6 * dt);

  // Check Exit Door reach
  if (state.exitDoor.openAmount > 0.72) {
    const dx = Math.abs(state.playerPos.x - state.exitDoor.pos.x);
    const dz = Math.abs(state.playerPos.z - state.exitDoor.pos.z);
    const dy = Math.abs(state.playerPos.y - state.exitDoor.pos.y);
    if (dx < 1.35 && dz < 1.35 && dy < 1.3) {
      state.completed = true;
      events.completedNow = true;
      state.statusBanner = `Chamber Cleared (${state.chamber.vmfFile})!`;
    }
  }

  return events;
}
