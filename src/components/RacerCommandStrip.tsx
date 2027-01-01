import React from 'react';
import { ChevronRight, Flame, Gift, Sparkles, Target, Timer } from 'lucide-react';
import { GAMES_CATALOG } from '../data/catalog';
import { GameMeta, HubSaveData } from '../types';
import { evaluateDailyQuests } from '../utils/dailyQuests';
import { getDailyStreakStatus } from '../utils/dailyStreak';
import { getNextActiveBounty } from '../utils/hubCatalog';
import { getRankTier } from '../utils/rankCelebration';
import { computeLevelFromXp } from '../utils/storage';
import { soundFx } from '../utils/sound';
import { RankBadge } from './RankBadge';
import { BountyTierCrest } from './ProfileIcons';

interface RacerCommandStripProps {
  save: HubSaveData;
  dailyPickGame: GameMeta;
  onPlayGame: (game: GameMeta) => void;
  onOpenProfile: () => void;
  onOpenReflexTool: () => void;
  onOpenDailyQuests?: () => void;
  onClaimDailyBonus?: () => void;
}

export const RacerCommandStrip: React.FC<RacerCommandStripProps> = ({
  save,
  dailyPickGame,
  onPlayGame,
  onOpenProfile,
  onOpenReflexTool,
  onOpenDailyQuests,
  onClaimDailyBonus,
}) => {
  const levelInfo = computeLevelFromXp(save.xp);
  const rankTier = getRankTier(levelInfo.level);
  const nextBounty = getNextActiveBounty(save);
  const dailyQuestsEval = evaluateDailyQuests(save.dailyQuests);
  const streakStatus = getDailyStreakStatus(save.dailyStreak);
  const bountyGame = nextBounty?.bounty.gameId
    ? GAMES_CATALOG.find((g) => g.id === nextBounty.bounty.gameId)
    : null;

  return (
    <section
      aria-label="Driver progress and active challenge"
      className="relative rounded-2xl hub-card-glass overflow-hidden grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/[0.08]"
    >
      <div
        aria-hidden="true"
        className="hub-specular-line pointer-events-none absolute inset-x-10 top-0 h-[1px] opacity-75"
      />
      {/* Segment 1: Live Driver Rank & XP Telemetry */}
      <button
        type="button"
        onClick={() => {
          soundFx.uiNav();
          onOpenProfile();
        }}
        className="group flex items-center gap-3.5 px-4 sm:px-5 py-3.5 sm:py-4 text-left hover:bg-white/[0.03] transition-colors cursor-pointer"
      >
        <div
          className="relative w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-xl flex items-center justify-center shrink-0 border transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-2"
          style={{
            borderColor: `${rankTier.accentTo}55`,
            background: `radial-gradient(circle at 38% 28%, ${rankTier.accentTo}3a 0%, ${rankTier.accentFrom}1c 56%, rgba(8,8,13,0.95) 100%)`,
            boxShadow: `inset 0 1px 0 rgba(255,255,255,0.2), 0 10px 22px -10px ${rankTier.accentFrom}75`,
          }}
        >
          <RankBadge tier={rankTier} level={levelInfo.level} size="md" className="scale-[0.92] sm:scale-[0.94]" />
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex items-baseline gap-2">
              <span className="font-display font-extrabold text-[15px] tracking-[-0.015em] text-white group-hover:text-[var(--hub-accent-bright)] transition-colors truncate">
                {rankTier.title}
              </span>
              <span
                className="font-mono-num text-[11px] font-bold shrink-0"
                style={{ color: rankTier.accentTo }}
              >
                LVL {levelInfo.level}
              </span>
            </div>
            <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-zinc-200 group-hover:translate-x-0.5 transition-all shrink-0" />
          </div>
          <div className="relative h-2 rounded-full bg-black/75 ring-1 ring-white/[0.08] p-[1px] overflow-hidden">
            <div
              className="relative h-full rounded-full overflow-hidden transition-all duration-300"
              style={{
                width: `${levelInfo.progressPercent > 0 ? Math.max(6, levelInfo.progressPercent) : 0}%`,
                background: `linear-gradient(90deg, ${rankTier.accentFrom}, ${rankTier.accentTo})`,
                boxShadow: levelInfo.progressPercent > 0 ? `0 0 10px ${rankTier.accentFrom}88` : undefined,
              }}
            >
              <span
                aria-hidden="true"
                className="hub-bar-sheen pointer-events-none absolute inset-y-0 left-0 w-14"
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num text-zinc-300 whitespace-nowrap overflow-hidden">
            <span>
              {levelInfo.currentLevelXp}/{levelInfo.nextLevelXp} XP
            </span>
            <span className="text-zinc-500">
              {Math.max(0, levelInfo.nextLevelXp - levelInfo.currentLevelXp).toLocaleString()} XP to LVL {levelInfo.level + 1}
            </span>
          </div>
        </div>
      </button>

      {/* Segment 2: Next Actionable Skill Bounty */}
      <div className="group/bounty flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 hover:bg-white/[0.025] transition-colors">
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div className="shrink-0 transition-transform duration-200 group-hover/bounty:scale-105">
            <BountyTierCrest tier={nextBounty?.bounty.tier ?? 'Gold'} size={44} />
          </div>
          {nextBounty ? (
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-baseline gap-2">
                <span className="font-display font-extrabold text-[15px] tracking-[-0.015em] text-white truncate">
                  {nextBounty.bounty.title}
                </span>
                <span className="font-mono-num text-[11px] font-bold text-amber-300 shrink-0">
                  +{nextBounty.bounty.xpReward} XP
                </span>
              </div>
              <p className="text-xs text-zinc-400 truncate">
                {nextBounty.bounty.description}
              </p>
              <div className="flex items-center gap-2 pt-0.5">
                <div className="relative flex-1 h-1.5 rounded-full bg-black/75 ring-1 ring-white/[0.08] overflow-hidden max-w-[140px]">
                  <div
                    className="relative h-full rounded-full overflow-hidden transition-all duration-300"
                    style={{
                      width: `${nextBounty.progressPercent}%`,
                      background: 'linear-gradient(90deg, var(--hub-red), var(--hub-accent-bright))',
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="hub-bar-sheen pointer-events-none absolute inset-y-0 left-0 w-12"
                    />
                  </div>
                </div>
                <span className="font-mono-num text-[10.5px] text-zinc-400 shrink-0">
                  {nextBounty.isReactionBounty
                    ? save.bestReactionMs !== null
                      ? `Best ${save.bestReactionMs}ms`
                      : `Target <${nextBounty.targetValue}ms`
                    : nextBounty.isPlaytimeBounty
                    ? `${
                        nextBounty.currentValue >= 60
                          ? `${Math.floor(nextBounty.currentValue / 60)}m`
                          : `${nextBounty.currentValue}s`
                      } / ${Math.round(nextBounty.targetValue / 60)}m`
                    : `${nextBounty.currentValue}/${nextBounty.targetValue}`}
                </span>
              </div>
            </div>
          ) : (
            <div className="min-w-0 flex-1">
              <div className="font-display uppercase font-black text-base text-white">
                All Bounties Cleared
              </div>
              <p className="text-xs text-zinc-400 truncate">
                Every hub skill challenge is complete.
              </p>
            </div>
          )}
        </div>

        {nextBounty && (bountyGame || nextBounty.isReactionBounty) && (
          <button
            type="button"
            onClick={() => {
              if (bountyGame) {
                onPlayGame(bountyGame);
              } else {
                onOpenReflexTool();
              }
            }}
            aria-label={
              bountyGame
                ? `Play ${bountyGame.title} for ${nextBounty.bounty.title} bounty`
                : 'Open F1 Reflex Tester'
            }
            className="px-3.5 py-2 rounded-xl hub-glass-btn hover:border-[var(--hub-accent-border)] text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
          >
            Go
            <ChevronRight className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
          </button>
        )}
      </div>

      {/* Segment 3: Daily Pick, Daily Quests & F1 Reflex Quick Launch */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3 px-4 sm:px-5 py-3.5 sm:py-4">
        <button
          type="button"
          onClick={() => onPlayGame(dailyPickGame)}
          className="group flex items-center gap-3 min-w-[156px] flex-1 text-left cursor-pointer"
        >
          {dailyPickGame.coverImage && (
            <img
              src={dailyPickGame.coverImage}
              alt={dailyPickGame.title}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-cover ring-1 ring-white/18 group-hover:ring-2 group-hover:ring-[var(--hub-accent-bright)] group-hover:scale-105 shadow-[0_6px_14px_-6px_rgba(0,0,0,0.9)] transition-all duration-200 shrink-0"
            />
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--hub-accent-bright)] whitespace-nowrap">
              <Flame className="w-3 h-3 shrink-0 text-[var(--hub-accent)]" />
              <span>Daily Pick · +15 XP</span>
            </div>
            <div className="font-display font-extrabold text-[15px] tracking-[-0.015em] text-white group-hover:text-[var(--hub-accent-bright)] transition-colors truncate">
              {dailyPickGame.title}
            </div>
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onClaimDailyBonus && streakStatus.canClaimToday && (
            <button
              type="button"
              onClick={onClaimDailyBonus}
              title={`Claim Day ${streakStatus.nextClaimStreak} Daily Streak (+${streakStatus.todayRewardXp} XP)`}
              aria-label={`Claim Day ${streakStatus.nextClaimStreak} daily login bonus for +${streakStatus.todayRewardXp} XP`}
              className="flex-1 sm:flex-initial justify-center px-3 py-2 rounded-xl bg-gradient-to-b from-amber-400/24 to-amber-500/12 hover:from-amber-400/32 hover:to-amber-500/20 border border-amber-300/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.24),0_8px_18px_-6px_rgba(245,158,11,0.48)] text-amber-100 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap transition-all active:scale-[0.97]"
            >
              <Gift className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="font-mono-num">
                Day {streakStatus.nextClaimStreak} +{streakStatus.todayRewardXp} XP
              </span>
            </button>
          )}

          {onOpenDailyQuests && (
            <button
              type="button"
              onClick={onOpenDailyQuests}
              title="Open today's 3 Daily Quests & Sweep Chest"
              className={`flex-1 sm:flex-initial justify-center px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap transition-all ${
                dailyQuestsEval.totalClaimableActions > 0
                  ? 'bg-amber-400/18 hover:bg-amber-400/28 border border-amber-300/60 text-amber-200'
                  : 'hub-glass-btn hover:border-[var(--hub-accent-border)] text-zinc-200'
              }`}
            >
              <Target
                className={`w-3.5 h-3.5 ${
                  dailyQuestsEval.totalClaimableActions > 0
                    ? 'text-amber-300'
                    : 'text-[var(--hub-accent-bright)]'
                }`}
              />
              {dailyQuestsEval.totalClaimableActions > 0 ? (
                <span className="font-mono-num">
                  Claim {dailyQuestsEval.totalClaimableActions}
                </span>
              ) : (
                <span className="font-mono-num">
                  Quests {dailyQuestsEval.claimedCount}/3
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenReflexTool}
            title="Test your F1 start reaction speed for bonus XP"
            className="flex-1 sm:flex-initial justify-center px-3 py-2 rounded-xl hub-glass-btn hover:border-[var(--hub-accent-border)] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
          >
            {save.bestReactionMs !== null ? (
              <>
                <Timer className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                <span className="font-mono-num text-white">{save.bestReactionMs}ms</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5 text-[var(--hub-accent-bright)]" />
                <span>Reflex</span>
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
};
