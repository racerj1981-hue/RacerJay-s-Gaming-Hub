import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Dices,
  FolderPlus,
  Layers,
  Pencil,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { GameCollection, GameId, GameLevelProgress, GameMeta, GridDensity } from '../types';
import { getLibraryGridClasses } from '../utils/preferences';
import { formatGameLevelBadge } from '../utils/storage';
import { MAX_COLLECTIONS } from '../utils/collections';
import { soundFx } from '../utils/sound';
import { GamePosterCard } from './GamePosterCard';

interface FavoritesCollectionsViewProps {
  allGames: GameMeta[];
  filteredFavorites: GameMeta[];
  favoriteIds: GameId[];
  collections: GameCollection[];
  highScores: Partial<Record<GameId, number>>;
  gamePlaySeconds: Partial<Record<GameId, number>>;
  gameLevels: Partial<Record<GameId, GameLevelProgress>>;
  gridDensity: GridDensity;
  genreTabsNode: React.ReactNode;
  onPlayGame: (game: GameMeta) => void;
  onShuffleGames: (pool: GameMeta[]) => void;
  onToggleFavorite: (gameId: GameId) => void;
  onBrowseAll: () => void;
  onCreateCollection: (name: string) => { ok: boolean; id?: string; error?: string };
  onToggleGameInCollection: (collectionId: string, gameId: GameId) => void;
  onDeleteCollection: (collectionId: string) => void;
}

