import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  Clock,
  Compass,
  Copy,
  FileText,
  FolderPlus,
  Info,
  Layers,
  ListPlus,
  ListX,
  Pin,
  PinOff,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  Trophy,
} from 'lucide-react';
import { GameId, GameMeta, HubSaveData } from '../types';
import { computeGameMastery, getRelatedGames, getUniqueGameProfile } from '../data/gameProfiles';
import { SKILL_BOUNTIES } from '../utils/progression';
import { formatPlaytimeClear } from '../utils/activityStats';
import {
  clampContextMenuPosition,
  sanitizeGameGoal,
} from '../utils/gameContextMenu';
import { MAX_PINNED_GAMES, MAX_PLAY_QUEUE } from '../utils/storage';
import { MAX_COLLECTIONS } from '../utils/collections';
import { soundFx } from '../utils/sound';
import { CustomGamePosterArt } from './BrandEmblem';

export interface GameContextMenuState {
  game: GameMeta;
  x: number;
  y: number;
}

interface GameContextMenuProps {
  menu: GameContextMenuState | null;
  catalog: GameMeta[];
  save: HubSaveData;
  isSpotlighted: boolean;
  onClose: () => void;
  onPlay: (game: GameMeta) => void;
  onInspect: (game: GameMeta, focusSection?: 'notes' | 'goal') => void;
  onFeatureInSpotlight: (game: GameMeta) => void;
  onToggleFavorite: (gameId: GameId) => void;
  onTogglePin: (gameId: GameId) => void;
  onToggleQueue: (gameId: GameId) => void;
  onToggleGameInCollection: (collectionId: string, gameId: GameId) => void;
  onCreateCollectionWithGame: (name: string, gameId: GameId) => { ok: boolean; error?: string };
  onSetGameGoal: (gameId: GameId, goal: number | null) => void;
  onCopyStatsCard: (game: GameMeta) => void;
  onResetGameRecord: (game: GameMeta) => void;
}

