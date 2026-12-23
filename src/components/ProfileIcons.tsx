import React, { useId } from 'react';
import { RankTier } from '../utils/rankCelebration';
import { BrandEmblem } from './BrandEmblem';

/**
 * Sculpted Motorsport Driver Avatar Medallion with dual-arc tachometer orbit,
 * chamfered metallic bezel, and integrated beveled LVL crest plate.
 */
export const ProfileAvatarFrame: React.FC<{
  rankTier: RankTier;
  level: number;
}> = ({ rankTier, level }) => {
  const uid = useId().replace(/:/g, '');
  const bezelGrad = `pav-bezel-${uid}`;
  const glowGrad = `pav-glow-${uid}`;

  return (
    <div className="relative shrink-0 w-[108px] h-[112px] flex items-center justify-center select-none">
      {/* Ambient rank radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-2 rounded-full blur-xl opacity-45"
        style={{
          background: `radial-gradient(circle, ${rankTier.accentTo} 0%, ${rankTier.accentFrom} 55%, transparent 80%)`,
        }}
      />

      {/* Precision SVG Tachometer Halo + Corner Cardinal Ticks */}
      <svg
        aria-hidden="true"
        width="108"
        height="108"
        viewBox="0 0 108 108"
        fill="none"
        className="absolute top-0 left-0 pointer-events-none"
      >
        <defs>
          <linearGradient id={bezelGrad} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
            <stop offset="32%" stopColor={rankTier.accentTo} />
            <stop offset="72%" stopColor={rankTier.accentFrom} />
            <stop offset="100%" stopColor={rankTier.accentTo} />
          </linearGradient>
          <radialGradient id={glowGrad} cx="50%" cy="50%" r="50%">
            <stop offset="70%" stopColor={rankTier.accentTo} stopOpacity="0.22" />
            <stop offset="100%" stopColor={rankTier.accentTo} stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="54" cy="54" r="52" fill={`url(#${glowGrad})`} />

        {/* Outer orbiting segmented motorsport ring */}
        <g className="hub-orbit-cw">
          <circle
            cx="54"
            cy="54"
            r="50"
            stroke={`url(#${bezelGrad})`}
            strokeOpacity="0.72"
            strokeWidth="1.6"
            strokeDasharray="18 7 5 7"
            strokeLinecap="round"
          />
        </g>

        {/* Inner subtle static calibration ring */}
        <circle
          cx="54"
          cy="54"
          r="45.5"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1"
          strokeDasharray="2 4"
        />

        {/* Cardinal precision brackets (Top, Left, Right) */}
        <path d="M48 3.5 L54 1.5 L60 3.5" stroke={rankTier.accentTo} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="2" y1="54" x2="6.5" y2="54" stroke={rankTier.accentTo} strokeOpacity="0.7" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="101.5" y1="54" x2="106" y2="54" stroke={rankTier.accentTo} strokeOpacity="0.7" strokeWidth="1.8" strokeLinecap="round" />
      </svg>

      {/* Chamfered Metallic Bezel Housing around BrandEmblem */}
      <div
        className="relative -mt-1 p-[2.5px] rounded-[22px] shadow-[0_16px_34px_-8px_rgba(0,0,0,0.9)]"
        style={{
          background: `linear-gradient(145deg, #ffffffaa 0%, ${rankTier.accentTo} 34%, ${rankTier.accentFrom} 72%, ${rankTier.accentTo} 100%)`,
        }}
      >
        <div className="relative rounded-[19.5px] bg-[#07070c] p-[2px] overflow-hidden">
          <BrandEmblem size={74} className="rounded-[17.5px]" />
          {/* Top-left subtle glossy glass reflection */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[17.5px]"
            style={{
              background:
                'linear-gradient(135deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.03) 36%, transparent 55%)',
            }}
          />
        </div>
      </div>

      {/* Sculpted Beveled Level Crest Plate anchored at bottom center */}
      <div
        className="absolute bottom-0 left-1/2 -translate-x-1/2 p-[1.5px] rounded-lg shadow-[0_8px_20px_-4px_rgba(0,0,0,0.95)]"
        style={{
          background: `linear-gradient(135deg, #ffffffcc 0%, ${rankTier.accentTo} 45%, ${rankTier.accentFrom} 100%)`,
        }}
      >
        <div className="px-2.5 py-[2px] rounded-[6.5px] bg-[#0a0910] flex items-center gap-1 whitespace-nowrap">
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{
              backgroundColor: rankTier.accentTo,
              boxShadow: `0 0 6px ${rankTier.accentTo}`,
            }}
          />
          <span className="font-mono-num text-[10px] font-black tracking-[0.06em] text-white">
            LVL {level}
          </span>
        </div>
      </div>
    </div>
  );
};

