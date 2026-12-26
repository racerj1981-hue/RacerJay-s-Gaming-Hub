import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, RefreshCw, Server } from 'lucide-react';
import {
  LoadingProgressState,
  advanceLoadingProgress,
  formatLoadingPercent,
  getProgressBarFillPercent,
  sanitizeLoadingStatus,
} from '../utils/loadingProgress';

interface GameLoadingScreenProps {
  /** Whether the loading screen should be shown. Smoothly fades out when flipped to false. */
  visible: boolean;
  /** Game title displayed centered above the progress bar. */
  title: string;
  /**
   * Optional reload / server-switch session identifier. Whenever this changes,
   * progress cleanly resets to 0 even if `visible` stayed true.
   */
  sessionKey?: string | number;
  /** Optional determinate progress percentage (0..100). Omit or pass null for indeterminate sweep. */
  progress?: number | null;
  /** Optional short status line beneath the progress bar (defaults to "Loading…"). */
  statusText?: string;
  /** Optional muted secondary note (e.g., MB transferred or cache hint). */
  detailText?: string;
  /** Optional fatal error message; switches the screen into a clean recovery state. */
  error?: string | null;
  /** Optional retry callback shown in error state. */
  onRetry?: () => void;
  /** Optional label for the retry button (defaults to "Reload Game"). */
  retryLabel?: string;
  /** Optional secondary callback to switch servers/mirrors when errored. */
  onSwitchSource?: () => void;
  /** Optional label for the server switch button (defaults to "Switch Server"). */
  switchSourceLabel?: string;
  /** Kept for caller compatibility; no popup is shown during normal loading. */
  stallThresholdSeconds?: number;
  /** Kept for caller compatibility; no popup is shown during normal loading. */
  allowDismissWhenStalled?: boolean;
  /** Kept for caller compatibility. */
  onDismissSlowLoad?: () => void;
}

export const GameLoadingScreen: React.FC<GameLoadingScreenProps> = ({
  visible,
  title,
  sessionKey = 'default',
  progress = null,
  statusText = 'Loading…',
  detailText,
  error = null,
  onRetry,
  retryLabel = 'Reload Game',
  onSwitchSource,
  switchSourceLabel = 'Switch Server',
}) => {
  const [rendered, setRendered] = useState(visible);
  const [fading, setFading] = useState(false);
  const [progressState, setProgressState] = useState<LoadingProgressState>(() =>
    advanceLoadingProgress({ sessionKey: null, progress: null }, progress, sessionKey)
  );

  const fadeTimerRef = useRef<number | null>(null);
  const prevSessionKeyRef = useRef<string | number>(sessionKey);

  // Reset progress cleanly whenever a new session starts (Retry / Switch Server)
  useEffect(() => {
    if (prevSessionKeyRef.current !== sessionKey) {
      prevSessionKeyRef.current = sessionKey;
      setProgressState(
        advanceLoadingProgress({ sessionKey: null, progress: null }, progress, sessionKey)
      );
    }
  }, [sessionKey, progress]);

  // Synchronize visibility + smooth fade-out lifecycle without stale timer races
  useEffect(() => {
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }

    if (visible) {
      setRendered(true);
      setFading(false);
    } else if (rendered) {
      setFading(true);
      fadeTimerRef.current = window.setTimeout(() => {
        setRendered(false);
        setFading(false);
        setProgressState({ sessionKey: null, progress: null });
        fadeTimerRef.current = null;
      }, 280);
    }

    return () => {
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
    };
  }, [visible, rendered]);

  // Advance progress monotonically within the current session
  useEffect(() => {
    if (!visible) return;
    setProgressState((prev) => advanceLoadingProgress(prev, progress, sessionKey));
  }, [progress, sessionKey, visible]);

  if (!rendered) return null;

  const displayProgress = progressState.progress;
  const pctLabel = formatLoadingPercent(displayProgress);
  const barFillPct = getProgressBarFillPercent(displayProgress);
  const isDeterminate = pctLabel !== null;
  const cleanStatus = sanitizeLoadingStatus(statusText, displayProgress);

  return (
    <div
      role={error ? 'alert' : 'status'}
      aria-live="polite"
      aria-busy={!error && visible}
      data-loading-screen="true"
      data-loading-state={error ? 'error' : fading ? 'fading' : 'loading'}
      className={`absolute inset-0 z-30 flex items-center justify-center bg-[#09090b] px-6 transition-opacity duration-300 ease-out ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'
      }`}
    >
      <div className="w-full max-w-[340px] flex flex-col items-center text-center">
        {error ? (
          <div className="w-full rounded-2xl bg-[#111114] border border-white/12 p-6 shadow-2xl flex flex-col items-center">
            <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-400/25 flex items-center justify-center mb-3">
              <AlertCircle className="w-5 h-5 text-rose-400" />
            </div>
            <h2 className="text-base font-semibold tracking-tight text-white">
              {title}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-zinc-300 break-words select-text">
              {error}
            </p>
            {(onRetry || onSwitchSource) && (
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2 w-full">
                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {retryLabel}
                  </button>
                )}
                {onSwitchSource && (
                  <button
                    type="button"
                    onClick={onSwitchSource}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/12 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Server className="w-3.5 h-3.5 text-zinc-300" />
                    {switchSourceLabel}
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            <h2 className="text-lg font-semibold tracking-tight text-white mb-4">
              {title}
            </h2>

            {/* Clean minimal neutral progress bar */}
            <div
              className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden relative"
              role="progressbar"
              aria-label={`Loading ${title}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={isDeterminate ? displayProgress ?? 0 : undefined}
            >
              {isDeterminate ? (
                <div
                  className="h-full rounded-full bg-white transition-[width] duration-200 ease-out"
                  style={{ width: `${barFillPct}%` }}
                />
              ) : (
                <div className="hub-loader-indeterminate absolute inset-y-0 left-0 w-1/3 rounded-full bg-white/90" />
              )}
            </div>

            {/* Clean single-line status + percentage */}
            <div className="w-full mt-2.5 flex items-center justify-between gap-3 text-xs text-zinc-400">
              <span className="truncate text-left">{cleanStatus}</span>
              {pctLabel && (
                <span className="font-mono-num text-zinc-200 font-medium tabular-nums shrink-0">
                  {pctLabel}
                </span>
              )}
            </div>

            {detailText && (
              <p className="mt-1.5 text-[11px] text-zinc-500 leading-relaxed max-w-full truncate">
                {detailText}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
};
