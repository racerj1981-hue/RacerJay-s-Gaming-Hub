import React, { useEffect, useState } from 'react';

export interface LoadingControlHint {
  key: string;
  label: string;
}

export interface LoadingSubMetric {
  label: string;
  value: string;
  pct: number;
}

export interface GameLoadingScreenProps {
  visible: boolean;
  title: string;
  subtitle: string;
  accentColor: string;
  /** Optional legacy prop kept for caller compatibility; loading screen renders with no image */
  coverImage?: string;
  /** 0-100 determinate percentage, or null for smooth indeterminate sweep */
  progress: number | null;
  statusText: string;
  badgeLabel?: string;
  tip?: string;
  controls?: LoadingControlHint[];
  subMetrics?: LoadingSubMetric[];
}

export const GameLoadingScreen: React.FC<GameLoadingScreenProps> = ({
  visible,
  title,
  subtitle,
  accentColor,
  progress,
  statusText,
  tip,
  controls,
  subMetrics,
}) => {
  const [shouldRender, setShouldRender] = useState(visible);

  useEffect(() => {
    if (visible) {
      setShouldRender(true);
      return;
    }
    const timer = window.setTimeout(() => setShouldRender(false), 320);
    return () => window.clearTimeout(timer);
  }, [visible]);

  if (!shouldRender) return null;

  const clampedPct = progress === null ? null : Math.max(0, Math.min(100, Math.round(progress)));
  const ringRadius = 32;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    clampedPct === null
      ? ringCircumference * 0.72
      : ringCircumference * (1 - Math.max(0.06, clampedPct / 100));

  return (
    <div
      role="status"
      aria-live="polite"
      data-game-loading-screen="true"
      className={`absolute inset-0 z-25 flex flex-col items-center justify-center overflow-hidden bg-[#07080d] select-none transition-opacity duration-300 ease-out ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* Subtle studio ambient vignette — no images, no visual clutter */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `radial-gradient(ellipse 60% 48% at 50% 44%, ${accentColor}16 0%, rgba(7, 8, 13, 0.94) 62%, #05060a 100%)`,
        }}
      />

      {/* Clean Centered Loading Stack */}
      <div className="relative z-10 w-full max-w-[440px] px-6 flex flex-col items-center text-center">
        {/* Precision Spinner Ring */}
        <div className="relative w-20 h-20 flex items-center justify-center mb-6">
          <svg
            viewBox="0 0 80 80"
            className="w-full h-full overflow-visible"
            aria-hidden="true"
          >
            <circle
              cx="40"
              cy="40"
              r={ringRadius}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth="3"
            />
            <circle
              cx="40"
              cy="40"
              r={ringRadius}
              fill="none"
              stroke={accentColor}
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              transform="rotate(-90 40 40)"
              className={
                clampedPct === null
                  ? 'hub-loader-orbit'
                  : 'transition-[stroke-dashoffset] duration-200 ease-out'
              }
              style={{
                filter: `drop-shadow(0 0 6px ${accentColor}88)`,
              }}
            />
          </svg>
          <span
            className="absolute font-mono-num text-sm font-bold tracking-tight"
            style={{ color: clampedPct === null ? '#e4e4e7' : '#ffffff' }}
          >
            {clampedPct === null ? (
              <span
                className="block w-2 h-2 rounded-full animate-pulse"
                style={{ backgroundColor: accentColor }}
              />
            ) : (
              `${clampedPct}%`
            )}
          </span>
        </div>

        {/* Title & Subtitle */}
        <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
          {title}
        </h2>
        <p className="mt-1.5 text-xs sm:text-sm text-zinc-400 font-medium">{subtitle}</p>

        {/* Sleek Progress Bar */}
        <div className="w-full mt-7">
          <div className="flex items-center justify-between gap-3 mb-2 text-xs">
            <span className="font-medium text-zinc-300 truncate text-left">{statusText}</span>
            <span
              className="font-mono-num font-bold shrink-0"
              style={{ color: accentColor }}
            >
              {clampedPct === null ? 'Loading…' : `${clampedPct}%`}
            </span>
          </div>

          <div className="relative h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
            {clampedPct === null ? (
              <div
                className="hub-loader-indeterminate absolute inset-y-0 left-0 w-1/3 rounded-full"
                style={{
                  background: `linear-gradient(90deg, transparent, ${accentColor}, #ffffffcc, ${accentColor}, transparent)`,
                }}
              />
            ) : (
              <div
                className="relative h-full rounded-full overflow-hidden transition-[width] duration-200 ease-out"
                style={{
                  width: `${Math.max(4, clampedPct)}%`,
                  background: `linear-gradient(90deg, ${accentColor}cc 0%, ${accentColor} 80%, #ffffff 135%)`,
                }}
              >
                <div className="hub-loader-sheen absolute inset-0 w-1/2 pointer-events-none" />
              </div>
            )}
          </div>

          {/* Optional compact sub-metrics (e.g. WASM + Assets) */}
          {subMetrics && subMetrics.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-4 text-left">
              {subMetrics.map((m) => (
                <div key={m.label}>
                  <div className="flex items-center justify-between text-[11px] font-medium text-zinc-400 mb-1">
                    <span>{m.label}</span>
                    <span className="font-mono-num text-zinc-300">{m.value}</span>
                  </div>
                  <div className="h-1 rounded-full bg-white/[0.07] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-[width] duration-200"
                      style={{
                        width: `${Math.max(2, Math.min(100, m.pct))}%`,
                        backgroundColor: accentColor,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {tip && (
            <p className="mt-4 text-[11.5px] text-zinc-500 font-medium leading-relaxed">{tip}</p>
          )}
        </div>

        {/* Clean Controls Hint */}
        {controls && controls.length > 0 && (
          <div className="mt-7 pt-5 border-t border-white/[0.08] w-full flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            {controls.map((c) => (
              <div
                key={`${c.key}-${c.label}`}
                className="inline-flex items-center gap-1.5 text-[11px]"
              >
                <span className="px-1.5 py-0.5 rounded bg-white/[0.07] border border-white/10 font-mono-num font-semibold text-zinc-200">
                  {c.key}
                </span>
                <span className="text-zinc-500 font-medium">{c.label}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
