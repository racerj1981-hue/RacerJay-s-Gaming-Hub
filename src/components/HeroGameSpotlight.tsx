import React from 'react';
import { ChevronLeft, ChevronRight, Dices, Flame, Play, Star, Trophy } from 'lucide-react';
import { GameId, GameMeta } from '../types';

interface HeroGameSpotlightProps {
  games: GameMeta[];
  activeGame: GameMeta;
  onSelectGame: (game: GameMeta) => void;
  onPlay: (game: GameMeta) => void;
  onRandom: () => void;
  isFavorite: boolean;
  onToggleFavorite: (gameId: GameId) => void;
  bestScore?: number;
  highScores: Partial<Record<GameId, number>>;
}

const GAME_KEYCAPS: Record<GameId, Array<{ key: string; action: string }>> = {
  shiesty: [
    { key: 'WASD', action: 'Run & Drive' },
    { key: 'CLICK', action: 'Fire / Grab' },
    { key: 'E', action: 'Enter Car' },
  ],
  'drive-mad-original': [
    { key: 'D / →', action: 'Accelerate' },
    { key: 'A / ←', action: 'Reverse & Balance' },
    { key: 'R / SPACE', action: 'Retry' },
  ],
  'drive-mad': [
    { key: 'D / →', action: 'Gas & Wheelie' },
    { key: 'A / ←', action: 'Reverse & Tilt' },
    { key: 'R', action: 'Retry' },
  ],
  'geometry-dash': [
    { key: 'SPACE', action: 'Jump & Fly' },
    { key: 'CLICK', action: 'Jump / Menu' },
    { key: 'ESC', action: 'Pause' },
  ],
  slope: [
    { key: 'A / D', action: 'Steer Left / Right' },
    { key: '← / →', action: 'Arrow Steer' },
    { key: 'SPACE', action: 'Quick Restart' },
  ],
  ovo: [
    { key: 'ARROWS', action: 'Run & Jump' },
    { key: 'DOWN', action: 'Slide / Dive' },
    { key: 'R', action: 'Restart' },
  ],
  'portal-2': [
    { key: 'WASD', action: 'Move & Jump' },
    { key: 'L / R CLICK', action: 'Blue / Orange Portal' },
    { key: 'F', action: 'Carry Cube' },
  ],
  'portal-2-source': [
    { key: 'WASD', action: '3D Move & Jump' },
    { key: 'LMB / E', action: 'Blue / Orange Portal' },
    { key: 'TAB', action: 'Source .vmf Maps' },
  ],
  'scritchy-scratchy': [
    { key: 'MOUSE', action: 'Scratch & Shop' },
    { key: 'GAMEPAD', action: 'Supported' },
    { key: 'ESC', action: 'Pause' },
  ],
  dirtillion: [
    { key: 'WASD', action: 'Move & Jump' },
    { key: 'CLICK', action: 'Dig Dirt' },
    { key: 'E / M', action: 'Bag & Map' },
  ],
  'nitro-drift': [
    { key: 'A / D', action: 'Steer' },
    { key: 'SPACE', action: 'Nitro' },
  ],
  'rocket-bounce': [
    { key: 'SPACE', action: 'Launch & Slam' },
  ],
  'joker-deck': [
    { key: 'CLICK', action: 'Select & Play' },
  ],
  'pulse-orbit': [
    { key: 'SPACE', action: 'Tap Beat' },
  ],
  'meteor-defense': [
    { key: 'WASD', action: 'Move' },
    { key: 'MOUSE', action: 'Fire' },
    { key: 'SPACE', action: 'Dash' },
  ],
  'apex-breaker': [
    { key: 'MOUSE', action: 'Paddle' },
    { key: 'SPACE', action: 'Launch' },
  ],
  'turbo-snake': [
    { key: 'WASD', action: 'Steer' },
    { key: 'SPACE', action: 'Turbo' },
  ],
  'nitro-2048': [
    { key: 'ARROWS', action: 'Slide' },
    { key: 'Z', action: 'Undo' },
  ],
  'apex-survivor': [
    { key: 'WASD', action: 'Move' },
    { key: 'SPACE', action: 'Phase Dash' },
    { key: '1-3', action: 'Draft Upgrade' },
  ],
  'stack-rush': [
    { key: '← / →', action: 'Move' },
    { key: 'SPACE', action: 'Hard Drop' },
    { key: 'C', action: 'Hold' },
  ],
  'bastion-td': [
    { key: '1-4', action: 'Turrets' },
    { key: 'CLICK', action: 'Build / Upgrade' },
    { key: 'SPACE', action: 'Next Wave' },
  ],
  'block-blast': [
    { key: 'DRAG', action: 'Place Block' },
    { key: 'CLEAR', action: 'Chain Combos' },
    { key: 'MENU', action: 'Options & Sound' },
  ],
  'stack-game': [
    { key: 'CLICK / SPACE', action: 'Drop Block' },
    { key: 'SNAP', action: 'Perfect Streak' },
    { key: 'SPACE', action: 'Instant Replay' },
  ],
};

