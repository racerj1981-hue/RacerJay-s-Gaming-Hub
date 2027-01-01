import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  Clock,
  Compass,
  Copy,
  FileText,
  FolderPlus,
  Gamepad2,
  Layers,
  Lightbulb,
  ListPlus,
  ListX,
  Pin,
  Play,
  Sparkles,
  Star,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import { GameCollection, GameId, GameLevelProgress, GameMeta, HubSaveData } from '../types';
import { computeGameMastery, getRelatedGames, getUniqueGameProfile } from '../data/gameProfiles';
import { formatDurationExact } from '../utils/activityStats';
import { sanitizeGameGoal } from '../utils/gameContextMenu';
import { MAX_COLLECTIONS } from '../utils/collections';
import { SKILL_BOUNTIES } from '../utils/progression';
import { formatGameLevelBadge } from '../utils/storage';
import { soundFx } from '../utils/sound';
import { CustomGamePosterArt } from './BrandEmblem';

interface GameInfoModalProps {
  game: GameMeta | null;
  catalog: GameMeta[];
  save: HubSaveData;
  isSpotlighted?: boolean;
  focusSection?: 'notes' | 'goal' | null;
  onClose: () => void;
  onSelectGame?: (game: GameMeta) => void;
  onPlay: (game: GameMeta) => void;
  onToggleFavorite: (gameId: GameId) => void;
  onTogglePin?: (gameId: GameId) => void;
  onToggleQueue?: (gameId: GameId) => void;
  onFeatureInSpotlight?: (game: GameMeta) => void;
  onToggleGameInCollection: (collectionId: string, gameId: GameId) => void;
  onCreateCollectionWithGame?: (name: string, gameId: GameId) => { ok: boolean; error?: string };
  onSetGameGoal?: (gameId: GameId, goal: number | null) => void;
  onCopyStatsCard?: (game: GameMeta) => void;
  onUpdateGameNote: (gameId: GameId, note: string) => void;
  onOpenFavorites: () => void;
}

