import React, { useRef, useState } from 'react';
import { Clock, Star, Trophy } from 'lucide-react';
import { GameMeta } from '../types';
import { formatPlaytimeClear } from '../utils/activityStats';
import { soundFx } from '../utils/sound';
import { CustomGamePosterArt } from './BrandEmblem';

interface GamePosterCardProps {
  game: GameMeta;
  isFavorite: boolean;
  bestScore?: number;
  playSeconds?: number;
  levelBadge?: string | null;
  isSelected?: boolean;
  entranceIndex?: number;
  variant?: 'poster' | 'tile';
  onPlay: (game: GameMeta) => void;
  onToggleFavorite: (gameId: GameMeta['id']) => void;
  onHoverGame?: (game: GameMeta | null) => void;
}

export const GamePosterCard: React.FC<GamePosterCardProps> = ({
  game,
  isFavorite,
  bestScore,
  playSeconds,
  levelBadge,
  isSelected = false,
  onPlay,
  onToggleFavorite,
  onHoverGame,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const hitRef = useRef<HTMLDivElement | null>(null);
  const visualRef = useRef<HTMLDivElement | null>(null);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const hitEl = hitRef.current;
    const visEl = visualRef.current;
    if (!hitEl || !visEl) return;
    // Measure from the stationary outer hit-box so 3D tilt/elevation never shifts coordinates
    const rect = hitEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const ry = (px - 0.5) * 5;
    const rx = (0.5 - py) * 4;
    visEl.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    visEl.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
    visEl.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
    visEl.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
  };

  const handleMouseLeave = () => {
    const visEl = visualRef.current;
    if (visEl) {
      visEl.style.setProperty('--rx', '0deg');
      visEl.style.setProperty('--ry', '0deg');
    }
  };

  const isSquareIcon = game.id === 'geometry-dash';

  return (
    <div
      ref={hitRef}
      data-game-card-hit={game.id}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => {
        soundFx.uiHover();
        onHoverGame?.(game);
      }}
      onMouseLeave={handleMouseLeave}
      className="game-poster-hit group relative rounded-2xl select-none"
    >
      <div
        ref={visualRef}
        className={`game-poster-visual relative rounded-2xl overflow-hidden bg-[#0b0b11] transition-[box-shadow,border-color,transform] duration-200 ${
          isSelected
            ? 'ring-2 ring-[#fde047] shadow-[0_18px_40px_-12px_rgba(0,0,0,0.95),0_0_24px_-6px_rgba(250,204,21,0.52)]'
            : 'ring-1 ring-white/[0.1] group-hover:ring-2 group-hover:ring-[#fde047] shadow-[0_14px_32px_-14px_rgba(0,0,0,0.9)] group-hover:shadow-[0_24px_48px_-14px_rgba(0,0,0,0.96),0_0_28px_-4px_rgba(253,224,71,0.58)]'
        }`}
      >
        <button
          type="button"
          onClick={() => onPlay(game)}
          onFocus={() => onHoverGame?.(game)}
          aria-label={`Play ${game.title}`}
          className="relative block w-full aspect-square text-left cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fde047]"
        >
          {/* Edge-to-Edge 1:1 Full-Bleed Artwork */}
          <div className="absolute inset-0 bg-[#08070c]">
            {game.coverImage && !imgFailed ? (
              <img
                src={game.coverImage}
                alt={game.title}
                referrerPolicy="no-referrer"
                draggable={false}
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover object-center select-none transition-all duration-500 ease-out group-hover:scale-[1.06] group-hover:brightness-[1.06]"
              />
            ) : (
              <CustomGamePosterArt gameId={game.id} />
            )}
          </div>

          {/* Cursor-Tracking Collector Foil Spotlight on Hover */}
          <div
            aria-hidden="true"
            className="poster-foil pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-200 mix-blend-screen"
          />

          {/* Glossy Diagonal Shine Sweep on Hover */}
          <div
            aria-hidden="true"
            className="poster-shine pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-out"
          />

          {/* Crisp Inner Specular Bevel */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/[0.14] group-hover:ring-[#fef08a]/65 rounded-2xl transition-colors duration-200"
          />

          {/* Measured Bottom Contrast Scrim */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 bg-gradient-to-t ${
              isSquareIcon
                ? 'from-[#050509]/92 via-[#07060c]/26 via-26% to-transparent'
                : 'from-[#050509]/96 via-[#07060c]/38 via-34% to-transparent'
            }`}
          />

          {/* Overlaid Title & Clean Unboxed Metadata */}
          <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-4 select-none">
            <h3 className="font-display text-[17px] sm:text-[19px] font-extrabold tracking-[-0.02em] text-white leading-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] truncate group-hover:text-[#fde047] transition-colors duration-200">
              {game.title}
            </h3>
            <div className="flex items-center gap-1.5 mt-1 text-[11px] sm:text-[11.5px] font-semibold text-zinc-300/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)] whitespace-nowrap overflow-hidden">
              <span className="shrink-0">{game.category}</span>
              {bestScore !== undefined && bestScore > 0 && (
                <>
                  <span aria-hidden="true" className="text-zinc-500 shrink-0">·</span>
                  <span className="inline-flex items-center gap-1 font-mono-num font-bold text-[#fde047] shrink-0">
                    <Trophy className="w-3 h-3 shrink-0" />
                    {bestScore.toLocaleString()}
                  </span>
                </>
              )}
              {levelBadge ? (
                <>
                  <span aria-hidden="true" className="text-zinc-500 shrink-0">·</span>
                  <span className="font-mono-num font-bold text-emerald-300 truncate">
                    {levelBadge}
                  </span>
                </>
              ) : !(bestScore !== undefined && bestScore > 0) ? (
                playSeconds !== undefined && playSeconds > 0 ? (
                  <>
                    <span aria-hidden="true" className="text-zinc-500 shrink-0">·</span>
                    <span className="inline-flex items-center gap-1 font-mono-num font-semibold text-zinc-200 truncate">
                      <Clock className="w-3 h-3 text-[var(--hub-accent-bright)] shrink-0" />
                      {formatPlaytimeClear(playSeconds)}
                    </span>
                  </>
                ) : (
                  <>
                    <span aria-hidden="true" className="text-zinc-500 shrink-0">·</span>
                    <span className="font-mono-num text-zinc-400 truncate">
                      {game.estimatedSession}
                    </span>
                  </>
                )
              ) : null}
            </div>
          </div>

          {/* Subtle Non-Hover Gliding Yellow Highlight Beam When This Card Is Spotlighted */}
          {isSelected && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-3 bottom-0 h-[2.5px] overflow-hidden rounded-full"
            >
              <span
                className="hub-selected-beam block h-full w-1/2 rounded-full"
                style={{
                  background: 'linear-gradient(90deg, transparent, #facc15, #fef9c3, #facc15, transparent)',
                }}
              />
            </div>
          )}

          {/* Tapered Yellow Bottom Edge Highlight on Hover */}
          <div
            aria-hidden="true"
            className="absolute inset-x-4 bottom-0 h-[2px] opacity-0 group-hover:opacity-100 transition-opacity duration-200"
            style={{
              background: 'linear-gradient(90deg, transparent, #fde047, transparent)',
            }}
          />
        </button>

        {/* Subtle Corner Favorite Star */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(game.id);
          }}
          aria-label={isFavorite ? `Remove ${game.title} from Favorites` : `Add ${game.title} to Favorites`}
          aria-pressed={isFavorite}
          className={`absolute top-2.5 right-2.5 w-8 h-8 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer backdrop-blur-md ${
            isFavorite
              ? 'bg-black/70 text-[#fde047] opacity-95 hover:bg-[#ff1e2d] hover:text-white ring-1 ring-[#facc15]/80 shadow-lg'
              : 'bg-black/55 text-zinc-200 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[#facc15] hover:text-[#09080d] ring-1 ring-white/20'
          }`}
        >
          <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
        </button>
      </div>
    </div>
  );
};

