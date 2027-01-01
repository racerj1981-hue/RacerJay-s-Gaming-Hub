import React from 'react';
import { ChevronRight, Clock, Trophy } from 'lucide-react';
import { GameId, GameLevelProgress, GameMeta, HubSaveData } from '../types';
import { formatPlaytimeClear } from '../utils/activityStats';
import { formatRelativePlayedTime, getRecentlyPlayedGames } from '../utils/hubCatalog';
import { formatGameLevelBadge } from '../utils/storage';
import { soundFx } from '../utils/sound';
import { BrandEmblem } from './BrandEmblem';

interface ContinuePlayingStripProps {
  catalog: GameMeta[];
  recentPlays: HubSaveData['recentPlays'];
  highScores: Partial<Record<GameId, number>>;
  gameLevels: Partial<Record<GameId, GameLevelProgress>>;
  gamePlaySeconds?: Partial<Record<GameId, number>>;
  onPlay: (game: GameMeta) => void;
  onContextMenuGame?: (game: GameMeta, x: number, y: number) => void;
}

export const ContinuePlayingStrip: React.FC<ContinuePlayingStripProps> = ({
  catalog,
  recentPlays,
  highScores,
  gameLevels,
  gamePlaySeconds = {},
  onPlay,
  onContextMenuGame,
}) => {
  const recentGames = getRecentlyPlayedGames(catalog, recentPlays, 4);
  if (recentGames.length === 0) return null;

  return (
    <section aria-label="Continue playing" className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2.5">
          <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-[-0.025em] text-white">
            Continue Playing
          </h2>
          <span className="text-xs font-mono-num text-zinc-500">
            Jump right back in
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {recentGames.map(({ game, entry }) => {
          const savedBadge = formatGameLevelBadge(game.id, gameLevels[game.id]);
          const bestForCard = Math.max(highScores[game.id] ?? 0, entry.bestScore || 0);
          const playedSecs = gamePlaySeconds[game.id] ?? 0;
          const relativeTime = formatRelativePlayedTime(entry.lastPlayedAt);

          return (
            <button
              key={game.id}
              type="button"
              onMouseEnter={() => soundFx.uiHover()}
              onClick={() => onPlay(game)}
              onContextMenu={(e) => {
                if (!onContextMenuGame) return;
                e.preventDefault();
                soundFx.uiOpen();
                onContextMenuGame(game, e.clientX, e.clientY);
              }}
              aria-label={`Resume ${game.title}`}
              className="group relative flex items-center gap-3 p-2.5 pr-3.5 rounded-2xl hub-card-glass hover:border-[var(--hub-accent-border)] hover:-translate-y-0.5 hover:shadow-[0_18px_36px_-18px_rgba(0,0,0,0.96),0_0_24px_-12px_rgba(var(--hub-accent-glow),0.4)] transition-all duration-200 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--hub-accent-bright)] overflow-hidden"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/25 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200"
              />
              <div className="relative w-13 h-13 rounded-xl overflow-hidden ring-1 ring-white/18 group-hover:ring-[var(--hub-accent-border)] shadow-[0_6px_16px_-6px_rgba(0,0,0,0.9)] shrink-0">
                {game.coverImage ? (
                  <img
                    src={game.coverImage}
                    alt={game.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.07] transition-transform duration-300"
                  />
                ) : (
                  <BrandEmblem size={52} className="rounded-xl" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="font-display text-[15px] font-extrabold tracking-[-0.015em] text-white group-hover:text-[var(--hub-accent-bright)] transition-colors truncate leading-tight">
                    {game.title}
                  </div>
                  {relativeTime && (
                    <span className="text-[10px] font-mono-num text-zinc-500 shrink-0 whitespace-nowrap">
                      {relativeTime}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-mono-num text-zinc-400 mt-0.5 truncate">
                  {savedBadge ? (
                    <span className="text-emerald-300 font-bold shrink-0">{savedBadge}</span>
                  ) : bestForCard > 0 ? (
                    <span className="inline-flex items-center gap-1 text-amber-300 font-bold shrink-0">
                      <Trophy className="w-3 h-3 shrink-0" />
                      {bestForCard.toLocaleString()}
                    </span>
                  ) : playedSecs > 0 ? (
                    <span className="inline-flex items-center gap-1 text-zinc-200 font-semibold shrink-0">
                      <Clock className="w-3 h-3 text-[var(--hub-accent-bright)] shrink-0" />
                      {formatPlaytimeClear(playedSecs)}
                    </span>
                  ) : (
                    <span>{game.category}</span>
                  )}

                  {savedBadge && bestForCard > 0 ? (
                    <>
                      <span aria-hidden="true" className="text-zinc-600 shrink-0">·</span>
                      <span className="text-amber-300 font-bold truncate">
                        {bestForCard.toLocaleString()}
                      </span>
                    </>
                  ) : !savedBadge && bestForCard > 0 && playedSecs > 0 ? (
                    <>
                      <span aria-hidden="true" className="text-zinc-600 shrink-0">·</span>
                      <span className="text-zinc-400 truncate">
                        {formatPlaytimeClear(playedSecs)}
                      </span>
                    </>
                  ) : entry.playCount > 0 && !savedBadge && !(bestForCard > 0 && playedSecs > 0) ? (
                    <>
                      <span aria-hidden="true" className="text-zinc-600 shrink-0">·</span>
                      <span className="text-zinc-500 truncate">
                        {entry.playCount} {entry.playCount === 1 ? 'run' : 'runs'}
                      </span>
                    </>
                  ) : null}
                </div>
              </div>

              <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-[var(--hub-accent-bright)] group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>
          );
        })}
      </div>
    </section>
  );
};