export const HeroGameSpotlight: React.FC<HeroGameSpotlightProps> = ({
  games,
  activeGame,
  onSelectGame,
  onPlay,
  onRandom,
  isFavorite,
  onToggleFavorite,
  bestScore,
  highScores,
}) => {
  const artwork = activeGame.heroImage || activeGame.coverImage;
  const activeIdx = Math.max(0, games.findIndex((g) => g.id === activeGame.id));
  const otherGames = games.filter((g) => g.id !== activeGame.id).slice(0, 4);
  const keycaps = GAME_KEYCAPS[activeGame.id] ?? [];

  const stepSpotlight = (delta: number) => {
    const nextIdx = (activeIdx + delta + games.length) % games.length;
    onSelectGame(games[nextIdx]);
  };

  return (
    <section
      aria-label="Featured game spotlight"
      className="grid grid-cols-1 xl:grid-cols-12 gap-4"
    >
      {/* Left 7 Cols: Cinematic Main Game Stage */}
      <div className="xl:col-span-7 relative rounded-2xl overflow-hidden min-h-[290px] sm:min-h-[340px] flex flex-col justify-between bg-[#09090c] ring-1 ring-white/10 shadow-[0_24px_60px_-20px_rgba(255,30,45,0.45)] group">
        {/* Top Molten Energy Edge */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[2px] z-20 bg-gradient-to-r from-[#ff1e2d] via-[#ff6a00] to-transparent"
        />

        {artwork && (
          <img
            key={activeGame.id}
            src={artwork}
            alt={activeGame.title}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
          />
        )}

        {/* Sharp Contrast Scrims */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#050507] via-[#050507]/82 via-[52%] to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#050507] via-black/25 to-black/40" />

        {/* Top Row: Spotlight Kicker + Carousel Prev/Next */}
        <div className="relative z-10 px-5 sm:px-7 pt-5 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-[0.14em]">
            <span className="inline-flex items-center gap-1 text-[#ff3b30]">
              <Flame className="w-3.5 h-3.5 fill-current" />
              Spotlight
            </span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <span className="text-zinc-200">{activeGame.category}</span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <span className="font-mono-num text-[#ff7a1a]">+{activeGame.xpPerRun} XP</span>
            {bestScore !== undefined && bestScore > 0 && (
              <>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span className="inline-flex items-center gap-1 font-mono-num text-white">
                  <Trophy className="w-3.5 h-3.5 text-[#ff7a1a]" />
                  {bestScore.toLocaleString()}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => stepSpotlight(-1)}
              aria-label="Previous spotlight game"
              className="w-8 h-8 rounded-lg bg-black/70 hover:bg-[#ff1e2d] border border-white/15 hover:border-[#ff6a00] text-zinc-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => stepSpotlight(1)}
              aria-label="Next spotlight game"
              className="w-8 h-8 rounded-lg bg-black/70 hover:bg-[#ff1e2d] border border-white/15 hover:border-[#ff6a00] text-zinc-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Bottom Content: Bold Title, Keycap Controls, Primary Play CTA */}
        <div className="relative z-10 px-5 sm:px-7 pb-6 pt-8 space-y-3.5 max-w-xl">
          <div className="space-y-1.5">
            <h1 className="font-display text-3xl sm:text-5xl text-white tracking-wide leading-[0.95] drop-shadow-[0_6px_24px_rgba(0,0,0,0.98)]">
              {activeGame.title}
            </h1>
            <p className="text-sm text-zinc-200 font-medium leading-snug max-w-md drop-shadow">
              {activeGame.tagline}
            </p>
          </div>

          {/* Tactile Keyboard Keycap Controls Strip */}
          {keycaps.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 pt-0.5">
              {keycaps.map((cap) => (
                <span key={cap.key} className="inline-flex items-center gap-1.5 text-xs text-zinc-300 font-semibold">
                  <kbd className="hub-keycap px-2 py-0.5 rounded-md font-mono-num text-[10px] font-bold text-white">
                    {cap.key}
                  </kbd>
                  <span>{cap.action}</span>
                </span>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onPlay(activeGame)}
              className="inline-flex items-center gap-2 px-6 sm:px-8 py-3 rounded-xl hub-crimson-cta font-display text-sm sm:text-base tracking-wider cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              PLAY NOW
            </button>

            <button
              type="button"
              onClick={onRandom}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-black/75 hover:bg-[#ff1e2d]/20 border border-white/15 hover:border-[#ff6a00] text-white font-bold text-xs sm:text-sm transition-all cursor-pointer whitespace-nowrap"
            >
              <Dices className="w-4 h-4 text-[#ff6a00]" />
              <span>Random<span className="hidden sm:inline"> Game</span></span>
            </button>

            <button
              type="button"
              onClick={() => onToggleFavorite(activeGame.id)}
              aria-label={isFavorite ? `Remove ${activeGame.title} from Favorites` : `Add ${activeGame.title} to Favorites`}
              aria-pressed={isFavorite}
              className={`w-11 h-11 rounded-xl flex items-center justify-center border transition-all cursor-pointer shrink-0 ${
                isFavorite
                  ? 'bg-[#ff6a00]/20 border-[#ff6a00] text-[#ff8c1a]'
                  : 'bg-black/70 border-white/15 text-zinc-300 hover:border-[#ff6a00] hover:text-white'
              }`}
            >
              <Star className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
          </div>

          {/* Sleek Spotlight Progress Indicators */}
          <div className="flex items-center gap-1.5 pt-1" role="group" aria-label="Switch spotlight game">
            {games.map((g) => {
              const selected = g.id === activeGame.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onSelectGame(g)}
                  aria-label={g.title}
                  aria-pressed={selected}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    selected
                      ? 'w-8 bg-gradient-to-r from-[#ff1e2d] to-[#ff6a00]'
                      : 'w-2.5 bg-white/25 hover:bg-white/55'
                  }`}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Right 5 Cols: 2x2 Instant-Play Hot Tiles (4 DIFFERENT Games — Zero Duplicate Art!) */}
      <div className="xl:col-span-5 grid grid-cols-2 gap-3.5">
        {otherGames.map((g) => {
          const score = highScores[g.id];
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => onPlay(g)}
              aria-label={`Quick play ${g.title}`}
              className="group relative rounded-2xl overflow-hidden bg-[#09090c] min-h-[154px] text-left ring-1 ring-white/10 hover:ring-2 hover:ring-[#ff6a00] transition-all duration-200 hover:-translate-y-1 shadow-[0_12px_28px_-12px_rgba(0,0,0,0.95)] hover:shadow-[0_18px_36px_-10px_rgba(255,30,45,0.6)] cursor-pointer"
            >
              {g.coverImage && (
                <img
                  src={g.coverImage}
                  alt={g.title}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-110"
                />
              )}
              <div
                aria-hidden="true"
                className="poster-shine pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-out"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/35 to-black/10" />

              <div className="relative z-10 h-full flex flex-col justify-end p-3.5">
                {score !== undefined && score > 0 && (
                  <div className="inline-flex items-center gap-1 text-[10px] font-mono-num font-bold text-[#ff8c1a] mb-0.5">
                    <Trophy className="w-3 h-3" />
                    {score.toLocaleString()}
                  </div>
                )}
                <div className="font-display text-sm sm:text-base text-white tracking-wide truncate drop-shadow-[0_2px_8px_rgba(0,0,0,0.98)]">
                  {g.title}
                </div>
                <div className="text-[11px] font-semibold text-zinc-300/90">{g.category}</div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