export const FavoritesCollectionsView: React.FC<FavoritesCollectionsViewProps> = ({
  allGames,
  filteredFavorites,
  favoriteIds,
  collections,
  highScores,
  gamePlaySeconds,
  gameLevels,
  gridDensity,
  genreTabsNode,
  onPlayGame,
  onShuffleGames,
  onToggleFavorite,
  onBrowseAll,
  onCreateCollection,
  onToggleGameInCollection,
  onDeleteCollection,
}) => {
  const [selectedView, setSelectedView] = useState<string>('favorites');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [editingGames, setEditingGames] = useState(false);

  // Fall back to favorites if the currently selected playlist was deleted
  useEffect(() => {
    if (selectedView !== 'favorites' && !collections.some((c) => c.id === selectedView)) {
      setSelectedView('favorites');
      setEditingGames(false);
    }
  }, [collections, selectedView]);

  const activeCollection = useMemo(
    () => collections.find((c) => c.id === selectedView) ?? null,
    [collections, selectedView]
  );

  const displayedGames = useMemo(() => {
    if (!activeCollection) return filteredFavorites;
    const byId = new Map(allGames.map((g) => [g.id, g]));
    return activeCollection.gameIds
      .map((id) => byId.get(id))
      .filter((g): g is GameMeta => Boolean(g));
  }, [activeCollection, allGames, filteredFavorites]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onCreateCollection(newName);
    if (!res.ok) {
      setCreateError(res.error ?? 'Could not create playlist.');
      return;
    }
    soundFx.uiClick();
    setNewName('');
    setCreateError(null);
    setCreating(false);
    if (res.id) {
      setSelectedView(res.id);
      setEditingGames(true);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-baseline gap-3">
            <h1 className="font-display text-3xl sm:text-4xl text-white tracking-[-0.03em]">
              {activeCollection ? activeCollection.name : 'Favorites'}
            </h1>
            <span className="text-xs font-mono-num font-semibold text-zinc-400">
              {displayedGames.length} {activeCollection ? 'in playlist' : 'pinned'}
            </span>
          </div>
          <p className="text-sm text-zinc-400">
            {activeCollection
              ? 'Custom game playlist saved locally on this computer.'
              : 'Your starred games and custom playlists ready for instant launch.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {displayedGames.length >= 2 && (
            <button
              type="button"
              onClick={() => onShuffleGames(displayedGames)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl hub-glass-btn hover:border-[var(--hub-accent-border)] text-xs font-bold text-zinc-100 cursor-pointer whitespace-nowrap"
            >
              <Dices className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
              {activeCollection ? 'Shuffle Playlist' : 'Shuffle Favorites'}
            </button>
          )}
          {activeCollection && (
            <>
              <button
                type="button"
                onClick={() => {
                  soundFx.uiClick();
                  setEditingGames((prev) => !prev);
                }}
                aria-pressed={editingGames}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap transition-all ${
                  editingGames
                    ? 'hub-crimson-cta text-white'
                    : 'hub-glass-btn hover:border-[var(--hub-accent-border)] text-zinc-100'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                {editingGames ? 'Done Editing' : 'Edit Games'}
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFx.uiReset();
                  onDeleteCollection(activeCollection.id);
                }}
                aria-label={`Delete ${activeCollection.name} playlist`}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-rose-500/15 border border-white/[0.09] hover:border-rose-400/45 text-xs font-semibold text-zinc-400 hover:text-rose-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </>
          )}
          {!activeCollection && genreTabsNode}
        </div>
      </div>

      {/* Playlist Selector Strip */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={selectedView === 'favorites'}
          onClick={() => {
            soundFx.uiNav();
            setSelectedView('favorites');
            setEditingGames(false);
          }}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
            selectedView === 'favorites'
              ? 'hub-segment-active text-white border border-[var(--hub-accent-border)]'
              : 'bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-300 hover:text-white'
          }`}
        >
          <Star className="w-3.5 h-3.5 text-amber-300" />
          <span>Starred</span>
          <span className="font-mono-num text-[11px] opacity-75">{favoriteIds.length}</span>
        </button>

        {collections.map((col) => {
          const active = selectedView === col.id;
          return (
            <button
              key={col.id}
              type="button"
              aria-pressed={active}
              data-playlist-tab={col.id}
              onClick={() => {
                soundFx.uiNav();
                setSelectedView(col.id);
                setEditingGames(false);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                active
                  ? 'hub-segment-active text-white border border-[var(--hub-accent-border)]'
                  : 'bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-300 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
              <span>{col.name}</span>
              <span className="font-mono-num text-[11px] opacity-75">{col.gameIds.length}</span>
            </button>
          );
        })}

        {collections.length < MAX_COLLECTIONS && !creating && (
          <button
            type="button"
            data-new-playlist-btn="true"
            onClick={() => {
              soundFx.uiClick();
              setCreating(true);
              setCreateError(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-dashed border-white/20 hover:border-[var(--hub-accent-border)] text-xs font-bold text-zinc-300 hover:text-white transition-all cursor-pointer whitespace-nowrap"
          >
            <FolderPlus className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
            New Playlist
          </button>
        )}
      </div>

      {/* Inline New Playlist Creator */}
      {creating && (
        <form
          onSubmit={handleCreateSubmit}
          className="rounded-2xl hub-card-glass border-[var(--hub-accent-border)] p-4 flex flex-wrap items-center gap-3"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
              if (createError) setCreateError(null);
            }}
            maxLength={28}
            autoFocus
            placeholder="Playlist name (e.g. Speedruns, Quick Breaks)..."
            aria-label="New playlist name"
            className="flex-1 min-w-[200px] h-9 rounded-xl bg-[#07070c] border border-white/[0.12] focus:border-[var(--hub-accent-border)] focus:outline-none px-3.5 text-sm text-white placeholder:text-zinc-500"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl hub-crimson-cta text-xs font-bold text-white cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Create
          </button>
          <button
            type="button"
            onClick={() => {
              setCreating(false);
              setNewName('');
              setCreateError(null);
            }}
            aria-label="Cancel creating playlist"
            className="h-9 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
          {createError && (
            <p role="alert" className="w-full text-xs font-semibold text-rose-300">
              {createError}
            </p>
          )}
        </form>
      )}

      {/* Inline Game Picker for Custom Playlists */}
      {activeCollection && editingGames && (
        <section
          aria-label={`Choose games for ${activeCollection.name}`}
          className="rounded-2xl hub-card-glass border-[var(--hub-accent-border)] p-5 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Add or Remove Games in “{activeCollection.name}”
              </h2>
              <p className="text-xs text-zinc-400">
                Click any title below to toggle it in this playlist.
              </p>
            </div>
            <span className="font-mono-num text-xs font-bold text-[var(--hub-accent-bright)]">
              {activeCollection.gameIds.length} / {allGames.length} selected
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
            {allGames.map((game) => {
              const included = activeCollection.gameIds.includes(game.id);
              return (
                <button
                  key={game.id}
                  type="button"
                  aria-pressed={included}
                  data-playlist-game-toggle={game.id}
                  onClick={() => {
                    soundFx.uiClick();
                    onToggleGameInCollection(activeCollection.id, game.id);
                  }}
                  className={`flex items-center gap-2 p-2 rounded-xl border text-left transition-all cursor-pointer ${
                    included
                      ? 'bg-[rgba(var(--hub-accent-glow),0.16)] border-[var(--hub-accent-border)] text-white'
                      : 'bg-white/[0.025] border-white/[0.08] text-zinc-400 hover:text-white hover:border-white/20'
                  }`}
                >
                  {game.coverImage && (
                    <img
                      src={game.coverImage}
                      alt=""
                      className="w-7 h-7 rounded-lg object-cover shrink-0 ring-1 ring-white/15"
                    />
                  )}
                  <span className="text-xs font-semibold truncate flex-1">{game.title}</span>
                  {included && (
                    <Check className="w-3.5 h-3.5 text-[var(--hub-accent-bright)] shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Displayed Games Grid or Empty State */}
      {displayedGames.length === 0 ? (
        <div className="rounded-3xl hub-card-glass p-12 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[rgba(var(--hub-accent-glow),0.14)] border border-[var(--hub-accent-border)] flex items-center justify-center mx-auto">
            {activeCollection ? (
              <Layers className="w-7 h-7 text-[var(--hub-accent-bright)]" />
            ) : (
              <Star className="w-7 h-7 text-[var(--hub-accent-bright)]" />
            )}
          </div>
          <div className="space-y-1">
            <p className="font-display text-2xl text-white">
              {activeCollection ? `“${activeCollection.name}” has no games yet` : 'No favorite games yet'}
            </p>
            <p className="text-sm text-zinc-400 max-w-md mx-auto">
              {activeCollection
                ? 'Click Edit Games above to pick your favorite titles for this playlist.'
                : 'Hover over any game cover and click the star icon in the top-right corner to pin it here.'}
            </p>
          </div>
          {activeCollection ? (
            <button
              type="button"
              onClick={() => {
                soundFx.uiClick();
                setEditingGames(true);
              }}
              className="px-6 py-2.5 rounded-xl hub-crimson-cta font-bold text-sm cursor-pointer"
            >
              Pick Games for Playlist
            </button>
          ) : (
            <button
              type="button"
              onClick={onBrowseAll}
              className="px-6 py-2.5 rounded-xl hub-crimson-cta font-bold text-sm cursor-pointer"
            >
              Browse All Games
            </button>
          )}
        </div>
      ) : (
        <div className={getLibraryGridClasses(gridDensity, 'console')}>
          {displayedGames.map((game, idx) => (
            <div
              key={`${selectedView}-${game.id}`}
              className="hub-grid-slot"
              style={{ animationDelay: `${Math.min(idx, 11) * 35}ms` }}
            >
              <GamePosterCard
                game={game}
                entranceIndex={idx}
                isFavorite={favoriteIds.includes(game.id)}
                bestScore={highScores[game.id]}
                playSeconds={gamePlaySeconds[game.id]}
                levelBadge={formatGameLevelBadge(game.id, gameLevels[game.id])}
                onPlay={onPlayGame}
                onToggleFavorite={onToggleFavorite}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
