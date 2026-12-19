import React, { useState } from 'react';
import {
  Award,
  Check,
  Crosshair,
  Download,
  Palette,
  Play,
  RotateCcw,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { ACHIEVEMENTS, GAMES_CATALOG } from '../data/catalog';
import { GameMeta, HubSaveData, HubTheme } from '../types';
import { computeLevelFromXp } from '../utils/storage';
import { SKILL_BOUNTIES } from '../utils/progression';
import { getRankTitle } from '../utils/rankCelebration';
import { soundFx } from '../utils/sound';
import { BrandEmblem } from './BrandEmblem';

interface ProfileViewProps {
  save: HubSaveData;
  onUpdateUsername: (name: string) => void;
  onPlayGame?: (game: GameMeta) => void;
  onOpenReflexTool?: () => void;
  onPreviewRankCelebration?: () => void;
}

type ProfileSectionTab = 'all' | 'bounties' | 'trophies' | 'leaderboard';

export const ProfileView: React.FC<ProfileViewProps> = ({
  save,
  onUpdateUsername,
  onPlayGame,
  onOpenReflexTool,
  onPreviewRankCelebration,
}) => {
  const [draftName, setDraftName] = useState(save.username);
  const [savedNotice, setSavedNotice] = useState(false);
  const [sectionTab, setSectionTab] = useState<ProfileSectionTab>('all');
  const lvl = computeLevelFromXp(save.xp);
  const rankTitle = getRankTitle(lvl.level);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftName.trim();
    if (!cleaned) return;
    onUpdateUsername(cleaned.slice(0, 24));
    soundFx.click();
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const profileTabs: Array<{ id: ProfileSectionTab; label: string }> = [
    { id: 'all', label: 'Overview' },
    { id: 'bounties', label: `Skill Bounties (${save.completedBounties.length}/${SKILL_BOUNTIES.length})` },
    { id: 'trophies', label: `Trophies (${save.unlockedAchievements.length}/${ACHIEVEMENTS.length})` },
    { id: 'leaderboard', label: 'Best Scores' },
  ];

  const showBounties = sectionTab === 'all' || sectionTab === 'bounties';
  const showTrophies = sectionTab === 'all' || sectionTab === 'trophies';
  const showLeaderboard = sectionTab === 'all' || sectionTab === 'leaderboard';

  return (
    <div className="space-y-7">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl text-white tracking-[-0.03em]">
            Racer Profile
          </h1>
          <p className="text-sm text-zinc-400">
            Level up through live Score Milestones, New Personal Bests, Skill Bounties, and Trophies — zero AFK XP.
          </p>
        </div>

        {/* Clean Section Switcher */}
        <div
          role="tablist"
          aria-label="Filter profile sections"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08] overflow-x-auto no-scrollbar max-w-full"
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
                  soundFx.nav();
                  setSectionTab(tab.id);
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

      {/* Hero Driver License Banner (Seamless Hairline Stat Strip — No Nested Cards) */}
      <section className="rounded-3xl hub-spotlight-frame overflow-hidden relative">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-gradient-to-br from-[#ff2229]/20 via-[#ff6a00]/12 to-transparent blur-3xl"
        />
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-[#ff2229] via-[#ff6a00] to-transparent"
        />

        <div className="relative z-10 p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
          {/* Left: Driver Identity + Handle Editor */}
          <div className="lg:col-span-6 flex items-center gap-5">
            <div className="rounded-2xl ring-2 ring-[#ff6a00]/55 shadow-[0_12px_32px_-8px_rgba(255,42,31,0.55)] shrink-0">
              <BrandEmblem size={72} className="rounded-2xl" />
            </div>

            <form onSubmit={handleSubmit} className="flex-1 min-w-0 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span className="text-[#ff8a2b]">{rankTitle}</span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <label htmlFor="racer-handle" className="text-zinc-400">
                  Driver Handle
                </label>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="racer-handle"
                  type="text"
                  maxLength={24}
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  className="flex-1 min-w-0 rounded-xl bg-black/60 border border-white/12 focus:border-[#ff6a00]/75 focus:ring-2 focus:ring-[#ff5a00]/20 focus:outline-none px-3.5 py-2.5 text-sm font-medium text-white transition-all"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl hub-crimson-cta font-bold text-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  {savedNotice ? 'Saved!' : 'Update'}
                </button>
              </div>
            </form>
          </div>

          {/* Right: Level Progress */}
          <div className="lg:col-span-6 space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-2.5">
                <span className="font-display text-3xl text-white">Level {lvl.level}</span>
                <span className="text-xs font-semibold text-zinc-400">Next: Level {lvl.level + 1}</span>
              </div>
              <span className="font-mono-num text-xs font-bold text-[#ff8a2b]">
                {lvl.currentLevelXp.toLocaleString()} / {lvl.nextLevelXp.toLocaleString()} XP
              </span>
            </div>

            <div className="h-3 rounded-full bg-black/75 overflow-hidden ring-1 ring-white/10 p-0.5">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#ff2229] via-[#ff6a00] to-[#ffa94d] shadow-[0_0_16px_rgba(255,90,0,0.75)] transition-all duration-300"
                style={{ width: `${lvl.progressPercent > 0 ? Math.max(4, lvl.progressPercent) : 0}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
              <span>{lvl.nextLevelXp - lvl.currentLevelXp} XP remaining until next rank level.</span>
              {onPreviewRankCelebration && (
                <button
                  type="button"
                  onClick={onPreviewRankCelebration}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#ff9248] hover:text-white transition-colors cursor-pointer"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>Replay Rank Celebration</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Hairline-Divided 4-Column Telemetry Strip */}
        <div className="relative z-10 border-t border-white/[0.07] bg-black/30 grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.07]">
          <div className="px-6 py-4">
            <div className="text-xs text-zinc-400">Total XP</div>
            <div className="font-mono-num text-xl font-bold text-white mt-0.5">
              {save.xp.toLocaleString()}
            </div>
          </div>
          <div className="px-6 py-4">
            <div className="text-xs text-zinc-400">Scored Runs</div>
            <div className="font-mono-num text-xl font-bold text-white mt-0.5">
              {save.totalGamesPlayed.toLocaleString()}
            </div>
          </div>
          <div className="px-6 py-4">
            <div className="text-xs text-zinc-400">Skill Bounties</div>
            <div className="font-mono-num text-xl font-bold text-[#ff8a2b] mt-0.5">
              {save.completedBounties.length}
              <span className="text-sm text-zinc-500 font-semibold"> / {SKILL_BOUNTIES.length}</span>
            </div>
          </div>
          <div className="px-6 py-4">
            <div className="text-xs text-zinc-400">Trophies</div>
            <div className="font-mono-num text-xl font-bold text-[#ff8a2b] mt-0.5">
              {save.unlockedAchievements.length}
              <span className="text-sm text-zinc-500 font-semibold"> / {ACHIEVEMENTS.length}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Skill Bounties — Concrete Score & Reflex Challenges */}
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
                  ? 'from-amber-400/70 via-amber-300/35 to-transparent'
                  : bounty.tier === 'Silver'
                  ? 'from-slate-300/50 via-slate-400/20 to-transparent'
                  : 'from-[#ff6a00]/55 via-[#ff2229]/25 to-transparent';

              return (
                <div
                  key={bounty.id}
                  className={`relative rounded-2xl overflow-hidden flex flex-col justify-between transition-all ${
                    completed
                      ? 'bg-gradient-to-br from-[#ff2229]/15 via-[#15141d] to-[#ff6a00]/10 border border-[#ff6a00]/55 shadow-[0_14px_30px_-16px_rgba(255,60,24,0.55)]'
                      : 'hub-card-glass hover:border-white/15'
                  }`}
                >
                  <div
                    aria-hidden="true"
                    className={`h-[2px] w-full bg-gradient-to-r ${completed ? 'from-emerald-400 via-emerald-400/50 to-transparent' : tierTopRule}`}
                  />

                  <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-semibold">
                            <span className={tierTextColor}>{bounty.tier}</span>
                            {targetGame && (
                              <>
                                <span aria-hidden="true" className="text-zinc-600">·</span>
                                <span className="text-zinc-400 truncate">{targetGame.title}</span>
                              </>
                            )}
                          </div>
                          <h3 className="font-display font-bold text-base text-white truncate mt-0.5">
                            {bounty.title}
                          </h3>
                        </div>
                        <span className="font-mono-num text-xs font-bold text-[#ff8a2b] shrink-0">
                          +{bounty.xpReward} XP
                        </span>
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
                      <div className="h-1.5 rounded-full bg-black/75 overflow-hidden ring-1 ring-white/[0.07]">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            completed
                              ? 'bg-emerald-400'
                              : 'bg-gradient-to-r from-[#ff2229] to-[#ff7a18]'
                          }`}
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Trophies / Achievements */}
      {showTrophies && (
        <section className="space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Award className="w-4 h-4 text-[#ff7a1a]" />
              <h2 className="font-display text-xl text-white">Trophies</h2>
            </div>
            <span className="text-xs font-mono-num text-zinc-400">
              {save.unlockedAchievements.length} of {ACHIEVEMENTS.length} unlocked
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {ACHIEVEMENTS.map((ach) => {
              const unlocked = save.unlockedAchievements.includes(ach.id);
              return (
                <div
                  key={ach.id}
                  className={`rounded-2xl p-4 space-y-2.5 transition-all ${
                    unlocked
                      ? 'bg-gradient-to-br from-[#ff2229]/16 via-[#16151f] to-[#ff6a00]/12 border border-[#ff6a00]/55 shadow-[0_14px_30px_-16px_rgba(255,50,30,0.6)]'
                      : 'hub-card-glass opacity-85'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          unlocked
                            ? 'hub-crimson-cta text-white'
                            : 'bg-white/[0.05] border border-white/[0.08] text-zinc-500'
                        }`}
                      >
                        <Award className="w-4 h-4" />
                      </span>
                      <span className="font-display font-bold text-sm text-white truncate">{ach.title}</span>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-[#ff8a2b] shrink-0">
                      +{ach.xpReward} XP
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">{ach.description}</p>
                  <div className="text-xs font-semibold pt-0.5">
                    {unlocked ? (
                      <span className="text-emerald-400 inline-flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> Unlocked
                      </span>
                    ) : (
                      <span className="text-zinc-500">Locked</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Personal Best Scores Leaderboard */}
      {showLeaderboard && (
        <section className="rounded-3xl hub-card-glass overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.07] hub-carbon-strip flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Trophy className="w-4 h-4 text-[#ff7a1a]" />
              <h2 className="font-display text-lg text-white">Personal Best Leaderboard</h2>
            </div>
            <span className="text-xs font-mono-num text-zinc-400">{GAMES_CATALOG.length} Titles</span>
          </div>

          <div className="divide-y divide-white/[0.06]">
            {GAMES_CATALOG.map((game, index) => {
              const best = save.highScores[game.id];
              return (
                <div
                  key={game.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <span className="font-mono-num text-xs font-bold text-zinc-500 w-6 shrink-0">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    {game.coverImage ? (
                      <img
                        src={game.coverImage}
                        alt={game.title}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-xl object-cover ring-1 ring-white/15 shrink-0"
                      />
                    ) : (
                      <BrandEmblem size={44} className="rounded-xl shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="font-display text-sm font-bold text-white truncate">{game.title}</div>
                      <div className="text-xs text-zinc-400">{game.category}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-5 shrink-0">
                    <div className="text-right">
                      <div className="text-[11px] text-zinc-500">Best Score</div>
                      <div className={`font-mono-num text-sm font-bold ${best ? 'text-[#ff8a2b]' : 'text-zinc-500'}`}>
                        {best ? best.toLocaleString() : '—'}
                      </div>
                    </div>
                    {onPlayGame && (
                      <button
                        type="button"
                        onClick={() => onPlayGame(game)}
                        aria-label={`Play ${game.title}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl hub-glass-btn hover:border-[#ff6a00]/65 text-xs font-bold cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current text-[#ff8a2b]" />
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
  onChangeTheme: (theme: HubTheme) => void;
  onToggleSound: () => void;
  onExportSave: () => void;
  onImportSaveFile: (file: File) => void;
  onResetAll: () => void;
  importFeedback: string | null;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  save,
  onChangeTheme,
  onToggleSound,
  onExportSave,
  onImportSaveFile,
  onResetAll,
  importFeedback,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const lvl = computeLevelFromXp(save.xp);
  const scoredTitles = Object.values(save.highScores).filter((v) => typeof v === 'number' && v > 0).length;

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
              <div className="grid grid-cols-5 gap-1.5 flex-1">
                <div className="rounded bg-white/14 ring-1 ring-[#ff6a00]/70" />
                <div className="rounded bg-white/10" />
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
                Full-bleed atmospheric stage with floating glass top bar, seamless game spotlight, and 5-column poster gallery.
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

      {/* Audio & Local Save Backup */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="rounded-3xl hub-card-glass p-6 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="font-display text-lg text-white">Sound Effects</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Toggle self-contained Web Audio sound effects across the hub and built-in games.
            </p>
          </div>
          <div>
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
          </div>
        </section>

        <section className="rounded-3xl hub-card-glass p-6 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="font-display text-lg text-white">Local Save Backup</h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Currently storing{' '}
              <span className="font-mono-num text-zinc-200 font-semibold">
                Level {lvl.level} ({save.xp.toLocaleString()} XP)
              </span>
              ,{' '}
              <span className="font-mono-num text-zinc-200 font-semibold">
                {scoredTitles} best scores
              </span>
              , and{' '}
              <span className="font-mono-num text-zinc-200 font-semibold">
                {save.favorites.length} favorites
              </span>
              .
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={onExportSave}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl hub-crimson-cta text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export Save (.json)
              </button>
              <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl hub-glass-btn text-xs font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#ff8a2b]" />
                Import Save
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
            {importFeedback && <p className="text-xs text-emerald-400 font-medium">{importFeedback}</p>}
          </div>
        </section>
      </div>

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
            onClick={() => setConfirmReset(true)}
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
              onClick={() => setConfirmReset(false)}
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
