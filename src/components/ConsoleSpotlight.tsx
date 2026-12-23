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
  autoCycleEnabled?: boolean;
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
  autoCycleEnabled = true,
  onPlay,
  onToggleFavorite,
  onLaunchRandom,
  onSelectSpotlight,
}) => {
  const rule = GAME_SCORE_RULES[game.id];
  const [paused, setPaused] = useState(false);

  const featuredIndex = featuredGames.findIndex((g) => g.id === game.id);
  const canCycle = featuredGames.length > 1 && Boolean(onSelectSpotlight);

  // Subtle auto-rotation through featured showcase titles (pauses on hover/focus, reduced motion, or user setting)
  useEffect(() => {
    if (!canCycle || paused || !autoCycleEnabled) return;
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
  }, [canCycle, paused, autoCycleEnabled, featuredGames, game.id, onSelectSpotlight]);

  const stepSpotlight = (dir: -1 | 1) => {
    if (!canCycle || !onSelectSpotlight) return;
    soundFx.uiNav();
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
        className="hub-aura-breathe pointer-events-none absolute -top-24 right-[-6%] w-[520px] h-[380px] rounded-full blur-3xl transition-colors duration-500"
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
            className="hub-ken-burns w-full h-full object-cover object-center opacity-55 md:opacity-95 transition-opacity duration-500"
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

      {/* Razor-sharp framed official Geometry Dash icon elevated cleanly between top controls & thumbnail rail */}
      {isSquareIconShowcase && game.coverImage && (
        <div
          aria-hidden="true"
          className="pointer-events-none hidden md:flex absolute top-[58px] bottom-[104px] right-12 lg:right-[76px] z-[6] items-center justify-center select-none"
        >
          <div
            className="hub-float-gentle relative w-[166px] h-[166px] lg:w-[182px] lg:h-[182px] rounded-[28px] overflow-hidden ring-2 ring-white/25"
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
            <div className="absolute inset-0 ring-1 ring-inset ring-white/30 rounded-[28px]" />
          </div>
        </div>
      )}

      {/* Precision Racing-Ember Bottom Accent Edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] opacity-80 transition-all duration-500"
        style={{
          background: 'linear-gradient(90deg, #ff2229 0%, #ff6a00 24%, #facc15 52%, transparent 88%)',
        }}
      />

      {/* Stage Content */}
      <div className="relative z-10 w-full p-6 sm:p-9 lg:px-11 lg:py-10 flex flex-col justify-between gap-6">
        {/* Top Clean Unboxed Metadata Line (Zero-Pill Discipline) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            key={`meta-${game.id}`}
            className="hub-spotlight-swap flex flex-wrap items-center gap-2.5 text-xs font-semibold text-zinc-300"
            style={{ animationDelay: '0ms' }}
          >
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
              <span className="font-mono-num text-zinc-200/90">+20 XP / 25s Active Play</span>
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
            <div className="hidden sm:flex items-center gap-2">
              <span className="font-mono-num text-xs font-bold tracking-wider text-white pr-1 [text-shadow:0_1px_8px_rgba(0,0,0,0.95),0_0_14px_rgba(0,0,0,0.85)]">
                {String(Math.max(1, featuredIndex + 1)).padStart(2, '0')}
                <span className="text-zinc-300 mx-1">/</span>
                {String(featuredGames.length).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={() => stepSpotlight(-1)}
                aria-label="Previous featured game"
                className="w-8 h-8 rounded-lg bg-black/55 hover:bg-black/80 border border-white/14 hover:border-white/25 text-zinc-300 hover:text-white flex items-center justify-center backdrop-blur-md transition-all active:scale-95 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => stepSpotlight(1)}
                aria-label="Next featured game"
                className="w-8 h-8 rounded-lg bg-black/55 hover:bg-black/80 border border-white/14 hover:border-white/25 text-zinc-300 hover:text-white flex items-center justify-center backdrop-blur-md transition-all active:scale-95 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Hero Title & Synopsis */}
        <div key={game.id} className="max-w-[560px] space-y-3">
          <h1
            className="hub-spotlight-swap font-display text-4xl sm:text-5xl lg:text-[56px] font-black tracking-[-0.02em] text-white leading-[1.02] [text-wrap:balance] drop-shadow-[0_6px_24px_rgba(0,0,0,0.85)]"
            style={{ animationDelay: '40ms' }}
          >
            {game.title}
          </h1>
          <p
            className="hub-spotlight-swap text-sm sm:text-[15.5px] text-zinc-200/90 leading-relaxed max-w-[500px] drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]"
            style={{ animationDelay: '95ms' }}
          >
            {game.description}
          </p>
        </div>

        {/* Bottom Controls + Interactive Featured Rail */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pt-1">
          <div
            key={`actions-${game.id}`}
            className="hub-spotlight-swap space-y-3"
            style={{ animationDelay: '130ms' }}
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onPlay(game)}
                className="relative overflow-hidden inline-flex items-center gap-2.5 px-7 py-3 rounded-xl hub-crimson-cta font-display font-bold text-[15px] tracking-[0.01em] cursor-pointer whitespace-nowrap"
              >
                <span
                  aria-hidden="true"
                  className="hub-cta-glint pointer-events-none absolute inset-y-0 left-0 w-16"
                />
                <Play className="relative z-10 w-4 h-4 fill-current" />
                <span className="relative z-10">Play Now</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleFavorite(game.id)}
                aria-pressed={isFavorite}
                className={`inline-flex items-center gap-2 px-4 py-3 rounded-xl border text-xs font-semibold transition-all active:scale-[0.97] cursor-pointer whitespace-nowrap backdrop-blur-md ${
                  isFavorite
                    ? 'border-[#ff6a00]/65 bg-[#ff5714]/20 text-[#ffa654] hover:bg-[#ff5714]/30'
                    : 'border-white/14 bg-black/50 text-zinc-200 hover:bg-black/75 hover:border-white/25 hover:text-white'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
                {isFavorite ? 'Favorited' : 'Favorite'}
              </button>

              <button
                type="button"
                onClick={onLaunchRandom}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-white/14 bg-black/50 hover:bg-black/75 hover:border-white/25 backdrop-blur-md text-xs font-semibold text-zinc-200 hover:text-white transition-all active:scale-[0.97] cursor-pointer whitespace-nowrap"
              >
                <Dices className="w-3.5 h-3.5 text-[#ff8524]" />
                Surprise Me
              </button>
            </div>

            <p className="text-xs text-zinc-400/90 font-medium tracking-wide truncate max-w-[540px]">
              {game.controls}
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
                    onMouseEnter={() => {
                      if (!active) soundFx.uiHover();
                    }}
                    onClick={() => {
                      if (!active) {
                        soundFx.uiNav();
                        onSelectSpotlight(item.id);
                      }
                    }}
                    title={item.title}
                    aria-label={`Spotlight ${item.title}`}
                    aria-pressed={active}
                    className={`group/thumb relative w-[64px] h-[64px] rounded-xl overflow-hidden transition-all duration-200 cursor-pointer shrink-0 ${
                      active
                        ? 'ring-2 ring-[#fde047] scale-[1.07] shadow-[0_12px_26px_-6px_rgba(0,0,0,0.9),0_0_22px_-4px_rgba(250,204,21,0.65)]'
                        : 'ring-1 ring-white/15 opacity-75 hover:opacity-100 hover:ring-2 hover:ring-[#fde047] hover:scale-[1.04]'
                    }`}
                  >
                    {item.coverImage ? (
                      <img
                        src={item.coverImage}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        draggable={false}
                        className="w-full h-full object-cover object-center transition-transform duration-300 group-hover/thumb:scale-[1.06]"
                      />
                    ) : (
                      <CustomGamePosterArt gameId={item.id} />
                    )}
                    <div
                      aria-hidden="true"
                      className={`absolute inset-0 transition-opacity ${
                        active
                          ? 'bg-gradient-to-t from-black/75 via-transparent via-35% to-transparent'
                          : 'bg-black/35 group-hover/thumb:bg-black/10'
                      }`}
                    />
                    <span className="absolute inset-x-1 bottom-1 z-[2] text-[8.5px] font-display font-bold tracking-tight text-white truncate drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] text-left">
                      {item.title}
                    </span>
                    {active && !paused && autoCycleEnabled && (
                      <span
                        key={`${item.id}-progress`}
                        aria-hidden="true"
                        className="hub-spotlight-progress absolute bottom-0 left-0 h-[2.5px] w-full origin-left bg-[#fde047]"
                        style={{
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
