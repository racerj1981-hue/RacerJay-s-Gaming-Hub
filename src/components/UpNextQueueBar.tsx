import React from 'react';
import { ArrowUpToLine, ListMusic, Play, Trash2, X } from 'lucide-react';
import { GameId, GameMeta } from '../types';
import { soundFx } from '../utils/sound';
import { CustomGamePosterArt } from './BrandEmblem';

interface UpNextQueueBarProps {
  queueIds: GameId[];
  catalog: GameMeta[];
  onPlayNext: (game: GameMeta) => void;
  onPromoteToFront: (gameId: GameId) => void;
  onRemoveFromQueue: (gameId: GameId) => void;
  onClearQueue: () => void;
  onContextMenuGame?: (game: GameMeta, x: number, y: number) => void;
}

export const UpNextQueueBar: React.FC<UpNextQueueBarProps> = ({
  queueIds,
  catalog,
  onPlayNext,
  onPromoteToFront,
  onRemoveFromQueue,
  onClearQueue,
  onContextMenuGame,
}) => {
  const byId = new Map(catalog.map((g) => [g.id, g]));
  const queuedGames = queueIds
    .map((id) => byId.get(id))
    .filter((g): g is GameMeta => Boolean(g));

  if (queuedGames.length === 0) return null;

  const nextGame = queuedGames[0];

  return (
    <section
      aria-label="Up Next Play Queue"
      data-up-next-queue="true"
      className="rounded-2xl hub-card-glass border-[var(--hub-accent-border)] p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-[rgba(var(--hub-accent-glow),0.16)] border border-[var(--hub-accent-border)] flex items-center justify-center shrink-0">
            <ListMusic className="w-4 h-4 text-[var(--hub-accent-bright)]" />
          </span>
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <h2 className="font-display text-base font-extrabold text-white tracking-[-0.015em]">
                Up Next Queue
              </h2>
              <span className="font-mono-num text-xs text-zinc-400">
                {queuedGames.length} {queuedGames.length === 1 ? 'game' : 'games'} lined up
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onPlayNext(nextGame)}
            className="h-8 px-3.5 rounded-xl hub-crimson-cta text-xs font-display font-bold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Play Next: {nextGame.title}
          </button>
          <button
            type="button"
            onClick={() => {
              soundFx.uiReset();
              onClearQueue();
            }}
            aria-label="Clear Up Next Queue"
            className="h-8 px-2.5 rounded-xl hub-glass-btn text-xs font-semibold text-zinc-400 hover:text-rose-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Clear</span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
        {queuedGames.map((game, idx) => (
          <div
            key={game.id}
            onContextMenu={(e) => {
              if (!onContextMenuGame) return;
              e.preventDefault();
              soundFx.uiOpen();
              onContextMenuGame(game, e.clientX, e.clientY);
            }}
            className={`group flex items-center gap-2 pl-2 pr-1.5 py-1.5 rounded-xl border shrink-0 transition-all ${
              idx === 0
                ? 'bg-[rgba(var(--hub-accent-glow),0.14)] border-[var(--hub-accent-border)]'
                : 'hub-recessed-well border-white/[0.08] hover:border-white/20'
            }`}
          >
            <span className="font-mono-num text-[10px] font-bold text-zinc-500 w-4 text-center">
              {idx + 1}
            </span>
            <button
              type="button"
              onClick={() => onPlayNext(game)}
              className="flex items-center gap-2 text-left cursor-pointer"
            >
              <div className="w-7 h-7 rounded-lg overflow-hidden ring-1 ring-white/15 shrink-0">
                {game.coverImage ? (
                  <img
                    src={game.coverImage}
                    alt={game.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <CustomGamePosterArt gameId={game.id} />
                )}
              </div>
              <span className="text-xs font-bold text-white hover:text-[var(--hub-accent-bright)] transition-colors whitespace-nowrap">
                {game.title}
              </span>
            </button>

            {idx > 0 && (
              <button
                type="button"
                onClick={() => {
                  soundFx.uiNav();
                  onPromoteToFront(game.id);
                }}
                title={`Move ${game.title} to front of queue`}
                aria-label={`Move ${game.title} to front of queue`}
                className="w-6 h-6 rounded-lg text-zinc-500 hover:text-white hover:bg-white/[0.08] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ArrowUpToLine className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                soundFx.uiClose();
                onRemoveFromQueue(game.id);
              }}
              aria-label={`Remove ${game.title} from queue`}
              className="w-6 h-6 rounded-lg text-zinc-500 hover:text-rose-300 hover:bg-white/[0.08] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
};
