import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Dices, Play, Star, Trophy } from 'lucide-react';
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

const AUTO_CYCLE_MS = 8500;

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
  const [paused, setPaused] = useState(false);

  const featuredIndex = featuredGames.findIndex((g) => g.id === game.id);
  const canCycle = featuredGames.length > 1 && Boolean(onSelectSpotlight);

  // Subtle auto-rotation through featured showcase titles (pauses on hover/focus or reduced motion)
  useEffect(() => {
    if (!canCycle || paused) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      const idx = featuredGames.findIndex((g) => g.id === game.id);
      const next = featuredGames[(idx + 1) % featuredGames.length];
      if (next && onSelectSpotlight) {
        onSelectSpotlight(next.id);
      }
    }, AUTO_CYCLE_MS);

    return () => window.clearInterval(timer);
  }, [canCycle, paused, featuredGames, game.id, onSelectSpotlight]);

  const stepSpotlight = (dir: -1 | 1) => {
    if (!canCycle || !onSelectSpotlight) return;
    soundFx.nav();
    const baseIdx = featuredIndex >= 0 ? featuredIndex : 0;
    const nextIdx = (baseIdx + dir + featuredGames.length) % featuredGames.length;
    onSelectSpotlight(featuredGames[nextIdx].id);
  };

  // Geometry Dash uses a crisp 1:1 official icon; frame it cleanly on a deep studio stage rather than zooming it
  const isSquareIconShowcase = game.id === 'geometry-dash';
  const accent = game.accentColor || '#ff5a00';

  return (
    <section
      aria-label={`Spotlight: ${game.title}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="relative rounded-3xl hub-spotlight-frame overflow-hidden min-h-[348px] sm:min-h-[388px] lg:min-h-[416px] flex items-stretch"
    >
      {/* Dynamic Per-Game Atmospheric Rim Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-[-6%] w-[520px] h-[380px] rounded-full blur-3xl opacity-25 transition-all duration-500"
        style={{
          background: `radial-gradient(circle, ${accent} 0%, transparent 70%)`,
        }}
      />

      {/* Full-Bleed Right-Weighted Cinematic Game Artwork */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-full md:w-[74%] overflow-hidden select-none"
      >
        {isSquareIconShowcase && game.coverImage ? (
          <div className="relative w-full h-full">
            {/* Soft blurred atmospheric backdrop of the official icon */}
            <img
              key={`${game.id}-bg`}
              src={game.coverImage}
              alt=""
              referrerPolicy="no-referrer"
              draggable={false}
              className="w-full h-full object-cover object-center scale-125 blur-2xl opacity-45 saturate-150 transition-all duration-500"
            />
            {/* Crisp architectural studio grid overlay */}
            <div
              className="absolute inset-0 opacity-25"
              style={{
                backgroundImage:
                  'linear-gradient(rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.08) 1px, transparent 1px)',
                backgroundSize: '38px 38px',
              }}
            />
          </div>
        ) : game.coverImage ? (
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
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#06060b] via-[#06060b]/92 via-42% md:via-46% to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050509] via-[#06060b]/22 to-[#06060b]/35"
      />

      {/* Razor-sharp framed official Geometry Dash icon elevated cleanly above scrims & thumbnail rail */}
      {isSquareIconShowcase && game.coverImage && (
        <div
          aria-hidden="true"
          className="pointer-events-none hidden md:flex absolute inset-y-0 right-10 lg:right-14 z-[6] items-center justify-center pb-16 lg:pb-20 select-none"
        >
          <div
            className="relative w-[192px] h-[192px] lg:w-[212px] lg:h-[212px] rounded-[32px] overflow-hidden ring-2 ring-white/25 transition-transform duration-300"
            style={{
              boxShadow: `0 28px 68px -12px rgba(0,0,0,0.92), 0 0 60px -12px ${accent}80`,
            }}
          >
            <img
              src={game.coverImage}
              alt=""
              referrerPolicy="no-referrer"
              draggable={false}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 ring-1 ring-inset ring-white/30 rounded-[32px]" />
          </div>
        </div>
      )}

      {/* Dynamic Game-Tinted Bottom Laser Edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] opacity-90 transition-all duration-500"
        style={{
          background: `linear-gradient(90deg, #ff2229 0%, ${accent} 46%, transparent 92%)`,
        }}
      />

      {/* Stage Content */}
      <div className="relative z-10 w-full p-6 sm:p-9 lg:px-11 lg:py-10 flex flex-col justify-between gap-6">
        {/* Top Clean Unboxed Metadata Line (Zero-Pill Discipline) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold text-zinc-300">
            <span
              className="font-display italic font-bold uppercase tracking-[0.14em] text-[13px]"
              style={{ color: accent }}
            >
              {game.category}
            </span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <span className="font-mono-num text-zinc-300/90">{game.estimatedSession}</span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            {rule?.step ? (
              <span className="font-mono-num text-zinc-200/90">
                +{rule.xpPerStep} XP every {rule.step} pts
              </span>
            ) : (
              <span className="font-mono-num text-zinc-200/90">Fullscreen Sandbox</span>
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

          {canCycle && (
            <div className="hidden sm:flex items-center gap-1.5">
              <span className="font-mono-num text-[11px] font-semibold text-zinc-200 px-2.5 py-1 rounded-lg bg-black/55 border border-white/10 backdrop-blur-md">
                {String(Math.max(1, featuredIndex + 1)).padStart(2, '0')} / {String(featuredGames.length).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={() => stepSpotlight(-1)}
                aria-label="Previous featured game"
                className="w-8 h-8 rounded-lg bg-black/55 hover:bg-black/80 border border-white/12 text-zinc-300 hover:text-white flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => stepSpotlight(1)}
                aria-label="Next featured game"
                className="w-8 h-8 rounded-lg bg-black/55 hover:bg-black/80 border border-white/12 text-zinc-300 hover:text-white flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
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

            <p className="text-xs text-zinc-400 font-medium tracking-wide truncate max-w-[540px]">
              Controls: <span className="text-zinc-200/90">{game.controls}</span>
            </p>
          </div>

          {/* Interactive Featured Spotlight Switcher Thumbnails */}
          {featuredGames.length > 1 && onSelectSpotlight && (
            <div
              className="hidden lg:flex items-center gap-2.5 shrink-0"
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
                    title={item.title}
                    aria-label={`Spotlight ${item.title}`}
                    aria-pressed={active}
                    className={`group/thumb relative w-[84px] h-[54px] rounded-xl overflow-hidden transition-all duration-200 cursor-pointer shrink-0 ${
                      active
                        ? 'ring-2 scale-[1.06] shadow-[0_12px_26px_-6px_rgba(0,0,0,0.85)]'
                        : 'ring-1 ring-white/15 opacity-70 hover:opacity-100 hover:ring-white/45 hover:scale-[1.03]'
                    }`}
                    style={
                      active
                        ? {
                            borderColor: item.accentColor,
                            boxShadow: `0 0 0 2px ${item.accentColor}, 0 12px 26px -6px ${item.accentColor}70`,
                          }
                        : undefined
                    }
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
                          ? 'bg-gradient-to-t from-black/75 via-transparent to-transparent'
                          : 'bg-black/40 group-hover/thumb:bg-black/15'
                      }`}
                    />
                    <span className="absolute inset-x-1.5 bottom-1.5 text-[9.5px] font-display uppercase font-extrabold tracking-wide text-white truncate drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] text-left">
                      {item.title}
                    </span>
                    {active && !paused && (
                      <span
                        key={`${item.id}-progress`}
                        aria-hidden="true"
                        className="hub-spotlight-progress absolute bottom-0 left-0 h-[2.5px] w-full origin-left"
                        style={{
                          backgroundColor: item.accentColor,
                          animationDuration: `${AUTO_CYCLE_MS}ms`,
                        }}
                      />
                    )}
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
