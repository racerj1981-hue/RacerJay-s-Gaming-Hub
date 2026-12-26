import { computeLevelFromXp, getXpRequiredForLevel } from './storage';

export interface RankTier {
  title: string;
  minLevel: number;
  accentFrom: string;
  accentTo: string;
  crestColor: string;
}

export const HUB_RANK_TIERS: RankTier[] = [
  {
    title: 'Rookie Driver',
    minLevel: 1,
    accentFrom: '#c2410c',
    accentTo: '#fdba74',
    crestColor: '#fb923c',
  },
  {
    title: 'Street Runner',
    minLevel: 2,
    accentFrom: '#ea580c',
    accentTo: '#fcd34d',
    crestColor: '#f59e0b',
  },
  {
    title: 'Drift Specialist',
    minLevel: 3,
    accentFrom: '#059669',
    accentTo: '#6ee7b7',
    crestColor: '#34d399',
  },
  {
    title: 'Track Specialist',
    minLevel: 4,
    accentFrom: '#0284c7',
    accentTo: '#38bdf8',
    crestColor: '#22d3ee',
  },
  {
    title: 'Apex Contender',
    minLevel: 6,
    accentFrom: '#d97706',
    accentTo: '#fde047',
    crestColor: '#fbbf24',
  },
  {
    title: 'Turbo Ace',
    minLevel: 8,
    accentFrom: '#7c3aed',
    accentTo: '#c4b5fd',
    crestColor: '#a78bfa',
  },
  {
    title: 'Pro Circuit Driver',
    minLevel: 10,
    accentFrom: '#dc2626',
    accentTo: '#fb923c',
    crestColor: '#f43f5e',
  },
  {
    title: 'Velocity Master',
    minLevel: 13,
    accentFrom: '#2563eb',
    accentTo: '#93c5fd',
    crestColor: '#60a5fa',
  },
  {
    title: 'Grand Prix Legend',
    minLevel: 15,
    accentFrom: '#f59e0b',
    accentTo: '#fef08a',
    crestColor: '#fde047',
  },
  {
    title: 'Hypernova Champion',
    minLevel: 20,
    accentFrom: '#db2777',
    accentTo: '#f9a8d4',
    crestColor: '#f472b6',
  },
  {
    title: 'Obsidian Overlord',
    minLevel: 28,
    accentFrom: '#b91c1c',
    accentTo: '#fcd34d',
    crestColor: '#f87171',
  },
  {
    title: 'Immortal Apex',
    minLevel: 40,
    accentFrom: '#06b6d4',
    accentTo: '#fef08a',
    crestColor: '#67e8f9',
  },
];

export function getRankTier(level: number): RankTier {
  const safeLevel = Math.max(1, Math.floor(level));
  let matched = HUB_RANK_TIERS[0];
  for (const tier of HUB_RANK_TIERS) {
    if (safeLevel >= tier.minLevel) {
      matched = tier;
    }
  }
  return matched;
}

export function getRankTitle(level: number): string {
  return getRankTier(level).title;
}

export function getNextRankTier(level: number): RankTier | null {
  const safeLevel = Math.max(1, Math.floor(level));
  for (const tier of HUB_RANK_TIERS) {
    if (tier.minLevel > safeLevel) {
      return tier;
    }
  }
  return null;
}

/**
 * Returns the cumulative total XP required to reach `level` (Level 1 = 0 XP).
 */
export function getTotalXpForLevel(level: number): number {
  const target = Math.max(1, Math.floor(level));
  let total = 0;
  for (let l = 1; l < target; l += 1) {
    total += getXpRequiredForLevel(l);
  }
  return total;
}

/**
 * Formats a concise level span label for a division tier (e.g. "Lvl 1", "Lvl 4–5", "Lvl 40+").
 */
