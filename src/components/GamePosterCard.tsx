import React, { useRef, useState } from 'react';
import { Star, Trophy } from 'lucide-react';
import { GameMeta } from '../types';
import { GAME_SCORE_RULES } from '../utils/progression';
import { CustomGamePosterArt } from './BrandEmblem';

interface GamePosterCardProps {
  game: GameMeta;
  isFavorite: boolean;
  bestScore?: number;
  isSelected?: boolean;
  variant?: 'poster' | 'tile';
  onPlay: (game: GameMeta) => void;
  onToggleFavorite: (gameId: GameMeta['id']) => void;
  onHoverGame?: (game: GameMeta | null) => void;
}

export const GamePosterCard: React.FC<GamePosterCardProps> = ({
  game,
  isFavorite,
  bestScore,
  isSelected = false,
  onPlay,
  onToggleFavorite,
  onHoverGame,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * 5;
    const rx = (0.5 - py) * 4;
    el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
    el.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
    el.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
  };

  const handleMouseLeave = () => {
    const el = cardRef.current;
    if (el) {
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    }
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => onHoverGame?.(game)}
      onMouseLeave={handleMouseLeave}
      className={`game-poster-card group relative rounded-2xl overflow-hidden bg-[#0c0c12] select-none transition-all duration-200 ${
        isSelected
          ? 'ring-2 ring-[#ff6a00]/85 shadow-[0_24px_50px_-14px_rgba(0,0,0,0.95),0_10px_28px_-12px_rgba(255,82,24,0.45)]'
          : 'ring-1 ring-white/[0.1] hover:ring-[#ff6a00]/75 shadow-[0_14px_32px_-14px_rgba(0,0,0,0.88)] hover:shadow-[0_24px_48px_-14px_rgba(0,0,0,0.95),0_8px_24px_-12px_rgba(245,77,22,0.34)]'
      }`}
    >
      <button
        type="button"
        onClick={() => onPlay(game)}
        onFocus={() => onHoverGame?.(game)}
        aria-label={`Play ${game.title}`}
        className="relative block w-full aspect-[4/4.35] text-left cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5a00]"
      >
        {/* Edge-to-Edge Full-Bleed Collector Artwork */}
        <div className="absolute inset-0 bg-[#08070c]">
          {game.coverImage && !imgFailed ? (
            <img
              src={game.coverImage}
              alt={game.title}
              referrerPolicy="no-referrer"
              draggable={false}
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover select-none transition-all duration-500 ease-out group-hover:scale-[1.06] group-hover:brightness-[1.06]"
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
          className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/[0.14] group-hover:ring-[#ff9a42]/45 rounded-2xl transition-colors duration-200"
        />

        {/* Measured Bottom Contrast Scrim — Keeps Artwork Vivid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050508]/95 via-[#07060c]/42 via-32% to-transparent"
        />

        {/* Clean Full-Width Overlaid Title & Unboxed Metadata */}
        <div className="absolute inset-x-0 bottom-0 p-2.5 sm:p-3.5 select-none">
          <h3 className="font-display text-[15px] sm:text-[18px] font-extrabold tracking-[-0.02em] text-white leading-[1.1] drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] truncate group-hover:text-[#ff9c47] transition-colors duration-200">
            {game.title}
          </h3>
          <div className="flex items-center gap-1 sm:gap-1.5 mt-1 text-[10px] sm:text-[11px] font-semibold text-zinc-300/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)] whitespace-nowrap overflow-hidden">
            <span className="shrink-0">{game.category}</span>
            {bestScore !== undefined && bestScore > 0 ? (
              <>
                <span aria-hidden="true" className="text-zinc-500 shrink-0">·</span>
                <span className="inline-flex items-center gap-1 font-mono-num font-bold text-[#ff8a2b] truncate">
                  <Trophy className="w-3 h-3 shrink-0" />
                  {bestScore.toLocaleString()}
                </span>
              </>
            ) : GAME_SCORE_RULES[game.id]?.step ? (
              <>
                <span aria-hidden="true" className="text-zinc-500 shrink-0">·</span>
                <span className="font-mono-num font-bold text-[#ff8a2b] truncate">
                  +{GAME_SCORE_RULES[game.id].xpPerStep} XP/{GAME_SCORE_RULES[game.id].step}pts
                </span>
              </>
            ) : (
              <>
                <span aria-hidden="true" className="text-zinc-500 shrink-0">·</span>
                <span className="font-mono-num font-semibold text-zinc-400 truncate">
                  Sandbox
                </span>
              </>
            )}
          </div>
        </div>

        {/* Tapered Molten Bottom Edge Highlight on Hover */}
        <div
          aria-hidden="true"
          className="absolute inset-x-4 bottom-0 h-[2px] bg-gradient-to-r from-transparent via-[#ff6a00] to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200"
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
            ? 'bg-black/65 text-[#ff8a2b] opacity-95 hover:bg-[#ff1e2d] hover:text-white ring-1 ring-[#ff6a00]/65 shadow-lg'
            : 'bg-black/50 text-zinc-200 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[#ff5a00] hover:text-white ring-1 ring-white/15'
        }`}
      >
        <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
      </button>
    </div>
  );
};
