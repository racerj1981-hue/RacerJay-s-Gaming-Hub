import React, { useId } from 'react';
import { HUB_RANK_TIERS, RankTier } from '../utils/rankCelebration';

export interface RankBadgeProps {
  tier: RankTier;
  level?: number;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  locked?: boolean;
  cleared?: boolean;
  celebrating?: boolean;
  className?: string;
}

const SIZE_PX: Record<NonNullable<RankBadgeProps['size']>, number> = {
  xs: 26,
  sm: 32,
  md: 50,
  lg: 68,
};

interface MetallicStops {
  rimLight: string;
  rimMid: string;
  rimDeep: string;
  rimBounce: string;
  plateTop: string;
  plateBottom: string;
  coreBright: string;
  coreMid: string;
  wingLight: string;
  wingDark: string;
  glow: string;
}

const TIER_METALS: MetallicStops[] = [
  // 0: Rookie Driver — Forged Copper-Bronze
  {
    rimLight: '#fed7aa',
    rimMid: '#ea580c',
    rimDeep: '#7c2d12',
    rimBounce: '#fdba74',
    plateTop: '#1e1613',
    plateBottom: '#0b0809',
    coreBright: '#ffedd5',
    coreMid: '#f97316',
    wingLight: '#fdba74',
    wingDark: '#9a3412',
    glow: 'rgba(249, 115, 22, 0.5)',
  },
  // 1: Street Runner — Burnished Titanium-Silver & Ember
  {
    rimLight: '#f8fafc',
    rimMid: '#94a3b8',
    rimDeep: '#334155',
    rimBounce: '#fcd34d',
    plateTop: '#171923',
    plateBottom: '#090a10',
    coreBright: '#fef3c7',
    coreMid: '#f97316',
    wingLight: '#e2e8f0',
    wingDark: '#475569',
    glow: 'rgba(245, 158, 11, 0.52)',
  },
  // 2: Drift Specialist — Electric Emerald-Jade
  {
    rimLight: '#d1fae5',
    rimMid: '#10b981',
    rimDeep: '#064e3b',
    rimBounce: '#6ee7b7',
    plateTop: '#0c1f19',
    plateBottom: '#060e0b',
    coreBright: '#ecfdf5',
    coreMid: '#34d399',
    wingLight: '#6ee7b7',
    wingDark: '#047857',
    glow: 'rgba(16, 185, 129, 0.55)',
  },
  // 3: Track Specialist — Anodized Cobalt-Cyan & Titanium
  {
    rimLight: '#bae6fd',
    rimMid: '#0ea5e9',
    rimDeep: '#0c4a6e',
    rimBounce: '#67e8f9',
    plateTop: '#0d1b2a',
    plateBottom: '#060c14',
    coreBright: '#ecfeff',
    coreMid: '#22d3ee',
    wingLight: '#7dd3fc',
    wingDark: '#0369a1',
    glow: 'rgba(56, 189, 248, 0.55)',
  },
  // 4: Apex Contender — Championship Forged Amber-Gold
  {
    rimLight: '#fef9c3',
    rimMid: '#f59e0b',
    rimDeep: '#78350f',
    rimBounce: '#fde047',
    plateTop: '#21190d',
    plateBottom: '#0b0806',
    coreBright: '#fffbeb',
    coreMid: '#fbbf24',
    wingLight: '#fde68a',
    wingDark: '#b45309',
    glow: 'rgba(251, 191, 36, 0.6)',
  },
  // 5: Turbo Ace — Plasma Violet & Amethyst Steel
  {
    rimLight: '#ede9fe',
    rimMid: '#8b5cf6',
    rimDeep: '#3b0764',
    rimBounce: '#c4b5fd',
    plateTop: '#1a1129',
    plateBottom: '#090612',
    coreBright: '#f5f3ff',
    coreMid: '#a78bfa',
    wingLight: '#ddd6fe',
    wingDark: '#6d28d9',
    glow: 'rgba(139, 92, 246, 0.6)',
  },
  // 6: Pro Circuit Driver — Armored Crimson-Ruby & Gold
  {
    rimLight: '#fecaca',
    rimMid: '#ef4444',
    rimDeep: '#7f1d1d',
    rimBounce: '#fbbf24',
    plateTop: '#220e14',
    plateBottom: '#0b0608',
    coreBright: '#fef08a',
    coreMid: '#f43f5e',
    wingLight: '#fde047',
    wingDark: '#b91c1c',
    glow: 'rgba(239, 68, 68, 0.62)',
  },
  // 7: Velocity Master — Glacial Sapphire-Diamond
  {
    rimLight: '#dbeafe',
    rimMid: '#3b82f6',
    rimDeep: '#1e3a8a',
    rimBounce: '#93c5fd',
    plateTop: '#0d1730',
    plateBottom: '#060a16',
    coreBright: '#ffffff',
    coreMid: '#60a5fa',
    wingLight: '#bfdbfe',
    wingDark: '#1d4ed8',
    glow: 'rgba(59, 130, 246, 0.65)',
  },
  // 8: Grand Prix Legend — Imperial Solar-Gold & Platinum
  {
    rimLight: '#ffffff',
    rimMid: '#fde047',
    rimDeep: '#92400e',
    rimBounce: '#fef08a',
    plateTop: '#241b0a',
    plateBottom: '#0c0804',
    coreBright: '#ffffff',
    coreMid: '#facc15',
    wingLight: '#fef9c3',
    wingDark: '#d97706',
    glow: 'rgba(250, 204, 21, 0.72)',
  },
  // 9: Hypernova Champion — Solar Magenta-Rose & Gold
  {
    rimLight: '#fce7f3',
    rimMid: '#ec4899',
    rimDeep: '#831843',
    rimBounce: '#fde047',
    plateTop: '#270d1d',
    plateBottom: '#0e050b',
    coreBright: '#ffffff',
    coreMid: '#f472b6',
    wingLight: '#fbcfe8',
    wingDark: '#be185d',
    glow: 'rgba(236, 72, 153, 0.7)',
  },
  // 10: Obsidian Overlord — Obsidian-Gold & Molten Crimson Core
  {
    rimLight: '#fef08a',
    rimMid: '#dc2626',
    rimDeep: '#18181b',
    rimBounce: '#f59e0b',
    plateTop: '#181216',
    plateBottom: '#050507',
    coreBright: '#fef9c3',
    coreMid: '#ef4444',
    wingLight: '#fcd34d',
    wingDark: '#7f1d1d',
    glow: 'rgba(220, 38, 38, 0.72)',
  },
  // 11: Immortal Apex — Celestial Diamond & Prismatic Gold Halo
  {
    rimLight: '#ffffff',
    rimMid: '#22d3ee',
    rimDeep: '#0e7490',
    rimBounce: '#fef08a',
    plateTop: '#0d222b',
    plateBottom: '#050b12',
    coreBright: '#ffffff',
    coreMid: '#67e8f9',
    wingLight: '#fef9c3',
    wingDark: '#0891b2',
    glow: 'rgba(103, 232, 249, 0.78)',
  },
];

