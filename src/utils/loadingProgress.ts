/**
 * Pure, deterministic helpers for unified game loading screens so progress bars
 * never jump backwards mid-session, cleanly reset on reload/server-switch,
 * never show duplicated percentages, and surface stall recovery gracefully.
 */

export interface LoadingProgressState {
  sessionKey: string | number | null;
  progress: number | null;
}

/**
 * Clamps a numeric progress value into [0, 100] and enforces monotonic
 * non-decreasing updates while a loading session is in flight.
 */
export function clampMonotonicProgress(
  prev: number | null,
  next: number | null | undefined
): number | null {
  if (typeof next !== 'number' || !Number.isFinite(next)) {
    return prev;
  }
  const clamped = Math.max(0, Math.min(100, Math.round(next)));
  if (prev === null) {
    return clamped;
  }
  return Math.max(prev, clamped);
}

/**
 * Advances a loading progress state while automatically resetting when
 * `sessionKey` changes (e.g., user clicked Retry or Switched Server while
 * the loading screen remained visible).
 */
export function advanceLoadingProgress(
  prev: LoadingProgressState,
  nextProgress: number | null | undefined,
  sessionKey: string | number | null = null
): LoadingProgressState {
  const isNewSession = prev.sessionKey !== sessionKey;
  if (isNewSession) {
    const fresh =
      typeof nextProgress === 'number' && Number.isFinite(nextProgress)
        ? Math.max(0, Math.min(100, Math.round(nextProgress)))
        : null;
    return {
      sessionKey,
      progress: fresh,
    };
  }
  return {
    sessionKey,
    progress: clampMonotonicProgress(prev.progress, nextProgress),
  };
}

/**
 * Formats a loading progress percentage for display, or returns null when
 * loading is indeterminate.
 */
export function formatLoadingPercent(progress: number | null | undefined): string | null {
  if (typeof progress !== 'number' || !Number.isFinite(progress)) {
    return null;
  }
  return `${Math.max(0, Math.min(100, Math.round(progress)))}%`;
}

/**
 * Strips redundant embedded percentage tokens (e.g. "Initializing (20%)…" or
 * "Loading · 45%") from status text whenever a dedicated right-hand percentage
 * readout is already displayed, preventing conflicting duplicate numbers.
 */
export function sanitizeLoadingStatus(
  statusText: string | undefined,
  displayProgress: number | null
): string {
  const raw = (statusText ?? '').trim();
  if (!raw) return 'Loading…';
  if (displayProgress === null) return raw;

  const cleaned = raw
    .replace(/\s*\(\s*\d{1,3}(?:\.\d+)?%\s*\)/g, '')
    .replace(/\s*[·•-]\s*\d{1,3}(?:\.\d+)?%/g, '')
    .replace(/\s+\d{1,3}(?:\.\d+)?%$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return cleaned || 'Loading…';
}

/**
 * Returns true when loading has exceeded the stall recovery threshold
 * (default 12 seconds) without reaching ready or error.
 */
export function isLoadingStalled(
  elapsedSeconds: number,
  thresholdSeconds = 12
): boolean {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) return false;
  const safeThreshold = Math.max(3, Math.floor(thresholdSeconds));
  return elapsedSeconds >= safeThreshold;
}

/**
 * Formats elapsed load time cleanly for subtle status feedback (e.g. "6s", "1m 14s").
 */
export function formatElapsedLoadTime(elapsedSeconds: number): string {
  const secs = Math.max(0, Math.floor(Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0));
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return `${mins}m ${String(rem).padStart(2, '0')}s`;
}

/**
 * Computes the visual bar fill width percentage (minimum 4% once determinate
 * so the track visibly reflects active progress without looking stuck at 0).
 */
export function getProgressBarFillPercent(progress: number | null): number {
  if (progress === null || !Number.isFinite(progress)) return 0;
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  if (clamped === 0) return 3;
  return Math.max(4, clamped);
}

/**
 * Alias for `formatLoadingPercent` used by callers expecting explicit label naming.
 */
export function formatLoadingPercentLabel(progress: number | null | undefined): string | null {
  return formatLoadingPercent(progress);
}

export interface GeometryDashProgressInput {
  checking: boolean;
  phase: 'checking' | 'loading' | 'booting' | 'ready' | 'playing' | 'error';
  wasmPct: number;
  dataPct: number;
  bootPct: number;
}

/**
 * Maps Geometry Dash download (0-88%) and engine boot (88-99%) into a single
 * monotonic percentage that never regresses between phases.
 */
export function computeGeometryDashCombinedProgress(
  input: GeometryDashProgressInput
): number | null {
  if (input.checking || input.phase === 'checking') return null;
  if (input.phase === 'ready' || input.phase === 'playing') return 100;
  if (input.phase === 'booting') {
    const boot = Math.max(0, Math.min(100, input.bootPct));
    return Math.min(99, 88 + Math.round((boot / 100) * 11));
  }
  const wasm = Math.max(0, Math.min(100, input.wasmPct));
  const data = Math.max(0, Math.min(100, input.dataPct));
  return Math.min(88, Math.round(((wasm + data) / 200) * 88));
}

export interface ScritchyProgressInput {
  downloadedBytes: number;
  totalBytes: number;
  unityProgress?: number;
  ready?: boolean;
}

/**
 * Maps Scritchy Scratchy slice downloads (0-86%), Unity init (86-99%), and ready (100%)
 * into a smooth non-regressing percentage.
 */
export function computeScritchyProgress(input: ScritchyProgressInput): number {
  if (input.ready) return 100;
  const safeTotal = Math.max(1, input.totalBytes);
  const ratio = Math.max(0, Math.min(1, input.downloadedBytes / safeTotal));
  const downloadPct = Math.round(ratio * 86);
  if (typeof input.unityProgress === 'number' && Number.isFinite(input.unityProgress)) {
    const u = Math.max(0, Math.min(1, input.unityProgress));
    return Math.max(downloadPct, Math.min(99, 86 + Math.round(u * 13)));
  }
  return downloadPct;
}