export function getTierLevelRangeLabel(tierIndex: number): string {
  const clampedIdx = Math.max(0, Math.min(HUB_RANK_TIERS.length - 1, Math.floor(tierIndex)));
  const tier = HUB_RANK_TIERS[clampedIdx];
  const next = HUB_RANK_TIERS[clampedIdx + 1];
  if (!next) {
    return `Lvl ${tier.minLevel}+`;
  }
  const maxLevel = next.minLevel - 1;
  return maxLevel <= tier.minLevel ? `Lvl ${tier.minLevel}` : `Lvl ${tier.minLevel}–${maxLevel}`;
}

export interface TierProgressSummary {
  tier: RankTier;
  index: number;
  status: 'cleared' | 'active' | 'locked';
  levelRangeLabel: string;
  unlockTotalXp: number;
  xpRemaining: number;
}

/**
 * Computes deterministic unlock status, level range, and XP targets for any of the 12 tiers.
 */
export function getTierProgressSummary(
  tierIndex: number,
  currentXp: number
): TierProgressSummary {
  const clampedIdx = Math.max(0, Math.min(HUB_RANK_TIERS.length - 1, Math.floor(tierIndex)));
  const safeXp = Math.max(0, Math.floor(currentXp));
  const lvl = computeLevelFromXp(safeXp);
  const currentTier = getRankTier(lvl.level);
  const activeIdx = Math.max(
    0,
    HUB_RANK_TIERS.findIndex((t) => t.title === currentTier.title)
  );
  const tier = HUB_RANK_TIERS[clampedIdx];
  const unlockTotalXp = getTotalXpForLevel(tier.minLevel);
  const status: TierProgressSummary['status'] =
    clampedIdx < activeIdx ? 'cleared' : clampedIdx === activeIdx ? 'active' : 'locked';

  return {
    tier,
    index: clampedIdx,
    status,
    levelRangeLabel: getTierLevelRangeLabel(clampedIdx),
    unlockTotalXp,
    xpRemaining: Math.max(0, unlockTotalXp - safeXp),
  };
}

export interface LevelUpEvent {
  prevLevel: number;
  newLevel: number;
  levelsGained: number;
  prevRankTitle: string;
  newRankTitle: string;
  promotedRankTier: boolean;
  rankTier: RankTier;
  nextTier: RankTier | null;
  totalXp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
  source: string;
  timestamp: number;
}

/**
 * Pure detector for hub rank / level-up events whenever player XP increases.
 */
export function detectRankUpEvent(
  prevXp: number,
  nextXp: number,
  source: string,
  now = Date.now()
): LevelUpEvent | null {
  const safePrev = Math.max(0, Math.floor(prevXp));
  const safeNext = Math.max(safePrev, Math.floor(nextXp));
  const prevInfo = computeLevelFromXp(safePrev);
  const nextInfo = computeLevelFromXp(safeNext);

  if (nextInfo.level <= prevInfo.level) {
    return null;
  }

  const prevTier = getRankTier(prevInfo.level);
  const nextRankTier = getRankTier(nextInfo.level);

  return {
    prevLevel: prevInfo.level,
    newLevel: nextInfo.level,
    levelsGained: nextInfo.level - prevInfo.level,
    prevRankTitle: prevTier.title,
    newRankTitle: nextRankTier.title,
    promotedRankTier: nextRankTier.title !== prevTier.title,
    rankTier: nextRankTier,
    nextTier: getNextRankTier(nextInfo.level),
    totalXp: safeNext,
    currentLevelXp: nextInfo.currentLevelXp,
    nextLevelXp: nextInfo.nextLevelXp,
    progressPercent: nextInfo.progressPercent,
    source: source.trim() || 'Hub Activity',
    timestamp: now,
  };
}

export type ConfettiShape = 'ribbon' | 'rect' | 'diamond' | 'spark';

export interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  color: string;
  shape: ConfettiShape;
  rotation: number;
  vr: number;
  flip: number;
  flipSpeed: number;
  swayPhase: number;
  swaySpeed: number;
  age: number;
  maxAge: number;
  opacity: number;
}

const CONFETTI_PALETTE = [
  '#ff2229',
  '#ff5a00',
  '#ff8a2b',
  '#fbbf24',
  '#fde047',
  '#ffffff',
  '#38bdf8',
];

