export type TowerTypeId = 'pulse' | 'cryo' | 'rail' | 'tesla';

export interface TowerBlueprint {
  id: TowerTypeId;
  hotkey: '1' | '2' | '3' | '4';
  name: string;
  role: string;
  cost: number;
  range: number; // in grid tile units
  damage: number;
  fireRate: number; // shots per second
  slowFactor?: number; // 0.55 means 45% slow
  slowDurationSec?: number;
  chainCount?: number;
  color: string;
  accent: string;
}

export const TOWER_BLUEPRINTS: readonly TowerBlueprint[] = [
  {
    id: 'pulse',
    hotkey: '1',
    name: 'Pulse Cannon',
    role: 'Rapid Single-Target',
    cost: 60,
    range: 2.75,
    damage: 22,
    fireRate: 2.6,
    color: '#ff6a00',
    accent: '#ffb347',
  },
  {
    id: 'cryo',
    hotkey: '2',
    name: 'Cryo Emitter',
    role: 'Frost Slow AoE',
    cost: 85,
    range: 2.35,
    damage: 14,
    fireRate: 1.15,
    slowFactor: 0.52,
    slowDurationSec: 2.2,
    color: '#38bdf8',
    accent: '#bae6fd',
  },
  {
    id: 'rail',
    hotkey: '3',
    name: 'Rail Sniper',
    role: 'Long-Range Piercer',
    cost: 120,
    range: 4.4,
    damage: 92,
    fireRate: 0.65,
    color: '#facc15',
    accent: '#fef08a',
  },
  {
    id: 'tesla',
    hotkey: '4',
    name: 'Tesla Arc',
    role: 'Chain Crowd Control',
    cost: 135,
    range: 2.65,
    damage: 34,
    fireRate: 1.25,
    chainCount: 3,
    color: '#a855f7',
    accent: '#e9d5ff',
  },
];

export const TD_COLS = 14;
export const TD_ROWS = 9;
export const TD_MAX_WAVES = 15;
export const TD_STARTING_SCRAP = 160;
export const TD_STARTING_LIVES = 20;

/** Grid tile waypoints forming a winding S-curve tactical road */
export const TD_PATH_WAYPOINTS: readonly [number, number][] = [
  [0, 1],
  [3, 1],
  [3, 7],
  [7, 7],
  [7, 2],
  [10, 2],
  [10, 6],
  [13, 6],
];

export function buildPathTiles(
  waypoints: readonly [number, number][] = TD_PATH_WAYPOINTS
): Set<string> {
  const tiles = new Set<string>();
  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const [x0, y0] = waypoints[i];
    const [x1, y1] = waypoints[i + 1];
    const dx = Math.sign(x1 - x0);
    const dy = Math.sign(y1 - y0);
    let x = x0;
    let y = y0;
    tiles.add(`${x},${y}`);
    while (x !== x1 || y !== y1) {
      x += dx;
      y += dy;
      tiles.add(`${x},${y}`);
    }
  }
  return tiles;
}

export const TD_PATH_TILE_SET = buildPathTiles(TD_PATH_WAYPOINTS);

export function canBuildOnTile(col: number, row: number): boolean {
  if (col < 0 || col >= TD_COLS || row < 0 || row >= TD_ROWS) return false;
  return !TD_PATH_TILE_SET.has(`${col},${row}`);
}

export function getTowerBlueprint(id: TowerTypeId): TowerBlueprint {
  return TOWER_BLUEPRINTS.find((b) => b.id === id) ?? TOWER_BLUEPRINTS[0];
}

export function getTowerUpgradeCost(id: TowerTypeId, currentLevel: number): number | null {
  if (currentLevel >= 3) return null;
  const bp = getTowerBlueprint(id);
  return Math.round(bp.cost * (currentLevel === 1 ? 0.85 : 1.45));
}

