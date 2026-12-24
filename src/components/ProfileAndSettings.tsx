import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BellOff,
  CalendarCheck,
  Check,
  Clock,
  Cloud,
  Copy,
  Crosshair,
  Download,
  Flame,
  Gift,
  HardDrive,
  KeyRound,
  LogOut,
  Palette,
  Pencil,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { ACHIEVEMENTS, GAMES_CATALOG } from '../data/catalog';
import { GameMeta, HubSaveData, HubTheme } from '../types';
import { computeLevelFromXp, formatGameLevelBadge } from '../utils/storage';
import { getDailyStreakStatus } from '../utils/dailyStreak';
import { encodeSaveCode } from '../utils/saveCode';
import {
  buildGamePerformanceRows,
  formatDurationExact,
  formatMinutesReadable,
  GameRecordSortMode,
} from '../utils/activityStats';
import { formatLastSavedLabel } from '../utils/localAutoSave';
import { GAME_SCORE_RULES, SKILL_BOUNTIES, supportsActivePlayXp } from '../utils/progression';
import { getNextRankTier, getRankTier, HUB_RANK_TIERS } from '../utils/rankCelebration';
import { soundFx } from '../utils/sound';
import { BrandEmblem } from './BrandEmblem';
import { RankBadge } from './RankBadge';
import { BountyTierCrest, ProfileAvatarFrame, TrophyMedallion } from './ProfileIcons';
import { ProfileStatsChart } from './ProfileStatsChart';

export interface CloudSyncState {
  signedIn: boolean;
  displayName: string | null;
  email: string | null;
  syncing: boolean;
  lastSyncedAt: number | null;
  error: string | null;
}

interface ProfileViewProps {
  save: HubSaveData;
  storagePersisted?: boolean;
  linkedFileName?: string | null;
  onUpdateUsername: (name: string) => void;
  onClaimDailyBonus?: () => void;
  onPlayGame?: (game: GameMeta) => void;
  onOpenReflexTool?: () => void;
  onOpenDataSettings?: () => void;
  onPreviewRankCelebration?: () => void;
}

type ProfileSectionTab = 'all' | 'stats' | 'bounties' | 'trophies' | 'leaderboard';

const SHORT_DIVISION_LABELS: Record<string, string> = {
  'Rookie Driver': 'Rookie',
  'Street Runner': 'Street',
  'Track Specialist': 'Track',
  'Apex Contender': 'Apex',
  'Pro Circuit Driver': 'Pro',
  'Grand Prix Legend': 'Legend',
};

