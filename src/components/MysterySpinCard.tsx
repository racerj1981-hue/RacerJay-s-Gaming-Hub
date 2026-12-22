import React from 'react';
import { Dices, Play } from 'lucide-react';
import { soundFx } from '../utils/sound';

interface MysterySpinCardProps {
  totalGames: number;
  onSpin: () => void;
}

export const MysterySpinCard: React.FC<MysterySpinCardProps> = ({
  totalGames,
  onSpin,
}) => {
  return (
    <div
      onMouseEnter={() => soundFx.uiHover()}
      className="game-poster-card group relative rounded-2xl overflow-hidden bg-[#0b0b11] ring-1 ring-white/[0.11] hover:ring-2 hover:ring-[#fde047] shadow-[0_14px_32px_-14px_rgba(0,0,0,0.9)] hover:shadow-[0_24px_48px_-14px_rgba(0,0,0,0.96),0_0_28px_-4px_rgba(253,224,71,0.58)] select-none transition-all duration-200"
    >
      <button
        type="button"
        onClick={onSpin}
        aria-label={`Mystery Spin: launch a random game from ${totalGames} playable titles`}
        className="relative block w-full aspect-square text-left cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fde047]"
      >
        {/* Bespoke Motorsport-Arcade Vector Dial Backdrop */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#09080f] overflow-hidden"
        >
          <svg
            viewBox="0 0 320 320"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.06]"
          >
            <defs>
              <radialGradient id="mysteryGlow" cx="50%" cy="40%" r="62%">
                <stop offset="0%" stopColor="#ff5a00" stopOpacity="0.42" />
                <stop offset="48%" stopColor="#991b1b" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#07070c" stopOpacity="1" />
              </radialGradient>
              <linearGradient id="mysteryRing" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#ff2229" />
                <stop offset="50%" stopColor="#ff7a18" />
                <stop offset="100%" stopColor="#ffc233" />
              </linearGradient>
            </defs>
            <rect width="320" height="320" fill="url(#mysteryGlow)" />
            {/* Subtle architectural crosshair grid */}
            <path
              d="M0 80H320 M0 160H320 M0 240H320 M80 0V320 M160 0V320 M240 0V320"
              stroke="white"
              strokeOpacity="0.045"
              strokeWidth="1"
            />
            {/* Counter-Rotating Pit-Stop Telemetry Rings */}
            <circle
              cx="160"
              cy="126"
              r="78"
              stroke="url(#mysteryRing)"
              strokeOpacity="0.32"
              strokeWidth="1.5"
              strokeDasharray="6 8"
              className="hub-spin-slow"
            />
            <circle
              cx="160"
              cy="126"
              r="54"
              stroke="url(#mysteryRing)"
              strokeOpacity="0.68"
              strokeWidth="2.5"
              strokeDasharray="18 10"
              className="hub-spin-reverse"
            />
            <circle
              cx="160"
              cy="126"
              r="36"
              fill="#0c0b13"
              fillOpacity="0.88"
              stroke="#ff8a2b"
              strokeOpacity="0.45"
              strokeWidth="1.5"
            />
            {/* Checkered speed slashes */}
            <path d="M24 30H54L46 42H16L24 30Z" fill="#ff5a00" fillOpacity="0.25" />
            <path d="M62 30H78L70 42H54L62 30Z" fill="#ffc233" fillOpacity="0.2" />
            <path d="M250 30H296L288 42H242L250 30Z" fill="#ff2229" fillOpacity="0.22" />
          </svg>

          {/* Centered Tactile Dice Emblem */}
          <div className="absolute inset-x-0 top-0 bottom-12 flex items-center justify-center">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#ff2229] via-[#ff5a00] to-[#ff981a] flex items-center justify-center shadow-[0_12px_32px_-4px_rgba(255,90,0,0.7)] ring-1 ring-white/30 transition-transform duration-300 ease-out group-hover:rotate-12 group-hover:scale-110">
              <Dices className="w-7 h-7 text-white" />
            </div>
          </div>
        </div>

        {/* Glossy Diagonal Shine Sweep on Hover */}
        <div
          aria-hidden="true"
          className="poster-shine pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-out"
        />

        {/* Crisp Inner Specular Bevel (Turns Yellow on Hover) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/[0.14] group-hover:ring-[#fef08a]/65 rounded-2xl transition-colors duration-200"
        />

        {/* Bottom Contrast Scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050509]/96 via-[#07060c]/35 via-36% to-transparent"
        />

        {/* Bottom Title & Play Cue */}
        <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4 flex items-end justify-between gap-2 select-none">
          <div className="min-w-0">
            <h3 className="font-display text-[17px] sm:text-[19px] font-extrabold tracking-[-0.02em] text-white leading-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] truncate group-hover:text-[#fde047] transition-colors duration-200">
              Mystery Spin
            </h3>
            <div className="flex items-center gap-1.5 mt-1 text-[11px] sm:text-[11.5px] font-semibold text-zinc-300/90 whitespace-nowrap overflow-hidden">
              <span className="shrink-0">Random Launch</span>
              <span aria-hidden="true" className="text-zinc-500 shrink-0">·</span>
              <span className="font-mono-num font-bold text-[#facc15] truncate">
                {totalGames} games
              </span>
            </div>
          </div>

          <span
            aria-hidden="true"
            className="w-9 h-9 rounded-full hub-crimson-cta flex items-center justify-center shrink-0 opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100 group-focus-within:opacity-100 group-focus-within:scale-100 transition-all duration-200"
          >
            <Play className="w-4 h-4 fill-current translate-x-[1px]" />
          </span>
        </div>

        {/* Tapered Yellow Bottom Edge Highlight on Hover */}
        <div
          aria-hidden="true"
          className="absolute inset-x-4 bottom-0 h-[2px] bg-gradient-to-r from-transparent via-[#fde047] to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200"
        />
      </button>
    </div>
  );
};