const CONFETTI_SHAPES: ConfettiShape[] = ['ribbon', 'rect', 'diamond', 'spark'];

/**
 * Generates dual-cannon + crown confetti burst particles with deterministic RNG support.
 */
export function createConfettiBurst(
  count: number,
  viewportWidth: number,
  viewportHeight: number,
  originMode: 'cannons' | 'crown' = 'cannons',
  rng: () => number = Math.random
): ConfettiParticle[] {
  const safeCount = Math.max(0, Math.min(240, Math.floor(count)));
  const w = Math.max(320, viewportWidth);
  const h = Math.max(320, viewportHeight);
  const particles: ConfettiParticle[] = [];

  for (let i = 0; i < safeCount; i++) {
    const color = CONFETTI_PALETTE[Math.floor(rng() * CONFETTI_PALETTE.length) % CONFETTI_PALETTE.length];
    const shape = CONFETTI_SHAPES[Math.floor(rng() * CONFETTI_SHAPES.length) % CONFETTI_SHAPES.length];

    let x: number;
    let y: number;
    let vx: number;
    let vy: number;

    if (originMode === 'cannons') {
      const fromLeft = i % 2 === 0;
      const spreadAngle = fromLeft
        ? (-Math.PI * 0.42) + rng() * (Math.PI * 0.28) // Up-right arc
        : (-Math.PI * 0.86) + rng() * (Math.PI * 0.28); // Up-left arc
      const speed = 520 + rng() * 640;
      x = fromLeft ? w * (0.06 + rng() * 0.08) : w * (0.86 + rng() * 0.08);
      y = h * (0.64 + rng() * 0.16);
      vx = Math.cos(spreadAngle) * speed;
      vy = Math.sin(spreadAngle) * speed;
    } else {
      // Celebratory top-center burst around the rank crest
      const angle = -Math.PI * 0.92 + rng() * (Math.PI * 0.84);
      const speed = 260 + rng() * 520;
      x = w * 0.5 + (rng() - 0.5) * Math.min(260, w * 0.28);
      y = h * 0.34 + (rng() - 0.5) * 40;
      vx = Math.cos(angle) * speed;
      vy = Math.sin(angle) * speed - 120;
    }

    particles.push({
      x,
      y,
      vx,
      vy,
      size: shape === 'spark' ? 4 + rng() * 4 : 7 + rng() * 7,
      aspect: shape === 'ribbon' ? 2.4 + rng() * 1.1 : 0.65 + rng() * 0.6,
      color,
      shape,
      rotation: rng() * Math.PI * 2,
      vr: (rng() - 0.5) * 9,
      flip: rng() * Math.PI * 2,
      flipSpeed: 4 + rng() * 7,
      swayPhase: rng() * Math.PI * 2,
      swaySpeed: 2.5 + rng() * 3.5,
      age: 0,
      maxAge: 2.4 + rng() * 1.8,
      opacity: 1,
    });
  }

  return particles;
}

/**
 * Advances confetti physics in place and returns only surviving particles.
 */
export function stepConfettiParticles(
  particles: ConfettiParticle[],
  dtSeconds: number,
  viewportHeight: number
): ConfettiParticle[] {
  const dt = Math.max(0, Math.min(0.05, dtSeconds));
  const gravity = 860;
  const drag = Math.pow(0.985, dt * 60);
  const alive: ConfettiParticle[] = [];

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.maxAge || p.y > viewportHeight + 60) {
      continue;
    }

    p.vx *= drag;
    p.vy = p.vy * drag + gravity * dt;
    p.swayPhase += p.swaySpeed * dt;

    p.x += (p.vx + Math.sin(p.swayPhase) * 48) * dt;
    p.y += p.vy * dt;
    p.rotation += p.vr * dt;
    p.flip += p.flipSpeed * dt;

    const lifeRatio = p.age / p.maxAge;
    p.opacity = lifeRatio > 0.72 ? Math.max(0, (1 - lifeRatio) / 0.28) : 1;
    alive.push(p);
  }

  return alive;
}
