export interface StopwatchLap {
  index: number;
  splitMs: number;
  totalMs: number;
}

export interface LapSummary {
  fastestLapMs: number | null;
  averageLapMs: number | null;
}

/**
 * Formats elapsed milliseconds as MM:SS.cc (or H:MM:SS.cc when >= 1 hour) for speedrun timing.
 */
export function formatStopwatchMs(rawMs: number): string {
  const safe = Number.isFinite(rawMs) ? Math.max(0, Math.floor(rawMs)) : 0;
  const centiseconds = Math.floor((safe % 1000) / 10);
  const totalSeconds = Math.floor(safe / 1000);
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);

  const ss = String(seconds).padStart(2, '0');
  const cc = String(centiseconds).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${ss}.${cc}`;
  }
  return `${String(minutes).padStart(2, '0')}:${ss}.${cc}`;
}

/**
 * Formats remaining countdown milliseconds as MM:SS (rounding up partial seconds so 00:00 appears only at 0).
 */
export function formatCountdownMs(rawMs: number): string {
  const safe = Number.isFinite(rawMs) ? Math.max(0, rawMs) : 0;
  const totalSeconds = Math.ceil(safe / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Computes fastest split and average split across recorded speedrun laps.
 */
export function computeLapSummary(laps: StopwatchLap[]): LapSummary {
  if (!Array.isArray(laps) || laps.length === 0) {
    return { fastestLapMs: null, averageLapMs: null };
  }
  let fastest = Number.POSITIVE_INFINITY;
  let total = 0;
  for (const lap of laps) {
    const val = Math.max(0, Math.round(lap.splitMs));
    if (val < fastest) fastest = val;
    total += val;
  }
  return {
    fastestLapMs: Number.isFinite(fastest) ? fastest : null,
    averageLapMs: Math.round(total / laps.length),
  };
}

const DISALLOWED_PANIC_KEYS = new Set([
  'Escape',
  'Enter',
  'Tab',
  ' ',
  'Spacebar',
  'Backspace',
  'Delete',
  'Shift',
  'Control',
  'Alt',
  'Meta',
  'CapsLock',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'w',
  'a',
  's',
  'd',
  'W',
  'A',
  'S',
  'D',
  '?',
  '/',
]);

/**
 * Validates a custom keyboard panic-key candidate so players cannot accidentally bind
 * modifier keys, system navigation keys, or core WASD/Arrow game movement controls.
 */
export function validatePanicKeyCandidate(rawKey: string): {
  valid: boolean;
  key: string;
  reason?: string;
} {
  const key = typeof rawKey === 'string' ? rawKey : '';
  if (!key || key === 'Unidentified' || key === 'Dead') {
    return { valid: false, key: '', reason: 'Press a standard keyboard key.' };
  }
  if (DISALLOWED_PANIC_KEYS.has(key)) {
    return {
      valid: false,
      key: '',
      reason: 'Choose a non-movement key (e.g. `, F2, F4, \\, ;, Home, or Pause).',
    };
  }
  if (key.length > 16) {
    return { valid: false, key: '', reason: 'Unsupported key.' };
  }
  return { valid: true, key };
}

/**
 * Formats a bound panic key into a crisp keycap badge string.
 */
export function formatPanicKeyBadge(key: string): string {
  if (key === '`') return '~ `';
  if (key.length === 1) return key.toUpperCase();
  return key;
}
