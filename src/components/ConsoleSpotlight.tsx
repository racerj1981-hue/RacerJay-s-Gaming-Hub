import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Dices, Info, Play, Star, Trophy } from 'lucide-react';
import { GameId, GameMeta } from '../types';
import { formatPlaytimeClear } from '../utils/activityStats';
import { soundFx } from '../utils/sound';
import { CustomGamePosterArt } from './BrandEmblem';

interface ConsoleSpotlightProps {
  game: GameMeta;
  featuredGames?: GameMeta[];
  bestScore?: number;
  playSeconds?: number;
  isFavorite: boolean;
  autoCycleEnabled?: boolean;
  onPlay: (game: GameMeta) => void;
  onToggleFavorite: (gameId: GameId) => void;
  onLaunchRandom: () => void;
  onInspectGame?: (game: GameMeta) => void;
  onContextMenuGame?: (game: GameMeta, x: number, y: number) => void;
  onSelectSpotlight?: (gameId: GameId) => void;
}

const AUTO_CYCLE_MS = 8500;

export const ConsoleSpotlight: React.FC<ConsoleSpotlightProps> = ({
  game,
  featuredGames = [],
  bestScore,
  playSeconds,
  isFavorite,
  autoCycleEnabled = true,
  onPlay,
  onToggleFavorite,
  onLaunchRandom,
  onInspectGame,
  onContextMenuGame,
  onSelectSpotlight,
}) => {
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
      onContextMenu={(e) => {
        if (!onContextMenuGame) return;
        e.preventDefault();
        onContextMenuGame(game, e.clientX, e.clientY);
      }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={(e) => {
        if (!canCycle) return;
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          stepSpotlight(-1);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          stepSpotlight(1);
        }
      }}
      className="relative rounded-3xl hub-spotlight-frame overflow-clip min-h-[348px] sm:min-h-[388px] lg:min-h-[416px] flex items-stretch"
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
            className={`hub-ken-burns w-full h-full object-cover ${
              game.id === 'dirtillion'
                ? 'object-[center_78%] md:object-bottom'
                : 'object-center'
            } opacity-42 sm:opacity-62 md:opacity-95 transition-opacity duration-500`}
          />
        ) : (
          <div className="w-full h-full opacity-80">
            <CustomGamePosterArt gameId={game.id} />
          </div>
        )}
      </div>

      {/* Luminous Top Specular Hairline */}
      <div
        aria-hidden="true"
        className="hub-specular-line pointer-events-none absolute inset-x-10 top-0 h-[1px] z-20 opacity-95"
      />

      {/* Sculpted Multi-Stop Directional & Top/Bottom Contrast Scrims */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050509] via-[#06060b]/94 via-44% md:via-46% to-[#050509]/25 md:to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#050509]/82 via-[#06060b]/22 via-42% to-[#050509]/95 md:from-[#050509]/64 md:via-transparent md:via-38% md:to-[#050509]/90"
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

      {/* Precision Bottom Accent Edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] opacity-85 transition-all duration-500"
        style={{
          background:
            'linear-gradient(90deg, var(--hub-red) 0%, var(--hub-accent) 28%, var(--hub-accent-bright) 54%, transparent 88%)',
        }}
      />

      {/* Stage Content */}
      <div className="relative z-10 w-full min-w-0 p-6 sm:p-9 lg:px-11 lg:py-10 flex flex-col justify-between gap-6">
        {/* Top Clean Unboxed Metadata Line (Zero-Pill Discipline) */}
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          <div
            key={`meta-${game.id}`}
            className="hub-spotlight-swap flex flex-wrap items-center gap-x-2 gap-y-1 sm:gap-2.5 text-xs font-semibold text-zinc-200 min-w-0"
            style={{ animationDelay: '0ms' }}
          >
            <span className="inline-flex items-center gap-2 shrink-0">
              <span
                aria-hidden="true"
                className="w-3.5 sm:w-4 h-[2px] rounded-full shrink-0"
                style={{
                  backgroundColor: accent,
                  boxShadow: `0 0 10px ${accent}`,
                }}
              />
              <span
                className="font-display italic font-bold uppercase tracking-[0.14em] sm:tracking-[0.15em] text-[12px] sm:text-[13px]"
                style={{ color: accent }}
              >
                {game.category}
              </span>
            </span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            {playSeconds !== undefined && playSeconds > 0 ? (
              <span className="inline-flex items-center gap-1 font-mono-num text-zinc-100 whitespace-nowrap">
                <Clock className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                {formatPlaytimeClear(playSeconds)} played
              </span>
            ) : (
              <span className="font-mono-num text-zinc-300 whitespace-nowrap">{game.estimatedSession}</span>
            )}
            {bestScore !== undefined && bestScore > 0 && (
              <>
                <span aria-hidden="true" className="text-zinc-600 hidden sm:inline">·</span>
                <span className="hidden sm:inline-flex items-center gap-1 font-mono-num font-bold text-amber-300 whitespace-nowrap">
                  <Trophy className="w-3.5 h-3.5" />
                  Best {bestScore.toLocaleString()}
                </span>
              </>
            )}
          </div>

          {canCycle && (
            <div className="inline-flex items-center gap-1 p-1 pl-2.5 sm:pl-3 rounded-xl bg-[#07070d]/72 border border-white/[0.14] backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_10px_28px_-8px_rgba(0,0,0,0.92)] shrink-0">
              <span className="font-mono-num text-[11px] sm:text-xs font-bold tracking-wider text-white pr-1 sm:pr-1.5 whitespace-nowrap">
                {String(Math.max(1, featuredIndex + 1)).padStart(2, '0')}
                <span className="text-zinc-500 mx-0.5 sm:mx-1">/</span>
                <span className="text-zinc-300">{String(featuredGames.length).padStart(2, '0')}</span>
              </span>
              <button
                type="button"
                onClick={() => stepSpotlight(-1)}
                aria-label="Previous featured game"
                className="w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.16] text-zinc-200 hover:text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => stepSpotlight(1)}
                aria-label="Next featured game"
                className="w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.16] text-zinc-200 hover:text-white flex items-center justify-center transition-all active:scale-95 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Hero Title & Synopsis */}
        <div key={game.id} className="max-w-[540px] space-y-3">
          <h1
            className="hub-spotlight-swap font-display text-4xl sm:text-5xl lg:text-[58px] font-black tracking-[-0.028em] text-white leading-[1.01] [text-wrap:balance] drop-shadow-[0_10px_30px_rgba(0,0,0,0.95)]"
            style={{ animationDelay: '0ms' }}
          >
            {game.title}
          </h1>
          <p
            className="hub-spotlight-swap text-sm sm:text-[15.5px] text-zinc-200/92 leading-relaxed max-w-[475px] line-clamp-3 drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)]"
            style={{ animationDelay: '35ms' }}
          >
            {game.description}
          </p>
        </div>

        {/* Bottom Controls + Interactive Featured Rail */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pt-1 min-w-0">
          <div className="space-y-3 min-w-0 flex-1">
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 sm:gap-2.5">
              <button
                type="button"
                onClick={() => onPlay(game)}
                className="relative overflow-hidden inline-flex items-center justify-center gap-2.5 px-6 sm:px-8 py-3 rounded-xl hub-crimson-cta font-display font-bold text-sm sm:text-[15.5px] tracking-[0.015em] cursor-pointer whitespace-nowrap w-full sm:w-auto"
              >
                <span
                  aria-hidden="true"
                  className="hub-cta-glint pointer-events-none absolute inset-y-0 left-0 w-16"
                />
                <Play className="relative z-10 w-4 h-4 fill-current" />
                <span className="relative z-10">Play Now</span>
              </button>

              <div className={`grid ${onInspectGame ? 'grid-cols-3' : 'grid-cols-2'} sm:flex sm:items-center gap-2 sm:gap-2.5`}>
                <button
                  type="button"
                  onClick={() => onToggleFavorite(game.id)}
                  aria-pressed={isFavorite}
                  className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-4.5 py-2.5 sm:py-3 rounded-xl border text-xs font-semibold transition-all active:scale-[0.97] cursor-pointer whitespace-nowrap backdrop-blur-xl ${
                    isFavorite
                      ? 'border-[var(--hub-accent-border)] bg-[rgba(var(--hub-accent-glow),0.22)] text-[var(--hub-accent-bright)] hover:bg-[rgba(var(--hub-accent-glow),0.3)] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]'
                      : 'hub-glass-btn !bg-[#08080e]/60 hover:!bg-[#11111a]/80'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 shrink-0 ${isFavorite ? 'fill-current' : ''}`} />
                  <span>{isFavorite ? 'Saved' : 'Favorite'}</span>
                </button>

                <button
                  type="button"
                  onClick={onLaunchRandom}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4.5 py-2.5 sm:py-3 rounded-xl hub-glass-btn !bg-[#08080e]/60 hover:!bg-[#11111a]/80 backdrop-blur-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Dices className="w-3.5 h-3.5 shrink-0 text-[var(--hub-accent-bright)]" />
                  <span className="sm:hidden">Spin</span>
                  <span className="hidden sm:inline">Surprise Me</span>
                </button>

                {onInspectGame && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.uiOpen();
                      onInspectGame(game);
                    }}
                    aria-label={`Inspect ${game.title} details`}
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2.5 sm:py-3 rounded-xl hub-glass-btn !bg-[#08080e]/60 hover:!bg-[#11111a]/80 backdrop-blur-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Info className="w-3.5 h-3.5 shrink-0 text-zinc-300" />
                    <span>Details</span>
                  </button>
                )}
              </div>
            </div>

            <p className="text-xs text-zinc-300/85 font-medium tracking-wide line-clamp-2 sm:truncate max-w-[520px]">
              {game.controls}
            </p>

            {/* Mobile/Tablet Tappable Spotlight Switcher Progress Strip */}
            {featuredGames.length > 1 && onSelectSpotlight && (
              <div
                className="flex lg:hidden items-center gap-1.5 pt-1"
                role="group"
                aria-label="Select featured spotlight game"
              >
                {featuredGames.map((item) => {
                  const active = item.id === game.id;
                  return (
                    <button
                      key={`mob-${item.id}`}
                      type="button"
                      onClick={() => {
                        if (!active) {
                          soundFx.uiNav();
                          onSelectSpotlight(item.id);
                        }
                      }}
                      aria-label={`Spotlight ${item.title}`}
                      aria-pressed={active}
                      className="group/bar flex-1 py-1.5 cursor-pointer"
                    >
                      <span
                        className={`block h-1.5 rounded-full overflow-hidden transition-all ${
                          active ? 'bg-white/25' : 'bg-white/15 group-hover/bar:bg-white/30'
                        }`}
                      >
                        {active && (
                          <span
                            key={`mob-prog-${item.id}`}
                            className={`block h-full w-full origin-left rounded-full bg-[var(--hub-accent-bright)] ${
                              !paused && autoCycleEnabled ? 'hub-spotlight-progress' : ''
                            }`}
                            style={
                              !paused && autoCycleEnabled
                                ? { animationDuration: `${AUTO_CYCLE_MS}ms` }
                                : undefined
                            }
                          />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Interactive Featured Spotlight Switcher Cinema Rail */}
          {featuredGames.length > 1 && onSelectSpotlight && (
            <div
              className="hidden lg:flex items-center gap-2 p-2 rounded-2xl bg-[#07070d]/68 border border-white/[0.12] backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_18px_42px_-12px_rgba(0,0,0,0.95)] shrink-0"
              role="group"
              aria-label="Featured spotlight games"
            >
              {featuredGames.map((item) => {
                const active = item.id === game.id;
                const shortTitle =
                  item.id === 'drive-mad-original'
                    ? 'Drive Mad OG'
                    : item.id === 'scritchy-scratchy'
                    ? 'Scritchy'
                    : item.id === 'geometry-dash'
                    ? 'Geo Dash'
                    : item.title;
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
                    onContextMenu={(e) => {
                      if (!onContextMenuGame) return;
                      e.preventDefault();
                      e.stopPropagation();
                      onContextMenuGame(item, e.clientX, e.clientY);
                    }}
                    title={item.title}
                    aria-label={`Spotlight ${item.title}`}
                    aria-pressed={active}
                    className={`group/thumb relative w-[100px] xl:w-[110px] h-[64px] rounded-xl overflow-hidden transition-all duration-200 cursor-pointer shrink-0 ${
                      active
                        ? 'ring-2 ring-[var(--hub-accent-bright)] -translate-y-0.5 shadow-[0_14px_28px_-6px_rgba(0,0,0,0.96),0_0_24px_-4px_rgba(var(--hub-accent-glow),0.62)]'
                        : 'ring-1 ring-white/15 opacity-78 hover:opacity-100 hover:ring-white/38 hover:-translate-y-0.5'
                    }`}
                  >
                    {item.coverImage ? (
                      <img
                        src={item.coverImage}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        draggable={false}
                        className="w-full h-full object-cover object-center transition-transform duration-300 group-hover/thumb:scale-[1.08]"
                      />
                    ) : (
                      <CustomGamePosterArt gameId={item.id} />
                    )}
                    <div
                      aria-hidden="true"
                      className={`absolute inset-0 transition-opacity ${
                        active
                          ? 'bg-gradient-to-t from-black/88 via-black/18 via-48% to-transparent'
                          : 'bg-gradient-to-t from-black/88 via-black/28 to-black/15 group-hover/thumb:via-black/12'
                      }`}
                    />
                    <span className="absolute inset-x-2 bottom-1.5 z-[2] text-[10.5px] font-display font-bold tracking-tight text-white truncate drop-shadow-[0_1px_5px_rgba(0,0,0,0.98)] text-left">
                      {shortTitle}
                    </span>
                    {active && !paused && autoCycleEnabled && (
                      <span
                        key={`${item.id}-progress`}
                        aria-hidden="true"
                        className="hub-spotlight-progress absolute bottom-0 left-0 h-[2.5px] w-full origin-left bg-[var(--hub-accent-bright)] shadow-[0_0_10px_rgba(var(--hub-accent-glow),0.95)]"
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
