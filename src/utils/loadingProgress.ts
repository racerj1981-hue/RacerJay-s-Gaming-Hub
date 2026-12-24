export interface MonotonicProgressState {
  value: number | null;
}

/**
 * Clamps a progress percentage to [0, 100] and prevents jarring backwards jumps
 * while a loading session is active (e.g. during chunk retries or phase handoffs).
 */
export function clampMonotonicProgress(
  previous: number | null,
  incoming: number | null
): number | null {
  if (incoming === null || !Number.isFinite(incoming)) {
    return previous;
  }
  const normalized = Math.max(0, Math.min(100, Math.round(incoming)));
  if (previous === null || !Number.isFinite(previous)) {
    return normalized;
  }
  return Math.max(previous, normalized);
}

/**
 * Formats the right-hand indicator on GameLoadingScreen so indeterminate states
 * never duplicate "Loading…" next to a "Loading…" status message.
 */
export function formatLoadingPercentLabel(progress: number | null): string | null {
  if (progress === null || !Number.isFinite(progress)) {
    return null;
  }
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  return `${clamped}%`;
}

/**
 * Computes a smooth, strictly forward-moving 0–99% progress bar value across
 * Geometry Dash's download phase (0–88%) and engine boot phase (88–99%).
 */
export function computeGeometryDashCombinedProgress(options: {
  checking: boolean;
  phase: 'checking' | 'loading' | 'booting' | 'playing' | 'error';
  wasmPct: number;
  dataPct: number;
  bootPct: number;
}): number | null {
  if (options.checking || options.phase === 'checking') {
    return null;
  }
  if (options.phase === 'playing') {
    return 100;
  }
  if (options.phase === 'booting') {
    const scaledBoot = 88 + Math.round(Math.max(0, Math.min(100, options.bootPct)) * 0.11);
    return Math.max(88, Math.min(99, scaledBoot));
  }
  const rawDownload =
    Math.max(0, Math.min(100, options.wasmPct)) * 0.3 +
    Math.max(0, Math.min(100, options.dataPct)) * 0.7;
  return Math.max(0, Math.min(88, Math.round(rawDownload * 0.88)));
}

/**
 * Computes a smooth, strictly forward-moving 0–100% progress value for Scritchy Scratchy
 * across download (0–86%), Unity WASM compile/init (86–99%), and ready (100%).
 */
export function computeScritchyProgress(options: {
  downloadedBytes: number;
  totalBytes: number;
  unityProgress?: number | null;
  ready?: boolean;
}): number {
  if (options.ready) return 100;
  if (typeof options.unityProgress === 'number' && Number.isFinite(options.unityProgress)) {
    const clampedUnity = Math.max(0, Math.min(1, options.unityProgress));
    return Math.max(86, Math.min(99, Math.round(86 + clampedUnity * 13)));
  }
  if (options.totalBytes <= 0) return 0;
  const ratio = Math.max(0, Math.min(1, options.downloadedBytes / options.totalBytes));
  return Math.max(0, Math.min(86, Math.round(ratio * 86)));
}
