import React, { useState } from 'react';
import { GameId } from '../types';
import { SITE_ICON_URL } from '../utils/storage';

export const BrandEmblem: React.FC<{ size?: number; className?: string }> = ({
  size = 52,
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={`shrink-0 rounded-2xl ${className}`}
      >
        <rect width="64" height="64" rx="14" fill="#DC2626" />
        <path d="M5 54L19 10H27L13 54H5Z" fill="#F97316" />
        <text
          x="36"
          y="43"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="Outfit, sans-serif"
          fontWeight="900"
          fontSize="27"
          letterSpacing="-1.5"
        >
          RJ
        </text>
      </svg>
    );
  }

  return (
    <div
      style={{ width: size, height: size }}
      className={`shrink-0 rounded-xl overflow-hidden ring-1 ring-[#ff7a18]/40 shadow-md shadow-black/60 bg-[#141418] ${className}`}
    >
      <img
        src={SITE_ICON_URL}
        alt="RacerJay's Gaming Hub Icon"
        referrerPolicy="no-referrer"
        draggable={false}
        onError={() => setFailed(true)}
        className="w-full h-full object-cover object-center select-none"
      />
    </div>
  );
};

export const BrandWordmark: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  if (compact) {
    return (
      <span className="inline-flex flex-col justify-center gap-0.5 leading-none select-none min-w-0">
        <span className="font-display font-black text-[18px] tracking-[-0.025em] leading-none whitespace-nowrap">
          <span className="text-white">Racer</span>
          <span className="bg-gradient-to-r from-[#ff3b1f] via-[#ff6d14] to-[#ffb338] bg-clip-text text-transparent">
            Jay’s
          </span>
        </span>
        <span className="font-sans font-medium text-[11.5px] tracking-[0.01em] text-zinc-400 leading-none whitespace-nowrap">
          Gaming Hub
        </span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2.5 sm:gap-3 select-none group whitespace-nowrap shrink-0">
      <BrandEmblem
        size={38}
        className="rounded-xl ring-1 ring-[#ff7a18]/45 shadow-[0_6px_18px_-6px_rgba(255,72,20,0.55)] transition-transform duration-200 group-hover:scale-[1.04]"
      />
      <span className="inline-flex flex-col sm:flex-row sm:items-center leading-none">
        <span className="font-display font-black text-[18px] sm:text-[22px] tracking-[-0.03em] leading-none">
          <span className="text-white">Racer</span>
          <span className="bg-gradient-to-r from-[#ff3b1f] via-[#ff6d14] to-[#ffb338] bg-clip-text text-transparent">
            Jay’s
          </span>
        </span>
        <span
          aria-hidden="true"
          className="hidden sm:inline-block h-4 w-px bg-white/15 mx-2.5 shrink-0"
        />
        <span className="font-sans font-medium text-[11px] sm:text-[14.5px] tracking-[0.005em] text-zinc-400 sm:text-zinc-300/90 group-hover:text-white transition-colors leading-none mt-0.5 sm:mt-0">
          Gaming Hub
        </span>
      </span>
    </span>
  );
};

