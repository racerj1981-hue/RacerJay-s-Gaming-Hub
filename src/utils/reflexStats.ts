export const MAX_REFLEX_HISTORY = 5;

export type ReflexTierLabel = 'F1 Apex Pro' | 'Podium Reflex' | 'Track Ready' | 'Warmup Lap';

export interface ReflexSessionStats {
  count: number;
  averageMs: number | null;
  bestMs: number | null;
  worstMs: number | null;
  spreadMs: number | null;
  latestMs: number | null;
  latestDeltaVsPb: number | null;
}

/**
 * Classifies an F1 start-light reaction time in milliseconds into a driver reflex tier.
 */
export function getReflexTier(ms: number | null): ReflexTierLabel | null {
  if (ms === null || !Number.isFinite(ms) || ms <= 0) return null;
  if (ms < 200) return 'F1 Apex Pro';
  if (ms < 260) return 'Podium Reflex';
  if (ms < 350) return 'Track Ready';
  return 'Warmup Lap';
}

/**
 * Appends a valid reaction time to the rolling session history, keeping the latest `maxRuns`.
 */
export function recordReflexRun(
  history: number[],
  ms: number,
  maxRuns = MAX_REFLEX_HISTORY
): number[] {
  if (!Number.isFinite(ms) || ms <= 0 || maxRuns <= 0) {
    return [...history];
  }
  const rounded = Math.max(1, Math.round(ms));
  const next = [...history, rounded];
  if (next.length <= maxRuns) return next;
  return next.slice(next.length - maxRuns);
}

/**
 * Computes rolling session statistics (average, best, worst, consistency spread, and delta vs PB)
 * from a list of recent F1 reflex reaction times in milliseconds.
 */
export function computeReflexSessionStats(
  history: number[],
  personalBestMs: number | null
): ReflexSessionStats {
  const valid = history.filter((n) => Number.isFinite(n) && n > 0).map((n) => Math.round(n));
  if (valid.length === 0) {
    return {
      count: 0,
      averageMs: null,
      bestMs: null,
      worstMs: null,
      spreadMs: null,
      latestMs: null,
      latestDeltaVsPb: null,
    };
  }

  let sum = 0;
  let best = valid[0];
  let worst = valid[0];
  for (const val of valid) {
    sum += val;
    if (val < best) best = val;
    if (val > worst) worst = val;
  }

  const latestMs = valid[valid.length - 1];
  const averageMs = Math.round(sum / valid.length);
  const spreadMs = valid.length >= 2 ? worst - best : null;
  const latestDeltaVsPb =
    personalBestMs !== null && Number.isFinite(personalBestMs) && personalBestMs > 0
      ? latestMs - Math.round(personalBestMs)
      : null;

  return {
    count: valid.length,
    averageMs,
    bestMs: best,
    worstMs: worst,
    spreadMs,
    latestMs,
    latestDeltaVsPb,
  };
}
