import React from 'react';
import { Dices, Play, Star, Trophy } from 'lucide-react';
import { GameId, GameMeta } from '../types';
import { GAME_SCORE_RULES } from '../utils/progression';
import { soundFx } from '../utils/sound';
import { CustomGamePosterArt } from './BrandEmblem';

interface ConsoleSpotlightProps {
  game: GameMeta;
  featuredGames?: GameMeta[];
  bestScore?: number;
  isFavorite: boolean;
  onPlay: (game: GameMeta) => void;
  onToggleFavorite: (gameId: GameId) => void;
  onLaunchRandom: () => void;
  onSelectSpotlight?: (gameId: GameId) => void;
}

export const ConsoleSpotlight: React.FC<ConsoleSpotlightProps> = ({
  game,
  featuredGames = [],
  bestScore,
  isFavorite,
  onPlay,
  onToggleFavorite,
  onLaunchRandom,
  onSelectSpotlight,
}) => {
  const rule = GAME_SCORE_RULES[game.id];

  return (
    <section
      aria-label={`Spotlight: ${game.title}`}
      className="relative rounded-3xl hub-spotlight-frame overflow-hidden min-h-[330px] sm:min-h-[372px] lg:min-h-[404px] flex items-stretch"
    >
      {/* Full-Bleed Right-Weighted Cinematic Game Artwork */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-full md:w-[74%] overflow-hidden select-none"
      >
        {game.coverImage ? (
          <img
            key={game.id}
            src={game.coverImage}
            alt=""
            referrerPolicy="no-referrer"
            draggable={false}
            className="w-full h-full object-cover object-center scale-[1.02] opacity-55 md:opacity-95 transition-all duration-500"
          />
        ) : (
          <div className="w-full h-full opacity-80">
            <CustomGamePosterArt gameId={game.id} />
          </div>
        )}
      </div>

      {/* Sculpted Multi-Stop Directional & Bottom Contrast Scrims */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#06060b] via-[#06060b]/92 via-40% md:via-44% to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050509] via-[#06060b]/25 to-[#06060b]/35"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-[#ff2229] via-[#ff6a00]/85 to-transparent opacity-90"
      />

      {/* Stage Content */}
      <div className="relative z-10 w-full p-6 sm:p-9 lg:px-11 lg:py-10 flex flex-col justify-between gap-6">
        {/* Top Clean Unboxed Metadata Line */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold text-zinc-300">
          <span className="font-display italic font-bold uppercase tracking-[0.14em] text-[#ff8a2b] text-[13px]">
            {game.category}
          </span>
          <span aria-hidden="true" className="text-zinc-600">·</span>
          {rule?.step ? (
            <span className="font-mono-num text-zinc-200/90">
              +{rule.xpPerStep} XP every {rule.step} pts
            </span>
          ) : (
            <span className="font-mono-num text-zinc-200/90">Open Sandbox</span>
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

        {/* Hero Title & Synopsis */}
        <div className="max-w-[560px] space-y-3">
          <h1 className="font-display italic uppercase text-4xl sm:text-5xl lg:text-[66px] font-black tracking-[0.005em] text-white leading-[0.92] [text-wrap:balance] drop-shadow-[0_6px_24px_rgba(0,0,0,0.85)] pr-2">
            {game.title}
          </h1>
          <p className="text-sm sm:text-[15.5px] text-zinc-200/90 leading-relaxed max-w-[500px] drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
            {game.description}
          </p>
        </div>

        {/* Bottom Controls + Interactive Featured Rail */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pt-1">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onPlay(game)}
                className="inline-flex items-center gap-2.5 px-7 py-3 rounded-xl hub-crimson-cta font-display uppercase font-extrabold text-[17px] tracking-[0.04em] cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                Play Now
              </button>

              <button
                type="button"
                onClick={() => onToggleFavorite(game.id)}
                aria-pressed={isFavorite}
                className={`inline-flex items-center gap-2 px-4 py-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer whitespace-nowrap backdrop-blur-md ${
                  isFavorite
                    ? 'border-[#ff6a00]/70 bg-[#ff5714]/20 text-[#ffa654] hover:bg-[#ff5714]/30'
                    : 'border-white/15 bg-black/50 text-zinc-200 hover:bg-black/70 hover:text-white'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
                {isFavorite ? 'Favorited' : 'Favorite'}
              </button>

              <button
                type="button"
                onClick={onLaunchRandom}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-white/14 bg-black/50 hover:bg-black/70 backdrop-blur-md text-xs font-semibold text-zinc-200 hover:text-white transition-all cursor-pointer whitespace-nowrap"
              >
                <Dices className="w-3.5 h-3.5 text-[#ff8524]" />
                Surprise Me
              </button>
            </div>

            <p className="text-xs text-zinc-400 font-medium tracking-wide truncate max-w-[520px]">
              Controls: <span className="text-zinc-200/90">{game.controls}</span>
            </p>
          </div>

          {/* Interactive Featured Spotlight Switcher Thumbnails */}
          {featuredGames.length > 1 && onSelectSpotlight && (
            <div
              className="hidden lg:flex items-center gap-2 shrink-0"
              role="group"
              aria-label="Featured spotlight games"
            >
              {featuredGames.map((item) => {
                const active = item.id === game.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      soundFx.nav();
                      onSelectSpotlight(item.id);
                    }}
                    aria-label={`Spotlight ${item.title}`}
                    aria-pressed={active}
                    className={`group/thumb relative w-[76px] h-[52px] rounded-xl overflow-hidden transition-all duration-200 cursor-pointer shrink-0 ${
                      active
                        ? 'ring-2 ring-[#ff6a00] scale-[1.06] shadow-[0_10px_24px_-6px_rgba(255,90,0,0.65)]'
                        : 'ring-1 ring-white/15 opacity-70 hover:opacity-100 hover:ring-white/40 hover:scale-[1.03]'
                    }`}
                  >
                    {item.coverImage ? (
                      <img
                        src={item.coverImage}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        draggable={false}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <CustomGamePosterArt gameId={item.id} />
                    )}
                    <div
                      aria-hidden="true"
                      className={`absolute inset-0 transition-opacity ${
                        active
                          ? 'bg-gradient-to-t from-black/45 via-transparent to-transparent'
                          : 'bg-black/35 group-hover/thumb:bg-black/15'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