/**
 * Bespoke sculpted Achievement Medallion with a unique vector emblem for each trophy ID.
 */
export const TrophyMedallion: React.FC<{
  achievementId: string;
  unlocked: boolean;
  size?: number;
}> = ({ achievementId, unlocked, size = 46 }) => {
  const uid = useId().replace(/:/g, '');
  const rimId = `tm-rim-${uid}`;
  const plateId = `tm-plate-${uid}`;
  const iconId = `tm-icon-${uid}`;
  const glareId = `tm-glare-${uid}`;
  const clipId = `tm-clip-${uid}`;

  // Distinct rich metallic accents per unlocked trophy
  const paletteMap: Record<
    string,
    { rimLight: string; rimMid: string; rimDark: string; iconLight: string; iconMid: string }
  > = {
    'first-launch': {
      rimLight: '#fef08a',
      rimMid: '#f59e0b',
      rimDark: '#92400e',
      iconLight: '#ffffff',
      iconMid: '#fbbf24',
    },
    'explorer-3': {
      rimLight: '#bae6fd',
      rimMid: '#0ea5e9',
      rimDark: '#0c4a6e',
      iconLight: '#ecfeff',
      iconMid: '#38bdf8',
    },
    'collector-fav': {
      rimLight: '#fde68a',
      rimMid: '#f97316',
      rimDark: '#7c2d12',
      iconLight: '#fffbeb',
      iconMid: '#fb923c',
    },
    'high-roller': {
      rimLight: '#fef9c3',
      rimMid: '#eab308',
      rimDark: '#854d0e',
      iconLight: '#ffffff',
      iconMid: '#facc15',
    },
    'speed-demon': {
      rimLight: '#a7f3d0',
      rimMid: '#10b981',
      rimDark: '#064e3b',
      iconLight: '#ecfdf5',
      iconMid: '#34d399',
    },
    'veteran-5': {
      rimLight: '#fecaca',
      rimMid: '#ef4444',
      rimDark: '#7f1d1d',
      iconLight: '#fef08a',
      iconMid: '#fb923c',
    },
    'bridge-master': {
      rimLight: '#fed7aa',
      rimMid: '#ff5a00',
      rimDark: '#7c2d12',
      iconLight: '#fff7ed',
      iconMid: '#fb923c',
    },
  };

  const p = unlocked
    ? paletteMap[achievementId] ?? paletteMap['first-launch']
    : {
        rimLight: '#52525b',
        rimMid: '#33333d',
        rimDark: '#16161d',
        iconLight: '#71717a',
        iconMid: '#52525b',
      };

  const renderGlyph = () => {
    switch (achievementId) {
      case 'first-launch':
        // Checkered racing flag & pole
        return (
          <g>
            <line x1="21" y1="19" x2="21" y2="45" stroke={`url(#${iconId})`} strokeWidth="2.4" strokeLinecap="round" />
            <path
              d="M22.5 20.5 C27 18.5 32 22.5 41 20 L41 34 C32 36.5 27 32.5 22.5 34.5 Z"
              fill={`url(#${iconId})`}
              opacity="0.22"
            />
            <rect x="23" y="20.5" width="4.5" height="4.5" fill={`url(#${iconId})`} />
            <rect x="32" y="21" width="4.5" height="4.5" fill={`url(#${iconId})`} />
            <rect x="27.5" y="25" width="4.5" height="4.5" fill={`url(#${iconId})`} />
            <rect x="36.5" y="25.5" width="4.5" height="4.5" fill={`url(#${iconId})`} />
            <rect x="23" y="29.5" width="4.5" height="4.5" fill={`url(#${iconId})`} />
            <rect x="32" y="30" width="4.5" height="4.5" fill={`url(#${iconId})`} />
          </g>
        );
      case 'explorer-3':
        // Precision Compass Rose
        return (
          <g>
            <circle cx="32" cy="32" r="12.5" stroke={`url(#${iconId})`} strokeWidth="1.8" strokeOpacity="0.6" />
            <polygon points="32,17.5 35.8,29.5 32,32 28.2,29.5" fill={`url(#${iconId})`} />
            <polygon points="32,46.5 35.8,34.5 32,32 28.2,34.5" fill={p.iconMid} opacity="0.55" />
            <polygon points="18.5,32 29,29 32,32 29,35" fill={p.iconMid} opacity="0.7" />
            <polygon points="45.5,32 35,29 32,32 35,35" fill={p.iconMid} opacity="0.7" />
            <circle cx="32" cy="32" r="2.6" fill="#09090f" stroke={p.iconLight} strokeWidth="1.4" />
          </g>
        );
      case 'collector-fav':
        // Faceted Championship Star
        return (
          <g>
            <polygon
              points="32,17 36.2,26.4 46.4,27.5 38.8,34.4 41,44.4 32,39.2 23,44.4 25.2,34.4 17.6,27.5 27.8,26.4"
              fill={`url(#${iconId})`}
            />
            <polygon points="32,22 34.4,28.5 32,35.5 29.6,28.5" fill="#ffffff" opacity="0.45" />
          </g>
        );
      case 'high-roller':
        // Royal 3-Spire Crown
        return (
          <g>
            <path
              d="M17.5 40 L19.5 24 L26.5 30 L32 20 L37.5 30 L44.5 24 L46.5 40 Z"
              fill={`url(#${iconId})`}
              strokeLinejoin="round"
            />
            <rect x="18" y="41.5" width="28" height="3.2" rx="1.6" fill={p.iconLight} />
            <circle cx="32" cy="34" r="2.4" fill="#0b0910" />
            <circle cx="32" cy="18.2" r="1.8" fill={p.iconLight} />
          </g>
        );
      case 'speed-demon':
        // Lightning Bolt + Tachometer Arc
        return (
          <g>
            <path
              d="M19 36 A14 14 0 1 1 45 36"
              stroke={p.iconMid}
              strokeOpacity="0.5"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <polygon points="34.5,17 22.5,33.5 31.2,33.5 28.8,47 41.8,29.5 32.8,29.5" fill={`url(#${iconId})`} />
          </g>
        );
      case 'veteran-5':
        // Crossed Laurel & Shield Medal
        return (
          <g>
            <path
              d="M21 24 C17 31 19 39 27 43.5 M43 24 C47 31 45 39 37 43.5"
              stroke={`url(#${iconId})`}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <polygon points="32,19 40,24 39,34.5 32,40.5 25,34.5 24,24" fill={`url(#${iconId})`} />
            <polygon points="32,24 35.5,30 32,35.5 28.5,30" fill="#09090f" opacity="0.55" />
          </g>
        );
      case 'bridge-master':
      default:
        // Monster Wheel & Stunt Ramp Arch
        return (
          <g>
            <path d="M16 42 Q32 29 48 42" stroke={p.iconMid} strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="32" cy="28" r="9.5" stroke={`url(#${iconId})`} strokeWidth="3.2" />
            <circle cx="32" cy="28" r="3.6" fill={p.iconLight} />
            <line x1="32" y1="18.5" x2="32" y2="23" stroke={p.iconLight} strokeWidth="2" />
            <line x1="32" y1="33" x2="32" y2="37.5" stroke={p.iconLight} strokeWidth="2" />
            <line x1="22.5" y1="28" x2="27" y2="28" stroke={p.iconLight} strokeWidth="2" />
            <line x1="37" y1="28" x2="41.5" y2="28" stroke={p.iconLight} strokeWidth="2" />
          </g>
        );
    }
  };

  return (
    <span
      className="relative inline-flex items-center justify-center shrink-0 select-none"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="overflow-visible">
        <defs>
          <linearGradient id={rimId} x1="8%" y1="6%" x2="92%" y2="94%">
            <stop offset="0%" stopColor={p.rimLight} />
            <stop offset="44%" stopColor={p.rimMid} />
            <stop offset="100%" stopColor={p.rimDark} />
          </linearGradient>
          <linearGradient id={plateId} x1="15%" y1="0%" x2="85%" y2="100%">
            <stop offset="0%" stopColor={unlocked ? '#1a1724' : '#13131a'} />
            <stop offset="100%" stopColor="#08080d" />
          </linearGradient>
          <linearGradient id={iconId} x1="15%" y1="0%" x2="85%" y2="100%">
            <stop offset="0%" stopColor={p.iconLight} />
            <stop offset="100%" stopColor={p.iconMid} />
          </linearGradient>
          <linearGradient id={glareId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity={unlocked ? 0.3 : 0.1} />
            <stop offset="50%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <clipPath id={clipId}>
            <polygon points="32,5 54,17.5 54,46.5 32,59 10,46.5 10,17.5" />
          </clipPath>
        </defs>

        {/* Outer hexagonal armored medallion bevel */}
        <polygon
          points="32,5 54,17.5 54,46.5 32,59 10,46.5 10,17.5"
          fill={`url(#${rimId})`}
          stroke="#050509"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        {/* Recessed inner plate */}
        <polygon
          points="32,10.5 49,20.2 49,43.8 32,53.5 15,43.8 15,20.2"
          fill={`url(#${plateId})`}
          stroke={p.rimLight}
          strokeOpacity={unlocked ? 0.45 : 0.16}
          strokeWidth="1"
        />

        {renderGlyph()}

        {/* Specular top-left glass reflection */}
        <path d="M8 6 L40 4 L18 54 L8 46 Z" fill={`url(#${glareId})`} clipPath={`url(#${clipId})`} />
      </svg>
    </span>
  );
};

/**
 * Sculpted Metallic Skill Bounty Crosshair-Crest tinted by Bronze / Silver / Gold tier.
 */
export const BountyTierCrest: React.FC<{
  tier?: 'Bronze' | 'Silver' | 'Gold';
  size?: number;
  className?: string;
}> = ({ tier = 'Bronze', size = 44, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const rimId = `bc-rim-${uid}`;
  const coreId = `bc-core-${uid}`;

  const colors =
    tier === 'Gold'
      ? { light: '#fef08a', mid: '#f59e0b', dark: '#78350f', core: '#fde047' }
      : tier === 'Silver'
      ? { light: '#f1f5f9', mid: '#94a3b8', dark: '#334155', core: '#38bdf8' }
      : { light: '#fed7aa', mid: '#ff6a00', dark: '#7c2d12', core: '#ff8a2b' };

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={rimId} x1="10%" y1="6%" x2="90%" y2="94%">
            <stop offset="0%" stopColor={colors.light} />
            <stop offset="48%" stopColor={colors.mid} />
            <stop offset="100%" stopColor={colors.dark} />
          </linearGradient>
          <linearGradient id={coreId} x1="20%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor={colors.core} />
          </linearGradient>
        </defs>

        {/* Chamfered octagon armor housing */}
        <polygon
          points="22,6 42,6 58,22 58,42 42,58 22,58 6,42 6,22"
          fill={`url(#${rimId})`}
          stroke="#050509"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <polygon
          points="24,11 40,11 53,24 53,40 40,53 24,53 11,40 11,24"
          fill="#0b0b12"
          stroke={colors.light}
          strokeOpacity="0.35"
          strokeWidth="0.9"
        />
        {/* Precision target rings & crosshairs */}
        <circle cx="32" cy="32" r="14" stroke={`url(#${rimId})`} strokeWidth="2.2" strokeDasharray="16 6" />
        <circle cx="32" cy="32" r="7.5" stroke={colors.core} strokeOpacity="0.85" strokeWidth="1.8" />
        <line x1="32" y1="13.5" x2="32" y2="21.5" stroke={colors.light} strokeWidth="2.2" strokeLinecap="round" />
        <line x1="32" y1="42.5" x2="32" y2="50.5" stroke={colors.light} strokeWidth="2.2" strokeLinecap="round" />
        <line x1="13.5" y1="32" x2="21.5" y2="32" stroke={colors.light} strokeWidth="2.2" strokeLinecap="round" />
        <line x1="42.5" y1="32" x2="50.5" y2="32" stroke={colors.light} strokeWidth="2.2" strokeLinecap="round" />
        {/* Illuminated bullseye diamond */}
        <polygon points="32,27.5 36.5,32 32,36.5 27.5,32" fill={`url(#${coreId})`} />
      </svg>
    </span>
  );
};