export const GameInfoModal: React.FC<GameInfoModalProps> = ({
  game,
  catalog,
  save,
  isSpotlighted = false,
  focusSection = null,
  onClose,
  onSelectGame,
  onPlay,
  onToggleFavorite,
  onTogglePin,
  onToggleQueue,
  onFeatureInSpotlight,
  onToggleGameInCollection,
  onCreateCollectionWithGame,
  onSetGameGoal,
  onCopyStatsCard,
  onUpdateGameNote,
  onOpenFavorites,
}) => {
  const notesRef = useRef<HTMLTextAreaElement | null>(null);
  const goalInputRef = useRef<HTMLInputElement | null>(null);
  const [goalDraft, setGoalDraft] = useState('');
  const [editingGoal, setEditingGoal] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [playlistErr, setPlaylistErr] = useState<string | null>(null);

  useEffect(() => {
    if (!game) return;
    const existingGoal = save.gameGoals?.[game.id];
    setGoalDraft(existingGoal ? String(existingGoal) : '');
    setEditingGoal(focusSection === 'goal');
    setNewPlaylistName('');
    setPlaylistErr(null);

    if (focusSection === 'notes') {
      window.setTimeout(() => {
        notesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        notesRef.current?.focus();
      }, 90);
    } else if (focusSection === 'goal') {
      window.setTimeout(() => {
        goalInputRef.current?.focus();
      }, 90);
    }
  }, [game?.id, focusSection, save.gameGoals]);

  useEffect(() => {
    if (!game) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        soundFx.uiClose();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [game, onClose]);

  const gameBounties = useMemo(() => {
    if (!game) return [];
    return SKILL_BOUNTIES.filter((b) => b.gameId === game.id);
  }, [game]);

  const relatedGames = useMemo(() => {
    if (!game) return [];
    return getRelatedGames(game, catalog);
  }, [game, catalog]);

  if (!game) return null;

  const profile = getUniqueGameProfile(game.id);
  const clearedBountyCount = gameBounties.filter((b) =>
    save.completedBounties.includes(b.id)
  ).length;
  const mastery = computeGameMastery(game.id, save, clearedBountyCount);
  const accent = game.accentColor || '#ff5a00';

  const isFavorite = save.favorites.includes(game.id);
  const isPinned = (save.pinnedGames ?? []).includes(game.id);
  const isQueued = (save.playQueue ?? []).includes(game.id);
  const bestScore = save.highScores[game.id] ?? 0;
  const playSeconds = save.gamePlaySeconds?.[game.id] ?? 0;
  const levelProgress: GameLevelProgress | undefined = save.gameLevels[game.id];
  const levelBadge = formatGameLevelBadge(game.id, levelProgress);
  const recentEntry = save.recentPlays.find((r) => r.gameId === game.id);
  const playCount = recentEntry?.playCount ?? 0;
  const collections: GameCollection[] = save.collections ?? [];
  const gameNote = save.gameNotes?.[game.id] ?? '';
  const personalGoal = save.gameGoals?.[game.id] ?? null;
  const goalPct =
    personalGoal && personalGoal > 0
      ? Math.min(100, Math.round((bestScore / personalGoal) * 100))
      : 0;
  const goalMet = Boolean(personalGoal && bestScore >= personalGoal);

  const handleDismiss = () => {
    soundFx.uiClose();
    onClose();
  };

  const handleGoalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSetGameGoal) return;
    const parsed = sanitizeGameGoal(goalDraft);
    soundFx.uiClick();
    onSetGameGoal(game.id, parsed);
    setEditingGoal(false);
  };

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateCollectionWithGame) return;
    const res = onCreateCollectionWithGame(newPlaylistName, game.id);
    if (!res.ok) {
      setPlaylistErr(res.error ?? 'Could not create playlist.');
      return;
    }
    soundFx.uiClick();
    setNewPlaylistName('');
    setPlaylistErr(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${game.title} details`}
      onClick={handleDismiss}
    >
      <div
        data-game-inspector={game.id}
        className="hub-pop-enter relative w-full max-w-2xl max-h-[90vh] rounded-3xl hub-cabinet overflow-hidden flex flex-col shadow-[0_32px_96px_-18px_rgba(0,0,0,0.98)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Dynamic Per-Game Signature Top Hairline */}
        <div
          aria-hidden="true"
          className="h-[3px] w-full shrink-0 relative z-20"
          style={{
            background: `linear-gradient(90deg, ${accent}, color-mix(in srgb, ${accent} 45%, transparent), transparent 90%)`,
          }}
        />

        {/* Cinematic Cover Header */}
        <div className="relative h-52 sm:h-56 shrink-0 bg-[#08080e] overflow-hidden">
          {game.coverImage ? (
            <img
              src={game.coverImage}
              alt={game.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center opacity-80"
            />
          ) : (
            <CustomGamePosterArt gameId={game.id} />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background: `radial-gradient(ellipse 60% 70% at 88% 12%, ${accent}38 0%, transparent 65%)`,
            }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#09090f] via-[#09090f]/68 to-[#09090f]/25"
          />

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close game details"
            className="absolute top-4 right-4 z-10 w-9 h-9 rounded-xl bg-black/65 hover:bg-black/85 border border-white/15 text-zinc-200 hover:text-white flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-zinc-300">
                <span
                  className="font-display font-bold uppercase tracking-[0.14em]"
                  style={{ color: accent }}
                >
                  {game.category}
                </span>
                <span aria-hidden="true" className="text-zinc-500">·</span>
                <span className="text-zinc-200">{profile.vibe}</span>
                <span aria-hidden="true" className="text-zinc-500">·</span>
                <span className="font-mono-num text-zinc-300">{profile.difficulty}</span>
                <span aria-hidden="true" className="text-zinc-500 hidden sm:inline">·</span>
                <span className="font-mono-num text-zinc-300 hidden sm:inline">
                  +{game.xpPerRun} XP/run
                </span>
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-black text-white tracking-[-0.03em] leading-none truncate">
                {game.title}
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onToggleFavorite(game.id)}
                aria-pressed={isFavorite}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  isFavorite
                    ? 'bg-amber-400/15 border border-amber-300/50 text-amber-200 hover:bg-amber-400/25'
                    : 'hub-glass-btn text-zinc-100'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
                {isFavorite ? 'Favorited' : 'Favorite'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPlay(game);
                }}
                style={{
                  background: `linear-gradient(135deg, color-mix(in srgb, ${accent} 84%, #000) 0%, color-mix(in srgb, ${accent} 58%, #000) 100%)`,
                  borderColor: `color-mix(in srgb, ${accent} 70%, #fff)`,
                  boxShadow: `0 12px 28px -8px ${accent}95, inset 0 1px 0 rgba(255,255,255,0.28)`,
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border text-sm font-display font-extrabold text-white hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                Play Now
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Details Body */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
          {/* Quick Utility Strip (Queue, Pin, Spotlight, Copy) */}
          <div className="flex flex-wrap items-center gap-2">
            {onToggleQueue && (
              <button
                type="button"
                aria-pressed={isQueued}
                onClick={() => {
                  soundFx.uiClick();
                  onToggleQueue(game.id);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap ${
                  isQueued
                    ? 'bg-sky-500/15 border-sky-400/45 text-sky-200'
                    : 'hub-glass-btn text-zinc-300 hover:text-white'
                }`}
              >
                {isQueued ? <ListX className="w-3.5 h-3.5" /> : <ListPlus className="w-3.5 h-3.5 text-sky-300" />}
                <span>{isQueued ? 'In Play Queue' : 'Add to Queue'}</span>
              </button>
            )}
            {onTogglePin && (
              <button
                type="button"
                aria-pressed={isPinned}
                onClick={() => {
                  soundFx.uiClick();
                  onTogglePin(game.id);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap ${
                  isPinned
                    ? 'bg-[rgba(var(--hub-accent-glow),0.16)] border-[var(--hub-accent-border)] text-white'
                    : 'hub-glass-btn text-zinc-300 hover:text-white'
                }`}
              >
                <Pin className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                <span>{isPinned ? 'Pinned to Top' : 'Pin to Top'}</span>
              </button>
            )}
            {onFeatureInSpotlight && (
              <button
                type="button"
                aria-pressed={isSpotlighted}
                onClick={() => {
                  soundFx.uiNav();
                  onFeatureInSpotlight(game);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer whitespace-nowrap ${
                  isSpotlighted
                    ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200'
                    : 'hub-glass-btn text-zinc-300 hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" style={{ color: accent }} />
                <span>{isSpotlighted ? 'In Spotlight' : 'Feature in Spotlight'}</span>
              </button>
            )}
            {onCopyStatsCard && (
              <button
                type="button"
                onClick={() => onCopyStatsCard(game)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl hub-glass-btn text-xs font-semibold text-zinc-300 hover:text-white transition-all cursor-pointer whitespace-nowrap ml-auto"
              >
                <Copy className="w-3.5 h-3.5 text-zinc-400" />
                <span>Copy Stats</span>
              </button>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-sm text-zinc-300 leading-relaxed">{game.description}</p>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-zinc-400">
              {profile.highlights.map((item, idx) => (
                <React.Fragment key={item}>
                  {idx > 0 && <span aria-hidden="true" className="text-zinc-600">·</span>}
                  <span className="text-zinc-200">{item}</span>
                </React.Fragment>
              ))}
            </div>
          </div>

          {/* Compact Telemetry Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl hub-recessed-well px-3.5 py-3">
              <div className="text-[11px] font-semibold text-zinc-500">Best Score</div>
              <div className="font-mono-num text-sm font-black text-amber-300 mt-1 inline-flex items-center gap-1.5 tabular-nums">
                <Trophy className="w-3.5 h-3.5 shrink-0" />
                {bestScore > 0 ? bestScore.toLocaleString() : '—'}
              </div>
            </div>
            <div className="rounded-xl hub-recessed-well px-3.5 py-3">
              <div className="text-[11px] font-semibold text-zinc-500">Playtime</div>
              <div className="font-mono-num text-sm font-black text-white mt-1 inline-flex items-center gap-1.5 tabular-nums">
                <Clock className="w-3.5 h-3.5 shrink-0" style={{ color: accent }} />
                {playSeconds > 0 ? formatDurationExact(playSeconds) : 'Unplayed'}
              </div>
            </div>
            <div className="rounded-xl hub-recessed-well px-3.5 py-3">
              <div className="text-[11px] font-semibold text-zinc-500">Saved Progress</div>
              <div className="font-mono-num text-sm font-black text-emerald-300 mt-1 truncate">
                {levelBadge ?? 'Ready'}
              </div>
            </div>
            <div className="rounded-xl hub-recessed-well px-3.5 py-3">
              <div className="text-[11px] font-semibold text-zinc-500">Sessions</div>
              <div className="font-mono-num text-sm font-black text-zinc-100 mt-1 tabular-nums">
                {playCount > 0 ? `${playCount} ${playCount === 1 ? 'run' : 'runs'}` : '0 runs'}
              </div>
            </div>
          </div>

          {/* Mastery & Personal Score Goal Split */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Per-Game Mastery Card */}
            <div className="rounded-2xl bg-white/[0.025] border border-white/[0.08] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-300">
                  <Award className="w-4 h-4 shrink-0" style={{ color: mastery.color }} />
                  <span>Game Mastery</span>
                </div>
                <span
                  className="font-display text-sm font-black"
                  style={{ color: mastery.color }}
                >
                  {mastery.tier}
                </span>
              </div>
              <div className="h-1.5 rounded-full hub-recessed-well overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(4, mastery.progressPercent)}%`,
                    background: `linear-gradient(90deg, ${accent}, ${mastery.color})`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono-num text-zinc-400">
                <span>{mastery.points} mastery pts</span>
                <span>
                  {mastery.nextTier ? `${mastery.progressPercent}% → ${mastery.nextTier}` : 'Max Rank'}
                </span>
              </div>
            </div>

            {/* Personal Target Score Goal */}
            <div className="rounded-2xl bg-white/[0.025] border border-white/[0.08] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-300">
                  <Target className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span>Personal Score Goal</span>
                </div>
                {onSetGameGoal && !editingGoal && (
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.uiClick();
                      setEditingGoal(true);
                    }}
                    className="text-[11px] font-semibold text-[var(--hub-accent-bright)] hover:underline cursor-pointer"
                  >
                    {personalGoal ? 'Edit Goal' : 'Set Goal'}
                  </button>
                )}
              </div>

              {editingGoal && onSetGameGoal ? (
                <form onSubmit={handleGoalSubmit} className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      ref={goalInputRef}
                      type="number"
                      min={1}
                      max={9999999}
                      value={goalDraft}
                      onChange={(e) => setGoalDraft(e.target.value)}
                      placeholder={`Target (e.g. ${profile.suggestedGoalScore})`}
                      aria-label={`Personal score goal for ${game.title}`}
                      className="flex-1 min-w-0 h-8 rounded-lg hub-recessed-well focus:border-[var(--hub-accent-border)] focus:outline-none px-2.5 font-mono-num text-xs text-white placeholder:text-zinc-500"
                    />
                    <button
                      type="submit"
                      className="h-8 px-3 rounded-lg hub-crimson-cta text-xs font-bold text-white cursor-pointer shrink-0"
                    >
                      Save
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        const suggested = Math.max(
                          profile.suggestedGoalScore,
                          bestScore > 0 ? Math.round((bestScore * 1.25) / 10) * 10 : profile.suggestedGoalScore
                        );
                        setGoalDraft(String(suggested));
                        onSetGameGoal(game.id, suggested);
                        setEditingGoal(false);
                      }}
                      className="text-[var(--hub-accent-bright)] hover:underline cursor-pointer"
                    >
                      Suggested: {Math.max(
                        profile.suggestedGoalScore,
                        bestScore > 0 ? Math.round((bestScore * 1.25) / 10) * 10 : profile.suggestedGoalScore
                      ).toLocaleString()}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingGoal(false)}
                      className="text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : personalGoal ? (
                <>
                  <div className="h-1.5 rounded-full hub-recessed-well overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.max(4, goalPct)}%`,
                        background: goalMet
                          ? 'linear-gradient(90deg, #10b981, #34d399)'
                          : `linear-gradient(90deg, ${accent}, var(--hub-accent-bright))`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono-num">
                    <span className="text-zinc-300">
                      {bestScore.toLocaleString()} / {personalGoal.toLocaleString()}
                    </span>
                    <span className={goalMet ? 'text-emerald-300 font-bold' : 'text-zinc-400'}>
                      {goalMet ? 'Goal Reached' : `${goalPct}%`}
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-xs text-zinc-400">
                  Set a personal target score (suggested: {profile.suggestedGoalScore.toLocaleString()} pts) to track your runs.
                </p>
              )}
            </div>
          </div>

          {/* Controls Reference */}
          <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: accent }}>
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Controls</span>
            </div>
            <p className="text-sm font-semibold text-white">{game.controls}</p>
          </div>

          {/* Handcrafted Game-Specific Pro Tips */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-300">
              <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
              <span>Pro Tips for {game.title}</span>
            </div>
            <div className="space-y-2">
              {profile.proTips.map((tip, idx) => (
                <div
                  key={tip}
                  className="flex items-start gap-3 rounded-xl bg-white/[0.025] border border-white/[0.07] px-3.5 py-2.5 text-xs text-zinc-200 leading-relaxed"
                >
                  <span
                    className="font-mono-num text-[11px] font-black shrink-0 mt-0.5"
                    style={{ color: accent }}
                  >
                    0{idx + 1}.
                  </span>
                  <span>{tip}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Skill Bounties for This Game */}
          {gameBounties.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-300">
                <Target className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                <span>Skill Bounties</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {gameBounties.map((bounty) => {
                  const done = save.completedBounties.includes(bounty.id);
                  const currentVal = bounty.targetScore
                    ? bestScore
                    : bounty.targetPlaySeconds
                    ? playSeconds
                    : 0;
                  const targetVal = bounty.targetScore ?? bounty.targetPlaySeconds ?? 1;
                  const pct = done ? 100 : Math.min(100, Math.round((currentVal / targetVal) * 100));
                  return (
                    <div
                      key={bounty.id}
                      className={`rounded-xl p-3.5 border space-y-2 ${
                        done
                          ? 'bg-emerald-500/[0.07] border-emerald-400/35'
                          : 'bg-white/[0.025] border-white/[0.08]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold text-white truncate">
                          {bounty.title}
                        </span>
                        <span
                          className={`font-mono-num text-[11px] font-bold shrink-0 ${
                            done ? 'text-emerald-300' : 'text-[var(--hub-accent-bright)]'
                          }`}
                        >
                          {done ? 'Cleared' : `+${bounty.xpReward} XP`}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400">{bounty.description}</p>
                      <div className="h-1.5 rounded-full hub-recessed-well overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${pct}%`,
                            background: done
                              ? 'linear-gradient(90deg, #10b981, #34d399)'
                              : `linear-gradient(90deg, ${accent}, var(--hub-accent-bright))`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Custom Playlists Assignment + Inline Quick Create */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-300">
                <Layers className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                <span>Custom Playlists</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundFx.uiNav();
                  onClose();
                  onOpenFavorites();
                }}
                className="text-[11px] font-semibold text-[var(--hub-accent-bright)] hover:underline cursor-pointer"
              >
                Manage All
              </button>
            </div>

            {collections.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {collections.map((col) => {
                  const included = col.gameIds.includes(game.id);
                  return (
                    <button
                      key={col.id}
                      type="button"
                      aria-pressed={included}
                      onClick={() => {
                        soundFx.uiClick();
                        onToggleGameInCollection(col.id, game.id);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                        included
                          ? 'bg-[rgba(var(--hub-accent-glow),0.16)] border-[var(--hub-accent-border)] text-white'
                          : 'hub-glass-btn text-zinc-300 hover:text-white'
                      }`}
                    >
                      {included && <Check className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />}
                      <span>{col.name}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {onCreateCollectionWithGame && collections.length < MAX_COLLECTIONS && (
              <form onSubmit={handleCreatePlaylist} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newPlaylistName}
                  onChange={(e) => {
                    setNewPlaylistName(e.target.value);
                    if (playlistErr) setPlaylistErr(null);
                  }}
                  maxLength={28}
                  placeholder={`New playlist with ${game.title}...`}
                  aria-label="Create new playlist with this game"
                  className="flex-1 min-w-0 h-8 rounded-xl hub-recessed-well focus:border-[var(--hub-accent-border)] focus:outline-none px-3 text-xs text-white placeholder:text-zinc-500"
                />
                <button
                  type="submit"
                  className="h-8 px-3 rounded-xl hub-glass-btn hover:border-[var(--hub-accent-border)] text-xs font-bold text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                  Create &amp; Add
                </button>
              </form>
            )}
            {playlistErr && <p className="text-xs text-rose-300">{playlistErr}</p>}
          </div>

          {/* Per-Game Strategy Notes (Synced with Game Theater Pit-Stop) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="game-inspector-notes"
                className="flex items-center gap-1.5 text-xs font-bold text-zinc-300"
              >
                <FileText className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                <span>Personal Notes &amp; Tips</span>
              </label>
              <span className="text-[11px] text-zinc-500">Synced with Game Theater</span>
            </div>
            <textarea
              ref={notesRef}
              id="game-inspector-notes"
              rows={3}
              value={gameNote}
              onChange={(e) => onUpdateGameNote(game.id, e.target.value)}
              placeholder={`Write strategies, seed codes, or level notes for ${game.title}...`}
              className="w-full rounded-xl hub-recessed-well focus:border-[var(--hub-accent-border)] focus:outline-none px-3.5 py-2.5 text-xs font-mono text-zinc-100 placeholder:text-zinc-600 resize-y"
            />
          </div>

          {/* Related / Similar Games Switcher */}
          {relatedGames.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
              <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-300">
                <Compass className="w-3.5 h-3.5 text-sky-300" />
                <span>Similar Games You’ll Like</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {relatedGames.map((rel) => {
                  const relProfile = getUniqueGameProfile(rel.id);
                  return (
                    <div
                      key={rel.id}
                      className="rounded-xl hub-recessed-well border border-white/[0.07] hover:border-white/20 p-2.5 flex items-center gap-2.5 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          soundFx.uiNav();
                          if (onSelectGame) onSelectGame(rel);
                        }}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
                      >
                        <div className="w-10 h-10 rounded-lg overflow-hidden ring-1 ring-white/15 shrink-0">
                          {rel.coverImage ? (
                            <img
                              src={rel.coverImage}
                              alt={rel.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          ) : (
                            <CustomGamePosterArt gameId={rel.id} />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-display text-xs font-extrabold text-white group-hover:text-[var(--hub-accent-bright)] truncate">
                            {rel.title}
                          </div>
                          <div className="text-[10.5px] text-zinc-400 truncate">
                            {relProfile.vibe}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onPlay(rel);
                        }}
                        aria-label={`Play ${rel.title}`}
                        className="w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-[var(--hub-accent)] text-zinc-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      >
                        <Play className="w-3 h-3 fill-current" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
