import React, { useEffect, useRef, useState } from 'react';
import { clampMonotonicProgress, formatLoadingPercentLabel } from '../utils/loadingProgress';

export interface GameLoadingScreenProps {
  visible: boolean;
  title: string;
  /** 0-100 determinate percentage, or null for smooth indeterminate sweep */
  progress: number | null;
  statusText: string;
  /** Optional subtle secondary note (e.g. downloaded MB or local cache hint) */
  detailText?: string;
  /** Optional accent color for the progress bar */
  accentColor?: string;
}

export const GameLoadingScreen: React.FC<GameLoadingScreenProps> = ({
  visible,
  title,
  progress,
  statusText,
  detailText,
  accentColor,
}) => {
  const [shouldRender, setShouldRender] = useState(visible);
  const [displayProgress, setDisplayProgress] = useState<number | null>(() =>
    clampMonotonicProgress(null, progress)
  );
  const wasVisibleRef = useRef(visible);

  // Manage smooth mount/unmount fade without flicker when visible toggles
  useEffect(() => {
    if (visible) {
      setShouldRender(true);
      if (!wasVisibleRef.current) {
        // Fresh loading session: reset monotonic high-water mark cleanly
        setDisplayProgress(clampMonotonicProgress(null, progress));
      }
      wasVisibleRef.current = true;
      return;
    }

    wasVisibleRef.current = false;
    const timer = window.setTimeout(() => setShouldRender(false), 320);
    return () => window.clearTimeout(timer);
  }, [visible]);

  // Keep progress strictly monotonic while visible so retries/phase changes never jump backwards
  useEffect(() => {
    if (!visible) return;
    setDisplayProgress((prev) => clampMonotonicProgress(prev, progress));
  }, [progress, visible]);

  // Reset monotonic watermark when switching to a different game title
  useEffect(() => {
    setDisplayProgress(clampMonotonicProgress(null, progress));
  }, [title]);

  if (!shouldRender) return null;

  const pctLabel = formatLoadingPercentLabel(displayProgress);
  const barWidth = displayProgress === null ? null : Math.max(2, Math.min(100, displayProgress));

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy={visible}
      data-game-loading-screen="true"
      data-visible={visible ? 'true' : 'false'}
      className={`absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#0b0b0f] select-none transition-opacity duration-300 ease-out ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div className="w-full max-w-[380px] px-6 flex flex-col items-center">
        {/* Crisp loading spinner */}
        <div
          aria-hidden="true"
          className="w-8 h-8 rounded-full border-2 border-white/15 border-t-white animate-spin mb-4"
          style={accentColor ? { borderTopColor: accentColor } : undefined}
        />

        {/* Game Title */}
        <h2 className="text-lg font-bold tracking-tight text-white mb-4 text-center">
          {title}
        </h2>

        {/* Smooth Horizontal Progress Bar */}
        <div
          role="progressbar"
          aria-label={`Loading ${title}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={displayProgress ?? undefined}
          className="relative h-2 w-full rounded-full bg-white/10 overflow-hidden"
        >
          {barWidth === null ? (
            <div
              className="hub-loader-indeterminate absolute inset-y-0 left-0 w-1/3 rounded-full bg-white/85"
              style={accentColor ? { backgroundColor: accentColor } : undefined}
            />
          ) : (
            <div
              className="h-full rounded-full bg-white transition-[width] duration-200 ease-out"
              style={{
                width: `${barWidth}%`,
                backgroundColor: accentColor || '#ffffff',
              }}
            />
          )}
        </div>

        {/* Clean Status & Percentage Row (never duplicates "Loading…" on both sides) */}
        <div className="w-full mt-2.5 flex items-center justify-between gap-3 text-xs text-zinc-400">
          <span className="truncate">{statusText || 'Loading…'}</span>
          {pctLabel !== null && (
            <span className="font-mono-num text-zinc-200 font-semibold tabular-nums shrink-0">
              {pctLabel}
            </span>
          )}
        </div>

        {detailText && (
          <p className="w-full mt-2 text-[11px] text-zinc-500 text-center truncate">
            {detailText}
          </p>
        )}
      </div>
    </div>
  );
};