function getTrophyProgress(
  achievementId: string,
  save: HubSaveData,
  unlocked: boolean
): { label: string; percent: number } {
  if (unlocked) {
    return { label: 'Unlocked', percent: 100 };
  }

  const highScoreValues = Object.values(save.highScores).filter(
    (v): v is number => typeof v === 'number' && v > 0
  );
  const maxScore = highScoreValues.length > 0 ? Math.max(...highScoreValues) : 0;
  const gamesAt50 = highScoreValues.filter((v) => v >= 50).length;
  const driveMadBest = save.highScores['drive-mad'] ?? 0;

  switch (achievementId) {
    case 'first-launch':
      return {
        label: `Best ${Math.min(50, maxScore)} / 50 pts`,
        percent: Math.min(100, Math.round((maxScore / 50) * 100)),
      };
    case 'explorer-3':
      return {
        label: `${Math.min(3, gamesAt50)} / 3 games scored`,
        percent: Math.min(100, Math.round((gamesAt50 / 3) * 100)),
      };
    case 'collector-fav':
      return {
        label: `${Math.min(2, save.favorites.length)} / 2 favorites`,
        percent: Math.min(100, Math.round((Math.min(2, save.favorites.length) / 2) * 100)),
      };
    case 'high-roller':
      return {
        label: `Best ${Math.min(500, maxScore).toLocaleString()} / 500 pts`,
        percent: Math.min(100, Math.round((maxScore / 500) * 100)),
      };
    case 'speed-demon':
      return save.bestReactionMs
        ? {
            label: `Best ${save.bestReactionMs}ms · Goal <300ms`,
            percent: Math.min(95, Math.round((300 / save.bestReactionMs) * 100)),
          }
        : { label: 'Goal <300ms in F1 Reflex', percent: 0 };
    case 'veteran-5':
      return {
        label: `${Math.min(5, save.totalGamesPlayed)} / 5 sessions`,
        percent: Math.min(100, Math.round((save.totalGamesPlayed / 5) * 100)),
      };
    case 'bridge-master':
      return {
        label: `Drive Mad ${Math.min(300, driveMadBest)} / 300 pts`,
        percent: Math.min(100, Math.round((driveMadBest / 300) * 100)),
      };
    default:
      return { label: 'In progress', percent: 0 };
  }
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  save,
  storagePersisted = false,
  linkedFileName = null,
  onUpdateUsername,
  onClaimDailyBonus,
  onPlayGame,
  onOpenReflexTool,
  onOpenDataSettings,
  onPreviewRankCelebration,
}) => {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(save.username);
  const [savedNotice, setSavedNotice] = useState(false);
  const [sectionTab, setSectionTab] = useState<ProfileSectionTab>('all');
  const [recordSort, setRecordSort] = useState<GameRecordSortMode>('score');
  const [showUnplayed, setShowUnplayed] = useState(false);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!editingName) {
      setDraftName(save.username);
    }
  }, [save.username, editingName]);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const lvl = computeLevelFromXp(save.xp);
  const rankTier = getRankTier(lvl.level);
  const nextTier = getNextRankTier(lvl.level);
  const xpToNext = Math.max(0, lvl.nextLevelXp - lvl.currentLevelXp);
  const streakStatus = useMemo(() => getDailyStreakStatus(save.dailyStreak), [save.dailyStreak]);

  const activeTierIndex = Math.max(
    0,
    HUB_RANK_TIERS.findIndex((t) => t.title === rankTier.title)
  );
  const roadmapFillPercent =
    HUB_RANK_TIERS.length > 1
      ? Math.round((activeTierIndex / (HUB_RANK_TIERS.length - 1)) * 100)
      : 100;

  const favoriteTitle = useMemo(() => {
    const byPlaytime = Object.entries(save.gamePlaySeconds ?? {}).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
    if (byPlaytime.length > 0 && (byPlaytime[0][1] ?? 0) > 0) {
      const found = GAMES_CATALOG.find((g) => g.id === byPlaytime[0][0]);
      if (found) return found.title;
    }
    if (save.recentPlays.length > 0) {
      const top = [...save.recentPlays].sort((a, b) => b.playCount - a.playCount)[0];
      const found = GAMES_CATALOG.find((g) => g.id === top.gameId);
      if (found) return found.title;
    }
    if (save.favorites.length > 0) {
      const found = GAMES_CATALOG.find((g) => g.id === save.favorites[0]);
      if (found) return found.title;
    }
    return null;
  }, [save.gamePlaySeconds, save.recentPlays, save.favorites]);

  const performanceRows = useMemo(
    () => buildGamePerformanceRows(GAMES_CATALOG, save, recordSort),
    [save, recordSort]
  );

  const activeRows = useMemo(
    () => performanceRows.filter((row) => row.hasActivity),
    [performanceRows]
  );

  const displayedRows = useMemo(() => {
    if (showUnplayed || activeRows.length === 0) return performanceRows;
    return activeRows;
  }, [showUnplayed, activeRows, performanceRows]);

  const podiumRows = useMemo(
    () => activeRows.slice(0, 3),
    [activeRows]
  );

  const savedLevelCount = useMemo(
    () =>
      Object.values(save.gameLevels).filter(
        (p) => p && (p.highestLevel > 1 || (p.completedLevels?.length ?? 0) > 0)
      ).length,
    [save.gameLevels]
  );

  const scoredGameCount = useMemo(
    () => Object.values(save.highScores).filter((v) => typeof v === 'number' && v > 0).length,
    [save.highScores]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftName.trim();
    if (!cleaned) return;
    onUpdateUsername(cleaned.slice(0, 24));
    soundFx.uiCopy();
    setEditingName(false);
    setSavedNotice(true);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const bestOverallScore = useMemo(() => {
    const vals = Object.values(save.highScores).filter((v): v is number => typeof v === 'number' && v > 0);
    return vals.length > 0 ? Math.max(...vals) : 0;
  }, [save.highScores]);

  const profileTabs: Array<{ id: ProfileSectionTab; label: string }> = [
    { id: 'all', label: 'Overview' },
    { id: 'stats', label: 'Gameplay Stats' },
    { id: 'leaderboard', label: 'High Scores' },
    { id: 'bounties', label: `Bounties (${save.completedBounties.length}/${SKILL_BOUNTIES.length})` },
    { id: 'trophies', label: `Trophies (${save.unlockedAchievements.length}/${ACHIEVEMENTS.length})` },
  ];

  const showStats = sectionTab === 'all' || sectionTab === 'stats';
  const showBounties = sectionTab === 'all' || sectionTab === 'bounties';
  const showTrophies = sectionTab === 'all' || sectionTab === 'trophies';
  const showLeaderboard = sectionTab === 'all' || sectionTab === 'leaderboard';

  // Radial SVG ring geometry (124px tachometer dial)
  const ringRadius = 49;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - Math.max(0, Math.min(100, lvl.progressPercent)) / 100);

  return (
    <div className="space-y-7">
      {/* Page Header & Clean Section Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-display font-bold uppercase tracking-[0.18em] text-[var(--hub-accent-bright)]">
            <span>Driver Command</span>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <span className="text-zinc-400">Season Telemetry</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-black text-white tracking-[-0.03em]">
            Racer Profile
          </h1>
          <p className="text-sm text-zinc-400">
            Track your driver rank, personal bests, skill bounties, and trophies across all {GAMES_CATALOG.length} games.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter profile sections"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08] max-w-full"
        >
          {profileTabs.map((tab) => {
            const active = sectionTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  if (!active) {
                    soundFx.uiNav();
                    setSectionTab(tab.id);
                  }
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'hub-segment-active text-white'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Cinematic Esports / Motorsport Driver License Hero */}
      <section className="rounded-[28px] hub-spotlight-frame overflow-hidden relative">
        {/* Rank-Tinted Top Laser Accent */}
        <div
          aria-hidden="true"
          className="h-[3px] w-full"
          style={{
            background: `linear-gradient(90deg, ${rankTier.accentFrom} 0%, ${rankTier.accentTo} 52%, transparent 100%)`,
          }}
        />

        {/* Ambient Breathing Rank Aura + Subtle Architectural Grid */}
        <div
          aria-hidden="true"
          className="hub-aura-breathe pointer-events-none absolute -top-28 -right-20 w-[420px] h-[340px] rounded-full blur-3xl"
          style={{
            background: `radial-gradient(circle, ${rankTier.accentTo}44 0%, ${rankTier.accentFrom}28 48%, transparent 74%)`,
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)',
            backgroundSize: '42px 42px',
            maskImage: 'linear-gradient(135deg, black 0%, transparent 70%)',
            WebkitMaskImage: 'linear-gradient(135deg, black 0%, transparent 70%)',
          }}
        />

        <div className="relative z-10 p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
          {/* Left Wing: Sculpted Motorsport Avatar Medallion + Driver Handle */}
          <div className="lg:col-span-6 flex items-center gap-5 sm:gap-6">
            <ProfileAvatarFrame rankTier={rankTier} level={lvl.level} />

            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs font-display font-bold uppercase tracking-[0.14em]">
                <RankBadge tier={rankTier} level={lvl.level} size="xs" />
                <span style={{ color: rankTier.accentTo }}>{rankTier.title}</span>
                {savedNotice && (
                  <span className="text-emerald-400 font-sans normal-case tracking-normal inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Saved
                  </span>
                )}
              </div>

              {!editingName ? (
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="font-display text-2xl sm:text-3xl font-black text-white tracking-[-0.02em] truncate">
                    {save.username}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.uiClick();
                      setDraftName(save.username);
                      setEditingName(true);
                    }}
                    aria-label="Edit driver handle"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.1] text-[11px] font-semibold text-zinc-300 hover:text-white transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3 h-3 text-[#ff8a2b]" />
                    Edit
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="flex items-center gap-2 max-w-sm">
                  <label htmlFor="racer-handle" className="sr-only">
                    Driver Handle
                  </label>
                  <input
                    id="racer-handle"
                    type="text"
                    maxLength={24}
                    autoFocus
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="flex-1 min-w-0 rounded-xl bg-black/70 border border-[#ff6a00]/65 focus:border-[#ff8a2b] focus:ring-2 focus:ring-[#ff5a00]/25 focus:outline-none px-3 py-2 text-sm font-semibold text-white transition-all"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-xl hub-crimson-cta font-bold text-xs cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(save.username);
                      setEditingName(false);
                    }}
                    aria-label="Cancel editing handle"
                    className="p-2 rounded-xl hub-glass-btn text-zinc-400 hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </form>
              )}

              {/* Unboxed Editorial Telemetry Line */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-400">
                <span>
                  {streakStatus.effectiveStreak > 0
                    ? `${streakStatus.effectiveStreak}-Day Login Streak`
                    : 'Daily Bonus Ready'}
                </span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span>
                  {save.bestReactionMs
                    ? `Best Reflex ${save.bestReactionMs}ms`
                    : 'No Reflex Time Yet'}
                </span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span>
                  {favoriteTitle ? `Most Played: ${favoriteTitle}` : 'Ready on the Grid'}
                </span>
              </div>
            </div>
          </div>

          {/* Right Wing: SVG Radial Level Progress Gauge + Shimmering Bar + Preview Level-Up CTA */}
          <div className="lg:col-span-6 flex flex-col sm:flex-row items-center gap-5 sm:gap-6">
            {/* Sculpted Tachometer Radial Level Gauge */}
            <div className="relative w-[124px] h-[124px] shrink-0 flex items-center justify-center">
              <svg
                width="124"
                height="124"
                viewBox="0 0 124 124"
                className="-rotate-90 overflow-visible"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="profileRadialGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor={rankTier.accentFrom} />
                    <stop offset="65%" stopColor={rankTier.accentTo} />
                    <stop offset="100%" stopColor="#ffffff" />
                  </linearGradient>
                  <radialGradient id="profileDialBg" cx="50%" cy="40%" r="60%">
                    <stop offset="0%" stopColor="#1b1926" />
                    <stop offset="100%" stopColor="#08080e" />
                  </radialGradient>
                </defs>
                {/* Outer motorsport tachometer calibration tick ring */}
                <circle
                  cx="62"
                  cy="62"
                  r="58"
                  fill="none"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="2.5"
                  strokeDasharray="2 7.1"
                />
                {/* Recessed inner metallic dial */}
                <circle
                  cx="62"
                  cy="62"
                  r="42"
                  fill="url(#profileDialBg)"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="1"
                />
                {/* Deep recessed track groove */}
                <circle
                  cx="62"
                  cy="62"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="8.5"
                />
                {/* Active Illuminated Level Arc */}
                <circle
                  cx="62"
                  cy="62"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#profileRadialGrad)"
                  strokeWidth="8.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  style={{
                    transition: 'stroke-dashoffset 480ms cubic-bezier(0.22, 1, 0.36, 1)',
                    filter: `drop-shadow(0 0 11px ${rankTier.accentFrom}aa)`,
                  }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono-num text-[9.5px] font-bold uppercase tracking-[0.18em] text-zinc-400">
                  LEVEL
                </span>
                <span className="font-display font-black text-[32px] leading-none text-white tabular-nums drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
                  {lvl.level}
                </span>
                <span
                  className="font-mono-num text-[10px] font-extrabold mt-0.5"
                  style={{ color: rankTier.accentTo }}
                >
                  {lvl.progressPercent}%
                </span>
              </div>
            </div>

            {/* Linear XP Bar + Preview Level-Up GUI Button */}
            <div className="flex-1 w-full space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-display font-bold text-base text-white truncate">
                    Next: Level {lvl.level + 1}
                  </div>
                  <div className="text-xs text-zinc-400">
                    {xpToNext.toLocaleString()} XP needed
                    {nextTier ? ` · ${nextTier.title} at Lvl ${nextTier.minLevel}` : ' · Max Tier'}
                  </div>
                </div>
                <span
                  className="font-mono-num text-xs font-bold shrink-0"
                  style={{ color: rankTier.accentTo }}
                >
                  {lvl.currentLevelXp.toLocaleString()} / {lvl.nextLevelXp.toLocaleString()} XP
                </span>
              </div>

              <div className="h-2.5 rounded-full bg-black/80 overflow-hidden ring-1 ring-white/12 p-0.5">
                <div
                  className="relative h-full rounded-full overflow-hidden transition-all duration-300"
                  style={{
                    width: `${lvl.progressPercent > 0 ? Math.max(5, lvl.progressPercent) : 0}%`,
                    background: `linear-gradient(90deg, ${rankTier.accentFrom}, ${rankTier.accentTo})`,
                    boxShadow: `0 0 14px ${rankTier.accentFrom}`,
                  }}
                >
                  <span aria-hidden="true" className="hub-bar-sheen absolute inset-0 block" />
                </div>
              </div>

              {onPreviewRankCelebration && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] text-zinc-400">
                    Rank-ups animate right in the top bar without interrupting gameplay
                  </span>
                  <button
                    type="button"
                    onClick={onPreviewRankCelebration}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-[#ff5a00]/20 border border-[#ff6a00]/40 hover:border-[#ff8a2b] text-xs font-display font-bold text-[#ff9d52] hover:text-white transition-all cursor-pointer shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Test Level-Up FX</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Hairline-Divided 4-Column Telemetry Strip */}
        <div className="relative z-10 border-t border-white/[0.08] bg-black/35 grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08]">
          <div className="px-6 py-4">
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
              Total XP
            </div>
            <div className="font-mono-num text-xl font-bold text-white mt-0.5 tabular-nums">
              {save.xp.toLocaleString()}
            </div>
          </div>
          <div className="px-6 py-4">
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
              Gameplay Time
            </div>
            <div className="font-mono-num text-xl font-bold text-white mt-0.5 tabular-nums">
              {save.totalPlaySeconds > 0 ? formatDurationExact(save.totalPlaySeconds) : '0m'}
            </div>
          </div>
          <div className="px-6 py-4">
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
              Best High Score
            </div>
            <div className="font-mono-num text-xl font-bold text-amber-300 mt-0.5 tabular-nums">
              {bestOverallScore > 0 ? bestOverallScore.toLocaleString() : '—'}
            </div>
          </div>
          <div className="px-6 py-4">
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
              Trophies &amp; Bounties
            </div>
            <div className="font-mono-num text-xl font-bold text-[#ff8a2b] mt-0.5 tabular-nums">
              {save.unlockedAchievements.length + save.completedBounties.length}
              <span className="text-sm text-zinc-500 font-semibold">
                {' '}
                / {ACHIEVEMENTS.length + SKILL_BOUNTIES.length}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Daily Login Streak Bonus — Escalating XP for Consecutive Daily Visits */}
      {sectionTab === 'all' && (
        <section
          aria-label="Daily Login Streak Bonus"
          className="rounded-3xl hub-card-glass overflow-hidden"
        >
          <div className="p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07]">
            <div className="flex items-center gap-3.5 min-w-0">
              <span
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
                  streakStatus.canClaimToday
                    ? 'bg-[rgba(var(--hub-accent-glow),0.14)] border-[var(--hub-accent-border)] text-[var(--hub-accent-bright)]'
                    : 'bg-emerald-500/14 border-emerald-400/40 text-emerald-300'
                }`}
              >
                {streakStatus.canClaimToday ? (
                  <Gift className="w-5 h-5" />
                ) : (
                  <CalendarCheck className="w-5 h-5" />
                )}
              </span>

              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <h2 className="font-display text-lg font-bold text-white">
                    Daily Login Streak
                  </h2>
                  <span className="font-mono-num text-xs font-bold text-[var(--hub-accent-bright)]">
                    {streakStatus.effectiveStreak}{' '}
                    {streakStatus.effectiveStreak === 1 ? 'Day' : 'Days'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-400 mt-0.5">
                  <span>
                    {streakStatus.canClaimToday
                      ? streakStatus.streakBroken
                        ? `Previous streak ended · Start fresh today for +${streakStatus.todayRewardXp} XP`
                        : `Visit consecutively for bigger XP rewards · Day ${streakStatus.nextClaimStreak} ready`
                      : `Bonus claimed today · Return tomorrow for +${streakStatus.tomorrowRewardXp} XP`}
                  </span>
                  <span aria-hidden="true" className="text-zinc-600">·</span>
                  <span className="font-mono-num text-zinc-300">
                    Best {save.dailyStreak.bestStreak}d
                  </span>
                  <span aria-hidden="true" className="text-zinc-600">·</span>
                  <span className="font-mono-num text-zinc-400">
                    {save.dailyStreak.totalDaysClaimed} total claims
                  </span>
                </div>
              </div>
            </div>

            <div className="shrink-0">
              {streakStatus.canClaimToday && onClaimDailyBonus ? (
                <button
                  type="button"
                  onClick={onClaimDailyBonus}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl hub-crimson-cta text-xs font-display font-bold cursor-pointer whitespace-nowrap"
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>
                    Claim Day {streakStatus.nextClaimStreak} (+{streakStatus.todayRewardXp} XP)
                  </span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/12 border border-emerald-400/35 text-xs font-semibold text-emerald-300 whitespace-nowrap">
                  <Check className="w-3.5 h-3.5" />
                  <span>Claimed Today · Next +{streakStatus.tomorrowRewardXp} XP</span>
                </div>
              )}
            </div>
          </div>

          {/* 7-Day Escalating XP Ladder */}
          <div className="p-5 sm:p-6">
            <div className="grid grid-cols-2 sm:grid-cols-7 gap-2.5">
              {streakStatus.cycleDays.map((slot) => {
                const isClaimed = slot.state === 'claimed';
                const isAvailable = slot.state === 'available';

                return (
                  <div
                    key={slot.dayNumber}
                    className={`rounded-2xl px-3 py-3 border transition-all flex flex-col justify-between gap-2 ${
                      isAvailable
                        ? 'bg-[rgba(var(--hub-accent-glow),0.12)] border-[var(--hub-accent-border)] shadow-[0_12px_26px_-16px_rgba(var(--hub-accent-glow),0.75)]'
                        : isClaimed
                        ? 'bg-emerald-500/[0.08] border-emerald-400/35'
                        : slot.isMilestone
                        ? 'bg-amber-400/[0.04] border-amber-300/20'
                        : 'bg-white/[0.025] border-white/[0.07]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`font-mono-num text-[11px] font-bold ${
                          isAvailable
                            ? 'text-[var(--hub-accent-bright)]'
                            : isClaimed
                            ? 'text-emerald-300'
                            : 'text-zinc-400'
                        }`}
                      >
                        Day {slot.dayNumber}
                      </span>
                      {isClaimed ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : slot.isMilestone ? (
                        <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      ) : null}
                    </div>

                    <div>
                      <div
                        className={`font-mono-num text-sm font-extrabold tabular-nums ${
                          isAvailable
                            ? 'text-white'
                            : isClaimed
                            ? 'text-emerald-200'
                            : slot.isMilestone
                            ? 'text-amber-200'
                            : 'text-zinc-300'
                        }`}
                      >
                        +{slot.xpReward} XP
                      </div>
                      <div className="text-[10.5px] font-medium mt-0.5 text-zinc-400">
                        {isClaimed
                          ? 'Claimed'
                          : isAvailable
                          ? 'Ready today'
                          : slot.isMilestone
                          ? 'Weekly bonus'
                          : 'Upcoming'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Gameplay Time & High Scores Visualization (Recharts) */}
      {showStats && (
        <ProfileStatsChart
          dailyActivity={save.dailyActivity}
          highScores={save.highScores}
          gamePlaySeconds={save.gamePlaySeconds}
          recentPlays={save.recentPlays}
          gameLevels={save.gameLevels}
          totalPlaySeconds={save.totalPlaySeconds}
          bestOverallScore={bestOverallScore}
          onPlayGame={onPlayGame}
        />
      )}

      {/* Zero-Sign-In Automatic Computer Save Status Strip */}
      {sectionTab === 'all' && (
        <section
          aria-label="Automatic Computer Save Status"
          className="rounded-3xl hub-card-glass p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border bg-emerald-500/12 border-emerald-400/35 text-emerald-300">
              {storagePersisted ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <HardDrive className="w-5 h-5" />
              )}
            </span>
            <div className="min-w-0">
              <div className="font-display text-base font-bold text-white flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <span>Automatic Save on This Computer</span>
                <span className="font-mono-num text-[11px] font-semibold text-emerald-300">
                  {formatLastSavedLabel(save.lastSavedAt)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-400 mt-0.5">
                <span>No sign-in required — levels, XP, scores, playtime, and settings save automatically</span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span className="font-mono-num text-zinc-300">
                  {savedLevelCount} {savedLevelCount === 1 ? 'level' : 'levels'}
                </span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span className="font-mono-num text-zinc-300">
                  {scoredGameCount} {scoredGameCount === 1 ? 'high score' : 'high scores'}
                </span>
                {linkedFileName && (
                  <>
                    <span aria-hidden="true" className="text-zinc-600">·</span>
                    <span className="font-mono-num text-emerald-300">File: {linkedFileName}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {onOpenDataSettings && (
            <button
              type="button"
              onClick={() => {
                soundFx.uiNav();
                onOpenDataSettings();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl hub-glass-btn hover:border-[var(--hub-accent-border)] text-xs font-bold text-zinc-100 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
              Backup &amp; Transfer
            </button>
          )}
        </section>
      )}

      {/* 6-Tier Hub Rank Division Roadmap (Shown in Overview) */}
      {sectionTab === 'all' && (
        <section className="rounded-3xl hub-card-glass p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Flame className="w-4 h-4 text-[#ff7a1a]" />
              <h2 className="font-display text-lg text-white">Hub Rank Divisions</h2>
            </div>
            <span className="text-xs text-zinc-400">
              Score Milestones + Active Play XP on embedded games
            </span>
          </div>

          <div className="relative pt-1">
            {/* Base & Active Connecting Track */}
            <div
              aria-hidden="true"
              className="hidden sm:block absolute top-[26px] left-10 right-10 h-[2px] bg-white/[0.1] rounded-full overflow-hidden"
            >
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${roadmapFillPercent}%`,
                  background: `linear-gradient(90deg, ${rankTier.accentFrom}, ${rankTier.accentTo})`,
                }}
              />
            </div>

            <div className="relative grid grid-cols-2 sm:grid-cols-6 gap-3 sm:gap-2">
              {HUB_RANK_TIERS.map((tier, idx) => {
                const isCleared = idx < activeTierIndex;
                const isCurrent = idx === activeTierIndex;
                const isLocked = idx > activeTierIndex;
                const shortLabel = SHORT_DIVISION_LABELS[tier.title] ?? tier.title;

                return (
                  <div
                    key={tier.title}
                    className={`flex sm:flex-col items-center sm:text-center gap-3 sm:gap-2 rounded-2xl p-2.5 sm:py-2.5 sm:px-2 border transition-all ${
                      isCurrent
                        ? 'bg-gradient-to-b from-white/[0.06] to-transparent border-[#ff6a00]/45 shadow-[0_12px_28px_-14px_rgba(255,90,0,0.55)]'
                        : 'bg-white/[0.02] sm:bg-transparent border-white/[0.06] sm:border-transparent'
                    }`}
                  >
                    <div
                      className={`relative flex items-center justify-center rounded-2xl p-1 transition-transform duration-300 shrink-0 ${
                        isCurrent ? 'scale-110' : isLocked ? 'opacity-90' : ''
                      }`}
                    >
                      <RankBadge
                        tier={tier}
                        level={tier.minLevel}
                        size="md"
                        locked={isLocked}
                        cleared={isCleared}
                      />
                    </div>
                    <div className="min-w-0">
                      <div
                        className={`font-display text-xs font-bold leading-tight ${
                          isCurrent
                            ? 'text-white'
                            : isCleared
                            ? 'text-zinc-200'
                            : 'text-zinc-500'
                        }`}
                      >
                        <span className="sm:hidden">{tier.title}</span>
                        <span className="hidden sm:inline">{shortLabel}</span>
                      </div>
                      <div
                        className="font-mono-num text-[10px] font-semibold mt-0.5"
                        style={isCurrent ? { color: tier.accentTo } : undefined}
                      >
                        {isCurrent ? 'Active Tier' : `Lvl ${tier.minLevel}+`}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Skill Bounties — Concrete Score & Reflex Challenges with Game Cover Art */}
      {showBounties && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Crosshair className="w-4 h-4 text-[#ff7a1a]" />
              <h2 className="font-display text-xl text-white">Skill Bounties</h2>
            </div>
            <span className="text-xs font-mono-num text-zinc-400">
              {save.completedBounties.length} of {SKILL_BOUNTIES.length} cleared · Instant XP mid-run
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {SKILL_BOUNTIES.map((bounty) => {
              const completed = save.completedBounties.includes(bounty.id);
              const targetGame = bounty.gameId
                ? GAMES_CATALOG.find((g) => g.id === bounty.gameId)
                : undefined;

              let progressPercent = 0;
              let progressText = '';
              if (bounty.gameId && bounty.targetScore !== undefined) {
                const currentBest = save.highScores[bounty.gameId] ?? 0;
                progressPercent = completed
                  ? 100
                  : Math.min(100, Math.round((currentBest / bounty.targetScore) * 100));
                progressText = `${Math.min(currentBest, bounty.targetScore).toLocaleString()} / ${bounty.targetScore.toLocaleString()} pts`;
              } else if (bounty.targetMs !== undefined) {
                progressPercent = completed
                  ? 100
                  : save.bestReactionMs
                  ? Math.min(95, Math.round((bounty.targetMs / save.bestReactionMs) * 100))
                  : 0;
                progressText = save.bestReactionMs
                  ? `Best ${save.bestReactionMs}ms · Goal <${bounty.targetMs}ms`
                  : `Goal <${bounty.targetMs}ms`;
              }

              const tierTextColor =
                bounty.tier === 'Gold'
                  ? 'text-amber-300'
                  : bounty.tier === 'Silver'
                  ? 'text-slate-200'
                  : 'text-[#ff9447]';

              const tierTopRule =
                bounty.tier === 'Gold'
                  ? 'from-amber-400/75 via-amber-300/35 to-transparent'
                  : bounty.tier === 'Silver'
                  ? 'from-slate-300/55 via-slate-400/20 to-transparent'
                  : 'from-[#ff6a00]/60 via-[#ff2229]/25 to-transparent';

              return (
                <div
                  key={bounty.id}
                  className={`relative rounded-2xl overflow-hidden flex flex-col justify-between transition-all ${
                    completed
                      ? 'bg-gradient-to-br from-[#ff2229]/15 via-[#15141d] to-[#ff6a00]/10 border border-[#ff6a00]/55 shadow-[0_14px_30px_-16px_rgba(255,60,24,0.55)]'
                      : 'hub-card-glass hover:border-white/18'
                  }`}
                >
                  <div
                    aria-hidden="true"
                    className={`h-[2px] w-full bg-gradient-to-r ${
                      completed ? 'from-emerald-400 via-emerald-400/50 to-transparent' : tierTopRule
                    }`}
                  />

                  <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-start gap-3">
                        {targetGame?.coverImage ? (
                          <img
                            src={targetGame.coverImage}
                            alt={targetGame.title}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-xl object-cover ring-1 ring-white/15 shrink-0"
                          />
                        ) : (
                          <BountyTierCrest tier={bounty.tier} size={42} />
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold min-w-0">
                              <span className={tierTextColor}>{bounty.tier}</span>
                              {targetGame && (
                                <>
                                  <span aria-hidden="true" className="text-zinc-600">·</span>
                                  <span className="text-zinc-400 truncate">{targetGame.title}</span>
                                </>
                              )}
                            </div>
                            <span className="font-mono-num text-xs font-bold text-[#ff8a2b] shrink-0">
                              +{bounty.xpReward} XP
                            </span>
                          </div>
                          <h3 className="font-display font-bold text-base text-white truncate mt-0.5">
                            {bounty.title}
                          </h3>
                        </div>
                      </div>
                      <p className="text-xs text-zinc-400 leading-relaxed">{bounty.description}</p>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-mono-num">
                        <span className="text-zinc-400">{progressText}</span>
                        {completed ? (
                          <span className="text-emerald-400 font-sans font-semibold inline-flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" /> Cleared
                          </span>
                        ) : targetGame && onPlayGame ? (
                          <button
                            type="button"
                            onClick={() => onPlayGame(targetGame)}
                            className="inline-flex items-center gap-1 text-[#ff8a2b] hover:text-white font-sans font-bold transition-colors cursor-pointer"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            Play
                          </button>
                        ) : bounty.targetMs !== undefined && onOpenReflexTool ? (
                          <button
                            type="button"
                            onClick={onOpenReflexTool}
                            className="inline-flex items-center gap-1 text-[#ff8a2b] hover:text-white font-sans font-bold transition-colors cursor-pointer"
                          >
                            <Zap className="w-3 h-3" />
                            Test
                          </button>
                        ) : null}
                      </div>
                      <div className="h-1.5 rounded-full bg-black/75 overflow-hidden ring-1 ring-white/[0.08]">
                        <div
                          className={`relative h-full rounded-full overflow-hidden transition-all duration-300 ${
                            completed
                              ? 'bg-emerald-400'
                              : 'bg-gradient-to-r from-[#ff2229] to-[#ff7a18]'
                          }`}
                          style={{ width: `${progressPercent}%` }}
                        >
                          {progressPercent > 0 && !completed && (
                            <span aria-hidden="true" className="hub-bar-sheen absolute inset-0 block" />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Trophies / Achievements with Live Progress Hints */}
      {showTrophies && (
        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Award className="w-4 h-4 text-[#ff7a1a]" />
              <h2 className="font-display text-xl text-white">Trophy Showcase</h2>
            </div>
            <span className="text-xs font-mono-num text-zinc-400">
              {save.unlockedAchievements.length} of {ACHIEVEMENTS.length} unlocked
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {ACHIEVEMENTS.map((ach) => {
              const unlocked = save.unlockedAchievements.includes(ach.id);
              const progress = getTrophyProgress(ach.id, save, unlocked);

              return (
                <div
                  key={ach.id}
                  className={`relative rounded-2xl overflow-hidden transition-all ${
                    unlocked
                      ? 'bg-gradient-to-br from-[#ff2229]/16 via-[#16151f] to-[#ff6a00]/12 border border-[#ff6a00]/55 shadow-[0_14px_30px_-16px_rgba(255,50,30,0.6)]'
                      : 'hub-card-glass'
                  }`}
                >
                  <div
                    aria-hidden="true"
                    className={`h-[2px] w-full bg-gradient-to-r ${
                      unlocked
                        ? 'from-[#ff2229] via-[#ff8a2b] to-amber-300'
                        : 'from-white/15 to-transparent'
                    }`}
                  />
                  <div className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <TrophyMedallion achievementId={ach.id} unlocked={unlocked} size={46} />
                        <div className="min-w-0">
                          <div className="font-display font-bold text-sm text-white truncate">
                            {ach.title}
                          </div>
                          <div className="text-[11px] font-mono-num text-zinc-400">
                            {unlocked ? (
                              <span className="text-emerald-400 font-sans font-semibold inline-flex items-center gap-1">
                                <Check className="w-3 h-3" /> Unlocked
                              </span>
                            ) : (
                              progress.label
                            )}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono-num text-xs font-bold text-[#ff8a2b] shrink-0">
                        +{ach.xpReward} XP
                      </span>
                    </div>

                    <p className="text-xs text-zinc-400 leading-relaxed">{ach.description}</p>

                    <div className="h-1 rounded-full bg-black/75 overflow-hidden ring-1 ring-white/[0.06]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          unlocked
                            ? 'bg-gradient-to-r from-emerald-400 to-amber-300'
                            : 'bg-gradient-to-r from-[#ff2229]/80 to-[#ff7a18]/80'
                        }`}
                        style={{ width: `${progress.percent}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* High Scores & Game Records — Podium + Sortable Performance Table */}
      {showLeaderboard && (
        <section
          data-testid="high-scores-leaderboard"
          aria-label="High Scores and Game Records"
          className="rounded-3xl hub-card-glass overflow-hidden"
        >
          <div className="px-5 sm:px-6 py-4 border-b border-white/[0.07] hub-carbon-strip flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2.5">
                <Trophy className="w-4 h-4 text-amber-300" />
                <h2 className="font-display text-lg sm:text-xl font-extrabold text-white">
                  High Scores &amp; Game Records
                </h2>
              </div>
              <div className="text-xs text-zinc-400 font-mono-num tabular-nums">
                {scoredGameCount} scored {scoredGameCount === 1 ? 'title' : 'titles'} ·{' '}
                {activeRows.length} of {GAMES_CATALOG.length} played
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Sort game records"
                className="inline-flex items-center rounded-xl bg-black/55 p-1 border border-white/[0.08]"
              >
                {(
                  [
                    { id: 'score', label: 'Top Scores' },
                    { id: 'playtime', label: 'Most Playtime' },
                    { id: 'runs', label: 'Most Runs' },
                  ] as const
                ).map((opt) => {
                  const active = recordSort === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        if (!active) {
                          soundFx.uiNav();
                          setRecordSort(opt.id);
                        }
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? 'hub-segment-active text-white'
                          : 'text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {activeRows.length > 0 && activeRows.length < GAMES_CATALOG.length && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.uiClick();
                    setShowUnplayed((prev) => !prev);
                  }}
                  className="px-3 py-2 rounded-xl hub-glass-btn text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer whitespace-nowrap"
                >
                  {showUnplayed ? `Played Only (${activeRows.length})` : `Show All (${GAMES_CATALOG.length})`}
                </button>
              )}
            </div>
          </div>

          {/* Top 3 Podium Strip (Hairline-Divided, Shown When Player Has Recorded Activity) */}
          {podiumRows.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/[0.07] border-b border-white/[0.07] bg-black/25">
              {podiumRows.map((row, idx) => {
                const savedLevelBadge = formatGameLevelBadge(row.game.id, row.levelProgress);
                const rankLabel = idx === 0 ? '#1' : idx === 1 ? '#2' : '#3';
                const rankAccent =
                  idx === 0
                    ? 'text-amber-300'
                    : idx === 1
                    ? 'text-slate-200'
                    : 'text-[#fb923c]';
                const topEdge =
                  idx === 0
                    ? 'from-amber-400/75 via-amber-300/20 to-transparent'
                    : idx === 1
                    ? 'from-slate-300/55 via-slate-300/15 to-transparent'
                    : 'from-orange-400/55 via-orange-400/15 to-transparent';

                return (
                  <div key={`podium-${row.game.id}`} className="relative p-5 flex flex-col justify-between gap-4">
                    <div
                      aria-hidden="true"
                      className={`absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r ${topEdge}`}
                    />
                    <div className="flex items-start gap-3.5">
                      {row.game.coverImage ? (
                        <img
                          src={row.game.coverImage}
                          alt={row.game.title}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-xl object-cover ring-1 ring-white/15 shrink-0"
                        />
                      ) : (
                        <BrandEmblem size={48} className="rounded-xl shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`font-mono-num text-xs font-extrabold ${rankAccent}`}>
                            {rankLabel} {recordSort === 'playtime' ? 'Most Played' : recordSort === 'runs' ? 'Most Runs' : 'High Score'}
                          </span>
                          {savedLevelBadge && (
                            <span className="font-mono-num text-[10.5px] font-bold text-emerald-300 shrink-0">
                              {savedLevelBadge}
                            </span>
                          )}
                        </div>
                        <div className="font-display text-base font-extrabold text-white truncate mt-0.5">
                          {row.game.title}
                        </div>
                        <div className="text-xs text-zinc-400">{row.game.category}</div>
                      </div>
                    </div>

                    <div className="flex items-end justify-between gap-3 pt-1">
                      <div className="flex items-baseline gap-4">
                        <div>
                          <div className="text-[10.5px] text-zinc-500">Best Score</div>
                          <div className="font-mono-num text-lg font-black text-amber-300 tabular-nums leading-tight">
                            {row.bestScore > 0 ? row.bestScore.toLocaleString() : '—'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10.5px] text-zinc-500">Playtime</div>
                          <div className="font-mono-num text-sm font-bold text-zinc-200 tabular-nums leading-tight">
                            {row.playSeconds > 0 ? formatDurationExact(row.playSeconds) : '—'}
                          </div>
                        </div>
                      </div>

                      {onPlayGame && (
                        <button
                          type="button"
                          onClick={() => onPlayGame(row.game)}
                          aria-label={`Play ${row.game.title}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl hub-glass-btn hover:border-[var(--hub-accent-border)] text-xs font-bold cursor-pointer shrink-0"
                        >
                          <Play className="w-3 h-3 fill-current text-[var(--hub-accent-bright)]" />
                          Play
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* High-Density Sortable Records List */}
          <div className="divide-y divide-white/[0.06]">
            {displayedRows.map((row, index) => {
              const { game, bestScore: best, playSeconds, runs } = row;
              const savedLevelBadge = formatGameLevelBadge(game.id, row.levelProgress);
              const rule = GAME_SCORE_RULES[game.id];
              const usesActiveXp = supportsActivePlayXp(game.id);
              const barPercent =
                recordSort === 'playtime'
                  ? row.timeBarPercent
                  : recordSort === 'runs'
                  ? runs > 0
                    ? Math.max(8, Math.round((runs / Math.max(1, displayedRows[0]?.runs ?? 1)) * 100))
                    : 0
                  : row.scoreBarPercent;

              const medalColor =
                row.hasActivity && index === 0
                  ? 'text-amber-300'
                  : row.hasActivity && index === 1
                  ? 'text-slate-200'
                  : row.hasActivity && index === 2
                  ? 'text-[#fb923c]'
                  : 'text-zinc-500';

              return (
                <div
                  key={game.id}
                  className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors"
                >
                  <div className="flex items-center gap-3.5 sm:gap-4 min-w-0 flex-1">
                    <span className={`font-mono-num text-xs font-extrabold w-6 shrink-0 tabular-nums ${medalColor}`}>
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    {game.coverImage ? (
                      <img
                        src={game.coverImage}
                        alt={game.title}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-xl object-cover ring-1 ring-white/15 shrink-0"
                      />
                    ) : (
                      <BrandEmblem size={40} className="rounded-xl shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-display text-sm font-bold text-white truncate">
                          {game.title}
                        </span>
                        {savedLevelBadge && (
                          <span className="font-mono-num text-[11px] font-bold text-emerald-300 shrink-0">
                            · {savedLevelBadge}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-zinc-400 mt-0.5">
                        <span>{game.category}</span>
                        <span aria-hidden="true" className="text-zinc-600">·</span>
                        <span className="font-mono-num text-[11px] text-zinc-500">
                          {rule?.step && !usesActiveXp
                            ? `+${rule.xpPerStep} XP / ${rule.step} pts`
                            : game.estimatedSession}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Relative Performance Bar (Desktop) */}
                  <div className="hidden lg:block w-28 shrink-0" aria-hidden="true">
                    <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                      {barPercent > 0 && (
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${barPercent}%`,
                            background:
                              recordSort === 'playtime'
                                ? 'linear-gradient(90deg, #ff4500, #ff9d3b)'
                                : 'linear-gradient(90deg, #ff7a18, #facc15)',
                          }}
                        />
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 sm:gap-6 shrink-0">
                    <div className="hidden sm:block text-right min-w-[66px]">
                      <div className="text-[10.5px] text-zinc-500 flex items-center justify-end gap-1">
                        <Clock className="w-3 h-3 text-zinc-500" />
                        <span>Time</span>
                      </div>
                      <div
                        className={`font-mono-num text-xs font-semibold tabular-nums ${
                          playSeconds > 0 ? 'text-zinc-200' : 'text-zinc-600'
                        }`}
                      >
                        {playSeconds > 0 ? formatMinutesReadable(playSeconds) : '—'}
                      </div>
                    </div>

                    <div className="hidden md:block text-right min-w-[40px]">
                      <div className="text-[10.5px] text-zinc-500">Runs</div>
                      <div
                        className={`font-mono-num text-xs font-semibold tabular-nums ${
                          runs > 0 ? 'text-zinc-300' : 'text-zinc-600'
                        }`}
                      >
                        {runs > 0 ? runs : '—'}
                      </div>
                    </div>

                    <div className="text-right min-w-[76px]">
                      <div className="text-[10.5px] text-zinc-500">Best Score</div>
                      <div
                        className={`font-mono-num text-sm font-bold tabular-nums ${
                          best > 0 ? 'text-amber-300' : 'text-zinc-600'
                        }`}
                      >
                        {best > 0 ? best.toLocaleString() : '—'}
                      </div>
                    </div>

                    {onPlayGame && (
                      <button
                        type="button"
                        onClick={() => onPlayGame(game)}
                        aria-label={`Play ${game.title}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl hub-glass-btn hover:border-[var(--hub-accent-border)] text-xs font-bold cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current text-[var(--hub-accent-bright)]" />
                        Play
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};

interface SettingsViewProps {
  save: HubSaveData;
  cloudSync: CloudSyncState;
  onCloudSignIn: () => void;
  onCloudSignOut: () => void;
  onCloudSyncNow: () => void;
  onChangeTheme: (theme: HubTheme) => void;
  onToggleQuietLeveling: () => void;
  onToggleSound: () => void;
  onExportSave: () => void;
  onImportSaveFile: (file: File) => void;
  onApplySaveCode: (code: string) => { ok: boolean; message: string };
  onResetAll: () => void;
  importFeedback: string | null;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  save,
  cloudSync,
  onCloudSignIn,
  onCloudSignOut,
  onCloudSyncNow,
  onChangeTheme,
  onToggleQuietLeveling,
  onToggleSound,
  onExportSave,
  onImportSaveFile,
  onApplySaveCode,
  onResetAll,
  importFeedback,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [saveCodeInput, setSaveCodeInput] = useState('');
  const [codeCopied, setCodeCopied] = useState(false);
  const [codeFeedback, setCodeFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const lvl = computeLevelFromXp(save.xp);
  const scoredTitles = Object.values(save.highScores).filter((v) => typeof v === 'number' && v > 0).length;
  const savedLevelCount = Object.values(save.gameLevels).filter(
    (p) => p && (p.highestLevel > 1 || (p.completedLevels?.length ?? 0) > 0)
  ).length;
  const generatedCode = useMemo(() => encodeSaveCode(save), [save]);

  const handleCopySaveCode = async () => {
    try {
      await navigator.clipboard.writeText(generatedCode);
      soundFx.uiCopy();
      setCodeCopied(true);
      window.setTimeout(() => setCodeCopied(false), 2200);
    } catch {
      soundFx.uiClick();
      setCodeFeedback({ ok: true, message: 'Select and copy your Save Code from the box below.' });
    }
  };

  const handleRestoreSaveCode = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onApplySaveCode(saveCodeInput);
    setCodeFeedback(res);
    if (res.ok) {
      setSaveCodeInput('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-3xl sm:text-4xl text-white tracking-[-0.03em]">
          Hub Settings
        </h1>
        <p className="text-sm text-zinc-400">
          Customize your console layout, manage arcade audio, or export a local backup of your progress.
        </p>
      </div>

      {/* Layout Style Switcher */}
      <section className="rounded-3xl hub-card-glass p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <Palette className="w-5 h-5 text-[#ff7a1a]" />
          <div>
            <h2 className="font-display text-lg text-white leading-tight">Console Layout Style</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Choose between the full-bleed Console Home stage or the 3-column Command Deck.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => onChangeTheme('amber')}
            className={`text-left rounded-2xl p-5 border transition-all cursor-pointer space-y-4 ${
              save.theme === 'amber'
                ? 'border-[#ff6a00]/80 bg-gradient-to-br from-[#ff2229]/16 via-[#14131d] to-[#ff6a00]/10 shadow-[0_14px_34px_-16px_rgba(255,70,20,0.65)]'
                : 'border-white/[0.09] bg-black/45 hover:border-white/25'
            }`}
          >
            {/* Mini Console Home Wireframe */}
            <div aria-hidden="true" className="h-24 rounded-xl bg-[#07070c] border border-white/10 p-2.5 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded bg-gradient-to-br from-[#ff2229] to-[#ff6a00]" />
                  <div className="h-1.5 w-14 rounded bg-white/20" />
                </div>
                <div className="flex gap-1.5">
                  <div className="h-1.5 w-6 rounded bg-[#ff6a00]/80" />
                  <div className="h-1.5 w-6 rounded bg-white/15" />
                  <div className="h-1.5 w-6 rounded bg-white/15" />
                </div>
                <div className="h-2.5 w-8 rounded bg-white/10" />
              </div>
              <div className="h-7 w-full rounded-lg bg-gradient-to-r from-[#12121a] via-[#1c1620] to-[#ff5a00]/35 border border-white/10" />
              <div className="grid grid-cols-4 gap-1.5 flex-1">
                <div className="rounded bg-white/14 ring-1 ring-[#fde047]/80" />
                <div className="rounded bg-white/10" />
                <div className="rounded bg-white/10" />
                <div className="rounded bg-white/10" />
              </div>
            </div>

            <div>
              <div className="font-display font-bold text-base text-white flex items-center justify-between">
                <span>Console Home</span>
                {save.theme === 'amber' && (
                  <span className="text-xs font-semibold text-[#ff8a2b] inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Active
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                Full-bleed atmospheric stage with floating glass top bar, seamless game spotlight, and 4-column poster gallery.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChangeTheme('midnight')}
            className={`text-left rounded-2xl p-5 border transition-all cursor-pointer space-y-4 ${
              save.theme === 'midnight'
                ? 'border-[#ff6a00]/80 bg-gradient-to-br from-[#ff2229]/16 via-[#14131d] to-[#ff6a00]/10 shadow-[0_14px_34px_-16px_rgba(255,70,20,0.65)]'
                : 'border-white/[0.09] bg-black/45 hover:border-white/25'
            }`}
          >
            {/* Mini Command Deck Wireframe */}
            <div aria-hidden="true" className="h-24 rounded-xl bg-[#050508] border border-white/10 p-2.5 flex gap-2">
              <div className="w-10 rounded-lg bg-[#111018] border border-white/10 p-1.5 flex flex-col gap-1">
                <div className="h-2 w-full rounded bg-[#ff6a00]/65" />
                <div className="h-1.5 w-full rounded bg-white/12" />
                <div className="h-1.5 w-full rounded bg-white/12" />
              </div>
              <div className="flex-1 rounded-lg bg-[#0b0a10] border border-white/10 p-2 grid grid-cols-4 gap-1.5">
                <div className="rounded bg-white/10" />
                <div className="rounded bg-white/10" />
                <div className="rounded bg-white/10" />
                <div className="rounded bg-white/10" />
              </div>
              <div className="w-12 rounded-lg bg-[#111018] border border-[#ff6a00]/30 p-1.5 flex flex-col gap-1">
                <div className="h-3 w-full rounded bg-[#ff2229]/30" />
                <div className="h-5 w-full rounded bg-white/10" />
              </div>
            </div>

            <div>
              <div className="font-display font-bold text-base text-white flex items-center justify-between">
                <span>Command Deck</span>
                {save.theme === 'midnight' && (
                  <span className="text-xs font-semibold text-[#ff8a2b] inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Active
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                Pitch-black 3-column workstation with pinned left navigation, Today’s Pick rail, and quick save controls.
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Sound Effects & Quiet Leveling */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="rounded-3xl hub-card-glass p-6 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              {save.soundEnabled ? (
                <Volume2 className="w-4 h-4 text-[#ff8a2b]" />
              ) : (
                <VolumeX className="w-4 h-4 text-zinc-500" />
              )}
              <h2 className="font-display text-lg text-white">Sound Effects</h2>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Mute or unmute all website UI sounds, built-in arcade audio, and embedded hub games in one click.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleSound}
              className={`inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl border text-sm font-bold transition-all cursor-pointer ${
                save.soundEnabled
                  ? 'border-[#ff6a00]/55 bg-[#ff5a00]/12 hover:bg-[#ff5a00]/22 text-white'
                  : 'border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300'
              }`}
            >
              {save.soundEnabled ? (
                <Volume2 className="w-4 h-4 text-[#ff8a2b]" />
              ) : (
                <VolumeX className="w-4 h-4 text-zinc-500" />
              )}
              {save.soundEnabled ? 'Sound Effects: On' : 'Sound Effects: Muted'}
            </button>
            <button
              type="button"
              disabled={!save.soundEnabled}
              onClick={() => soundFx.uiPreview()}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                save.soundEnabled
                  ? 'hub-glass-btn hover:border-[#ff6a00]/65 text-zinc-200 hover:text-white cursor-pointer'
                  : 'border border-white/[0.06] bg-white/[0.02] text-zinc-600 cursor-not-allowed'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#ff8a2b]" />
              Test UI Sounds
            </button>
          </div>
        </section>

        <section className="rounded-3xl hub-card-glass p-6 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <BellOff className="w-4 h-4 text-[#ff8a2b]" />
              <h2 className="font-display text-lg text-white">Quiet Leveling</h2>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Hide top-bar level meters, XP popups, rank-up ribbons, and level chimes so the level system never bothers you. Your XP and levels still save quietly in your Profile.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              aria-pressed={save.quietLeveling}
              onClick={onToggleQuietLeveling}
              className={`inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl border text-sm font-bold transition-all cursor-pointer ${
                save.quietLeveling
                  ? 'border-[#ff6a00]/65 bg-[#ff5a00]/16 hover:bg-[#ff5a00]/26 text-white'
                  : 'border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300'
              }`}
            >
              <BellOff className={`w-4 h-4 ${save.quietLeveling ? 'text-[#ff8a2b]' : 'text-zinc-500'}`} />
              {save.quietLeveling ? 'Quiet Leveling: On' : 'Quiet Leveling: Off'}
            </button>
          </div>
        </section>
      </div>

      {/* Cloud Save & Local Backup */}
      <section className="rounded-3xl hub-card-glass p-6 flex flex-col justify-between gap-4">
        <div className="space-y-1.5">
          <h2 className="font-display text-lg text-white">Cloud Save &amp; Backup</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Storing{' '}
              <span className="font-mono-num text-zinc-200 font-semibold">
                Level {lvl.level} ({save.xp.toLocaleString()} XP)
              </span>
              {', '}
              <span className="font-mono-num text-zinc-200 font-semibold">
                {savedLevelCount} saved {savedLevelCount === 1 ? 'game level' : 'game levels'}
              </span>
              {', and '}
              <span className="font-mono-num text-zinc-200 font-semibold">
                {scoredTitles} best {scoredTitles === 1 ? 'score' : 'scores'}
              </span>
              {' '}in browser + IndexedDB backup.
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-2">
              {cloudSync.signedIn ? (
                <>
                  <button
                    type="button"
                    disabled={cloudSync.syncing}
                    onClick={onCloudSyncNow}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/18 border border-emerald-400/50 hover:bg-emerald-500/28 text-emerald-200 text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${cloudSync.syncing ? 'animate-spin' : ''}`} />
                    {cloudSync.syncing ? 'Syncing Cloud...' : 'Sync Cloud Now'}
                  </button>
                  <button
                    type="button"
                    onClick={onCloudSignOut}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl hub-glass-btn text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={cloudSync.syncing}
                  onClick={onCloudSignIn}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl hub-crimson-cta text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  {cloudSync.syncing ? 'Connecting...' : 'Sign in with Google'}
                </button>
              )}
              <button
                type="button"
                onClick={onExportSave}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl hub-glass-btn text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#ff8a2b]" />
                Export (.json)
              </button>
              <label className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl hub-glass-btn text-xs font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#ff8a2b]" />
                Import
                <input
                  type="file"
                  accept="application/json"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onImportSaveFile(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            {cloudSync.signedIn && (
              <p className="text-[11px] text-emerald-300 font-medium">
                Connected as {cloudSync.displayName || cloudSync.email}
                {cloudSync.lastSyncedAt
                  ? ` · Last synced ${new Date(cloudSync.lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  : ''}
              </p>
            )}
            {cloudSync.error && <p className="text-xs text-rose-400 font-medium">{cloudSync.error}</p>}
          {importFeedback && <p className="text-xs text-emerald-400 font-medium">{importFeedback}</p>}
        </div>
      </section>

      {/* Portable Chromebook Save Code (No Account Required) */}
      <section className="rounded-3xl hub-card-glass p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-[#ff7a1a]" />
            <div>
              <h2 className="font-display text-lg text-white leading-tight">Portable Save Code</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Copy your short <span className="font-mono-num text-zinc-200">RJ1</span> code to transfer levels &amp; XP between school computers without signing in.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopySaveCode}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl hub-crimson-cta text-xs font-bold cursor-pointer shrink-0"
          >
            {codeCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {codeCopied ? 'Save Code Copied' : 'Copy My Save Code'}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label htmlFor="my-save-code" className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
              Your Current Save Code
            </label>
            <input
              id="my-save-code"
              type="text"
              readOnly
              value={generatedCode}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-xl bg-black/60 border border-white/[0.1] px-3.5 py-2.5 font-mono-num text-xs text-zinc-300 focus:border-[#ff6a00]/70 focus:outline-none"
            />
          </div>

          <form onSubmit={handleRestoreSaveCode} className="space-y-1.5">
            <label htmlFor="restore-save-code" className="text-[11px] font-semibold uppercase tracking-[0.12em] text-zinc-400">
              Paste Save Code to Restore
            </label>
            <div className="flex gap-2">
              <input
                id="restore-save-code"
                type="text"
                value={saveCodeInput}
                onChange={(e) => {
                  setSaveCodeInput(e.target.value);
                  if (codeFeedback) setCodeFeedback(null);
                }}
                placeholder="Paste RJ1-... code here"
                className="flex-1 min-w-0 rounded-xl bg-black/60 border border-white/[0.1] px-3.5 py-2.5 font-mono-num text-xs text-white placeholder:text-zinc-500 focus:border-[#ff6a00]/70 focus:ring-2 focus:ring-[#ff5a00]/20 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!saveCodeInput.trim()}
                className="px-4 py-2.5 rounded-xl hub-glass-btn hover:border-[#ff6a00]/70 text-xs font-bold text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
              >
                Restore
              </button>
            </div>
          </form>
        </div>

        {codeFeedback && (
          <p className={`text-xs font-medium ${codeFeedback.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
            {codeFeedback.message}
          </p>
        )}
      </section>

      {/* Danger Zone */}
      <section className="rounded-3xl border border-rose-500/25 bg-gradient-to-r from-rose-950/20 via-[#120d12] to-[#0c0c12] p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <h2 className="font-display text-base font-bold text-rose-300">Reset Hub Data</h2>
          <p className="text-xs text-zinc-400">
            Permanently clears local XP, Skill Bounties, favorites, notes, and personal best scores.
          </p>
        </div>
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => {
              soundFx.uiClick();
              setConfirmReset(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Progress
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onResetAll();
                setConfirmReset(false);
              }}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
            >
              Confirm Clear All
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.uiClose();
                setConfirmReset(false);
              }}
              className="px-3.5 py-2.5 rounded-xl hub-glass-btn text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