const LOCKED_TIER_METALS: MetallicStops[] = TIER_METALS.map((m) => ({
  rimLight: '#7a7e8f',
  rimMid: '#3f4352',
  rimDeep: '#1b1d26',
  rimBounce: '#5b6073',
  plateTop: '#14151d',
  plateBottom: '#09090e',
  coreBright: '#8e93a6',
  coreMid: '#4c5163',
  wingLight: '#61667a',
  wingDark: '#262936',
  glow: m.glow.replace(/0\.\d+\)$/, '0.14)'),
}));

function getTierIndex(tier: RankTier): number {
  const idx = HUB_RANK_TIERS.findIndex((t) => t.title === tier.title);
  return idx >= 0 ? idx : 0;
}

/**
 * Multi-layered motorsport sculpted rank emblem across all 12 Hub Divisions.
 * Engineered to read crisply from 26px top-bar badges up to 68px profile showcases.
 */
export const RankBadge: React.FC<RankBadgeProps> = ({
  tier,
  level,
  size = 'md',
  locked = false,
  cleared = false,
  celebrating = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const tierIdx = getTierIndex(tier);
  const px = SIZE_PX[size];
  const m = locked
    ? LOCKED_TIER_METALS[tierIdx] ?? LOCKED_TIER_METALS[0]
    : TIER_METALS[tierIdx] ?? TIER_METALS[0];

  const rimGrad = `rb-rim-${uid}`;
  const plateGrad = `rb-plate-${uid}`;
  const coreGrad = `rb-core-${uid}`;
  const wingGrad = `rb-wing-${uid}`;
  const glareGrad = `rb-glare-${uid}`;
  const auraGrad = `rb-aura-${uid}`;
  const crestClip = `rb-clip-${uid}`;

  const renderTierShape = () => {
    switch (tierIdx) {
      case 0:
        // Tier 0 — Rookie Driver: Forged Bronze Shield + Twin Speed Chevrons
        return (
          <>
            <clipPath id={crestClip}>
              <path d="M32 6 L52 13 L50 35 C49 46 41 53 32 58 C23 53 15 46 14 35 L12 13 Z" />
            </clipPath>
            <path
              d="M32 6 L52 13 L50 35 C49 46 41 53 32 58 C23 53 15 46 14 35 L12 13 Z"
              fill={`url(#${rimGrad})`}
              stroke="#050509"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path d="M22 10.2 L32 6.8 L42 10.2 L39 13.5 L25 13.5 Z" fill={m.rimLight} opacity="0.7" />
            <path
              d="M32 11.5 L47 16.8 L45.4 34.4 C44.6 43 38.6 48.8 32 52.8 C25.4 48.8 19.4 43 18.6 34.4 L17 16.8 Z"
              fill={`url(#${plateGrad})`}
              stroke={m.rimLight}
              strokeOpacity="0.35"
              strokeWidth="0.9"
            />
            <line x1="32" y1="13" x2="32" y2="51" stroke={m.rimLight} strokeOpacity="0.1" strokeWidth="1" />
            <path
              d="M22.5 29.5 L32 21 L41.5 29.5 L41.5 34.5 L32 26.2 L22.5 34.5 Z"
              fill={`url(#${coreGrad})`}
            />
            <path
              d="M24.5 38 L32 31.5 L39.5 38 L39.5 42.2 L32 35.8 L24.5 42.2 Z"
              fill={`url(#${coreGrad})`}
              opacity="0.82"
            />
            <polygon points="32,14.5 34.8,17.5 32,20.5 29.2,17.5" fill={m.coreBright} />
            <path d="M10 10 L35 6 L18 52 L8 44 Z" fill={`url(#${glareGrad})`} clipPath={`url(#${crestClip})`} />
          </>
        );

      case 1:
        // Tier 1 — Street Runner: Titanium Aero Blade Shield
        return (
          <>
            <clipPath id={crestClip}>
              <path d="M32 5 L53 14 L50 37 L32 58 L14 37 L11 14 Z" />
            </clipPath>
            <path
              d="M13 18 L5 23 L8 31 L14 33 Z M51 18 L59 23 L56 31 L50 33 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M32 5 L53 14 L50 37 L32 58 L14 37 L11 14 Z"
              fill={`url(#${rimGrad})`}
              stroke="#050509"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path
              d="M32 10.5 L47.8 17.5 L45.3 35.2 L32 52 L18.7 35.2 L16.2 17.5 Z"
              fill={`url(#${plateGrad})`}
              stroke={m.rimLight}
              strokeOpacity="0.4"
              strokeWidth="0.9"
            />
            <path d="M21 26 L32 17.5 L43 26 L40.5 30 L32 23.2 L23.5 30 Z" fill={`url(#${coreGrad})`} />
            <path d="M22.5 34.5 L32 26.8 L41.5 34.5 L39 38.5 L32 32.5 L25 38.5 Z" fill={`url(#${coreGrad})`} />
            <polygon points="32,37 36,43 32,48.5 28,43" fill={m.coreBright} />
            <path d="M9 10 L36 4 L19 52 L8 42 Z" fill={`url(#${glareGrad})`} clipPath={`url(#${crestClip})`} />
          </>
        );

      case 2:
        // Tier 2 — Drift Specialist: Emerald-Jade Swept Drift Blades + Split Arrow Core
        return (
          <>
            <clipPath id={crestClip}>
              <path d="M32 6 L51 15 L48 39 L32 58 L16 39 L13 15 Z" />
            </clipPath>
            <path
              d="M14 19 L4 16 L8 28 L15 30 Z M50 19 L60 16 L56 28 L49 30 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M32 6 L51 15 L48 39 L32 58 L16 39 L13 15 Z"
              fill={`url(#${rimGrad})`}
              stroke="#050509"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <path
              d="M32 11.5 L46 18.2 L43.5 37 L32 51.8 L20.5 37 L18 18.2 Z"
              fill={`url(#${plateGrad})`}
              stroke={m.rimLight}
              strokeOpacity="0.45"
              strokeWidth="0.9"
            />
            <path d="M21 38 L30 19 L35 19 L26 38 Z" fill={`url(#${coreGrad})`} />
            <path d="M31 44 L40 24 L44 24 L35 44 Z" fill={m.coreBright} opacity="0.9" />
            <circle cx="32" cy="16" r="2.2" fill={m.coreBright} />
            <path d="M10 9 L36 6 L18 52 L8 44 Z" fill={`url(#${glareGrad})`} clipPath={`url(#${crestClip})`} />
          </>
        );

      case 3:
        // Tier 3 — Track Specialist: Anodized Cobalt-Cyan Winged Octagon + Apex Diamond Core
        return (
          <>
            <clipPath id={crestClip}>
              <polygon points="32,6 49,15 51,37 32,57 13,37 15,15" />
            </clipPath>
            <path
              d="M15 20 L3.5 14 L6.5 25 L13.5 27 Z M13.5 29 L5.5 30 L9.5 38 L15 37 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path
              d="M49 20 L60.5 14 L57.5 25 L50.5 27 Z M50.5 29 L58.5 30 L54.5 38 L49 37 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <polygon
              points="32,6 49,15 51,37 32,57 13,37 15,15"
              fill={`url(#${rimGrad})`}
              stroke="#050509"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <polygon
              points="32,11.5 44.5,18.2 46,35 32,50.8 18,35 19.5,18.2"
              fill={`url(#${plateGrad})`}
              stroke={m.rimLight}
              strokeOpacity="0.45"
              strokeWidth="0.9"
            />
            <line x1="21" y1="31" x2="43" y2="31" stroke={m.rimMid} strokeOpacity="0.35" strokeWidth="1" />
            <line x1="32" y1="16" x2="32" y2="46" stroke={m.rimMid} strokeOpacity="0.35" strokeWidth="1" />
            <polygon points="32,18.5 42,31 32,43.5 22,31" fill={`url(#${coreGrad})`} />
            <polygon points="32,18.5 42,31 32,31" fill="#ffffff" opacity="0.45" />
            <polygon points="32,24 36.8,31 32,38 27.2,31" fill={m.plateTop} opacity="0.55" />
            <polygon points="32,26.8 34.8,31 32,35.2 29.2,31" fill={m.coreBright} />
            <path d="M11 8 L38 5 L20 52 L9 44 Z" fill={`url(#${glareGrad})`} clipPath={`url(#${crestClip})`} />
          </>
        );

      case 4:
        // Tier 4 — Apex Contender: Forged Championship Gold Winged Crest + 4-Point Star
        return (
          <>
            <clipPath id={crestClip}>
              <path d="M32 5 L50 13 L52 35 L32 58 L12 35 L14 13 Z" />
            </clipPath>
            <path
              d="M15 17 L2.5 11 L6 23 L13 25 Z M13.5 27 L4.5 28 L8.5 37 L14.5 36.5 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path
              d="M49 17 L61.5 11 L58 23 L51 25 Z M50.5 27 L59.5 28 L55.5 37 L49.5 36.5 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <polygon
              points="26,9 32,3 38,9 35,12 29,12"
              fill={`url(#${rimGrad})`}
              stroke="#050509"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path
              d="M32 6.5 L50 14 L51.5 35.5 L32 58 L12.5 35.5 L14 14 Z"
              fill={`url(#${rimGrad})`}
              stroke="#050509"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <path
              d="M32 12 L45.2 17.8 L46.4 33.8 L32 51.5 L17.6 33.8 L18.8 17.8 Z"
              fill={`url(#${plateGrad})`}
              stroke={m.rimLight}
              strokeOpacity="0.48"
              strokeWidth="0.95"
            />
            <path d="M21 37.5 L32 45.5 L43 37.5 L41 41.5 L32 48.2 L23 41.5 Z" fill={`url(#${coreGrad})`} opacity="0.88" />
            <path
              d="M32 16 L35.8 26.2 L45.5 29.5 L35.8 32.8 L32 43 L28.2 32.8 L18.5 29.5 L28.2 26.2 Z"
              fill={`url(#${coreGrad})`}
            />
            <polygon points="32,23.5 34.5,29.5 32,35.5 29.5,29.5" fill={m.coreBright} />
            <path d="M10 8 L38 5 L20 53 L8 43 Z" fill={`url(#${glareGrad})`} clipPath={`url(#${crestClip})`} />
          </>
        );

      case 5:
        // Tier 5 — Turbo Ace: Plasma Violet Turbine Shield + Lightning Wing Bolts
        return (
          <>
            <clipPath id={crestClip}>
              <polygon points="32,5 52,16 49,40 32,58 15,40 12,16" />
            </clipPath>
            <path
              d="M14 18 L2 12 L7 25 L14 26 Z M14 29 L4 32 L10 41 L16 38 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path
              d="M50 18 L62 12 L57 25 L50 26 Z M50 29 L60 32 L54 41 L48 38 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <polygon
              points="32,5 52,16 49,40 32,58 15,40 12,16"
              fill={`url(#${rimGrad})`}
              stroke="#050509"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <polygon
              points="32,10.8 46.5,19 44,37.8 32,52 20,37.8 17.5,19"
              fill={`url(#${plateGrad})`}
              stroke={m.rimLight}
              strokeOpacity="0.52"
              strokeWidth="1"
            />
            {/* Turbo rotor ring & bolt */}
            <circle cx="32" cy="31" r="10.5" stroke={`url(#${coreGrad})`} strokeWidth="2.4" fill="none" />
            <path d="M34 19 L25 32 L32 32 L29 44 L39 30 L32 30 Z" fill={m.coreBright} />
            <path d="M10 8 L38 5 L20 53 L8 43 Z" fill={`url(#${glareGrad})`} clipPath={`url(#${crestClip})`} />
          </>
        );

      case 6:
        // Tier 6 — Pro Circuit Driver: Crimson-Ruby & Gold Armored Hex Crest + Triple Chevrons
        return (
          <>
            <clipPath id={crestClip}>
              <polygon points="32,6 51,16 51,39 32,58 13,39 13,16" />
            </clipPath>
            <path
              d="M14 17 L2 10 L5.5 22.5 L13.5 24.5 Z M13 26.5 L3 27 L7 36.5 L13.5 35.5 Z M14 38 L7 43 L13 48 L19 44 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            <path
              d="M50 17 L62 10 L58.5 22.5 L50.5 24.5 Z M51 26.5 L61 27 L57 36.5 L50.5 35.5 Z M50 38 L57 43 L51 48 L45 44 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            <polygon
              points="32,6 51,16 51,39 32,58 13,39 13,16"
              fill={`url(#${rimGrad})`}
              stroke="#050509"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <polygon
              points="32,11 46,18.6 46,36.8 32,51.8 18,36.8 18,18.6"
              fill={`url(#${plateGrad})`}
              stroke={m.rimBounce}
              strokeOpacity="0.72"
              strokeWidth="1.2"
            />
            <polygon points="32,13.5 36.5,18 32,22.5 27.5,18" fill={`url(#${coreGrad})`} />
            <polygon points="32,15.5 34.3,18 32,20.5 29.7,18" fill="#ffffff" opacity="0.8" />
            <path d="M22 27.5 L32 21.5 L42 27.5 L42 31.2 L32 25.4 L22 31.2 Z" fill={m.rimBounce} />
            <path d="M22 34.5 L32 28.5 L42 34.5 L42 38.2 L32 32.4 L22 38.2 Z" fill={`url(#${coreGrad})`} />
            <path d="M24 41.2 L32 36 L40 41.2 L40 44.5 L32 39.5 L24 44.5 Z" fill={m.rimBounce} opacity="0.9" />
            <path d="M11 8 L39 5 L20 53 L9 44 Z" fill={`url(#${glareGrad})`} clipPath={`url(#${crestClip})`} />
          </>
        );

      case 7:
        // Tier 7 — Velocity Master: Sapphire Prism Shield + Twin Jet Fins
        return (
          <>
            <clipPath id={crestClip}>
              <polygon points="32,4 52,18 48,42 32,59 16,42 12,18" />
            </clipPath>
            <path
              d="M14 19 L2 9 L6 24 L14 26 Z M13 28 L3 30 L8 40 L16 38 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            <path
              d="M50 19 L62 9 L58 24 L50 26 Z M51 28 L61 30 L56 40 L48 38 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            <polygon
              points="32,4 52,18 48,42 32,59 16,42 12,18"
              fill={`url(#${rimGrad})`}
              stroke="#050509"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <polygon
              points="32,10 46.5,20 43.2,39.5 32,52.8 20.8,39.5 17.5,20"
              fill={`url(#${plateGrad})`}
              stroke={m.rimLight}
              strokeOpacity="0.6"
              strokeWidth="1.05"
            />
            {/* Faceted diamond spire */}
            <polygon points="32,15 43,31 32,48 21,31" fill={`url(#${coreGrad})`} />
            <polygon points="32,15 43,31 32,31" fill="#ffffff" opacity="0.55" />
            <polygon points="32,22 37.5,31 32,40 26.5,31" fill="#ffffff" opacity="0.88" />
            <polygon points="32,26 35,31 32,36 29,31" fill={m.rimMid} />
            <path d="M11 8 L39 5 L20 53 L9 44 Z" fill={`url(#${glareGrad})`} clipPath={`url(#${crestClip})`} />
          </>
        );

      case 8:
        // Tier 8 — Grand Prix Legend: Imperial Solar-Gold & Platinum Crowned Crest
        return (
          <>
            <clipPath id={crestClip}>
              <path d="M32 13 L51 20 L49.5 41 L32 60 L14.5 41 L13 20 Z" />
            </clipPath>
            <path
              d="M15 21 L2 12 L5 24 L13.5 26 Z M13.5 28.5 L2.5 28 L6.5 37.5 L14 36.5 Z M15 39.5 L7.5 44 L14 50 L20.5 46 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            <path
              d="M49 21 L62 12 L59 24 L50.5 26 Z M50.5 28.5 L61.5 28 L57.5 37.5 L50 36.5 Z M49 39.5 L56.5 44 L50 50 L43.5 46 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            <path
              d="M21 15 L19.5 6.5 L26.5 11.2 L32 3.5 L37.5 11.2 L44.5 6.5 L43 15 Z"
              fill={`url(#${rimGrad})`}
              stroke="#050509"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <circle cx="32" cy="4.2" r="1.8" fill="#ffffff" />
            <circle cx="20" cy="7.2" r="1.2" fill={m.coreBright} />
            <circle cx="44" cy="7.2" r="1.2" fill={m.coreBright} />
            <path
              d="M32 13 L51 20 L49.5 41 L32 60 L14.5 41 L13 20 Z"
              fill={`url(#${rimGrad})`}
              stroke="#050509"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <path
              d="M32 18 L46 23.2 L44.8 39 L32 54 L19.2 39 L18 23.2 Z"
              fill={`url(#${plateGrad})`}
              stroke={m.rimLight}
              strokeOpacity="0.6"
              strokeWidth="1.1"
            />
            <path
              d="M32 20.5 L35.2 29.8 L44.5 33.5 L35.2 37.2 L32 46.8 L28.8 37.2 L19.5 33.5 L28.8 29.8 Z"
              fill={`url(#${coreGrad})`}
            />
            <polygon points="32,26 38.2,33.5 32,41 25.8,33.5" fill="#ffffff" opacity="0.92" />
            <polygon points="32,26 38.2,33.5 32,33.5" fill="#fef08a" />
            <polygon points="32,29.5 35.2,33.5 32,37.5 28.8,33.5" fill={m.coreMid} />
            <path d="M24 44.5 L32 50.5 L40 44.5 L38.5 47.6 L32 52.5 L25.5 47.6 Z" fill={m.coreBright} opacity="0.85" />
            <path d="M11 13 L40 11 L21 56 L10 47 Z" fill={`url(#${glareGrad})`} clipPath={`url(#${crestClip})`} />
          </>
        );

      case 9:
        // Tier 9 — Hypernova Champion: Solar Magenta-Rose & Gold Burst Star Crest
        return (
          <>
            <clipPath id={crestClip}>
              <polygon points="32,10 52,20 49,42 32,60 15,42 12,20" />
            </clipPath>
            <path
              d="M14 20 L1 10 L5 24 L14 26 Z M13 28 L2 31 L7 40 L15 38 Z M16 42 L9 48 L17 52 L22 47 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <path
              d="M50 20 L63 10 L59 24 L50 26 Z M51 28 L62 31 L57 40 L49 38 Z M48 42 L55 48 L47 52 L42 47 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <polygon
              points="25,12 32,3 39,12 32,16"
              fill={m.rimBounce}
              stroke="#050509"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <polygon
              points="32,10 52,20 49,42 32,60 15,42 12,20"
              fill={`url(#${rimGrad})`}
              stroke="#050509"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <polygon
              points="32,15.5 46.5,23 44.2,39.8 32,53.8 19.8,39.8 17.5,23"
              fill={`url(#${plateGrad})`}
              stroke={m.rimBounce}
              strokeOpacity="0.7"
              strokeWidth="1.15"
            />
            {/* 8-point Hypernova burst */}
            <path
              d="M32 19 L34.8 29 L44.5 26.5 L37.5 34 L44.5 41.5 L34.8 39 L32 49 L29.2 39 L19.5 41.5 L26.5 34 L19.5 26.5 L29.2 29 Z"
              fill={`url(#${coreGrad})`}
            />
            <circle cx="32" cy="34" r="4.2" fill="#ffffff" />
            <circle cx="32" cy="34" r="2.1" fill={m.rimBounce} />
            <path d="M11 12 L40 10 L21 56 L10 47 Z" fill={`url(#${glareGrad})`} clipPath={`url(#${crestClip})`} />
          </>
        );

      case 10:
        // Tier 10 — Obsidian Overlord: Obsidian-Gold Armored Fortress Crest + Molten Core
        return (
          <>
            <clipPath id={crestClip}>
              <path d="M32 11 L52 17 L50 40 L32 60 L14 40 L12 17 Z" />
            </clipPath>
            {/* Armored obsidian-gold horns */}
            <path
              d="M17 17 L10 4 L23 12 Z M47 17 L54 4 L41 12 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M14 21 L2 14 L5 27 L13 28 Z M13 31 L3 34 L9 44 L15 41 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            <path
              d="M50 21 L62 14 L59 27 L51 28 Z M51 31 L61 34 L55 44 L49 41 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            <path
              d="M32 11 L52 17 L50 40 L32 60 L14 40 L12 17 Z"
              fill={`url(#${rimGrad})`}
              stroke="#050509"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path
              d="M32 16 L46.5 20.6 L44.8 38.4 L32 54 L19.2 38.4 L17.5 20.6 Z"
              fill={`url(#${plateGrad})`}
              stroke={m.rimLight}
              strokeOpacity="0.72"
              strokeWidth="1.2"
            />
            {/* Twin gold fangs + crimson core */}
            <path d="M21 24 L32 34 L43 24 L43 29.5 L32 39.5 L21 29.5 Z" fill={m.wingLight} />
            <polygon points="32,20 37.5,27 32,34 26.5,27" fill={`url(#${coreGrad})`} />
            <polygon points="32,39 38,45 32,51 26,45" fill={`url(#${coreGrad})`} />
            <circle cx="32" cy="27" r="2.2" fill="#ffffff" />
            <path d="M11 12 L40 10 L21 56 L10 47 Z" fill={`url(#${glareGrad})`} clipPath={`url(#${crestClip})`} />
          </>
        );

      case 11:
      default:
        // Tier 11 — Immortal Apex: Celestial Diamond Halo + Sovereign Triple-Crown + Prismatic Core
        return (
          <>
            <clipPath id={crestClip}>
              <path d="M32 13 L52 21 L49.5 42 L32 60 L14.5 42 L12 21 Z" />
            </clipPath>
            {/* Celestial halo ring */}
            <circle
              cx="32"
              cy="34"
              r="26.5"
              stroke={m.rimBounce}
              strokeOpacity={locked ? 0.2 : 0.65}
              strokeWidth="1.5"
              strokeDasharray="4 3"
              fill="none"
            />
            {/* Sovereign quad wings */}
            <path
              d="M14 21 L1 10 L5 24 L13 26 Z M13 28 L1.5 29 L6 39 L14 37 Z M15 40 L7 46 L15 52 L21 47 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <path
              d="M50 21 L63 10 L59 24 L51 26 Z M51 28 L62.5 29 L58 39 L50 37 Z M49 40 L57 46 L49 52 L43 47 Z"
              fill={`url(#${wingGrad})`}
              stroke="#050509"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            {/* Grand 5-point celestial crown */}
            <path
              d="M19 15.5 L17 6.5 L24.5 11.5 L32 2.5 L39.5 11.5 L47 6.5 L45 15.5 Z"
              fill={m.rimBounce}
              stroke="#050509"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            <circle cx="32" cy="3.2" r="2.2" fill="#ffffff" />
            <circle cx="17.5" cy="7.2" r="1.4" fill="#ffffff" />
            <circle cx="46.5" cy="7.2" r="1.4" fill="#ffffff" />
            {/* Prismatic shield frame */}
            <path
              d="M32 13 L52 21 L49.5 42 L32 60 L14.5 42 L12 21 Z"
              fill={`url(#${rimGrad})`}
              stroke="#050509"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <path
              d="M32 18.2 L46.5 24.2 L44.5 40 L32 54.2 L19.5 40 L17.5 24.2 Z"
              fill={`url(#${plateGrad})`}
              stroke="#ffffff"
              strokeOpacity="0.72"
              strokeWidth="1.15"
            />
            {/* Celestial diamond star */}
            <path
              d="M32 19.5 L35.8 30.2 L46 34 L35.8 37.8 L32 48.5 L28.2 37.8 L18 34 L28.2 30.2 Z"
              fill={`url(#${coreGrad})`}
            />
            <polygon points="32,24.5 39,34 32,43.5 25,34" fill="#ffffff" opacity="0.95" />
            <polygon points="32,24.5 39,34 32,34" fill={m.rimBounce} opacity="0.8" />
            <polygon points="32,29 35.5,34 32,39 28.5,34" fill={m.rimMid} />
            <path d="M11 13 L40 11 L21 56 L10 47 Z" fill={`url(#${glareGrad})`} clipPath={`url(#${crestClip})`} />
          </>
        );
    }
  };

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        celebrating ? 'hub-crest-celebrate' : ''
      } ${className}`}
      style={{ width: px, height: px }}
      title={level ? `${tier.title} · Level ${level}` : tier.title}
    >
      <svg
        width={px}
        height={px}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="overflow-visible block"
      >
        <defs>
          <linearGradient id={rimGrad} x1="8%" y1="4%" x2="92%" y2="96%">
            <stop offset="0%" stopColor={m.rimLight} />
            <stop offset="36%" stopColor={m.rimMid} />
            <stop offset="72%" stopColor={m.rimDeep} />
            <stop offset="100%" stopColor={m.rimBounce} />
          </linearGradient>

          <linearGradient id={plateGrad} x1="15%" y1="0%" x2="85%" y2="100%">
            <stop offset="0%" stopColor={m.plateTop} />
            <stop offset="100%" stopColor={m.plateBottom} />
          </linearGradient>

          <linearGradient id={coreGrad} x1="20%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor={m.coreBright} />
            <stop offset="55%" stopColor={m.coreMid} />
            <stop offset="100%" stopColor={m.rimMid} />
          </linearGradient>

          <linearGradient id={wingGrad} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={m.wingLight} />
            <stop offset="100%" stopColor={m.wingDark} />
          </linearGradient>

          <linearGradient id={glareGrad} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
            <stop offset="45%" stopColor="#ffffff" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>

          <radialGradient id={auraGrad} cx="50%" cy="48%" r="52%">
            <stop offset="0%" stopColor={m.coreMid} stopOpacity={locked ? 0.08 : 0.42} />
            <stop offset="100%" stopColor={m.coreMid} stopOpacity="0" />
          </radialGradient>
        </defs>

        {!locked && <circle cx="32" cy="33" r="30" fill={`url(#${auraGrad})`} />}

        {renderTierShape()}

        {cleared && !locked && (
          <g transform="translate(45, 45)">
            <circle cx="7" cy="7" r="7.6" fill="#050509" />
            <circle cx="7" cy="7" r="6.2" fill="#10b981" />
            <path
              d="M4.2 7.1 L6.2 9.2 L10.2 5"
              stroke="#04150e"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}
      </svg>
    </span>
  );
};