export const CustomGamePosterArt: React.FC<{ gameId: GameId }> = ({ gameId }) => {
  if (gameId === 'turbo-snake') {
    return (
      <svg
        viewBox="0 0 300 400"
        className="w-full h-full object-cover"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="snakeGlow" cx="55%" cy="42%" r="65%">
            <stop offset="0%" stopColor="#7f1d1d" stopOpacity="0.65" />
            <stop offset="55%" stopColor="#120709" />
            <stop offset="100%" stopColor="#040204" />
          </radialGradient>
          <linearGradient id="snakeBody" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#b91c1c" />
            <stop offset="50%" stopColor="#f97316" />
            <stop offset="100%" stopColor="#fde047" />
          </linearGradient>
        </defs>
        <rect width="300" height="400" fill="url(#snakeGlow)" />
        {/* Perspective Cyber Grid */}
        {Array.from({ length: 10 }).map((_, i) => (
          <line
            key={`v-${i}`}
            x1={i * 34}
            y1="0"
            x2={i * 34}
            y2="400"
            stroke="#f97316"
            strokeOpacity="0.16"
            strokeWidth="1"
          />
        ))}
        {Array.from({ length: 12 }).map((_, i) => (
          <line
            key={`h-${i}`}
            x1="0"
            y1={i * 34}
            x2="300"
            y2={i * 34}
            stroke="#ef4444"
            strokeOpacity="0.16"
            strokeWidth="1"
          />
        ))}
        {/* Speed Motion Rings */}
        <circle cx="222" cy="242" r="54" fill="#f97316" opacity="0.14" />
        <circle cx="222" cy="242" r="32" fill="#ef4444" opacity="0.22" />
        {/* Glowing Serpent Trail */}
        <path
          d="M46 308 H132 V222 H214 V142 H112 V84 H228"
          stroke="#ef4444"
          strokeOpacity="0.32"
          strokeWidth="42"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <path
          d="M46 308 H132 V222 H214 V142 H112 V84 H228"
          stroke="url(#snakeBody)"
          strokeWidth="26"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        {/* Armored Viper Head */}
        <circle cx="228" cy="84" r="19" fill="#fde047" stroke="#dc2626" strokeWidth="4" />
        <circle cx="235" cy="78" r="4.5" fill="#09090b" />
        {/* Molten Nitro Orb */}
        <circle cx="222" cy="242" r="15" fill="#fb923c" stroke="#fef08a" strokeWidth="3" />
        <circle cx="217" cy="237" r="4.5" fill="#ffffff" />
      </svg>
    );
  }

  // 2048 Nitro high-contrast molten-crimson number matrix
  return (
    <svg
      viewBox="0 0 300 400"
      className="w-full h-full object-cover"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="g2048Glow" cx="50%" cy="40%" r="68%">
          <stop offset="0%" stopColor="#9a3412" stopOpacity="0.62" />
          <stop offset="55%" stopColor="#140708" />
          <stop offset="100%" stopColor="#050203" />
        </radialGradient>
        <linearGradient id="tile2048" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="55%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#dc2626" />
        </linearGradient>
      </defs>
      <rect width="300" height="400" fill="url(#g2048Glow)" />
      {/* Board Bevel */}
      <rect
        x="22"
        y="38"
        width="256"
        height="260"
        rx="22"
        fill="#090507"
        fillOpacity="0.88"
        stroke="#f97316"
        strokeOpacity="0.55"
        strokeWidth="2"
      />
      {[
        { x: 35, y: 52, val: '256', bg: '#7f1d1d', fg: '#fed7aa' },
        { x: 115, y: 52, val: '512', bg: '#b91c1c', fg: '#ffffff' },
        { x: 195, y: 52, val: '128', bg: '#450a0a', fg: '#fb923c' },
        { x: 35, y: 132, val: '64', bg: '#dc2626', fg: '#ffffff' },
        { x: 115, y: 132, val: '2048', bg: 'url(#tile2048)', fg: '#ffffff', big: true },
        { x: 195, y: 132, val: '32', bg: '#ea580c', fg: '#ffffff' },
        { x: 35, y: 212, val: '16', bg: '#18181b', fg: '#fb923c' },
        { x: 115, y: 212, val: '1024', bg: '#f97316', fg: '#09090b' },
        { x: 195, y: 212, val: '8', bg: '#27272a', fg: '#fde68a' },
      ].map((tile) => (
        <g key={tile.val}>
          <rect
            x={tile.x}
            y={tile.y}
            width="70"
            height="70"
            rx="14"
            fill={tile.bg}
            stroke={tile.big ? '#fef08a' : 'rgba(249,115,22,0.32)'}
            strokeWidth={tile.big ? 3 : 1.5}
          />
          <text
            x={tile.x + 35}
            y={tile.y + 43}
            textAnchor="middle"
            fill={tile.fg}
            fontFamily="Outfit, sans-serif"
            fontWeight="900"
            fontSize={tile.val.length >= 4 ? '21' : '25'}
          >
            {tile.val}
          </text>
        </g>
      ))}
    </svg>
  );
};
