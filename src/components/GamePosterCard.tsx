import React, { useRef, useState } from 'react';
import { Play, Star, Trophy } from 'lucide-react';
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

  const accent = game.accentColor || '#ff6a00';

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => onHoverGame?.(game)}
      onMouseLeave={handleMouseLeave}
      style={
        isSelected
          ? {
              boxShadow: `0 0 0 2px ${accent}, 0 24px 50px -14px rgba(0,0,0,0.95), 0 10px 28px -12px ${accent}70`,
            }
          : undefined
      }
      className={`game-poster-card group relative rounded-2xl overflow-hidden bg-[#0c0c12] select-none transition-all duration-200 ${
        isSelected
          ? 'ring-2 ring-[#ff6a00]/85'
          : 'ring-1 ring-white/[0.1] hover:ring-[#ff6a00]/75 shadow-[0_14px_32px_-14px_rgba(0,0,0,0.88)] hover:shadow-[0_24px_48px_-14px_rgba(0,0,0,0.95),0_8px_24px_-12px_rgba(245,77,22,0.34)]'
      }`}
    >
      <button
        type="button"
        onClick={() => onPlay(game)}
        onFocus={() => onHoverGame?.(game)}
        aria-label={`Play ${game.title}`}
        className="relative block w-full aspect-[4/3.65] text-left cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5a00]"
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
          className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/[0.14] group-hover:ring-[#ff9a42]/45 rounded-2xl transition-colors duration-200"
        />

        {/* Measured Bottom Contrast Scrim — Keeps Artwork Vivid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050509]/96 via-[#07060c]/45 via-36% to-transparent"
        />

        {/* Overlaid Title, Clean Unboxed Metadata & Instant Play Cue */}
        <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4 flex items-end justify-between gap-2 select-none">
          <div className="min-w-0">
            <h3 className="font-display uppercase text-[19px] sm:text-[23px] font-black tracking-[0.01em] text-white leading-[0.98] drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] truncate group-hover:text-[#ff9c47] transition-colors duration-200">
              {game.title}
            </h3>
            <div className="flex items-center gap-1.5 mt-1 text-[11px] sm:text-[11.5px] font-semibold text-zinc-300/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)] whitespace-nowrap overflow-hidden">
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

          <span
            aria-hidden="true"
            className="w-9 h-9 rounded-full hub-crimson-cta flex items-center justify-center shrink-0 opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100 group-focus-within:opacity-100 group-focus-within:scale-100 transition-all duration-200"
          >
            <Play className="w-4 h-4 fill-current translate-x-[1px]" />
          </span>
        </div>

        {/* Tapered Game-Tinted Bottom Edge Highlight on Hover */}
        <div
          aria-hidden="true"
          className="absolute inset-x-4 bottom-0 h-[2px] opacity-0 group-hover:opacity-100 transition-opacity duration-200"
          style={{
            background: `linear-gradient(90deg, transparent, ${accent}, transparent)`,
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
            ? 'bg-black/65 text-[#ff8a2b] opacity-95 hover:bg-[#ff1e2d] hover:text-white ring-1 ring-[#ff6a00]/65 shadow-lg'
            : 'bg-black/50 text-zinc-200 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[#ff5a00] hover:text-white ring-1 ring-white/15'
        }`}
      >
        <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
      </button>
    </div>
  );
};