export const GameContextMenu: React.FC<GameContextMenuProps> = ({
  menu,
  catalog,
  save,
  isSpotlighted,
  onClose,
  onPlay,
  onInspect,
  onFeatureInSpotlight,
  onToggleFavorite,
  onTogglePin,
  onToggleQueue,
  onToggleGameInCollection,
  onCreateCollectionWithGame,
  onSetGameGoal,
  onCopyStatsCard,
  onResetGameRecord,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 16, top: 16 });
  const [playlistsOpen, setPlaylistsOpen] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [playlistErr, setPlaylistErr] = useState<string | null>(null);
  const [goalDraft, setGoalDraft] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  // Reset sub-panels whenever the target game or open coordinates change
  useEffect(() => {
    if (!menu) return;
    setPlaylistsOpen(false);
    setGoalOpen(false);
    setNewPlaylistName('');
    setPlaylistErr(null);
    setConfirmReset(false);
    const existingGoal = save.gameGoals?.[menu.game.id];
    setGoalDraft(existingGoal ? String(existingGoal) : '');
  }, [menu?.game.id, menu?.x, menu?.y, save.gameGoals]);

  // Measure & clamp viewport position accurately (including when inline drawers expand)
  useLayoutEffect(() => {
    if (!menu || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const clamped = clampContextMenuPosition(
      menu.x,
      menu.y,
      rect.width || 292,
      rect.height || 440,
      window.innerWidth,
      window.innerHeight,
      12
    );
    setPos(clamped);
  }, [menu, playlistsOpen, goalOpen, confirmReset, save.collections?.length]);

  // Close on Escape, window resize, or clicking outside
  useEffect(() => {
    if (!menu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        soundFx.uiClose();
        onClose();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (menuRef.current && target && menuRef.current.contains(target)) {
        return;
      }
      onClose();
    };
    const onResize = () => onClose();
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('resize', onResize);
    };
  }, [menu, onClose]);

  const game = menu?.game ?? null;

  const clearedBountyCount = useMemo(() => {
    if (!game) return 0;
    return SKILL_BOUNTIES.filter(
      (b) => b.gameId === game.id && save.completedBounties.includes(b.id)
    ).length;
  }, [game, save.completedBounties]);

  const relatedGame = useMemo(() => {
    if (!game) return null;
    return getRelatedGames(game, catalog)[0] ?? null;
  }, [game, catalog]);

  if (!menu || !game) return null;

  const profile = getUniqueGameProfile(game.id);
  const mastery = computeGameMastery(game.id, save, clearedBountyCount);
  const accent = game.accentColor || '#ff5a00';
  const isFavorite = save.favorites.includes(game.id);
  const isPinned = (save.pinnedGames ?? []).includes(game.id);
  const isQueued = (save.playQueue ?? []).includes(game.id);
  const queueIndex = (save.playQueue ?? []).indexOf(game.id);
  const bestScore = save.highScores[game.id] ?? 0;
  const playSeconds = save.gamePlaySeconds?.[game.id] ?? 0;
  const existingNote = (save.gameNotes?.[game.id] ?? '').trim();
  const currentGoal = save.gameGoals?.[game.id] ?? null;
  const collections = save.collections ?? [];
  const maxPins = MAX_PINNED_GAMES;
  const maxQueue = MAX_PLAY_QUEUE;

  const hasSavedRecord =
    bestScore > 0 ||
    playSeconds > 0 ||
    Boolean(save.gameLevels[game.id]) ||
    existingNote.length > 0 ||
    currentGoal !== null ||
    save.recentPlays.some((r) => r.gameId === game.id);

  const handleCreateInlinePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onCreateCollectionWithGame(newPlaylistName, game.id);
    if (!res.ok) {
      setPlaylistErr(res.error ?? 'Could not create playlist.');
      return;
    }
    soundFx.uiClick();
    setNewPlaylistName('');
    setPlaylistErr(null);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = sanitizeGameGoal(goalDraft);
    soundFx.uiClick();
    onSetGameGoal(game.id, parsed);
    setGoalOpen(false);
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`${game.title} quick actions`}
      data-game-context-menu={game.id}
      onContextMenu={(e) => e.preventDefault()}
      style={{
        left: `${pos.left}px`,
        top: `${pos.top}px`,
      }}
      className="fixed z-[60] w-[296px] max-w-[calc(100vw-24px)] max-h-[calc(100vh-24px)] overflow-y-auto rounded-2xl bg-[#090910]/96 backdrop-blur-2xl border border-white/[0.14] shadow-[0_28px_72px_-12px_rgba(0,0,0,0.98),0_0_0_1px_rgba(255,255,255,0.04)] hub-pop-enter select-none"
    >
      {/* Unique Per-Game Signature Accent Hairline */}
      <div
        aria-hidden="true"
        className="h-[2.5px] w-full shrink-0"
        style={{
          background: `linear-gradient(90deg, ${accent}, color-mix(in srgb, ${accent} 45%, transparent), transparent 92%)`,
        }}
      />

      {/* Bespoke Game Identity Header */}
      <div className="p-3 border-b border-white/[0.08] space-y-2.5 bg-gradient-to-b from-white/[0.03] to-transparent">
        <div className="flex items-center gap-2.5">
          <div
            className="w-11 h-11 rounded-xl overflow-hidden shrink-0 ring-1"
            style={{
              borderColor: `${accent}66`,
              boxShadow: `0 6px 18px -6px ${accent}70`,
            }}
          >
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
          <div className="min-w-0 flex-1">
            <div className="font-display text-sm font-black text-white truncate leading-tight">
              {game.title}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5 text-[11px] font-semibold truncate">
              <span style={{ color: accent }} className="truncate">
                {profile.vibe}
              </span>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span style={{ color: mastery.color }} className="shrink-0">
                {mastery.tier}
              </span>
            </div>
            <div className="flex items-center gap-2 mt-0.5 text-[10.5px] font-mono-num text-zinc-400">
              {bestScore > 0 ? (
                <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                  <Trophy className="w-2.5 h-2.5" />
                  {bestScore.toLocaleString()}
                </span>
              ) : (
                <span>+{game.xpPerRun} XP/run</span>
              )}
              <span aria-hidden="true" className="text-zinc-700">·</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-2.5 h-2.5 text-zinc-500" />
                {playSeconds > 0 ? formatPlaytimeClear(playSeconds) : game.estimatedSession}
              </span>
            </div>
          </div>
        </div>

        {/* Subtle Per-Game Mastery Meter */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] font-mono-num text-zinc-400">
            <span>Mastery · {mastery.tier}</span>
            <span>
              {mastery.nextTier ? `${mastery.progressPercent}% to ${mastery.nextTier}` : 'Maxed'}
            </span>
          </div>
          <div className="h-1 rounded-full bg-black/75 overflow-hidden ring-1 ring-white/[0.06]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.max(4, mastery.progressPercent)}%`,
                background: `linear-gradient(90deg, ${accent}, ${mastery.color})`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Primary Action Bar */}
      <div className="p-2 border-b border-white/[0.07] grid grid-cols-2 gap-1.5">
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            onPlay(game);
          }}
          style={{
            background: `linear-gradient(135deg, color-mix(in srgb, ${accent} 84%, #000) 0%, color-mix(in srgb, ${accent} 58%, #000) 100%)`,
            borderColor: `color-mix(in srgb, ${accent} 70%, #fff)`,
            boxShadow: `0 10px 24px -8px ${accent}90, inset 0 1px 0 rgba(255,255,255,0.26)`,
          }}
          className="h-9 px-3 rounded-xl border text-xs font-display font-extrabold text-white inline-flex items-center justify-center gap-1.5 hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          Play Now
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            soundFx.uiOpen();
            onClose();
            onInspect(game);
          }}
          className="h-9 px-3 rounded-xl hub-glass-btn text-xs font-bold text-zinc-100 hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Info className="w-3.5 h-3.5" style={{ color: accent }} />
          Game Dossier
        </button>
      </div>

      {/* Tactical Quick Actions */}
      <div className="p-1.5 space-y-0.5">
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            soundFx.uiNav();
            onFeatureInSpotlight(game);
            onClose();
          }}
          className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: accent }} />
            <span className="truncate">
              {isSpotlighted ? 'Featured in Spotlight' : 'Feature in Spotlight'}
            </span>
          </span>
          {isSpotlighted && <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />}
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            soundFx.uiClick();
            onToggleQueue(game.id);
            onClose();
          }}
          className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2.5 min-w-0">
            {isQueued ? (
              <ListX className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            ) : (
              <ListPlus className="w-3.5 h-3.5 text-sky-300 shrink-0" />
            )}
            <span className="truncate">
              {isQueued ? 'Remove from Play Queue' : 'Add to Up Next Queue'}
            </span>
          </span>
          <span className="font-mono-num text-[10px] text-zinc-500 shrink-0">
            {isQueued ? `#${queueIndex + 1}` : `${(save.playQueue ?? []).length}/${maxQueue}`}
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            soundFx.uiClick();
            onTogglePin(game.id);
            onClose();
          }}
          className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2.5 min-w-0">
            {isPinned ? (
              <PinOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            ) : (
              <Pin className="w-3.5 h-3.5 text-[var(--hub-accent-bright)] shrink-0" />
            )}
            <span className="truncate">{isPinned ? 'Unpin from Top' : 'Pin to Top of Library'}</span>
          </span>
          <span className="font-mono-num text-[10px] text-zinc-500 shrink-0">
            {(save.pinnedGames ?? []).length}/{maxPins}
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onToggleFavorite(game.id);
            onClose();
          }}
          className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2.5 min-w-0">
            <Star
              className={`w-3.5 h-3.5 shrink-0 ${
                isFavorite ? 'text-amber-300 fill-current' : 'text-zinc-400'
              }`}
            />
            <span className="truncate">{isFavorite ? 'Remove Favorite' : 'Add to Favorites'}</span>
          </span>
          {isFavorite && <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
        </button>

        {/* Inline Playlists Drawer Trigger */}
        <div>
          <button
            type="button"
            role="menuitem"
            aria-expanded={playlistsOpen}
            onClick={() => {
              soundFx.uiHover();
              setPlaylistsOpen((prev) => !prev);
              setGoalOpen(false);
            }}
            className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold transition-colors cursor-pointer ${
              playlistsOpen
                ? 'bg-white/[0.09] text-white'
                : 'text-zinc-200 hover:text-white hover:bg-white/[0.07]'
            }`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <Layers className="w-3.5 h-3.5 text-[var(--hub-accent-bright)] shrink-0" />
              <span className="truncate">Playlists</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-mono-num text-zinc-400 shrink-0">
              <span>{collections.filter((c) => c.gameIds.includes(game.id)).length}</span>
              <ChevronRight
                className={`w-3.5 h-3.5 transition-transform ${playlistsOpen ? 'rotate-90' : ''}`}
              />
            </span>
          </button>

          {playlistsOpen && (
            <div className="mt-1 mb-1.5 mx-1 p-2 rounded-xl hub-recessed-well space-y-1.5">
              {collections.length > 0 ? (
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {collections.map((col) => {
                    const included = col.gameIds.includes(game.id);
                    return (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() => {
                          soundFx.uiClick();
                          onToggleGameInCollection(col.id, game.id);
                        }}
                        className={`w-full px-2 py-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          included
                            ? 'bg-[rgba(var(--hub-accent-glow),0.18)] text-white'
                            : 'text-zinc-300 hover:bg-white/[0.06] hover:text-white'
                        }`}
                      >
                        <span className="truncate">{col.name}</span>
                        {included ? (
                          <Check className="w-3 h-3 text-[var(--hub-accent-bright)] shrink-0" />
                        ) : (
                          <Plus className="w-3 h-3 text-zinc-500 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px] text-zinc-500 px-1">Create your first playlist below:</p>
              )}

              {collections.length < MAX_COLLECTIONS && (
                <form onSubmit={handleCreateInlinePlaylist} className="flex items-center gap-1 pt-1">
                  <input
                    type="text"
                    value={newPlaylistName}
                    onChange={(e) => {
                      setNewPlaylistName(e.target.value);
                      if (playlistErr) setPlaylistErr(null);
                    }}
                    maxLength={24}
                    placeholder="New playlist..."
                    aria-label="New playlist name"
                    className="flex-1 min-w-0 h-7 rounded-lg bg-black/70 border border-white/10 focus:border-[var(--hub-accent-border)] focus:outline-none px-2 text-[11px] text-white placeholder:text-zinc-500"
                  />
                  <button
                    type="submit"
                    aria-label="Create playlist and add game"
                    className="h-7 px-2 rounded-lg hub-crimson-cta text-[11px] font-bold text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <FolderPlus className="w-3 h-3" />
                    Add
                  </button>
                </form>
              )}
              {playlistErr && (
                <p className="text-[10.5px] text-rose-300 px-1">{playlistErr}</p>
              )}
            </div>
          )}
        </div>

        {/* Inline Personal Target Goal Setter */}
        <div>
          <button
            type="button"
            role="menuitem"
            aria-expanded={goalOpen}
            onClick={() => {
              soundFx.uiHover();
              setGoalOpen((prev) => !prev);
              setPlaylistsOpen(false);
            }}
            className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold transition-colors cursor-pointer ${
              goalOpen
                ? 'bg-white/[0.09] text-white'
                : 'text-zinc-200 hover:text-white hover:bg-white/[0.07]'
            }`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <Target className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span className="truncate">
                {currentGoal ? `Goal: ${currentGoal.toLocaleString()} pts` : 'Set Personal Goal'}
              </span>
            </span>
            <ChevronRight
              className={`w-3.5 h-3.5 text-zinc-400 transition-transform shrink-0 ${
                goalOpen ? 'rotate-90' : ''
              }`}
            />
          </button>

          {goalOpen && (
            <form
              onSubmit={handleSaveGoal}
              className="mt-1 mb-1.5 mx-1 p-2 rounded-xl hub-recessed-well space-y-1.5"
            >
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={1}
                  max={9999999}
                  value={goalDraft}
                  onChange={(e) => setGoalDraft(e.target.value)}
                  placeholder={`e.g. ${profile.suggestedGoalScore}`}
                  aria-label={`Target score goal for ${game.title}`}
                  className="flex-1 min-w-0 h-7 rounded-lg bg-black/70 border border-white/10 focus:border-[var(--hub-accent-border)] focus:outline-none px-2 font-mono-num text-[11px] text-white placeholder:text-zinc-500"
                />
                <button
                  type="submit"
                  className="h-7 px-2.5 rounded-lg hub-crimson-cta text-[11px] font-bold text-white cursor-pointer shrink-0"
                >
                  Save
                </button>
              </div>
              <div className="flex items-center justify-between gap-1 text-[10.5px]">
                <button
                  type="button"
                  onClick={() => {
                    const suggested = Math.max(
                      profile.suggestedGoalScore,
                      bestScore > 0 ? Math.round((bestScore * 1.25) / 10) * 10 : profile.suggestedGoalScore
                    );
                    setGoalDraft(String(suggested));
                    soundFx.uiClick();
                    onSetGameGoal(game.id, suggested);
                    setGoalOpen(false);
                  }}
                  className="text-[var(--hub-accent-bright)] hover:underline font-semibold cursor-pointer"
                >
                  Use Suggested ({Math.max(
                    profile.suggestedGoalScore,
                    bestScore > 0 ? Math.round((bestScore * 1.25) / 10) * 10 : profile.suggestedGoalScore
                  ).toLocaleString()})
                </button>
                {currentGoal && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.uiReset();
                      onSetGameGoal(game.id, null);
                      setGoalDraft('');
                      setGoalOpen(false);
                    }}
                    className="text-zinc-400 hover:text-rose-300 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </form>
          )}
        </div>

        {/* Strategy Notes Quick Jump */}
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            soundFx.uiOpen();
            onClose();
            onInspect(game, 'notes');
          }}
          className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2.5 min-w-0">
            <FileText className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <span className="truncate">
              {existingNote ? 'Edit Strategy Note' : 'Write Strategy Note'}
            </span>
          </span>
          {existingNote && (
            <span className="text-[10px] font-mono-num text-emerald-300 shrink-0">Saved</span>
          )}
        </button>
      </div>

      {/* Discovery & Utility Footer Actions */}
      <div className="p-1.5 border-t border-white/[0.07] space-y-0.5">
        {relatedGame && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              soundFx.uiLaunch();
              onClose();
              onPlay(relatedGame);
            }}
            className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <Compass className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span className="truncate">Play Similar: {relatedGame.title}</span>
            </span>
          </button>
        )}

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onCopyStatsCard(game);
            onClose();
          }}
          className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold text-zinc-200 hover:text-white hover:bg-white/[0.07] transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2.5 min-w-0">
            <Copy className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            <span className="truncate">Copy Game Stats Card</span>
          </span>
        </button>

        {hasSavedRecord && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              if (!confirmReset) {
                soundFx.uiHover();
                setConfirmReset(true);
                return;
              }
              soundFx.uiReset();
              onResetGameRecord(game);
              onClose();
            }}
            className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold transition-colors cursor-pointer ${
              confirmReset
                ? 'bg-rose-500/20 text-rose-200 border border-rose-400/40'
                : 'text-zinc-400 hover:text-rose-200 hover:bg-rose-500/10'
            }`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {confirmReset ? 'Click Again to Reset Record' : 'Reset Saved Record'}
              </span>
            </span>
          </button>
        )}
      </div>
    </div>
  );
};
