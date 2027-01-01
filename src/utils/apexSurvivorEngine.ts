export type EnemyArchetype = 'swarmer' | 'sniper' | 'juggernaut' | 'boss';

export type UpgradeId =
  | 'twin-blaster'
  | 'orbit-blades'
  | 'chain-arc'
  | 'nova-pulse'
  | 'overclock'
  | 'thruster-magnet'
  | 'hull-plating';

export interface SurvivorUpgradeDef {
  id: UpgradeId;
  name: string;
  tag: string;
  description: string;
  accent: string;
  maxRank: number;
}

export const SURVIVOR_UPGRADES: readonly SurvivorUpgradeDef[] = [
  {
    id: 'twin-blaster',
    name: 'Split Plasma',
    tag: 'WEAPON',
    description: '+1 extra plasma bolt per volley and +18% bolt damage.',
    accent: '#ff6a00',
    maxRank: 5,
  },
  {
    id: 'orbit-blades',
    name: 'Orbital Saw Blades',
    tag: 'WEAPON',
    description: 'Summons spinning plasma saws that shred enemies on contact.',
    accent: '#38bdf8',
    maxRank: 5,
  },
  {
    id: 'chain-arc',
    name: 'Volt Chain Arc',
    tag: 'WEAPON',
    description: 'Periodic lightning bolt that leaps across nearby hostiles.',
    accent: '#a855f7',
    maxRank: 5,
  },
  {
    id: 'nova-pulse',
    name: 'Solar Nova Ring',
    tag: 'WEAPON',
    description: 'Emits an expanding shockwave ring that knocks back swarms.',
    accent: '#facc15',
    maxRank: 5,
  },
  {
    id: 'overclock',
    name: 'Turbo Overclock',
    tag: 'STAT',
    description: '+18% fire rate and faster dash recharge.',
    accent: '#fb7185',
    maxRank: 5,
  },
  {
    id: 'thruster-magnet',
    name: 'Magnet Thrusters',
    tag: 'UTILITY',
    description: '+14% move speed and +45% XP shard magnet pull radius.',
    accent: '#34d399',
    maxRank: 4,
  },
  {
    id: 'hull-plating',
    name: 'Nano Hull Repair',
    tag: 'DEFENSE',
    description: 'Restore +35 HP immediately and increase Max HP by +25.',
    accent: '#22d3ee',
    maxRank: 5,
  },
];

export interface SurvivorLoadout {
  ranks: Record<UpgradeId, number>;
  maxHp: number;
  hp: number;
  moveSpeed: number;
  magnetRadius: number;
  fireInterval: number;
  boltCount: number;
  boltDamage: number;
  dashCooldown: number;
  bladeCount: number;
  bladeDamage: number;
  arcTargets: number;
  arcDamage: number;
  novaRadius: number;
  novaDamage: number;
}

export function createInitialLoadout(): SurvivorLoadout {
  return {
    ranks: {
      'twin-blaster': 1,
      'orbit-blades': 0,
      'chain-arc': 0,
      'nova-pulse': 0,
      overclock: 0,
      'thruster-magnet': 0,
      'hull-plating': 0,
    },
    maxHp: 100,
    hp: 100,
    moveSpeed: 235,
    magnetRadius: 96,
    fireInterval: 0.42,
    boltCount: 1,
    boltDamage: 24,
    dashCooldown: 2.3,
    bladeCount: 0,
    bladeDamage: 20,
    arcTargets: 0,
    arcDamage: 32,
    novaRadius: 0,
    novaDamage: 38,
  };
}

export function xpRequiredForRunLevel(level: number): number {
  const safe = Math.max(1, Math.floor(level));
  return Math.round(32 + (safe - 1) * 22 + Math.pow(safe - 1, 1.35) * 9);
}

export function applySurvivorUpgrade(loadout: SurvivorLoadout, id: UpgradeId): SurvivorLoadout {
  const def = SURVIVOR_UPGRADES.find((u) => u.id === id);
  if (!def) return loadout;
  const currentRank = loadout.ranks[id] ?? 0;
  if (currentRank >= def.maxRank) return loadout;

  const nextRank = currentRank + 1;
  const next: SurvivorLoadout = {
    ...loadout,
    ranks: { ...loadout.ranks, [id]: nextRank },
  };

  switch (id) {
    case 'twin-blaster':
      next.boltCount = Math.min(6, 1 + (nextRank - 1));
      next.boltDamage = Math.round(24 * (1 + (nextRank - 1) * 0.2));
      break;
    case 'orbit-blades':
      next.bladeCount = Math.min(6, 1 + nextRank);
      next.bladeDamage = Math.round(22 + nextRank * 9);
      break;
    case 'chain-arc':
      next.arcTargets = Math.min(7, 2 + nextRank);
      next.arcDamage = Math.round(34 + nextRank * 14);
      break;
    case 'nova-pulse':
      next.novaRadius = Math.min(240, 115 + nextRank * 24);
      next.novaDamage = Math.round(36 + nextRank * 16);
      break;
    case 'overclock':
      next.fireInterval = Math.max(0.16, Number((0.42 * Math.pow(0.85, nextRank)).toFixed(3)));
      next.dashCooldown = Math.max(1.05, Number((2.3 * Math.pow(0.88, nextRank)).toFixed(2)));
      break;
    case 'thruster-magnet':
      next.moveSpeed = Math.round(235 * (1 + nextRank * 0.12));
      next.magnetRadius = Math.round(96 + nextRank * 42);
      break;
    case 'hull-plating':
      next.maxHp = loadout.maxHp + 25;
      next.hp = Math.min(next.maxHp, loadout.hp + 35);
      break;
  }

  return next;
}

