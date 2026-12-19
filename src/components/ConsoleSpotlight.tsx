import React from 'react';
import { Dices, Gamepad2, Play, Star, Trophy } from 'lucide-react';
import { GameMeta } from '../types';
import { GAME_SCORE_RULES } from '../utils/progression';
import { CustomGamePosterArt } from './BrandEmblem';

interface ConsoleSpotlightProps {
  game: GameMeta;
  bestScore?: number;
  isFavorite: boolean;
  onPlay: (game: GameMeta) => void;
  onToggleFavorite: (gameId: GameMeta['id']) => void;
  onLaunchRandom: () => void;
}

export const ConsoleSpotlight: React.FC<ConsoleSpotlightProps> = ({
  game,
  bestScore,
  isFavorite,
  onPlay,
  onToggleFavorite,
  onLaunchRandom,
}) => {
  const rule = GAME_SCORE_RULES[game.id];

  return (
    <section
      aria-label={`Spotlight: ${game.title}`}
      className="relative rounded-3xl hub-spotlight-frame overflow-hidden min-h-[256px] sm:min-h-[280px] flex items-stretch"
    >
      {/* Seamless Edge-to-Edge Right-Weighted Game Artwork (PS5 / Apple TV+ Style) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-full md:w-[68%] overflow-hidden select-none"
      >
        {game.coverImage ? (
          <img
            key={game.id}
            src={game.coverImage}
            alt=""
            referrerPolicy="no-referrer"
            draggable={false}
            className="w-full h-full object-cover object-center scale-[1.03] opacity-55 md:opacity-90 transition-all duration-500"
          />
        ) : (
          <div className="w-full h-full opacity-75">
            <CustomGamePosterArt gameId={game.id} />
          </div>
        )}
      </div>

      {/* Sculpted Multi-Stop Directional Vignette Melting Art into Deep Obsidian Left Stage */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#07070c] via-[#07070c]/96 via-42% md:via-45% to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06060a]/92 via-transparent to-[#07070c]/30"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-[#ff2229] via-[#ff6a00]/80 to-transparent opacity-80"
      />

      {/* Content Layout */}
      <div className="relative z-10 w-full p-6 sm:p-8 lg:px-10 lg:py-9 flex flex-col justify-between gap-5">
        {/* Top Metadata Line (Zero-Pill Clean Inline Typography) */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-zinc-300">
          <span className="text-[#ff8a2b]">{game.category}</span>
          <span aria-hidden="true" className="text-zinc-600">·</span>
          {rule?.step ? (
            <span className="font-mono-num text-zinc-300">
              +{rule.xpPerStep} XP every {rule.step} pts
            </span>
          ) : (
            <span className="font-mono-num text-zinc-300">Open Sandbox</span>
          )}
          {bestScore !== undefined && bestScore > 0 && (
            <>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span className="inline-flex items-center gap-1 font-mono-num font-bold text-amber-300">
                <Trophy className="w-3.5 h-3.5" />
                Best {bestScore.toLocaleString()}
              </span>
            </>
          )}
        </div>

        {/* Center Headline & Description */}
        <div className="max-w-[540px] space-y-2.5">
          <h1 className="font-display text-3xl sm:text-4xl lg:text-[46px] font-black tracking-[-0.035em] text-white leading-[1.02] [text-wrap:balance] drop-shadow-[0_4px_20px_rgba(0,0,0,0.8)]">
            {game.title}
          </h1>
          <p className="text-sm sm:text-[15px] text-zinc-300/95 leading-relaxed drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
            {game.description}
          </p>
        </div>

        {/* Bottom Action Row + Controls Hint */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onPlay(game)}
              className="inline-flex items-center gap-2.5 px-6 py-2.5 rounded-xl hub-crimson-cta font-display font-bold text-sm tracking-tight cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Play Now
            </button>

            <button
              type="button"
              onClick={() => onToggleFavorite(game.id)}
              aria-pressed={isFavorite}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer whitespace-nowrap backdrop-blur-md ${
                isFavorite
                  ? 'border-[#ff6a00]/65 bg-[#ff5714]/18 text-[#ff9f4d] hover:bg-[#ff5714]/28'
                  : 'border-white/14 bg-black/45 text-zinc-200 hover:bg-black/65 hover:text-white'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
              {isFavorite ? 'Favorited' : 'Favorite'}
            </button>

            <button
              type="button"
              onClick={onLaunchRandom}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-white/12 bg-black/45 hover:bg-black/65 backdrop-blur-md text-xs font-semibold text-zinc-200 hover:text-white transition-all cursor-pointer whitespace-nowrap"
            >
              <Dices className="w-3.5 h-3.5 text-[#ff8524]" />
              Surprise Me
            </button>
          </div>

          <div className="hidden lg:inline-flex items-center gap-2 text-xs text-zinc-200/95 bg-black/60 backdrop-blur-md px-3.5 py-1.5 rounded-xl border border-white/12">
            <Gamepad2 className="w-3.5 h-3.5 text-[#ff8524] shrink-0" />
            <span className="font-medium truncate max-w-[400px]">{game.controls}</span>
          </div>
        </div>
      </div>
    </section>
  );
};
