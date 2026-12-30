export type CpsDurationSec = 5 | 10;

export const CPS_DURATIONS: readonly CpsDurationSec[] = [5, 10] as const;

export function computeCps(clicks: number, durationSec: number): number {
  if (!Number.isFinite(clicks) || clicks <= 0 || !Number.isFinite(durationSec) || durationSec <= 0) {
    return 0;
  }
  return Math.round((clicks / durationSec) * 10) / 10;
}

export function formatCps(cps: number | null): string {
  if (cps === null || !Number.isFinite(cps) || cps <= 0) return '—';
  return `${cps.toFixed(1)} CPS`;
}

export function getCpsTier(cps: number): string {
  if (cps >= 12) return 'Overclocked Legend';
  if (cps >= 9.5) return 'Hyper Clicker';
  if (cps >= 7.5) return 'Track Turbo';
  if (cps >= 5.5) return 'Quick Trigger';
  return 'Warming Up';
}

export function computeCpsXpReward(cps: number): number {
  if (!Number.isFinite(cps) || cps < 6.0) return 0;
  if (cps >= 11.0) return 28;
  if (cps >= 8.5) return 18;
  return 10;
}