export function getTowerEffectiveStats(id: TowerTypeId, level: number): {
  damage: number;
  range: number;
  fireRate: number;
  chainCount: number;
} {
  const bp = getTowerBlueprint(id);
  const safeLevel = Math.max(1, Math.min(3, Math.floor(level)));
  const dmgMult = safeLevel === 1 ? 1 : safeLevel === 2 ? 1.65 : 2.55;
  const rangeBonus = (safeLevel - 1) * 0.4;
  const rateMult = safeLevel === 1 ? 1 : safeLevel === 2 ? 1.15 : 1.32;
  return {
    damage: Math.round(bp.damage * dmgMult),
    range: Number((bp.range + rangeBonus).toFixed(2)),
    fireRate: Number((bp.fireRate * rateMult).toFixed(2)),
    chainCount: bp.chainCount ? bp.chainCount + (safeLevel - 1) : 0,
  };
}

export function getTowerSellRefund(totalInvested: number): number {
  return Math.max(10, Math.round(Math.max(0, totalInvested) * 0.75));
}

export type TdEnemyKind = 'scout' | 'trooper' | 'tank' | 'boss';

export interface TdWaveSpawnSpec {
  kind: TdEnemyKind;
  hp: number;
  speed: number; // grid tiles per second
  reward: number;
  damageToBase: number;
  radius: number;
  color: string;
}

export function buildWaveEnemyQueue(wave: number): TdWaveSpawnSpec[] {
  const w = Math.max(1, Math.floor(wave));
  const hpScale = Math.pow(1.24, w - 1);
  const queue: TdWaveSpawnSpec[] = [];

  const makeSpec = (kind: TdEnemyKind): TdWaveSpawnSpec => {
    switch (kind) {
      case 'scout':
        return {
          kind,
          hp: Math.round(42 * hpScale),
          speed: 2.35 + Math.min(0.8, w * 0.04),
          reward: 12 + Math.floor(w * 0.8),
          damageToBase: 1,
          radius: 0.24,
          color: '#34d399',
        };
      case 'trooper':
        return {
          kind,
          hp: Math.round(78 * hpScale),
          speed: 1.55 + Math.min(0.45, w * 0.03),
          reward: 16 + Math.floor(w * 1.1),
          damageToBase: 1,
          radius: 0.29,
          color: '#fb7185',
        };
      case 'tank':
        return {
          kind,
          hp: Math.round(195 * hpScale),
          speed: 0.98 + Math.min(0.25, w * 0.02),
          reward: 28 + Math.floor(w * 1.6),
          damageToBase: 2,
          radius: 0.35,
          color: '#f59e0b',
        };
      case 'boss':
        return {
          kind,
          hp: Math.round(720 * hpScale),
          speed: 0.82 + Math.min(0.18, w * 0.015),
          reward: 110 + w * 8,
          damageToBase: 5,
          radius: 0.43,
          color: '#ff2229',
        };
    }
  };

  const count = 6 + w * 2;
  for (let i = 0; i < count; i += 1) {
    if (w >= 4 && i % 5 === 4) {
      queue.push(makeSpec('tank'));
    } else if (w >= 2 && i % 3 === 1) {
      queue.push(makeSpec('scout'));
    } else {
      queue.push(makeSpec('trooper'));
    }
  }

  if (w % 5 === 0) {
    queue.push(makeSpec('boss'));
  }

  return queue;
}

export function computeWaveClearBonus(wave: number): number {
  return 35 + Math.max(1, Math.floor(wave)) * 12;
}

export interface TargetCandidate {
  id: number;
  x: number;
  y: number;
  progress: number;
  hp: number;
}

/** Picks the enemy furthest along the path within tower range ("First" targeting). */
export function selectFirstTargetInRange(
  towerX: number,
  towerY: number,
  range: number,
  enemies: readonly TargetCandidate[]
): TargetCandidate | null {
  const r2 = range * range;
  let best: TargetCandidate | null = null;
  for (const e of enemies) {
    if (e.hp <= 0) continue;
    const dx = e.x - towerX;
    const dy = e.y - towerY;
    if (dx * dx + dy * dy <= r2) {
      if (!best || e.progress > best.progress) {
        best = e;
      }
    }
  }
  return best;
}
