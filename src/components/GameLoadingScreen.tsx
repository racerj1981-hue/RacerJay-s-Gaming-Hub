import React, { useEffect, useState } from 'react';

export interface GameLoadingScreenProps {
  visible: boolean;
  title: string;
  /** 0-100 determinate percentage, or null for smooth indeterminate sweep */
  progress: number | null;
  statusText: string;
}

export const GameLoadingScreen: React.FC<GameLoadingScreenProps> = ({
  visible,
  title,
  progress,
  statusText,
}) => {
  const [shouldRender, setShouldRender] = useState(visible);

  useEffect(() => {
    if (visible) {
      setShouldRender(true);
      return;
    }
    const timer = window.setTimeout(() => setShouldRender(false), 260);
    return () => window.clearTimeout(timer);
  }, [visible]);

  if (!shouldRender) return null;

  const clampedPct = progress === null ? null : Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div
      role="status"
      aria-live="polite"
      data-game-loading-screen="true"
      className={`absolute inset-0 z-25 flex flex-col items-center justify-center bg-[#0b0b0f] select-none transition-opacity duration-250 ease-out ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div className="w-full max-w-[360px] px-6 flex flex-col items-center">
        {/* Standard classic loading spinner */}
        <div
          aria-hidden="true"
          className="w-8 h-8 rounded-full border-2 border-white/15 border-t-white animate-spin mb-4"
        />

        {/* Game Title */}
        <h2 className="text-lg font-bold tracking-tight text-white mb-4 text-center">
          {title}
        </h2>

        {/* Standard Horizontal Progress Bar */}
        <div className="relative h-2 w-full rounded-full bg-white/10 overflow-hidden">
          {clampedPct === null ? (
            <div className="hub-loader-indeterminate absolute inset-y-0 left-0 w-1/3 rounded-full bg-white/85" />
          ) : (
            <div
              className="h-full rounded-full bg-white transition-[width] duration-200 ease-out"
              style={{ width: `${Math.max(3, clampedPct)}%` }}
            />
          )}
        </div>

        {/* Clean Status & Percentage Row */}
        <div className="w-full mt-2.5 flex items-center justify-between gap-3 text-xs text-zinc-400">
          <span className="truncate">{statusText || 'Loading…'}</span>
          <span className="font-mono-num text-zinc-300 shrink-0">
            {clampedPct === null ? 'Loading…' : `${clampedPct}%`}
          </span>
        </div>
      </div>
    </div>
  );
};
