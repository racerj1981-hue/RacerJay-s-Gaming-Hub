import React, { useId } from 'react';
import { RankTier } from '../utils/rankCelebration';

export type RankBadgeSize = 'xs' | 'sm' | 'md' | 'lg';

interface RankBadgeProps {
  tier: RankTier;
  level?: number;
  size?: RankBadgeSize;
  locked?: boolean;
  cleared?: boolean;
  celebrating?: boolean;
  showLevelNumber?: boolean;
  className?: string;
}

const SIZE_PX: Record<RankBadgeSize, number> = {
  xs: 22,
  sm: 28,
  md: 42,
  lg: 58,
};

function getTierIndex(tierTitle: string): number {
  switch (tierTitle) {
    case 'Rookie Driver':
      return 0;
    case 'Street Runner':
      return 1;
    case 'Track Specialist':
      return 2;
    case 'Apex Contender':
      return 3;
    case 'Pro Circuit Driver':
      return 4;
    case 'Grand Prix Legend':
      return 5;
    default:
      return 0;
  }
}

/**
 * Sculpted metallic esports / motorsport rank crest with 6 distinct division silhouettes.
 * Crisp at every scale from 22px top-bar HUD to 58px Driver License & Rank Roadmap.
 */
export const RankBadge: React.FC<RankBadgeProps> = ({
  tier,
  level,
  size = 'md',
  locked = false,
  cleared = false,
  celebrating = false,
  showLevelNumber = false,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const px = SIZE_PX[size];
  const tierIdx = getTierIndex(tier.title);

  const gradRim = `rb-rim-${uid}`;
  const gradCore = `rb-core-${uid}`;
  const gradSpec = `rb-spec-${uid}`;
  const gradEmblem = `rb-emb-${uid}`;

  const rimFrom = locked ? '#3f3f46' : tier.accentFrom;
  const rimTo = locked ? '#71717a' : tier.accentTo;
  const coreTop = locked ? '#18181f' : '#1b1620';
  const coreBot = locked ? '#0b0b0f' : '#08070c';
  const emblemColor = locked ? '#52525b' : tier.crestColor;

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        celebrating ? 'hub-badge-celebrate' : ''
      } ${className}`}
      style={{ width: px, height: px }}
      aria-hidden="true"
    >
      <svg
        width={px}
        height={px}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full overflow-visible"
        style={
          !locked
            ? {
                filter: celebrating
                  ? `drop-shadow(0 0 12px ${tier.accentTo}cc)`
                  : `drop-shadow(0 4px 10px ${tier.accentFrom}44)`,
              }
            : undefined
        }
      >
        <defs>
          <linearGradient id={gradRim} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={rimTo} />
            <stop offset="48%" stopColor={rimFrom} />
            <stop offset="100%" stopColor={locked ? '#27272a' : '#7f1d1d'} />
          </linearGradient>
          <linearGradient id={gradCore} x1="32" y1="8" x2="32" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={coreTop} />
            <stop offset="100%" stopColor={coreBot} />
          </linearGradient>
          <linearGradient id={gradSpec} x1="12" y1="8" x2="48" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" stopOpacity={locked ? 0.14 : 0.36} />
            <stop offset="60%" stopColor="#ffffff" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={gradEmblem} x1="20" y1="16" x2="46" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={locked ? '#71717a' : '#fff7ed'} />
            <stop offset="45%" stopColor={emblemColor} />
            <stop offset="100%" stopColor={rimFrom} />
          </linearGradient>
        </defs>

        {/* Tier 0: Rookie Driver — Chamfered Bronze-Ember Shield */}
        {tierIdx === 0 && (
          <g>
            <path
              d="M32 4L54 13V31C54 45.2 44.3 54.8 32 60C19.7 54.8 10 45.2 10 31V13L32 4Z"
              fill={`url(#${gradRim})`}
            />
            <path
              d="M32 8.2L50 15.8V30.8C50 42.6 42 50.8 32 55.4C22 50.8 14 42.6 14 30.8V15.8L32 8.2Z"
              fill={`url(#${gradCore})`}
            />
            <path
              d="M32 8.2L50 15.8V26L14 33V15.8L32 8.2Z"
              fill={`url(#${gradSpec})`}
            />
            {!showLevelNumber && (
              <>
                <path
                  d="M21 34L32 23L43 34L39.2 37.8L32 30.6L24.8 37.8L21 34Z"
                  fill={`url(#${gradEmblem})`}
                />
                <circle cx="32" cy="43" r="2.6" fill={rimTo} opacity={locked ? 0.45 : 0.9} />
              </>
            )}
          </g>
        )}

        {/* Tier 1: Street Runner — Dual-Bevel Chevron Shield with Twin Stripes */}
        {tierIdx === 1 && (
          <g>
            <path
              d="M32 3L56 14L53 38L32 60L11 38L8 14L32 3Z"
              fill={`url(#${gradRim})`}
            />
            <path
              d="M32 7.5L51.5 16.5L49 36.4L32 54.8L15 36.4L12.5 16.5L32 7.5Z"
              fill={`url(#${gradCore})`}
            />
            <path
              d="M32 7.5L51.5 16.5L50 28L13.5 34L12.5 16.5L32 7.5Z"
              fill={`url(#${gradSpec})`}
            />
            {!showLevelNumber && (
              <>
                <path
                  d="M20.5 30.5L32 19.5L43.5 30.5L40 34L32 26.3L24 34L20.5 30.5Z"
                  fill={`url(#${gradEmblem})`}
                />
                <path
                  d="M22.5 39.5L32 30.5L41.5 39.5L38.3 42.6L32 36.6L25.7 42.6L22.5 39.5Z"
                  fill={`url(#${gradEmblem})`}
                  opacity="0.9"
                />
              </>
            )}
          </g>
        )}

        {/* Tier 2: Track Specialist — Precision Racing Octagon with Twin Side Wings */}
        {tierIdx === 2 && (
          <g>
            <path d="M4 22L12 18V42L4 36V22Z" fill={rimFrom} opacity={locked ? 0.5 : 0.9} />
            <path d="M60 22L52 18V42L60 36V22Z" fill={rimTo} opacity={locked ? 0.5 : 0.9} />
            <path
              d="M21 6H43L55 18V41L43 57H21L9 41V18L21 6Z"
              fill={`url(#${gradRim})`}
            />
            <path
              d="M23 10H41L51 20V39.5L41 53H23L13 39.5V20L23 10Z"
              fill={`url(#${gradCore})`}
            />
            <path
              d="M23 10H41L51 20V29L13 34V20L23 10Z"
              fill={`url(#${gradSpec})`}
            />
            {!showLevelNumber && (
              <>
                <polygon
                  points="32,16 44,31 32,46 20,31"
                  fill="none"
                  stroke={`url(#${gradEmblem})`}
                  strokeWidth="3.2"
                />
                <polygon points="32,22 38,31 32,40 26,31" fill={`url(#${gradEmblem})`} />
              </>
            )}
          </g>
        )}

        {/* Tier 3: Apex Contender — Gold-Trimmed Winged Diamond Crest */}
        {tierIdx === 3 && (
          <g>
            <path
              d="M3 20L17 15L14 39L5 33L3 20Z"
              fill={`url(#${gradRim})`}
              opacity={locked ? 0.45 : 0.92}
            />
            <path
              d="M61 20L47 15L50 39L59 33L61 20Z"
              fill={`url(#${gradRim})`}
              opacity={locked ? 0.45 : 0.92}
            />
            <path
              d="M32 4L54 22L46 50L32 60L18 50L10 22L32 4Z"
              fill={`url(#${gradRim})`}
            />
            <path
              d="M32 8.6L49.5 23.2L42.8 47L32 54.8L21.2 47L14.5 23.2L32 8.6Z"
              fill={`url(#${gradCore})`}
            />
            <path
              d="M32 8.6L49.5 23.2L47 32L16.5 34L14.5 23.2L32 8.6Z"
              fill={`url(#${gradSpec})`}
            />
            {!showLevelNumber && (
              <>
                <path
                  d="M32 16L36.5 26.5L47 28L38.8 35L41.2 45.5L32 39.8L22.8 45.5L25.2 35L17 28L27.5 26.5L32 16Z"
                  fill={`url(#${gradEmblem})`}
                />
              </>
            )}
          </g>
        )}

        {/* Tier 4: Pro Circuit Driver — Armored Crimson-Gold Hex Crest with Crown Fin */}
        {tierIdx === 4 && (
          <g>
            <path d="M22 8L32 2L42 8H22Z" fill={rimTo} />
            <path d="M3 24L13 15V45L3 36V24Z" fill={`url(#${gradRim})`} opacity={locked ? 0.45 : 0.9} />
            <path d="M61 24L51 15V45L61 36V24Z" fill={`url(#${gradRim})`} opacity={locked ? 0.45 : 0.9} />
            <polygon points="32,5 54,17 54,45 32,59 10,45 10,17" fill={`url(#${gradRim})`} />
            <polygon points="32,9.5 50,19.5 50,42.5 32,54 14,42.5 14,19.5" fill={`url(#${gradCore})`} />
            <polygon points="32,9.5 50,19.5 50,29 14,34 14,19.5" fill={`url(#${gradSpec})`} />
            {!showLevelNumber && (
              <>
                <path
                  d="M21 25L32 15.5L43 25L39.5 28.5L32 22L24.5 28.5L21 25Z"
                  fill={`url(#${gradEmblem})`}
                />
                <path
                  d="M20 34L32 24.5L44 34L40.5 37.5L32 31L23.5 37.5L20 34Z"
                  fill={`url(#${gradEmblem})`}
                />
                <polygon points="32,37 37,43 32,48.5 27,43" fill={rimTo} />
              </>
            )}
          </g>
        )}

        {/* Tier 5: Grand Prix Legend — Imperial Solar-Gold Crowned Hex Crest with Twin Wing Blades */}
        {tierIdx === 5 && (
          <g>
            <path
              d="M17 11L23 3L32 9L41 3L47 11H17Z"
              fill={`url(#${gradEmblem})`}
            />
            <path d="M2 19L14 14L12 31L4 28L2 19Z" fill={rimTo} opacity={locked ? 0.45 : 0.95} />
            <path d="M62 19L50 14L52 31L60 28L62 19Z" fill={rimTo} opacity={locked ? 0.45 : 0.95} />
            <path d="M5 33L13 31L14 45L6 41L5 33Z" fill={rimFrom} opacity={locked ? 0.45 : 0.85} />
            <path d="M59 33L51 31L50 45L58 41L59 33Z" fill={rimFrom} opacity={locked ? 0.45 : 0.85} />
            <polygon points="32,8 53,19 50,45 32,60 14,45 11,19" fill={`url(#${gradRim})`} />
            <polygon points="32,12.5 48.8,21.5 46.2,43 32,55 17.8,43 15.2,21.5" fill={`url(#${gradCore})`} />
            <polygon points="32,12.5 48.8,21.5 47.5,31 16.2,35 15.2,21.5" fill={`url(#${gradSpec})`} />
            {!showLevelNumber && (
              <>
                <path
                  d="M32 18L36 27L46 28.2L38.4 34.8L40.6 44.5L32 39.2L23.4 44.5L25.6 34.8L18 28.2L28 27L32 18Z"
                  fill={`url(#${gradEmblem})`}
                />
                <circle cx="32" cy="32.5" r="4.2" fill="#09080e" stroke={rimTo} strokeWidth="1.6" />
              </>
            )}
          </g>
        )}

        {/* Optional Crisp Centered Level Number Overlay (used on Profile Rank Roadmap & Driver Hero) */}
        {showLevelNumber && level !== undefined && (
          <text
            x="32"
            y="38.5"
            textAnchor="middle"
            fill={locked ? '#71717a' : '#ffffff'}
            fontFamily="Oxanium, system-ui, sans-serif"
            fontWeight="800"
            fontSize={level >= 10 ? '18' : '21'}
            style={{ letterSpacing: '-0.02em' }}
          >
            {level}
          </text>
        )}

        {/* Cleared Checkmark Accent Pip */}
        {cleared && !locked && (
          <g>
            <circle cx="51" cy="50" r="9.5" fill="#10b981" stroke="#08070d" strokeWidth="2.5" />
            <path
              d="M46.8 50.2L49.7 53.1L55.5 47.1"
              stroke="#04120c"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}
      </svg>
    </span>
  );
};