export function rollUpgradeChoices(
  loadout: SurvivorLoadout,
  count = 3,
  rng: () => number = Math.random
): SurvivorUpgradeDef[] {
  const pool = SURVIVOR_UPGRADES.filter((u) => (loadout.ranks[u.id] ?? 0) < u.maxRank);
  if (pool.length <= count) return [...pool];
  const copy = [...pool];
  const picks: SurvivorUpgradeDef[] = [];
  while (picks.length < count && copy.length > 0) {
    const idx = Math.floor(rng() * copy.length);
    picks.push(copy.splice(idx, 1)[0]);
  }
  return picks;
}

export interface WaveDifficultyProfile {
  wave: number;
  spawnIntervalSec: number;
  maxActiveEnemies: number;
  hpMultiplier: number;
  speedMultiplier: number;
  archetypeWeights: Record<Exclude<EnemyArchetype, 'boss'>, number>;
}

export function computeWaveDifficulty(elapsedSeconds: number): WaveDifficultyProfile {
  const safeTime = Math.max(0, elapsedSeconds);
  const wave = Math.floor(safeTime / 20) + 1;
  const ramp = Math.min(1, safeTime / 240);

  // Keep opening 12s welcoming, then ramp spawn rate, speed, and enemy variety
  const spawnIntervalSec =
    safeTime < 12
      ? Math.max(0.95, 1.35 - safeTime * 0.03)
      : Math.max(0.28, Number((1.05 - ramp * 0.72).toFixed(3)));

  const maxActiveEnemies = Math.min(62, Math.round(10 + wave * 4.5));
  const hpMultiplier = Number((1 + (wave - 1) * 0.24).toFixed(2));
  const speedMultiplier = Number((1 + Math.min(0.55, (wave - 1) * 0.06)).toFixed(2));

  const sniperWeight = wave >= 2 ? Math.min(0.32, 0.14 + (wave - 2) * 0.04) : 0;
  const juggernautWeight = wave >= 3 ? Math.min(0.24, 0.1 + (wave - 3) * 0.035) : 0;
  const swarmerWeight = Math.max(0.42, Number((1 - sniperWeight - juggernautWeight).toFixed(3)));

  return {
    wave,
    spawnIntervalSec,
    maxActiveEnemies,
    hpMultiplier,
    speedMultiplier,
    archetypeWeights: {
      swarmer: swarmerWeight,
      sniper: Number(sniperWeight.toFixed(3)),
      juggernaut: Number(juggernautWeight.toFixed(3)),
    },
  };
}

export function pickEnemyArchetype(
  profile: WaveDifficultyProfile,
  roll: number
): Exclude<EnemyArchetype, 'boss'> {
  const r = Math.max(0, Math.min(0.999999, roll));
  if (r < profile.archetypeWeights.swarmer) return 'swarmer';
  if (r < profile.archetypeWeights.swarmer + profile.archetypeWeights.sniper) return 'sniper';
  return 'juggernaut';
}

export interface EnemyBaseStats {
  radius: number;
  hp: number;
  speed: number;
  contactDamage: number;
  xpValue: number;
  scoreValue: number;
  color: string;
}

export function getEnemyStats(
  archetype: EnemyArchetype,
  profile: WaveDifficultyProfile
): EnemyBaseStats {
  switch (archetype) {
    case 'swarmer':
      return {
        radius: 13,
        hp: Math.round(28 * profile.hpMultiplier),
        speed: Math.round(122 * profile.speedMultiplier),
        contactDamage: 10,
        xpValue: 10,
        scoreValue: 25,
        color: '#f43f5e',
      };
    case 'sniper':
      return {
        radius: 15,
        hp: Math.round(42 * profile.hpMultiplier),
        speed: Math.round(98 * profile.speedMultiplier),
        contactDamage: 12,
        xpValue: 18,
        scoreValue: 45,
        color: '#a855f7',
      };
    case 'juggernaut':
      return {
        radius: 21,
        hp: Math.round(105 * profile.hpMultiplier),
        speed: Math.round(76 * profile.speedMultiplier),
        contactDamage: 18,
        xpValue: 30,
        scoreValue: 85,
        color: '#f59e0b',
      };
    case 'boss':
      return {
        radius: 34,
        hp: Math.round(460 * profile.hpMultiplier),
        speed: Math.round(88 * profile.speedMultiplier),
        contactDamage: 24,
        xpValue: 120,
        scoreValue: 400,
        color: '#ff2229',
      };
  }
}

export function computeSurvivorScore(kills: number, elapsedSeconds: number, level: number): number {
  const safeKills = Math.max(0, Math.floor(kills));
  const safeTime = Math.max(0, Math.floor(elapsedSeconds));
  const safeLevel = Math.max(1, Math.floor(level));
  return safeKills * 20 + safeTime * 3 + (safeLevel - 1) * 50;
}
