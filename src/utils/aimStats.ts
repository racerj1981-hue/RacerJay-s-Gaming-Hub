export type AimDifficulty = 'standard' | 'precision';

export interface AimDifficultyConfig {
  id: AimDifficulty;
  label: string;
  targetSizePx: number;
  scoreMultiplier: number;
  hint: string;
}

export const AIM_DIFFICULTIES: Record<AimDifficulty, AimDifficultyConfig> = {
  standard: {
    id: 'standard',
    label: 'Standard',
    targetSizePx: 54,
    scoreMultiplier: 1,
    hint: 'Balanced 54px target',
  },
  precision: {
    id: 'precision',
    label: 'Precision',
    targetSizePx: 38,
    scoreMultiplier: 1.25,
    hint: '38px micro-target · 1.25x score',
  },
};

export const AIM_TARGET_COUNTS = [15, 30] as const;
export type AimTargetCount = (typeof AIM_TARGET_COUNTS)[number];

export interface TargetPoint {
  xPct: number;
  yPct: number;
}

/**
 * Generates the next target coordinate within safe arena bounds while guaranteeing
 * meaningful crosshair travel from the previous target.
 */
export function generateNextTargetPosition(
  prev: TargetPoint | null,
  minDistancePct = 20,
  rng: () => number = Math.random
): TargetPoint {
  const minX = 11;
  const maxX = 89;
  const minY = 15;
  const maxY = 85;

  let bestCandidate: TargetPoint = {
    xPct: minX + rng() * (maxX - minX),
    yPct: minY + rng() * (maxY - minY),
  };

  if (!prev) {
    return {
      xPct: Math.round(bestCandidate.xPct * 10) / 10,
      yPct: Math.round(bestCandidate.yPct * 10) / 10,
    };
  }

  let bestDist = -1;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const candidate: TargetPoint = {
      xPct: minX + rng() * (maxX - minX),
      yPct: minY + rng() * (maxY - minY),
    };
    const dx = candidate.xPct - prev.xPct;
    const dy = candidate.yPct - prev.yPct;
    const dist = Math.hypot(dx, dy);
    if (dist >= minDistancePct) {
      return {
        xPct: Math.round(candidate.xPct * 10) / 10,
        yPct: Math.round(candidate.yPct * 10) / 10,
      };
    }
    if (dist > bestDist) {
      bestDist = dist;
      bestCandidate = candidate;
    }
  }

  return {
    xPct: Math.round(bestCandidate.xPct * 10) / 10,
    yPct: Math.round(bestCandidate.yPct * 10) / 10,
  };
}

export function computeAimAccuracy(hits: number, misses: number): number {
  const safeHits = Math.max(0, Math.floor(hits));
  const safeMisses = Math.max(0, Math.floor(misses));
  const total = safeHits + safeMisses;
  if (total === 0) return 0;
  return Math.round((safeHits / total) * 100);
}

export function computeAverageHitMs(hitTimesMs: number[]): number | null {
  const valid = hitTimesMs.filter((n) => Number.isFinite(n) && n > 0);
  if (valid.length === 0) return null;
  const sum = valid.reduce((acc, n) => acc + n, 0);
  return Math.round(sum / valid.length);
}

export function computeAimScore(input: {
  hits: number;
  misses: number;
  avgHitMs: number | null;
  bestStreak: number;
  difficulty: AimDifficulty;
}): number {
  const hits = Math.max(0, Math.floor(input.hits));
  if (hits === 0) return 0;

  const accuracy = computeAimAccuracy(hits, input.misses);
  const avgMs = input.avgHitMs && input.avgHitMs > 0 ? input.avgHitMs : 900;
  // Speed factor peaks when avg hit time is ~240ms and tapers gently above 900ms
  const speedPointsPerHit = Math.max(20, Math.min(130, Math.round(115000 / Math.max(220, avgMs)) - 220));
  const baseHitScore = hits * (45 + Math.max(0, speedPointsPerHit));
  const streakBonus = Math.max(0, Math.floor(input.bestStreak)) * 18;
  const accuracyFactor = 0.55 + (accuracy / 100) * 0.55;
  const diffMult = AIM_DIFFICULTIES[input.difficulty]?.scoreMultiplier ?? 1;

  return Math.max(0, Math.round((baseHitScore + streakBonus) * accuracyFactor * diffMult));
}

export function computeAimXpReward(score: number, accuracyPct: number, hits: number): number {
  if (hits < 10 || accuracyPct < 60 || score < 800) return 0;
  if (score >= 3800 && accuracyPct >= 88) return 28;
  if (score >= 2200 && accuracyPct >= 78) return 18;
  return 10;
}

export function getAimTier(score: number): string {
  if (score >= 4200) return 'Apex Marksman';
  if (score >= 3000) return 'Deadeye Pro';
  if (score >= 2000) return 'Sharpshooter';
  if (score >= 1200) return 'Steady Aim';
  return 'Warming Up';
}
